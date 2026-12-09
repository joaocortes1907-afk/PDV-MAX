import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, handleApiError, requireApiAuth } from "@/lib/http";
import { cancelSale } from "@/services/vendas.service";

const cancelSchema = z.object({
  motivo: z.string().min(3, "Informe o motivo do cancelamento"),
  autorizacaoPin: z
    .object({
      managerId: z.number().int().positive(),
      pin: z.string().regex(/^\d{4,6}$/),
    })
    .nullable()
    .optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiAuth();
    const { id } = await context.params;
    const vendaId = Number(id);
    if (!vendaId) throw new ApiError("ID de venda inválido.", 400);

    const body = cancelSchema.parse(await request.json());
    const result = await cancelSale({
      vendaId,
      usuarioId: user.id,
      usuarioPerfil: user.perfil,
      motivo: body.motivo,
      autorizacaoPin: body.autorizacaoPin,
    });
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
