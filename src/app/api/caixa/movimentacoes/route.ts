import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, handleApiError, requireApiAuth } from "@/lib/http";
import {
  getActiveCashSession,
  recordCashMovement,
} from "@/services/caixa.service";

const moveSchema = z.object({
  tipo: z.enum(["SANGRIA", "REFORCO"]),
  valorCentavos: z.number().int().positive(),
  motivo: z.string().min(2, "Informe o motivo"),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiAuth();
    const body = moveSchema.parse(await request.json());
    const session = await getActiveCashSession(user.id);
    if (!session) {
      throw new ApiError("Nenhuma sessão de caixa aberta.", 400);
    }
    const movimento = await recordCashMovement({
      sessaoCaixaId: session.id,
      usuarioId: user.id,
      tipo: body.tipo,
      valorCentavos: body.valorCentavos,
      motivo: body.motivo,
    });
    return NextResponse.json({ movimento }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
