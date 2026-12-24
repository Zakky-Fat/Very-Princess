/**
 * @file index.ts
 * @description Fastify server entry point for the very-princess backend.
 */

import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import { FRONTEND_URL, SERVER_HOST, SERVER_PORT } from "./config/env.js";
import { errorHandler } from "./plugins/errorHandler.js";
import { contractRoutes } from "./routes/contract.js";
import { profileRoutes } from "./routes/profile.js";
import { tokenRoutes } from "./routes/token.js";
import { authRoutes } from "./routes/auth.js";
import { statsRoutes } from "./routes/stats.js";
import { eventsRoutes } from "./routes/events.js";
import { organizationRoutes } from "./routes/organization.js";
import { webhookRoutes } from "./routes/webhook.js";
import { apiKeyRoutes } from "./routes/apiKeys.js";
import { analyticsRoutes } from "./routes/analytics.js";
import { exportRoutes } from "./routes/export.js";
import { notificationController } from "./controllers/notificationController.js";
import { indexerService } from "./services/indexerService.js";
import { webhookWorker } from "./workers/WebhookWorker.js";

const isProduction = process.env["NODE_ENV"] === "production";
const server = Fastify({
  logger: isProduction
    ? { level: "warn" }
    : {
        level: "info",
        transport: { target: "pino-pretty", options: { colorize: true } },
      },
});

// ─── Plugin Registration ──────────────────────────────────────────────────────

await server.register(helmet, {
  contentSecurityPolicy: false,
});

await server.register(rateLimit, {
  global: true,
  max: 100,
  timeWindow: "1 minute",
  addHeaders: {
    "x-ratelimit-limit": true,
    "x-ratelimit-remaining": true,
    "x-ratelimit-reset": true,
    "retry-after": true,
  },
  errorResponseBuilder: (_req, context) => ({
    statusCode: 429,
    error: "Too Many Requests",
    message: `Rate limit exceeded. Retry after ${context.after}.`,
  }),
});

await server.register(cors, {
  origin: process.env["NODE_ENV"] === "production" ? FRONTEND_URL : true,
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
});

await server.register(errorHandler);

// ─── Swagger Documentation ────────────────────────────────────────────────────

await server.register(swagger, {
  swagger: {
    info: {
      title: "Very Princess API",
      description:
        "Multi-organization maintenance payout infrastructure on the Stellar network (Soroban)",
      version: "0.1.0",
    },
    host: `${SERVER_HOST}:${SERVER_PORT}`,
    schemes: ["http", "https"],
    consumes: ["application/json"],
    produces: ["application/json"],
    tags: [
      { name: "Organizations", description: "Organization management endpoints" },
      { name: "Contracts", description: "Smart contract interactions" },
      { name: "Profiles", description: "User profile stats" },
      { name: "Tokens", description: "Token operations" },
      { name: "Auth", description: "Sign-In With Stellar (SIWS) authentication" },
      { name: "Stats", description: "Statistics and analytics" },
      { name: "Events", description: "Real-time SSE event stream" },
      { name: "Webhooks", description: "Webhook management" },
      { name: "Export", description: "Accounting CSV/JSON exports" },
    ],
  },
});

await server.register(swaggerUi, {
  routePrefix: "/api/docs",
  uiConfig: {
    docExpansion: "list",
    deepLinking: false,
  },
  staticCSP: true,
});

// ─── Route Registration ───────────────────────────────────────────────────────

await server.register(contractRoutes, { prefix: "/api/v1/contract" });
await server.register(profileRoutes, { prefix: "/api/v1/profile" });
await server.register(tokenRoutes, { prefix: "/api/v1/tokens" });
await server.register(authRoutes, { prefix: "/api/v1/auth" });
await server.register(analyticsRoutes, { prefix: "/api/v1/analytics" });

await server.register(statsRoutes, { prefix: "/api/stats" });
await server.register(eventsRoutes, { prefix: "/api/events" });
await server.register(exportRoutes, { prefix: "/api/export" });
await server.register(organizationRoutes, { prefix: "/api/org" });
await server.register(webhookRoutes, { prefix: "/api/org/:orgId/webhook" });
await server.register(apiKeyRoutes, { prefix: "/api/org" });

// Notification preference routes
server.post(
  "/api/v1/notifications/preferences",
  notificationController.saveEmailPreference
);
server.delete(
  "/api/v1/notifications/preferences",
  notificationController.deleteEmailPreference
);
server.get("/api/v1/notifications/unsubscribe", notificationController.unsubscribe);

// Health & Indexer Diagnostics
server.get("/health", async () => ({
  status: "ok",
  version: "0.1.0",
  timestamp: new Date().toISOString(),
  uptime: process.uptime(),
}));

server.get("/indexer/status", async () => indexerService.getStatus());

server.post("/indexer/sync", async () => {
  await indexerService.triggerSync();
  return { message: "Sync triggered" };
});

// ─── Start ────────────────────────────────────────────────────────────────────

try {
  await server.listen({ port: SERVER_PORT, host: SERVER_HOST });
  server.log.info(
    `very-princess backend listening on http://${SERVER_HOST}:${SERVER_PORT}`
  );

  indexerService.start();

  const gracefulShutdown = async (signal: string) => {
    server.log.info(`Received ${signal}, shutting down gracefully...`);
    indexerService.stop();
    await webhookWorker.stop();
    await server.close();
    process.exit(0);
  };

  process.on("SIGTERM", () => void gracefulShutdown("SIGTERM"));
  process.on("SIGINT", () => void gracefulShutdown("SIGINT"));
} catch (err) {
  server.log.error(err);
  process.exit(1);
}
