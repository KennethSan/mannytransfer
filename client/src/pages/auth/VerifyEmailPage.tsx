import { Link } from "react-router-dom";

const VerifyEmailPage = () => (
  <div className="space-y-6 text-center">
    <h1 className="text-2xl font-semibold text-white">Verify your email</h1>
    <p className="text-sm text-white/60">
      We sent a verification link to your inbox. Click it to activate your account and continue to the trading
      simulator.
    </p>
    <div className="space-y-3 text-sm text-white/70">
      <p>Once verified, refresh this page to continue.</p>
      <p>
        Didn’t receive an email? <button className="text-accent underline">Resend verification link</button>
      </p>
    </div>
    <Link to="/auth/login" className="text-sm text-white/70 hover:text-white">
      Back to login
    </Link>
  </div>
);

export default VerifyEmailPage;
