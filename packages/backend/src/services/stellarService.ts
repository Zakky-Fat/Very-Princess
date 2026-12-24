/**
 * @file stellarService.ts
 * @description Core Stellar / Soroban service layer.
 *
 * Strictly non-custodial: this service NEVER handles secret keys.
 * All state-changing operations return unsigned, simulated XDR envelopes
 * to be signed client-side via Freighter and submitted through `submitTransaction`.
 */

import {
  BASE_FEE,
  Contract,
  Horizon,
  Keypair,
  SorobanRpc,
  TransactionBuilder,
  nativeToScVal,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import {
  CONTRACT_ID,
  HORIZON_URL,
  NETWORK_PASSPHRASE,
  PROFILE_START_LEDGER,
  RPC_URL,
} from "../config/env.js";
import { withRetry } from "../utils/retry.js";
import {
  decodeBase64Xdr,
  decodeI128ToBigInt,
  stroopsToXlm,
} from "../utils/xdrDecoder.js";
import type {
  AccountInfo,
  ContractCallResult,
  Organization,
  PayoutEvent,
  ProfileStats,
} from "@very-princess/types";

export type { AccountInfo, ContractCallResult, Organization, PayoutEvent, ProfileStats };

export interface NormalizedOrganization extends Organization {
  /** Primary administrator (first element of `admins`) for compatibility. */
  admin: string;
}

export interface MaintainerPendingPayout {
  orgId: string;
  amountStroops: string;
  amountXlm: string;
}

function normalizeOrganization(raw: Record<string, unknown>): NormalizedOrganization {
  const rawAdmins = raw["admins"];
  let admins: string[] = [];
  if (Array.isArray(rawAdmins)) {
    admins = rawAdmins.map((a) => String(a));
  } else if (raw["admin"]) {
    admins = [String(raw["admin"])];
  }

  const normalized: NormalizedOrganization = {
    id: String(raw["id"] ?? ""),
    name: String(raw["name"] ?? ""),
    admins,
    admin: admins[0] ?? "",
  };
  if (raw["metadata_cid"]) {
    normalized.metadataCid = String(raw["metadata_cid"]);
  }
  return normalized;
}

export class StellarService {
  private readonly horizon: Horizon.Server;
  private readonly rpcServer: SorobanRpc.Server;

  constructor() {
    this.horizon = new Horizon.Server(HORIZON_URL, {
      allowHttp: HORIZON_URL.startsWith("http://"),
    });

    this.rpcServer = new SorobanRpc.Server(RPC_URL, {
      allowHttp: RPC_URL.startsWith("http://"),
    });
  }

  private getContract(): Contract {
    if (!CONTRACT_ID) {
      throw new Error("CONTRACT_ID environment variable is not configured.");
    }
    return new Contract(CONTRACT_ID);
  }

  private async _callWithRetry<T>(fn: () => Promise<T>): Promise<T> {
    return withRetry(fn, {
      onRetry: (_error, attempt) => {
        if (attempt >= 3) {
          console.error(
            `[CRITICAL] Stellar RPC rate limit backoff exceeded 3 attempts (attempt ${attempt})`
          );
        } else {
          console.warn(`[Stellar] Rate limited. Retrying... (attempt ${attempt})`);
        }
      },
    });
  }

  // ── Horizon (Account) Operations ─────────────────────────────────────────

  async getAccountInfo(publicKey: string): Promise<AccountInfo> {
    const account = await this._callWithRetry(() =>
      this.horizon.loadAccount(publicKey)
    );
    return {
      id: account.id,
      sequence: account.sequenceNumber(),
      balances: account.balances,
    };
  }

  // ── Soroban Read Operations ───────────────────────────────────────────────

  async readClaimableBalance(maintainerAddress: string): Promise<bigint> {
    const result = await this._simulateContractCall("get_claimable_balance", [
      nativeToScVal(maintainerAddress, { type: "address" }),
    ]);
    return BigInt(scValToNative(result) as bigint | number | string);
  }

  async readOrganization(orgId: string): Promise<NormalizedOrganization> {
    const result = await this._simulateContractCall("get_org", [
      nativeToScVal(orgId, { type: "symbol" }),
    ]);
    const raw = scValToNative(result) as Record<string, unknown>;
    return normalizeOrganization(raw);
  }

  async readAllOrganizations(): Promise<string[]> {
    const topic0 = nativeToScVal("VeryPrincess", { type: "symbol" }).toXDR(
      "base64"
    );
    const topic1 = nativeToScVal("org_registered", { type: "symbol" }).toXDR(
      "base64"
    );

    const eventsResponse = await this._callWithRetry(() =>
      this.rpcServer.getEvents({
        startLedger: PROFILE_START_LEDGER,
        filters: [
          {
            type: "contract",
            contractIds: [CONTRACT_ID],
            topics: [[topic0, topic1]],
          },
        ],
        limit: 1000,
      })
    );

    const orgIds = new Set<string>();
    for (const event of eventsResponse.events ?? []) {
      try {
        if (event.topic[2]) {
          const orgId = scValToNative(event.topic[2]) as string;
          orgIds.add(orgId);
        } else if (event.value) {
          const val = scValToNative(event.value) as unknown;
          if (Array.isArray(val) && val[0]) {
            orgIds.add(String(val[0]));
          } else if (typeof val === "string") {
            orgIds.add(val);
          }
        }
      } catch {
        // Skip malformed events
      }
    }

    return [...orgIds];
  }

  async readMaintainers(orgId: string): Promise<string[]> {
    const result = await this._simulateContractCall("get_maintainers", [
      nativeToScVal(orgId, { type: "symbol" }),
    ]);
    return (scValToNative(result) as string[]) ?? [];
  }

  async readOrgBudget(orgId: string): Promise<bigint> {
    const result = await this._simulateContractCall("get_org_budget", [
      nativeToScVal(orgId, { type: "symbol" }),
    ]);
    return BigInt(scValToNative(result) as bigint | number | string);
  }

  async readOrganizationDetails(orgId: string): Promise<{
    id: string;
    name: string;
    admin: string;
    admins: string[];
    budgetStroops: string;
    budgetXlm: string;
    metadataCid?: string | undefined;
  }> {
    const [orgData, budgetStroops] = await Promise.all([
      this.readOrganization(orgId),
      this.readOrgBudget(orgId),
    ]);

    return {
      id: orgData.id,
      name: orgData.name,
      admin: orgData.admin,
      admins: orgData.admins,
      budgetStroops: budgetStroops.toString(),
      budgetXlm: stroopsToXlm(budgetStroops),
      metadataCid: orgData.metadataCid,
    };
  }

  async readProfileStats(maintainerAddress: string): Promise<ProfileStats> {
    const addressXdr = nativeToScVal(maintainerAddress, {
      type: "address",
    }).toXDR("base64");

    const eventsResponse = await this._callWithRetry(() =>
      this.rpcServer.getEvents({
        startLedger: PROFILE_START_LEDGER,
        filters: [
          {
            type: "contract",
            contractIds: [CONTRACT_ID],
            topics: [["*", addressXdr]],
          },
        ],
        limit: 200,
      })
    );

    const payouts: PayoutEvent[] = [];
    const orgSet = new Set<string>();
    let totalStroops = 0n;

    for (const event of eventsResponse.events ?? []) {
      try {
        const orgId = event.topic[2]
          ? (scValToNative(event.topic[2]) as string)
          : "unknown";

        const valueScVal =
          typeof event.value === "string"
            ? decodeBase64Xdr(event.value)
            : (event.value as xdr.ScVal);
        const amount = decodeI128ToBigInt(valueScVal);

        orgSet.add(orgId);
        totalStroops += amount;
        payouts.push({
          orgId,
          amountStroops: amount,
          ledger: event.ledger,
          ledgerClosedAt: event.ledgerClosedAt,
          txHash: event.txHash,
        });
      } catch {
        // Skip malformed events
      }
    }

    payouts.sort((a, b) => b.ledger - a.ledger);

    return {
      address: maintainerAddress,
      totalStroops,
      totalXlm: stroopsToXlm(totalStroops),
      orgIds: [...orgSet],
      payouts,
    };
  }

  /**
   * Returns pending claimable payout summary for a maintainer address.
   */
  async getMaintainerPayouts(
    maintainerAddress: string
  ): Promise<MaintainerPendingPayout[]> {
    const balance = await this.readClaimableBalance(maintainerAddress);
    if (balance <= 0n) {
      return [];
    }

    let orgId = "unknown";
    try {
      const maintainerResult = await this._simulateContractCall(
        "get_maintainer",
        [nativeToScVal(maintainerAddress, { type: "address" })]
      );
      const maintainer = scValToNative(maintainerResult) as {
        org_id?: string;
      };
      if (maintainer?.org_id) {
        orgId = String(maintainer.org_id);
      }
    } catch {
      // Maintainer may not have a single org mapping
    }

    return [
      {
        orgId,
        amountStroops: balance.toString(),
        amountXlm: stroopsToXlm(balance),
      },
    ];
  }

  async getContractState(contractId: string): Promise<Record<string, unknown>> {
    const ledger = await this._callWithRetry(() =>
      this.rpcServer.getLatestLedger()
    );
    return {
      contractId,
      ledgerSequence: ledger.sequence,
      timestamp: new Date().toISOString(),
    };
  }

  async getEvents(
    startLedger: number,
    topics?: string[][],
    limit = 1000
  ): Promise<SorobanRpc.Api.GetEventsResponse> {
    return this._callWithRetry(() =>
      this.rpcServer.getEvents({
        startLedger,
        filters: [
          {
            type: "contract",
            contractIds: [CONTRACT_ID],
            topics: topics ?? [],
          },
        ],
        limit,
      })
    );
  }

  async getEventsInRange(
    startLedger: number,
    endLedger: number,
    topics?: string[][],
    limit = 1000
  ): Promise<SorobanRpc.Api.GetEventsResponse> {
    const response = await this._callWithRetry(() =>
      this.rpcServer.getEvents({
        startLedger,
        filters: [
          {
            type: "contract",
            contractIds: [CONTRACT_ID],
            topics: topics ?? [],
          },
        ],
        limit,
      })
    );
    return {
      ...response,
      events: (response.events ?? []).filter((e) => e.ledger <= endLedger),
    };
  }

  async getLatestLedger(): Promise<number> {
    const ledger = await this._callWithRetry(() =>
      this.rpcServer.getLatestLedger()
    );
    return ledger.sequence;
  }

  // ── Unsigned XDR Builders (Client-Side Signing via Freighter) ─────────────

  async createRegisterOrgTransaction(
    id: string,
    name: string,
    adminAddress: string
  ): Promise<string> {
    const args: xdr.ScVal[] = [
      nativeToScVal(id, { type: "symbol" }),
      nativeToScVal(name, { type: "string" }),
      nativeToScVal(adminAddress, { type: "address" }),
    ];
    return this._prepareUnsignedContractCall(adminAddress, "register_org", args);
  }

  async createFundOrgTransaction(
    orgId: string,
    fromAddress: string,
    amountStroops: bigint
  ): Promise<string> {
    return this._prepareUnsignedContractCall(fromAddress, "fund_org", [
      nativeToScVal(orgId, { type: "symbol" }),
      nativeToScVal(fromAddress, { type: "address" }),
      nativeToScVal(amountStroops, { type: "i128" }),
    ]);
  }

  async createAllocatePayoutTransaction(
    adminAddress: string,
    orgId: string,
    maintainerAddress: string,
    amountStroops: bigint,
    unlockTimestamp = 0
  ): Promise<string> {
    return this._prepareUnsignedContractCall(adminAddress, "allocate_payout", [
      nativeToScVal(adminAddress, { type: "address" }),
      nativeToScVal(orgId, { type: "symbol" }),
      nativeToScVal(maintainerAddress, { type: "address" }),
      nativeToScVal(amountStroops, { type: "i128" }),
      nativeToScVal(BigInt(unlockTimestamp), { type: "u64" }),
    ]);
  }

  async createClaimPayoutTransaction(
    maintainerAddress: string
  ): Promise<string> {
    return this._prepareUnsignedContractCall(
      maintainerAddress,
      "claim_payout",
      [nativeToScVal(maintainerAddress, { type: "address" })]
    );
  }

  /**
   * Submit a client-signed XDR transaction to Soroban RPC and poll for confirmation.
   */
  async submitTransaction(
    signedTransactionXdr: string
  ): Promise<ContractCallResult> {
    const transaction = TransactionBuilder.fromXDR(
      signedTransactionXdr,
      NETWORK_PASSPHRASE
    );

    const sendResult = await this._callWithRetry(() =>
      this.rpcServer.sendTransaction(transaction)
    );

    if (sendResult.status === "ERROR") {
      throw new Error(
        `Transaction failed: ${JSON.stringify(sendResult.errorResult ?? "Unknown error")}`
      );
    }

    let getResult = await this._callWithRetry(() =>
      this.rpcServer.getTransaction(sendResult.hash)
    );
    while (getResult.status === "NOT_FOUND") {
      await new Promise((r) => setTimeout(r, 1000));
      getResult = await this._callWithRetry(() =>
        this.rpcServer.getTransaction(sendResult.hash)
      );
    }

    if (getResult.status !== "SUCCESS") {
      throw new Error(`Transaction not successful: ${getResult.status}`);
    }

    return {
      success: true,
      value: getResult.returnValue
        ? scValToNative(getResult.returnValue)
        : undefined,
      transactionHash: sendResult.hash,
    };
  }

  // ── Internal Helpers ──────────────────────────────────────────────────────

  private async _simulateContractCall(
    functionName: string,
    args: xdr.ScVal[]
  ): Promise<xdr.ScVal> {
    const contract = this.getContract();
    const sourceKeypair = Keypair.random();
    const dummyAccount = {
      id: sourceKeypair.publicKey(),
      accountId: () => sourceKeypair.publicKey(),
      sequenceNumber: () => "0",
      incrementSequenceNumber: () => {},
    } as unknown as Horizon.AccountResponse;

    const tx = new TransactionBuilder(dummyAccount, {
      fee: BASE_FEE,
      networkPassphrase: NETWORK_PASSPHRASE,
    })
      .addOperation(contract.call(functionName, ...args))
      .setTimeout(30)
      .build();

    const simResult = await this._callWithRetry(() =>
      this.rpcServer.simulateTransaction(tx)
    );

    if (SorobanRpc.Api.isSimulationError(simResult)) {
      throw new Error(`Simulation failed: ${simResult.error}`);
    }

    const retval = (simResult.result as { retval?: xdr.ScVal } | undefined)
      ?.retval;
    if (!retval) {
      throw new Error(
        `Simulation returned no value for function '${functionName}'`
      );
    }

    return retval;
  }

  private async _prepareUnsignedContractCall(
    sourcePublicKey: string,
    functionName: string,
    args: xdr.ScVal[]
  ): Promise<string> {
    const contract = this.getContract();
    const account = await this._callWithRetry(() =>
      this.horizon.loadAccount(sourcePublicKey)
    );

    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: NETWORK_PASSPHRASE,
    })
      .addOperation(contract.call(functionName, ...args))
      .setTimeout(300)
      .build();

    const simResult = await this._callWithRetry(() =>
      this.rpcServer.simulateTransaction(tx)
    );

    if (SorobanRpc.Api.isSimulationError(simResult)) {
      throw new Error(`Simulation failed: ${simResult.error}`);
    }

    const preparedTx = SorobanRpc.assembleTransaction(tx, simResult).build();
    return preparedTx.toXDR();
  }
}

export const stellarService = new StellarService();
