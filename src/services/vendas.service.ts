import crypto from "crypto";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import {
  configuracoesLoja,
  itensVenda,
  movimentacoesCaixa,
  movimentacoesEstoque,
  pagamentosVenda,
  sessoesCaixa,
  trocas,
  valesTroca,
  variacoesProduto,
  vendas,
  vendedores,
  type PaymentMethod,
} from "@/db/schema";
import { ApiError } from "@/lib/http";
import { recordAuditLog } from "@/lib/audit";
import { verifyManagerPin } from "@/lib/pin";
import {
  allocateGlobalDiscount,
  calcCommissionCents,
  calcDiscountPct,
} from "@/lib/money";

export interface CreateSaleInput {
  usuarioId: number;
  usuarioPerfil: "CASHIER" | "MANAGER" | "ADMIN";
  vendedorId?: number | null;
  clienteId?: number | null;
  descontoTotalCentavos: number;
  autorizacaoPin?: { managerId: number; pin: string } | null;
  trocaImediataId?: number | null;
  clientSaleId?: string | null;
  criadoEmOffline?: string | null;
  itens: Array<{
    variacaoId: number;
    quantidade: number;
    descontoItemCentavos: number;
  }>;
  pagamentos: Array<{
    metodo: PaymentMethod;
    valorCentavos: number;
    valorRecebidoCentavos?: number | null;
    bandeira?: string | null;
    parcelas?: number;
    valeTrocaCodigo?: string | null;
  }>;
}

