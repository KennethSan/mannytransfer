import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { Suspense } from "react";
import LandingPage from "../pages/LandingPage";
import AuthLayout from "../layouts/AuthLayout";
import ProtectedLayout from "../layouts/ProtectedLayout";
import AdminLayout from "../layouts/AdminLayout";
import LoginPage from "../pages/auth/LoginPage";
import RegisterPage from "../pages/auth/RegisterPage";
import VerifyEmailPage from "../pages/auth/VerifyEmailPage";
import ForgotPasswordPage from "../pages/auth/ForgotPasswordPage";
import ResetPasswordPage from "../pages/auth/ResetPasswordPage";
import HomePage from "../pages/dashboard/HomePage";
import PortfolioPage from "../pages/dashboard/PortfolioPage";
import OrdersPage from "../pages/dashboard/OrdersPage";
import TradingPage from "../pages/dashboard/TradingPage";
import SecurityPage from "../pages/dashboard/SecurityPage";
import AdminDashboardPage from "../pages/admin/AdminDashboardPage";
import AdminKycPage from "../pages/admin/AdminKycPage";
import AdminAuditPage from "../pages/admin/AdminAuditPage";
import AdminUsersPage from "../pages/admin/AdminUsersPage";
import AdminTransactionsPage from "../pages/admin/AdminTransactionsPage";
import AdminSystemPage from "../pages/admin/AdminSystemPage";
import NotFoundPage from "../pages/NotFoundPage";

const router = createBrowserRouter([
  {
    path: "/",
    element: <LandingPage />,
  },
  {
    path: "/auth",
    element: <AuthLayout />,
    children: [
      { path: "login", element: <LoginPage /> },
      { path: "register", element: <RegisterPage /> },
      { path: "verify-email", element: <VerifyEmailPage /> },
      { path: "reset", element: <ForgotPasswordPage /> },
      { path: "reset/confirm", element: <ResetPasswordPage /> },
    ],
  },
  {
    path: "/app",
    element: <ProtectedLayout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "portfolio", element: <PortfolioPage /> },
      { path: "trading", element: <TradingPage /> },
      { path: "orders", element: <OrdersPage /> },
  { path: "security", element: <SecurityPage /> },
    ],
  },
  {
    path: "/admin",
    element: <AdminLayout />,
    children: [
      { index: true, element: <AdminDashboardPage /> },
      { path: "kyc", element: <AdminKycPage /> },
      { path: "users", element: <AdminUsersPage /> },
      { path: "transactions", element: <AdminTransactionsPage /> },
      { path: "audit", element: <AdminAuditPage /> },
      { path: "system", element: <AdminSystemPage /> },
    ],
  },
  {
    path: "*",
    element: <NotFoundPage />,
  },
]);

const AppRouter = () => (
  <Suspense fallback={<div className="flex min-h-screen items-center justify-center bg-background text-white">Loading…</div>}>
    <RouterProvider router={router} />
  </Suspense>
);

export default AppRouter;
