import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  movimentacoesCaixa,
  pagamentosVenda,
  sessoesCaixa,
  usuarios,
  vendas,
} from "@/db/schema";
import { ApiError } from "@/lib/http";
import { recordAuditLog } from "@/lib/audit";

export async function getActiveCashSession(userId: number) {
  const [session] = await db
    .select()
    .from(sessoesCaixa)
    .where(
      and(
        eq(sessoesCaixa.usuarioAberturaId, userId),
        eq(sessoesCaixa.status, "OPEN")
      )
    );
  return session ?? null;
}

export async function openCashSession(
  userId: number,
  fundoInicialCentavos: number
) {
  if (!Number.isInteger(fundoInicialCentavos) || fundoInicialCentavos < 0) {
    throw new ApiError("Fundo inicial deve ser um valor inteiro >= 0 em centavos.", 400);
  }

  const existing = await getActiveCashSession(userId);
  if (existing) {
    throw new ApiError("Você já possui uma sessão de caixa aberta.", 409);
  }

  const now = new Date();
  const [res] = await db.insert(sessoesCaixa).values({
    usuarioAberturaId: userId,
    status: "OPEN",
    fundoInicialCentavos,
    abertoEm: now,
  });

  const [created] = await db
    .select()
    .from(sessoesCaixa)
    .where(eq(sessoesCaixa.id, res.insertId));
  return created;
}

export async function recordCashMovement(params: {
  sessaoCaixaId: number;
  usuarioId: number;
  autorizadoPorId?: number | null;
  tipo: "SANGRIA" | "REFORCO";
  valorCentavos: number;
  motivo: string;
}) {
  if (!Number.isInteger(params.valorCentavos) || params.valorCentavos <= 0) {
    throw new ApiError("Valor da movimentação deve ser maior que zero.", 400);
  }
  if (!params.motivo.trim()) {
    throw new ApiError("Motivo é obrigatório.", 400);
  }

  return db.transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(sessoesCaixa)
      .where(eq(sessoesCaixa.id, params.sessaoCaixaId))
      .for("update");

    if (!session || session.status !== "OPEN") {
      throw new ApiError("Sessão de caixa não encontrada ou já fechada.", 400);
    }

    const now = new Date();
    const [res] = await tx.insert(movimentacoesCaixa).values({
      sessaoCaixaId: params.sessaoCaixaId,
      usuarioId: params.usuarioId,
      autorizadoPorId: params.autorizadoPorId ?? null,
      tipo: params.tipo,
      valorCentavos: params.valorCentavos,
      motivo: params.motivo.trim(),
      criadoEm: now,
    });

    await recordAuditLog(tx, {
      usuarioId: params.usuarioId,
      autorizadoPorId: params.autorizadoPorId,
      acao: params.tipo === "SANGRIA" ? "SANGRIA_CAIXA" : "REFORCO_CAIXA",
      entidade: "movimentacoes_caixa",
      entidadeId: res.insertId,
      detalhes: {
        sessaoCaixaId: params.sessaoCaixaId,
        valorCentavos: params.valorCentavos,
        motivo: params.motivo.trim(),
      },
    });

    const [created] = await tx
      .select()
      .from(movimentacoesCaixa)
      .where(eq(movimentacoesCaixa.id, res.insertId));
    return created;
  });
}

