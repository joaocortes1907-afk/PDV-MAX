"use client";

import { formatBRL } from "@/lib/money";

export interface ReceiptData {
  loja: {
    nomeLoja: string;
    documentoLoja?: string | null;
    telefoneLoja?: string | null;
    enderecoLoja?: string | null;
    mensagemRecibo?: string | null;
  } | null;
  venda: {
    numeroVenda: number;
    criadoEm: string;
    operadorNome: string;
    vendedorNome?: string | null;
    clienteNome?: string | null;
    subtotalCentavos: number;
    descontoItensCentavos: number;
    descontoTotalCentavos: number;
    totalLiquidoCentavos: number;
    trocoCentavos: number;
  };
  itens: Array<{
    sku: string;
    produtoNome: string;
    cor: string;
    tamanho: string;
    quantidade: number;
    precoUnitarioCentavos: number;
    subtotalLiquidoCentavos: number;
  }>;
  pagamentos: Array<{
    metodo: string;
    valorCentavos: number;
    parcelas?: number;
    bandeira?: string | null;
  }>;
  valeGerado?: { codigo: string; valorCentavos: number } | null;
}

const METHOD_LABEL: Record<string, string> = {
  CASH: "Dinheiro",
  PIX: "Pix",
  DEBIT_CARD: "Cartão Débito",
  CREDIT_CARD: "Cartão Crédito",
  STORE_CREDIT: "Vale-Troca",
  EXCHANGE_CREDIT: "Crédito de Troca",
};

export function ReciboTermico80mm({
  data,
  width = "80mm",
}: {
  data: ReceiptData;
  width?: "80mm" | "58mm";
}) {
  const totalDesc =
    data.venda.descontoItensCentavos + data.venda.descontoTotalCentavos;

  return (
    <div
      className={`thermal-receipt mx-auto rounded border border-slate-200 bg-white p-4 font-mono text-xs text-black ${
        width === "58mm" ? "thermal-receipt-58 max-w-[58mm]" : "max-w-[80mm]"
      }`}
    >
      <div className="border-b border-dashed border-black pb-2 text-center">
        <p className="text-sm font-bold uppercase">
          {data.loja?.nomeLoja || "PDV MAX"}
        </p>
        {data.loja?.documentoLoja && <p>CNPJ/CPF: {data.loja.documentoLoja}</p>}
        {data.loja?.enderecoLoja && <p>{data.loja.enderecoLoja}</p>}
        {data.loja?.telefoneLoja && <p>Tel: {data.loja.telefoneLoja}</p>}
      </div>

      <div className="border-b border-dashed border-black py-2">
        <p className="font-bold">VENDA #{data.venda.numeroVenda}</p>
        <p>Data: {new Date(data.venda.criadoEm).toLocaleString("pt-BR")}</p>
        <p>Caixa: {data.venda.operadorNome}</p>
        {data.venda.vendedorNome && <p>Vendedor: {data.venda.vendedorNome}</p>}
        {data.venda.clienteNome && <p>Cliente: {data.venda.clienteNome}</p>}
      </div>

      <div className="border-b border-dashed border-black py-2">
        <div className="mb-1 flex justify-between font-bold">
          <span>ITEM</span>
          <span>TOTAL</span>
        </div>
        {data.itens.map((it, idx) => (
          <div key={idx} className="mb-1.5">
            <p className="font-semibold">
              {it.produtoNome} ({it.cor} / {it.tamanho})
            </p>
            <div className="flex justify-between">
              <span>
                {it.sku} · {it.quantidade}x {formatBRL(it.precoUnitarioCentavos)}
              </span>
              <span>{formatBRL(it.subtotalLiquidoCentavos)}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="border-b border-dashed border-black py-2">
        <div className="flex justify-between">
          <span>Subtotal:</span>
          <span>{formatBRL(data.venda.subtotalCentavos)}</span>
        </div>
        {totalDesc > 0 && (
          <div className="flex justify-between">
            <span>Descontos:</span>
            <span>-{formatBRL(totalDesc)}</span>
          </div>
        )}
        <div className="mt-1 flex justify-between text-sm font-bold">
          <span>TOTAL:</span>
          <span>{formatBRL(data.venda.totalLiquidoCentavos)}</span>
        </div>
      </div>

      <div className="border-b border-dashed border-black py-2">
        <p className="mb-1 font-bold">PAGAMENTO</p>
        {data.pagamentos.map((p, idx) => (
          <div key={idx} className="flex justify-between">
            <span>
              {METHOD_LABEL[p.metodo] || p.metodo}
              {p.bandeira ? ` (${p.bandeira})` : ""}
              {p.metodo === "CREDIT_CARD" && p.parcelas ? ` ${p.parcelas}x` : ""}
            </span>
            <span>{formatBRL(p.valorCentavos)}</span>
          </div>
        ))}
        {data.venda.trocoCentavos > 0 && (
          <div className="mt-1 flex justify-between font-bold">
            <span>Troco:</span>
            <span>{formatBRL(data.venda.trocoCentavos)}</span>
          </div>
        )}
      </div>

      {data.valeGerado && (
        <div className="border-b border-dashed border-black py-2 text-center">
          <p className="font-bold">VALE-TROCA GERADO</p>
          <p className="text-sm font-bold">{data.valeGerado.codigo}</p>
          <p>Saldo: {formatBRL(data.valeGerado.valorCentavos)}</p>
        </div>
      )}

      <div className="pt-2 text-center">
        {data.loja?.mensagemRecibo && (
          <p className="mb-1">{data.loja.mensagemRecibo}</p>
        )}
        <p className="font-bold uppercase">
          Documento sem valor fiscal - Controle Interno
        </p>
      </div>
    </div>
  );
}
