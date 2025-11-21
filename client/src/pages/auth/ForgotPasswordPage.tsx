import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { apiRequest, ApiError } from "../../lib/api";

const ForgotPasswordPage = () => {
  const [email, setEmail] = useState("student@mannytransfer.test");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage(null);
    setError(null);
    setToken(null);
    setLoading(true);

    try {
      const response = await apiRequest<{ message: string; reset_token?: string | null }>("/auth/password/forgot", {
        method: "POST",
        body: JSON.stringify({ email }),
      });

      setMessage(response.message);
      if (response.reset_token) {
        setToken(response.reset_token);
      }
    } catch (err) {
      if (err instanceof ApiError) {
        const details = err.details as Record<string, string[]> | undefined;
        const firstMessage = details ? Object.values(details)[0]?.[0] : null;
        setError(firstMessage ?? err.message ?? "Unable to start password reset.");
      } else {
        setError("Unable to start password reset.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Forgot password</h1>
        <p className="mt-1 text-sm text-white/60">
          Enter your email. We generate a reset token you can share privately with a trusted administrator.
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
        {error && <p className="text-sm text-rose-300">{error}</p>}
        {message && <p className="text-sm text-emerald-300">{message}</p>}
        {token && (
          <div className="rounded-2xl border border-dashed border-white/20 bg-white/5 p-4 text-left text-sm text-white/80">
            <p className="text-xs uppercase tracking-wide text-white/60">Reset token (share securely)</p>
            <p className="mt-2 select-all font-mono text-sm text-white">{token}</p>
            <p className="mt-2 text-xs text-white/60">
              Use this code on the reset form or give it to an instructor to complete the reset.
            </p>
          </div>
        )}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-70"
        >
          {loading ? "Preparing token…" : "Send reset instructions"}
        </button>
        <Link to="/auth/login" className="text-xs text-white/60 hover:text-white">
          Back to login
        </Link>
      </form>
    </div>
  );
};

export default ForgotPasswordPage;
