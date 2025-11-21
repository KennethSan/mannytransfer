import type { FormEvent } from "react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import type { ApiUser, PaginatedResponse, Transaction, Asset } from "../../types";
import { ApiError } from "../../lib/api";

interface ManualAdjustmentForm {
  email: string;
  assetId: number | null;
  amount: string;
  notes: string;
  type: "credit" | "debit";
}

const AdminTransactionsPage = () => {
  const { authorizedRequest } = useAuth();
  const [table, setTable] = useState<PaginatedResponse<Transaction> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [typeFilter, setTypeFilter] = useState<"deposit" | "withdraw" | "all">("all");
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [processingId, setProcessingId] = useState<number | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [manualForm, setManualForm] = useState<ManualAdjustmentForm>({
    email: "",
    assetId: null,
    amount: "100",
    notes: "",
    type: "credit",
  });
  const [manualMessage, setManualMessage] = useState<string | null>(null);
  const [manualError, setManualError] = useState<string | null>(null);
  const [submittingManual, setSubmittingManual] = useState(false);

  const transactions = useMemo(() => table?.data ?? [], [table]);
  const lastPage = useMemo(() => (table ? Math.max(1, Math.ceil(table.total / table.per_page)) : 1), [table]);

  const fetchTransactions = useCallback(
    async (nextPage = 1) => {
      setLoading(true);
      setError(null);
      setPage(nextPage);

      try {
        const params = new URLSearchParams({ page: String(nextPage), per_page: "25" });
        if (statusFilter !== "all") {
          params.set("status", statusFilter);
        }
        if (typeFilter !== "all") {
          params.set("type", typeFilter);
        }

        const response = await authorizedRequest<PaginatedResponse<Transaction>>(`/admin/transactions?${params.toString()}`);
        setTable(response);
      } catch (err) {
        if (err instanceof ApiError && err.status !== 401) {
          setError("Unable to load transaction queue right now.");
        }
      } finally {
        setLoading(false);
      }
    },
    [authorizedRequest, statusFilter, typeFilter]
  );

  useEffect(() => {
    fetchTransactions(1).catch(() => undefined);
  }, [fetchTransactions]);

  useEffect(() => {
    authorizedRequest<{ assets: Asset[] }>("/assets")
      .then((response) => setAssets(response.assets))
      .catch(() => undefined);
  }, [authorizedRequest]);

  const assetLabel = useCallback(
    (assetId: number) => assets.find((asset) => asset.id === assetId)?.symbol ?? `Asset ${assetId}`,
    [assets]
  );

  const approve = async (transaction: Transaction) => {
    setProcessingId(transaction.id);
    setActionMessage(null);
    setError(null);

    try {
      const noteInput = window.prompt("Optional note for this approval?", "");
      const body = noteInput && noteInput.trim().length > 0 ? { notes: noteInput.trim() } : undefined;
      const response = await authorizedRequest<{ transaction: Transaction }>(`/admin/transactions/${transaction.id}/approve`, {
        method: "POST",
        body: body ? JSON.stringify(body) : undefined,
      });
      setTable((current) => {
        if (!current) {
          return current;
        }
        return {
          ...current,
          data: current.data.map((entry) => (entry.id === transaction.id ? response.transaction : entry)),
        };
      });
      setActionMessage(`Transaction ${transaction.reference} approved.`);
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details as Record<string, string[]> | undefined;
        const firstMessage = details ? Object.values(details)[0]?.[0] : null;
        setError(firstMessage ?? "Unable to approve this transaction.");
      } else {
        setError("Unable to approve this transaction.");
      }
    } finally {
      setProcessingId(null);
    }
  };

  const reject = async (transaction: Transaction) => {
    setProcessingId(transaction.id);
    setActionMessage(null);
    setError(null);

    try {
      const noteInput = window.prompt("Add a rejection note?", "");
      const body = noteInput && noteInput.trim().length > 0 ? { notes: noteInput.trim() } : undefined;
      const response = await authorizedRequest<{ transaction: Transaction }>(`/admin/transactions/${transaction.id}/reject`, {
        method: "POST",
        body: body ? JSON.stringify(body) : undefined,
      });
      setTable((current) => {
        if (!current) {
          return current;
        }
        return {
          ...current,
          data: current.data.map((entry) => (entry.id === transaction.id ? response.transaction : entry)),
        };
      });
      setActionMessage(`Transaction ${transaction.reference} rejected.`);
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details as Record<string, string[]> | undefined;
        const firstMessage = details ? Object.values(details)[0]?.[0] : null;
        setError(firstMessage ?? "Unable to reject this transaction.");
      } else {
        setError("Unable to reject this transaction.");
      }
    } finally {
      setProcessingId(null);
    }
  };

  const handleManualSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setManualMessage(null);
    setManualError(null);

    if (!manualForm.assetId) {
      setManualError("Select an asset before submitting.");
      return;
    }

    const numericAmount = Number(manualForm.amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setManualError("Enter a valid adjustment amount.");
      return;
    }

    setSubmittingManual(true);

    try {
      const emailSearch = manualForm.email.trim().toLowerCase();
      const userSearch = await authorizedRequest<PaginatedResponse<ApiUser>>(
        `/admin/users?search=${encodeURIComponent(manualForm.email)}&per_page=5`
      );

      const targetUser = userSearch.data.find((candidate) => candidate.email.toLowerCase() === emailSearch);
      if (!targetUser) {
        setManualError("No user found with that email.");
        return;
      }

      const payload = {
        user_id: targetUser.id,
        asset_id: manualForm.assetId,
        amount: numericAmount,
        notes: manualForm.notes.trim().length > 0 ? manualForm.notes : undefined,
      };

      const endpoint = manualForm.type === "credit" ? "/admin/transactions/credit" : "/admin/transactions/debit";
      await authorizedRequest<{ transaction: Transaction }>(endpoint, {
        method: "POST",
        body: JSON.stringify(payload),
      });

      setManualMessage(`Manual ${manualForm.type} completed for ${targetUser.email}.`);
      setManualForm((current) => ({ ...current, notes: "" }));
      await fetchTransactions(page);
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details as Record<string, string[]> | undefined;
        const firstMessage = details ? Object.values(details)[0]?.[0] : null;
        setManualError(firstMessage ?? "Adjustment failed. Try again.");
      } else {
        setManualError("Adjustment failed. Try again.");
      }
    } finally {
      setSubmittingManual(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-white">Transaction Oversight</h1>
        <p className="text-sm text-white/60">Approve deposits and withdrawals, or manually credit demo balances.</p>
      </header>

      <section className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
          <h2 className="text-lg font-semibold text-white">Filters</h2>
          <p className="mt-2 text-sm text-white/60">Focus on pending queue or drill into prior approvals.</p>
          <div className="mt-4 space-y-3 text-sm text-white/70">
            <label className="block">
              <span className="text-white/70">Status</span>
              <select
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
                className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-white outline-none focus:border-accent"
              >
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="all">All</option>
              </select>
            </label>
            <label className="block">
              <span className="text-white/70">Type</span>
              <select
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value as typeof typeFilter)}
                className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-white outline-none focus:border-accent"
              >
                <option value="all">All</option>
                <option value="deposit">Deposits</option>
                <option value="withdraw">Withdrawals</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => fetchTransactions(page).catch(() => undefined)}
              className="w-full rounded-full border border-white/20 px-4 py-2 text-sm text-white/80 transition hover:border-white/40 hover:text-white"
              disabled={loading}
            >
              Refresh
            </button>
            {loading && <p className="text-xs text-white/50">Loading…</p>}
          </div>
        </div>

        <form
          onSubmit={handleManualSubmit}
          className="space-y-4 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10 lg:col-span-2"
        >
          <h2 className="text-lg font-semibold text-white">Manual Credit / Debit</h2>
          <p className="text-sm text-white/60">Use sparingly to reset balances during exercises. We locate the user by their email.</p>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm text-white/70">
              <span>Email</span>
              <input
                type="email"
                value={manualForm.email}
                onChange={(event) => setManualForm((current) => ({ ...current, email: event.target.value }))}
                className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
                required
              />
            </label>
            <label className="text-sm text-white/70">
              <span>Asset</span>
              <select
                value={manualForm.assetId ?? ""}
                onChange={(event) =>
                  setManualForm((current) => ({
                    ...current,
                    assetId: event.target.value ? Number(event.target.value) : null,
                  }))
                }
                className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
                required
              >
                <option value="" disabled>
                  Select asset
                </option>
                {assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.symbol}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm text-white/70">
              <span>Amount</span>
              <input
                type="number"
                min="0"
                step="0.00000001"
                value={manualForm.amount}
                onChange={(event) => setManualForm((current) => ({ ...current, amount: event.target.value }))}
                className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
                required
              />
            </label>
            <label className="text-sm text-white/70">
              <span>Action</span>
              <select
                value={manualForm.type}
                onChange={(event) => setManualForm((current) => ({ ...current, type: event.target.value as ManualAdjustmentForm["type"] }))}
                className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
              >
                <option value="credit">Credit (add funds)</option>
                <option value="debit">Debit (remove funds)</option>
              </select>
            </label>
          </div>
          <label className="text-sm text-white/70">
            <span>Notes</span>
            <textarea
              value={manualForm.notes}
              onChange={(event) => setManualForm((current) => ({ ...current, notes: event.target.value }))}
              className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
              rows={3}
              placeholder="Reason for adjustment"
            />
          </label>
          {manualError && <p className="text-sm text-rose-300">{manualError}</p>}
          {manualMessage && <p className="text-sm text-emerald-300">{manualMessage}</p>}
          <button
            type="submit"
            disabled={submittingManual}
            className="w-full rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-70"
          >
            {submittingManual ? "Processing…" : "Apply Adjustment"}
          </button>
        </form>
      </section>

      {actionMessage && <p className="text-sm text-emerald-300">{actionMessage}</p>}
      {error && <p className="text-sm text-rose-300">{error}</p>}

      <div className="overflow-hidden rounded-3xl border border-white/10 bg-surface/80 shadow-lg shadow-primary/10">
        {loading && transactions.length === 0 ? (
          <p className="px-6 py-8 text-sm text-white/60">Loading transactions…</p>
        ) : (
          <table className="min-w-full text-left text-sm text-white/80">
            <thead className="bg-white/5 text-xs uppercase tracking-wide text-white/60">
              <tr>
                <th className="px-6 py-3">Reference</th>
                <th className="px-6 py-3">User</th>
                <th className="px-6 py-3">Asset</th>
                <th className="px-6 py-3">Amount</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3">Created</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {transactions.map((transaction) => (
                <tr key={transaction.id} className="hover:bg-white/5">
                  <td className="px-6 py-4 font-semibold text-white">{transaction.reference}</td>
                  <td className="px-6 py-4 text-white/70">{transaction.user?.email ?? transaction.user_id}</td>
                  <td className="px-6 py-4">{assetLabel(transaction.asset_id)}</td>
                  <td className="px-6 py-4">{transaction.amount}</td>
                  <td className="px-6 py-4 capitalize text-white/70">{transaction.status}</td>
                  <td className="px-6 py-4 text-xs text-white/60">{new Date(transaction.created_at).toLocaleString()}</td>
                  <td className="px-6 py-4 text-right text-xs">
                    {transaction.status === "pending" ? (
                      <div className="inline-flex gap-2">
                        <button
                          type="button"
                          onClick={() => approve(transaction)}
                          className="rounded-full border border-emerald-300/40 px-3 py-1 text-emerald-300 transition hover:border-emerald-300 hover:text-emerald-100"
                          disabled={processingId === transaction.id}
                        >
                          {processingId === transaction.id ? "Saving…" : "Approve"}
                        </button>
                        <button
                          type="button"
                          onClick={() => reject(transaction)}
                          className="rounded-full border border-rose-300/40 px-3 py-1 text-rose-300 transition hover:border-rose-300 hover:text-rose-100"
                          disabled={processingId === transaction.id}
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-white/50">—</span>
                    )}
                  </td>
                </tr>
              ))}
              {transactions.length === 0 && !loading && (
                <tr>
                  <td colSpan={7} className="px-6 py-4 text-sm text-white/60">
                    No transactions match the current filters.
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
              onClick={() => fetchTransactions(Math.max(1, page - 1)).catch(() => undefined)}
              disabled={page <= 1 || loading}
              className="rounded-full border border-white/20 px-4 py-2 transition hover:border-white/40 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => fetchTransactions(Math.min(lastPage, page + 1)).catch(() => undefined)}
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

export default AdminTransactionsPage;
