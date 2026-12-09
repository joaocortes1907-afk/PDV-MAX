import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { usuarios } from "@/db/schema";
import { ApiError, handleApiError, requireApiAuth } from "@/lib/http";
import { resetPinAttempts } from "@/lib/pin";

const patchUserSchema = z.object({
  ativo: z.boolean().optional(),
  novaSenha: z.string().min(6, "Senha deve ter no mínimo 6 caracteres").optional(),
  novoPin: z
    .string()
    .regex(/^\d{4,6}$/, "PIN deve ter 4 a 6 dígitos")
    .nullable()
    .optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const current = await requireApiAuth(["ADMIN"]);
    const { id } = await context.params;
    const userId = Number(id);
    if (!userId) throw new ApiError("ID de usuário inválido.", 400);

    const body = patchUserSchema.parse(await request.json());

    if (userId === current.id && body.ativo === false) {
      throw new ApiError("Você não pode desativar o próprio usuário.", 400);
    }

    const updates: Partial<typeof usuarios.$inferInsert> = {
      atualizadoEm: new Date(),
    };

    if (body.ativo !== undefined) {
      updates.ativo = body.ativo;
    }
    if (body.novaSenha) {
      updates.senhaHash = await bcrypt.hash(body.novaSenha, 10);
    }
    if (body.novoPin !== undefined) {
      updates.pinAutorizacaoHash = body.novoPin
        ? await bcrypt.hash(body.novoPin, 10)
        : null;
      resetPinAttempts(userId);
    }

    await db.update(usuarios).set(updates).where(eq(usuarios.id, userId));

    const [updated] = await db
      .select({
        id: usuarios.id,
        nome: usuarios.nome,
        email: usuarios.email,
        perfil: usuarios.perfil,
        ativo: usuarios.ativo,
        pinHash: usuarios.pinAutorizacaoHash,
      })
      .from(usuarios)
      .where(eq(usuarios.id, userId));

    if (!updated) throw new ApiError("Usuário não encontrado.", 404);

    return NextResponse.json({
      usuario: {
        id: updated.id,
        nome: updated.nome,
        email: updated.email,
        perfil: updated.perfil,
        ativo: updated.ativo,
        temPin: Boolean(updated.pinHash),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
