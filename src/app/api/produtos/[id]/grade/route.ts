import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  movimentacoesEstoque,
  produtos,
  variacoesProduto,
} from "@/db/schema";
import { ApiError, handleApiError, requireApiAuth } from "@/lib/http";
import {
  generateColorCode,
  generateInternalEan13,
  generateSku,
} from "@/lib/money";

const gradeSchema = z.object({
  variacoes: z
    .array(
      z.object({
        cor: z.string().min(1).max(60),
        siglaCor: z.string().min(1).max(10).optional(),
        tamanho: z.string().min(1).max(20),
        sku: z.string().max(80).optional(),
        codigoBarras: z.string().max(60).optional().nullable(),
        precoCustoCentavos: z.number().int().min(0).default(0),
        precoVendaCentavos: z.number().int().positive(),
        estoqueInicial: z.number().int().min(0).default(0),
        estoqueMinimo: z.number().int().min(0).default(2),
      })
    )
    .min(1),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireApiAuth(["MANAGER", "ADMIN"]);
    const { id } = await context.params;
    const produtoId = Number(id);
    if (!produtoId) throw new ApiError("ID de produto inválido.", 400);

    const body = gradeSchema.parse(await request.json());

    const created = await db.transaction(async (tx) => {
      const [prod] = await tx
        .select()
        .from(produtos)
        .where(eq(produtos.id, produtoId));
      if (!prod) throw new ApiError("Produto pai não encontrado.", 404);

      const now = new Date();
      const inserted = [];

      for (let idx = 0; idx < body.variacoes.length; idx++) {
        const v = body.variacoes[idx];
        const sigla = (v.siglaCor?.trim() || generateColorCode(v.cor)).toUpperCase();
        const sku = (v.sku?.trim() || generateSku(produtoId, sigla, v.tamanho)).toUpperCase();
        const codigoBarras =
          v.codigoBarras?.trim() ||
          generateInternalEan13(produtoId * 10000 + (Date.now() % 9000) + idx);

        const [res] = await tx.insert(variacoesProduto).values({
          produtoId,
          cor: v.cor.trim(),
          siglaCor: sigla,
          tamanho: v.tamanho.trim().toUpperCase(),
          sku,
          codigoBarras,
          precoCustoCentavos: v.precoCustoCentavos,
          precoVendaCentavos: v.precoVendaCentavos,
          estoqueAtual: v.estoqueInicial,
          estoqueMinimo: v.estoqueMinimo,
          ativo: true,
          criadoEm: now,
          atualizadoEm: now,
        });

        if (v.estoqueInicial > 0) {
          await tx.insert(movimentacoesEstoque).values({
            variacaoId: res.insertId,
            usuarioId: user.id,
            tipo: "ENTRADA_COMPRA",
            quantidade: v.estoqueInicial,
            saldoAnterior: 0,
            saldoPosterior: v.estoqueInicial,
            referenciaOrigem: `GRADE-PROD-${produtoId}`,
            motivo: "Estoque inicial no cadastro de grade",
            criadoEm: now,
          });
        }

        inserted.push({ id: res.insertId, sku, codigoBarras });
      }

      return inserted;
    });

    return NextResponse.json({ variacoes: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
