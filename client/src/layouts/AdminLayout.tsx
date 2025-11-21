import { Link, Navigate, Outlet } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";

const AdminLayout = () => {
  const { user, loading, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-white">
        <div className="animate-pulse text-sm text-white/60">Loading admin console…</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth/login" replace />;
  }

  if (user.role !== "admin") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background text-white">
        <div className="rounded-3xl border border-white/10 bg-surface p-10 text-center shadow-lg">
          <h1 className="text-2xl font-semibold">Administrator Access Required</h1>
          <p className="mt-3 text-sm text-white/60">
            Your account does not have permission to view this section. Reach out to your instructor if you believe this is a
            mistake.
          </p>
          <Link
            to="/app"
            className="mt-6 inline-flex rounded-full bg-primary px-6 py-2 text-sm font-semibold text-white transition hover:bg-primary-light"
          >
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  const handleLogout = async () => {
    try {
      setSigningOut(true);
      await logout();
    } catch {
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-surface to-background text-white">
      <header className="border-b border-white/10 bg-surface/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="text-xl font-bold text-white">
            MannyTransfer Admin
          </Link>
          <nav className="flex items-center gap-4 text-sm text-white/70">
            <Link to="/admin" className="transition hover:text-white">
              Dashboard
            </Link>
            <Link to="/admin/kyc" className="transition hover:text-white">
              KYC Queue
            </Link>
            <Link to="/admin/users" className="transition hover:text-white">
              Users
            </Link>
            <Link to="/admin/transactions" className="transition hover:text-white">
              Transactions
            </Link>
            <Link to="/admin/audit" className="transition hover:text-white">
              Audit Logs
            </Link>
            <Link to="/admin/system" className="transition hover:text-white">
              System
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-full border border-white/20 px-3 py-1 transition hover:border-white/40 hover:text-white"
              disabled={signingOut}
            >
              {signingOut ? "Signing out…" : "Logout"}
            </button>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-10">
        <Outlet />
      </main>
    </div>
  );
};

export default AdminLayout;
