import { NextResponse } from "next/server";
import { and, eq, inArray, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { handleApiError, requireApiAuth } from "@/lib/http";

export async function GET() {
  try {
    await requireApiAuth();
    const managers = await db
      .select({
        id: usuarios.id,
        nome: usuarios.nome,
        perfil: usuarios.perfil,
      })
      .from(usuarios)
      .where(
        and(
          eq(usuarios.ativo, true),
          inArray(usuarios.perfil, ["MANAGER", "ADMIN"]),
          isNotNull(usuarios.pinAutorizacaoHash)
        )
      );
    return NextResponse.json({ managers });
  } catch (err) {
    return handleApiError(err);
  }
}
