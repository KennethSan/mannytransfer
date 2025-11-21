import { useEffect, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import type { ApiUser, AuditLog, KycDocument, PaginatedResponse } from "../../types";
import { ApiError } from "../../lib/api";

const AdminDashboardPage = () => {
  const { authorizedRequest } = useAuth();
  const [pendingKyc, setPendingKyc] = useState(0);
  const [frozenAccounts, setFrozenAccounts] = useState(0);
  const [recentAudits, setRecentAudits] = useState<AuditLog[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;

    const fetchDashboard = async () => {
      setLoading(true);
      setError(null);

      try {
        const [kycResponse, frozenResponse, auditsResponse] = await Promise.all([
          authorizedRequest<PaginatedResponse<KycDocument>>("/admin/kyc/documents?status=pending&per_page=1"),
          authorizedRequest<PaginatedResponse<ApiUser>>("/admin/users?is_frozen=1&per_page=1"),
          authorizedRequest<PaginatedResponse<AuditLog>>("/admin/audit-logs?per_page=5"),
        ]);

        if (!active) {
          return;
        }

        setPendingKyc(kycResponse.total);
        setFrozenAccounts(frozenResponse.total);
        setRecentAudits(auditsResponse.data);
      } catch (err) {
        if (err instanceof ApiError && err.status !== 401) {
          setError("Unable to load admin metrics right now.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchDashboard().catch(() => undefined);

    return () => {
      active = false;
    };
  }, [authorizedRequest]);

  const cards = [
    { label: "Pending KYC", value: pendingKyc.toString() },
    { label: "Frozen Accounts", value: frozenAccounts.toString() },
    { label: "Audit Entries", value: recentAudits.length.toString() },
  ];

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-white">Admin Control Center</h1>
        <p className="text-sm text-white/60">Approve KYC submissions, manage wallets, and monitor audit logs for MannyTransfer participants.</p>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        {cards.map((card) => (
          <article key={card.label} className="rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
            <p className="text-xs uppercase tracking-wide text-white/50">{card.label}</p>
            <p className="mt-2 text-2xl font-semibold text-white">{loading ? "—" : card.value}</p>
          </article>
        ))}
      </section>

      <section className="rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
        <h2 className="text-lg font-semibold text-white">Audit Log Preview</h2>
        <p className="mt-2 text-sm text-white/60">Recent high-signal actions captured for compliance review.</p>
        {error && <p className="mt-2 text-sm text-rose-300">{error}</p>}
        <ul className="mt-4 space-y-3 text-sm text-white/70">
          {recentAudits.map((log) => (
            <li key={log.id} className="rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">{log.action}</span>
                <span className="text-xs text-white/50">{new Date(log.created_at).toLocaleString()}</span>
              </div>
              <p className="text-xs text-white/60">Actor: {log.actor?.email ?? "System"}</p>
              {log.ip && <p className="text-[0.65rem] text-white/40">IP {log.ip}</p>}
            </li>
          ))}
          {recentAudits.length === 0 && !loading && !error && (
            <li className="rounded-2xl border border-dashed border-white/10 bg-white/5 px-4 py-3 text-sm text-white/60">
              No audit entries recorded yet.
            </li>
          )}
        </ul>
      </section>
    </div>
  );
};

export default AdminDashboardPage;
