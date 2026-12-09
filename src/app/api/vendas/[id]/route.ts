import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import {
  clientes,
  configuracoesLoja,
  itensVenda,
  pagamentosVenda,
  produtos,
  usuarios,
  variacoesProduto,
  vendas,
  vendedores,
} from "@/db/schema";
import { ApiError, handleApiError, requireApiAuth } from "@/lib/http";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireApiAuth();
    const { id } = await context.params;
    const vendaId = Number(id);
    if (!vendaId) throw new ApiError("ID de venda inválido.", 400);

    const [sale] = await db
      .select({
        id: vendas.id,
        numeroVenda: vendas.numeroVenda,
        status: vendas.status,
        subtotalCentavos: vendas.subtotalCentavos,
        descontoItensCentavos: vendas.descontoItensCentavos,
        descontoTotalCentavos: vendas.descontoTotalCentavos,
        totalLiquidoCentavos: vendas.totalLiquidoCentavos,
        creditoTrocaCentavos: vendas.creditoTrocaCentavos,
        trocoCentavos: vendas.trocoCentavos,
        motivoCancelamento: vendas.motivoCancelamento,
        canceladaEm: vendas.canceladaEm,
        criadoEm: vendas.criadoEm,
        operadorNome: usuarios.nome,
        vendedorNome: vendedores.nome,
        clienteNome: clientes.nome,
        clienteCpf: clientes.cpf,
      })
      .from(vendas)
      .innerJoin(usuarios, eq(vendas.usuarioId, usuarios.id))
      .leftJoin(vendedores, eq(vendas.vendedorId, vendedores.id))
      .leftJoin(clientes, eq(vendas.clienteId, clientes.id))
      .where(eq(vendas.id, vendaId));

    if (!sale) throw new ApiError("Venda não encontrada.", 404);

    const items = await db
      .select({
        id: itensVenda.id,
        variacaoId: itensVenda.variacaoId,
        produtoNome: produtos.nome,
        cor: variacoesProduto.cor,
        tamanho: variacoesProduto.tamanho,
        sku: variacoesProduto.sku,
        quantidade: itensVenda.quantidade,
        quantidadeTrocada: itensVenda.quantidadeTrocada,
        precoUnitarioCentavos: itensVenda.precoUnitarioCentavos,
        descontoItemCentavos: itensVenda.descontoItemCentavos,
        descontoRateadoCentavos: itensVenda.descontoRateadoCentavos,
        subtotalLiquidoCentavos: itensVenda.subtotalLiquidoCentavos,
      })
      .from(itensVenda)
      .innerJoin(variacoesProduto, eq(itensVenda.variacaoId, variacoesProduto.id))
      .innerJoin(produtos, eq(variacoesProduto.produtoId, produtos.id))
      .where(eq(itensVenda.vendaId, vendaId));

    const payments = await db
      .select()
      .from(pagamentosVenda)
      .where(eq(pagamentosVenda.vendaId, vendaId));

    const [loja] = await db
      .select()
      .from(configuracoesLoja)
      .where(eq(configuracoesLoja.id, 1));

    return NextResponse.json({
      venda: sale,
      itens: items,
      pagamentos: payments,
      loja: loja ?? null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
