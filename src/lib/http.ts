import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getSessionUser, hasRole, type SessionUser } from "./auth";
import type { UserRole } from "@/db/schema";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function requireApiAuth(
  allowedRoles?: UserRole[]
): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new ApiError("Não autenticado.", 401);
  }
  if (allowedRoles && !hasRole(user, allowedRoles)) {
    throw new ApiError("Permissão insuficiente para esta operação.", 403);
  }
  return user;
}

export function handleApiError(err: unknown) {
  if (err instanceof ApiError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof ZodError) {
    const first = err.issues[0];
    return NextResponse.json(
      {
        error: first
          ? `${first.path.map(String).join(".")}: ${first.message}`
          : "Dados inválidos.",
        details: err.issues,
      },
      { status: 400 }
    );
  }

  // Erros de duplicidade MySQL (ER_DUP_ENTRY = 1062)
  const mysqlErr = err as { code?: string; errno?: number; cause?: { code?: string; errno?: number } };
  const code = mysqlErr?.code || mysqlErr?.cause?.code;
  const errno = mysqlErr?.errno || mysqlErr?.cause?.errno;
  if (code === "ER_DUP_ENTRY" || errno === 1062) {
    return NextResponse.json(
      { error: "Registro duplicado: já existe um cadastro com este valor único." },
      { status: 409 }
    );
  }

  console.error("[API Error]", err);
  return NextResponse.json(
    { error: "Erro interno no servidor." },
    { status: 500 }
  );
}
