import { Navigate, Route, Routes } from "react-router";

import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { DashboardPage } from "./pages/DashboardPage";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { AdminRoute } from "./components/AdminRoute";

import SendMoneyPage from "./pages/SendMoneyPage";
import TransactionsPage from "./pages/TransactionsPage";
import FundWalletPage from "./pages/admin/FundWalletPage";
import UsersPage from "./pages/admin/UsersPage";
import AdminOverviewPage from "./pages/admin/AdminOverviewPage";
import AdminTransactionsPage from "./pages/admin/AdminTransactionsPage";
import WalletsPage from "./pages/admin/WalletsPage.js";
import AuditLogsPage from "./pages/admin/AuditLogsPage.js";
import AdminReportsPage from "./pages/admin/AdminReportsPage.js";
import NotificationsPage from "./pages/NotificationsPage";

import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";
import { VerifyEmailPage } from "./pages/VerifyEmailPage";
import { ResendVerificationPage } from "./pages/ResendVerificationPage";

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />

      {/* Authentication */}
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/resend-verification" element={<ResendVerificationPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />

      {/* User Dashboard */}
      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/dashboard/send" element={<SendMoneyPage />} />
        <Route path="/dashboard/transactions" element={<TransactionsPage />} />

        <Route
          path="/dashboard/notifications"
          element={<NotificationsPage />}
        />

        {/* Admin Dashboard */}
        <Route element={<AdminRoute />}>
          <Route
            path="/dashboard/admin/fund-wallet"
            element={<FundWalletPage />}
          />

          <Route path="/dashboard/admin/users" element={<UsersPage />} />

          <Route path="/dashboard/admin" element={<AdminOverviewPage />} />

          <Route
            path="/dashboard/admin/transactions"
            element={<AdminTransactionsPage />}
          />

          <Route path="/dashboard/admin/wallets" element={<WalletsPage />} />

          <Route
            path="/dashboard/admin/audit-logs"
            element={<AuditLogsPage />}
          />

          <Route
            path="/dashboard/admin/reports"
            element={<AdminReportsPage />}
          />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
