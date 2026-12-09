import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { configuracoesLoja } from "@/db/schema";
import { handleApiError, requireApiAuth } from "@/lib/http";

const updateConfigSchema = z.object({
  nomeLoja: z.string().min(2).max(150),
  documentoLoja: z.string().max(30).optional().nullable(),
  telefoneLoja: z.string().max(30).optional().nullable(),
  enderecoLoja: z.string().optional().nullable(),
  mensagemRecibo: z.string().max(255).optional().nullable(),
  limiteDescontoPct: z.number().min(0).max(100),
  prazoTrocaDias: z.number().int().min(1).max(365),
  validadeValeTrocaDias: z.number().int().min(1).max(730),
  comissaoPadraoPct: z.number().min(0).max(100),
  permitirEstoqueNegativo: z.boolean(),
});

export async function GET() {
  try {
    await requireApiAuth();
    const [config] = await db
      .select()
      .from(configuracoesLoja)
      .where(eq(configuracoesLoja.id, 1));
    return NextResponse.json({ config: config ?? null });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireApiAuth(["ADMIN"]);
    const body = updateConfigSchema.parse(await request.json());

    await db
      .update(configuracoesLoja)
      .set({
        nomeLoja: body.nomeLoja.trim(),
        documentoLoja: body.documentoLoja?.trim() || null,
        telefoneLoja: body.telefoneLoja?.trim() || null,
        enderecoLoja: body.enderecoLoja?.trim() || null,
        mensagemRecibo: body.mensagemRecibo?.trim() || null,
        limiteDescontoPct: body.limiteDescontoPct.toFixed(2),
        prazoTrocaDias: body.prazoTrocaDias,
        validadeValeTrocaDias: body.validadeValeTrocaDias,
        comissaoPadraoPct: body.comissaoPadraoPct.toFixed(2),
        permitirEstoqueNegativo: body.permitirEstoqueNegativo,
        atualizadoEm: new Date(),
      })
      .where(eq(configuracoesLoja.id, 1));

    const [updated] = await db
      .select()
      .from(configuracoesLoja)
      .where(eq(configuracoesLoja.id, 1));
    return NextResponse.json({ config: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
