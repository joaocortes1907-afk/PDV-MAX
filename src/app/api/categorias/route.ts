import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { categorias } from "@/db/schema";
import { handleApiError, requireApiAuth } from "@/lib/http";

const createCatSchema = z.object({
  nome: z.string().min(2).max(100),
  descricao: z.string().max(255).optional().nullable(),
});

export async function GET() {
  try {
    await requireApiAuth();
    const list = await db
      .select()
      .from(categorias)
      .where(eq(categorias.ativo, true))
      .orderBy(asc(categorias.nome));
    return NextResponse.json({ categorias: list });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiAuth(["MANAGER", "ADMIN"]);
    const body = createCatSchema.parse(await request.json());
    const [res] = await db.insert(categorias).values({
      nome: body.nome.trim(),
      descricao: body.descricao?.trim() || null,
      ativo: true,
    });
    const [created] = await db
      .select()
      .from(categorias)
      .where(eq(categorias.id, res.insertId));
    return NextResponse.json({ categoria: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
