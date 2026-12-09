import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireApiAuth } from "@/lib/http";
import { recordStockEntry } from "@/services/estoque.service";

const entrySchema = z.object({
  referenciaOrigem: z.string().max(100).optional().nullable(),
  motivo: z.string().max(255).optional().nullable(),
  itens: z
    .array(
      z.object({
        variacaoId: z.number().int().positive(),
        quantidade: z.number().int().positive(),
      })
    )
    .min(1),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiAuth(["MANAGER", "ADMIN"]);
    const body = entrySchema.parse(await request.json());
    const results = await recordStockEntry({
      usuarioId: user.id,
      referenciaOrigem: body.referenciaOrigem,
      motivo: body.motivo,
      itens: body.itens,
    });
    return NextResponse.json({ results }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
