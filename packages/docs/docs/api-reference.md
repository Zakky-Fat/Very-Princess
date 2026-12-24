---
id: api-reference
title: API Reference
sidebar_label: REST API
---

# API Reference

The very-princess REST API is served by the Fastify backend (default `http://localhost:3001`).

:::tip OpenAPI / Swagger
Interactive Swagger documentation is available at `/api/docs` when the backend server is running.
:::

## Authentication

- **SIWS (Sign-In With Stellar) JWT** — required for admin actions (webhooks, API keys, IPFS metadata upload):
  1. `GET /api/v1/auth/nonce?publicKey=G...`
  2. Sign the returned SIWS `message` with Freighter
  3. `POST /api/v1/auth/verify` with `{ publicKey, signature, originalMessage }` → sets an `HttpOnly` `auth_token` cookie and returns `{ token, publicKey }`
- **API Keys** — read-only `GET /api/org/:id` access via `Authorization: Bearer <api-key>`.

---

## Organizations & Contract Transactions

All state-changing endpoints are **strictly non-custodial** — they return an unsigned, simulated Soroban XDR envelope (`{ transactionXdr }`) to be signed client-side via Freighter and broadcast via `POST /api/v1/contract/submit`.

### `GET /api/v1/contract/orgs`

List registered organizations with pagination and search (`?page=1&limit=10&search=...`).

### `GET /api/v1/contract/orgs/:orgId`

Get organization details (`id`, `name`, `admin`, `admins`, `metadataCid`).

### `GET /api/v1/contract/orgs/:orgId/budget`

Get organization available budget in stroops and XLM.

### `GET /api/v1/contract/orgs/:orgId/maintainers`

List registered maintainer addresses for an organization.

### `POST /api/v1/contract/orgs`

Prepare an unsigned `register_org` Soroban transaction (`{ id, name, admin }`).

### `POST /api/v1/contract/orgs/:orgId/fund`

Prepare an unsigned `fund_org` Soroban transaction (`{ fromAddress, amountStroops }`).

### `POST /api/v1/contract/payouts`

Prepare an unsigned `allocate_payout` Soroban transaction (`{ adminAddress, orgId, maintainerAddress, amountStroops, unlockTimestamp? }`).

### `POST /api/v1/contract/claim`

Prepare an unsigned `claim_payout` Soroban transaction (`{ maintainerAddress }`).

### `POST /api/v1/contract/submit`

Submit a Freighter-signed transaction XDR (`{ signedTransaction }`).

---

## Webhooks & API Keys (Org Admin JWT Required)

- `GET /api/org/:orgId/webhook` — Fetch webhook config
- `POST /api/org/:orgId/webhook` — Create or update webhook URL
- `GET /api/org/:orgId/webhook/deliveries` — List recent deliveries
- `POST /api/org/:orgId/webhook/test` — Send a signed test webhook
- `GET /api/org/:orgId/webhook/reveal` — Reveal the webhook HMAC secret
- `GET /api/org/:orgId/api-keys` — List API keys
- `POST /api/org/:orgId/api-keys` — Generate a new API key
- `PUT /api/org/:orgId/api-keys/:id` — Rename an API key
- `DELETE /api/org/:orgId/api-keys/:id` — Revoke an API key

---

## Profiles, Stats, Events & Exports

- `GET /api/v1/profile/:address/stats` — Public historical payout stats for a wallet
- `GET /api/stats/global` — Global ecosystem stats
- `GET /api/stats/tvl?format=full|short` — Total Value Locked
- `GET /api/stats/top-maintainers` — Maintainer leaderboard
- `GET /api/events/stream` — Server-Sent Events (SSE) real-time stream
- `GET /api/export/payouts/:address?type=csv|json` — Accounting export
