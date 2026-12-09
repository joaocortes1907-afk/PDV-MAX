"use client";

import type { PaymentMethod } from "@/db/schema";

const DB_NAME = "pdv_max_offline_v1";
const DB_VERSION = 1;
const STORE_SNAPSHOT = "snapshot";
const STORE_QUEUE = "pending_sales";

export interface OfflineVariation {
  id: number;
  produtoId: number;
  cor: string;
  tamanho: string;
  sku: string;
  codigoBarras: string | null;
  precoVendaCentavos: number;
  estoqueAtual: number;
}

export interface OfflineProductGroup {
  id: number;
  nome: string;
  referencia: string | null;
  categoriaId: number;
  categoriaNome: string;
  variacoes: OfflineVariation[];
}

export interface OfflineSnapshot {
  key: "current";
  updatedAt: string;
  user: { id: number; nome: string; perfil: string } | null;
  sessionOpen: boolean;
  config: {
    limiteDescontoPct: number;
    permitirEstoqueNegativo: boolean;
  };
  loja: {
    nomeLoja: string;
    documentoLoja?: string | null;
    telefoneLoja?: string | null;
    enderecoLoja?: string | null;
    mensagemRecibo?: string | null;
  } | null;
  categorias: Array<{ id: number; nome: string }>;
  vendedores: Array<{ id: number; nome: string }>;
  clientes: Array<{ id: number; nome: string; cpf: string | null }>;
  produtos: OfflineProductGroup[];
}

export interface PendingOfflineSale {
  clientSaleId: string;
  createdAt: string;
  payload: {
    clientSaleId: string;
    criadoEmOffline: string;
    vendedorId: number | null;
    clienteId: number | null;
    descontoTotalCentavos: number;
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
    }>;
  };
  totalLiquidoCentavos: number;
  attempts: number;
  lastError?: string | null;
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB não disponível neste navegador."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_SNAPSHOT)) {
        db.createObjectStore(STORE_SNAPSHOT, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: "clientSaleId" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveOfflineSnapshot(
  snapshot: Omit<OfflineSnapshot, "key" | "updatedAt">
): Promise<OfflineSnapshot> {
  const full: OfflineSnapshot = {
    ...snapshot,
    key: "current",
    updatedAt: new Date().toISOString(),
  };
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_SNAPSHOT, "readwrite");
    tx.objectStore(STORE_SNAPSHOT).put(full);
    tx.oncomplete = () => resolve(full);
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadOfflineSnapshot(): Promise<OfflineSnapshot | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_SNAPSHOT, "readonly");
      const req = tx.objectStore(STORE_SNAPSHOT).get("current");
      req.onsuccess = () => resolve((req.result as OfflineSnapshot) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function enqueueOfflineSale(sale: PendingOfflineSale): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, "readwrite");
    tx.objectStore(STORE_QUEUE).put(sale);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function listPendingOfflineSales(): Promise<PendingOfflineSale[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, "readonly");
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => {
        const list = (req.result as PendingOfflineSale[]) ?? [];
        list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function removePendingOfflineSale(clientSaleId: string): Promise<void> {
  const db = await openOfflineDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_QUEUE, "readwrite");
    tx.objectStore(STORE_QUEUE).delete(clientSaleId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function decrementCachedStock(
  items: Array<{ variacaoId: number; quantidade: number }>
): Promise<OfflineProductGroup[] | null> {
  const snap = await loadOfflineSnapshot();
  if (!snap) return null;
  const qtyByVar = new Map<number, number>();
  for (const it of items) {
    qtyByVar.set(it.variacaoId, (qtyByVar.get(it.variacaoId) ?? 0) + it.quantidade);
  }
  const updatedProducts = snap.produtos.map((p) => ({
    ...p,
    variacoes: p.variacoes.map((v) => {
      const dec = qtyByVar.get(v.id) ?? 0;
      return dec > 0 ? { ...v, estoqueAtual: v.estoqueAtual - dec } : v;
    }),
  }));
  await saveOfflineSnapshot({ ...snap, produtos: updatedProducts });
  return updatedProducts;
}

/**
 * Busca offline local no snapshot de catálogo (match exato de código de barras/SKU ou filtro textual/categoria).
 */
export function searchOfflineCatalog(
  produtos: OfflineProductGroup[],
  rawQuery: string,
  categoriaId: number
): {
  exactMatch: {
    variacaoId: number;
    produtoId: number;
    produtoNome: string;
    cor: string;
    tamanho: string;
    sku: string;
    codigoBarras: string | null;
    precoVendaCentavos: number;
    estoqueAtual: number;
  } | null;
  produtos: OfflineProductGroup[];
} {
  const q = rawQuery.trim();
  const qUpper = q.toUpperCase();
  const qLower = q.toLowerCase();

  if (q) {
    for (const p of produtos) {
      for (const v of p.variacoes) {
        if (v.codigoBarras === q || v.sku.toUpperCase() === qUpper) {
          return {
            exactMatch: {
              variacaoId: v.id,
              produtoId: p.id,
              produtoNome: p.nome,
              cor: v.cor,
              tamanho: v.tamanho,
              sku: v.sku,
              codigoBarras: v.codigoBarras,
              precoVendaCentavos: v.precoVendaCentavos,
              estoqueAtual: v.estoqueAtual,
            },
            produtos: [],
          };
        }
      }
    }
  }

  const filtered = produtos.filter((p) => {
    if (categoriaId > 0 && p.categoriaId !== categoriaId) return false;
    if (!qLower) return true;
    return (
      p.nome.toLowerCase().includes(qLower) ||
      (p.referencia?.toLowerCase().includes(qLower) ?? false) ||
      p.variacoes.some(
        (v) =>
          v.sku.toLowerCase().includes(qLower) ||
          (v.codigoBarras?.includes(q) ?? false)
      )
    );
  });

  return { exactMatch: null, produtos: filtered };
}
