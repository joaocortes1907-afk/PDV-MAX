"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Settings } from "lucide-react";

export default function AdminConfiguracoesPage() {
  const router = useRouter();
  const [nomeLoja, setNomeLoja] = useState("");
  const [documentoLoja, setDocumentoLoja] = useState("");
  const [telefoneLoja, setTelefoneLoja] = useState("");
  const [enderecoLoja, setEnderecoLoja] = useState("");
  const [mensagemRecibo, setMensagemRecibo] = useState("");
  const [limiteDescontoPct, setLimiteDescontoPct] = useState("10");
  const [prazoTrocaDias, setPrazoTrocaDias] = useState("30");
  const [validadeValeTrocaDias, setValidadeValeTrocaDias] = useState("90");
  const [comissaoPadraoPct, setComissaoPadraoPct] = useState("3");
  const [permitirEstoqueNegativo, setPermitirEstoqueNegativo] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/configuracoes")
      .then((r) => r.json())
      .then((d) => {
        if (!d.config) return;
        const c = d.config;
        setNomeLoja(c.nomeLoja || "");
        setDocumentoLoja(c.documentoLoja || "");
        setTelefoneLoja(c.telefoneLoja || "");
        setEnderecoLoja(c.enderecoLoja || "");
        setMensagemRecibo(c.mensagemRecibo || "");
        setLimiteDescontoPct(String(c.limiteDescontoPct ?? "10"));
        setPrazoTrocaDias(String(c.prazoTrocaDias ?? "30"));
        setValidadeValeTrocaDias(String(c.validadeValeTrocaDias ?? "90"));
        setComissaoPadraoPct(String(c.comissaoPadraoPct ?? "3"));
        setPermitirEstoqueNegativo(Boolean(c.permitirEstoqueNegativo));
      });
  }, []);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    const res = await fetch("/api/configuracoes", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nomeLoja,
        documentoLoja: documentoLoja || null,
        telefoneLoja: telefoneLoja || null,
        enderecoLoja: enderecoLoja || null,
        mensagemRecibo: mensagemRecibo || null,
        limiteDescontoPct: Number(limiteDescontoPct.replace(",", ".")),
        prazoTrocaDias: Number(prazoTrocaDias),
        validadeValeTrocaDias: Number(validadeValeTrocaDias),
        comissaoPadraoPct: Number(comissaoPadraoPct.replace(",", ".")),
        permitirEstoqueNegativo,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Erro ao salvar configurações.");
      return;
    }
    setMsg("Configurações da loja atualizadas!");
    router.refresh();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-2">
        <Settings className="h-6 w-6 text-indigo-600" />
        <h1 className="text-2xl font-bold text-slate-900">
          Configurações Globais da Loja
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

      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs font-semibold text-slate-600">
              Nome da Loja
            </label>
            <input
              type="text"
              required
              value={nomeLoja}
              onChange={(e) => setNomeLoja(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">
              CNPJ / CPF (opcional no recibo)
            </label>
            <input
              type="text"
              value={documentoLoja}
              onChange={(e) => setDocumentoLoja(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">
              Telefone / WhatsApp
            </label>
            <input
              type="text"
              value={telefoneLoja}
              onChange={(e) => setTelefoneLoja(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">
              Endereço
            </label>
            <input
              type="text"
              value={enderecoLoja}
              onChange={(e) => setEnderecoLoja(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-semibold text-slate-600">
            Mensagem de Rodapé do Recibo Não-Fiscal
          </label>
          <input
            type="text"
            value={mensagemRecibo}
            onChange={(e) => setMensagemRecibo(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <label className="text-xs font-semibold text-slate-600">
              Limite Desconto (%)
            </label>
            <input
              type="text"
              value={limiteDescontoPct}
              onChange={(e) => setLimiteDescontoPct(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">
              Prazo Troca (dias)
            </label>
            <input
              type="number"
              value={prazoTrocaDias}
              onChange={(e) => setPrazoTrocaDias(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">
              Validade Vale (dias)
            </label>
            <input
              type="number"
              value={validadeValeTrocaDias}
              onChange={(e) => setValidadeValeTrocaDias(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-600">
              Comissão Padrão (%)
            </label>
            <input
              type="text"
              value={comissaoPadraoPct}
              onChange={(e) => setComissaoPadraoPct(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 pt-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={permitirEstoqueNegativo}
            onChange={(e) => setPermitirEstoqueNegativo(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Permitir venda no PDV mesmo com estoque zerado/negativo
        </label>

        <button
          type="submit"
          className="rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Salvar Configurações
        </button>
      </form>
    </div>
  );
}
