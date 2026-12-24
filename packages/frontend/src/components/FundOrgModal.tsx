"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@/contexts/WalletContext";
import { useFundOrg } from "@/hooks/useFundOrg";
import { readAccountXlmBalance } from "@/lib/sorobanClient";
import { FaucetBanner, type BalanceStatus } from "@/components/FaucetBanner";
import { GlassPanel } from "@/components/GlassPanel";

interface FundOrgModalProps {
  orgId: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function FundOrgModal({ orgId, onClose, onSuccess }: FundOrgModalProps) {
  const { isConnected, publicKey } = useWallet();
  const { fundOrg, isSubmitting, error } = useFundOrg();

  const [amount, setAmount] = useState("");
  const [balanceStatus, setBalanceStatus] = useState<BalanceStatus>("loading");
  const [balance, setBalance] = useState<number | null>(null);

  useEffect(() => {
    if (!publicKey) {
      setBalanceStatus("sufficient");
      setBalance(null);
      return;
    }

    let cancelled = false;
    void readAccountXlmBalance(publicKey).then((balanceValue) => {
      if (cancelled) return;
      setBalance(balanceValue);
      if (balanceValue === null) {
        setBalanceStatus("unfunded");
      } else if (balanceValue === 0) {
        setBalanceStatus("empty");
      } else {
        setBalanceStatus("sufficient");
      }
    });

    return () => {
      cancelled = true;
    };
  }, [publicKey]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    try {
      await fundOrg(orgId, numAmount);
      onSuccess();
    } catch {
      // Error state is managed by useFundOrg
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fund-modal-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-stellar-blue/80 p-4 backdrop-blur-md"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <GlassPanel className="relative w-full max-w-md overflow-hidden border-white/10 bg-white/5 p-8 shadow-2xl backdrop-blur-xl">
        <div className="pointer-events-none absolute -left-24 -top-24 h-48 w-48 rounded-full bg-stellar-purple/20 blur-[80px]" />
        <div className="pointer-events-none absolute -bottom-24 -right-24 h-48 w-48 rounded-full bg-stellar-teal/20 blur-[80px]" />

        <div className="relative">
          <div className="mb-6 flex items-start justify-between">
            <div>
              <h2
                id="fund-modal-title"
                className="text-2xl font-bold tracking-tight text-white"
              >
                Fund Organization
              </h2>
              <p className="mt-1 text-sm text-white/50">
                Deposit XLM into{" "}
                <span className="font-mono text-stellar-purple">{orgId}</span>
                &apos;s budget.
              </p>
            </div>

            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              aria-label="Close modal"
              className="rounded-full bg-white/5 p-2 text-white/50 transition-colors hover:bg-white/10 hover:text-white focus:outline-none focus:ring-2 focus:ring-stellar-purple disabled:pointer-events-none"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              </svg>
            </button>
          </div>

          <FaucetBanner balanceStatus={balanceStatus} />

          <form onSubmit={handleSubmit}>
            <div className="mb-5">
              <label
                htmlFor="fund-amount"
                className="mb-2 block text-sm font-medium text-white/70"
              >
                Amount (XLM)
              </label>
              <div className="relative">
                <input
                  id="fund-amount"
                  type="number"
                  step="any"
                  min="0"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  disabled={isSubmitting}
                  aria-describedby={error ? "fund-error" : undefined}
                  className="w-full rounded-xl border border-white/[0.12] bg-black/20 py-3 pl-9 pr-16 font-mono text-lg text-white placeholder-white/25 outline-none transition-all focus:border-stellar-teal/60 focus:bg-black/30 focus:ring-1 focus:ring-stellar-teal/30 disabled:opacity-50"
                  required
                />
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm text-white/35">
                  ✦
                </span>
                <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-md bg-white/10 px-2 py-1 text-xs font-semibold text-white/70">
                  XLM
                </div>
              </div>
            </div>

            <div className="mb-5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-4 py-3">
              <div className="flex justify-between text-sm">
                <span className="text-white/70">Your Balance:</span>
                <span className="font-mono text-white">
                  {balance !== null
                    ? `${balance.toFixed(4)} XLM`
                    : "Loading..."}
                </span>
              </div>
              <div className="mt-2 flex justify-between text-sm">
                <span className="text-white/70">Network Fee:</span>
                <span className="font-mono text-white">~0.00001 XLM</span>
              </div>
            </div>

            {error && (
              <div
                id="fund-error"
                className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={
                isSubmitting ||
                !isConnected ||
                !amount ||
                balanceStatus === "unfunded" ||
                balanceStatus === "empty"
              }
              className="w-full rounded-xl bg-gradient-to-r from-stellar-purple to-stellar-teal py-3 text-sm font-semibold text-white shadow-lg shadow-stellar-purple/20 transition-all hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? (
                <span className="inline-flex items-center justify-center gap-2">
                  <svg
                    className="h-4 w-4 animate-spin"
                    viewBox="0 0 24 24"
                    fill="none"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    />
                  </svg>
                  Processing on Testnet...
                </span>
              ) : !isConnected ? (
                "Please connect Freighter"
              ) : balanceStatus === "unfunded" || balanceStatus === "empty" ? (
                "Fund your wallet first ↑"
              ) : (
                "Confirm Funding"
              )}
            </button>

            <p className="mt-3 text-center text-[10px] text-white/25">
              The network fee will be deducted from your wallet in addition to
              the funding amount.
            </p>
          </form>
        </div>
      </GlassPanel>
    </div>
  );
}
