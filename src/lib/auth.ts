import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { UserRole } from "@/db/schema";

export const SESSION_COOKIE_NAME = "pdv_session";

export interface SessionUser {
  id: number;
  nome: string;
  email: string;
  perfil: UserRole;
}

const DEV_FALLBACK_SECRET = "dev-only-insecure-jwt-secret-do-not-use-in-production";

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "JWT_SECRET ausente ou muito curto (mín. 32 caracteres). Configure-o no arquivo .env."
      );
    }
    return new TextEncoder().encode(DEV_FALLBACK_SECRET);
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(user: SessionUser): Promise<string> {
  return new SignJWT({
    nome: user.nome,
    email: user.email,
    perfil: user.perfil,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(user.id))
    .setIssuedAt()
    .setExpirationTime("12h")
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionUser | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    const id = Number(payload.sub);
    if (!id || !payload.perfil || !payload.email || !payload.nome) return null;
    return {
      id,
      nome: String(payload.nome),
      email: String(payload.email),
      perfil: payload.perfil as UserRole,
    };
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export function hasRole(user: SessionUser, allowed: UserRole[]): boolean {
  return allowed.includes(user.perfil);
}
