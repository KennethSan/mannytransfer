import { Link } from "react-router-dom";

const NotFoundPage = () => (
  <div className="flex min-h-screen flex-col items-center justify-center bg-background text-white">
    <div className="rounded-3xl border border-white/10 bg-surface p-10 text-center shadow-lg">
      <p className="text-sm uppercase tracking-[0.4em] text-white/40">404</p>
      <h1 className="mt-2 text-3xl font-bold">Lost in the order book</h1>
      <p className="mt-3 text-sm text-white/60">
        The page you were looking for drifted off the spread. Head back to safer markets.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-sm">
        <Link to="/" className="rounded-full bg-primary px-5 py-2 font-semibold text-white hover:bg-primary-light">
          Return Home
        </Link>
        <Link to="/auth/login" className="rounded-full border border-white/10 px-5 py-2 text-white/80 hover:text-white">
          Sign In
        </Link>
      </div>
    </div>
  </div>
);

export default NotFoundPage;
