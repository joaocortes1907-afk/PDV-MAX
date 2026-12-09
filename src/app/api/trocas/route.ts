import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireApiAuth } from "@/lib/http";
import { processExchange } from "@/services/trocas.service";

const exchangeSchema = z.object({
  vendaOrigemId: z.number().int().positive(),
  destinoCredito: z.enum(["VALE_TROCA", "TROCA_IMEDIATA"]),
  observacoes: z.string().optional().nullable(),
  autorizacaoPin: z
    .object({
      managerId: z.number().int().positive(),
      pin: z.string().regex(/^\d{4,6}$/),
    })
    .nullable()
    .optional(),
  itens: z
    .array(
      z.object({
        itemVendaId: z.number().int().positive(),
        quantidade: z.number().int().positive(),
        estadoPeca: z.enum(["PERFECT", "DEFECTIVE"]),
      })
    )
    .min(1),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiAuth();
    const body = exchangeSchema.parse(await request.json());
    const result = await processExchange({
      usuarioId: user.id,
      usuarioPerfil: user.perfil,
      vendaOrigemId: body.vendaOrigemId,
      destinoCredito: body.destinoCredito,
      observacoes: body.observacoes,
      autorizacaoPin: body.autorizacaoPin,
      itens: body.itens,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
