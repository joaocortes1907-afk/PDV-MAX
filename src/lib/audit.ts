import type { DbClient, DbTransaction } from "@/db";
import { logsAuditoria } from "@/db/schema";

export async function recordAuditLog(
  executor: DbClient | DbTransaction,
  params: {
    usuarioId: number;
    autorizadoPorId?: number | null;
    acao: string;
    entidade: string;
    entidadeId?: string | number | null;
    detalhes?: Record<string, unknown> | null;
  }
) {
  await executor.insert(logsAuditoria).values({
    usuarioId: params.usuarioId,
    autorizadoPorId: params.autorizadoPorId ?? null,
    acao: params.acao,
    entidade: params.entidade,
    entidadeId:
      params.entidadeId !== undefined && params.entidadeId !== null
        ? String(params.entidadeId)
        : null,
    detalhesJson: params.detalhes ?? null,
    criadoEm: new Date(),
  });
}
