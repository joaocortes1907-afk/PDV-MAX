import { NextResponse } from "next/server";
import { and, desc, eq, gte, lte, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  itensVenda,
  produtos,
  trocas,
  variacoesProduto,
  vendas,
  vendedores,
} from "@/db/schema";
import { handleApiError, requireApiAuth } from "@/lib/http";

export async function GET(request: Request) {
  try {
    const user = await requireApiAuth(["MANAGER", "ADMIN"]);
    const canSeeMargin = user.perfil === "ADMIN";
    const { searchParams } = new URL(request.url);

    const now = new Date();
    const startOfToday = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0)
    );
    const startOfMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0)
    );

    const fromParam = searchParams.get("from");
    const toParam = searchParams.get("to");
    const fromDate = fromParam ? new Date(`${fromParam}T00:00:00.000Z`) : startOfMonth;
    const toDate = toParam ? new Date(`${toParam}T23:59:59.999Z`) : now;

    // KPIs Dashboard (Hoje e Mês)
    const [todayRow] = await db
      .select({
        total: sql<number>`COALESCE(SUM(${vendas.totalLiquidoCentavos}), 0)`,
        count: sql<number>`COUNT(*)`,
      })
      .from(vendas)
      .where(
        and(eq(vendas.status, "COMPLETED"), gte(vendas.criadoEm, startOfToday))
      );

    const [periodRow] = await db
      .select({
        total: sql<number>`COALESCE(SUM(${vendas.totalLiquidoCentavos}), 0)`,
        count: sql<number>`COUNT(*)`,
      })
      .from(vendas)
      .where(
        and(
          eq(vendas.status, "COMPLETED"),
          gte(vendas.criadoEm, fromDate),
          lte(vendas.criadoEm, toDate)
        )
      );

    const [lowStockRow] = await db
      .select({
        count: sql<number>`COUNT(*)`,
      })
      .from(variacoesProduto)
      .where(
        and(
          eq(variacoesProduto.ativo, true),
          sql`${variacoesProduto.estoqueAtual} <= ${variacoesProduto.estoqueMinimo}`
        )
      );

    // Ranking por modelo / cor / tamanho no período
    const ranking = await db
      .select({
        variacaoId: variacoesProduto.id,
        produtoNome: produtos.nome,
        cor: variacoesProduto.cor,
        tamanho: variacoesProduto.tamanho,
        sku: variacoesProduto.sku,
        quantidadeVendida: sql<number>`COALESCE(SUM(${itensVenda.quantidade}), 0)`,
        receitaCentavos: sql<number>`COALESCE(SUM(${itensVenda.subtotalLiquidoCentavos}), 0)`,
        custoCentavos: sql<number>`COALESCE(SUM(${itensVenda.precoCustoUnitarioCentavos} * ${itensVenda.quantidade}), 0)`,
      })
      .from(itensVenda)
      .innerJoin(vendas, eq(itensVenda.vendaId, vendas.id))
      .innerJoin(variacoesProduto, eq(itensVenda.variacaoId, variacoesProduto.id))
      .innerJoin(produtos, eq(variacoesProduto.produtoId, produtos.id))
      .where(
        and(
          eq(vendas.status, "COMPLETED"),
          gte(vendas.criadoEm, fromDate),
          lte(vendas.criadoEm, toDate)
        )
      )
      .groupBy(
        variacoesProduto.id,
        produtos.nome,
        variacoesProduto.cor,
        variacoesProduto.tamanho,
        variacoesProduto.sku
      )
      .orderBy(desc(sql`SUM(${itensVenda.quantidade})`))
      .limit(25);

    // Comissões por vendedor (abatendo estornos de trocas)
    const comissoesBrutas = await db
      .select({
        vendedorId: vendedores.id,
        vendedorNome: vendedores.nome,
        qtdVendas: sql<number>`COUNT(*)`,
        totalVendidoCentavos: sql<number>`COALESCE(SUM(${vendas.totalLiquidoCentavos}), 0)`,
        comissaoBrutaCentavos: sql<number>`COALESCE(SUM(${vendas.comissaoValorCentavos}), 0)`,
      })
      .from(vendas)
      .innerJoin(vendedores, eq(vendas.vendedorId, vendedores.id))
      .where(
        and(
          eq(vendas.status, "COMPLETED"),
          gte(vendas.criadoEm, fromDate),
          lte(vendas.criadoEm, toDate)
        )
      )
      .groupBy(vendedores.id, vendedores.nome);

    const estornosTroca = await db
      .select({
        vendedorId: vendas.vendedorId,
        estornoCentavos: sql<number>`COALESCE(SUM(${trocas.comissaoEstornadaCentavos}), 0)`,
      })
      .from(trocas)
      .innerJoin(vendas, eq(trocas.vendaOrigemId, vendas.id))
      .where(and(gte(trocas.criadoEm, fromDate), lte(trocas.criadoEm, toDate)))
      .groupBy(vendas.vendedorId);

    const estornoMap = new Map(
      estornosTroca
        .filter((e) => e.vendedorId !== null)
        .map((e) => [e.vendedorId!, Number(e.estornoCentavos || 0)])
    );

    const comissoes = comissoesBrutas.map((c) => {
      const bruta = Number(c.comissaoBrutaCentavos || 0);
      const estornada = estornoMap.get(c.vendedorId) ?? 0;
      return {
        vendedorId: c.vendedorId,
        vendedorNome: c.vendedorNome,
        qtdVendas: Number(c.qtdVendas || 0),
        totalVendidoCentavos: Number(c.totalVendidoCentavos || 0),
        comissaoBrutaCentavos: bruta,
        comissaoEstornadaCentavos: estornada,
        comissaoLiquidaCentavos: Math.max(0, bruta - estornada),
      };
    });

    const periodTotal = Number(periodRow?.total || 0);
    const periodCount = Number(periodRow?.count || 0);

    let margemResumo: {
      receitaCentavos: number;
      custoCentavos: number;
      lucroBrutoCentavos: number;
      margemPct: number;
    } | null = null;

    if (canSeeMargin) {
      // Query agregada completa no período (sem LIMIT 25 do ranking)
      const [marginRow] = await db
        .select({
          totalReceita: sql<number>`COALESCE(SUM(${itensVenda.subtotalLiquidoCentavos}), 0)`,
          totalCusto: sql<number>`COALESCE(SUM(${itensVenda.precoCustoUnitarioCentavos} * ${itensVenda.quantidade}), 0)`,
        })
        .from(itensVenda)
        .innerJoin(vendas, eq(itensVenda.vendaId, vendas.id))
        .where(
          and(
            eq(vendas.status, "COMPLETED"),
            gte(vendas.criadoEm, fromDate),
            lte(vendas.criadoEm, toDate)
          )
        );

      const totalReceita = Number(marginRow?.totalReceita || 0);
      const totalCusto = Number(marginRow?.totalCusto || 0);
      const lucro = totalReceita - totalCusto;
      margemResumo = {
        receitaCentavos: totalReceita,
        custoCentavos: totalCusto,
        lucroBrutoCentavos: lucro,
        margemPct:
          totalReceita > 0
            ? Number(((lucro / totalReceita) * 100).toFixed(2))
            : 0,
      };
    }

    return NextResponse.json({
      kpis: {
        faturamentoHojeCentavos: Number(todayRow?.total || 0),
        vendasHoje: Number(todayRow?.count || 0),
        faturamentoPeriodoCentavos: periodTotal,
        vendasPeriodo: periodCount,
        ticketMedioCentavos:
          periodCount > 0 ? Math.round(periodTotal / periodCount) : 0,
        pecasEstoqueBaixo: Number(lowStockRow?.count || 0),
      },
      ranking: ranking.map((r) => ({
        variacaoId: r.variacaoId,
        produtoNome: r.produtoNome,
        cor: r.cor,
        tamanho: r.tamanho,
        sku: r.sku,
        quantidadeVendida: Number(r.quantidadeVendida || 0),
        receitaCentavos: Number(r.receitaCentavos || 0),
        custoCentavos: canSeeMargin ? Number(r.custoCentavos || 0) : undefined,
      })),
      comissoes,
      margemResumo,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
