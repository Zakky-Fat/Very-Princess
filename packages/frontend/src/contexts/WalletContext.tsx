"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  getNetwork,
  getPublicKey,
  isAllowed,
  isConnected as freighterIsConnected,
  setAllowed,
  signBlob,
  signTransaction as freighterSignTransaction,
} from "@stellar/freighter-api";
import { toast } from "sonner";

export type NetworkType = "public" | "testnet";

export interface WalletState {
  isInitialized: boolean;
  isInstalled: boolean;
  publicKey: string | null;
  network: NetworkType;
  isConnected: boolean;
  isConnecting: boolean;
  isSigning: boolean;
  error: string | null;
}

export interface WalletContextType extends WalletState {
  isLoading: boolean;
  connect: () => Promise<void>;
  connectWallet: () => Promise<void>;
  disconnect: () => void;
  disconnectWallet: () => void;
  checkConnection: () => Promise<void>;
  signTransaction: (transactionXdr: string) => Promise<string>;
  signAuthMessage: (message: string) => Promise<string>;
  claimPayout: (orgId?: string) => Promise<{ success: boolean; transactionHash?: string }>;
}

const BACKEND_URL =
  process.env["NEXT_PUBLIC_BACKEND_URL"] ??
  process.env["NEXT_PUBLIC_API_URL"] ??
  "http://localhost:3001";

const WalletContext = createContext<WalletContextType | undefined>(undefined);

interface InjectedFreighter {
  isConnected?: () => Promise<boolean>;
  isAllowed?: () => Promise<boolean>;
  setAllowed?: () => Promise<boolean>;
  getPublicKey?: () => Promise<string>;
  getNetwork?: () => Promise<string>;
  signTransaction?: (xdr: string, opts?: unknown) => Promise<string>;
  signBlob?: (blob: string, opts?: unknown) => Promise<string>;
}

function getInjectedFreighter(): InjectedFreighter | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { freighter?: InjectedFreighter }).freighter;
}

