import crypto from "crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  configuracoesLoja,
  itensTroca,
  itensVenda,
  movimentacoesEstoque,
  sessoesCaixa,
  trocas,
  valesTroca,
  variacoesProduto,
  vendas,
  type ExchangeItemCondition,
} from "@/db/schema";
import { ApiError } from "@/lib/http";
import { recordAuditLog } from "@/lib/audit";
import { verifyManagerPin } from "@/lib/pin";
import { calcCommissionCents } from "@/lib/money";

export interface ProcessExchangeInput {
  usuarioId: number;
  usuarioPerfil: "CASHIER" | "MANAGER" | "ADMIN";
  vendaOrigemId: number;
  destinoCredito: "VALE_TROCA" | "TROCA_IMEDIATA";
  observacoes?: string | null;
  autorizacaoPin?: { managerId: number; pin: string } | null;
  itens: Array<{
    itemVendaId: number;
    quantidade: number;
    estadoPeca: ExchangeItemCondition;
  }>;
}

export async function processExchange(input: ProcessExchangeInput) {
  if (input.itens.length === 0) {
    throw new ApiError("Selecione ao menos um item para devolução/troca.", 400);
  }

  return db.transaction(async (tx) => {
    const now = new Date();

    // 1. Exige sessão de caixa OPEN
    const [session] = await tx
      .select()
      .from(sessoesCaixa)
      .where(
        and(
          eq(sessoesCaixa.usuarioAberturaId, input.usuarioId),
          eq(sessoesCaixa.status, "OPEN")
        )
      );

    if (!session) {
      throw new ApiError("Abra uma sessão de caixa para processar trocas.", 400);
    }

    // 2. Validar venda original
    const [sale] = await tx
      .select()
      .from(vendas)
      .where(eq(vendas.id, input.vendaOrigemId))
      .for("update");

    if (!sale) {
      throw new ApiError("Venda original não encontrada.", 404);
    }
    if (sale.status !== "COMPLETED") {
      throw new ApiError("Não é possível realizar troca de uma venda cancelada.", 400);
    }

    const [config] = await tx
      .select()
      .from(configuracoesLoja)
      .where(eq(configuracoesLoja.id, 1));
    const prazoTrocaDias = Number(config?.prazoTrocaDias ?? 30);
    const validadeValeDias = Number(config?.validadeValeTrocaDias ?? 90);

    const diffMs = now.getTime() - new Date(sale.criadoEm).getTime();
    const diffDays = diffMs / (1000 * 60 * 60 * 24);
    const foraDoPrazo = diffDays > prazoTrocaDias;

    let autorizadoPorId: number | null = null;
    if (foraDoPrazo) {
      if (input.usuarioPerfil === "MANAGER" || input.usuarioPerfil === "ADMIN") {
        autorizadoPorId = input.usuarioId;
      } else {
        if (!input.autorizacaoPin) {
          throw new ApiError(
            `Venda ultrapassou o prazo de troca (${prazoTrocaDias} dias). Autorização via PIN de gerente/admin obrigatória.`,
            403
          );
        }
        const manager = await verifyManagerPin(
          input.autorizacaoPin.managerId,
          input.autorizacaoPin.pin
        );
        autorizadoPorId = manager.id;
      }
    }

    // 3. Travar itens_venda e variacoes_produto
    const itemIds = Array.from(new Set(input.itens.map((i) => i.itemVendaId))).sort(
      (a, b) => a - b
    );
    const lockedSaleItems = await tx
      .select()
      .from(itensVenda)
      .where(
        and(eq(itensVenda.vendaId, sale.id), inArray(itensVenda.id, itemIds))
      )
      .orderBy(asc(itensVenda.id))
      .for("update");
    const saleItemMap = new Map(lockedSaleItems.map((it) => [it.id, it]));

    const varIds = Array.from(
      new Set(lockedSaleItems.map((it) => it.variacaoId))
    ).sort((a, b) => a - b);
    const lockedVars = await tx
      .select()
      .from(variacoesProduto)
      .where(inArray(variacoesProduto.id, varIds))
      .orderBy(asc(variacoesProduto.id))
      .for("update");
    const varMap = new Map(lockedVars.map((v) => [v.id, v]));

    let creditoTotalCentavos = 0;
    const preparedExchangeItems: Array<{
      saleItem: typeof itensVenda.$inferSelect;
      variacao: typeof variacoesProduto.$inferSelect;
      quantidade: number;
      estadoPeca: ExchangeItemCondition;
      valorCreditoCentavos: number;
    }> = [];

    for (const reqItem of input.itens) {
      if (!Number.isInteger(reqItem.quantidade) || reqItem.quantidade <= 0) {
        throw new ApiError("Quantidade devolvida deve ser maior que zero.", 400);
      }
      const saleItem = saleItemMap.get(reqItem.itemVendaId);
      if (!saleItem) {
        throw new ApiError(`Item de venda #${reqItem.itemVendaId} não pertence à venda.`, 400);
      }
      const disponivel = saleItem.quantidade - saleItem.quantidadeTrocada;
      if (reqItem.quantidade > disponivel) {
        throw new ApiError(
          `Quantidade solicitada (${reqItem.quantidade}) excede o disponível para troca (${disponivel}).`,
          409
        );
      }

      // Crédito proporcional ao valor efetivamente pago pelo item (já considerando desconto do item e rateio global)
      const valorCreditoCentavos = Math.round(
        (saleItem.subtotalLiquidoCentavos * reqItem.quantidade) /
          saleItem.quantidade
      );
      creditoTotalCentavos += valorCreditoCentavos;

      preparedExchangeItems.push({
        saleItem,
        variacao: varMap.get(saleItem.variacaoId)!,
        quantidade: reqItem.quantidade,
        estadoPeca: reqItem.estadoPeca,
        valorCreditoCentavos,
      });
    }

    // Estorno proporcional de comissão do vendedor original
    const comissaoPctOriginal = Number(sale.comissaoPctAplicada ?? 0);
    const comissaoEstornadaCentavos = calcCommissionCents(
      creditoTotalCentavos,
      comissaoPctOriginal
    );

    // 4. Criar cabeçalho da troca
    const [trocaRes] = await tx.insert(trocas).values({
      sessaoCaixaId: session.id,
      vendaOrigemId: sale.id,
      novaVendaId: null,
      usuarioId: input.usuarioId,
      autorizadoPorId,
      creditoTotalCentavos,
      comissaoEstornadaCentavos,
      foraDoPrazo,
      observacoes: input.observacoes?.trim() || null,
      criadoEm: now,
    });
    const trocaId = trocaRes.insertId;

    // 5. Inserir itens_troca, atualizar quantidade_trocada e estoque/avaria
    for (const ex of preparedExchangeItems) {
      await tx.insert(itensTroca).values({
        trocaId,
        itemVendaId: ex.saleItem.id,
        variacaoId: ex.variacao.id,
        quantidade: ex.quantidade,
        estadoPeca: ex.estadoPeca,
        valorCreditoCentavos: ex.valorCreditoCentavos,
      });

      const novaQtdTrocada = ex.saleItem.quantidadeTrocada + ex.quantidade;
      ex.saleItem.quantidadeTrocada = novaQtdTrocada;
      await tx
        .update(itensVenda)
        .set({ quantidadeTrocada: novaQtdTrocada })
        .where(eq(itensVenda.id, ex.saleItem.id));

      const saldoAnterior = ex.variacao.estoqueAtual;
      if (ex.estadoPeca === "PERFECT") {
        const saldoPosterior = saldoAnterior + ex.quantidade;
        ex.variacao.estoqueAtual = saldoPosterior;
        await tx
          .update(variacoesProduto)
          .set({ estoqueAtual: saldoPosterior, atualizadoEm: now })
          .where(eq(variacoesProduto.id, ex.variacao.id));

        await tx.insert(movimentacoesEstoque).values({
          variacaoId: ex.variacao.id,
          usuarioId: input.usuarioId,
          tipo: "ENTRADA_TROCA",
          quantidade: ex.quantidade,
          saldoAnterior,
          saldoPosterior,
          referenciaOrigem: `TROCA-${trocaId}`,
          motivo: `Devolução venda #${sale.numeroVenda}`,
          criadoEm: now,
        });
      } else {
        // AVARIA_TROCA: não retorna ao estoque vendável (saldo_posterior = saldo_anterior)
        await tx.insert(movimentacoesEstoque).values({
          variacaoId: ex.variacao.id,
          usuarioId: input.usuarioId,
          tipo: "AVARIA_TROCA",
          quantidade: ex.quantidade,
          saldoAnterior,
          saldoPosterior: saldoAnterior,
          referenciaOrigem: `TROCA-${trocaId}`,
          motivo: `Avaria na troca da venda #${sale.numeroVenda}`,
          criadoEm: now,
        });
      }
    }

    // 6. Emitir Vale-Troca se destino = VALE_TROCA
    let valeTrocaCriado: {
      id: number;
      codigo: string;
      valorCentavos: number;
      expiraEm: Date;
    } | null = null;

    if (input.destinoCredito === "VALE_TROCA") {
      const codigo = `VT-${Date.now().toString(36).toUpperCase()}-${crypto
        .randomBytes(2)
        .toString("hex")
        .toUpperCase()}`;
      const expiraEm = new Date(
        now.getTime() + validadeValeDias * 24 * 60 * 60 * 1000
      );
      const [valeRes] = await tx.insert(valesTroca).values({
        codigo,
        trocaId,
        clienteId: sale.clienteId ?? null,
        valorInicialCentavos: creditoTotalCentavos,
        saldoAtualCentavos: creditoTotalCentavos,
        status: "ACTIVE",
        expiraEm,
        criadoEm: now,
      });
      valeTrocaCriado = {
        id: valeRes.insertId,
        codigo,
        valorCentavos: creditoTotalCentavos,
        expiraEm,
      };
    }

    if (foraDoPrazo) {
      await recordAuditLog(tx, {
        usuarioId: input.usuarioId,
        autorizadoPorId,
        acao: "TROCA_FORA_PRAZO",
        entidade: "trocas",
        entidadeId: trocaId,
        detalhes: {
          vendaOrigemId: sale.id,
          numeroVenda: sale.numeroVenda,
          creditoTotalCentavos,
          diasDecorridos: Math.floor(diffDays),
          prazoTrocaDias,
        },
      });
    }

    return {
      trocaId,
      creditoTotalCentavos,
      comissaoEstornadaCentavos,
      foraDoPrazo,
      valeTroca: valeTrocaCriado,
    };
  });
}
