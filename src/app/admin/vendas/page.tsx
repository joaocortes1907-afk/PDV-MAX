"use client";

import { useCallback, useEffect, useState } from "react";
import { Ban, Eye, Printer, Receipt, X } from "lucide-react";
import { formatBRL } from "@/lib/money";
import { ModalPin } from "@/components/pdv/ModalPin";
import {
  ReciboTermico80mm,
  type ReceiptData,
} from "@/components/print/ReciboTermico80mm";

interface SaleRow {
  id: number;
  numeroVenda: number;
  status: "COMPLETED" | "CANCELLED";
  totalLiquidoCentavos: number;
  operadorNome: string;
  vendedorNome: string | null;
  clienteNome: string | null;
  motivoCancelamento: string | null;
  criadoEm: string;
}

export default function AdminVendasPage() {
  const [vendas, setVendas] = useState<SaleRow[]>([]);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [cancelTarget, setCancelTarget] = useState<SaleRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const loadSales = useCallback(async () => {
    const res = await fetch("/api/vendas");
    const data = await res.json();
    setVendas(data.vendas || []);
  }, []);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  async function openReceipt(vendaId: number) {
    const res = await fetch(`/api/vendas/${vendaId}`);
    const data = await res.json();
    setReceipt(data);
  }

  async function confirmCancel(pinAuth: { managerId: number; pin: string }) {
    if (!cancelTarget) return;
    setError("");
    setMsg("");
    const res = await fetch(`/api/vendas/${cancelTarget.id}/cancelar`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        motivo: cancelReason,
        autorizacaoPin: pinAuth,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Erro ao cancelar venda.");
      setShowPin(false);
      return;
    }
    setShowPin(false);
    setCancelTarget(null);
    setCancelReason("");
    setMsg(`Venda #${data.numeroVenda} cancelada com estorno de estoque.`);
    loadSales();
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex items-center gap-2">
        <Receipt className="h-6 w-6 text-indigo-600" />
        <h1 className="text-2xl font-bold text-slate-900">
          Histórico de Vendas e Cancelamentos
        </h1>
      </div>

      {error && (
        <div className="no-print rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {msg && (
        <div className="no-print rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700">
          {msg}
        </div>
      )}

      <div className="no-print overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
            <tr>
              <th className="px-4 py-2.5">Nº Venda</th>
              <th className="px-4 py-2.5">Data</th>
              <th className="px-4 py-2.5">Caixa / Vendedor</th>
              <th className="px-4 py-2.5">Cliente</th>
              <th className="px-4 py-2.5">Total</th>
              <th className="px-4 py-2.5">Status</th>
              <th className="px-4 py-2.5 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {vendas.map((v) => (
              <tr key={v.id}>
                <td className="px-4 py-2.5 font-mono font-bold">
                  #{v.numeroVenda}
                </td>
                <td className="px-4 py-2.5 text-xs text-slate-500">
                  {new Date(v.criadoEm).toLocaleString("pt-BR")}
                </td>
                <td className="px-4 py-2.5 text-xs">
                  {v.operadorNome}
                  {v.vendedorNome ? ` / ${v.vendedorNome}` : ""}
                </td>
                <td className="px-4 py-2.5 text-xs">
                  {v.clienteNome || "—"}
                </td>
                <td className="px-4 py-2.5 font-bold">
                  {formatBRL(v.totalLiquidoCentavos)}
                </td>
                <td className="px-4 py-2.5">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      v.status === "COMPLETED"
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {v.status === "COMPLETED" ? "Concluída" : "Cancelada"}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right">
                  <div className="inline-flex gap-2">
                    <button
                      type="button"
                      onClick={() => openReceipt(v.id)}
                      className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Recibo
                    </button>
                    {v.status === "COMPLETED" && (
                      <button
                        type="button"
                        onClick={() => {
                          setCancelTarget(v);
                          setCancelReason("");
                        }}
                        className="inline-flex items-center gap-1 rounded bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Cancelar
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Modal motivo cancelamento */}
      {cancelTarget && !showPin && (
        <div className="no-print fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">
                Cancelar Venda #{cancelTarget.numeroVenda}
              </h3>
              <button onClick={() => setCancelTarget(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <p className="mb-3 text-xs text-slate-600">
              Todos os itens retornarão ao estoque e eventual vale-troca usado
              terá o saldo estornado.
            </p>
            <textarea
              rows={3}
              required
              autoFocus
              placeholder="Informe o motivo obrigatório do cancelamento..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={cancelReason.trim().length < 3}
                onClick={() => setShowPin(true)}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                Continuar para PIN
              </button>
            </div>
          </div>
        </div>
      )}

      <ModalPin
        open={showPin}
        title="Autorizar Cancelamento"
        description={`Confirme o cancelamento da Venda #${cancelTarget?.numeroVenda} com PIN de Gerente ou Admin.`}
        onClose={() => setShowPin(false)}
        onConfirm={confirmCancel}
      />

      {/* Modal Reimpressão Recibo */}
      {receipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:static print:bg-white print:p-0">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl print:max-h-none print:max-w-none print:p-0 print:shadow-none">
            <div className="no-print mb-3 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Printer className="h-3.5 w-3.5" />
                Reimprimir
              </button>
              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold"
              >
                Fechar
              </button>
            </div>
            <ReciboTermico80mm data={receipt} />
          </div>
        </div>
      )}
    </div>
  );
}
