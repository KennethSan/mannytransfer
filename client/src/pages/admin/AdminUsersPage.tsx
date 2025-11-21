import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import type { ApiUser, PaginatedResponse } from "../../types";
import { ApiError } from "../../lib/api";

const formatDate = (value: string | null) => {
  if (!value) {
    return "—";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString();
};

const AdminUsersPage = () => {
  const { authorizedRequest } = useAuth();
  const [table, setTable] = useState<PaginatedResponse<ApiUser> | null>(null);
  const [page, setPage] = useState(1);
  const [roleFilter, setRoleFilter] = useState<"all" | "admin" | "user">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "frozen">("all");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<number | null>(null);

  const users = useMemo(() => table?.data ?? [], [table]);
  const lastPage = useMemo(() => (table ? Math.max(1, Math.ceil(table.total / table.per_page)) : 1), [table]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 350);

    return () => clearTimeout(timer);
  }, [searchInput]);

  const fetchUsers = useCallback(
    async (nextPage = 1) => {
      setPage(nextPage);
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({ page: String(nextPage), per_page: "20" });
        if (roleFilter !== "all") {
          params.set("role", roleFilter);
        }
        if (statusFilter !== "all") {
          params.set("is_frozen", statusFilter === "frozen" ? "1" : "0");
        }
        if (debouncedSearch.length > 0) {
          params.set("search", debouncedSearch);
        }

        const response = await authorizedRequest<PaginatedResponse<ApiUser>>(`/admin/users?${params.toString()}`);
        setTable(response);
      } catch (err) {
        if (err instanceof ApiError && err.status !== 401) {
          setError("Unable to load user directory right now.");
        }
      } finally {
        setLoading(false);
      }
    },
    [authorizedRequest, roleFilter, statusFilter, debouncedSearch]
  );

  useEffect(() => {
    fetchUsers(1).catch(() => undefined);
  }, [fetchUsers]);

  const toggleFreeze = async (user: ApiUser) => {
    setFeedback(null);
    setUpdatingId(user.id);

    try {
      const response = await authorizedRequest<{ user: ApiUser }>(`/admin/users/${user.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_frozen: !user.is_frozen }),
      });

      setTable((current) => {
        if (!current) {
          return current;
        }

        return {
          ...current,
          data: current.data.map((entry) => (entry.id === user.id ? response.user : entry)),
        };
      });

      setFeedback(`${response.user.email} is now ${response.user.is_frozen ? "frozen" : "active"}.`);
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details as Record<string, string[]> | undefined;
        const firstMessage = details ? Object.values(details)[0]?.[0] : null;
        setFeedback(firstMessage ?? "Unable to update this user. Try again.");
      } else {
        setFeedback("Unable to update this user. Try again.");
      }
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-white">User Directory</h1>
        <p className="text-sm text-white/60">Review student enrollment, wallet status, and freeze accounts when required.</p>
      </header>

      <div className="flex flex-col gap-3 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:gap-6">
          <label className="text-sm text-white/70">
            <span className="mr-2">Role</span>
            <select
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value as typeof roleFilter)}
              className="mt-1 w-44 rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-white outline-none focus:border-accent"
            >
              <option value="all">All</option>
              <option value="user">Students</option>
              <option value="admin">Admins</option>
            </select>
          </label>
          <label className="text-sm text-white/70">
            <span className="mr-2">Status</span>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
              className="mt-1 w-44 rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-white outline-none focus:border-accent"
            >
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="frozen">Frozen</option>
            </select>
          </label>
        </div>
        <div className="flex items-center gap-3 text-sm text-white/70">
          <input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Search by name or email"
            className="w-64 rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-white outline-none focus:border-accent"
          />
          <button
            type="button"
            onClick={() => fetchUsers(1).catch(() => undefined)}
            className="rounded-full border border-white/20 px-4 py-2 transition hover:border-white/40 hover:text-white"
            disabled={loading}
          >
            Refresh
          </button>
          {loading && <span className="text-xs text-white/50">Loading…</span>}
        </div>
      </div>

      {feedback && <p className="text-sm text-emerald-300">{feedback}</p>}
      {error && <p className="text-sm text-rose-300">{error}</p>}

      <div className="overflow-hidden rounded-3xl border border-white/10 bg-surface/80 shadow-lg shadow-primary/10">
        {loading && users.length === 0 ? (
          <p className="px-6 py-8 text-sm text-white/60">Loading users…</p>
        ) : (
          <table className="min-w-full text-left text-sm text-white/80">
            <thead className="bg-white/5 text-xs uppercase tracking-wide text-white/60">
              <tr>
                <th className="px-6 py-3">Name</th>
                <th className="px-6 py-3">Email</th>
                <th className="px-6 py-3">Role</th>
                <th className="px-6 py-3">KYC</th>
                <th className="px-6 py-3">Last Login</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {users.map((user) => (
                <tr key={user.id} className="hover:bg-white/5">
                  <td className="px-6 py-4 font-semibold text-white">{user.name}</td>
                  <td className="px-6 py-4">{user.email}</td>
                  <td className="px-6 py-4 capitalize text-white/70">{user.role}</td>
                  <td className="px-6 py-4 capitalize text-white/70">{user.kyc_status}</td>
                  <td className="px-6 py-4 text-white/60">{formatDate(user.last_login_at)}</td>
                  <td className="px-6 py-4 text-white/70">{user.is_frozen ? "Frozen" : "Active"}</td>
                  <td className="px-6 py-4 text-right text-xs">
                    <button
                      type="button"
                      onClick={() => toggleFreeze(user)}
                      className={`rounded-full border px-3 py-1 transition ${
                        user.is_frozen
                          ? "border-emerald-300/40 text-emerald-300 hover:border-emerald-300 hover:text-emerald-100"
                          : "border-rose-300/40 text-rose-300 hover:border-rose-300 hover:text-rose-100"
                      }`}
                      disabled={updatingId === user.id}
                    >
                      {updatingId === user.id ? "Saving…" : user.is_frozen ? "Unfreeze" : "Freeze"}
                    </button>
                  </td>
                </tr>
              ))}
              {users.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} className="px-6 py-4 text-sm text-white/60">
                    No users match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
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
              onClick={() => fetchUsers(Math.max(1, page - 1)).catch(() => undefined)}
              disabled={page <= 1 || loading}
              className="rounded-full border border-white/20 px-4 py-2 transition hover:border-white/40 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => fetchUsers(Math.min(lastPage, page + 1)).catch(() => undefined)}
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

export default AdminUsersPage;
