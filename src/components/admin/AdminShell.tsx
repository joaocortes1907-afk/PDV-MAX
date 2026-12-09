"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Boxes,
  LayoutDashboard,
  LogOut,
  Receipt,
  Settings,
  ShoppingCart,
  Shirt,
  Users,
} from "lucide-react";
import type { SessionUser } from "@/lib/auth";

export function AdminShell({
  user,
  nomeLoja,
  children,
}: {
  user: SessionUser;
  nomeLoja?: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const links = [
    { href: "/admin", label: "Dashboard", icon: LayoutDashboard, adminOnly: false },
    { href: "/admin/produtos", label: "Produtos & Grade", icon: Shirt, adminOnly: false },
    { href: "/admin/estoque", label: "Estoque", icon: Boxes, adminOnly: false },
    { href: "/admin/vendas", label: "Vendas", icon: Receipt, adminOnly: false },
    { href: "/admin/equipe-clientes", label: "Equipe & Clientes", icon: Users, adminOnly: false },
    { href: "/admin/relatorios", label: "Relatórios", icon: BarChart3, adminOnly: false },
    { href: "/admin/configuracoes", label: "Configurações", icon: Settings, adminOnly: true },
  ];

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="no-print flex w-60 flex-col bg-slate-900 text-slate-200">
        <div className="border-b border-slate-800 px-5 py-4">
          <p className="truncate text-lg font-bold text-white">
            {nomeLoja || "PDV MAX"}
          </p>
          <p className="text-xs text-slate-400">PDV MAX · Backoffice</p>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {links
            .filter((l) => !l.adminOnly || user.perfil === "ADMIN")
            .map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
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

        <div className="space-y-2 border-t border-slate-800 p-3">
          <Link
            href="/pdv"
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            <ShoppingCart className="h-4 w-4" />
            Abrir Frente de Caixa
          </Link>
          <div className="flex items-center justify-between px-1 pt-1 text-xs text-slate-400">
            <span className="truncate">
              {user.nome} ({user.perfil})
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="text-red-400 hover:text-red-300"
              title="Sair"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto p-6">{children}</main>
    </div>
  );
}
