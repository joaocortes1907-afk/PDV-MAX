import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { handleApiError, requireApiAuth } from "@/lib/http";

const createUserSchema = z.object({
  nome: z.string().min(2).max(120),
  email: z.string().email().max(150),
  senha: z.string().min(6, "Senha deve ter no mínimo 6 caracteres"),
  pin: z
    .string()
    .regex(/^\d{4,6}$/, "PIN deve ter 4 a 6 dígitos")
    .optional()
    .nullable(),
  perfil: z.enum(["CASHIER", "MANAGER", "ADMIN"]),
});

export async function GET() {
  try {
    await requireApiAuth(["ADMIN"]);
    const list = await db
      .select({
        id: usuarios.id,
        nome: usuarios.nome,
        email: usuarios.email,
        perfil: usuarios.perfil,
        ativo: usuarios.ativo,
        temPin: usuarios.pinAutorizacaoHash,
        criadoEm: usuarios.criadoEm,
      })
      .from(usuarios)
      .orderBy(asc(usuarios.nome));

    return NextResponse.json({
      usuarios: list.map((u) => ({
        id: u.id,
        nome: u.nome,
        email: u.email,
        perfil: u.perfil,
        ativo: u.ativo,
        temPin: Boolean(u.temPin),
        criadoEm: u.criadoEm,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiAuth(["ADMIN"]);
    const body = createUserSchema.parse(await request.json());
    const now = new Date();
    const senhaHash = await bcrypt.hash(body.senha, 10);
    const pinAutorizacaoHash = body.pin
      ? await bcrypt.hash(body.pin, 10)
      : null;

    const [res] = await db.insert(usuarios).values({
      nome: body.nome.trim(),
      email: body.email.trim().toLowerCase(),
      senhaHash,
      pinAutorizacaoHash,
      perfil: body.perfil,
      ativo: true,
      criadoEm: now,
      atualizadoEm: now,
    });

    const [created] = await db
      .select({
        id: usuarios.id,
        nome: usuarios.nome,
        email: usuarios.email,
        perfil: usuarios.perfil,
        ativo: usuarios.ativo,
      })
      .from(usuarios)
      .where(eq(usuarios.id, res.insertId));

    return NextResponse.json({ usuario: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
