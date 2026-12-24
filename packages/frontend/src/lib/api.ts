/**
 * @file api.ts
 * @description Backend REST API client for very-princess.
 */

import type { PaginatedOrgsResponse } from "@very-princess/types";

const BACKEND_ORIGIN =
  process.env["NEXT_PUBLIC_BACKEND_URL"] ??
  process.env["NEXT_PUBLIC_API_URL"] ??
  "http://localhost:3001";

const API_BASE = BACKEND_ORIGIN.endsWith("/api")
  ? BACKEND_ORIGIN
  : `${BACKEND_ORIGIN}/api`;

export type Org = PaginatedOrgsResponse["data"][number];
export type PaginatedResponse<T> = {
  data: T[];
  meta: PaginatedOrgsResponse["meta"];
};

export interface TopMaintainer {
  address: string;
  totalEarningsXlm: string;
  totalEarningsStroops: string;
  organizationsAssisted: number;
}

export async function fetchOrganizations(
  page = 1,
  limit = 10,
  search?: string
): Promise<PaginatedOrgsResponse> {
  const params = new URLSearchParams({
    page: page.toString(),
    limit: limit.toString(),
  });

  if (search) {
    params.append("search", search);
  }

  const response = await fetch(`${API_BASE}/v1/contract/orgs?${params}`);
  if (!response.ok) {
    throw new Error(`Failed to fetch organizations: ${response.statusText}`);
  }
  return response.json() as Promise<PaginatedOrgsResponse>;
}

export async function fetchTopMaintainers(): Promise<TopMaintainer[]> {
  const response = await fetch(`${API_BASE}/stats/top-maintainers`);
  if (!response.ok) {
    throw new Error(`Failed to fetch leaderboard: ${response.statusText}`);
  }
  return response.json() as Promise<TopMaintainer[]>;
}

/**
 * Prepares an unsigned `register_org` Soroban transaction XDR on the backend.
 * The returned XDR is signed client-side with Freighter and submitted via `submitSignedXdr`.
 */
export async function prepareRegisterOrganization(
  id: string,
  name: string,
  admin: string
): Promise<{ transactionXdr: string }> {
  const response = await fetch(`${API_BASE}/v1/contract/orgs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, name, admin }),
  });
  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new Error(
      errorData.message ||
        `Failed to prepare organization registration: ${response.statusText}`
    );
  }
  return response.json() as Promise<{ transactionXdr: string }>;
}

export async function submitSignedXdr(
  signedTransaction: string
): Promise<{ success: boolean; transactionHash?: string }> {
  const response = await fetch(`${API_BASE}/v1/contract/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ signedTransaction }),
  });
  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new Error(
      errorData.message ||
        `Failed to submit signed transaction: ${response.statusText}`
    );
  }
  return response.json() as Promise<{
    success: boolean;
    transactionHash?: string;
  }>;
}
