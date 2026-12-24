/**
 * @file auth.ts
 * @description HTTP route definitions for Sign-In With Stellar (SIWS) authentication.
 * Registered at: /api/v1/auth
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { authController } from "../controllers/AuthController.js";

const NonceQuery = z.object({
  publicKey: z
    .string()
    .length(56)
    .regex(/^G/, "Must be a valid Stellar public key starting with 'G'"),
});

const VerifyAuthBody = z.object({
  publicKey: z
    .string()
    .length(56)
    .regex(/^G/, "Must be a valid Stellar public key starting with 'G'"),
  signature: z.string().min(1, "Signature is required"),
  originalMessage: z.string().min(1, "Original message is required"),
});

export const authRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get<{ Querystring: z.infer<typeof NonceQuery> }>(
    "/nonce",
    {
      schema: {
        description:
          "Generate SIWS nonce and formatted message for wallet authentication",
        tags: ["Auth"],
        querystring: {
          type: "object",
          properties: {
            publicKey: {
              type: "string",
              minLength: 56,
              maxLength: 56,
              pattern: "^G",
            },
          },
          required: ["publicKey"],
        },
      },
    },
    async (request, reply) => {
      const parsed = NonceQuery.safeParse(request.query);
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: "Invalid request parameters",
          message:
            "Public key must be a valid Stellar public key starting with 'G'",
        });
      }

      try {
        const nonceData = await authController.generateNonce(
          parsed.data.publicKey
        );
        return reply.send({ success: true, data: nonceData });
      } catch (error) {
        fastify.log.error(error, "Failed to generate nonce");
        return reply.status(500).send({
          success: false,
          error: "Failed to generate nonce",
          message:
            error instanceof Error ? error.message : "Internal server error",
        });
      }
    }
  );

  fastify.post<{ Body: z.infer<typeof VerifyAuthBody> }>(
    "/verify",
    {
      schema: {
        description: "Verify wallet signature and issue a session JWT",
        tags: ["Auth"],
        body: {
          type: "object",
          required: ["publicKey", "signature", "originalMessage"],
          properties: {
            publicKey: {
              type: "string",
              minLength: 56,
              maxLength: 56,
              pattern: "^G",
            },
            signature: { type: "string" },
            originalMessage: { type: "string" },
          },
        },
      },
    },
    async (request, reply) => {
      const parsed = VerifyAuthBody.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: "Invalid request body",
          message:
            "Invalid public key, signature, or original message format",
        });
      }

      try {
        const { publicKey, signature, originalMessage } = parsed.data;
        const result = await authController.verifySignature(
          publicKey,
          signature,
          originalMessage
        );

        const isProd = process.env["NODE_ENV"] === "production";
        const cookieParts = [
          `auth_token=${encodeURIComponent(result.token)}`,
          "HttpOnly",
          "Path=/",
          "SameSite=Lax",
          `Max-Age=${24 * 60 * 60}`,
          ...(isProd ? ["Secure"] : []),
        ];
        reply.header("Set-Cookie", cookieParts.join("; "));

        return reply.send(result);
      } catch (error) {
        fastify.log.error(error, "Failed to verify signature");
        return reply.status(401).send({
          success: false,
          error: "Authentication failed",
          message:
            error instanceof Error
              ? error.message
              : "Signature verification failed",
        });
      }
    }
  );

  fastify.post("/logout", async (_request, reply) => {
    reply.header(
      "Set-Cookie",
      "auth_token=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0"
    );
    return reply.send({ success: true, message: "Logged out" });
  });
};
