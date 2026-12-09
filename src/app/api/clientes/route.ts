import { NextResponse } from "next/server";
import { and, asc, eq, like, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { clientes } from "@/db/schema";
import { handleApiError, requireApiAuth } from "@/lib/http";

const createClienteSchema = z.object({
  nome: z.string().min(2).max(150),
  telefone: z.string().max(30).optional().nullable(),
  cpf: z.string().max(14).optional().nullable(),
  dataNascimento: z.string().optional().nullable(),
  observacoes: z.string().optional().nullable(),
});

export async function GET(request: Request) {
  try {
    await requireApiAuth();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || "").trim();

    const conditions = [eq(clientes.ativo, true)];
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          like(clientes.nome, pattern),
          like(clientes.cpf, pattern),
          like(clientes.telefone, pattern)
        )!
      );
    }

    const list = await db
      .select()
      .from(clientes)
      .where(and(...conditions))
      .orderBy(asc(clientes.nome))
      .limit(50);

    return NextResponse.json({ clientes: list });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiAuth();
    const body = createClienteSchema.parse(await request.json());
    const now = new Date();
    const [res] = await db.insert(clientes).values({
      nome: body.nome.trim(),
      telefone: body.telefone?.trim() || null,
      cpf: body.cpf?.trim() || null,
      dataNascimento: body.dataNascimento || null,
      observacoes: body.observacoes?.trim() || null,
      ativo: true,
      criadoEm: now,
      atualizadoEm: now,
    });
    const [created] = await db
      .select()
      .from(clientes)
      .where(eq(clientes.id, res.insertId));
    return NextResponse.json({ cliente: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
