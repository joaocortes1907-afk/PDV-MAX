"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  LayoutDashboard,
  LogOut,
  ShoppingCart,
  Vault,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";

export function PdvNavbar({
  user,
  nomeLoja,
}: {
  user: SessionUser;
  nomeLoja?: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const navItems = [
    { href: "/pdv", label: "Vendas (PDV)", icon: ShoppingCart },
    { href: "/pdv/trocas", label: "Trocas & Vale", icon: ArrowLeftRight },
    { href: "/pdv/caixa", label: "Caixa / Fechamento", icon: Vault },
  ];

  return (
    <header className="no-print flex items-center justify-between border-b border-slate-200 bg-slate-900 px-4 py-2.5 text-white">
      <div className="flex items-center gap-6">
        <div className="flex flex-col leading-tight">
          <span className="text-base font-bold tracking-tight text-indigo-400">
            {nomeLoja || "PDV MAX"}
          </span>
          {nomeLoja && (
            <span className="text-[10px] text-slate-400">PDV MAX</span>
          )}
        </div>
        <nav className="flex items-center gap-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="flex items-center gap-3 text-sm">
        <span className="hidden text-slate-300 sm:inline">
          {user.nome}{" "}
          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-indigo-300">
            {user.perfil}
          </span>
        </span>
        {(user.perfil === "MANAGER" || user.perfil === "ADMIN") && (
          <Link
            href="/admin"
            className="flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            Admin
          </Link>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="flex items-center gap-1 rounded-lg bg-red-600/20 px-2.5 py-1.5 text-xs font-medium text-red-300 hover:bg-red-600/30"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sair
        </button>
      </div>
    </header>
  );
}
