import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { clientes, usuarios, vendas, vendedores } from "@/db/schema";
import { handleApiError, requireApiAuth } from "@/lib/http";
import { createSale } from "@/services/vendas.service";

const createSaleSchema = z.object({
  vendedorId: z.number().int().positive().nullable().optional(),
  clienteId: z.number().int().positive().nullable().optional(),
  descontoTotalCentavos: z.number().int().min(0).default(0),
  trocaImediataId: z.number().int().positive().nullable().optional(),
  clientSaleId: z.string().max(64).nullable().optional(),
  criadoEmOffline: z.string().nullable().optional(),
  autorizacaoPin: z
    .object({
      managerId: z.number().int().positive(),
      pin: z.string().regex(/^\d{4,6}$/),
    })
    .nullable()
    .optional(),
  itens: z
    .array(
      z.object({
        variacaoId: z.number().int().positive(),
        quantidade: z.number().int().positive(),
        descontoItemCentavos: z.number().int().min(0).default(0),
      })
    )
    .min(1),
  pagamentos: z
    .array(
      z.object({
        metodo: z.enum([
          "CASH",
          "PIX",
          "DEBIT_CARD",
          "CREDIT_CARD",
          "STORE_CREDIT",
          "EXCHANGE_CREDIT",
        ]),
        valorCentavos: z.number().int().min(0),
        valorRecebidoCentavos: z.number().int().min(0).nullable().optional(),
        bandeira: z.string().max(30).nullable().optional(),
        parcelas: z.number().int().min(1).max(12).optional(),
        valeTrocaCodigo: z.string().max(40).nullable().optional(),
      })
    )
    .min(1),
});

export async function GET() {
  try {
    await requireApiAuth(["MANAGER", "ADMIN"]);
    const rows = await db
      .select({
        id: vendas.id,
        numeroVenda: vendas.numeroVenda,
        status: vendas.status,
        subtotalCentavos: vendas.subtotalCentavos,
        descontoItensCentavos: vendas.descontoItensCentavos,
        descontoTotalCentavos: vendas.descontoTotalCentavos,
        totalLiquidoCentavos: vendas.totalLiquidoCentavos,
        creditoTrocaCentavos: vendas.creditoTrocaCentavos,
        trocoCentavos: vendas.trocoCentavos,
        comissaoValorCentavos: vendas.comissaoValorCentavos,
        motivoCancelamento: vendas.motivoCancelamento,
        canceladaEm: vendas.canceladaEm,
        criadoEm: vendas.criadoEm,
        operadorNome: usuarios.nome,
        vendedorNome: vendedores.nome,
        clienteNome: clientes.nome,
      })
      .from(vendas)
      .innerJoin(usuarios, eq(vendas.usuarioId, usuarios.id))
      .leftJoin(vendedores, eq(vendas.vendedorId, vendedores.id))
      .leftJoin(clientes, eq(vendas.clienteId, clientes.id))
      .orderBy(desc(vendas.criadoEm))
      .limit(100);

    return NextResponse.json({ vendas: rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireApiAuth();
    const body = createSaleSchema.parse(await request.json());
    const result = await createSale({
      usuarioId: user.id,
      usuarioPerfil: user.perfil,
      vendedorId: body.vendedorId,
      clienteId: body.clienteId,
      descontoTotalCentavos: body.descontoTotalCentavos,
      trocaImediataId: body.trocaImediataId,
      clientSaleId: body.clientSaleId,
      criadoEmOffline: body.criadoEmOffline,
      autorizacaoPin: body.autorizacaoPin,
      itens: body.itens,
      pagamentos: body.pagamentos,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
