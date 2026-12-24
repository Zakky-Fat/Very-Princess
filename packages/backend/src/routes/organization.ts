/**
 * @file organization.ts
 * @description HTTP routes for organization details and IPFS metadata uploads.
 * Registered at: /api/org
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { stellarService } from "../services/stellarService.js";
import { organizationService } from "../services/OrganizationService.js";
import { safeGet, safeSet } from "../services/cache.js";
import {
  apiKeyAuthPreHandler,
  checkOrganizationAccess,
} from "../plugins/apiKeyAuth.js";
import { requireJwtAuth } from "../plugins/authMiddleware.js";

const UploadMetadataSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().min(1).max(2000),
  logoBase64: z.string().optional(),
});

const OrgIdParam = z.object({
  id: z.string().min(1).max(32),
});

export const organizationRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get<{ Params: z.infer<typeof OrgIdParam> }>(
    "/:id",
    {
      preHandler: apiKeyAuthPreHandler,
      schema: {
        description: "Get organization details directly from Soroban contract",
        tags: ["Organizations"],
        params: {
          type: "object",
          properties: {
            id: { type: "string", minLength: 1, maxLength: 32 },
          },
          required: ["id"],
        },
      },
    },
    async (request, reply) => {
      const parsed = OrgIdParam.safeParse(request.params);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid organization ID",
          message: "Organization ID must be between 1 and 32 characters",
        });
      }

      const { id } = parsed.data;
      if (!checkOrganizationAccess(request, id)) {
        return reply.status(403).send({
          error: "Forbidden",
          message: "API key does not have access to this organization",
        });
      }

      const cacheKey = `org_details:${id}`;
      const cachedResult = await safeGet(cacheKey);
      if (cachedResult) {
        try {
          return reply.send(JSON.parse(cachedResult));
        } catch {
          // Cache corrupted; continue to contract query
        }
      }

      try {
        const orgDetails = await stellarService.readOrganizationDetails(id);
        await safeSet(cacheKey, JSON.stringify(orgDetails), 5);
        return reply.send(orgDetails);
      } catch (error) {
        fastify.log.error(error, `Failed to fetch organization details for ${id}`);
        if (error instanceof Error && error.message.includes("not found")) {
          return reply.status(404).send({
            error: "Organization not found",
            message: `Organization '${id}' does not exist in the contract`,
          });
        }
        return reply.status(500).send({
          error: "Failed to fetch organization details",
          message: "Unable to query the Soroban contract.",
        });
      }
    }
  );

  /**
   * POST /upload-metadata
   * Uploads organization metadata to IPFS via Pinata. Requires SIWS JWT auth.
   */
  fastify.post<{ Body: z.infer<typeof UploadMetadataSchema> }>(
    "/upload-metadata",
    {
      preHandler: requireJwtAuth,
      schema: {
        description: "Upload organization metadata to IPFS",
        tags: ["Organizations"],
        body: {
          type: "object",
          properties: {
            name: { type: "string" },
            description: { type: "string" },
            logoBase64: { type: "string" },
          },
          required: ["name", "description"],
        },
      },
    },
    async (request, reply) => {
      const parsed = UploadMetadataSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid request body",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      try {
        const { name, description, logoBase64 } = parsed.data;
        const cid = await organizationService.uploadMetadata(
          name,
          description,
          logoBase64
        );
        return reply.send({ cid });
      } catch (error) {
        fastify.log.error(error, "IPFS upload failed");
        return reply.status(500).send({
          error: "Failed to upload metadata to IPFS",
          message: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }
  );
};
