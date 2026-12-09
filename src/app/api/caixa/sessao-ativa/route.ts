import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { movimentacoesCaixa } from "@/db/schema";
import { handleApiError, requireApiAuth } from "@/lib/http";
import { getActiveCashSession } from "@/services/caixa.service";

export async function GET() {
  try {
    const user = await requireApiAuth();
    const session = await getActiveCashSession(user.id);
    if (!session) {
      return NextResponse.json({ session: null, movimentacoes: [] });
    }
    const movimentacoes = await db
      .select()
      .from(movimentacoesCaixa)
      .where(eq(movimentacoesCaixa.sessaoCaixaId, session.id))
      .orderBy(desc(movimentacoesCaixa.criadoEm));

    return NextResponse.json({ session, movimentacoes });
  } catch (err) {
    return handleApiError(err);
  }
}
