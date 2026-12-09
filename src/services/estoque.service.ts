import { asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { movimentacoesEstoque, variacoesProduto } from "@/db/schema";
import { ApiError } from "@/lib/http";
import { recordAuditLog } from "@/lib/audit";

export async function recordStockEntry(params: {
  usuarioId: number;
  referenciaOrigem?: string | null;
  motivo?: string | null;
  itens: Array<{ variacaoId: number; quantidade: number }>;
}) {
  if (params.itens.length === 0) {
    throw new ApiError("Informe ao menos um item para entrada de estoque.", 400);
  }

  return db.transaction(async (tx) => {
    const ids = Array.from(new Set(params.itens.map((i) => i.variacaoId))).sort(
      (a, b) => a - b
    );
    const locked = await tx
      .select()
      .from(variacoesProduto)
      .where(inArray(variacoesProduto.id, ids))
      .orderBy(asc(variacoesProduto.id))
      .for("update");

    const map = new Map(locked.map((v) => [v.id, v]));
    const now = new Date();
    const results = [];

    for (const item of params.itens) {
      if (!Number.isInteger(item.quantidade) || item.quantidade <= 0) {
        throw new ApiError("Quantidade de entrada deve ser inteira positiva.", 400);
      }
      const variation = map.get(item.variacaoId);
      if (!variation) {
        throw new ApiError(`Variação #${item.variacaoId} não encontrada.`, 404);
      }
      const saldoAnterior = variation.estoqueAtual;
      const saldoPosterior = saldoAnterior + item.quantidade;
      variation.estoqueAtual = saldoPosterior;

      await tx
        .update(variacoesProduto)
        .set({ estoqueAtual: saldoPosterior, atualizadoEm: now })
        .where(eq(variacoesProduto.id, variation.id));

      await tx.insert(movimentacoesEstoque).values({
        variacaoId: variation.id,
        usuarioId: params.usuarioId,
        tipo: "ENTRADA_COMPRA",
        quantidade: item.quantidade,
        saldoAnterior,
        saldoPosterior,
        referenciaOrigem: params.referenciaOrigem?.trim() || null,
        motivo: params.motivo?.trim() || "Entrada de mercadoria",
        criadoEm: now,
      });

      results.push({ variacaoId: variation.id, saldoAnterior, saldoPosterior });
    }

    return results;
  });
}

export async function recordStockManualAdjustment(params: {
  usuarioId: number;
  variacaoId: number;
  quantidade: number;
  motivo: string;
}) {
  if (!Number.isInteger(params.quantidade) || params.quantidade === 0) {
    throw new ApiError("Quantidade de ajuste deve ser diferente de zero.", 400);
  }
  if (!params.motivo.trim()) {
    throw new ApiError("Motivo é obrigatório para ajuste manual de estoque.", 400);
  }

  return db.transaction(async (tx) => {
    const [variation] = await tx
      .select()
      .from(variacoesProduto)
      .where(eq(variacoesProduto.id, params.variacaoId))
      .for("update");

    if (!variation) {
      throw new ApiError("Variação não encontrada.", 404);
    }

    const saldoAnterior = variation.estoqueAtual;
    const saldoPosterior = saldoAnterior + params.quantidade;
    const now = new Date();

    await tx
      .update(variacoesProduto)
      .set({ estoqueAtual: saldoPosterior, atualizadoEm: now })
      .where(eq(variacoesProduto.id, variation.id));

    const [movRes] = await tx.insert(movimentacoesEstoque).values({
      variacaoId: variation.id,
      usuarioId: params.usuarioId,
      tipo: "AJUSTE_MANUAL",
      quantidade: params.quantidade,
      saldoAnterior,
      saldoPosterior,
      motivo: params.motivo.trim(),
      criadoEm: now,
    });

    await recordAuditLog(tx, {
      usuarioId: params.usuarioId,
      acao: "AJUSTE_ESTOQUE",
      entidade: "movimentacoes_estoque",
      entidadeId: movRes.insertId,
      detalhes: {
        variacaoId: variation.id,
        sku: variation.sku,
        quantidade: params.quantidade,
        saldoAnterior,
        saldoPosterior,
        motivo: params.motivo.trim(),
      },
    });

    return { variacaoId: variation.id, saldoAnterior, saldoPosterior };
  });
}