export async function createSale(input: CreateSaleInput) {
  if (input.itens.length === 0) {
    throw new ApiError("O carrinho está vazio.", 400);
  }

  return db.transaction(async (tx) => {
    // 0. Idempotência para vendas sincronizadas do modo offline
    if (input.clientSaleId) {
      const [existing] = await tx
        .select()
        .from(vendas)
        .where(eq(vendas.clientSaleId, input.clientSaleId));
      if (existing) {
        return {
          vendaId: existing.id,
          numeroVenda: existing.numeroVenda,
          totalLiquidoCentavos: existing.totalLiquidoCentavos,
          trocoCentavos: existing.trocoCentavos,
          excessExchangeVoucher: null,
          alreadySynced: true,
        };
      }
    }

    const parsedOfflineDate = input.criadoEmOffline
      ? new Date(input.criadoEmOffline)
      : null;
    const now =
      parsedOfflineDate && !Number.isNaN(parsedOfflineDate.getTime())
        ? parsedOfflineDate
        : new Date();
    const isOfflineSync = Boolean(input.clientSaleId);

    // 1. Verificar sessão de caixa OPEN do operador
    const [session] = await tx
      .select()
      .from(sessoesCaixa)
      .where(
        and(
          eq(sessoesCaixa.usuarioAberturaId, input.usuarioId),
          eq(sessoesCaixa.status, "OPEN")
        )
      )
      .for("update");

    if (!session) {
      throw new ApiError(
        "Você precisa abrir uma sessão de caixa antes de realizar vendas.",
        400
      );
    }

    // 2. Carregar configurações da loja
    const [config] = await tx
      .select()
      .from(configuracoesLoja)
      .where(eq(configuracoesLoja.id, 1));
    const limiteDescontoPct = Number(config?.limiteDescontoPct ?? 10);
    const permitirEstoqueNegativo = Boolean(config?.permitirEstoqueNegativo);
    const comissaoPadraoPct = Number(config?.comissaoPadraoPct ?? 3);
    const validadeValeDias = Number(config?.validadeValeTrocaDias ?? 90);

    // 3. Travar variações em ordem crescente de ID (evita deadlock)
    const uniqueVarIds = Array.from(
      new Set(input.itens.map((i) => i.variacaoId))
    ).sort((a, b) => a - b);

    const lockedVars = await tx
      .select()
      .from(variacoesProduto)
      .where(inArray(variacoesProduto.id, uniqueVarIds))
      .orderBy(asc(variacoesProduto.id))
      .for("update");

    const varMap = new Map(lockedVars.map((v) => [v.id, v]));

    // Validar estoque agregado por variação
    const requestedQtyByVar = new Map<number, number>();
    for (const item of input.itens) {
      if (!Number.isInteger(item.quantidade) || item.quantidade <= 0) {
        throw new ApiError("Quantidade do item deve ser maior que zero.", 400);
      }
      const v = varMap.get(item.variacaoId);
      if (!v || !v.ativo) {
        throw new ApiError(`Variação #${item.variacaoId} inativa ou inexistente.`, 404);
      }
      requestedQtyByVar.set(
        v.id,
        (requestedQtyByVar.get(v.id) ?? 0) + item.quantidade
      );
    }

    if (!permitirEstoqueNegativo && !isOfflineSync) {
      for (const [varId, qty] of requestedQtyByVar.entries()) {
        const v = varMap.get(varId)!;
        if (v.estoqueAtual < qty) {
          throw new ApiError(
            `Estoque insuficiente para SKU ${v.sku} (disponível: ${v.estoqueAtual}, solicitado: ${qty}).`,
            409
          );
        }
      }
    }

    // 4. Calcular subtotais, descontos e rateio proporcional
    let subtotalCentavos = 0;
    let descontoItensCentavos = 0;
    const preparedItems = input.itens.map((item) => {
      const v = varMap.get(item.variacaoId)!;
      const lineGross = v.precoVendaCentavos * item.quantidade;
      const itemDisc = Math.max(0, Math.trunc(item.descontoItemCentavos));
      if (itemDisc > lineGross) {
        throw new ApiError(
          `Desconto do item SKU ${v.sku} excede o valor do item.`,
          400
        );
      }
      subtotalCentavos += lineGross;
      descontoItensCentavos += itemDisc;
      return {
        variacao: v,
        quantidade: item.quantidade,
        lineGross,
        descontoItemCentavos: itemDisc,
        subtotalAfterItemDiscountCents: lineGross - itemDisc,
      };
    });

    const baseAfterItemDiscounts = subtotalCentavos - descontoItensCentavos;
    const descontoTotalCentavos = Math.max(
      0,
      Math.trunc(input.descontoTotalCentavos)
    );
    if (descontoTotalCentavos > baseAfterItemDiscounts) {
      throw new ApiError("Desconto total excede o valor da venda.", 400);
    }

    const totalDescontos = descontoItensCentavos + descontoTotalCentavos;
    const totalLiquidoCentavos = subtotalCentavos - totalDescontos;
    const discountPct = calcDiscountPct(subtotalCentavos, totalDescontos);

    // 5. Autorização via PIN se desconto ultrapassar limite
    let autorizadoPorId: number | null = null;
    if (discountPct > limiteDescontoPct) {
      if (input.usuarioPerfil === "MANAGER" || input.usuarioPerfil === "ADMIN") {
        autorizadoPorId = input.usuarioId;
      } else {
        if (!input.autorizacaoPin) {
          throw new ApiError(
            `Desconto de ${discountPct}% excede o limite de ${limiteDescontoPct}%. Autorização de gerente/admin via PIN obrigatória.`,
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

    const rateios = allocateGlobalDiscount(preparedItems, descontoTotalCentavos);

    // 6. Validar pagamentos (e troca imediata / vale-troca)
    let trocaImediataRecord: typeof trocas.$inferSelect | null = null;
    let excessExchangeVoucher: { codigo: string; valorCentavos: number } | null = null;

    if (input.trocaImediataId) {
      const [t] = await tx
        .select()
        .from(trocas)
        .where(eq(trocas.id, input.trocaImediataId))
        .for("update");
      if (!t || t.novaVendaId !== null) {
        throw new ApiError("Troca imediata inválida ou já vinculada a outra venda.", 400);
      }
      // Garantir que esta troca não gerou Vale-Troca (evita gasto duplo de crédito)
      const existingVoucher = await tx
        .select({ id: valesTroca.id })
        .from(valesTroca)
        .where(eq(valesTroca.trocaId, t.id))
        .limit(1);
      if (existingVoucher.length > 0) {
        throw new ApiError(
          "Esta troca já emitiu um Vale-Troca. Utilize o código do vale como forma de pagamento (STORE_CREDIT).",
          409
        );
      }
      trocaImediataRecord = t;
    }

    let somaPagamentos = 0;
    let creditoTrocaCentavos = 0;
    let trocoCentavos = 0;
    let baseComissaoCentavos = 0;

    const resolvedPayments: Array<{
      metodo: PaymentMethod;
      valorCentavos: number;
      valorRecebidoCentavos: number | null;
      bandeira: string | null;
      parcelas: number;
      valeTrocaId: number | null;
    }> = [];

    for (const p of input.pagamentos) {
      if (!Number.isInteger(p.valorCentavos) || p.valorCentavos < 0) {
        throw new ApiError("Valor de pagamento inválido.", 400);
      }
      if (p.valorCentavos === 0 && totalLiquidoCentavos > 0) continue;

      let valeTrocaId: number | null = null;
      let valorRecebido: number | null = null;

      if (p.metodo === "CASH") {
        valorRecebido = p.valorRecebidoCentavos ?? p.valorCentavos;
        if (valorRecebido < p.valorCentavos) {
          throw new ApiError("Valor recebido em dinheiro menor que o valor pago.", 400);
        }
        trocoCentavos += valorRecebido - p.valorCentavos;
        baseComissaoCentavos += p.valorCentavos;
      } else if (
        p.metodo === "PIX" ||
        p.metodo === "DEBIT_CARD" ||
        p.metodo === "CREDIT_CARD"
      ) {
        baseComissaoCentavos += p.valorCentavos;
      } else if (p.metodo === "STORE_CREDIT") {
        if (!p.valeTrocaCodigo) {
          throw new ApiError("Informe o código do Vale-Troca.", 400);
        }
        const [vale] = await tx
          .select()
          .from(valesTroca)
          .where(eq(valesTroca.codigo, p.valeTrocaCodigo.trim().toUpperCase()))
          .for("update");

        if (!vale) {
          throw new ApiError(`Vale-Troca ${p.valeTrocaCodigo} não encontrado.`, 404);
        }
        if (vale.status !== "ACTIVE" || new Date(vale.expiraEm) <= now) {
          throw new ApiError(`Vale-Troca ${vale.codigo} inativo ou expirado.`, 400);
        }
        if (vale.saldoAtualCentavos < p.valorCentavos) {
          throw new ApiError(
            `Saldo insuficiente no Vale-Troca ${vale.codigo} (disponível: ${vale.saldoAtualCentavos} centavos).`,
            400
          );
        }

        const novoSaldo = vale.saldoAtualCentavos - p.valorCentavos;
        await tx
          .update(valesTroca)
          .set({
            saldoAtualCentavos: novoSaldo,
            status: novoSaldo === 0 ? "USED" : "ACTIVE",
          })
          .where(eq(valesTroca.id, vale.id));

        valeTrocaId = vale.id;
        creditoTrocaCentavos += p.valorCentavos;
      } else if (p.metodo === "EXCHANGE_CREDIT") {
        if (!trocaImediataRecord) {
          throw new ApiError("Pagamento EXCHANGE_CREDIT exige troca imediata vinculada.", 400);
        }
        if (p.valorCentavos > trocaImediataRecord.creditoTotalCentavos) {
          throw new ApiError("Crédito de troca excede o valor da troca.", 400);
        }
        creditoTrocaCentavos += p.valorCentavos;
      }

      somaPagamentos += p.valorCentavos;
      resolvedPayments.push({
        metodo: p.metodo,
        valorCentavos: p.valorCentavos,
        valorRecebidoCentavos: valorRecebido,
        bandeira: p.bandeira ?? null,
        parcelas: p.metodo === "CREDIT_CARD" ? Math.min(12, Math.max(1, p.parcelas ?? 1)) : 1,
        valeTrocaId,
      });
    }

    if (somaPagamentos !== totalLiquidoCentavos) {
      throw new ApiError(
        `Soma dos pagamentos (${somaPagamentos}) difere do total líquido da venda (${totalLiquidoCentavos}).`,
        400
      );
    }

    // 7. Calcular comissão (apenas sobre meios novos)
    let comissaoPct = 0;
    if (input.vendedorId) {
      const [vend] = await tx
        .select()
        .from(vendedores)
        .where(and(eq(vendedores.id, input.vendedorId), eq(vendedores.ativo, true)));
      if (!vend) {
        throw new ApiError("Vendedor inválido ou inativo.", 400);
      }
      comissaoPct =
        vend.comissaoPct !== null ? Number(vend.comissaoPct) : comissaoPadraoPct;
    }
    const comissaoValorCentavos = calcCommissionCents(
      baseComissaoCentavos,
      comissaoPct
    );

    // 8. Inserir venda com numero_venda temporário único e atualizar para (id + 1000) dentro da transação (sem race condition)
    const tempNumero = Number(
      `${Date.now()}${Math.floor(Math.random() * 1000)
        .toString()
        .padStart(3, "0")}`
    );

    // 9. Inserir venda
    const [vendaRes] = await tx.insert(vendas).values({
      numeroVenda: tempNumero,
      clientSaleId: input.clientSaleId ?? null,
      sessaoCaixaId: session.id,
      usuarioId: input.usuarioId,
      vendedorId: input.vendedorId ?? null,
      clienteId: input.clienteId ?? null,
      status: "COMPLETED",
      subtotalCentavos,
      descontoItensCentavos,
      descontoTotalCentavos,
      totalLiquidoCentavos,
      creditoTrocaCentavos,
      trocoCentavos,
      comissaoPctAplicada: comissaoPct.toFixed(2),
      comissaoValorCentavos,
      autorizadoPorId,
      criadoEm: now,
    });
    const vendaId = vendaRes.insertId;
    const numeroVenda = 1000 + vendaId;

    await tx
      .update(vendas)
      .set({ numeroVenda })
      .where(eq(vendas.id, vendaId));

    // 10. Inserir itens_venda e baixar estoque + movimentacoes_estoque
    for (let i = 0; i < preparedItems.length; i++) {
      const item = preparedItems[i];
      const descontoRateado = rateios[i];
      const subtotalLiquidoItem =
        item.lineGross - item.descontoItemCentavos - descontoRateado;

      await tx.insert(itensVenda).values({
        vendaId,
        variacaoId: item.variacao.id,
        quantidade: item.quantidade,
        precoUnitarioCentavos: item.variacao.precoVendaCentavos,
        precoCustoUnitarioCentavos: item.variacao.precoCustoCentavos,
        descontoItemCentavos: item.descontoItemCentavos,
        descontoRateadoCentavos: descontoRateado,
        subtotalLiquidoCentavos: subtotalLiquidoItem,
        quantidadeTrocada: 0,
      });

      const saldoAnterior = item.variacao.estoqueAtual;
      const saldoPosterior = saldoAnterior - item.quantidade;
      item.variacao.estoqueAtual = saldoPosterior;

      await tx
        .update(variacoesProduto)
        .set({ estoqueAtual: saldoPosterior, atualizadoEm: now })
        .where(eq(variacoesProduto.id, item.variacao.id));

      await tx.insert(movimentacoesEstoque).values({
        variacaoId: item.variacao.id,
        usuarioId: input.usuarioId,
        tipo: "SAIDA_VENDA",
        quantidade: -item.quantidade,
        saldoAnterior,
        saldoPosterior,
        referenciaOrigem: `VENDA-${numeroVenda}`,
        motivo: `Venda #${numeroVenda}`,
        criadoEm: now,
      });
    }

    // 11. Inserir pagamentos_venda
    for (const p of resolvedPayments) {
      await tx.insert(pagamentosVenda).values({
        vendaId,
        metodo: p.metodo,
        valorCentavos: p.valorCentavos,
        valorRecebidoCentavos: p.valorRecebidoCentavos,
        bandeira: p.bandeira,
        parcelas: p.parcelas,
        valeTrocaId: p.valeTrocaId,
        criadoEm: now,
      });
    }

    // 12. Se troca imediata: vincular novaVendaId e gerar Vale-Troca se sobrou crédito (troca por peça mais barata)
    if (trocaImediataRecord) {
      await tx
        .update(trocas)
        .set({ novaVendaId: vendaId })
        .where(eq(trocas.id, trocaImediataRecord.id));

      const creditoUsadoNaTroca = resolvedPayments
        .filter((p) => p.metodo === "EXCHANGE_CREDIT")
        .reduce((acc, p) => acc + p.valorCentavos, 0);

      const excedente =
        trocaImediataRecord.creditoTotalCentavos - creditoUsadoNaTroca;
      if (excedente > 0) {
        const codigo = `VT-${Date.now().toString(36).toUpperCase()}-${crypto
          .randomBytes(2)
          .toString("hex")
          .toUpperCase()}`;
        const expiraEm = new Date(
          now.getTime() + validadeValeDias * 24 * 60 * 60 * 1000
        );
        await tx.insert(valesTroca).values({
          codigo,
          trocaId: trocaImediataRecord.id,
          clienteId: input.clienteId ?? null,
          valorInicialCentavos: excedente,
          saldoAtualCentavos: excedente,
          status: "ACTIVE",
          expiraEm,
          criadoEm: now,
        });
        excessExchangeVoucher = { codigo, valorCentavos: excedente };
      }
    }

    // 13. Auditoria de desconto acima do limite
    if (discountPct > limiteDescontoPct) {
      await recordAuditLog(tx, {
        usuarioId: input.usuarioId,
        autorizadoPorId,
        acao: "DESCONTO_ACIMA_LIMITE",
        entidade: "vendas",
        entidadeId: vendaId,
        detalhes: {
          numeroVenda,
          subtotalCentavos,
          totalDescontos,
          discountPct,
          limiteDescontoPct,
        },
      });
    }

    if (isOfflineSync) {
      await recordAuditLog(tx, {
        usuarioId: input.usuarioId,
        acao: "SYNC_VENDA_OFFLINE",
        entidade: "vendas",
        entidadeId: vendaId,
        detalhes: {
          numeroVenda,
          clientSaleId: input.clientSaleId,
          criadoEmOffline: input.criadoEmOffline,
          totalLiquidoCentavos,
        },
      });
    }

    return {
      vendaId,
      numeroVenda,
      totalLiquidoCentavos,
      trocoCentavos,
      excessExchangeVoucher,
    };
  });
}

export async function cancelSale(params: {
  vendaId: number;
  usuarioId: number;
  usuarioPerfil: "CASHIER" | "MANAGER" | "ADMIN";
  motivo: string;
  autorizacaoPin?: { managerId: number; pin: string } | null;
}) {
  if (!params.motivo.trim()) {
    throw new ApiError("Motivo do cancelamento é obrigatório.", 400);
  }

  let canceladaPorId = params.usuarioId;
  if (params.usuarioPerfil === "CASHIER") {
    if (!params.autorizacaoPin) {
      throw new ApiError(
        "Cancelamento exige PIN de autorização de gerente ou administrador.",
        403
      );
    }
    const manager = await verifyManagerPin(
      params.autorizacaoPin.managerId,
      params.autorizacaoPin.pin
    );
    canceladaPorId = manager.id;
  } else if (params.autorizacaoPin) {
    const manager = await verifyManagerPin(
      params.autorizacaoPin.managerId,
      params.autorizacaoPin.pin
    );
    canceladaPorId = manager.id;
  }

  return db.transaction(async (tx) => {
    const now = new Date();
    const [sale] = await tx
      .select()
      .from(vendas)
      .where(eq(vendas.id, params.vendaId))
      .for("update");

    if (!sale) {
      throw new ApiError("Venda não encontrada.", 404);
    }
    if (sale.status === "CANCELLED") {
      throw new ApiError("Esta venda já está cancelada.", 400);
    }

    const items = await tx
      .select()
      .from(itensVenda)
      .where(eq(itensVenda.vendaId, sale.id));

    const totalTrocado = items.reduce((acc, it) => acc + it.quantidadeTrocada, 0);
    if (totalTrocado > 0) {
      throw new ApiError(
        "Não é possível cancelar uma venda que já possui itens devolvidos/trocados.",
        409
      );
    }

    // 1. Devolver estoque atomicamente (ORDER BY id FOR UPDATE)
    const varIds = Array.from(new Set(items.map((i) => i.variacaoId))).sort(
      (a, b) => a - b
    );
    const lockedVars = await tx
      .select()
      .from(variacoesProduto)
      .where(inArray(variacoesProduto.id, varIds))
      .orderBy(asc(variacoesProduto.id))
      .for("update");
    const varMap = new Map(lockedVars.map((v) => [v.id, v]));

    for (const item of items) {
      const v = varMap.get(item.variacaoId)!;
      const saldoAnterior = v.estoqueAtual;
      const saldoPosterior = saldoAnterior + item.quantidade;
      v.estoqueAtual = saldoPosterior;

      await tx
        .update(variacoesProduto)
        .set({ estoqueAtual: saldoPosterior, atualizadoEm: now })
        .where(eq(variacoesProduto.id, v.id));

      await tx.insert(movimentacoesEstoque).values({
        variacaoId: v.id,
        usuarioId: params.usuarioId,
        tipo: "ENTRADA_CANCELAMENTO",
        quantidade: item.quantidade,
        saldoAnterior,
        saldoPosterior,
        referenciaOrigem: `CANCEL-VENDA-${sale.numeroVenda}`,
        motivo: params.motivo.trim(),
        criadoEm: now,
      });
    }

    // 2. Estornar saldo de vales-troca utilizados nesta venda
    const payments = await tx
      .select()
      .from(pagamentosVenda)
      .where(eq(pagamentosVenda.vendaId, sale.id));

    let cashPaidCentavos = 0;
    for (const p of payments) {
      if (p.metodo === "CASH") {
        cashPaidCentavos += p.valorCentavos;
      }
      if (p.metodo === "STORE_CREDIT" && p.valeTrocaId) {
        const [vale] = await tx
          .select()
          .from(valesTroca)
          .where(eq(valesTroca.id, p.valeTrocaId))
          .for("update");
        if (vale) {
          const restoredBalance = vale.saldoAtualCentavos + p.valorCentavos;
          const isStillValid = new Date(vale.expiraEm) > now;
          await tx
            .update(valesTroca)
            .set({
              saldoAtualCentavos: restoredBalance,
              status: isStillValid ? "ACTIVE" : vale.status,
            })
            .where(eq(valesTroca.id, vale.id));
        }
      }
    }

    // 3. Sessão de caixa: nunca alterar sessão CLOSED retroativamente
    const [saleSession] = await tx
      .select()
      .from(sessoesCaixa)
      .where(eq(sessoesCaixa.id, sale.sessaoCaixaId));

    if (saleSession?.status === "CLOSED" && cashPaidCentavos > 0) {
      const [currentOpenSession] = await tx
        .select()
        .from(sessoesCaixa)
        .where(
          and(
            eq(sessoesCaixa.usuarioAberturaId, params.usuarioId),
            eq(sessoesCaixa.status, "OPEN")
          )
        );
      if (currentOpenSession) {
        await tx.insert(movimentacoesCaixa).values({
          sessaoCaixaId: currentOpenSession.id,
          vendaId: sale.id,
          usuarioId: params.usuarioId,
          autorizadoPorId: canceladaPorId,
          tipo: "ESTORNO_CANCELAMENTO",
          valorCentavos: cashPaidCentavos,
          motivo: `Estorno venda #${sale.numeroVenda}: ${params.motivo.trim()}`,
          criadoEm: now,
        });
      }
    }

    // 4. Atualizar status da venda + auditoria
    await tx
      .update(vendas)
      .set({
        status: "CANCELLED",
        canceladaPorId,
        motivoCancelamento: params.motivo.trim(),
        canceladaEm: now,
      })
      .where(eq(vendas.id, sale.id));

    await recordAuditLog(tx, {
      usuarioId: params.usuarioId,
      autorizadoPorId: canceladaPorId,
      acao: "CANCELAMENTO_VENDA",
      entidade: "vendas",
      entidadeId: sale.id,
      detalhes: {
        numeroVenda: sale.numeroVenda,
        totalLiquidoCentavos: sale.totalLiquidoCentavos,
        motivo: params.motivo.trim(),
        sessaoOriginalStatus: saleSession?.status,
      },
    });

    return { ok: true, vendaId: sale.id, numeroVenda: sale.numeroVenda };
  });
}
