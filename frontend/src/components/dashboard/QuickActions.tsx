import { Link } from "react-router";
import {
  Plus,
  Send,
  ArrowLeftRight,
  History,
  ArrowUpRight,
} from "lucide-react";

const actions = [
  {
    title: "Add money",
    description: "Fund your wallet",
    icon: Plus,
    href: null,
    available: false,
  },
  {
    title: "Send money",
    description: "Transfer to another user",
    icon: Send,
    href: "/dashboard/send",
    available: true,
  },
  {
    title: "Transactions",
    description: "View your payment history",
    icon: History,
    href: "/dashboard/transactions",
    available: true,
  },
  {
    title: "Transfer",
    description: "Move money between accounts",
    icon: ArrowLeftRight,
    href: null,
    available: false,
  },
];

export default function QuickActions() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {actions.map((action) => {
        const Icon = action.icon;

        const content = (
          <div className="flex h-full items-center gap-4 rounded-xl border border-slate-200 bg-white p-5 transition hover:border-emerald-300 hover:shadow-sm">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Icon size={21} />
            </div>

            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold text-slate-900">
                {action.title}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {action.description}
              </p>
            </div>

            {action.available ? (
              <ArrowUpRight size={17} className="text-slate-400" />
            ) : (
              <span className="text-xs text-slate-400">Soon</span>
            )}
          </div>
        );

        return action.href ? (
          <Link key={action.title} to={action.href}>
            {content}
          </Link>
        ) : (
          <div key={action.title}>{content}</div>
        );
      })}
    </div>
  );
}
