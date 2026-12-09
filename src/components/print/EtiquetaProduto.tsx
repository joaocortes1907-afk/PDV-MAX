"use client";

import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";
import { formatBRL } from "@/lib/money";

export interface LabelItem {
  produtoNome: string;
  cor: string;
  tamanho: string;
  sku: string;
  codigoBarras: string;
  precoVendaCentavos: number;
}

export function EtiquetaProduto({ item }: { item: LabelItem }) {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    if (svgRef.current && item.codigoBarras) {
      try {
        JsBarcode(svgRef.current, item.codigoBarras, {
          format: "CODE128",
          width: 1.4,
          height: 36,
          displayValue: true,
          fontSize: 10,
          margin: 4,
        });
      } catch {
        // fallback silencioso se código inválido
      }
    }
  }, [item.codigoBarras]);

  return (
    <div className="flex flex-col items-center justify-between rounded border border-slate-300 bg-white p-2 text-center text-black">
      <p className="line-clamp-1 text-[11px] font-bold uppercase">
        {item.produtoNome}
      </p>
      <p className="text-[10px]">
        {item.cor} · Tam: <strong>{item.tamanho}</strong> · {item.sku}
      </p>
      <p className="text-sm font-extrabold">
        {formatBRL(item.precoVendaCentavos)}
      </p>
      <svg ref={svgRef} className="max-w-full" />
    </div>
  );
}
