"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import useSWR from "swr";
import { RegisterOrgModal } from "@/components/RegisterOrgModal";
import { GlassButton } from "@/components/GlassButton";
import { fetchOrganizations, type Org } from "@/lib/api";
import { useSSEWithSWR } from "@/hooks/useSSE";

export default function DashboardOrganizationsPage() {
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [showRegisterModal, setShowRegisterModal] = useState(false);

  useSSEWithSWR();

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchTerm);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const { data, error, isLoading, mutate } = useSWR(
    ["/api/v1/contract/orgs", page, debouncedSearch],
    () => fetchOrganizations(page, 12, debouncedSearch || undefined),
    { revalidateOnFocus: false }
  );

  const orgs = data?.data ?? [];

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold text-white">Organizations</h1>
          <p className="mt-2 text-white/60">
            Browse and manage registered organizations
          </p>
        </div>
        <GlassButton
          variant="primary"
          onClick={() => setShowRegisterModal(true)}
        >
          + Register Organization
        </GlassButton>
      </div>

      <div>
        <input
          type="text"
          placeholder="Search organizations..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-white placeholder-white/40 transition-all duration-200 focus:border-white/30 focus:bg-white/15 focus:outline-none"
        />
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="text-white/60">Loading organizations...</div>
        </div>
      ) : error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-6">
          <p className="text-red-200">
            Failed to load organizations. Please try again.
          </p>
        </div>
      ) : orgs.length > 0 ? (
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {orgs.map((org: Org) => (
            <Link key={org.id} href={`/dashboard/org/${org.id}`}>
              <div className="glass-panel group cursor-pointer p-6 transition-all duration-200 hover:bg-white/15">
                <div className="mb-3 flex items-start justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-white transition-colors group-hover:text-stellar-teal">
                      {org.name}
                    </h3>
                    <p className="mt-1 font-mono text-xs text-white/50">
                      {org.id}
                    </p>
                  </div>
                </div>
                <div className="mt-4 border-t border-white/10 pt-4">
                  <span className="text-xs text-stellar-teal">
                    View Details →
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-white/10 bg-white/5 p-12 text-center">
          <p className="text-white/60">No organizations found</p>
        </div>
      )}

      {showRegisterModal && (
        <RegisterOrgModal
          onClose={() => setShowRegisterModal(false)}
          onSuccess={() => {
            setShowRegisterModal(false);
            void mutate();
          }}
        />
      )}
    </div>
  );
}
