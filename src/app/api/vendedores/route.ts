import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { vendedores } from "@/db/schema";
import { handleApiError, requireApiAuth } from "@/lib/http";

const createVendedorSchema = z.object({
  nome: z.string().min(2).max(120),
  apelidoCodigo: z.string().max(30).optional().nullable(),
  comissaoPct: z.number().min(0).max(100).optional().nullable(),
});

export async function GET() {
  try {
    await requireApiAuth();
    const list = await db
      .select()
      .from(vendedores)
      .where(eq(vendedores.ativo, true))
      .orderBy(asc(vendedores.nome));
    return NextResponse.json({ vendedores: list });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiAuth(["MANAGER", "ADMIN"]);
    const body = createVendedorSchema.parse(await request.json());
    const [res] = await db.insert(vendedores).values({
      nome: body.nome.trim(),
      apelidoCodigo: body.apelidoCodigo?.trim().toUpperCase() || null,
      comissaoPct:
        body.comissaoPct !== undefined && body.comissaoPct !== null
          ? body.comissaoPct.toFixed(2)
          : null,
      ativo: true,
      criadoEm: new Date(),
    });
    const [created] = await db
      .select()
      .from(vendedores)
      .where(eq(vendedores.id, res.insertId));
    return NextResponse.json({ vendedor: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
