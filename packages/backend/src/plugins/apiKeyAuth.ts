/**
 * @file apiKeyAuth.ts
 * @description Fastify preHandler guard for read-only API key authentication.
 */

import type { FastifyReply, FastifyRequest } from "fastify";
import { ApiKeyService, type ApiKeyData } from "../services/apiKeyService.js";

declare module "fastify" {
  interface FastifyRequest {
    apiKey?: ApiKeyData;
  }
}

const apiKeyService = new ApiKeyService();

/**
 * Fastify preHandler that validates an `Authorization: Bearer <api-key>` header
 * for read-only (GET) organization endpoints.
 */
export async function apiKeyAuthPreHandler(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  if (request.method !== "GET") {
    return reply.status(403).send({
      error: "Forbidden",
      message: "API keys are restricted to read-only GET requests.",
    });
  }

  const authHeader = request.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return reply.status(401).send({
      error: "Unauthorized",
      message: "API key required. Use Authorization: Bearer <api-key>",
    });
  }

  const apiKey = authHeader.slice("Bearer ".length).trim();
  if (!apiKey) {
    return reply.status(401).send({
      error: "Unauthorized",
      message: "Invalid API key format",
    });
  }

  const apiKeyData = await apiKeyService.validateApiKey(apiKey);
  if (!apiKeyData) {
    return reply.status(401).send({
      error: "Unauthorized",
      message: "Invalid or inactive API key",
    });
  }

  request.apiKey = apiKeyData;
}

export function checkOrganizationAccess(
  request: FastifyRequest,
  organizationId: string
): boolean {
  return request.apiKey?.organizationId === organizationId;
}
