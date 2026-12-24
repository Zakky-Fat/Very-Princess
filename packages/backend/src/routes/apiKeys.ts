/**
 * @file apiKeys.ts
 * @description HTTP route definitions for organization API key management.
 * Registered at: /api/org
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { ApiKeyService } from "../services/apiKeyService.js";
import {
  isOrganizationAdmin,
  requireJwtAuth,
} from "../plugins/authMiddleware.js";

const OrgIdParam = z.object({
  orgId: z.string().min(1).max(32),
});

const ApiKeyIdParam = z.object({
  id: z.string().cuid(),
});

const CreateApiKeyBody = z.object({
  name: z.string().max(100).optional(),
});

const UpdateApiKeyBody = z.object({
  name: z.string().min(1).max(100),
});

export const apiKeyRoutes: FastifyPluginAsync = async (fastify) => {
  const apiKeyService = new ApiKeyService();

  fastify.addHook("preHandler", requireJwtAuth);

  fastify.get<{ Params: z.infer<typeof OrgIdParam> }>(
    "/:orgId/api-keys",
    async (request, reply) => {
      const parsed = OrgIdParam.safeParse(request.params);
      if (!parsed.success) {
        return reply.status(400).send({
          success: false,
          error: "Invalid organization ID",
          message: "Organization ID must be between 1 and 32 characters",
        });
      }

      const { orgId } = parsed.data;
      const publicKey = request.user!.publicKey;

      try {
        if (!(await isOrganizationAdmin(orgId, publicKey))) {
          return reply.status(403).send({
            success: false,
            error: "Forbidden",
            message: "Only organization admins can view API keys",
          });
        }

        const apiKeys = await apiKeyService.listApiKeys(orgId);
        return reply.send({ success: true, data: apiKeys });
      } catch (error) {
        fastify.log.error(error, "Failed to list API keys");
        return reply.status(500).send({
          success: false,
          error: "Failed to list API keys",
          message:
            error instanceof Error ? error.message : "Internal server error",
        });
      }
    }
  );

  fastify.post<{
    Params: z.infer<typeof OrgIdParam>;
    Body: z.infer<typeof CreateApiKeyBody>;
  }>("/:orgId/api-keys", async (request, reply) => {
    const parsedOrg = OrgIdParam.safeParse(request.params);
    const parsedBody = CreateApiKeyBody.safeParse(request.body ?? {});
    if (!parsedOrg.success || !parsedBody.success) {
      return reply.status(400).send({
        success: false,
        error: "Invalid request",
        message: "Invalid organization ID or request body",
      });
    }

    const { orgId } = parsedOrg.data;
    const publicKey = request.user!.publicKey;

    try {
      if (!(await isOrganizationAdmin(orgId, publicKey))) {
        return reply.status(403).send({
          success: false,
          error: "Forbidden",
          message: "Only organization admins can create API keys",
        });
      }

      const result = await apiKeyService.generateApiKey(
        orgId,
        parsedBody.data.name
      );
      return reply.status(201).send({ success: true, data: result });
    } catch (error) {
      fastify.log.error(error, "Failed to generate API key");
      return reply.status(500).send({
        success: false,
        error: "Failed to generate API key",
        message:
          error instanceof Error ? error.message : "Internal server error",
      });
    }
  });

  fastify.delete<{
    Params: z.infer<typeof OrgIdParam> & z.infer<typeof ApiKeyIdParam>;
  }>("/:orgId/api-keys/:id", async (request, reply) => {
    const parsedOrg = OrgIdParam.safeParse({ orgId: request.params.orgId });
    const parsedKey = ApiKeyIdParam.safeParse({ id: request.params.id });
    if (!parsedOrg.success || !parsedKey.success) {
      return reply.status(400).send({
        success: false,
        error: "Invalid parameters",
        message: "Invalid organization ID or API key ID",
      });
    }

    const { orgId } = parsedOrg.data;
    const { id } = parsedKey.data;
    const publicKey = request.user!.publicKey;

    try {
      if (!(await isOrganizationAdmin(orgId, publicKey))) {
        return reply.status(403).send({
          success: false,
          error: "Forbidden",
          message: "Only organization admins can revoke API keys",
        });
      }

      const success = await apiKeyService.revokeApiKey(orgId, id);
      if (!success) {
        return reply.status(404).send({
          success: false,
          error: "Not found",
          message: "API key not found or does not belong to this organization",
        });
      }

      return reply.send({
        success: true,
        message: "API key revoked successfully",
      });
    } catch (error) {
      fastify.log.error(error, "Failed to revoke API key");
      return reply.status(500).send({
        success: false,
        error: "Failed to revoke API key",
        message:
          error instanceof Error ? error.message : "Internal server error",
      });
    }
  });

  fastify.put<{
    Params: z.infer<typeof OrgIdParam> & z.infer<typeof ApiKeyIdParam>;
    Body: z.infer<typeof UpdateApiKeyBody>;
  }>("/:orgId/api-keys/:id", async (request, reply) => {
    const parsedOrg = OrgIdParam.safeParse({ orgId: request.params.orgId });
    const parsedKey = ApiKeyIdParam.safeParse({ id: request.params.id });
    const parsedBody = UpdateApiKeyBody.safeParse(request.body);
    if (!parsedOrg.success || !parsedKey.success || !parsedBody.success) {
      return reply.status(400).send({
        success: false,
        error: "Invalid parameters",
        message: "Invalid organization ID, API key ID, or request body",
      });
    }

    const { orgId } = parsedOrg.data;
    const { id } = parsedKey.data;
    const { name } = parsedBody.data;
    const publicKey = request.user!.publicKey;

    try {
      if (!(await isOrganizationAdmin(orgId, publicKey))) {
        return reply.status(403).send({
          success: false,
          error: "Forbidden",
          message: "Only organization admins can update API keys",
        });
      }

      const success = await apiKeyService.updateApiKeyName(orgId, id, name);
      if (!success) {
        return reply.status(404).send({
          success: false,
          error: "Not found",
          message: "API key not found or does not belong to this organization",
        });
      }

      return reply.send({
        success: true,
        message: "API key updated successfully",
      });
    } catch (error) {
      fastify.log.error(error, "Failed to update API key");
      return reply.status(500).send({
        success: false,
        error: "Failed to update API key",
        message:
          error instanceof Error ? error.message : "Internal server error",
      });
    }
  });
};
