import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import { ApiError, handleApiError } from "@/lib/http";

const loginSchema = z.object({
  email: z.string().email("E-mail inválido"),
  senha: z.string().min(1, "Informe a senha"),
});

export async function POST(request: Request) {
  try {
    const body = loginSchema.parse(await request.json());

    const [user] = await db
      .select()
      .from(usuarios)
      .where(and(eq(usuarios.email, body.email.trim().toLowerCase()), eq(usuarios.ativo, true)));

    if (!user) {
      throw new ApiError("E-mail ou senha inválidos.", 401);
    }

    const ok = await bcrypt.compare(body.senha, user.senhaHash);
    if (!ok) {
      throw new ApiError("E-mail ou senha inválidos.", 401);
    }

    const sessionUser = {
      id: user.id,
      nome: user.nome,
      email: user.email,
      perfil: user.perfil,
    };

    const token = await signSessionToken(sessionUser);
    const response = NextResponse.json({ user: sessionUser });
    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    });
    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
