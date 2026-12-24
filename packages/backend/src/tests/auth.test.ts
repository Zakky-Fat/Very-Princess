import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { Keypair } from "@stellar/stellar-sdk";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../config/env.js";

const store = new Map<string, string>();

vi.mock("../services/cache.js", () => ({
  safeGet: vi.fn(async (key: string) => store.get(key) ?? null),
  safeSet: vi.fn(async (key: string, value: string) => {
    store.set(key, value);
  }),
  safeDel: vi.fn(async (key: string) => {
    store.delete(key);
  }),
}));

import {
  authController,
  verifyStellarMessageSignature,
} from "../controllers/AuthController.js";

describe("SIWS AuthController & AuthService", () => {
  beforeEach(() => {
    store.clear();
  });

  it("generates a nonce, verifies a valid Ed25519 signature, issues a JWT, and prevents replay", async () => {
    const keypair = Keypair.random();
    const publicKey = keypair.publicKey();

    const { message, nonce } = await authController.generateNonce(publicKey);
    expect(message).toContain(publicKey);
    expect(message).toContain(`Nonce: ${nonce}`);
    expect(message).not.toContain("tradeflow.app");

    const signature = keypair.sign(Buffer.from(message, "utf8")).toString("base64");
    const result = await authController.verifySignature(
      publicKey,
      signature,
      message
    );

    expect(result.success).toBe(true);
    expect(result.publicKey).toBe(publicKey);

    const decoded = jwt.verify(result.token, JWT_SECRET) as {
      publicKey: string;
    };
    expect(decoded.publicKey).toBe(publicKey);

    // Replay with the same nonce must fail immediately
    await expect(
      authController.verifySignature(publicKey, signature, message)
    ).rejects.toThrow("Invalid or expired nonce");
  });

  it("supports SEP-0043 / Freighter signMessage digests", () => {
    const keypair = Keypair.random();
    const message = "very-princess wants you to sign in";
    const digest = createHash("sha256")
      .update(
        Buffer.concat([
          Buffer.from("Stellar Signed Message:\n", "utf8"),
          Buffer.from(message, "utf8"),
        ])
      )
      .digest();
    const sig = keypair.sign(digest).toString("base64");

    expect(
      verifyStellarMessageSignature(keypair.publicKey(), message, sig)
    ).toBe(true);
  });

  it("rejects a forged signature from another keypair", async () => {
    const alice = Keypair.random();
    const mallory = Keypair.random();

    const { message } = await authController.generateNonce(alice.publicKey());
    const forgedSig = mallory
      .sign(Buffer.from(message, "utf8"))
      .toString("base64");

    await expect(
      authController.verifySignature(alice.publicKey(), forgedSig, message)
    ).rejects.toThrow("Invalid cryptographic signature");
  });
});
