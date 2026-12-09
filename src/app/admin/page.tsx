"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, DollarSign, ShoppingBag, TrendingUp } from "lucide-react";
import { formatBRL } from "@/lib/money";

interface Kpis {
  faturamentoHojeCentavos: number;
  vendasHoje: number;
  faturamentoPeriodoCentavos: number;
  vendasPeriodo: number;
  ticketMedioCentavos: number;
  pecasEstoqueBaixo: number;
}

export default function AdminDashboardPage() {
  const [kpis, setKpis] = useState<Kpis | null>(null);

  useEffect(() => {
    fetch("/api/relatorios")
      .then((r) => r.json())
      .then((d) => setKpis(d.kpis || null));
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Dashboard Gerencial
          </h1>
          <p className="text-sm text-slate-500">
            Resumo operacional da loja
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/admin/produtos"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            + Novo Produto / Grade
          </Link>
          <Link
            href="/admin/estoque"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Entrada de Estoque
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">
              Faturamento Hoje
            </span>
            <DollarSign className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {kpis ? formatBRL(kpis.faturamentoHojeCentavos) : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {kpis ? `${kpis.vendasHoje} venda(s) hoje` : ""}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">
              Faturamento no Mês
            </span>
            <TrendingUp className="h-4 w-4 text-indigo-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {kpis ? formatBRL(kpis.faturamentoPeriodoCentavos) : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {kpis ? `${kpis.vendasPeriodo} venda(s) no mês` : ""}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-semibold uppercase">Ticket Médio</span>
            <ShoppingBag className="h-4 w-4 text-sky-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {kpis ? formatBRL(kpis.ticketMedioCentavos) : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-500">Base vendas concluídas</p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-5 shadow-sm">
          <div className="flex items-center justify-between text-amber-800">
            <span className="text-xs font-semibold uppercase">
              Estoque Baixo / Zerado
            </span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-900">
            {kpis ? kpis.pecasEstoqueBaixo : "—"}
          </p>
          <Link
            href="/admin/estoque"
            className="mt-1 inline-block text-xs font-semibold text-amber-800 underline"
          >
            Ver variações em alerta →
          </Link>
        </div>
      </div>
    </div>
  );
}
