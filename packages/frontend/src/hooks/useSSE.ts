/**
 * @file useSSE.ts
 * @description Server-Sent Events hook for real-time UI updates and targeted SWR revalidation.
 */

import { useEffect, useRef, useState } from "react";
import { mutate } from "swr";

const BACKEND_URL =
  process.env["NEXT_PUBLIC_BACKEND_URL"] ??
  process.env["NEXT_PUBLIC_API_URL"] ??
  "http://localhost:3001";

export function useSSE(url?: string) {
  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    const sseUrl = url || `${BACKEND_URL}/api/events/stream`;
    let isDisposed = false;

    const invalidateMatching = (prefix: string) => {
      void mutate(
        (key) => {
          if (typeof key === "string") return key.includes(prefix);
          if (Array.isArray(key)) {
            return key.some(
              (part) => typeof part === "string" && part.includes(prefix)
            );
          }
          return false;
        },
        undefined,
        { revalidate: true }
      );
    };

    const connect = () => {
      if (isDisposed) return;

      const es = new EventSource(sseUrl);
      eventSourceRef.current = es;

      es.onopen = () => {
        setIsConnected(true);
        if (reconnectTimeoutRef.current) {
          clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = null;
        }
      };

      // Named server events are NOT delivered to onmessage — register explicit listeners
      es.addEventListener("payout_claimed", () => {
        invalidateMatching("/api/v1/contract/maintainer");
        invalidateMatching("/api/v1/contract/balance");
        invalidateMatching("payouts");
      });

      es.addEventListener("payout_allocated", () => {
        invalidateMatching("/api/v1/contract/maintainer");
        invalidateMatching("/api/v1/contract/orgs");
        invalidateMatching("payouts");
      });

      es.addEventListener("funds_deposited", () => {
        invalidateMatching("/api/v1/contract/orgs");
        invalidateMatching("/api/v1/contract/budget");
        invalidateMatching("orgs");
      });

      es.addEventListener("blockchain_event", () => {
        void mutate(() => true, undefined, { revalidate: true });
      });

      es.onerror = () => {
        setIsConnected(false);
        es.close();
        if (!isDisposed) {
          if (reconnectTimeoutRef.current) {
            clearTimeout(reconnectTimeoutRef.current);
          }
          reconnectTimeoutRef.current = setTimeout(connect, 5000);
        }
      };
    };

    connect();

    return () => {
      isDisposed = true;
      setIsConnected(false);
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };
  }, [url]);

  return { isConnected };
}

export function useSSEWithSWR(sseUrl?: string) {
  return useSSE(sseUrl);
}
