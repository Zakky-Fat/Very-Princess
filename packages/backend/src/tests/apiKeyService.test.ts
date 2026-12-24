import { beforeEach, describe, expect, it, vi } from "vitest";

const records = new Map<
  string,
  {
    id: string;
    organizationId: string;
    hashedKey: string;
    name: string | null;
    isActive: boolean;
    lastUsedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }
>();

vi.mock("../services/db.js", () => ({
  prisma: {
    apiKey: {
      findFirst: vi.fn(async ({ where }: { where: { hashedKey?: string; isActive?: boolean } }) => {
        for (const rec of records.values()) {
          if (
            (!where.hashedKey || rec.hashedKey === where.hashedKey) &&
            (where.isActive === undefined || rec.isActive === where.isActive)
          ) {
            return rec;
          }
        }
        return null;
      }),
      create: vi.fn(async ({ data }: { data: { organizationId: string; hashedKey: string; name: string | null; isActive: boolean } }) => {
        const now = new Date();
        const rec = {
          id: `ck_${records.size + 1}`,
          organizationId: data.organizationId,
          hashedKey: data.hashedKey,
          name: data.name,
          isActive: data.isActive,
          lastUsedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        records.set(rec.id, rec);
        return rec;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: { lastUsedAt?: Date } }) => {
        const rec = records.get(where.id)!;
        if (data.lastUsedAt) rec.lastUsedAt = data.lastUsedAt;
        return rec;
      }),
      updateMany: vi.fn(async ({ where, data }: { where: { id: string; organizationId: string }; data: { isActive?: boolean; name?: string } }) => {
        const rec = records.get(where.id);
        if (!rec || rec.organizationId !== where.organizationId) {
          return { count: 0 };
        }
        if (data.isActive !== undefined) rec.isActive = data.isActive;
        if (data.name !== undefined) rec.name = data.name;
        return { count: 1 };
      }),
    },
  },
}));

import { ApiKeyService } from "../services/apiKeyService.js";

describe("ApiKeyService", () => {
  const service = new ApiKeyService();

  beforeEach(() => {
    records.clear();
  });

  it("generates a 32-character alphanumeric key, validates it, and revokes it", async () => {
    const generated = await service.generateApiKey("stellar", "CI Key");
    expect(generated.plainTextKey).toMatch(/^[a-zA-Z0-9]{32}$/);
    expect(generated.apiKey.organizationId).toBe("stellar");
    expect(generated.apiKey.name).toBe("CI Key");

    const validated = await service.validateApiKey(generated.plainTextKey);
    expect(validated).not.toBeNull();
    expect(validated?.organizationId).toBe("stellar");

    const revoked = await service.revokeApiKey("stellar", generated.apiKey.id);
    expect(revoked).toBe(true);

    const afterRevoke = await service.validateApiKey(generated.plainTextKey);
    expect(afterRevoke).toBeNull();
  });
});
