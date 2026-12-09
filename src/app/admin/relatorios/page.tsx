"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3 } from "lucide-react";
import { formatBRL } from "@/lib/money";

interface ReportData {
  kpis: {
    faturamentoPeriodoCentavos: number;
    vendasPeriodo: number;
    ticketMedioCentavos: number;
  };
  ranking: Array<{
    variacaoId: number;
    produtoNome: string;
    cor: string;
    tamanho: string;
    sku: string;
    quantidadeVendida: number;
    receitaCentavos: number;
    custoCentavos?: number;
  }>;
  comissoes: Array<{
    vendedorId: number;
    vendedorNome: string;
    qtdVendas: number;
    totalVendidoCentavos: number;
    comissaoBrutaCentavos: number;
    comissaoEstornadaCentavos: number;
    comissaoLiquidaCentavos: number;
  }>;
  margemResumo: {
    receitaCentavos: number;
    custoCentavos: number;
    lucroBrutoCentavos: number;
    margemPct: number;
  } | null;
}

export default function AdminRelatoriosPage() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<ReportData | null>(null);
  const [sessions, setSessions] = useState<
    Array<{
      id: number;
      operadorNome: string;
      status: string;
      quebraCaixaCentavos: number | null;
      abertoEm: string;
      fechadoEm: string | null;
    }>
  >([]);

  const loadReports = useCallback(async () => {
    const params = new URLSearchParams();
    if (from) params.set("from", from);
    if (to) params.set("to", to);
    const [rRes, sRes] = await Promise.all([
      fetch(`/api/relatorios?${params.toString()}`),
      fetch("/api/caixa/sessoes"),
    ]);
    setData(await rRes.json());
    setSessions((await sRes.json()).sessions || []);
  }, [from, to]);

  useEffect(() => {
    loadReports();
  }, [loadReports]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <BarChart3 className="h-6 w-6 text-indigo-600" />
          <h1 className="text-2xl font-bold text-slate-900">
            Relatórios Gerenciais e Comissões
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
          />
          <button
            type="button"
            onClick={loadReports}
            className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
          >
            Filtrar
          </button>
        </div>
      </div>

      {/* Margem (Exclusivo ADMIN) */}
      {data?.margemResumo && (
        <div className="grid grid-cols-1 gap-4 rounded-xl border border-indigo-200 bg-indigo-50 p-4 sm:grid-cols-4">
          <div>
            <p className="text-xs text-indigo-700">Receita Itens (ADMIN)</p>
            <p className="text-lg font-extrabold text-indigo-950">
              {formatBRL(data.margemResumo.receitaCentavos)}
            </p>
          </div>
          <div>
            <p className="text-xs text-indigo-700">Custo Total</p>
            <p className="text-lg font-extrabold text-indigo-950">
              {formatBRL(data.margemResumo.custoCentavos)}
            </p>
          </div>
          <div>
            <p className="text-xs text-indigo-700">Lucro Bruto</p>
            <p className="text-lg font-extrabold text-emerald-700">
              {formatBRL(data.margemResumo.lucroBrutoCentavos)}
            </p>
          </div>
          <div>
            <p className="text-xs text-indigo-700">Margem Bruta</p>
            <p className="text-lg font-extrabold text-indigo-950">
              {data.margemResumo.margemPct}%
            </p>
          </div>
        </div>
      )}

      {/* Comissões */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-base font-bold text-slate-900">
          Comissões por Vendedor (com Estorno de Trocas)
        </h2>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500">
              <th className="py-2">Vendedor</th>
              <th className="py-2">Vendas</th>
              <th className="py-2">Total Vendido</th>
              <th className="py-2">Comissão Bruta</th>
              <th className="py-2">Estorno Trocas</th>
              <th className="py-2">Comissão Líquida</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data?.comissoes || []).map((c) => (
              <tr key={c.vendedorId}>
                <td className="py-2 font-medium">{c.vendedorNome}</td>
                <td className="py-2">{c.qtdVendas}</td>
                <td className="py-2">{formatBRL(c.totalVendidoCentavos)}</td>
                <td className="py-2">{formatBRL(c.comissaoBrutaCentavos)}</td>
                <td className="py-2 text-red-600">
                  -{formatBRL(c.comissaoEstornadaCentavos)}
                </td>
                <td className="py-2 font-bold text-emerald-700">
                  {formatBRL(c.comissaoLiquidaCentavos)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Ranking Modelo / Cor / Tamanho */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-base font-bold text-slate-900">
          Ranking por Modelo, Cor e Tamanho
        </h2>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500">
              <th className="py-2">SKU</th>
              <th className="py-2">Produto</th>
              <th className="py-2">Cor / Tam</th>
              <th className="py-2">Qtd</th>
              <th className="py-2">Receita</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {(data?.ranking || []).map((r) => (
              <tr key={r.variacaoId}>
                <td className="py-2 font-mono text-xs">{r.sku}</td>
                <td className="py-2 font-medium">{r.produtoNome}</td>
                <td className="py-2 text-xs">
                  {r.cor} · {r.tamanho}
                </td>
                <td className="py-2 font-bold">{r.quantidadeVendida}</td>
                <td className="py-2 font-semibold">
                  {formatBRL(r.receitaCentavos)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Histórico de Sessões de Caixa */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-base font-bold text-slate-900">
          Histórico de Fechamentos de Caixa
        </h2>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="py-2">Sessão</th>
              <th className="py-2">Operador</th>
              <th className="py-2">Abertura</th>
              <th className="py-2">Fechamento</th>
              <th className="py-2">Status</th>
              <th className="py-2">Quebra de Caixa</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sessions.map((s) => (
              <tr key={s.id}>
                <td className="py-2 font-mono font-bold">#{s.id}</td>
                <td className="py-2">{s.operadorNome}</td>
                <td className="py-2">
                  {new Date(s.abertoEm).toLocaleString("pt-BR")}
                </td>
                <td className="py-2">
                  {s.fechadoEm
                    ? new Date(s.fechadoEm).toLocaleString("pt-BR")
                    : "—"}
                </td>
                <td className="py-2 font-semibold">{s.status}</td>
                <td className="py-2 font-bold">
                  {s.quebraCaixaCentavos !== null
                    ? formatBRL(s.quebraCaixaCentavos)
                    : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
