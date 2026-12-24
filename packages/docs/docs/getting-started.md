---
id: getting-started
title: Getting Started as an Organization
sidebar_label: Getting Started as an Org
---

# Getting Started as an Organization

This guide walks you through registering your organization on the very-princess payout registry and allocating payouts to your maintainers.

## Prerequisites

- A funded Stellar account on **Testnet** (or Mainnet for production).
- The [Freighter browser extension](https://freighter.app/) installed and configured.
- Your organization's maintainer list (Stellar public keys).

## Step 1 — Connect Your Wallet

1. Open the very-princess dashboard (`http://localhost:3000` in local dev).
2. Click **Connect Wallet** in the top-right corner.
3. Approve the connection request in Freighter.

## Step 2 — Register Your Organization (Non-Custodial)

Prepare an unsigned `register_org` transaction, sign it with Freighter, and broadcast it:

```bash title="cURL — Prepare unsigned XDR"
curl -X POST http://localhost:3001/api/v1/contract/orgs \
  -H "Content-Type: application/json" \
  -d '{"id": "myorg", "name": "My Organization", "admin": "G..."}'
```

Sign the returned `transactionXdr` in Freighter and submit it:

```bash title="cURL — Broadcast signed XDR"
curl -X POST http://localhost:3001/api/v1/contract/submit \
  -H "Content-Type: application/json" \
  -d '{"signedTransaction": "<signed-xdr>"}'
```

## Step 3 — Fund Your Organization

1. In the dashboard, open your organization's detail page.
2. Click **Fund Org** and enter the XLM amount.
3. Approve the transaction in Freighter.

## Step 4 — Allocate Payouts to Maintainers

```bash title="cURL — Prepare allocate_payout XDR"
curl -X POST http://localhost:3001/api/v1/contract/payouts \
  -H "Content-Type: application/json" \
  -d '{"adminAddress": "G...", "orgId": "myorg", "maintainerAddress": "G...", "amountStroops": "50000000"}'
```

Sign the returned `transactionXdr` with the admin's Freighter wallet and submit via `POST /api/v1/contract/submit`.

## Next Steps

- Set up [Webhooks](./webhooks) to receive real-time payout events.
- Review [API Limits](./api-limits) to understand rate limits.
