import { NextResponse } from "next/server";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { trocas, valesTroca, vendas } from "@/db/schema";
import { handleApiError, requireApiAuth } from "@/lib/http";

/**
 * Lista trocas imediatas pendentes (novaVendaId IS NULL e sem vale-troca emitido)
 * para permitir retomada segura no /pdv caso a aba tenha sido fechada.
 */
export async function GET() {
  try {
    await requireApiAuth();
    const rows = await db
      .select({
        id: trocas.id,
        creditoTotalCentavos: trocas.creditoTotalCentavos,
        criadoEm: trocas.criadoEm,
        numeroVendaOrigem: vendas.numeroVenda,
        valeId: valesTroca.id,
      })
      .from(trocas)
      .innerJoin(vendas, eq(trocas.vendaOrigemId, vendas.id))
      .leftJoin(valesTroca, eq(valesTroca.trocaId, trocas.id))
      .where(and(isNull(trocas.novaVendaId), isNull(valesTroca.id)))
      .orderBy(desc(trocas.criadoEm))
      .limit(10);

    return NextResponse.json({
      pendentes: rows.map((r) => ({
        trocaId: r.id,
        creditoCentavos: r.creditoTotalCentavos,
        numeroVendaOrigem: r.numeroVendaOrigem,
        criadoEm: r.criadoEm,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
