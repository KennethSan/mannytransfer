import { Link, Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

const AuthLayout = () => {
  const { user } = useAuth();

  if (user) {
    return <Navigate to="/app" replace />;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-background via-surface to-background text-white">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col items-center justify-center px-6 py-12">
        <div className="mb-8 text-center">
          <Link to="/" className="text-3xl font-black tracking-tight text-white">
            MannyTransfer
          </Link>
          <p className="mt-2 text-sm text-white/60">Secure authentication powered by Laravel Sanctum tokens and TOTP.</p>
        </div>
        <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/5 p-8 shadow-xl shadow-primary/25 backdrop-blur">
          <Outlet />
        </div>
        <p className="mt-6 text-xs text-white/50">
          All API calls require HTTPS and bearer tokens issued by Laravel Sanctum.
        </p>
      </div>
    </div>
  );
};

export default AuthLayout;
