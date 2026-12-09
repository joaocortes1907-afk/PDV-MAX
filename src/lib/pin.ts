import bcrypt from "bcryptjs";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { ApiError } from "./http";

const MAX_ATTEMPTS = 5;
const LOCK_DURATION_MS = 5 * 60 * 1000; // 5 minutos

interface AttemptRecord {
  count: number;
  lockedUntil: number;
}

const attemptsMap = new Map<number, AttemptRecord>();

export function resetPinAttempts(managerId: number) {
  attemptsMap.delete(managerId);
}

/**
 * Valida PIN de 4–6 dígitos de um usuário ativo com perfil MANAGER ou ADMIN,
 * aplicando rate limit após 5 tentativas inválidas consecutivas.
 */
export async function verifyManagerPin(
  managerId: number,
  pin: string
): Promise<{ id: number; nome: string; perfil: "MANAGER" | "ADMIN" }> {
  const now = Date.now();
  const record = attemptsMap.get(managerId);
  if (record && record.lockedUntil > now) {
    const remainingSec = Math.ceil((record.lockedUntil - now) / 1000);
    throw new ApiError(
      `Muitas tentativas inválidas de PIN. Aguarde ${remainingSec}s para tentar novamente.`,
      429
    );
  }

  if (!/^\d{4,6}$/.test(pin)) {
    throw new ApiError("O PIN deve conter de 4 a 6 dígitos numéricos.", 400);
  }

  const [manager] = await db
    .select()
    .from(usuarios)
    .where(
      and(
        eq(usuarios.id, managerId),
        eq(usuarios.ativo, true),
        inArray(usuarios.perfil, ["MANAGER", "ADMIN"])
      )
    );

  if (!manager || !manager.pinAutorizacaoHash) {
    throw new ApiError(
      "Gestor inválido, inativo ou sem PIN de autorização configurado.",
      403
    );
  }

  const valid = await bcrypt.compare(pin, manager.pinAutorizacaoHash);
  if (!valid) {
    const nextCount = (record?.count ?? 0) + 1;
    const lockedUntil = nextCount >= MAX_ATTEMPTS ? now + LOCK_DURATION_MS : 0;
    attemptsMap.set(managerId, { count: nextCount, lockedUntil });
    throw new ApiError(
      lockedUntil > 0
        ? "PIN inválido. Gestor bloqueado temporariamente por 5 minutos."
        : `PIN inválido (${nextCount}/${MAX_ATTEMPTS} tentativas).`,
      403
    );
  }

  attemptsMap.delete(managerId);
  return {
    id: manager.id,
    nome: manager.nome,
    perfil: manager.perfil as "MANAGER" | "ADMIN",
  };
}
