/**
 * @file contract.ts
 * @description HTTP route definitions for the PayoutRegistry API.
 * Registered at: /api/v1/contract
 *
 * Strictly non-custodial: write endpoints prepare unsigned XDR envelopes for
 * client-side Freighter signing, and `/submit` broadcasts signed XDRs.
 */

import type { FastifyPluginAsync } from "fastify";
import { z } from "zod";
import { contractController } from "../controllers/contractController.js";
import { stellarService } from "../services/stellarService.js";

const RegisterOrgBody = z.object({
  id: z.string().min(1).max(9),
  name: z.string().min(1).max(64),
  admin: z.string().startsWith("G").length(56),
});

const FundOrgBody = z.object({
  fromAddress: z.string().startsWith("G").length(56),
  amountStroops: z.string().regex(/^\d+$/, "Must be a positive integer string"),
});

const AllocatePayoutBody = z.object({
  adminAddress: z.string().startsWith("G").length(56),
  orgId: z.string().min(1).max(32),
  maintainerAddress: z.string().startsWith("G").length(56),
  amountStroops: z.string().regex(/^\d+$/, "Must be a positive integer string"),
  unlockTimestamp: z.number().int().nonnegative().optional(),
});

const ClaimBody = z.object({
  maintainerAddress: z.string().startsWith("G").length(56),
});

const SubmitBody = z.object({
  signedTransaction: z.string().min(1),
});

