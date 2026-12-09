/**
 * Utilitários financeiros — TODOS os valores monetários são inteiros em centavos.
 */

export function formatBRL(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  return (safe / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

/**
 * Converte string digitada pelo usuário (ex: "129,90", "129.90", "R$ 1.250,50") para centavos inteiros.
 */
export function parseBRLToCents(input: string | number): number {
  if (typeof input === "number") {
    return Math.round(input * 100);
  }
  const cleaned = input
    .replace(/R\$/gi, "")
    .replace(/\s+/g, "")
    .trim();
  if (!cleaned) return 0;

  // Se contém vírgula, assume formato BR (pontos são milhar, vírgula é decimal)
  const normalized = cleaned.includes(",")
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned;

  const value = Number(normalized);
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100);
}

export interface DiscountAllocatableItem {
  subtotalAfterItemDiscountCents: number;
}

/**
 * Rateia `globalDiscountCents` proporcionalmente entre os itens (em centavos inteiros),
 * ajustando eventual centavo residual no último item com valor > 0.
 */
export function allocateGlobalDiscount(
  items: DiscountAllocatableItem[],
  globalDiscountCents: number
): number[] {
  const discount = Math.max(0, Math.trunc(globalDiscountCents));
  const result = items.map(() => 0);
  if (discount === 0 || items.length === 0) return result;

  const totalBase = items.reduce(
    (acc, it) => acc + Math.max(0, Math.trunc(it.subtotalAfterItemDiscountCents)),
    0
  );
  if (totalBase <= 0) return result;

  const effectiveDiscount = Math.min(discount, totalBase);
  let allocated = 0;
  let lastPositiveIdx = -1;

  for (let i = 0; i < items.length; i++) {
    const base = Math.max(0, Math.trunc(items[i].subtotalAfterItemDiscountCents));
    if (base > 0) {
      lastPositiveIdx = i;
      const share = Math.floor((base * effectiveDiscount) / totalBase);
      result[i] = share;
      allocated += share;
    }
  }

  const remainder = effectiveDiscount - allocated;
  if (remainder > 0 && lastPositiveIdx >= 0) {
    result[lastPositiveIdx] += remainder;
  }

  return result;
}

/**
 * Calcula percentual de desconto efetivo (0 a 100) com 2 casas decimais.
 */
export function calcDiscountPct(
  subtotalCents: number,
  totalDiscountCents: number
): number {
  if (subtotalCents <= 0) return 0;
  return Number(((totalDiscountCents / subtotalCents) * 100).toFixed(2));
}

/**
 * Calcula comissão em centavos sobre a base elegível (meios novos: CASH, PIX, DEBIT_CARD, CREDIT_CARD).
 */
export function calcCommissionCents(
  eligibleBaseCents: number,
  commissionPct: number
): number {
  if (eligibleBaseCents <= 0 || commissionPct <= 0) return 0;
  return Math.round((eligibleBaseCents * commissionPct) / 100);
}

/**
 * Gera sigla de cor de 3 letras maiúsculas sem acento (ex: "Azul Médio" -> "AZM", "Preto" -> "PRT").
 */
export function generateColorCode(color: string): string {
  const normalized = color
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, "")
    .trim();

  const words = normalized.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0].slice(0, 2) + words[1].slice(0, 1)).slice(0, 3);
  }
  const single = words[0] || "COR";
  const consonants = single.replace(/[AEIOU]/g, "");
  if (consonants.length >= 3) return consonants.slice(0, 3);
  return single.slice(0, 3).padEnd(3, "X");
}

/**
 * Gera SKU no padrão [ID_PRODUTO]-[SIGLA_COR]-[TAMANHO] (ex: 0142-PRT-M).
 */
export function generateSku(
  produtoId: number,
  siglaCor: string,
  tamanho: string
): string {
  const idPart = String(produtoId).padStart(4, "0");
  const colorPart = siglaCor.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const sizePart = tamanho.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10);
  return `${idPart}-${colorPart}-${sizePart}`;
}

/**
 * Gera código de barras interno EAN-13 válido (prefixo 200 = uso interno no varejo).
 */
export function generateInternalEan13(seedNumber: number): string {
  const body = ("200" + String(seedNumber).padStart(9, "0")).slice(0, 12);
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(body[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const checkDigit = (10 - (sum % 10)) % 10;
  return body + String(checkDigit);
}
