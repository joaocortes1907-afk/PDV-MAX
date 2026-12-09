import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  categorias,
  movimentacoesEstoque,
  produtos,
  variacoesProduto,
} from "@/db/schema";
import { handleApiError, requireApiAuth } from "@/lib/http";
import { generateInternalEan13, generateSku } from "@/lib/money";

const createProductSchema = z.object({
  categoriaId: z.number().int().positive(),
  referencia: z.string().max(50).optional().nullable(),
  nome: z.string().min(2).max(150),
  descricao: z.string().optional().nullable(),
  marcaColecao: z.string().max(100).optional().nullable(),
  genero: z.enum(["FEMININO", "MASCULINO", "INFANTIL", "UNISSEX"]).default("UNISSEX"),
  itemUnico: z
    .object({
      precoCustoCentavos: z.number().int().min(0).default(0),
      precoVendaCentavos: z.number().int().positive(),
      estoqueInicial: z.number().int().min(0).default(0),
      estoqueMinimo: z.number().int().min(0).default(2),
      codigoBarras: z.string().max(60).optional().nullable(),
    })
    .optional()
    .nullable(),
});

export async function GET() {
  try {
    const user = await requireApiAuth();
    const canSeeCost = user.perfil === "ADMIN";

    const prods = await db
      .select({
        id: produtos.id,
        categoriaId: produtos.categoriaId,
        categoriaNome: categorias.nome,
        referencia: produtos.referencia,
        nome: produtos.nome,
        descricao: produtos.descricao,
        marcaColecao: produtos.marcaColecao,
        genero: produtos.genero,
        ativo: produtos.ativo,
        criadoEm: produtos.criadoEm,
      })
      .from(produtos)
      .innerJoin(categorias, eq(produtos.categoriaId, categorias.id))
      .orderBy(desc(produtos.id));

    const vars = await db.select().from(variacoesProduto);
    const varsByProd = new Map<number, typeof vars>();
    for (const v of vars) {
      const list = varsByProd.get(v.produtoId) ?? [];
      list.push(v);
      varsByProd.set(v.produtoId, list);
    }

    const result = prods.map((p) => ({
      ...p,
      variacoes: (varsByProd.get(p.id) ?? []).map((v) => ({
        id: v.id,
        produtoId: v.produtoId,
        cor: v.cor,
        siglaCor: v.siglaCor,
        tamanho: v.tamanho,
        sku: v.sku,
        codigoBarras: v.codigoBarras,
        precoCustoCentavos: canSeeCost ? v.precoCustoCentavos : undefined,
        precoVendaCentavos: v.precoVendaCentavos,
        estoqueAtual: v.estoqueAtual,
        estoqueMinimo: v.estoqueMinimo,
        ativo: v.ativo,
      })),
    }));

    return NextResponse.json({ produtos: result });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireApiAuth(["MANAGER", "ADMIN"]);
    const body = createProductSchema.parse(await request.json());

    const created = await db.transaction(async (tx) => {
      const now = new Date();
      const [res] = await tx.insert(produtos).values({
        categoriaId: body.categoriaId,
        referencia: body.referencia?.trim() || null,
        nome: body.nome.trim(),
        descricao: body.descricao?.trim() || null,
        marcaColecao: body.marcaColecao?.trim() || null,
        genero: body.genero,
        ativo: true,
        criadoEm: now,
        atualizadoEm: now,
      });

      const produtoId = res.insertId;

      if (body.itemUnico) {
        const sku = generateSku(produtoId, "UNI", "UN");
        const codigoBarras =
          body.itemUnico.codigoBarras?.trim() ||
          generateInternalEan13(produtoId * 10000 + (Date.now() % 9000));

        const [varRes] = await tx.insert(variacoesProduto).values({
          produtoId,
          cor: "Padrão",
          siglaCor: "UNI",
          tamanho: "ÚNICO",
          sku,
          codigoBarras,
          precoCustoCentavos:
            user.perfil === "ADMIN" ? body.itemUnico.precoCustoCentavos : 0,
          precoVendaCentavos: body.itemUnico.precoVendaCentavos,
          estoqueAtual: body.itemUnico.estoqueInicial,
          estoqueMinimo: body.itemUnico.estoqueMinimo,
          ativo: true,
          criadoEm: now,
          atualizadoEm: now,
        });

        if (body.itemUnico.estoqueInicial > 0) {
          await tx.insert(movimentacoesEstoque).values({
            variacaoId: varRes.insertId,
            usuarioId: user.id,
            tipo: "ENTRADA_COMPRA",
            quantidade: body.itemUnico.estoqueInicial,
            saldoAnterior: 0,
            saldoPosterior: body.itemUnico.estoqueInicial,
            referenciaOrigem: `PROD-SIMPLES-${produtoId}`,
            motivo: "Estoque inicial no cadastro de produto simples",
            criadoEm: now,
          });
        }
      }

      const [prod] = await tx
        .select()
        .from(produtos)
        .where(eq(produtos.id, produtoId));
      return prod;
    });

    return NextResponse.json({ produto: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
