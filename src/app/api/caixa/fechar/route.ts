import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, handleApiError, requireApiAuth } from "@/lib/http";
import {
  closeCashSession,
  getActiveCashSession,
} from "@/services/caixa.service";

const closeSchema = z.object({
  sessaoCaixaId: z.number().int().positive().optional(),
  dinheiroInformadoCentavos: z.number().int().min(0),
  pixInformadoCentavos: z.number().int().min(0),
  debitoInformadoCentavos: z.number().int().min(0),
  creditoInformadoCentavos: z.number().int().min(0),
  observacoesFechamento: z.string().optional().nullable(),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiAuth();
    const body = closeSchema.parse(await request.json());

    let targetSessionId = body.sessaoCaixaId;
    if (!targetSessionId) {
      const active = await getActiveCashSession(user.id);
      if (!active) {
        throw new ApiError("Nenhuma sessão de caixa aberta.", 400);
      }
      targetSessionId = active.id;
    } else if (user.perfil === "CASHIER") {
      const active = await getActiveCashSession(user.id);
      if (!active || active.id !== targetSessionId) {
        throw new ApiError("Operador só pode fechar o próprio caixa.", 403);
      }
    }

    const closed = await closeCashSession({
      sessaoCaixaId: targetSessionId,
      usuarioFechamentoId: user.id,
      dinheiroInformadoCentavos: body.dinheiroInformadoCentavos,
      pixInformadoCentavos: body.pixInformadoCentavos,
      debitoInformadoCentavos: body.debitoInformadoCentavos,
      creditoInformadoCentavos: body.creditoInformadoCentavos,
      observacoesFechamento: body.observacoesFechamento,
    });
    return NextResponse.json({ session: closed });
  } catch (err) {
    return handleApiError(err);
  }
}
