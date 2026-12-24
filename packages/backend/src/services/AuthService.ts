/**
 * @file AuthService.ts
 * @description Authentication service for Sign-In With Stellar (SIWS).
 */

import { randomBytes } from "node:crypto";
import { APP_DOMAIN } from "../config/env.js";
import { safeSet, safeGet, safeDel } from "./cache.js";

export interface NonceResponse {
  message: string;
  nonce: string;
  expiresAt: number;
}

export interface StoredNonce {
  nonce: string;
  publicKey: string;
  expiresAt: number;
}

export class AuthService {
  private readonly NONCE_LENGTH = 32;
  private readonly NONCE_TTL_SECONDS = 5 * 60;
  private readonly domain: string;

  constructor(domain: string = APP_DOMAIN) {
    this.domain = domain;
  }

  private generateSecureNonce(): string {
    return randomBytes(this.NONCE_LENGTH).toString("hex");
  }

  private formatSIWSMessage(publicKey: string, nonce: string): string {
    return `${this.domain} wants you to sign in with your Stellar account:\n\n${publicKey}\n\nNonce: ${nonce}`;
  }

  private nonceKey(publicKey: string): string {
    return `siws_nonce:${publicKey}`;
  }

  async generateNonce(publicKey: string): Promise<NonceResponse> {
    if (!publicKey.startsWith("G") || publicKey.length !== 56) {
      throw new Error("Invalid Stellar public key format");
    }

    const nonce = this.generateSecureNonce();
    const expiresAt = Math.floor(Date.now() / 1000) + this.NONCE_TTL_SECONDS;
    const value: StoredNonce = { nonce, publicKey, expiresAt };

    await safeSet(
      this.nonceKey(publicKey),
      JSON.stringify(value),
      this.NONCE_TTL_SECONDS
    );

    const message = this.formatSIWSMessage(publicKey, nonce);
    return { message, nonce, expiresAt };
  }

  async getStoredNonce(publicKey: string): Promise<StoredNonce | null> {
    const cached = await safeGet(this.nonceKey(publicKey));
    if (!cached) {
      return null;
    }

    try {
      const stored = JSON.parse(cached) as StoredNonce;
      if (Date.now() / 1000 > stored.expiresAt) {
        await safeDel(this.nonceKey(publicKey));
        return null;
      }
      return stored;
    } catch {
      return null;
    }
  }

  async verifyNonce(publicKey: string, nonce: string): Promise<boolean> {
    const stored = await this.getStoredNonce(publicKey);
    if (!stored) {
      return false;
    }
    return stored.nonce === nonce;
  }

  /**
   * Immediately deletes a nonce from Redis to enforce single-use replay protection.
   */
  async invalidateNonce(publicKey: string): Promise<void> {
    await safeDel(this.nonceKey(publicKey));
  }
}

export const authService = new AuthService();
