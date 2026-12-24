import { describe, expect, it } from "vitest";
import { createHmac } from "node:crypto";
import { WebhookService } from "../services/WebhookService.js";

describe("WebhookService HMAC-SHA256 signing", () => {
  const service = new WebhookService();

  it("computes standard HMAC-SHA256 signatures matching Node crypto", () => {
    const payload = JSON.stringify({
      event: "payout_claimed",
      organizationId: "stellar",
      amountStroops: "50000000",
    });
    const secret = "whsec_test_secret_1234567890";

    const expected = createHmac("sha256", secret).update(payload).digest("hex");
    const actual = service.calculateSignature(payload, secret);

    expect(actual).toBe(expected);
    expect(service.verifySignature(payload, actual, secret)).toBe(true);
  });

  it("rejects tampered payloads or wrong secrets", () => {
    const payload = JSON.stringify({ event: "payout_claimed", amount: "100" });
    const secret = "whsec_real_secret";
    const signature = service.calculateSignature(payload, secret);

    expect(
      service.verifySignature(
        JSON.stringify({ event: "payout_claimed", amount: "999" }),
        signature,
        secret
      )
    ).toBe(false);
    expect(service.verifySignature(payload, signature, "wrong_secret")).toBe(
      false
    );
  });
});