async function detectNetwork(): Promise<NetworkType> {
  try {
    const injected = getInjectedFreighter();
    if (injected) {
      if (!injected.getNetwork) return "testnet";
      const net = await injected.getNetwork();
      return net === "PUBLIC" ? "public" : "testnet";
    }
    const net = await getNetwork();
    return net === "PUBLIC" ? "public" : "testnet";
  } catch {
    return "testnet";
  }
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<WalletState>({
    isInitialized: false,
    isInstalled: false,
    publicKey: null,
    network: "testnet",
    isConnected: false,
    isConnecting: false,
    isSigning: false,
    error: null,
  });

  const checkConnection = useCallback(async () => {
    try {
      const injected = getInjectedFreighter();
      const installed = injected?.isConnected
        ? await injected.isConnected()
        : await freighterIsConnected();
      if (!installed) {
        setState((prev) => ({
          ...prev,
          isInitialized: true,
          isInstalled: false,
          isConnected: false,
          publicKey: null,
        }));
        return;
      }

      const allowed = injected?.isAllowed
        ? await injected.isAllowed()
        : await isAllowed();
      if (allowed) {
        const pk = injected?.getPublicKey
          ? await injected.getPublicKey()
          : await getPublicKey();
        const network = await detectNetwork();
        setState((prev) => ({
          ...prev,
          isInitialized: true,
          isInstalled: true,
          isConnected: Boolean(pk),
          publicKey: pk || null,
          network,
          error: null,
        }));
      } else {
        setState((prev) => ({
          ...prev,
          isInitialized: true,
          isInstalled: true,
          isConnected: false,
          publicKey: null,
          error: null,
        }));
      }
    } catch {
      setState((prev) => ({
        ...prev,
        isInitialized: true,
        isInstalled: false,
        isConnected: false,
        publicKey: null,
      }));
    }
  }, []);

  useEffect(() => {
    void checkConnection();
  }, [checkConnection]);

  const connect = useCallback(async () => {
    setState((prev) => ({ ...prev, isConnecting: true, error: null }));

    try {
      const installed = await freighterIsConnected();
      if (!installed) {
        throw new Error(
          "Freighter wallet is not installed. Get it at freighter.app"
        );
      }

      await setAllowed();
      const pk = await getPublicKey();
      if (!pk) {
        throw new Error("Failed to retrieve public key from Freighter.");
      }

      const network = await detectNetwork();
      setState((prev) => ({
        ...prev,
        isInstalled: true,
        isConnected: true,
        isConnecting: false,
        publicKey: pk,
        network,
        error: null,
      }));
      toast.success("Wallet connected!");
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "Failed to connect wallet";
      setState((prev) => ({
        ...prev,
        isConnecting: false,
        isConnected: false,
        publicKey: null,
        error: message,
      }));
      toast.error(message);
    }
  }, []);

  const disconnect = useCallback(() => {
    setState((prev) => ({
      ...prev,
      isConnected: false,
      publicKey: null,
      error: null,
    }));
    toast.success("Wallet disconnected");
  }, []);

  const signTransaction = useCallback(
    async (transactionXdr: string): Promise<string> => {
      if (!state.isConnected || !state.publicKey) {
        throw new Error("Wallet is not connected. Connect Freighter first.");
      }

      setState((prev) => ({ ...prev, isSigning: true, error: null }));
      try {
        const signedXdr = await freighterSignTransaction(transactionXdr, {
          network: state.network === "public" ? "PUBLIC" : "TESTNET",
          networkPassphrase:
            process.env["NEXT_PUBLIC_NETWORK_PASSPHRASE"] ??
            (state.network === "public"
              ? "Public Global Stellar Network ; September 2015"
              : "Test SDF Network ; September 2015"),
          accountToSign: state.publicKey,
        });

        if (!signedXdr) {
          throw new Error("Transaction signing was rejected or failed.");
        }
        return signedXdr;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Transaction signing failed";
        setState((prev) => ({ ...prev, error: message }));
        throw new Error(message);
      } finally {
        setState((prev) => ({ ...prev, isSigning: false }));
      }
    },
    [state.isConnected, state.publicKey, state.network]
  );

  const signAuthMessage = useCallback(
    async (message: string): Promise<string> => {
      if (!state.isConnected || !state.publicKey) {
        throw new Error("Wallet is not connected. Connect Freighter first.");
      }

      setState((prev) => ({ ...prev, isSigning: true, error: null }));
      try {
        const base64Blob =
          typeof window !== "undefined"
            ? window.btoa(unescape(encodeURIComponent(message)))
            : Buffer.from(message, "utf8").toString("base64");

        const signature = await signBlob(base64Blob, {
          accountToSign: state.publicKey,
        });

        if (!signature) {
          throw new Error("Message signing was rejected or failed.");
        }
        return signature;
      } catch (err) {
        const messageText =
          err instanceof Error ? err.message : "Message signing failed";
        setState((prev) => ({ ...prev, error: messageText }));
        throw new Error(messageText);
      } finally {
        setState((prev) => ({ ...prev, isSigning: false }));
      }
    },
    [state.isConnected, state.publicKey]
  );

  const claimPayout = useCallback(
    async (_orgId?: string) => {
      if (!state.isConnected || !state.publicKey) {
        throw new Error("Wallet is not connected. Connect Freighter first.");
      }

      setState((prev) => ({ ...prev, isSigning: true, error: null }));
      try {
        const prepRes = await fetch(`${BACKEND_URL}/api/v1/contract/claim`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ maintainerAddress: state.publicKey }),
        });

        if (!prepRes.ok) {
          const errData = (await prepRes.json().catch(() => ({}))) as {
            message?: string;
          };
          throw new Error(
            errData.message || "Failed to prepare claim transaction"
          );
        }

        const { transactionXdr } = (await prepRes.json()) as {
          transactionXdr: string;
        };
        const signedTransaction = await signTransaction(transactionXdr);

        const submitRes = await fetch(`${BACKEND_URL}/api/v1/contract/submit`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ signedTransaction }),
        });

        if (!submitRes.ok) {
          const errData = (await submitRes.json().catch(() => ({}))) as {
            message?: string;
          };
          throw new Error(
            errData.message || "Failed to submit claim transaction"
          );
        }

        const result = (await submitRes.json()) as {
          success: boolean;
          transactionHash?: string;
        };
        toast.success(
          result.transactionHash
            ? `Payout claimed! Tx: ${result.transactionHash.slice(0, 10)}...`
            : "Payout claimed successfully!"
        );
        return result;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Failed to claim payout";
        toast.error(message);
        throw err;
      } finally {
        setState((prev) => ({ ...prev, isSigning: false }));
      }
    },
    [state.isConnected, state.publicKey, signTransaction]
  );

  const value: WalletContextType = {
    ...state,
    isLoading: state.isConnecting,
    connect,
    connectWallet: connect,
    disconnect,
    disconnectWallet: disconnect,
    checkConnection,
    signTransaction,
    signAuthMessage,
    claimPayout,
  };

  return (
    <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
  );
}

export function useWallet(): WalletContextType {
  const context = useContext(WalletContext);
  if (!context) {
    throw new Error("useWallet must be used within a WalletProvider");
  }
  return context;
}

export { WalletContext };
