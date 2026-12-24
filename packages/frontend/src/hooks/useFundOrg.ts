"use client";

import { useState } from "react";
import { useWallet } from "@/contexts/WalletContext";
import {
  buildFundOrgTransaction,
  submitSignedTransaction,
} from "@/lib/sorobanClient";

export function useFundOrg() {
  const { isConnected, publicKey, signTransaction } = useWallet();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fundOrg = async (orgId: string, amount: number) => {
    if (!isConnected || !publicKey) {
      throw new Error("Please connect Freighter first.");
    }

    if (Number.isNaN(amount) || amount <= 0) {
      throw new Error("Please enter a valid positive amount.");
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const stroops = BigInt(Math.floor(amount * 10_000_000));
      const unsignedXdr = await buildFundOrgTransaction(
        orgId,
        publicKey,
        stroops
      );
      const signedXdr = await signTransaction(unsignedXdr);
      await submitSignedTransaction(signedXdr);
      return true;
    } catch (err) {
      const errorMessage =
        err instanceof Error
          ? err.message
          : "Funding failed. Please try again.";
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  return {
    fundOrg,
    isSubmitting,
    error,
  };
}
