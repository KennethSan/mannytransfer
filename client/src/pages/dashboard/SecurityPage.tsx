import { FormEvent, useState } from "react";
import { useAuth } from "../../contexts/AuthContext";
import { ApiError, apiRequest } from "../../lib/api";

const SecurityPage = () => {
  const { user, authorizedRequest, refreshProfile } = useAuth();

  const [resendError, setResendError] = useState<string | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [tokenInput, setTokenInput] = useState("");
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  const [totpSetup, setTotpSetup] = useState<{ secret: string; provisioning_uri: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [totpMessage, setTotpMessage] = useState<string | null>(null);
  const [totpError, setTotpError] = useState<string | null>(null);
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [totpLoading, setTotpLoading] = useState(false);

  const [disableCode, setDisableCode] = useState("");
  const [disableBackupCode, setDisableBackupCode] = useState("");
  const [disableMessage, setDisableMessage] = useState<string | null>(null);
  const [disableError, setDisableError] = useState<string | null>(null);
  const [disableLoading, setDisableLoading] = useState(false);

  const readApiError = (error: unknown, fallback: string): string => {
    if (error instanceof ApiError) {
      const details = error.details as Record<string, string[]> | undefined;
      const firstMessage = details ? Object.values(details)[0]?.[0] : null;
      return firstMessage ?? error.message ?? fallback;
    }

    return fallback;
  };

  const handleResend = async () => {
    setResendError(null);
    setResendMessage(null);

    if (!user) {
      setResendError("You need to be signed in to request a verification email.");
      return;
    }

    setResending(true);

    try {
      const response = await authorizedRequest<{ message: string }>("/auth/email/resend", {
        method: "POST",
      });

      setResendMessage(response.message);
    } catch (error) {
      setResendError(readApiError(error, "Unable to send verification email."));
    } finally {
      setResending(false);
    }
  };

  const handleVerify = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setVerificationError(null);
    setVerificationMessage(null);

    if (!user) {
      setVerificationError("You need to be signed in.");
      return;
    }

    const trimmedToken = tokenInput.trim();
    if (trimmedToken.length !== 6 || !/^[0-9]{6}$/.test(trimmedToken)) {
      setVerificationError("Enter the 6-digit verification code we emailed you.");
      return;
    }

    setVerifying(true);

    try {
      const response = await apiRequest<{ message: string }>("/auth/email/verify", {
        method: "POST",
        body: JSON.stringify({
          token: trimmedToken,
          email: user.email,
        }),
      });

      setVerificationMessage(response.message);
      setTokenInput("");
      await refreshProfile();
    } catch (error) {
      setVerificationError(readApiError(error, "Verification failed. Check the code and try again."));
    } finally {
      setVerifying(false);
    }
  };

  const beginTotpSetup = async () => {
    setTotpError(null);
    setTotpMessage(null);
    setBackupCodes(null);

    if (user?.two_factor_enabled) {
      setTotpError("Two-factor authentication is already active.");
      return;
    }

    setTotpLoading(true);

    try {
      const response = await authorizedRequest<{ secret: string; provisioning_uri: string }>("/auth/totp/setup");
      setTotpSetup(response);
    } catch (error) {
      setTotpError(readApiError(error, "Unable to generate a setup key."));
    } finally {
      setTotpLoading(false);
    }
  };

  const handleTotpEnable = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTotpError(null);
    setTotpMessage(null);
    setBackupCodes(null);

    if (!totpSetup) {
      setTotpError("Generate a setup key before enabling two-factor authentication.");
      return;
    }

    if (totpCode.trim().length !== 6) {
      setTotpError("Enter the 6-digit code from your authenticator app.");
      return;
    }

    setTotpLoading(true);

    try {
      const response = await authorizedRequest<{ message: string; backup_codes: string[] }>("/auth/totp/enable", {
        method: "POST",
        body: JSON.stringify({ totp_code: totpCode.trim() }),
      });

      setTotpMessage(response.message);
      setBackupCodes(response.backup_codes);
      setTotpSetup(null);
      setTotpCode("");
      await refreshProfile();
    } catch (error) {
      setTotpError(readApiError(error, "Unable to enable two-factor authentication."));
    } finally {
      setTotpLoading(false);
    }
  };

  const handleTotpDisable = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setDisableError(null);
    setDisableMessage(null);

    if (!user?.two_factor_enabled) {
      setDisableError("Two-factor authentication is not currently enabled.");
      return;
    }

    const totp = disableCode.trim();
    const backup = disableBackupCode.trim();

    if (!totp && !backup) {
      setDisableError("Provide a current TOTP or one of your backup codes.");
      return;
    }

    setDisableLoading(true);

    try {
      const response = await authorizedRequest<{ message: string }>("/auth/totp/disable", {
        method: "POST",
        body: JSON.stringify({
          totp_code: totp || undefined,
          backup_code: backup || undefined,
        }),
      });

      setDisableMessage(response.message);
      setDisableCode("");
      setDisableBackupCode("");
      setTotpSetup(null);
      await refreshProfile();
    } catch (error) {
      setDisableError(readApiError(error, "Unable to disable two-factor authentication."));
    } finally {
      setDisableLoading(false);
    }
  };

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold text-white">Security & Verification</h1>
        <p className="text-sm text-white/60">
          Manage account safeguards including email verification and time-based one-time passwords.
        </p>
        <div className="flex flex-col gap-1 text-xs text-white/50 md:flex-row md:items-center md:gap-4">
          <span>Email verified: {user?.email_verified_at ? new Date(user.email_verified_at).toLocaleString() : "Pending"}</span>
          <span>Two-factor status: {user?.two_factor_enabled ? "Enabled" : "Disabled"}</span>
        </div>
      </header>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="space-y-4 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
          <h2 className="text-lg font-semibold text-white">Set up authenticator app</h2>
          <p className="text-sm text-white/60">
            Generate a unique secret for Google Authenticator, Authy, or 1Password. Scan the QR URI or enter the key manually.
          </p>
          <button
            type="button"
            onClick={beginTotpSetup}
            className="w-full rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-70"
            disabled={totpLoading || !!user?.two_factor_enabled}
          >
            {totpLoading ? "Preparing…" : "Generate setup key"}
          </button>
          {totpError && <p className="text-sm text-rose-300">{totpError}</p>}
          {totpSetup && (
            <div className="space-y-3 rounded-2xl border border-dashed border-white/20 bg-white/5 p-4">
              <div>
                <p className="text-xs uppercase tracking-wide text-white/60">Secret key</p>
                <p className="mt-1 select-all font-mono text-sm text-white">{totpSetup.secret}</p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-white/60">QR URI</p>
                <p className="mt-1 select-all break-words font-mono text-[0.7rem] text-white/80">{totpSetup.provisioning_uri}</p>
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={handleTotpEnable}
          className="space-y-4 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10"
        >
          <h2 className="text-lg font-semibold text-white">Activate two-factor authentication</h2>
          <p className="text-sm text-white/60">
            After scanning the code, enter the current six-digit token. Backup codes appear once activation succeeds—store them securely.
          </p>
          <label className="text-sm text-white/70">
            <span>Authenticator code</span>
            <input
              type="text"
              value={totpCode}
              onChange={(event) => setTotpCode(event.target.value.replace(/\D/g, ""))}
              inputMode="numeric"
              pattern="\d*"
              maxLength={6}
              placeholder="123456"
              className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 font-mono text-sm text-white outline-none focus:border-accent"
              disabled={!!user?.two_factor_enabled}
              required
            />
          </label>
          {totpMessage && <p className="text-sm text-emerald-300">{totpMessage}</p>}
          {backupCodes && (
            <div className="space-y-2 rounded-2xl border border-dashed border-emerald-300/40 bg-emerald-500/10 p-4 text-sm text-emerald-200">
              <p className="text-xs uppercase tracking-wide text-emerald-200/80">Backup codes (store offline)</p>
              <ul className="grid grid-cols-2 gap-2 font-mono text-[0.75rem]">
                {backupCodes.map((code) => (
                  <li key={code} className="select-all">{code}</li>
                ))}
              </ul>
            </div>
          )}
          <button
            type="submit"
            className="w-full rounded-2xl border border-white/20 px-4 py-3 text-sm font-semibold text-white transition hover:border-accent disabled:cursor-not-allowed disabled:opacity-70"
            disabled={totpLoading || !!user?.two_factor_enabled}
          >
            {totpLoading ? "Verifying…" : "Enable TOTP"}
          </button>
        </form>

        <form
          onSubmit={handleTotpDisable}
          className="space-y-4 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10 md:col-span-2"
        >
          <h2 className="text-lg font-semibold text-white">Disable two-factor authentication</h2>
          <p className="text-sm text-white/60">
            Only disable during supervised exercises. Enter a live TOTP token or one of your backup codes to confirm removal.
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm text-white/70">
              <span>TOTP code</span>
              <input
                type="text"
                value={disableCode}
                onChange={(event) => setDisableCode(event.target.value.replace(/\D/g, ""))}
                inputMode="numeric"
                pattern="\d*"
                maxLength={6}
                placeholder="123456"
                className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 font-mono text-sm text-white outline-none focus:border-accent"
                disabled={!user?.two_factor_enabled}
              />
            </label>
            <label className="text-sm text-white/70">
              <span>Backup code</span>
              <input
                type="text"
                value={disableBackupCode}
                onChange={(event) => setDisableBackupCode(event.target.value.trim().toUpperCase())}
                placeholder="Optional fallback"
                className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 font-mono text-sm text-white outline-none focus:border-accent"
                disabled={!user?.two_factor_enabled}
              />
            </label>
          </div>
          {disableError && <p className="text-sm text-rose-300">{disableError}</p>}
          {disableMessage && <p className="text-sm text-emerald-300">{disableMessage}</p>}
          <button
            type="submit"
            className="w-full rounded-2xl border border-white/20 px-4 py-3 text-sm font-semibold text-white transition hover:border-accent disabled:cursor-not-allowed disabled:opacity-70"
            disabled={disableLoading || !user?.two_factor_enabled}
          >
            {disableLoading ? "Disabling…" : "Disable TOTP"}
          </button>
        </form>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="space-y-4 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10">
          <h2 className="text-lg font-semibold text-white">Request verification email</h2>
          <p className="text-sm text-white/60">
            Generate a one-time code and we&apos;ll send it to your inbox. Enter the 6-digit code below to confirm your email.
          </p>
          <button
            type="button"
            onClick={handleResend}
            className="w-full rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-70"
            disabled={resending || !!user?.email_verified_at}
          >
            {resending ? "Sending…" : "Send verification email"}
          </button>
          {resendError && <p className="text-sm text-rose-300">{resendError}</p>}
          {resendMessage && <p className="text-sm text-emerald-300">{resendMessage}</p>}
        </div>

        <form
          onSubmit={handleVerify}
          className="space-y-4 rounded-3xl border border-white/10 bg-surface/80 p-6 shadow-lg shadow-primary/10"
        >
          <h2 className="text-lg font-semibold text-white">Confirm your email</h2>
          <p className="text-sm text-white/60">
            Enter the six digits we emailed you. Verification unlocks withdrawals and other advanced actions.
          </p>
          <label className="text-sm text-white/70">
            <span>Verification code</span>
            <input
              type="text"
              value={tokenInput}
              onChange={(event) => setTokenInput(event.target.value)}
              placeholder="6-digit code"
              className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 font-mono text-sm text-white outline-none focus:border-accent"
              disabled={!!user?.email_verified_at}
              required
            />
          </label>
          {verificationError && <p className="text-sm text-rose-300">{verificationError}</p>}
          {verificationMessage && <p className="text-sm text-emerald-300">{verificationMessage}</p>}
          <button
            type="submit"
            className="w-full rounded-2xl border border-white/20 px-4 py-3 text-sm font-semibold text-white transition hover:border-accent disabled:cursor-not-allowed disabled:opacity-70"
            disabled={verifying || !!user?.email_verified_at}
          >
            {verifying ? "Verifying…" : "Mark email as verified"}
          </button>
        </form>
      </section>
    </div>
  );
};

export default SecurityPage;
