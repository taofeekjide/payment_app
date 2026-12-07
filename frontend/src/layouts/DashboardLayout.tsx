import { useEffect, useState } from "react";
import {
  Bell,
  ChevronDown,
  CircleHelp,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Wallet,
  X,
  Send,
  ArrowLeftRight,
  ShieldCheck,
  Users,
  ReceiptText,
  ClipboardList,
  BarChart3,
} from "lucide-react";
import { NavLink, useNavigate } from "react-router";
import { useAuth } from "../context/AuthContext";
import { getUnreadCount } from "../services/notificationService.js";

type DashboardLayoutProps = {
  children: React.ReactNode;
};

const navigation = [
  { label: "Overview", path: "/dashboard", icon: LayoutDashboard },
  { label: "Send Money", path: "/dashboard/send", icon: Send },
  {
    label: "Transactions",
    path: "/dashboard/transactions",
    icon: ArrowLeftRight,
  },
];

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const { user, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    let mounted = true;

    async function loadUnreadCount() {
      try {
        const count = await getUnreadCount();
        if (mounted) setUnreadCount(count);
      } catch (error) {
        console.error("Failed to load notification count:", error);
      }
    }

    loadUnreadCount();
    const interval = window.setInterval(loadUnreadCount, 30000);

    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, []);

  const visibleNavigation = [
    ...navigation,
    ...(user?.role === "admin"
      ? [
          {
            label: "Admin Overview",
            path: "/dashboard/admin",
            icon: LayoutDashboard,
          },
          {
            label: "Fund Wallet",
            path: "/dashboard/admin/fund-wallet",
            icon: ShieldCheck,
          },
          {
            label: "User Management",
            path: "/dashboard/admin/users",
            icon: Users,
          },
          {
            label: "Users Transactions",
            path: "/dashboard/admin/transactions",
            icon: ReceiptText,
          },
          {
            label: "Wallet Management",
            path: "/dashboard/admin/wallets",
            icon: Wallet,
          },
          {
            label: "Audit Logs",
            path: "/dashboard/admin/audit-logs",
            icon: ClipboardList,
          },
          {
            label: "Reports & Analytics",
            path: "/dashboard/admin/reports",
            icon: BarChart3,
          },
        ]
      : []),
  ];

  async function handleLogout() {
    try {
      await logout();
      setMobileMenuOpen(false);
      navigate("/login", { replace: true });
    } catch (error) {
      console.error("Logout failed:", error);
    }
  }

  const sidebar = (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* Brand */}
      <div className="flex h-[76px] shrink-0 items-center justify-between border-b border-slate-800 px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-400 text-[#102033]">
            <Wallet size={21} strokeWidth={2.5} />
          </div>
          <span className="text-xl font-bold tracking-tight text-white">
            PayFlow
          </span>
        </div>

        <button
          onClick={() => setMobileMenuOpen(false)}
          className="text-slate-400 hover:text-white lg:hidden"
          aria-label="Close menu"
        >
          <X size={21} />
        </button>
      </div>

      {/* Scrollable navigation */}
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-7">
        <p className="mb-3 px-3 text-[11px] font-semibold uppercase tracking-[0.15em] text-slate-500">
          Workspace
        </p>

        <nav className="space-y-1">
          {visibleNavigation.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => setMobileMenuOpen(false)}
                end
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-3 text-sm font-medium transition ${
                    isActive
                      ? "bg-emerald-500/10 text-emerald-400"
                      : "text-slate-400 hover:bg-slate-800 hover:text-white"
                  }`
                }
              >
                <Icon size={19} />
                {item.label}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {/* Fixed bottom section */}
      <div className="shrink-0 space-y-1 border-t border-slate-800 bg-[#102033] p-4">
        <div className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-400">
          <Settings size={18} />
          Settings
          <span className="ml-auto text-[9px] text-slate-500">SOON</span>
        </div>

        <div className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-400">
          <CircleHelp size={18} />
          Help and support
        </div>

        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-400 transition hover:bg-red-500/10 hover:text-red-400"
        >
          <LogOut size={18} />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F7FA]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden h-dvh w-[260px] overflow-hidden bg-[#102033] lg:block">
        {sidebar}
      </aside>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Close menu overlay"
            onClick={() => setMobileMenuOpen(false)}
            className="absolute inset-0 bg-slate-950/50"
          />
          <aside className="absolute inset-y-0 left-0 h-dvh w-[280px] overflow-hidden bg-[#102033] shadow-2xl">
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-[260px]">
        <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-slate-200 bg-white/95 px-5 backdrop-blur sm:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu size={22} />
            </button>

            <div>
              <p className="text-sm font-semibold text-slate-800">Dashboard</p>
              <p className="hidden text-xs text-slate-400 sm:block">
                Manage your PayFlow account
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-5">
            <button
              onClick={() => navigate("/dashboard/notifications")}
              aria-label={`Notifications${unreadCount > 0 ? `, ${unreadCount} unread` : ""}`}
              className="relative rounded-full p-2 text-slate-500 transition hover:bg-slate-100"
            >
              <Bell size={20} />
              {unreadCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-emerald-500 px-1 text-[10px] font-bold text-white">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            <div className="hidden h-8 w-px bg-slate-200 sm:block" />

            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-sm font-bold text-emerald-800">
                {user?.fullName?.charAt(0).toUpperCase() || "U"}
              </div>

              <div className="hidden sm:block">
                <p className="max-w-[150px] truncate text-sm font-semibold text-slate-800">
                  {user?.fullName || "PayFlow User"}
                </p>
                <p className="text-xs capitalize text-slate-400">
                  {user?.role || "Customer"}
                </p>
              </div>

              <ChevronDown
                size={16}
                className="hidden text-slate-400 sm:block"
              />
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-[1500px] px-5 py-8 sm:px-8 lg:px-10">
          {children}
        </main>
      </div>
    </div>
  );
}