export async function closeCashSession(params: {
  sessaoCaixaId: number;
  usuarioFechamentoId: number;
  dinheiroInformadoCentavos: number;
  pixInformadoCentavos: number;
  debitoInformadoCentavos: number;
  creditoInformadoCentavos: number;
  observacoesFechamento?: string | null;
}) {
  return db.transaction(async (tx) => {
    const [session] = await tx
      .select()
      .from(sessoesCaixa)
      .where(eq(sessoesCaixa.id, params.sessaoCaixaId))
      .for("update");

    if (!session) {
      throw new ApiError("Sessão de caixa não encontrada.", 404);
    }
    if (session.status !== "OPEN") {
      throw new ApiError("Esta sessão de caixa já está fechada.", 400);
    }

    // Consolidar pagamentos de vendas COMPLETED desta sessão
    const completedSales = await tx
      .select({ id: vendas.id })
      .from(vendas)
      .where(
        and(
          eq(vendas.sessaoCaixaId, session.id),
          eq(vendas.status, "COMPLETED")
        )
      );

    let cashSales = 0;
    let pixSales = 0;
    let debitSales = 0;
    let creditSales = 0;
    let voucherSales = 0;

    if (completedSales.length > 0) {
      const saleIds = completedSales.map((s) => s.id);
      const payments = await tx
        .select({
          metodo: pagamentosVenda.metodo,
          total: sql<number>`COALESCE(SUM(${pagamentosVenda.valorCentavos}), 0)`,
        })
        .from(pagamentosVenda)
        .where(inArray(pagamentosVenda.vendaId, saleIds))
        .groupBy(pagamentosVenda.metodo);

      for (const p of payments) {
        const val = Number(p.total || 0);
        if (p.metodo === "CASH") cashSales += val;
        else if (p.metodo === "PIX") pixSales += val;
        else if (p.metodo === "DEBIT_CARD") debitSales += val;
        else if (p.metodo === "CREDIT_CARD") creditSales += val;
        else if (p.metodo === "STORE_CREDIT" || p.metodo === "EXCHANGE_CREDIT") {
          voucherSales += val;
        }
      }
    }

    // Consolidar movimentações (REFORCO, SANGRIA, ESTORNO_CANCELAMENTO)
    const moves = await tx
      .select({
        tipo: movimentacoesCaixa.tipo,
        total: sql<number>`COALESCE(SUM(${movimentacoesCaixa.valorCentavos}), 0)`,
      })
      .from(movimentacoesCaixa)
      .where(eq(movimentacoesCaixa.sessaoCaixaId, session.id))
      .groupBy(movimentacoesCaixa.tipo);

    let reforcos = 0;
    let sangrias = 0;
    let estornosCash = 0;
    for (const m of moves) {
      const val = Number(m.total || 0);
      if (m.tipo === "REFORCO") reforcos += val;
      else if (m.tipo === "SANGRIA") sangrias += val;
      else if (m.tipo === "ESTORNO_CANCELAMENTO") estornosCash += val;
    }

    // Convenção: pagamentos_venda.valor_centavos (CASH) já é líquido (recebido - troco)
    const dinheiroEsperado =
      Number(session.fundoInicialCentavos) +
      cashSales +
      reforcos -
      sangrias -
      estornosCash;

    const totalEsperado = dinheiroEsperado + pixSales + debitSales + creditSales;
    const totalInformado =
      params.dinheiroInformadoCentavos +
      params.pixInformadoCentavos +
      params.debitoInformadoCentavos +
      params.creditoInformadoCentavos;

    const quebraCaixa = totalInformado - totalEsperado;
    const now = new Date();

    await tx
      .update(sessoesCaixa)
      .set({
        usuarioFechamentoId: params.usuarioFechamentoId,
        status: "CLOSED",
        dinheiroEsperadoCentavos: dinheiroEsperado,
        dinheiroInformadoCentavos: params.dinheiroInformadoCentavos,
        pixEsperadoCentavos: pixSales,
        pixInformadoCentavos: params.pixInformadoCentavos,
        debitoEsperadoCentavos: debitSales,
        debitoInformadoCentavos: params.debitoInformadoCentavos,
        creditoEsperadoCentavos: creditSales,
        creditoInformadoCentavos: params.creditoInformadoCentavos,
        valeTrocaTotalCentavos: voucherSales,
        quebraCaixaCentavos: quebraCaixa,
        observacoesFechamento: params.observacoesFechamento ?? null,
        fechadoEm: now,
      })
      .where(eq(sessoesCaixa.id, session.id));

    await recordAuditLog(tx, {
      usuarioId: params.usuarioFechamentoId,
      acao: "FECHAMENTO_CAIXA",
      entidade: "sessoes_caixa",
      entidadeId: session.id,
      detalhes: {
        dinheiroEsperado,
        dinheiroInformado: params.dinheiroInformadoCentavos,
        pixEsperado: pixSales,
        pixInformado: params.pixInformadoCentavos,
        debitoEsperado: debitSales,
        debitoInformado: params.debitoInformadoCentavos,
        creditoEsperado: creditSales,
        creditoInformado: params.creditoInformadoCentavos,
        valeTrocaTotal: voucherSales,
        quebraCaixa,
      },
    });

    const [closed] = await tx
      .select()
      .from(sessoesCaixa)
      .where(eq(sessoesCaixa.id, session.id));
    return closed;
  });
}

export async function listCashSessions(limit = 50) {
  return db
    .select({
      id: sessoesCaixa.id,
      status: sessoesCaixa.status,
      fundoInicialCentavos: sessoesCaixa.fundoInicialCentavos,
      dinheiroEsperadoCentavos: sessoesCaixa.dinheiroEsperadoCentavos,
      dinheiroInformadoCentavos: sessoesCaixa.dinheiroInformadoCentavos,
      pixEsperadoCentavos: sessoesCaixa.pixEsperadoCentavos,
      pixInformadoCentavos: sessoesCaixa.pixInformadoCentavos,
      debitoEsperadoCentavos: sessoesCaixa.debitoEsperadoCentavos,
      debitoInformadoCentavos: sessoesCaixa.debitoInformadoCentavos,
      creditoEsperadoCentavos: sessoesCaixa.creditoEsperadoCentavos,
      creditoInformadoCentavos: sessoesCaixa.creditoInformadoCentavos,
      valeTrocaTotalCentavos: sessoesCaixa.valeTrocaTotalCentavos,
      quebraCaixaCentavos: sessoesCaixa.quebraCaixaCentavos,
      observacoesFechamento: sessoesCaixa.observacoesFechamento,
      abertoEm: sessoesCaixa.abertoEm,
      fechadoEm: sessoesCaixa.fechadoEm,
      usuarioAberturaId: sessoesCaixa.usuarioAberturaId,
      operadorNome: usuarios.nome,
    })
    .from(sessoesCaixa)
    .innerJoin(usuarios, eq(sessoesCaixa.usuarioAberturaId, usuarios.id))
    .orderBy(desc(sessoesCaixa.abertoEm))
    .limit(limit);
}
