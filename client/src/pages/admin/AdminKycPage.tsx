import { useState, useEffect, useCallback, useMemo } from "react";
import { useAuth } from "../../contexts/AuthContext";
import type { KycDocument, PaginatedResponse } from "../../types";
import { API_BASE_URL, ApiError } from "../../lib/api";

const AdminKycPage = () => {
  const { authorizedRequest, token } = useAuth();
  const [table, setTable] = useState<PaginatedResponse<KycDocument> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<"all" | "pending" | "approved" | "rejected">("pending");

  const documents = useMemo(() => table?.data ?? [], [table]);
  const lastPage = useMemo(() => (table ? Math.max(1, Math.ceil(table.total / table.per_page)) : 1), [table]);

  const fetchDocuments = useCallback(
    async (nextPage = 1) => {
      setPage(nextPage);
      setLoading(true);
      setError(null);

      try {
        const params = new URLSearchParams({ page: String(nextPage), per_page: "20" });
        if (statusFilter !== "all") {
          params.set("status", statusFilter);
        }

  const response = await authorizedRequest<PaginatedResponse<KycDocument>>(`/admin/kyc/documents?${params.toString()}`);
  setTable(response);
  setPage(response.current_page);
      } catch (err) {
        if (err instanceof ApiError && err.status !== 401) {
          setError("Unable to load KYC submissions.");
        }
      } finally {
        setLoading(false);
      }
    },
    [authorizedRequest, statusFilter]
  );

  useEffect(() => {
    fetchDocuments(1).catch(() => undefined);
  }, [fetchDocuments]);

  const review = async (document: KycDocument, status: "approved" | "rejected") => {
    setActionMessage(null);
    try {
      setSubmittingId(document.id);
      const response = await authorizedRequest<{ document: KycDocument }>(`/admin/kyc/documents/${document.id}/review`, {
        method: "POST",
        body: JSON.stringify({ status }),
      });
      setActionMessage(`Document ${response.document.id} marked as ${status}.`);
      const nextPage = documents.length <= 1 && page > 1 ? page - 1 : page;
      await fetchDocuments(nextPage);
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details as Record<string, string[]> | undefined;
        const firstMessage = details ? Object.values(details)[0]?.[0] : null;
        setActionMessage(firstMessage ?? "Review action failed. Try again.");
      } else {
        setActionMessage("Review action failed. Try again.");
      }
    } finally {
      setSubmittingId(null);
    }
  };

  const download = async (kycDoc: KycDocument) => {
    if (!token) {
      setActionMessage("Session expired. Log in again.");
      return;
    }

    try {
      setDownloadingId(kycDoc.id);
      const base = API_BASE_URL.length ? API_BASE_URL : "";
      const response = await fetch(`${base}/api/admin/kyc/documents/${kycDoc.id}/download`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/octet-stream",
        },
      });

      if (!response.ok) {
        if (response.status === 404) {
          setActionMessage("Document is no longer available for download.");
          return;
        }

        if (response.status === 401) {
          setActionMessage("Session expired. Log in again.");
          return;
        }

        throw new Error("download_failed");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = kycDoc.original_filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      window.URL.revokeObjectURL(url);

      setActionMessage(`Download started for ${kycDoc.original_filename}.`);
    } catch (err) {
      setActionMessage("Download failed. Please try again.");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-white">KYC Review Queue</h1>
        <p className="text-sm text-white/60">Review submitted identification documents and approve, reject, or request resubmission.</p>
      </header>
      <div className="flex flex-col gap-3 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10 md:flex-row md:items-center md:justify-between">
        <label className="text-sm text-white/70">
          <span className="mr-2">Status</span>
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
            className="mt-1 w-48 rounded-2xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-white outline-none focus:border-accent"
          >
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="all">All</option>
          </select>
        </label>
        <div className="flex items-center gap-2 text-sm text-white/70">
          <button
            type="button"
            onClick={() => fetchDocuments(page).catch(() => undefined)}
            className="rounded-full border border-white/20 px-4 py-2 transition hover:border-white/40 hover:text-white"
            disabled={loading}
          >
            Refresh
          </button>
          {loading && <span className="text-xs text-white/50">Syncing…</span>}
        </div>
      </div>
      {actionMessage && <p className="text-sm text-white/70">{actionMessage}</p>}
      <div className="overflow-hidden rounded-3xl border border-white/10 bg-surface/80 shadow-lg shadow-primary/10">
        {loading ? (
          <p className="px-6 py-8 text-sm text-white/60">Loading submissions…</p>
        ) : (
          <table className="min-w-full text-left text-sm text-white/80">
            <thead className="bg-white/5 text-xs uppercase tracking-wide text-white/60">
              <tr>
                <th className="px-6 py-3">User</th>
                <th className="px-6 py-3">Document</th>
                <th className="px-6 py-3">Filename</th>
                <th className="px-6 py-3">Submitted</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {documents.map((doc) => (
                <tr key={doc.id} className="hover:bg-white/5">
                  <td className="px-6 py-4 font-semibold text-white">{doc.user?.email ?? doc.user_id}</td>
                  <td className="px-6 py-4">
                    <div>{doc.doc_type}</div>
                    {doc.notes && <p className="text-xs text-white/50">Notes: {doc.notes}</p>}
                  </td>
                  <td className="px-6 py-4">{doc.original_filename}</td>
                  <td className="px-6 py-4">{new Date(doc.created_at).toLocaleString()}</td>
                  <td className="px-6 py-4 capitalize text-white/70">{doc.status}</td>
                  <td className="px-6 py-4 text-right text-xs">
                    <div className="inline-flex gap-2">
                      <button
                        type="button"
                        onClick={() => download(doc)}
                        className="rounded-full border border-white/20 px-3 py-1 text-white/80 transition hover:border-white/40 hover:text-white"
                        disabled={downloadingId === doc.id}
                      >
                        {downloadingId === doc.id ? "Preparing…" : "Download"}
                      </button>
                      <button
                        type="button"
                        onClick={() => review(doc, "approved")}
                        className="rounded-full border border-emerald-300/40 px-3 py-1 text-emerald-300 transition hover:border-emerald-300 hover:text-emerald-100"
                        disabled={submittingId === doc.id}
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() => review(doc, "rejected")}
                        className="rounded-full border border-rose-300/40 px-3 py-1 text-rose-300 transition hover:border-rose-300 hover:text-rose-100"
                        disabled={submittingId === doc.id}
                      >
                        Reject
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {documents.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-4 text-sm text-white/60">
                    No submissions waiting for review.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
      {table && table.total > table.per_page && (
        <div className="flex items-center justify-between text-sm text-white/70">
          <span>
            Page {page} of {lastPage}
          </span>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => fetchDocuments(Math.max(1, page - 1)).catch(() => undefined)}
              disabled={page <= 1 || loading}
              className="rounded-full border border-white/20 px-3 py-1 transition hover:border-white/40 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              onClick={() => fetchDocuments(Math.min(lastPage, page + 1)).catch(() => undefined)}
              disabled={page >= lastPage || loading}
              className="rounded-full border border-white/20 px-3 py-1 transition hover:border-white/40 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-sm text-rose-300">{error}</p>}
    </div>
  );
};

export default AdminKycPage;
