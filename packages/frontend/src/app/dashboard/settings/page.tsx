"use client";

import { useState } from "react";
import { useWallet } from "@/contexts/WalletContext";
import { WebhookSettings } from "@/components/WebhookSettings";
import { ApiKeySettings } from "@/components/ApiKeySettings";
import { EmailPreferences } from "@/components/EmailPreferences";

export default function DashboardSettingsPage() {
  const { publicKey } = useWallet();
  const [activeTab, setActiveTab] = useState<
    "api-keys" | "webhooks" | "notifications"
  >("api-keys");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-white">Settings</h1>
        <p className="mt-2 text-white/60">
          Manage your API keys, webhooks, and email notification preferences
        </p>
      </div>

      <div className="flex gap-4 border-b border-white/10">
        <button
          onClick={() => setActiveTab("api-keys")}
          className={`border-b-2 px-4 py-3 font-medium transition-all duration-200 ${
            activeTab === "api-keys"
              ? "border-stellar-purple text-white"
              : "border-transparent text-white/60 hover:text-white"
          }`}
        >
          API Keys
        </button>
        <button
          onClick={() => setActiveTab("webhooks")}
          className={`border-b-2 px-4 py-3 font-medium transition-all duration-200 ${
            activeTab === "webhooks"
              ? "border-stellar-purple text-white"
              : "border-transparent text-white/60 hover:text-white"
          }`}
        >
          Webhooks
        </button>
        <button
          onClick={() => setActiveTab("notifications")}
          className={`border-b-2 px-4 py-3 font-medium transition-all duration-200 ${
            activeTab === "notifications"
              ? "border-stellar-purple text-white"
              : "border-transparent text-white/60 hover:text-white"
          }`}
        >
          Notifications
        </button>
      </div>

      <div className="mt-8">
        {!publicKey ? (
          <div className="rounded-xl border border-white/10 bg-white/5 p-12 text-center">
            <p className="text-white/60">
              Connect your wallet to manage organization-specific settings.
            </p>
          </div>
        ) : (
          <>
            {activeTab === "api-keys" && (
              <div className="space-y-6">
                <ApiKeySettings orgId="" publicKey={publicKey} />
              </div>
            )}

            {activeTab === "webhooks" && (
              <div className="space-y-6">
                <WebhookSettings orgId="" publicKey={publicKey} />
              </div>
            )}

            {activeTab === "notifications" && <EmailPreferences />}
          </>
        )}
      </div>
    </div>
  );
}
