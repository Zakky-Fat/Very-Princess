/**
 * @file authService.ts
 * @description Sign-In With Stellar (SIWS) authentication client aligned with `/api/v1/auth`.
 */

import { toast } from "sonner";
import { getPublicKey, setAllowed, signBlob } from "@stellar/freighter-api";

const BACKEND_URL =
  process.env["NEXT_PUBLIC_BACKEND_URL"] ??
  process.env["NEXT_PUBLIC_API_URL"] ??
  "http://localhost:3001";

export interface AuthResponse {
  token: string;
  user: {
    publicKey: string;
  };
}

interface NonceApiResponse {
  success: boolean;
  data: {
    message: string;
    nonce: string;
    expiresAt: number;
  };
}

interface VerifyApiResponse {
  success: boolean;
  message: string;
  token: string;
  publicKey: string;
}

/**
 * Step 1: Fetch SIWS challenge message and nonce for the given public key.
 */
export async function getNonce(
  publicKey: string
): Promise<{ message: string; nonce: string; expiresAt: number }> {
  const response = await fetch(
    `${BACKEND_URL}/api/v1/auth/nonce?publicKey=${encodeURIComponent(publicKey)}`,
    { credentials: "include" }
  );

  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new Error(
      errorData.message || `Failed to fetch nonce: ${response.statusText}`
    );
  }

  const payload = (await response.json()) as NonceApiResponse;
  return payload.data;
}

/**
 * Step 2: Sign the full SIWS message using Freighter `signBlob`.
 */
export async function signChallengeMessage(
  message: string,
  publicKey: string
): Promise<string> {
  try {
    const base64Blob =
      typeof window !== "undefined"
        ? window.btoa(unescape(encodeURIComponent(message)))
        : Buffer.from(message, "utf8").toString("base64");

    const signature = await signBlob(base64Blob, {
      accountToSign: publicKey,
    });

    if (!signature) {
      throw new Error("Failed to sign message. Please try again.");
    }
    return signature;
  } catch (error) {
    if (error instanceof Error && /rejected/i.test(error.message)) {
      toast.error("Signature cancelled.");
      throw new Error("USER_REJECTED");
    }
    toast.error("Failed to sign message. Please try again.");
    throw error;
  }
}

/**
 * Step 3: Verify signature with backend and receive signed JWT + HttpOnly cookie.
 */
export async function verifySignature(
  publicKey: string,
  signature: string,
  originalMessage: string
): Promise<AuthResponse> {
  const response = await fetch(`${BACKEND_URL}/api/v1/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({
      publicKey,
      signature,
      originalMessage,
    }),
  });

  if (!response.ok) {
    const errorData = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new Error(
      errorData.message || `Authentication failed: ${response.statusText}`
    );
  }

  const data = (await response.json()) as VerifyApiResponse;
  return {
    token: data.token,
    user: { publicKey: data.publicKey },
  };
}

/**
 * Complete Sign-In With Stellar (SIWS) authentication flow.
 */
export async function signInWithStellar(
  knownPublicKey?: string
): Promise<AuthResponse> {
  const toastId = toast.loading("Connecting to Freighter...");
  try {
    let publicKey = knownPublicKey;
    if (!publicKey) {
      await setAllowed();
      publicKey = await getPublicKey();
    }
    if (!publicKey) {
      throw new Error("No public key found. Please connect Freighter.");
    }

    toast.loading("Requesting authentication challenge...", { id: toastId });
    const { message } = await getNonce(publicKey);

    toast.loading("Please sign the challenge in Freighter...", { id: toastId });
    const signature = await signChallengeMessage(message, publicKey);

    toast.loading("Verifying signature...", { id: toastId });
    const authResponse = await verifySignature(publicKey, signature, message);

    toast.success("Successfully authenticated!", { id: toastId });
    return authResponse;
  } catch (error) {
    if (!(error instanceof Error && error.message === "USER_REJECTED")) {
      toast.error(
        error instanceof Error ? error.message : "Authentication failed.",
        { id: toastId }
      );
    } else {
      toast.dismiss(toastId);
    }
    throw error;
  }
}

export function storeAuthToken(token: string): void {
  if (typeof window !== "undefined") {
    localStorage.setItem("auth_token", token);
  }
}

export function getAuthToken(): string | null {
  if (typeof window !== "undefined") {
    return localStorage.getItem("auth_token");
  }
  return null;
}

export function removeAuthToken(): void {
  if (typeof window !== "undefined") {
    localStorage.removeItem("auth_token");
  }
}

export function isAuthenticated(): boolean {
  return getAuthToken() !== null;
}

export function getAuthHeader(): Record<string, string> {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}
