import { stellarService } from "./stellarService.js";

export class PayoutService {
  async getClaimableBalance(maintainerAddress: string) {
    const stroops = await stellarService.readClaimableBalance(maintainerAddress);
    const xlm = (Number(stroops) / 10_000_000).toFixed(7);
    return {
      maintainer: maintainerAddress,
      claimableStroops: stroops.toString(),
      claimableXlm: xlm,
    };
  }

  /**
   * Prepares an unsigned `fund_org` Soroban transaction for client-side signing.
   */
  async prepareFundOrg(
    orgId: string,
    fromAddress: string,
    amountStroops: string
  ): Promise<{ transactionXdr: string }> {
    const transactionXdr = await stellarService.createFundOrgTransaction(
      orgId,
      fromAddress,
      BigInt(amountStroops)
    );
    return { transactionXdr };
  }

  /**
   * Prepares an unsigned `allocate_payout` Soroban transaction for client-side signing.
   */
  async prepareAllocatePayout(
    adminAddress: string,
    orgId: string,
    maintainerAddress: string,
    amountStroops: string,
    unlockTimestamp = 0
  ): Promise<{ transactionXdr: string }> {
    const transactionXdr = await stellarService.createAllocatePayoutTransaction(
      adminAddress,
      orgId,
      maintainerAddress,
      BigInt(amountStroops),
      unlockTimestamp
    );
    return { transactionXdr };
  }
}

export const payoutService = new PayoutService();
