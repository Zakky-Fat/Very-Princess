"use client";

import { useState } from "react";
import { toast } from "sonner";
import { useWallet } from "@/contexts/WalletContext";

const BACKEND_URL =
  process.env["NEXT_PUBLIC_BACKEND_URL"] ??
  process.env["NEXT_PUBLIC_API_URL"] ??
  "http://localhost:3001";

export function EmailPreferences() {
  const { publicKey, signAuthMessage } = useWallet();
  const [email, setEmail] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const handleSave = async () => {
    if (!publicKey || !email) return;

    setIsSaving(true);
    try {
      const message = `Opt-in to Very-Princess notifications for wallet: ${publicKey}\nTimestamp: ${Date.now()}`;
      const signature = await signAuthMessage(message);

      const response = await fetch(
        `${BACKEND_URL}/api/v1/notifications/preferences`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            address: publicKey,
            email,
            signature,
            message,
          }),
        }
      );

      if (!response.ok) throw new Error("Failed to save");
      toast.success("Email notification preferences saved.");
    } catch {
      toast.error("Failed to verify wallet ownership or save email.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (
      !publicKey ||
      !confirm(
        "Are you sure? This will permanently delete your email from our records."
      )
    ) {
      return;
    }

    setIsSaving(true);
    try {
      const message = `Delete my email notification data for wallet: ${publicKey}\nTimestamp: ${Date.now()}`;
      const signature = await signAuthMessage(message);

      const response = await fetch(
        `${BACKEND_URL}/api/v1/notifications/preferences`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            address: publicKey,
            signature,
            message,
          }),
        }
      );

      if (!response.ok) throw new Error("Failed to delete");
      setEmail("");
      toast.success("Email notification data deleted.");
    } catch {
      toast.error("Failed to delete data.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="glass-card mt-6 rounded-xl border border-white/10 p-6">
      <h2 className="mb-2 text-xl font-semibold text-white">
        Email Preferences
      </h2>
      <p className="mb-6 text-sm text-white/60">
        Get notified when an organization allocates a payout to your wallet.
      </p>

      <div className="space-y-4">
        <div>
          <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-white/50">
            Email Address
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="maintainer@example.com"
            className="w-full rounded-lg border border-white/10 bg-black/40 px-4 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-stellar-purple/50"
          />
        </div>

        <div className="rounded-lg border border-purple-500/20 bg-purple-500/5 p-4">
          <p className="text-xs text-purple-300">
            <strong>Verification Required:</strong> You will be asked to sign a
            message with Freighter to prove wallet ownership before saving.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={isSaving || !email || !publicKey}
          className="w-full rounded-lg bg-stellar-purple py-2.5 font-semibold text-white transition-all hover:brightness-110 disabled:opacity-50"
        >
          {isSaving ? "Verifying & Saving..." : "Save & Opt-in"}
        </button>
      </div>

      <div className="mt-8 border-t border-white/5 pt-6">
        <button
          type="button"
          className="text-xs text-red-400 transition-colors hover:text-red-300"
          onClick={() => void handleDelete()}
          disabled={isSaving || !publicKey}
        >
          Remove Email Data (GDPR Hard Delete)
        </button>
      </div>
    </div>
  );
}
