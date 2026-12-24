/**
 * @file authMiddleware.ts
 * @description JWT authentication and organization admin authorization middleware.
 */

import type { FastifyReply, FastifyRequest } from "fastify";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../config/env.js";
import { stellarService } from "../services/stellarService.js";

export interface AuthenticatedUser {
  publicKey: string;
}

declare module "fastify" {
  interface FastifyRequest {
    user?: AuthenticatedUser;
  }
}

function extractToken(request: FastifyRequest): string | null {
  const authHeader = request.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice("Bearer ".length).trim();
    if (token) return token;
  }

  const cookieHeader = request.headers.cookie;
  if (cookieHeader) {
    for (const part of cookieHeader.split(";")) {
      const [rawKey, ...rest] = part.trim().split("=");
      if (rawKey === "auth_token") {
        return decodeURIComponent(rest.join("="));
      }
    }
  }

  return null;
}

/**
 * Fastify preHandler hook that verifies a signed SIWS JWT from either
 * `Authorization: Bearer <jwt>` or the `auth_token` HttpOnly cookie.
 */
export async function requireJwtAuth(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  const token = extractToken(request);
  if (!token) {
    return reply.status(401).send({
      success: false,
      error: "Unauthorized",
      message: "Authentication token required. Sign in with your Stellar wallet.",
    });
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET) as { publicKey?: string };
    if (!payload.publicKey || !payload.publicKey.startsWith("G")) {
      return reply.status(401).send({
        success: false,
        error: "Unauthorized",
        message: "Invalid authentication token payload.",
      });
    }
    request.user = { publicKey: payload.publicKey };
  } catch {
    return reply.status(401).send({
      success: false,
      error: "Unauthorized",
      message: "Invalid or expired authentication token.",
    });
  }
}

/**
 * Verifies that `publicKey` is listed in the on-chain `admins` vector for `orgId`.
 */
export async function isOrganizationAdmin(
  orgId: string,
  publicKey: string
): Promise<boolean> {
  const org = await stellarService.readOrganization(orgId);
  return org.admins.includes(publicKey);
}
