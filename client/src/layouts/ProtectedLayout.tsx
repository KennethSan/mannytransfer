import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";

const ProtectedLayout = () => {
  const { user, loading, logout } = useAuth();
  const location = useLocation();
  const [signingOut, setSigningOut] = useState(false);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background text-white">
        <div className="animate-pulse text-sm text-white/60">Checking your session…</div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth/login" replace state={{ from: location }} />;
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
    <div className="min-h-screen bg-background text-white">
      <header className="border-b border-white/10 bg-surface/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="text-xl font-bold text-white">
            MannyTransfer
          </Link>
          <nav className="flex items-center gap-4 text-sm text-white/70">
            <Link to="/app" className="transition hover:text-white">
              Overview
            </Link>
            <Link to="/app/portfolio" className="transition hover:text-white">
              Portfolio
            </Link>
            <Link to="/app/trading" className="transition hover:text-white">
              Trading
            </Link>
            <Link to="/app/orders" className="transition hover:text-white">
              Orders
            </Link>
            <Link to="/app/security" className="transition hover:text-white">
              Security
            </Link>
            {user.role === "admin" && (
              <Link
                to="/admin"
                className="rounded-full border border-white/20 px-3 py-1 transition hover:border-accent hover:text-white"
              >
                Admin
              </Link>
            )}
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
      {!user.email_verified_at && (
        <div className="border-b border-amber-400/30 bg-amber-500/10 text-sm text-amber-100">
          <div className="mx-auto max-w-6xl px-6 py-3">
            Email verification pending. Generate a code on the <Link to="/app/security" className="underline">Security</Link> page to unlock advanced actions.
          </div>
        </div>
      )}
      <main className="mx-auto max-w-6xl px-6 py-10">
        <Outlet />
      </main>
    </div>
  );
};

export default ProtectedLayout;
