import { describe, expect, it } from "vitest";
import {
  allocateGlobalDiscount,
  calcCommissionCents,
  calcDiscountPct,
  formatBRL,
  generateColorCode,
  generateInternalEan13,
  generateSku,
  parseBRLToCents,
} from "@/lib/money";

describe("Regras financeiras em centavos (money.ts)", () => {
  it("converte strings BRL corretamente para centavos inteiros", () => {
    expect(parseBRLToCents("129,90")).toBe(12990);
    expect(parseBRLToCents("R$ 1.250,50")).toBe(125050);
    expect(parseBRLToCents("50")).toBe(5000);
    expect(parseBRLToCents(19.99)).toBe(1999);
    expect(parseBRLToCents("")).toBe(0);
  });

  it("formata centavos em R$ pt-BR", () => {
    expect(formatBRL(12990)).toContain("129,90");
    expect(formatBRL(0)).toContain("0,00");
  });

  it("rateia desconto global proporcionalmente sem perder centavos residuais", () => {
    // 3 peças de R$ 100,00 com R$ 10,00 de desconto global (1000 / 3 = 333, 333, 334)
    const alloc = allocateGlobalDiscount(
      [
        { subtotalAfterItemDiscountCents: 10000 },
        { subtotalAfterItemDiscountCents: 10000 },
        { subtotalAfterItemDiscountCents: 10000 },
      ],
      1000
    );
    expect(alloc).toEqual([333, 333, 334]);
    expect(alloc.reduce((a, b) => a + b, 0)).toBe(1000);
  });

  it("calcula percentual de desconto e comissão em centavos", () => {
    expect(calcDiscountPct(20000, 2000)).toBe(10);
    expect(calcDiscountPct(20000, 2500)).toBe(12.5);
    expect(calcCommissionCents(15000, 3)).toBe(450);
    expect(calcCommissionCents(0, 3)).toBe(0);
  });

  it("gera sigla de cor, SKU e código de barras EAN-13 válido", () => {
    expect(generateColorCode("Azul Médio")).toBe("AZM");
    expect(generateColorCode("Preto")).toBe("PRT");
    expect(generateSku(142, "PRT", "m")).toBe("0142-PRT-M");
    const ean = generateInternalEan13(142);
    expect(ean).toMatch(/^200\d{10}$/);
    expect(ean.length).toBe(13);
  });
});
