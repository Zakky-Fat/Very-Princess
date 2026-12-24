import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Queue } from "bullmq";
import { webhookRepository } from "../repositories/WebhookRepository.js";
import { redis } from "./cache.js";

export interface WebhookJobData {
  organizationId: string;
  event: string;
  data: unknown;
}

export interface TestWebhookResult {
  success: boolean;
  statusCode?: number;
  message: string;
}

/**
 * Service for managing webhook configurations and dispatching signed events via BullMQ.
 */
export class WebhookService {
  private webhookQueue: Queue | null = null;

  private getQueue(): Queue {
    if (!this.webhookQueue) {
      this.webhookQueue = new Queue("webhook-dispatch", {
        connection: redis,
        defaultJobOptions: {
          attempts: 5,
          backoff: {
            type: "exponential",
            delay: 5000,
          },
          removeOnComplete: true,
          removeOnFail: false,
        },
      });
    }
    return this.webhookQueue;
  }

  private generateWebhookSecret(): string {
    return randomBytes(32).toString("hex");
  }

  /**
   * Calculates an HMAC-SHA256 signature for a webhook payload.
   */
  calculateSignature(payload: string, secret: string): string {
    return createHmac("sha256", secret).update(payload).digest("hex");
  }

  /**
   * Verifies an HMAC-SHA256 webhook signature using constant-time comparison.
   */
  verifySignature(payload: string, signature: string, secret: string): boolean {
    const expected = this.calculateSignature(payload, secret);
    const sigBuf = Buffer.from(signature, "utf8");
    const expBuf = Buffer.from(expected, "utf8");
    if (sigBuf.length !== expBuf.length) {
      return false;
    }
    return timingSafeEqual(sigBuf, expBuf);
  }

  async generateSecretForOrganization(organizationId: string): Promise<string> {
    const existingConfig = await webhookRepository.getConfig(organizationId);
    if (existingConfig?.secret) {
      return existingConfig.secret;
    }

    const newSecret = this.generateWebhookSecret();
    await webhookRepository.upsertConfig(
      organizationId,
      existingConfig?.url || "",
      newSecret
    );
    return newSecret;
  }

  async getConfig(organizationId: string) {
    return webhookRepository.getConfig(organizationId);
  }

  async updateConfig(organizationId: string, url: string) {
    const secret = await this.generateSecretForOrganization(organizationId);
    return webhookRepository.upsertConfig(organizationId, url, secret);
  }

  async queueWebhook(organizationId: string, event: string, data: unknown) {
    const config = await webhookRepository.getConfig(organizationId);
    if (!config || !config.url) {
      return;
    }

    await this.getQueue().add(`webhook:${event}:${organizationId}`, {
      organizationId,
      event,
      data,
    });
  }

  async dispatchPayoutClaimed(
    organizationId: string,
    maintainer: string,
    amountStroops: string,
    txHash: string,
    ledger: number
  ) {
    await this.queueWebhook(organizationId, "payout_claimed", {
      maintainer,
      amountStroops,
      amountXlm: (Number(amountStroops) / 10_000_000).toFixed(7),
      txHash,
      ledger,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Sends a synchronous signed test webhook to the organization's configured URL
   * and records the delivery attempt.
   */
  async sendTestWebhook(organizationId: string): Promise<TestWebhookResult> {
    const config = await webhookRepository.getConfig(organizationId);
    if (!config || !config.url) {
      throw new Error("No webhook URL configured for this organization.");
    }

    const timestamp = new Date().toISOString();
    const payload = {
      id: `test_${randomBytes(8).toString("hex")}`,
      event: "webhook.test",
      timestamp,
      organizationId,
      data: {
        message: "This is a test webhook delivery from very-princess.",
      },
    };

    const payloadString = JSON.stringify(payload);
    const signature = this.calculateSignature(payloadString, config.secret);

    try {
      const response = await fetch(config.url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "User-Agent": "Very-Princess-Webhook/1.0",
          "X-Very-Princess-Signature": signature,
          "X-Very-Princess-Timestamp": timestamp,
        },
        body: payloadString,
        signal: AbortSignal.timeout(10000),
      });

      const responseBody = await response.text();
      await webhookRepository.createDelivery(
        config.id,
        payload,
        response.status,
        responseBody
      );

      if (!response.ok) {
        return {
          success: false,
          statusCode: response.status,
          message: `Endpoint responded with HTTP ${response.status}`,
        };
      }

      return {
        success: true,
        statusCode: response.status,
        message: "Test webhook delivered successfully.",
      };
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown delivery error";
      await webhookRepository.createDelivery(
        config.id,
        payload,
        undefined,
        undefined,
        errorMessage
      );
      throw new Error(`Test webhook delivery failed: ${errorMessage}`);
    }
  }
}

export const webhookService = new WebhookService();
