import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { clientes, valesTroca } from "@/db/schema";
import { ApiError, handleApiError, requireApiAuth } from "@/lib/http";

export async function GET(
  _request: Request,
  context: { params: Promise<{ codigo: string }> }
) {
  try {
    await requireApiAuth();
    const { codigo } = await context.params;
    const normalized = codigo.trim().toUpperCase();

    const [vale] = await db
      .select({
        id: valesTroca.id,
        codigo: valesTroca.codigo,
        valorInicialCentavos: valesTroca.valorInicialCentavos,
        saldoAtualCentavos: valesTroca.saldoAtualCentavos,
        status: valesTroca.status,
        expiraEm: valesTroca.expiraEm,
        clienteNome: clientes.nome,
      })
      .from(valesTroca)
      .leftJoin(clientes, eq(valesTroca.clienteId, clientes.id))
      .where(eq(valesTroca.codigo, normalized));

    if (!vale) {
      throw new ApiError("Vale-Troca não encontrado.", 404);
    }

    const expirado = new Date(vale.expiraEm) <= new Date();
    const utilizavel =
      vale.status === "ACTIVE" && !expirado && vale.saldoAtualCentavos > 0;

    return NextResponse.json({ vale, expirado, utilizavel });
  } catch (err) {
    return handleApiError(err);
  }
}
