import {
  organizationService,
  type PaginatedOrgsResponse,
} from "../services/OrganizationService.js";
import { payoutService } from "../services/PayoutService.js";
import { stellarService } from "../services/stellarService.js";

export interface OrgResponse {
  id: string;
  name: string;
  admin: string;
  admins: string[];
  metadataCid?: string | undefined;
}

export interface MaintainersResponse {
  orgId: string;
  maintainers: string[];
  count: number;
}

export interface BalanceResponse {
  maintainer: string;
  claimableStroops: string;
  claimableXlm: string;
}

export interface BudgetResponse {
  orgId: string;
  budgetStroops: string;
  budgetXlm: string;
}

export interface UnsignedTransactionResponse {
  transactionXdr: string;
}

export interface SubmitTransactionResponse {
  success: boolean;
  transactionHash: string | undefined;
}

export const contractController = {
  async getOrganizations(
    page: number,
    limit: number,
    search?: string
  ): Promise<PaginatedOrgsResponse> {
    return organizationService.getOrganizations(page, limit, search);
  },

  async prepareRegisterOrganization(
    id: string,
    name: string,
    admin: string
  ): Promise<UnsignedTransactionResponse> {
    return organizationService.prepareRegisterOrganization(id, name, admin);
  },

  async getOrganization(orgId: string): Promise<OrgResponse> {
    return organizationService.getOrganization(orgId);
  },

  async getMaintainers(orgId: string): Promise<MaintainersResponse> {
    const maintainers = await organizationService.getMaintainers(orgId);
    return {
      orgId,
      maintainers,
      count: maintainers.length,
    };
  },

  async getOrgBudget(orgId: string): Promise<BudgetResponse> {
    return organizationService.getOrgBudget(orgId);
  },

  async getClaimableBalance(
    maintainerAddress: string
  ): Promise<BalanceResponse> {
    return payoutService.getClaimableBalance(maintainerAddress);
  },

  async prepareFundOrg(
    orgId: string,
    fromAddress: string,
    amountStroops: string
  ): Promise<UnsignedTransactionResponse> {
    return payoutService.prepareFundOrg(orgId, fromAddress, amountStroops);
  },

  async prepareAllocatePayout(
    adminAddress: string,
    orgId: string,
    maintainerAddress: string,
    amountStroops: string,
    unlockTimestamp = 0
  ): Promise<UnsignedTransactionResponse> {
    return payoutService.prepareAllocatePayout(
      adminAddress,
      orgId,
      maintainerAddress,
      amountStroops,
      unlockTimestamp
    );
  },

  async createClaimTransaction(
    maintainerAddress: string
  ): Promise<UnsignedTransactionResponse> {
    const transactionXdr =
      await stellarService.createClaimPayoutTransaction(maintainerAddress);
    return { transactionXdr };
  },

  async submitTransaction(
    signedTransaction: string
  ): Promise<SubmitTransactionResponse> {
    const result = await stellarService.submitTransaction(signedTransaction);
    return {
      success: result.success,
      transactionHash: result.transactionHash,
    };
  },
} as const;
