import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { ApiError } from "../../lib/api";
import type { KycDocument, PaginatedResponse, Transaction, Wallet } from "../../types";

const PortfolioPage = () => {
  const { user, authorizedRequest, refreshProfile } = useAuth();
  const [wallets, setWallets] = useState<Wallet[]>(user?.wallets ?? []);
  const [documents, setDocuments] = useState<KycDocument[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [kycMessage, setKycMessage] = useState<string | null>(null);
  const [fundingMessage, setFundingMessage] = useState<string | null>(null);
  const [fundingError, setFundingError] = useState<string | null>(null);

  const [depositAssetId, setDepositAssetId] = useState<number | null>(null);
  const [depositAmount, setDepositAmount] = useState("1000");
  const [depositNotes, setDepositNotes] = useState("");
  const [processingDeposit, setProcessingDeposit] = useState(false);

  const [withdrawAssetId, setWithdrawAssetId] = useState<number | null>(null);
  const [withdrawAmount, setWithdrawAmount] = useState("0.1");
  const [withdrawAddress, setWithdrawAddress] = useState("");
  const [withdrawNotes, setWithdrawNotes] = useState("");
  const [withdrawTotpCode, setWithdrawTotpCode] = useState("");
  const [withdrawBackupCode, setWithdrawBackupCode] = useState("");
  const [processingWithdraw, setProcessingWithdraw] = useState(false);

  const assetOptions = useMemo(() => {
    const entries = new Map<number, string>();
    wallets.forEach((wallet) => {
      entries.set(wallet.asset_id, wallet.asset?.symbol ?? `Asset ${wallet.asset_id}`);
    });
    return Array.from(entries.entries()).map(([value, label]) => ({ value, label }));
  }, [wallets]);

  const [docType, setDocType] = useState("Government ID");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const fetchPortfolio = async () => {
      setLoading(true);
      setKycMessage(null);

      try {
        const [walletResponse, documentResponse, transactionResponse] = await Promise.all([
          authorizedRequest<{ wallets: Wallet[] }>("/wallets"),
          authorizedRequest<{ documents: KycDocument[] }>("/kyc/documents"),
          authorizedRequest<PaginatedResponse<Transaction>>("/transactions"),
        ]);

        if (!active) {
          return;
        }

        setWallets(walletResponse.wallets);
        setDocuments(documentResponse.documents);
        setTransactions(transactionResponse.data);
        setDepositAssetId((current) => current ?? walletResponse.wallets[0]?.asset_id ?? null);
        setWithdrawAssetId((current) => current ?? walletResponse.wallets[0]?.asset_id ?? null);
      } catch (err) {
        if (err instanceof ApiError && err.status !== 401) {
          setKycMessage("We could not load your KYC records. Try refreshing the page.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    fetchPortfolio().catch(() => undefined);

    return () => {
      active = false;
    };
  }, [authorizedRequest]);

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null;
    setFile(selected);
  };

  const handleDeposit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFundingError(null);
    setFundingMessage(null);

    if (!depositAssetId) {
      setFundingError("Select an asset to deposit.");
      return;
    }

    const numericAmount = Number(depositAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFundingError("Enter a valid deposit amount.");
      return;
    }

    setProcessingDeposit(true);

    try {
      await authorizedRequest<{ transaction: Transaction }>("/transactions/deposit", {
        method: "POST",
        body: JSON.stringify({
          asset_id: depositAssetId,
          amount: numericAmount,
          notes: depositNotes.trim().length > 0 ? depositNotes : undefined,
        }),
      });

      setFundingMessage("Deposit request submitted for instructor approval.");
      setDepositNotes("");
      await refreshProfile();
      const [walletResponse, transactionResponse] = await Promise.all([
        authorizedRequest<{ wallets: Wallet[] }>("/wallets"),
        authorizedRequest<PaginatedResponse<Transaction>>("/transactions"),
      ]);
      setWallets(walletResponse.wallets);
      setTransactions(transactionResponse.data);
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details as Record<string, string[]> | undefined;
        const firstMessage = details ? Object.values(details)[0]?.[0] : null;
        setFundingError(firstMessage ?? "Deposit request failed. Try again.");
      } else {
        setFundingError("Deposit request failed. Try again.");
      }
    } finally {
      setProcessingDeposit(false);
    }
  };

  const handleWithdraw = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFundingError(null);
    setFundingMessage(null);

    if (!withdrawAssetId) {
      setFundingError("Select an asset to withdraw.");
      return;
    }

    const numericAmount = Number(withdrawAmount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFundingError("Enter a valid withdrawal amount.");
      return;
    }

    const totpCode = withdrawTotpCode.trim();
    const backupCode = withdrawBackupCode.trim();

    if (totpCode.length === 0 && backupCode.length === 0) {
      setFundingError("Enter your 6-digit TOTP code or a backup code to proceed.");
      return;
    }

    if (totpCode.length > 0 && !/^[0-9]{6}$/.test(totpCode)) {
      setFundingError("Two-factor codes must be exactly 6 digits.");
      return;
    }

    setProcessingWithdraw(true);

    try {
      await authorizedRequest<{ transaction: Transaction }>("/transactions/withdraw", {
        method: "POST",
        body: JSON.stringify({
          asset_id: withdrawAssetId,
          amount: numericAmount,
          external_address: withdrawAddress.trim().length > 0 ? withdrawAddress : undefined,
          notes: withdrawNotes.trim().length > 0 ? withdrawNotes : undefined,
          totp_code: totpCode.length > 0 ? totpCode : undefined,
          backup_code: backupCode.length > 0 ? backupCode : undefined,
        }),
      });

      setFundingMessage("Withdrawal request submitted and awaiting review.");
      setWithdrawNotes("");
      setWithdrawTotpCode("");
      setWithdrawBackupCode("");
      await refreshProfile();
      const [walletResponse, transactionResponse] = await Promise.all([
        authorizedRequest<{ wallets: Wallet[] }>("/wallets"),
        authorizedRequest<PaginatedResponse<Transaction>>("/transactions"),
      ]);
      setWallets(walletResponse.wallets);
      setTransactions(transactionResponse.data);
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details as Record<string, string[]> | undefined;
        const firstMessage = details ? Object.values(details)[0]?.[0] : null;
        setFundingError(firstMessage ?? "Withdrawal request failed. Check balances and try again.");
      } else {
        setFundingError("Withdrawal request failed. Try again.");
      }
    } finally {
      setProcessingWithdraw(false);
    }
  };

  const handleUpload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setUploadError(null);

    if (!file) {
      setUploadError("Please select a document to upload.");
      return;
    }

    const formData = new FormData();
    formData.append("doc_type", docType);
    formData.append("document", file);
    if (notes.trim().length > 0) {
      formData.append("notes", notes);
    }

    setUploading(true);

    try {
      const response = await authorizedRequest<{ document: KycDocument }>("/kyc/documents", {
        method: "POST",
        body: formData,
      });

      setDocuments((current) => [response.document, ...current]);
      setDocType("Government ID");
      setNotes("");
      setFile(null);
      setKycMessage("Document submitted. Your instructor will review it shortly.");
      await refreshProfile();
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details as Record<string, string[]> | undefined;
        const firstMessage = details ? Object.values(details)[0]?.[0] : null;
        setUploadError(firstMessage ?? "Upload failed. Please try again.");
      } else {
        setUploadError("Upload failed. Please try again.");
      }
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-white">Portfolio</h1>
        <p className="text-sm text-white/60">Track simulated wallet balances and submit documents for KYC approval.</p>
        <p className="text-xs text-white/50">Current KYC status: {user?.kyc_status ?? "pending"}</p>
      </header>

      <div className="overflow-hidden rounded-3xl border border-white/10 bg-surface/80 shadow-lg shadow-primary/10">
        <table className="min-w-full text-left text-sm text-white/80">
          <thead className="bg-white/5 text-xs uppercase tracking-wide text-white/60">
            <tr>
              <th className="px-6 py-3">Asset</th>
              <th className="px-6 py-3">Available</th>
              <th className="px-6 py-3">Locked</th>
              <th className="px-6 py-3">Primary</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {wallets.map((wallet) => (
              <tr key={wallet.id} className="hover:bg-white/5">
                <td className="px-6 py-4 font-semibold text-white">{wallet.asset?.symbol ?? wallet.asset_id}</td>
                <td className="px-6 py-4">{wallet.balance_available}</td>
                <td className="px-6 py-4">{wallet.balance_locked}</td>
                <td className="px-6 py-4 text-xs text-white/60">{wallet.is_primary ? "Primary" : "—"}</td>
              </tr>
            ))}
            {wallets.length === 0 && !loading && (
              <tr>
                <td colSpan={4} className="px-6 py-4 text-sm text-white/60">
                  No wallets found. Place an order to generate balances.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <section className="grid gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleDeposit}
          className="space-y-4 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10"
        >
          <header>
            <h2 className="text-lg font-semibold text-white">Simulated Deposit</h2>
            <p className="text-sm text-white/60">Request virtual funds from an administrator to top up your simulated balance.</p>
          </header>
          <label className="block text-sm">
            <span className="text-white/70">Asset</span>
            <select
              value={depositAssetId ?? ""}
              onChange={(event) => setDepositAssetId(Number(event.target.value))}
              className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
              required
              disabled={assetOptions.length === 0}
            >
              <option value="" disabled>
                Select asset
              </option>
              {assetOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-white/70">Amount</span>
            <input
              type="number"
              min="0"
              step="0.00000001"
              value={depositAmount}
              onChange={(event) => setDepositAmount(event.target.value)}
              className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
              required
            />
          </label>
          <label className="block text-sm">
            <span className="text-white/70">Notes for instructor</span>
            <textarea
              value={depositNotes}
              onChange={(event) => setDepositNotes(event.target.value)}
              className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
              rows={3}
              placeholder="Optional context — e.g., in-class simulation"
            />
          </label>
          <button
            type="submit"
            disabled={processingDeposit || assetOptions.length === 0}
            className="w-full rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-70"
          >
            {processingDeposit ? "Submitting…" : "Submit Deposit Request"}
          </button>
        </form>

        <form
          onSubmit={handleWithdraw}
          className="space-y-4 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10"
        >
          <header>
            <h2 className="text-lg font-semibold text-white">Simulated Withdrawal</h2>
            <p className="text-sm text-white/60">Lock funds for review before a mock withdrawal or off-platform transfer.</p>
            {!user?.two_factor_enabled && (
              <p className="mt-2 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-3 py-2 text-xs text-amber-200">
                Enable two-factor authentication on the Security tab before submitting withdrawals.
              </p>
            )}
          </header>
          <label className="block text-sm">
            <span className="text-white/70">Asset</span>
            <select
              value={withdrawAssetId ?? ""}
              onChange={(event) => setWithdrawAssetId(Number(event.target.value))}
              className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
              required
              disabled={assetOptions.length === 0}
            >
              <option value="" disabled>
                Select asset
              </option>
              {assetOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-white/70">Amount</span>
            <input
              type="number"
              min="0"
              step="0.00000001"
              value={withdrawAmount}
              onChange={(event) => setWithdrawAmount(event.target.value)}
              className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
              required
            />
          </label>
          <label className="block text-sm">
            <span className="text-white/70">Destination (optional)</span>
            <input
              type="text"
              value={withdrawAddress}
              onChange={(event) => setWithdrawAddress(event.target.value)}
              className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
              placeholder="e.g., demo wallet ID"
            />
          </label>
          <label className="block text-sm">
            <span className="text-white/70">Notes for instructor</span>
            <textarea
              value={withdrawNotes}
              onChange={(event) => setWithdrawNotes(event.target.value)}
              className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
              rows={3}
              placeholder="Optional withdrawal details"
            />
          </label>
          <label className="block text-sm">
            <span className="text-white/70">TOTP code</span>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              value={withdrawTotpCode}
              onChange={(event) => setWithdrawTotpCode(event.target.value)}
              className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
              placeholder="6-digit code"
            />
          </label>
          <label className="block text-sm">
            <span className="text-white/70">Backup code (optional)</span>
            <input
              type="text"
              value={withdrawBackupCode}
              onChange={(event) => setWithdrawBackupCode(event.target.value)}
              className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
              placeholder="Use if you cannot access your authenticator"
            />
          </label>
          <button
            type="submit"
            disabled={processingWithdraw || assetOptions.length === 0}
            className="w-full rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-70"
          >
            {processingWithdraw ? "Submitting…" : "Submit Withdrawal Request"}
          </button>
        </form>

        <div className="space-y-4 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
          <header>
            <h2 className="text-lg font-semibold text-white">Transfer Requests</h2>
            <p className="text-sm text-white/60">Monitor the approval status of deposits and withdrawals.</p>
          </header>
          {fundingError && <p className="text-sm text-rose-300">{fundingError}</p>}
          {fundingMessage && <p className="text-sm text-emerald-300">{fundingMessage}</p>}
          <ul className="space-y-3 text-sm text-white/80">
            {transactions.map((transaction) => {
              const assetLabel = assetOptions.find((option) => option.value === transaction.asset_id)?.label ?? transaction.asset?.symbol ?? `Asset ${transaction.asset_id}`;
              return (
                <li key={transaction.id} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">
                      {transaction.type === "deposit" ? "Deposit" : "Withdrawal"} {transaction.amount} {assetLabel}
                    </span>
                    <span className="text-xs uppercase tracking-wide text-white/60">{transaction.status}</span>
                  </div>
                  <p className="mt-1 text-xs text-white/60">Requested {new Date(transaction.created_at).toLocaleString()}</p>
                  {transaction.approved_at && (
                    <p className="text-xs text-white/40">Reviewed {new Date(transaction.approved_at).toLocaleString()}</p>
                  )}
                  {transaction.notes && <p className="mt-1 text-xs text-white/50">Notes: {transaction.notes}</p>}
                </li>
              );
            })}
            {transactions.length === 0 && !loading && (
              <li className="rounded-2xl border border-dashed border-white/10 bg-white/5 p-4 text-sm text-white/60">
                No transfer history yet. Submit a deposit or withdrawal request to populate this list.
              </li>
            )}
          </ul>
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <form
          onSubmit={handleUpload}
          className="space-y-4 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10"
        >
          <header>
            <h2 className="text-lg font-semibold text-white">Submit KYC Document</h2>
            <p className="text-sm text-white/60">
              Upload a clear photo or PDF. Only instructors can view the secure storage bucket.
            </p>
          </header>
          <label className="block text-sm">
            <span className="text-white/70">Document type</span>
            <input
              type="text"
              value={docType}
              onChange={(event) => setDocType(event.target.value)}
              className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
              required
            />
          </label>
          <label className="block text-sm">
            <span className="text-white/70">File</span>
            <input
              type="file"
              accept="image/png,image/jpeg,application/pdf"
              onChange={handleFileChange}
              className="mt-1 w-full text-sm text-white/70 file:mr-4 file:rounded-full file:border-0 file:bg-primary file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white"
              required
            />
          </label>
          <label className="block text-sm">
            <span className="text-white/70">Notes for reviewer</span>
            <textarea
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
              rows={3}
              placeholder="Optional context for instructors"
            />
          </label>
          {uploadError && <p className="text-sm text-rose-300">{uploadError}</p>}
          {kycMessage && <p className="text-sm text-emerald-300">{kycMessage}</p>}
          <button
            type="submit"
            disabled={uploading}
            className="w-full rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-70"
          >
            {uploading ? "Uploading…" : "Submit for review"}
          </button>
        </form>

        <div className="space-y-4 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
          <header>
            <h2 className="text-lg font-semibold text-white">Document History</h2>
            <p className="text-sm text-white/60">Submitted files are stored on the private disk and require admin approval.</p>
          </header>
          <ul className="space-y-3 text-sm text-white/80">
            {documents.map((document) => (
              <li key={document.id} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white">{document.doc_type}</span>
                  <span className="text-xs uppercase tracking-wide text-white/60">{document.status}</span>
                </div>
                <p className="mt-1 text-xs text-white/60">{document.original_filename}</p>
                <p className="mt-1 text-xs text-white/40">Uploaded {new Date(document.created_at).toLocaleString()}</p>
              </li>
            ))}
            {documents.length === 0 && !loading && (
              <li className="rounded-2xl border border-dashed border-white/10 bg-white/5 p-4 text-sm text-white/60">
                No documents submitted yet. Upload your ID to unlock withdrawal simulations.
              </li>
            )}
          </ul>
        </div>
      </section>
    </div>
  );
};

export default PortfolioPage;
