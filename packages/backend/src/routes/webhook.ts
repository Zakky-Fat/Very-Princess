import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { webhookService } from "../services/WebhookService.js";
import {
  isOrganizationAdmin,
  requireJwtAuth,
} from "../plugins/authMiddleware.js";

const WebhookConfigBody = z.object({
  url: z.string().url(),
});

export const webhookRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.addHook("preHandler", requireJwtAuth);

  fastify.get<{ Params: { orgId: string } }>("/", async (request, reply) => {
    const { orgId } = request.params;
    const publicKey = request.user!.publicKey;

    try {
      if (!(await isOrganizationAdmin(orgId, publicKey))) {
        return reply.status(403).send({
          error: "Forbidden",
          message: "Only organization admins can manage webhooks",
        });
      }

      const config = await webhookService.getConfig(orgId);
      if (!config) {
        return reply.send({ url: "", hasSecret: false });
      }

      return reply.send({
        url: config.url,
        hasSecret: true,
        secret: "********************************",
      });
    } catch {
      return reply.status(500).send({ error: "Failed to fetch webhook config" });
    }
  });

  fastify.post<{ Params: { orgId: string } }>("/", async (request, reply) => {
    const { orgId } = request.params;
    const publicKey = request.user!.publicKey;
    const parsed = WebhookConfigBody.safeParse(request.body);
    if (!parsed.success) {
      return reply.status(400).send({
        error: "Invalid request body",
        details: parsed.error.flatten().fieldErrors,
      });
    }

    try {
      if (!(await isOrganizationAdmin(orgId, publicKey))) {
        return reply.status(403).send({
          error: "Forbidden",
          message: "Only organization admins can manage webhooks",
        });
      }

      const config = await webhookService.updateConfig(orgId, parsed.data.url);
      return reply.send(config);
    } catch {
      return reply.status(500).send({ error: "Failed to update webhook config" });
    }
  });

  fastify.get<{ Params: { orgId: string } }>(
    "/deliveries",
    async (request, reply) => {
      const { orgId } = request.params;
      const publicKey = request.user!.publicKey;

      try {
        if (!(await isOrganizationAdmin(orgId, publicKey))) {
          return reply.status(403).send({
            error: "Forbidden",
            message: "Only organization admins can view deliveries",
          });
        }

        const config = await webhookService.getConfig(orgId);
        return reply.send(config?.deliveries ?? []);
      } catch {
        return reply.status(500).send({ error: "Failed to fetch deliveries" });
      }
    }
  );

  fastify.post<{ Params: { orgId: string } }>(
    "/test",
    async (request, reply) => {
      const { orgId } = request.params;
      const publicKey = request.user!.publicKey;

      try {
        if (!(await isOrganizationAdmin(orgId, publicKey))) {
          return reply.status(403).send({
            error: "Forbidden",
            message: "Only organization admins can test webhooks",
          });
        }

        const result = await webhookService.sendTestWebhook(orgId);
        return reply.send(result);
      } catch (error) {
        return reply.status(500).send({
          error: "Test webhook failed",
          message: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }
  );

  fastify.get<{ Params: { orgId: string } }>(
    "/reveal",
    async (request, reply) => {
      const { orgId } = request.params;
      const publicKey = request.user!.publicKey;

      try {
        if (!(await isOrganizationAdmin(orgId, publicKey))) {
          return reply.status(403).send({
            error: "Forbidden",
            message: "Only organization admins can reveal secrets",
          });
        }

        const config = await webhookService.getConfig(orgId);
        return reply.send({ secret: config?.secret });
      } catch {
        return reply.status(500).send({ error: "Failed to reveal secret" });
      }
    }
  );
};
