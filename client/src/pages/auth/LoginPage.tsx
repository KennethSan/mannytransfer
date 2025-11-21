import { FormEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "../../lib/api";
import { extractApiErrorMessage } from "../../lib/errors";
import { useAuth } from "../../contexts/AuthContext";

const LoginPage = () => {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: { pathname?: string } } | undefined)?.from?.pathname ?? "/app";

  const [email, setEmail] = useState("student@mannytransfer.test");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [backupCode, setBackupCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await login(email, password, {
        totpCode: totpCode.length > 0 ? totpCode : undefined,
        backupCode: backupCode.length > 0 ? backupCode : undefined,
      });
      navigate(from, { replace: true });
      setTotpCode("");
      setBackupCode("");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(extractApiErrorMessage(err, "Invalid credentials supplied."));
      } else {
        setError("We could not sign you in. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Sign in</h1>
        <p className="mt-1 text-sm text-white/60">
          Enter your credentials to access the trading dashboard. TOTP verification will be requested when enabled.
        </p>
      </div>
      <form className="space-y-4" noValidate onSubmit={handleSubmit}>
        <label className="block text-sm">
          <span className="text-white/70">Email</span>
          <input
            type="email"
            name="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
            placeholder="student@mannytransfer.test"
            autoComplete="email"
            required
          />
        </label>
        <label className="block text-sm">
          <span className="text-white/70">Password</span>
          <input
            type="password"
            name="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
            placeholder="••••••••••"
            autoComplete="current-password"
            required
          />
        </label>
        <label className="block text-sm">
          <span className="text-white/70">TOTP code (if enabled)</span>
          <input
            type="text"
            name="totp_code"
            value={totpCode}
            inputMode="numeric"
            pattern="\d*"
            maxLength={6}
            onChange={(event) => setTotpCode(event.target.value.replace(/\D/g, ""))}
            className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 font-mono text-sm text-white outline-none focus:border-accent"
            placeholder="123456"
            autoComplete="one-time-code"
          />
        </label>
        <label className="block text-sm">
          <span className="text-white/70">Backup code</span>
          <input
            type="text"
            name="backup_code"
            value={backupCode}
            onChange={(event) => setBackupCode(event.target.value.trim().toUpperCase())}
            className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 font-mono text-sm text-white outline-none focus:border-accent"
            placeholder="Optional fallback"
          />
        </label>
        {error && <p className="text-sm text-rose-300">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-70"
        >
          {loading ? "Signing you in…" : "Continue to MannyTransfer"}
        </button>
        <div className="flex items-center justify-between text-xs text-white/60">
          <Link to="/auth/reset" className="hover:text-white">
            Forgot password?
          </Link>
          <Link to="/auth/register" className="hover:text-white">
            Create account
          </Link>
        </div>
      </form>
    </div>
  );
};

export default LoginPage;
