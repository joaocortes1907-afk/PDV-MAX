import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  categorias,
  movimentacoesEstoque,
  produtos,
  usuarios,
  variacoesProduto,
} from "@/db/schema";
import { handleApiError, requireApiAuth } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const user = await requireApiAuth(["MANAGER", "ADMIN"]);
    const canSeeCost = user.perfil === "ADMIN";
    const { searchParams } = new URL(request.url);
    const statusFilter = searchParams.get("status") || "ALL";

    const rows = await db
      .select({
        id: variacoesProduto.id,
        produtoId: produtos.id,
        produtoNome: produtos.nome,
        categoriaNome: categorias.nome,
        cor: variacoesProduto.cor,
        tamanho: variacoesProduto.tamanho,
        sku: variacoesProduto.sku,
        codigoBarras: variacoesProduto.codigoBarras,
        precoCustoCentavos: variacoesProduto.precoCustoCentavos,
        precoVendaCentavos: variacoesProduto.precoVendaCentavos,
        estoqueAtual: variacoesProduto.estoqueAtual,
        estoqueMinimo: variacoesProduto.estoqueMinimo,
        ativo: variacoesProduto.ativo,
      })
      .from(variacoesProduto)
      .innerJoin(produtos, eq(variacoesProduto.produtoId, produtos.id))
      .innerJoin(categorias, eq(produtos.categoriaId, categorias.id))
      .where(eq(variacoesProduto.ativo, true));

    const filtered = rows
      .filter((r) => {
        if (statusFilter === "NEGATIVO") return r.estoqueAtual < 0;
        if (statusFilter === "ZERADO") return r.estoqueAtual === 0;
        if (statusFilter === "BAIXO")
          return r.estoqueAtual > 0 && r.estoqueAtual <= r.estoqueMinimo;
        if (statusFilter === "NORMAL") return r.estoqueAtual > r.estoqueMinimo;
        return true;
      })
      .map((r) => ({
        ...r,
        precoCustoCentavos: canSeeCost ? r.precoCustoCentavos : undefined,
      }));

    const movimentacoes = await db
      .select({
        id: movimentacoesEstoque.id,
        variacaoId: movimentacoesEstoque.variacaoId,
        sku: variacoesProduto.sku,
        produtoNome: produtos.nome,
        cor: variacoesProduto.cor,
        tamanho: variacoesProduto.tamanho,
        usuarioNome: usuarios.nome,
        tipo: movimentacoesEstoque.tipo,
        quantidade: movimentacoesEstoque.quantidade,
        saldoAnterior: movimentacoesEstoque.saldoAnterior,
        saldoPosterior: movimentacoesEstoque.saldoPosterior,
        referenciaOrigem: movimentacoesEstoque.referenciaOrigem,
        motivo: movimentacoesEstoque.motivo,
        criadoEm: movimentacoesEstoque.criadoEm,
      })
      .from(movimentacoesEstoque)
      .innerJoin(
        variacoesProduto,
        eq(movimentacoesEstoque.variacaoId, variacoesProduto.id)
      )
      .innerJoin(produtos, eq(variacoesProduto.produtoId, produtos.id))
      .innerJoin(usuarios, eq(movimentacoesEstoque.usuarioId, usuarios.id))
      .orderBy(desc(movimentacoesEstoque.criadoEm))
      .limit(100);

    return NextResponse.json({ estoque: filtered, movimentacoes });
  } catch (err) {
    return handleApiError(err);
  }
}
