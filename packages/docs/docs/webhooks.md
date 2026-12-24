---
id: webhooks
title: Connecting Webhooks
sidebar_label: Connecting Webhooks
---

# Connecting Webhooks

Webhooks let you receive real-time HTTP POST notifications when payout events occur on-chain.

## Register a Webhook Endpoint

Requires a SIWS JWT from an organization admin (`Authorization: Bearer <jwt>` or `auth_token` cookie):

```bash title="cURL"
curl -X POST http://localhost:3001/api/org/myorg/webhook \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <siws-jwt>" \
  -d '{"url": "https://your-server.com/hooks/very-princess"}'
```

## Webhook Payload

```json
{
  "id": "job_123",
  "event": "payout_claimed",
  "timestamp": "2026-01-01T00:00:00.000Z",
  "organizationId": "myorg",
  "data": {
    "maintainer": "G...",
    "amountStroops": "50000000",
    "amountXlm": "5.0000000",
    "txHash": "abc123...",
    "ledger": 42000
  }
}
```

## Verifying the Signature

Each request includes `X-Very-Princess-Signature` (HMAC-SHA256 hex digest of the raw request body using your organization's webhook secret) and `X-Very-Princess-Timestamp`:

```js title="Node.js (Express)"
import crypto from "node:crypto";

app.post("/hooks/very-princess", express.raw({ type: "application/json" }), (req, res) => {
  const sig = req.headers["x-very-princess-signature"];
  const expected = crypto
    .createHmac("sha256", process.env.WEBHOOK_SECRET)
    .update(req.body.toString("utf8"))
    .digest("hex");

  const isValid =
    typeof sig === "string" &&
    sig.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));

  if (!isValid) {
    return res.status(401).send("Invalid signature");
  }
  res.sendStatus(200);
});
```

## Available Events

| Event | Description |
|---|---|
| `webhook.test` | Test delivery triggered from `POST /api/org/:orgId/webhook/test` |
| `payout_claimed` | A maintainer claimed their accumulated payout |
| `payout_allocated` | An admin allocated a payout to a maintainer |
| `funds_deposited` | An organization received new XLM funding |

## Retry Policy

Failed deliveries (non-2xx response or timeout) are retried up to **5 times** with exponential backoff via BullMQ.
