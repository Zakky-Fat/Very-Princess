import { organizationRepository } from "../repositories/OrganizationRepository.js";
import { stellarService } from "./stellarService.js";
import { safeGet, safeSet } from "./cache.js";
import type { PaginatedOrgsResponse } from "@very-princess/types";
import { ipfsService } from "./ipfsService.js";

export type { PaginatedOrgsResponse };

export class OrganizationService {
  async getOrganizations(
    page: number,
    limit: number,
    search?: string
  ): Promise<PaginatedOrgsResponse> {
    const skip = (page - 1) * limit;
    const cacheKey = `orgs:page:${page}:limit:${limit}:search:${search || ""}`;

    if (page === 1) {
      const cached = await safeGet(cacheKey);
      if (cached) {
        return JSON.parse(cached) as PaginatedOrgsResponse;
      }
    }

    const [orgs, totalCount] = await Promise.all([
      organizationRepository.findMany(skip, limit, search),
      organizationRepository.count(search),
    ]);

    const orgsWithBudget = await Promise.all(
      orgs.map(async (org) => {
        try {
          const budget = await stellarService.readOrgBudget(org.id);
          return {
            id: org.id,
            name: org.name,
            admin: org.admin,
            publicBudget: budget.toString(),
          };
        } catch {
          return {
            id: org.id,
            name: org.name,
            admin: org.admin,
          };
        }
      })
    );

    const totalPages = Math.ceil(totalCount / limit);
    const response: PaginatedOrgsResponse = {
      data: orgsWithBudget,
      meta: {
        totalPages,
        currentPage: page,
        totalCount,
      },
    };

    if (page === 1) {
      await safeSet(cacheKey, JSON.stringify(response), 300);
    }

    return response;
  }

  /**
   * Builds an unsigned XDR transaction to register a new organization on-chain.
   * Signing happens client-side via Freighter.
   */
  async prepareRegisterOrganization(
    id: string,
    name: string,
    admin: string
  ): Promise<{ transactionXdr: string }> {
    const transactionXdr = await stellarService.createRegisterOrgTransaction(
      id,
      name,
      admin
    );
    return { transactionXdr };
  }

  async getOrganization(orgId: string) {
    const org = await stellarService.readOrganization(orgId);
    return {
      id: org.id,
      name: org.name,
      admin: org.admin,
      admins: org.admins,
      metadataCid: org.metadataCid,
    };
  }

  async getMaintainers(orgId: string) {
    return stellarService.readMaintainers(orgId);
  }

  async getOrgBudget(orgId: string) {
    const stroops = await stellarService.readOrgBudget(orgId);
    const xlm = (Number(stroops) / 10_000_000).toFixed(7);
    return {
      orgId,
      budgetStroops: stroops.toString(),
      budgetXlm: xlm,
    };
  }

  async uploadMetadata(
    name: string,
    description: string,
    logoBase64?: string
  ): Promise<string> {
    return ipfsService.uploadOrgMetadata(name, description, logoBase64);
  }
}

export const organizationService = new OrganizationService();
