import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import type { AuditLog, PaginatedResponse } from "../../types";
import { ApiError } from "../../lib/api";

const formatTarget = (targetType: string | null, targetId: number | null) => {
  if (!targetType) {
    return "System";
  }

  const segments = targetType.split("\\");
  const label = segments[segments.length - 1] ?? targetType;
  return targetId ? `${label} #${targetId}` : label;
};

const AdminAuditPage = () => {
  const { authorizedRequest } = useAuth();
  const [table, setTable] = useState<PaginatedResponse<AuditLog> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("");
  const [actorFilter, setActorFilter] = useState("");

  const logs = useMemo(() => table?.data ?? [], [table]);
  const lastPage = useMemo(() => (table ? Math.max(1, Math.ceil(table.total / table.per_page)) : 1), [table]);

  const fetchLogs = useCallback(
    async (nextPage = 1) => {
      setPage(nextPage);
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({ page: String(nextPage), per_page: "20" });
        const actionValue = actionFilter.trim();
        const actorValue = actorFilter.trim();

        if (actionValue.length > 0) {
          params.set("action", actionValue);
        }

        if (actorValue.length > 0) {
          params.set("actor_email", actorValue);
        }

        const response = await authorizedRequest<PaginatedResponse<AuditLog>>(`/admin/audit-logs?${params.toString()}`);
        setTable(response);
        setPage(response.current_page);
      } catch (err) {
        if (err instanceof ApiError && err.status !== 401) {
          setError("Unable to load audit logs right now.");
        }
      } finally {
        setLoading(false);
      }
    },
    [actionFilter, actorFilter, authorizedRequest]
  );

  useEffect(() => {
    fetchLogs().catch(() => undefined);
  }, [fetchLogs]);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-white">Audit Logs</h1>
        <p className="text-sm text-white/60">Every privileged action is recorded with IP address, user agent, and metadata.</p>
      </header>

      <div className="flex flex-col gap-3 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-6">
          <label className="text-sm text-white/70">
            <span className="mr-2">Filter by action</span>
            <input
              value={actionFilter}
              onChange={(event) => setActionFilter(event.target.value)}
              onBlur={() => fetchLogs(1).catch(() => undefined)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  fetchLogs(1).catch(() => undefined);
                }
              }}
              className="mt-1 w-64 rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-white outline-none focus:border-accent"
              placeholder="e.g. order.placed"
            />
          </label>
          <label className="text-sm text-white/70">
            <span className="mr-2">Actor email</span>
            <input
              value={actorFilter}
              onChange={(event) => setActorFilter(event.target.value)}
              onBlur={() => fetchLogs(1).catch(() => undefined)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  fetchLogs(1).catch(() => undefined);
                }
              }}
              className="mt-1 w-64 rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-white outline-none focus:border-accent"
              placeholder="student@example.com"
            />
          </label>
        </div>
        <div className="flex items-center gap-2 text-sm text-white/70">
          <button
            type="button"
            onClick={() => fetchLogs(page).catch(() => undefined)}
            className="rounded-full border border-white/20 px-4 py-2 transition hover:border-white/40 hover:text-white"
            disabled={loading}
          >
            Refresh
          </button>
          {loading && <span className="text-xs text-white/50">Loading…</span>}
        </div>
      </div>

      {error && <p className="text-sm text-rose-300">{error}</p>}

      <div className="space-y-3 text-sm text-white/70">
        {logs.map((log) => (
          <article key={log.id} className="rounded-3xl border border-white/10 bg-white/5 p-6">
            <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
              <div>
                <p className="text-xs uppercase tracking-wide text-white/50">{log.action}</p>
                <h2 className="text-lg font-semibold text-white">{formatTarget(log.target_type, log.target_id)}</h2>
              </div>
              <div className="text-xs text-white/50">{new Date(log.created_at).toLocaleString()}</div>
            </div>
            <div className="mt-3 space-y-1 text-xs text-white/60">
              <p>Actor: {log.actor?.email ?? "System"}</p>
              {log.ip && <p>IP Address: {log.ip}</p>}
              {log.user_agent && <p>User Agent: {log.user_agent}</p>}
            </div>
            {log.metadata && (
              <pre className="mt-4 overflow-x-auto rounded-2xl bg-black/30 p-4 text-xs text-white/70">
                {JSON.stringify(log.metadata, null, 2)}
              </pre>
            )}
          </article>
        ))}
        {logs.length === 0 && !loading && !error && (
          <div className="rounded-3xl border border-dashed border-white/10 bg-white/5 p-6 text-sm text-white/60">
            No audit entries recorded yet.
          </div>
        )}
      </div>

      {table && table.total > table.per_page && (
        <div className="flex items-center justify-between rounded-3xl border border-white/10 bg-surface/80 px-6 py-4 text-sm text-white/70">
          <span>
            Page {page} of {lastPage}
          </span>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => fetchLogs(Math.max(1, page - 1)).catch(() => undefined)}
              disabled={page <= 1 || loading}
              className="rounded-full border border-white/20 px-4 py-2 transition hover:border-white/40 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => fetchLogs(Math.min(lastPage, page + 1)).catch(() => undefined)}
              disabled={page >= lastPage || loading}
              className="rounded-full border border-white/20 px-4 py-2 transition hover:border-white/40 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminAuditPage;
