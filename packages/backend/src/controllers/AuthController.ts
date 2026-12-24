/**
 * @file AuthController.ts
 * @description Controller for Sign-In With Stellar (SIWS) authentication.
 */

import { createHash } from "node:crypto";
import { Keypair } from "@stellar/stellar-sdk";
import jwt from "jsonwebtoken";
import { authService, type NonceResponse } from "../services/AuthService.js";
import { JWT_SECRET } from "../config/env.js";

export interface VerifySuccessResponse {
  success: true;
  message: string;
  token: string;
  publicKey: string;
}

/**
 * Verifies an Ed25519 signature over a SIWS message.
 * Supports both raw UTF-8 message signing (`Keypair.sign`) and
 * SEP-0043 / Freighter `signMessage` (SHA-256 of `"Stellar Signed Message:\n" + message`).
 */
export function verifyStellarMessageSignature(
  publicKey: string,
  originalMessage: string,
  signatureBase64: string
): boolean {
  try {
    const keypair = Keypair.fromPublicKey(publicKey);
    const sigBytes = Buffer.from(signatureBase64, "base64");
    if (sigBytes.length !== 64) {
      return false;
    }

    // 1. Direct Ed25519 signature over message bytes
    const rawBytes = Buffer.from(originalMessage, "utf8");
    if (keypair.verify(rawBytes, sigBytes)) {
      return true;
    }

    // 2. SEP-0043 / Freighter signMessage digest
    const sep0043Prefix = Buffer.from("Stellar Signed Message:\n", "utf8");
    const sep0043Digest = createHash("sha256")
      .update(Buffer.concat([sep0043Prefix, rawBytes]))
      .digest();
    return keypair.verify(sep0043Digest, sigBytes);
  } catch {
    return false;
  }
}

export const authController = {
  async generateNonce(publicKey: string): Promise<NonceResponse> {
    return authService.generateNonce(publicKey);
  },

  async verifySignature(
    publicKey: string,
    signature: string,
    originalMessage: string
  ): Promise<VerifySuccessResponse> {
    const nonceMatch = originalMessage.match(/Nonce: ([a-f0-9]+)/);
    const nonce = nonceMatch?.[1];
    if (!nonce) {
      throw new Error("Invalid message format: nonce not found");
    }
    const isValidNonce = await authService.verifyNonce(publicKey, nonce);
    if (!isValidNonce) {
      throw new Error("Invalid or expired nonce");
    }

    const isSignatureValid = verifyStellarMessageSignature(
      publicKey,
      originalMessage,
      signature
    );
    if (!isSignatureValid) {
      throw new Error("Invalid cryptographic signature");
    }

    // Consume nonce immediately to prevent replay attacks
    await authService.invalidateNonce(publicKey);

    const token = jwt.sign({ publicKey }, JWT_SECRET, {
      expiresIn: "24h",
      subject: publicKey,
    });

    return {
      success: true,
      message: "Authentication verified successfully",
      token,
      publicKey,
    };
  },
};
