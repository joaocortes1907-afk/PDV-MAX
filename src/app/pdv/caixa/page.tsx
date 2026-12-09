"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowDownCircle, ArrowUpCircle, Lock, Vault } from "lucide-react";
import { formatBRL, parseBRLToCents } from "@/lib/money";

interface CashSession {
  id: number;
  status: "OPEN" | "CLOSED";
  fundoInicialCentavos: number;
  dinheiroEsperadoCentavos?: number | null;
  dinheiroInformadoCentavos?: number | null;
  pixEsperadoCentavos?: number | null;
  pixInformadoCentavos?: number | null;
  debitoEsperadoCentavos?: number | null;
  debitoInformadoCentavos?: number | null;
  creditoEsperadoCentavos?: number | null;
  creditoInformadoCentavos?: number | null;
  valeTrocaTotalCentavos?: number | null;
  quebraCaixaCentavos?: number | null;
  abertoEm: string;
  fechadoEm?: string | null;
}

interface CashMove {
  id: number;
  tipo: string;
  valorCentavos: number;
  motivo: string;
  criadoEm: string;
}

export default function PdvCaixaPage() {
  const [session, setSession] = useState<CashSession | null>(null);
  const [moves, setMoves] = useState<CashMove[]>([]);
  const [closedSummary, setClosedSummary] = useState<CashSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [okMsg, setOkMsg] = useState("");

  // Sangria / Reforço
  const [moveType, setMoveType] = useState<"SANGRIA" | "REFORCO">("SANGRIA");
  const [moveValue, setMoveValue] = useState("");
  const [moveReason, setMoveReason] = useState("");

  // Fechamento cego
  const [dinheiroInf, setDinheiroInf] = useState("0,00");
  const [pixInf, setPixInf] = useState("0,00");
  const [debitoInf, setDebitoInf] = useState("0,00");
  const [creditoInf, setCreditoInf] = useState("0,00");
  const [obs, setObs] = useState("");

  const loadSession = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/caixa/sessao-ativa");
      const data = await res.json();
      setSession(data.session || null);
      setMoves(data.movimentacoes || []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  async function handleMoveSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setOkMsg("");
    const res = await fetch("/api/caixa/movimentacoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tipo: moveType,
        valorCentavos: parseBRLToCents(moveValue),
        motivo: moveReason,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Erro ao registrar movimentação.");
      return;
    }
    setMoveValue("");
    setMoveReason("");
    setOkMsg(`${moveType} registrada com sucesso.`);
    loadSession();
  }

  async function handleCloseSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setOkMsg("");
    const res = await fetch("/api/caixa/fechar", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        dinheiroInformadoCentavos: parseBRLToCents(dinheiroInf),
        pixInformadoCentavos: parseBRLToCents(pixInf),
        debitoInformadoCentavos: parseBRLToCents(debitoInf),
        creditoInformadoCentavos: parseBRLToCents(creditoInf),
        observacoesFechamento: obs || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Erro ao fechar caixa.");
      return;
    }
    setClosedSummary(data.session);
    setSession(null);
    setMoves([]);
  }

  if (loading) {
    return <div className="p-8 text-center text-sm text-slate-500">Carregando caixa...</div>;
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex items-center gap-2">
        <Vault className="h-6 w-6 text-indigo-600" />
        <h1 className="text-xl font-bold text-slate-900">
          Operação e Fechamento Cego de Caixa
        </h1>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}
      {okMsg && (
        <div className="rounded-lg bg-emerald-50 px-4 py-2.5 text-sm text-emerald-700">
          {okMsg}
        </div>
      )}

      {closedSummary && (
        <div className="rounded-xl border border-emerald-200 bg-white p-6 shadow-sm">
          <h2 className="mb-3 text-lg font-bold text-emerald-800">
            Caixa #{closedSummary.id} Fechado — Conferência
          </h2>
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Dinheiro (Esp / Inf)</p>
              <p className="font-bold">
                {formatBRL(closedSummary.dinheiroEsperadoCentavos || 0)} /{" "}
                {formatBRL(closedSummary.dinheiroInformadoCentavos || 0)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Pix (Esp / Inf)</p>
              <p className="font-bold">
                {formatBRL(closedSummary.pixEsperadoCentavos || 0)} /{" "}
                {formatBRL(closedSummary.pixInformadoCentavos || 0)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Débito (Esp / Inf)</p>
              <p className="font-bold">
                {formatBRL(closedSummary.debitoEsperadoCentavos || 0)} /{" "}
                {formatBRL(closedSummary.debitoInformadoCentavos || 0)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Crédito (Esp / Inf)</p>
              <p className="font-bold">
                {formatBRL(closedSummary.creditoEsperadoCentavos || 0)} /{" "}
                {formatBRL(closedSummary.creditoInformadoCentavos || 0)}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Vale-Troca / Trocas</p>
              <p className="font-bold">
                {formatBRL(closedSummary.valeTrocaTotalCentavos || 0)}
              </p>
            </div>
            <div className="rounded-lg bg-amber-50 p-3">
              <p className="text-xs text-amber-700">Quebra de Caixa</p>
              <p
                className={`text-base font-extrabold ${
                  (closedSummary.quebraCaixaCentavos || 0) < 0
                    ? "text-red-700"
                    : "text-emerald-700"
                }`}
              >
                {formatBRL(closedSummary.quebraCaixaCentavos || 0)}
              </p>
            </div>
          </div>
        </div>
      )}

      {!session ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">
          Nenhuma sessão de caixa aberta no momento. Acesse{" "}
          <strong>Vendas (PDV)</strong> para abrir uma nova sessão.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Sangria / Reforço */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="mb-1 text-base font-bold text-slate-900">
              Sessão #{session.id} Aberta
            </h2>
            <p className="mb-4 text-xs text-slate-500">
              Aberta em {new Date(session.abertoEm).toLocaleString("pt-BR")} ·
              Fundo Inicial:{" "}
              <strong>{formatBRL(session.fundoInicialCentavos)}</strong>
            </p>

            <form onSubmit={handleMoveSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMoveType("SANGRIA")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${
                    moveType === "SANGRIA"
                      ? "bg-red-600 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  <ArrowDownCircle className="h-4 w-4" />
                  Sangria (Retirada)
                </button>
                <button
                  type="button"
                  onClick={() => setMoveType("REFORCO")}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold ${
                    moveType === "REFORCO"
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  <ArrowUpCircle className="h-4 w-4" />
                  Reforço (Suprimento)
                </button>
              </div>
              <input
                type="text"
                required
                placeholder="Valor (R$) — ex: 50,00"
                value={moveValue}
                onChange={(e) => setMoveValue(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
              />
              <input
                type="text"
                required
                placeholder="Motivo obrigatório (ex: pagamento motoboy)"
                value={moveReason}
                onChange={(e) => setMoveReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 py-2 text-sm font-semibold text-white hover:bg-slate-800"
              >
                Registrar {moveType === "SANGRIA" ? "Sangria" : "Reforço"}
              </button>
            </form>

            {moves.length > 0 && (
              <div className="mt-5 border-t border-slate-200 pt-3">
                <p className="mb-2 text-xs font-semibold text-slate-600">
                  Movimentações da sessão:
                </p>
                <div className="space-y-1.5 text-xs">
                  {moves.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5"
                    >
                      <span>
                        <strong>{m.tipo}</strong> — {m.motivo}
                      </span>
                      <span className="font-bold">
                        {formatBRL(m.valorCentavos)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Fechamento Cego */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <Lock className="h-5 w-5 text-amber-600" />
              <h2 className="text-base font-bold text-slate-900">
                Fechamento Cego (Conferência Física)
              </h2>
            </div>
            <p className="mb-4 text-xs text-slate-500">
              Digite os valores contados fisicamente na gaveta e comprovantes da
              maquininha/Pix. O sistema calculará a quebra de caixa após
              confirmar.
            </p>
            <form onSubmit={handleCloseSubmit} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-600">
                    Dinheiro na Gaveta (R$)
                  </label>
                  <input
                    type="text"
                    required
                    value={dinheiroInf}
                    onChange={(e) => setDinheiroInf(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600">
                    Total Pix (R$)
                  </label>
                  <input
                    type="text"
                    required
                    value={pixInf}
                    onChange={(e) => setPixInf(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600">
                    Total Débito (R$)
                  </label>
                  <input
                    type="text"
                    required
                    value={debitoInf}
                    onChange={(e) => setDebitoInf(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-600">
                    Total Crédito (R$)
                  </label>
                  <input
                    type="text"
                    required
                    value={creditoInf}
                    onChange={(e) => setCreditoInf(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </div>
              </div>
              <textarea
                rows={2}
                placeholder="Observações do fechamento (opcional)"
                value={obs}
                onChange={(e) => setObs(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-amber-600 py-2.5 text-sm font-bold text-white hover:bg-amber-700"
              >
                Encerrar Sessão de Caixa
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
