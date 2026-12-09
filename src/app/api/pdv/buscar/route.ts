import { NextResponse } from "next/server";
import { and, eq, like, or } from "drizzle-orm";
import { db } from "@/db";
import { categorias, produtos, variacoesProduto } from "@/db/schema";
import { handleApiError, requireApiAuth } from "@/lib/http";

export async function GET(request: Request) {
  try {
    await requireApiAuth();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();
    const categoriaId = searchParams.get("categoriaId");

    // 1. Tentar match exato por codigo_barras ou sku (leitor USB)
    if (q) {
      const [exact] = await db
        .select({
          variacaoId: variacoesProduto.id,
          produtoId: produtos.id,
          produtoNome: produtos.nome,
          referencia: produtos.referencia,
          categoriaNome: categorias.nome,
          cor: variacoesProduto.cor,
          tamanho: variacoesProduto.tamanho,
          sku: variacoesProduto.sku,
          codigoBarras: variacoesProduto.codigoBarras,
          precoVendaCentavos: variacoesProduto.precoVendaCentavos,
          estoqueAtual: variacoesProduto.estoqueAtual,
        })
        .from(variacoesProduto)
        .innerJoin(produtos, eq(variacoesProduto.produtoId, produtos.id))
        .innerJoin(categorias, eq(produtos.categoriaId, categorias.id))
        .where(
          and(
            eq(variacoesProduto.ativo, true),
            eq(produtos.ativo, true),
            or(
              eq(variacoesProduto.codigoBarras, q),
              eq(variacoesProduto.sku, q.toUpperCase())
            )
          )
        )
        .limit(1);

      if (exact) {
        return NextResponse.json({ exactMatch: exact, produtos: [] });
      }
    }

    // 2. Busca por nome / referência / categoria retornando Produto Pai + variações
    const conditions = [eq(produtos.ativo, true)];
    if (categoriaId && Number(categoriaId) > 0) {
      conditions.push(eq(produtos.categoriaId, Number(categoriaId)));
    }
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(like(produtos.nome, pattern), like(produtos.referencia, pattern))!
      );
    }

    const prods = await db
      .select({
        id: produtos.id,
        nome: produtos.nome,
        referencia: produtos.referencia,
        categoriaId: produtos.categoriaId,
        categoriaNome: categorias.nome,
      })
      .from(produtos)
      .innerJoin(categorias, eq(produtos.categoriaId, categorias.id))
      .where(and(...conditions))
      .limit(30);

    const activeVars = await db
      .select({
        id: variacoesProduto.id,
        produtoId: variacoesProduto.produtoId,
        cor: variacoesProduto.cor,
        tamanho: variacoesProduto.tamanho,
        sku: variacoesProduto.sku,
        codigoBarras: variacoesProduto.codigoBarras,
        precoVendaCentavos: variacoesProduto.precoVendaCentavos,
        estoqueAtual: variacoesProduto.estoqueAtual,
      })
      .from(variacoesProduto)
      .where(eq(variacoesProduto.ativo, true));

    const varsMap = new Map<number, typeof activeVars>();
    for (const v of activeVars) {
      const list = varsMap.get(v.produtoId) ?? [];
      list.push(v);
      varsMap.set(v.produtoId, list);
    }

    return NextResponse.json({
      exactMatch: null,
      produtos: prods.map((p) => ({
        ...p,
        variacoes: varsMap.get(p.id) ?? [],
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