export const contractRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get<{
    Querystring: { page?: string; limit?: string; search?: string };
  }>(
    "/orgs",
    {
      schema: {
        tags: ["Organizations"],
        querystring: {
          type: "object",
          properties: {
            page: { type: "string", default: "1" },
            limit: { type: "string", default: "10" },
            search: { type: "string" },
          },
        },
      },
    },
    async (request, reply) => {
      const page = Math.max(1, parseInt(request.query.page || "1", 10) || 1);
      const limit = Math.min(
        100,
        Math.max(1, parseInt(request.query.limit || "10", 10) || 10)
      );
      const result = await contractController.getOrganizations(
        page,
        limit,
        request.query.search
      );
      return reply.send(result);
    }
  );

  /**
   * POST /orgs
   * Prepares an unsigned `register_org` XDR transaction for client-side signing.
   */
  fastify.post<{ Body: z.infer<typeof RegisterOrgBody> }>(
    "/orgs",
    {
      schema: {
        tags: ["Organizations"],
        body: {
          type: "object",
          required: ["id", "name", "admin"],
          properties: {
            id: { type: "string", minLength: 1, maxLength: 9 },
            name: { type: "string", minLength: 1, maxLength: 64 },
            admin: { type: "string" },
          },
        },
      },
    },
    async (request, reply) => {
      const parsed = RegisterOrgBody.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid request body",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const { id, name, admin } = parsed.data;
      const result = await contractController.prepareRegisterOrganization(
        id,
        name,
        admin
      );
      return reply.status(200).send(result);
    }
  );

  fastify.get<{ Params: { orgId: string } }>(
    "/orgs/:orgId",
    {
      schema: {
        tags: ["Organizations"],
        params: {
          type: "object",
          properties: { orgId: { type: "string" } },
          required: ["orgId"],
        },
      },
    },
    async (request, reply) => {
      const org = await contractController.getOrganization(request.params.orgId);
      return reply.send(org);
    }
  );

  fastify.get<{ Params: { orgId: string } }>(
    "/orgs/:orgId/maintainers",
    {
      schema: {
        tags: ["Organizations"],
        params: {
          type: "object",
          properties: { orgId: { type: "string" } },
          required: ["orgId"],
        },
      },
    },
    async (request, reply) => {
      const result = await contractController.getMaintainers(
        request.params.orgId
      );
      return reply.send(result);
    }
  );

  fastify.get<{ Params: { orgId: string } }>(
    "/orgs/:orgId/budget",
    {
      schema: {
        tags: ["Organizations"],
        params: {
          type: "object",
          properties: { orgId: { type: "string" } },
          required: ["orgId"],
        },
      },
    },
    async (request, reply) => {
      const result = await contractController.getOrgBudget(request.params.orgId);
      return reply.send(result);
    }
  );

  /**
   * POST /orgs/:orgId/fund
   * Prepares an unsigned `fund_org` XDR transaction for client-side signing.
   */
  fastify.post<{ Params: { orgId: string } }>(
    "/orgs/:orgId/fund",
    {
      config: {
        rateLimit: { max: 10, timeWindow: "1 minute" },
      },
      schema: {
        tags: ["Organizations"],
        params: {
          type: "object",
          properties: { orgId: { type: "string" } },
          required: ["orgId"],
        },
        body: {
          type: "object",
          required: ["fromAddress", "amountStroops"],
          properties: {
            fromAddress: { type: "string" },
            amountStroops: { type: "string" },
          },
        },
      },
    },
    async (request, reply) => {
      const parsed = FundOrgBody.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid request body",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const result = await contractController.prepareFundOrg(
        request.params.orgId,
        parsed.data.fromAddress,
        parsed.data.amountStroops
      );
      return reply.status(200).send(result);
    }
  );

  fastify.get<{ Params: { address: string } }>(
    "/maintainers/:address/balance",
    {
      schema: {
        tags: ["Contracts"],
        params: {
          type: "object",
          properties: { address: { type: "string" } },
          required: ["address"],
        },
      },
    },
    async (request, reply) => {
      const result = await contractController.getClaimableBalance(
        request.params.address
      );
      return reply.send(result);
    }
  );

  /**
   * POST /payouts
   * Prepares an unsigned `allocate_payout` XDR transaction for client-side signing.
   */
  fastify.post(
    "/payouts",
    {
      config: {
        rateLimit: { max: 10, timeWindow: "1 minute" },
      },
      schema: {
        tags: ["Contracts"],
        body: {
          type: "object",
          required: [
            "adminAddress",
            "orgId",
            "maintainerAddress",
            "amountStroops",
          ],
          properties: {
            adminAddress: { type: "string" },
            orgId: { type: "string" },
            maintainerAddress: { type: "string" },
            amountStroops: { type: "string" },
            unlockTimestamp: { type: "integer" },
          },
        },
      },
    },
    async (request, reply) => {
      const parsed = AllocatePayoutBody.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid request body",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      const {
        adminAddress,
        orgId,
        maintainerAddress,
        amountStroops,
        unlockTimestamp,
      } = parsed.data;
      const result = await contractController.prepareAllocatePayout(
        adminAddress,
        orgId,
        maintainerAddress,
        amountStroops,
        unlockTimestamp
      );
      return reply.status(200).send(result);
    }
  );

  fastify.get<{ Params: { address: string } }>(
    "/maintainer/:address",
    {
      schema: {
        tags: ["Contracts"],
        params: {
          type: "object",
          properties: { address: { type: "string" } },
          required: ["address"],
        },
      },
    },
    async (request, reply) => {
      const payouts = await stellarService.getMaintainerPayouts(
        request.params.address
      );
      return reply.send(payouts);
    }
  );

  /**
   * POST /claim
   * Prepares an unsigned `claim_payout` XDR transaction for client-side signing.
   */
  fastify.post(
    "/claim",
    {
      schema: {
        tags: ["Contracts"],
        body: {
          type: "object",
          required: ["maintainerAddress"],
          properties: {
            maintainerAddress: { type: "string" },
          },
        },
      },
    },
    async (request, reply) => {
      const parsed = ClaimBody.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid request body",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      try {
        const result = await contractController.createClaimTransaction(
          parsed.data.maintainerAddress
        );
        return reply.send(result);
      } catch (error) {
        return reply.status(400).send({
          error: "Failed to create claim transaction",
          message: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }
  );

  /**
   * POST /submit
   * Submits a client-signed Soroban transaction XDR to the Stellar network.
   */
  fastify.post(
    "/submit",
    {
      schema: {
        tags: ["Contracts"],
        body: {
          type: "object",
          required: ["signedTransaction"],
          properties: {
            signedTransaction: { type: "string" },
          },
        },
      },
    },
    async (request, reply) => {
      const parsed = SubmitBody.safeParse(request.body);
      if (!parsed.success) {
        return reply.status(400).send({
          error: "Invalid request body",
          details: parsed.error.flatten().fieldErrors,
        });
      }

      try {
        const result = await contractController.submitTransaction(
          parsed.data.signedTransaction
        );
        return reply.send(result);
      } catch (error) {
        return reply.status(400).send({
          error: "Failed to submit transaction",
          message: error instanceof Error ? error.message : "Unknown error",
        });
      }
    }
  );
};
