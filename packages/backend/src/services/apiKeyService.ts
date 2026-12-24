/**
 * @file apiKeyService.ts
 * @description Service for managing API keys with secure generation and SHA-256 hashing.
 */

import crypto from "node:crypto";
import { prisma } from "./db.js";

export interface ApiKeyData {
  id: string;
  organizationId: string;
  name?: string | undefined;
  isActive: boolean;
  lastUsedAt?: Date | undefined;
  createdAt: Date;
  updatedAt: Date;
}

export interface GeneratedApiKey {
  plainTextKey: string;
  apiKey: ApiKeyData;
}

class ApiKeyService {
  private prisma = prisma;

  /**
   * Generate a cryptographically secure 32-character alphanumeric API key.
   */
  private createRandomKey(): string {
    let key = "";
    while (key.length < 32) {
      key += crypto
        .randomBytes(24)
        .toString("base64")
        .replace(/[^a-zA-Z0-9]/g, "");
    }
    return key.substring(0, 32);
  }

  /**
   * Hash an API key using SHA-256 for secure storage.
   */
  hashApiKey(apiKey: string): string {
    return crypto.createHash("sha256").update(apiKey).digest("hex");
  }

  /**
   * Generate a new API key for an organization.
   * Returns the plain text key (shown only once) and the stored record.
   */
  async generateApiKey(
    organizationId: string,
    name?: string
  ): Promise<GeneratedApiKey> {
    const plainTextKey = this.createRandomKey();
    const hashedKey = this.hashApiKey(plainTextKey);

    const existingKey = await this.prisma.apiKey.findFirst({
      where: {
        organizationId,
        hashedKey,
        isActive: true,
      },
    });

    if (existingKey) {
      return this.generateApiKey(organizationId, name);
    }

    const apiKey = await this.prisma.apiKey.create({
      data: {
        organizationId,
        hashedKey,
        name: name ?? null,
        isActive: true,
      },
    });

    return {
      plainTextKey,
      apiKey: {
        id: apiKey.id,
        organizationId: apiKey.organizationId,
        name: apiKey.name ?? undefined,
        isActive: apiKey.isActive,
        lastUsedAt: apiKey.lastUsedAt ?? undefined,
        createdAt: apiKey.createdAt,
        updatedAt: apiKey.updatedAt,
      },
    };
  }

  /**
   * Validate an API key and update its lastUsedAt timestamp.
   */
  async validateApiKey(apiKey: string): Promise<ApiKeyData | null> {
    const hashedKey = this.hashApiKey(apiKey);

    const keyRecord = await this.prisma.apiKey.findFirst({
      where: {
        hashedKey,
        isActive: true,
      },
    });

    if (!keyRecord) {
      return null;
    }

    const updated = await this.prisma.apiKey.update({
      where: { id: keyRecord.id },
      data: { lastUsedAt: new Date() },
    });

    return {
      id: updated.id,
      organizationId: updated.organizationId,
      name: updated.name ?? undefined,
      isActive: updated.isActive,
      lastUsedAt: updated.lastUsedAt ?? undefined,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  }

  /**
   * List all API keys for an organization (excluding the actual secrets).
   */
  async listApiKeys(organizationId: string): Promise<ApiKeyData[]> {
    const apiKeys = await this.prisma.apiKey.findMany({
      where: { organizationId },
      orderBy: { createdAt: "desc" },
    });

    return apiKeys.map((key) => ({
      id: key.id,
      organizationId: key.organizationId,
      name: key.name ?? undefined,
      isActive: key.isActive,
      lastUsedAt: key.lastUsedAt ?? undefined,
      createdAt: key.createdAt,
      updatedAt: key.updatedAt,
    }));
  }

  /**
   * Revoke an API key (soft delete by setting isActive to false).
   */
  async revokeApiKey(
    organizationId: string,
    apiKeyId: string
  ): Promise<boolean> {
    const result = await this.prisma.apiKey.updateMany({
      where: {
        id: apiKeyId,
        organizationId,
      },
      data: {
        isActive: false,
      },
    });

    return result.count > 0;
  }

  /**
   * Update the display name of an API key.
   */
  async updateApiKeyName(
    organizationId: string,
    apiKeyId: string,
    name: string
  ): Promise<boolean> {
    const result = await this.prisma.apiKey.updateMany({
      where: {
        id: apiKeyId,
        organizationId,
      },
      data: {
        name,
      },
    });

    return result.count > 0;
  }
}

export { ApiKeyService };
export default ApiKeyService;
