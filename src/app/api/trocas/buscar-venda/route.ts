import { NextResponse } from "next/server";
import { and, desc, eq, inArray, like, or } from "drizzle-orm";
import { db } from "@/db";
import {
  clientes,
  configuracoesLoja,
  itensVenda,
  produtos,
  variacoesProduto,
  vendas,
} from "@/db/schema";
import { handleApiError, requireApiAuth } from "@/lib/http";

export async function GET(request: Request) {
  try {
    await requireApiAuth();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();
    if (!q) {
      return NextResponse.json({ vendas: [] });
    }

    const [config] = await db
      .select()
      .from(configuracoesLoja)
      .where(eq(configuracoesLoja.id, 1));
    const prazoTrocaDias = Number(config?.prazoTrocaDias ?? 30);

    let matchedSaleIds: number[] = [];

    // 1. Por numero_venda exato
    if (/^\d+$/.test(q)) {
      const byNum = await db
        .select({ id: vendas.id })
        .from(vendas)
        .where(
          and(eq(vendas.numeroVenda, Number(q)), eq(vendas.status, "COMPLETED"))
        );
      matchedSaleIds.push(...byNum.map((r) => r.id));
    }

    // 2. Por código de barras ou SKU da peça (filtrando apenas vendas COMPLETED)
    const byPiece = await db
      .select({ vendaId: itensVenda.vendaId })
      .from(itensVenda)
      .innerJoin(vendas, eq(itensVenda.vendaId, vendas.id))
      .innerJoin(variacoesProduto, eq(itensVenda.variacaoId, variacoesProduto.id))
      .where(
        and(
          eq(vendas.status, "COMPLETED"),
          or(
            eq(variacoesProduto.codigoBarras, q),
            eq(variacoesProduto.sku, q.toUpperCase())
          )
        )
      )
      .limit(20);
    matchedSaleIds.push(...byPiece.map((r) => r.vendaId));

    // 3. Por CPF ou nome do cliente
    const pattern = `%${q}%`;
    const byClient = await db
      .select({ id: vendas.id })
      .from(vendas)
      .innerJoin(clientes, eq(vendas.clienteId, clientes.id))
      .where(
        and(
          eq(vendas.status, "COMPLETED"),
          or(like(clientes.nome, pattern), like(clientes.cpf, pattern))
        )
      )
      .limit(20);
    matchedSaleIds.push(...byClient.map((r) => r.id));

    matchedSaleIds = Array.from(new Set(matchedSaleIds));
    if (matchedSaleIds.length === 0) {
      return NextResponse.json({ vendas: [] });
    }

    const sales = await db
      .select({
        id: vendas.id,
        numeroVenda: vendas.numeroVenda,
        totalLiquidoCentavos: vendas.totalLiquidoCentavos,
        criadoEm: vendas.criadoEm,
        clienteId: vendas.clienteId,
        clienteNome: clientes.nome,
        clienteCpf: clientes.cpf,
      })
      .from(vendas)
      .leftJoin(clientes, eq(vendas.clienteId, clientes.id))
      .where(
        and(
          inArray(vendas.id, matchedSaleIds),
          eq(vendas.status, "COMPLETED")
        )
      )
      .orderBy(desc(vendas.criadoEm))
      .limit(15);

    const items = await db
      .select({
        id: itensVenda.id,
        vendaId: itensVenda.vendaId,
        variacaoId: itensVenda.variacaoId,
        produtoNome: produtos.nome,
        cor: variacoesProduto.cor,
        tamanho: variacoesProduto.tamanho,
        sku: variacoesProduto.sku,
        quantidade: itensVenda.quantidade,
        quantidadeTrocada: itensVenda.quantidadeTrocada,
        subtotalLiquidoCentavos: itensVenda.subtotalLiquidoCentavos,
      })
      .from(itensVenda)
      .innerJoin(variacoesProduto, eq(itensVenda.variacaoId, variacoesProduto.id))
      .innerJoin(produtos, eq(variacoesProduto.produtoId, produtos.id))
      .where(inArray(itensVenda.vendaId, sales.map((s) => s.id)));

    const now = Date.now();
    const itemsBySale = new Map<number, typeof items>();
    for (const it of items) {
      const list = itemsBySale.get(it.vendaId) ?? [];
      list.push(it);
      itemsBySale.set(it.vendaId, list);
    }

    return NextResponse.json({
      prazoTrocaDias,
      vendas: sales.map((s) => {
        const diffDays = Math.floor(
          (now - new Date(s.criadoEm).getTime()) / (1000 * 60 * 60 * 24)
        );
        return {
          ...s,
          diasDecorridos: diffDays,
          foraDoPrazo: diffDays > prazoTrocaDias,
          itens: itemsBySale.get(s.id) ?? [],
        };
      }),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
