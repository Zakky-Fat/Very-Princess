/**
 * @file contractTypes.ts
 * @description Frontend domain types re-exported from `@very-princess/types`
 * plus UI-specific view models.
 */

export type {
  Maintainer,
  Organization as SharedOrganization,
  OrgId,
  StellarAddress,
} from "@very-princess/types";

import type { Organization as SharedOrganization } from "@very-princess/types";

/**
 * Frontend representation of an on-chain Organization.
 * Extends `@very-princess/types` Organization with a primary `admin` getter field.
 */
export interface Organization extends SharedOrganization {
  /** Primary administrator (first address in `admins`). */
  admin: string;
}

/** Claimable balance for a maintainer, enriched with XLM conversion. */
export interface MaintainerBalance {
  address: string;
  stroops: bigint;
  xlm: string;
  isPending?: boolean;
}
