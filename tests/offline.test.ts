import { describe, expect, it } from "vitest";
import {
  searchOfflineCatalog,
  type OfflineProductGroup,
} from "@/lib/offline-db";

const sampleCatalog: OfflineProductGroup[] = [
  {
    id: 1,
    nome: "Camiseta Básica Algodão",
    referencia: "CAM-001",
    categoriaId: 10,
    categoriaNome: "Camisetas",
    variacoes: [
      {
        id: 101,
        produtoId: 1,
        cor: "Preto",
        tamanho: "M",
        sku: "0001-PRT-M",
        codigoBarras: "7891000000028",
        precoVendaCentavos: 6990,
        estoqueAtual: 12,
      },
    ],
  },
  {
    id: 2,
    nome: "Calça Jeans Mom",
    referencia: "CAL-002",
    categoriaId: 20,
    categoriaNome: "Calças",
    variacoes: [
      {
        id: 201,
        produtoId: 2,
        cor: "Azul Médio",
        tamanho: "38",
        sku: "0002-AZM-38",
        codigoBarras: "7891000000059",
        precoVendaCentavos: 18990,
        estoqueAtual: 5,
      },
    ],
  },
];

describe("Busca offline no catálogo em cache (offline-db.ts)", () => {
  it("encontra match exato por código de barras para bipagem USB", () => {
    const res = searchOfflineCatalog(sampleCatalog, "7891000000028", 0);
    expect(res.exactMatch?.variacaoId).toBe(101);
    expect(res.exactMatch?.sku).toBe("0001-PRT-M");
  });

  it("encontra match exato por SKU independente de caixa", () => {
    const res = searchOfflineCatalog(sampleCatalog, "0002-azm-38", 0);
    expect(res.exactMatch?.variacaoId).toBe(201);
  });

  it("filtra por nome e categoria sem internet", () => {
    const byName = searchOfflineCatalog(sampleCatalog, "jeans", 0);
    expect(byName.exactMatch).toBeNull();
    expect(byName.produtos.map((p) => p.id)).toEqual([2]);

    const byCat = searchOfflineCatalog(sampleCatalog, "", 10);
    expect(byCat.produtos.map((p) => p.id)).toEqual([1]);
  });
});
