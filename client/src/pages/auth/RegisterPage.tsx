import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { ApiError } from "../../lib/api";
import { extractApiErrorMessage } from "../../lib/errors";

const RegisterPage = () => {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      await register(name, email, password);
      navigate("/app", { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setError(extractApiErrorMessage(err, "Registration failed. Please check your details and try again."));
      } else {
        setError("Registration failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">Create an account</h1>
        <p className="mt-1 text-sm text-white/60">
          Sign up with your email address. Admins can approve your KYC submission once identification is uploaded.
        </p>
      </div>
      <form className="space-y-4" noValidate onSubmit={handleSubmit}>
        <label className="block text-sm">
          <span className="text-white/70">Full name</span>
          <input
            type="text"
            name="name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
            placeholder="Juan Dela Cruz"
            autoComplete="name"
            required
          />
        </label>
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
            placeholder="Use 12+ characters"
            autoComplete="new-password"
            required
          />
        </label>
        <label className="block text-sm">
          <span className="text-white/70">Confirm Password</span>
          <input
            type="password"
            name="password_confirmation"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
            className="mt-1 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-white outline-none focus:border-accent"
            placeholder="Repeat password"
            autoComplete="new-password"
            required
          />
        </label>
        {error && <p className="text-sm text-rose-300">{error}</p>}
        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:bg-primary-light disabled:cursor-not-allowed disabled:opacity-70"
        >
          {loading ? "Creating your account…" : "Register and Verify Email"}
        </button>
        <p className="text-xs text-white/60">
          By creating an account you acknowledge MannyTransfer uses simulated balances only. Real crypto transfers are disabled.
        </p>
        <p className="text-xs text-white/60">
          Already registered? <Link to="/auth/login" className="text-primary-light hover:text-accent">Sign in</Link>.
        </p>
      </form>
    </div>
  );
};

export default RegisterPage;
