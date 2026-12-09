import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, requireApiAuth } from "@/lib/http";
import { recordStockManualAdjustment } from "@/services/estoque.service";

const adjustSchema = z.object({
  variacaoId: z.number().int().positive(),
  quantidade: z.number().int().refine((n) => n !== 0, "Deve ser diferente de zero"),
  motivo: z.string().min(3, "Informe o motivo do ajuste"),
});

export async function POST(request: Request) {
  try {
    const user = await requireApiAuth(["MANAGER", "ADMIN"]);
    const body = adjustSchema.parse(await request.json());
    const result = await recordStockManualAdjustment({
      usuarioId: user.id,
      variacaoId: body.variacaoId,
      quantidade: body.quantidade,
      motivo: body.motivo,
    });
    return NextResponse.json({ result });
  } catch (err) {
    return handleApiError(err);
  }
}
