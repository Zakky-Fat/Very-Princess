/**
 * @file env.ts
 * @description Centralised environment variable configuration.
 */

import "dotenv/config";

function env(key: string, defaultValue?: string): string {
  const value = process.env[key] ?? defaultValue;
  if (value === undefined) {
    throw new Error(
      `[config] Missing required environment variable: ${key}. ` +
        `Copy .env.example → .env and provide a value.`
    );
  }
  return value;
}

function optionalEnv(key: string): string | undefined {
  const value = process.env[key];
  return value && value.trim().length > 0 ? value : undefined;
}

// ─── Auth & Domain ───────────────────────────────────────────────────────────

/**
 * Secret used to sign SIWS session JWTs and unsubscribe tokens.
 * Required in production; falls back to a deterministic dev secret locally.
 */
export const JWT_SECRET =
  process.env["NODE_ENV"] === "production"
    ? env("JWT_SECRET")
    : env("JWT_SECRET", "very-princess-dev-jwt-secret-change-in-production");

/**
 * Application domain embedded in Sign-In With Stellar (SIWS) challenges.
 */
export const APP_DOMAIN = env("APP_DOMAIN", "very-princess");

/**
 * The public URL of the frontend, used for CORS and email links.
 */
export const FRONTEND_URL = env("FRONTEND_URL", "http://localhost:3000");

// ─── Optional Integrations ───────────────────────────────────────────────────

/** Optional Resend API key for transactional payout emails. */
export const RESEND_API_KEY = optionalEnv("RESEND_API_KEY");

/** Optional Pinata credentials for IPFS organization metadata uploads. */
export const PINATA_API_KEY = optionalEnv("PINATA_API_KEY");
export const PINATA_SECRET_API_KEY = optionalEnv("PINATA_SECRET_API_KEY");

/** Optional Sentry DSN for production error tracking. */
export const SENTRY_DSN = optionalEnv("SENTRY_DSN");

// ─── Server & Infrastructure ─────────────────────────────────────────────────

export const SERVER_PORT = parseInt(env("PORT", "3001"), 10);
export const SERVER_HOST = env("HOST", "0.0.0.0");
export const REDIS_URL = env("REDIS_URL", "redis://localhost:6379");

// ─── Stellar Network ─────────────────────────────────────────────────────────

export const HORIZON_URL = env(
  "HORIZON_URL",
  "https://horizon-testnet.stellar.org"
);

export const RPC_URL = env(
  "RPC_URL",
  "https://soroban-testnet.stellar.org"
);

export const NETWORK_PASSPHRASE = env(
  "NETWORK_PASSPHRASE",
  "Test SDF Network ; September 2015"
);

// ─── Contract ────────────────────────────────────────────────────────────────

export const CONTRACT_ID = env("CONTRACT_ID", "");
export const DEPLOYMENT_LEDGER = parseInt(env("DEPLOYMENT_LEDGER", "0"), 10);
export const PROFILE_START_LEDGER = parseInt(
  env("PROFILE_START_LEDGER", "1"),
  10
);
export const INDEXER_CRON_EXPRESSION = env(
  "INDEXER_CRON_EXPRESSION",
  "*/5 * * * *"
);
