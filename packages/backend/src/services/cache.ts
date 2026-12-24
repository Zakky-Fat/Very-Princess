/**
 * @file cache.ts
 * @description Centralized Redis caching service with graceful fallback.
 */

import { Redis } from "ioredis";
import { REDIS_URL } from "../config/env.js";

export const redis = new Redis(REDIS_URL, {
  maxRetriesPerRequest: 1,
  lazyConnect: true,
  retryStrategy(times) {
    if (times > 3) return null;
    return Math.min(times * 100, 3000);
  },
});

redis.on("error", (err) => {
  console.error("Redis error:", err.message);
});

export async function safeGet(key: string): Promise<string | null> {
  try {
    return await redis.get(key);
  } catch (error) {
    console.error(`Redis safeGet failed for key ${key}:`, error);
    return null;
  }
}

export async function safeSet(
  key: string,
  value: string,
  ttlSeconds: number
): Promise<void> {
  try {
    await redis.set(key, value, "EX", ttlSeconds);
  } catch (error) {
    console.error(`Redis safeSet failed for key ${key}:`, error);
  }
}

export async function safeDel(key: string): Promise<void> {
  try {
    await redis.del(key);
  } catch (error) {
    console.error(`Redis safeDel failed for key ${key}:`, error);
  }
}
