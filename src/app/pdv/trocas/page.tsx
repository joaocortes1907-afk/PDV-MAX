"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeftRight, Search, Ticket } from "lucide-react";
import { formatBRL } from "@/lib/money";
import { ModalPin } from "@/components/pdv/ModalPin";

interface FoundSaleItem {
  id: number;
  variacaoId: number;
  produtoNome: string;
  cor: string;
  tamanho: string;
  sku: string;
  quantidade: number;
  quantidadeTrocada: number;
  subtotalLiquidoCentavos: number;
}

interface FoundSale {
  id: number;
  numeroVenda: number;
  totalLiquidoCentavos: number;
  criadoEm: string;
  clienteNome: string | null;
  clienteCpf: string | null;
  diasDecorridos: number;
  foraDoPrazo: boolean;
  itens: FoundSaleItem[];
}

export default function PdvTrocasPage() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [sales, setSales] = useState<FoundSale[]>([]);
  const [selectedSale, setSelectedSale] = useState<FoundSale | null>(null);
  const [selectedItems, setSelectedItems] = useState<
    Record<number, { quantidade: number; estadoPeca: "PERFECT" | "DEFECTIVE" }>
  >({});
  const [destino, setDestino] = useState<"VALE_TROCA" | "TROCA_IMEDIATA">(
    "VALE_TROCA"
  );
  const [obs, setObs] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState("");
  const [createdVoucher, setCreatedVoucher] = useState<{
    codigo: string;
    valorCentavos: number;
    expiraEm: string;
  } | null>(null);

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSelectedSale(null);
    setCreatedVoucher(null);
    const res = await fetch(
      `/api/trocas/buscar-venda?q=${encodeURIComponent(query.trim())}`
    );
    const data = await res.json();
    setSales(data.vendas || []);
  }

  const chosenList = Object.entries(selectedItems)
    .filter(([, v]) => v.quantidade > 0)
    .map(([id, v]) => ({ itemVendaId: Number(id), ...v }));

  const estimatedCredit = chosenList.reduce((acc, ch) => {
    const it = selectedSale?.itens.find((i) => i.id === ch.itemVendaId);
    if (!it) return acc;
    return (
      acc +
      Math.round((it.subtotalLiquidoCentavos * ch.quantidade) / it.quantidade)
    );
  }, 0);

  async function submitExchange(pinAuth?: { managerId: number; pin: string }) {
    if (!selectedSale || chosenList.length === 0) return;
    setError("");
    const res = await fetch("/api/trocas", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vendaOrigemId: selectedSale.id,
        destinoCredito: destino,
        observacoes: obs || null,
        autorizacaoPin: pinAuth || null,
        itens: chosenList,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      if (res.status === 403 && selectedSale.foraDoPrazo) {
        setShowPin(true);
        return;
      }
      setError(data.error || "Erro ao processar troca.");
      return;
    }

    if (destino === "TROCA_IMEDIATA") {
      router.push(`/pdv?trocaId=${data.trocaId}&credito=${data.creditoTotalCentavos}`);
      return;
    }

    setCreatedVoucher(data.valeTroca);
    setSelectedSale(null);
    setSelectedItems({});
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex items-center gap-2">
        <ArrowLeftRight className="h-6 w-6 text-indigo-600" />
        <h1 className="text-xl font-bold text-slate-900">
          Trocas, Devoluções e Vale-Troca
        </h1>
      </div>

      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Busque por Nº da venda, CPF/nome do cliente ou bipe o código de barras/SKU..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Buscar Venda
        </button>
      </form>

      {error && (
        <div className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {createdVoucher && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-6 text-center">
          <Ticket className="mx-auto mb-2 h-8 w-8 text-emerald-700" />
          <p className="text-sm font-semibold text-emerald-800">
            Vale-Troca Emitido com Sucesso!
          </p>
          <p className="my-1 font-mono text-2xl font-extrabold text-slate-900">
            {createdVoucher.codigo}
          </p>
          <p className="text-sm text-emerald-900">
            Saldo: <strong>{formatBRL(createdVoucher.valorCentavos)}</strong> ·
            Validade:{" "}
            {new Date(createdVoucher.expiraEm).toLocaleDateString("pt-BR")}
          </p>
        </div>
      )}

      {sales.length > 0 && !selectedSale && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-500">
            Selecione a venda original:
          </p>
          {sales.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSelectedSale(s);
                setSelectedItems({});
              }}
              className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white p-4 text-left hover:border-indigo-400"
            >
              <div>
                <p className="font-bold text-slate-900">
                  Venda #{s.numeroVenda}{" "}
                  {s.foraDoPrazo && (
                    <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
                      Fora do prazo ({s.diasDecorridos}d)
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  {new Date(s.criadoEm).toLocaleString("pt-BR")} · Cliente:{" "}
                  {s.clienteNome || "Não identificado"}
                </p>
              </div>
              <strong className="text-base text-slate-900">
                {formatBRL(s.totalLiquidoCentavos)}
              </strong>
            </button>
          ))}
        </div>
      )}

      {selectedSale && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Venda #{selectedSale.numeroVenda}
              </h2>
              <p className="text-xs text-slate-500">
                Data: {new Date(selectedSale.criadoEm).toLocaleString("pt-BR")} (
                {selectedSale.diasDecorridos} dias)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedSale(null)}
              className="text-xs text-slate-500 underline"
            >
              Voltar à busca
            </button>
          </div>

          {selectedSale.foraDoPrazo && (
            <div className="mb-4 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              Esta venda ultrapassou o prazo padrão de troca. Será exigido PIN de
              Gerente ou Admin para confirmar.
            </div>
          )}

          <table className="mb-4 w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2">Peça</th>
                <th className="py-2">Disp. Troca</th>
                <th className="py-2">Qtd Devolver</th>
                <th className="py-2">Estado da Peça</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {selectedSale.itens.map((it) => {
                const disp = it.quantidade - it.quantidadeTrocada;
                const current = selectedItems[it.id] || {
                  quantidade: 0,
                  estadoPeca: "PERFECT" as const,
                };
                return (
                  <tr key={it.id}>
                    <td className="py-2.5">
                      <p className="font-semibold text-slate-900">
                        {it.produtoNome}
                      </p>
                      <p className="text-xs text-slate-500">
                        {it.cor} · Tam {it.tamanho} · {it.sku}
                      </p>
                    </td>
                    <td className="py-2.5 text-xs">
                      {disp} / {it.quantidade}
                    </td>
                    <td className="py-2.5">
                      <input
                        type="number"
                        min={0}
                        max={disp}
                        disabled={disp <= 0}
                        value={current.quantidade}
                        onChange={(e) =>
                          setSelectedItems((prev) => ({
                            ...prev,
                            [it.id]: {
                              ...current,
                              quantidade: Math.min(
                                disp,
                                Math.max(0, Number(e.target.value))
                              ),
                            },
                          }))
                        }
                        className="w-16 rounded border border-slate-300 px-2 py-1 text-sm"
                      />
                    </td>
                    <td className="py-2.5">
                      <select
                        value={current.estadoPeca}
                        onChange={(e) =>
                          setSelectedItems((prev) => ({
                            ...prev,
                            [it.id]: {
                              ...current,
                              estadoPeca: e.target.value as
                                | "PERFECT"
                                | "DEFECTIVE",
                            },
                          }))
                        }
                        className="rounded border border-slate-300 px-2 py-1 text-xs"
                      >
                        <option value="PERFECT">Perfeito (Volta Estoque)</option>
                        <option value="DEFECTIVE">Avaria / Defeito</option>
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-4 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-700">
                Destino do Crédito ({formatBRL(estimatedCredit)})
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setDestino("VALE_TROCA")}
                  className={`flex-1 rounded-lg py-2 text-xs font-bold ${
                    destino === "VALE_TROCA"
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  Emitir Vale-Troca
                </button>
                <button
                  type="button"
                  onClick={() => setDestino("TROCA_IMEDIATA")}
                  className={`flex-1 rounded-lg py-2 text-xs font-bold ${
                    destino === "TROCA_IMEDIATA"
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  Abater na Compra Atual
                </button>
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700">
                Observações
              </label>
              <input
                type="text"
                value={obs}
                onChange={(e) => setObs(e.target.value)}
                placeholder="Motivo da troca (opcional)"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={chosenList.length === 0}
            onClick={() => submitExchange()}
            className="mt-4 w-full rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            Confirmar Troca ({formatBRL(estimatedCredit)})
          </button>
        </div>
      )}

      <ModalPin
        open={showPin}
        title="Troca Fora do Prazo"
        description="Esta venda ultrapassou o prazo de troca. Solicite PIN de Gerente ou Admin."
        onClose={() => setShowPin(false)}
        onConfirm={async (auth) => {
          setShowPin(false);
          await submitExchange(auth);
        }}
      />
    </div>
  );
}
