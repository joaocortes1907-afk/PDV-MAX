"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Boxes } from "lucide-react";

interface StockRow {
  id: number;
  produtoNome: string;
  categoriaNome: string;
  cor: string;
  tamanho: string;
  sku: string;
  estoqueAtual: number;
  estoqueMinimo: number;
}

interface StockMove {
  id: number;
  sku: string;
  produtoNome: string;
  cor: string;
  tamanho: string;
  usuarioNome: string;
  tipo: string;
  quantidade: number;
  saldoAnterior: number;
  saldoPosterior: number;
  motivo: string | null;
  criadoEm: string;
}

export default function AdminEstoquePage() {
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [allStock, setAllStock] = useState<StockRow[]>([]);
  const [estoque, setEstoque] = useState<StockRow[]>([]);
  const [movimentacoes, setMovimentacoes] = useState<StockMove[]>([]);
  const [selectedVarId, setSelectedVarId] = useState<number>(0);
  const [mode, setMode] = useState<"ENTRADA" | "AJUSTE">("ENTRADA");
  const [qtd, setQtd] = useState("1");
  const [motivo, setMotivo] = useState("");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const loadStock = useCallback(async () => {
    const [filteredRes, allRes] = await Promise.all([
      fetch(`/api/estoque?status=${statusFilter}`),
      fetch("/api/estoque?status=ALL"),
    ]);
    const data = await filteredRes.json();
    const allData = await allRes.json();
    const list: StockRow[] = data.estoque || [];
    const fullList: StockRow[] = allData.estoque || [];
    setEstoque(list);
    setAllStock(fullList);
    setMovimentacoes(data.movimentacoes || []);
    if (fullList.length > 0 && selectedVarId === 0) setSelectedVarId(fullList[0].id);
  }, [statusFilter, selectedVarId]);

  useEffect(() => {
    loadStock();
  }, [loadStock]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    const numQtd = Number(qtd);

    if (mode === "ENTRADA") {
      const res = await fetch("/api/estoque/entrada", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          motivo: motivo || "Entrada de compra",
          itens: [{ variacaoId: selectedVarId, quantidade: numQtd }],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro na entrada.");
        return;
      }
      setMsg("Entrada registrada com sucesso!");
    } else {
      const res = await fetch("/api/estoque/ajuste", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          variacaoId: selectedVarId,
          quantidade: numQtd,
          motivo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Erro no ajuste.");
        return;
      }
      setMsg("Ajuste manual auditado com sucesso!");
    }

    setMotivo("");
    loadStock();
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Boxes className="h-6 w-6 text-indigo-600" />
        <h1 className="text-2xl font-bold text-slate-900">
          Controle de Estoque e Movimentações
        </h1>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {msg && (
        <div className="rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700">
          {msg}
        </div>
      )}

      {/* Formulário Entrada / Ajuste */}
      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-12"
      >
        <div className="flex gap-2 sm:col-span-12">
          <button
            type="button"
            onClick={() => setMode("ENTRADA")}
            className={`rounded-lg px-4 py-1.5 text-xs font-bold ${
              mode === "ENTRADA"
                ? "bg-emerald-600 text-white"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            Entrada de Mercadoria
          </button>
          <button
            type="button"
            onClick={() => setMode("AJUSTE")}
            className={`rounded-lg px-4 py-1.5 text-xs font-bold ${
              mode === "AJUSTE"
                ? "bg-amber-600 text-white"
                : "bg-slate-100 text-slate-700"
            }`}
          >
            Ajuste Manual (+/-)
          </button>
        </div>

        <select
          value={selectedVarId}
          onChange={(e) => setSelectedVarId(Number(e.target.value))}
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-5"
        >
          {allStock.map((e) => (
            <option key={e.id} value={e.id}>
              {e.sku} — {e.produtoNome} ({e.cor}/{e.tamanho}) [Saldo:{" "}
              {e.estoqueAtual}]
            </option>
          ))}
        </select>

        <input
          type="number"
          required
          value={qtd}
          onChange={(e) => setQtd(e.target.value)}
          placeholder="Qtd"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2"
        />

        <input
          type="text"
          required={mode === "AJUSTE"}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          placeholder={
            mode === "AJUSTE"
              ? "Motivo obrigatório do ajuste..."
              : "Nota / fornecedor (opcional)"
          }
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-3"
        />

        <button
          type="submit"
          className="rounded-lg bg-slate-900 py-2 text-sm font-semibold text-white hover:bg-slate-800 sm:col-span-2"
        >
          Confirmar
        </button>
      </form>

      {/* Filtros de Status */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["ALL", "Todos"],
            ["NORMAL", "Normal"],
            ["BAIXO", "Estoque Baixo"],
            ["ZERADO", "Zerado"],
            ["NEGATIVO", "Negativo"],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setStatusFilter(key)}
            className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${
              statusFilter === key
                ? "bg-indigo-600 text-white"
                : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tabela de Saldos */}
      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2.5">SKU</th>
              <th className="px-4 py-2.5">Produto</th>
              <th className="px-4 py-2.5">Cor / Tam</th>
              <th className="px-4 py-2.5">Saldo Atual</th>
              <th className="px-4 py-2.5">Mínimo</th>
              <th className="px-4 py-2.5">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {estoque.map((r) => {
              const badge =
                r.estoqueAtual < 0
                  ? "bg-red-100 text-red-800"
                  : r.estoqueAtual === 0
                  ? "bg-red-50 text-red-700"
                  : r.estoqueAtual <= r.estoqueMinimo
                  ? "bg-amber-100 text-amber-800"
                  : "bg-emerald-100 text-emerald-800";
              const label =
                r.estoqueAtual < 0
                  ? "Negativo"
                  : r.estoqueAtual === 0
                  ? "Zerado"
                  : r.estoqueAtual <= r.estoqueMinimo
                  ? "Baixo"
                  : "Normal";
              return (
                <tr key={r.id}>
                  <td className="px-4 py-2.5 font-mono text-xs font-semibold">
                    {r.sku}
                  </td>
                  <td className="px-4 py-2.5 font-medium">{r.produtoNome}</td>
                  <td className="px-4 py-2.5 text-xs text-slate-600">
                    {r.cor} · {r.tamanho}
                  </td>
                  <td className="px-4 py-2.5 font-bold">{r.estoqueAtual}</td>
                  <td className="px-4 py-2.5 text-slate-500">
                    {r.estoqueMinimo}
                  </td>
                  <td className="px-4 py-2.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge}`}
                    >
                      {label}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Histórico de Movimentações */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-base font-bold text-slate-900">
          Últimas Movimentações Auditáveis
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2">Data</th>
                <th className="py-2">Tipo</th>
                <th className="py-2">SKU / Peça</th>
                <th className="py-2">Qtd</th>
                <th className="py-2">Saldo</th>
                <th className="py-2">Usuário / Motivo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {movimentacoes.map((m) => (
                <tr key={m.id}>
                  <td className="py-2 text-slate-500">
                    {new Date(m.criadoEm).toLocaleString("pt-BR")}
                  </td>
                  <td className="py-2 font-semibold">{m.tipo}</td>
                  <td className="py-2">
                    <span className="font-mono">{m.sku}</span> · {m.produtoNome}
                  </td>
                  <td className="py-2 font-bold">
                    {m.quantidade > 0 ? `+${m.quantidade}` : m.quantidade}
                  </td>
                  <td className="py-2">
                    {m.saldoAnterior} → <strong>{m.saldoPosterior}</strong>
                  </td>
                  <td className="py-2 text-slate-600">
                    {m.usuarioNome}
                    {m.motivo ? ` — ${m.motivo}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
