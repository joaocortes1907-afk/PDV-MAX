"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Barcode,
  CreditCard,
  Minus,
  Percent,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  UserCheck,
  UserPlus,
  Vault,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import {
  calcDiscountPct,
  formatBRL,
  parseBRLToCents,
} from "@/lib/money";
import {
  decrementCachedStock,
  enqueueOfflineSale,
  listPendingOfflineSales,
  loadOfflineSnapshot,
  removePendingOfflineSale,
  saveOfflineSnapshot,
  searchOfflineCatalog,
} from "@/lib/offline-db";
import { ModalPin } from "@/components/pdv/ModalPin";
import {
  ReciboTermico80mm,
  type ReceiptData,
} from "@/components/print/ReciboTermico80mm";
import type { PaymentMethod } from "@/db/schema";

interface VariationItem {
  id: number;
  produtoId: number;
  cor: string;
  tamanho: string;
  sku: string;
  codigoBarras: string | null;
  precoVendaCentavos: number;
  estoqueAtual: number;
}

interface ProductGroup {
  id: number;
  nome: string;
  referencia: string | null;
  categoriaId: number;
  categoriaNome: string;
  variacoes: VariationItem[];
}

interface CartItem {
  variacaoId: number;
  produtoNome: string;
  cor: string;
  tamanho: string;
  sku: string;
  precoUnitarioCentavos: number;
  estoqueAtual: number;
  quantidade: number;
  descontoItemCentavos: number;
}

interface PaymentEntry {
  metodo: PaymentMethod;
  valorCentavos: number;
  valorRecebidoCentavos?: number | null;
  bandeira?: string | null;
  parcelas?: number;
  valeTrocaCodigo?: string | null;
}

function PdvContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [user, setUser] = useState<{ id: number; nome: string; perfil: string } | null>(null);
  const [sessionOpen, setSessionOpen] = useState<boolean | null>(null);
  const [fundoInicialInput, setFundoInicialInput] = useState("100,00");
  const [openingCash, setOpeningCash] = useState(false);

  const [config, setConfig] = useState({
    limiteDescontoPct: 10,
    permitirEstoqueNegativo: false,
  });
  const [lojaInfo, setLojaInfo] = useState<ReceiptData["loja"]>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [syncingOffline, setSyncingOffline] = useState(false);
  const [cachedProducts, setCachedProducts] = useState<ProductGroup[]>([]);
  const [categorias, setCategorias] = useState<Array<{ id: number; nome: string }>>([]);
  const [selectedCatId, setSelectedCatId] = useState<number>(0);
  const [vendedores, setVendedores] = useState<Array<{ id: number; nome: string }>>([]);
  const [clientes, setClientes] = useState<Array<{ id: number; nome: string; cpf: string | null }>>([]);

  const [query, setQuery] = useState("");
  const [products, setProducts] = useState<ProductGroup[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedCartIdx, setSelectedCartIdx] = useState<number>(-1);
  const [vendedorId, setVendedorId] = useState<number | null>(null);
  const [clienteId, setClienteId] = useState<number | null>(null);
  const [descontoTotalCentavos, setDescontoTotalCentavos] = useState(0);
  const [pinAuth, setPinAuth] = useState<{ managerId: number; pin: string } | null>(null);

  // Troca imediata vinda de /pdv/trocas
  const trocaIdParam = searchParams.get("trocaId");
  const creditoParam = searchParams.get("credito");
  const [trocaImediata, setTrocaImediata] = useState<{
    trocaId: number;
    creditoCentavos: number;
  } | null>(null);
  const [trocasPendentes, setTrocasPendentes] = useState<
    Array<{ trocaId: number; creditoCentavos: number; numeroVendaOrigem: number }>
  >([]);

  useEffect(() => {
    if (trocaIdParam && creditoParam) {
      const id = Number(trocaIdParam);
      const cred = Number(creditoParam);
      if (id > 0 && cred > 0) {
        setTrocaImediata({ trocaId: id, creditoCentavos: cred });
      }
    }
  }, [trocaIdParam, creditoParam]);

  // Modais
  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const [discountScope, setDiscountScope] = useState<"TOTAL" | "ITEM">("TOTAL");
  const [discountMode, setDiscountMode] = useState<"BRL" | "PCT">("BRL");
  const [discountInput, setDiscountInput] = useState("");
  const [showPinModal, setShowPinModal] = useState(false);
  const [pendingDiscountAction, setPendingDiscountAction] = useState<{
    scope: "TOTAL" | "ITEM";
    cents: number;
    itemIdx: number;
  } | null>(null);

  const [showSellerModal, setShowSellerModal] = useState(false);
  const [showClientModal, setShowClientModal] = useState(false);
  const [newClientName, setNewClientName] = useState("");
  const [newClientCpf, setNewClientCpf] = useState("");
  const [newClientPhone, setNewClientPhone] = useState("");

  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [payments, setPayments] = useState<PaymentEntry[]>([]);
  const [payMethod, setPayMethod] = useState<PaymentMethod>("PIX");
  const [payAmountInput, setPayAmountInput] = useState("");
  const [payCashReceivedInput, setPayCashReceivedInput] = useState("");
  const [payBandeira, setPayBandeira] = useState("");
  const [payParcelas, setPayParcelas] = useState(1);
  const [voucherCodeInput, setVoucherCodeInput] = useState("");
  const [voucherInfo, setVoucherInfo] = useState<{
    codigo: string;
    saldoAtualCentavos: number;
  } | null>(null);
  const [submittingSale, setSubmittingSale] = useState(false);
  const [toast, setToast] = useState<{ type: "error" | "ok"; text: string } | null>(null);

  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);
  const [receiptWidth, setReceiptWidth] = useState<"80mm" | "58mm">("80mm");

  const focusSearch = useCallback(() => {
    setTimeout(() => searchInputRef.current?.focus(), 40);
  }, []);

  const notify = useCallback((type: "error" | "ok", text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4000);
  }, []);

  // Sincronização automática da fila offline -> MySQL / Dashboard
  const syncPendingSales = useCallback(async () => {
    const queue = await listPendingOfflineSales();
    setPendingOfflineCount(queue.length);
    if (queue.length === 0) return;

    setSyncingOffline(true);
    let synced = 0;
    let lastErrMsg = "";
    try {
      for (const item of queue) {
        try {
          const res = await fetch("/api/vendas", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(item.payload),
          });
          if (res.ok) {
            await removePendingOfflineSale(item.clientSaleId);
            synced++;
          } else {
            const errData = await res.json().catch(() => ({}));
            lastErrMsg = errData.error || "Erro ao sincronizar venda.";
            item.attempts += 1;
            item.lastError = lastErrMsg;
            await enqueueOfflineSale(item);
          }
        } catch {
          setIsOnline(false);
          break;
        }
      }
      const remaining = await listPendingOfflineSales();
      setPendingOfflineCount(remaining.length);
      if (synced > 0) {
        notify(
          "ok",
          `${synced} venda(s) offline sincronizada(s) com o servidor e Dashboard!`
        );
      } else if (lastErrMsg) {
        notify("error", `Falha ao sincronizar fila offline: ${lastErrMsg}`);
      }
    } finally {
      setSyncingOffline(false);
    }
  }, [notify]);

  // Monitor de conectividade Online / Offline
  useEffect(() => {
    setIsOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    listPendingOfflineSales().then((q) => setPendingOfflineCount(q.length));

    function handleOnline() {
      setIsOnline(true);
      notify("ok", "Conexão restabelecida! Voltando ao Modo Online...");
      syncPendingSales();
    }
    function handleOffline() {
      setIsOnline(false);
      notify(
        "error",
        "Sem internet — Modo Offline (Contingência) ativado. Suas vendas serão salvas localmente."
      );
    }
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [notify, syncPendingSales]);

  // Carregamento inicial (com fallback automático para IndexedDB quando offline)
  const loadInitial = useCallback(async () => {
    try {
      const [meRes, sessRes, cfgRes, catRes, vendRes, cliRes, pendRes, catalogRes] =
        await Promise.all([
          fetch("/api/auth/me"),
          fetch("/api/caixa/sessao-ativa"),
          fetch("/api/configuracoes"),
          fetch("/api/categorias"),
          fetch("/api/vendedores"),
          fetch("/api/clientes"),
          fetch("/api/trocas/pendentes"),
          fetch("/api/pdv/buscar"),
        ]);
      const me = await meRes.json();
      const sess = await sessRes.json();
      const cfg = await cfgRes.json();
      const cats = await catRes.json();
      const vends = await vendRes.json();
      const clis = await cliRes.json();
      const pends = await pendRes.json();
      const catalog = await catalogRes.json();

      const nextConfig = {
        limiteDescontoPct: Number(cfg.config?.limiteDescontoPct ?? 10),
        permitirEstoqueNegativo: Boolean(cfg.config?.permitirEstoqueNegativo),
      };
      const nextLoja = cfg.config
        ? {
            nomeLoja: cfg.config.nomeLoja,
            documentoLoja: cfg.config.documentoLoja,
            telefoneLoja: cfg.config.telefoneLoja,
            enderecoLoja: cfg.config.enderecoLoja,
            mensagemRecibo: cfg.config.mensagemRecibo,
          }
        : null;
      const nextProds: ProductGroup[] = catalog.produtos || [];

      setIsOnline(true);
      setUser(me.user || null);
      setSessionOpen(Boolean(sess.session));
      setConfig(nextConfig);
      setLojaInfo(nextLoja);
      setCategorias(cats.categorias || []);
      setVendedores(vends.vendedores || []);
      setClientes(clis.clientes || []);
      setTrocasPendentes(pends.pendentes || []);
      setCachedProducts(nextProds);
      setProducts(nextProds);

      await saveOfflineSnapshot({
        user: me.user || null,
        sessionOpen: Boolean(sess.session),
        config: nextConfig,
        loja: nextLoja,
        categorias: cats.categorias || [],
        vendedores: vends.vendedores || [],
        clientes: clis.clientes || [],
        produtos: nextProds,
      }).catch(() => undefined);

      // Se houver vendas pendentes da última queda, sincroniza imediatamente
      syncPendingSales();
    } catch {
      setIsOnline(false);
      const snap = await loadOfflineSnapshot();
      if (snap) {
        setUser(snap.user);
        setSessionOpen(snap.sessionOpen);
        setConfig(snap.config);
        setLojaInfo(snap.loja);
        setCategorias(snap.categorias);
        setVendedores(snap.vendedores);
        setClientes(snap.clientes);
        setCachedProducts(snap.produtos);
        setProducts(snap.produtos);
      }
    }
  }, [syncPendingSales]);

  const searchCatalog = useCallback(
    async (q: string, catId: number) => {
      if (!isOnline) {
        const local = searchOfflineCatalog(cachedProducts, q, catId);
        if (local.exactMatch) return local.exactMatch;
        setProducts(local.produtos);
        return null;
      }
      try {
        const params = new URLSearchParams();
        if (q) params.set("q", q);
        if (catId > 0) params.set("categoriaId", String(catId));
        const res = await fetch(`/api/pdv/buscar?${params.toString()}`);
        const data = await res.json();
        if (data.exactMatch) {
          return data.exactMatch;
        }
        setProducts(data.produtos || []);
        return null;
      } catch {
        setIsOnline(false);
        const local = searchOfflineCatalog(cachedProducts, q, catId);
        if (local.exactMatch) return local.exactMatch;
        setProducts(local.produtos);
        return null;
      }
    },
    [cachedProducts, isOnline]
  );

  useEffect(() => {
    loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (sessionOpen) {
      searchCatalog("", selectedCatId);
      focusSearch();
    }
  }, [sessionOpen, selectedCatId, searchCatalog, focusSearch]);

  const addVariationToCart = useCallback(
    (item: {
      variacaoId: number;
      produtoNome: string;
      cor: string;
      tamanho: string;
      sku: string;
      precoVendaCentavos: number;
      estoqueAtual: number;
    }) => {
      setCart((prev) => {
        const idx = prev.findIndex((c) => c.variacaoId === item.variacaoId);
        const nextQty = idx >= 0 ? prev[idx].quantidade + 1 : 1;
        if (!config.permitirEstoqueNegativo && nextQty > item.estoqueAtual) {
          notify(
            "error",
            `Estoque insuficiente para ${item.sku} (disponível: ${item.estoqueAtual}).`
          );
          return prev;
        }
        if (idx >= 0) {
          const clone = [...prev];
          clone[idx] = { ...clone[idx], quantidade: nextQty };
          return clone;
        }
        return [
          ...prev,
          {
            variacaoId: item.variacaoId,
            produtoNome: item.produtoNome,
            cor: item.cor,
            tamanho: item.tamanho,
            sku: item.sku,
            precoUnitarioCentavos: item.precoVendaCentavos,
            estoqueAtual: item.estoqueAtual,
            quantidade: 1,
            descontoItemCentavos: 0,
          },
        ];
      });
      focusSearch();
    },
    [config.permitirEstoqueNegativo, focusSearch, notify]
  );

  // Totais
  const subtotalCentavos = useMemo(
    () =>
      cart.reduce(
        (acc, it) => acc + it.precoUnitarioCentavos * it.quantidade,
        0
      ),
    [cart]
  );
  const descontoItensCentavos = useMemo(
    () => cart.reduce((acc, it) => acc + it.descontoItemCentavos, 0),
    [cart]
  );
  const totalLiquidoCentavos = Math.max(
    0,
    subtotalCentavos - descontoItensCentavos - descontoTotalCentavos
  );

  const openPaymentModal = useCallback(() => {
    if (cart.length === 0) {
      notify("error", "Adicione itens ao carrinho antes de pagar.");
      return;
    }
    const initialPayments: PaymentEntry[] = [];
    let remaining = totalLiquidoCentavos;
    if (trocaImediata && trocaImediata.creditoCentavos > 0) {
      const used = Math.min(trocaImediata.creditoCentavos, totalLiquidoCentavos);
      initialPayments.push({
        metodo: "EXCHANGE_CREDIT",
        valorCentavos: used,
      });
      remaining = Math.max(0, totalLiquidoCentavos - used);
    }
    setPayments(initialPayments);
    setPayAmountInput((remaining / 100).toFixed(2).replace(".", ","));
    setPayCashReceivedInput((remaining / 100).toFixed(2).replace(".", ","));
    setVoucherInfo(null);
    setVoucherCodeInput("");
    setShowPaymentModal(true);
  }, [cart.length, notify, totalLiquidoCentavos, trocaImediata]);

  // Invalida PIN de desconto anterior sempre que o carrinho for alterado (evita escalonamento de %)
  const cartFingerprint = cart
    .map((c) => `${c.variacaoId}:${c.quantidade}:${c.descontoItemCentavos}`)
    .join("|");
  useEffect(() => {
    setPinAuth(null);
    if (cart.length === 0) {
      setDescontoTotalCentavos(0);
    }
  }, [cartFingerprint, cart.length]);

  // Atalhos globais de teclado (F2, F4, F6, F8, F9, ESC, DEL)
  useEffect(() => {
    const anyModalOpen =
      showPinModal ||
      showPaymentModal ||
      showDiscountModal ||
      showSellerModal ||
      showClientModal ||
      Boolean(receiptData);

    function onKeyDown(e: KeyboardEvent) {
      if (!sessionOpen) return;
      if (e.key === "Escape") {
        if (showPinModal) setShowPinModal(false);
        else if (showPaymentModal) setShowPaymentModal(false);
        else if (showDiscountModal) setShowDiscountModal(false);
        else if (showSellerModal) setShowSellerModal(false);
        else if (showClientModal) setShowClientModal(false);
        else if (receiptData) setReceiptData(null);
        else if (query) {
          setQuery("");
          searchCatalog("", selectedCatId);
        }
        focusSearch();
        return;
      }

      if (anyModalOpen) return;

      if (e.key === "F2") {
        e.preventDefault();
        focusSearch();
      } else if (e.key === "F4") {
        e.preventDefault();
        openPaymentModal();
      } else if (e.key === "F6") {
        e.preventDefault();
        if (cart.length > 0) {
          setDiscountScope(selectedCartIdx >= 0 ? "ITEM" : "TOTAL");
          setShowDiscountModal(true);
        }
      } else if (e.key === "F8") {
        e.preventDefault();
        setShowSellerModal(true);
      } else if (e.key === "F9") {
        e.preventDefault();
        setShowClientModal(true);
      } else if (
        (e.key === "Delete" || e.key === "Backspace") &&
        selectedCartIdx >= 0 &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        setCart((prev) => prev.filter((_, idx) => idx !== selectedCartIdx));
        setSelectedCartIdx(-1);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    sessionOpen,
    cart.length,
    focusSearch,
    openPaymentModal,
    showPinModal,
    showPaymentModal,
    showDiscountModal,
    showSellerModal,
    showClientModal,
    receiptData,
    query,
    searchCatalog,
    selectedCatId,
    selectedCartIdx,
  ]);

  async function handleOpenCash(e: FormEvent) {
    e.preventDefault();
    setOpeningCash(true);
    try {
      const fundoInicialCentavos = parseBRLToCents(fundoInicialInput);
      const res = await fetch("/api/caixa/abrir", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fundoInicialCentavos }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("error", data.error || "Erro ao abrir caixa.");
        return;
      }
      setSessionOpen(true);
      notify("ok", "Caixa aberto com sucesso!");
    } finally {
      setOpeningCash(false);
    }
  }

  async function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const exact = await searchCatalog(query.trim(), selectedCatId);
    if (exact) {
      addVariationToCart(exact);
      setQuery("");
    }
  }

  function handleApplyDiscount(e: FormEvent) {
    e.preventDefault();
    const isItemScope = discountScope === "ITEM" && selectedCartIdx >= 0 && cart[selectedCartIdx];

    if (isItemScope) {
      const target = cart[selectedCartIdx];
      const itemGross = target.precoUnitarioCentavos * target.quantidade;
      const raw =
        discountMode === "BRL"
          ? parseBRLToCents(discountInput)
          : Math.round((itemGross * Number(discountInput.replace(",", ".") || 0)) / 100);
      const cents = Math.max(0, Math.min(itemGross, raw));
      const newItemsDisc = descontoItensCentavos - target.descontoItemCentavos + cents;
      const pct = calcDiscountPct(subtotalCentavos, newItemsDisc + descontoTotalCentavos);

      if (pct > config.limiteDescontoPct && user?.perfil === "CASHIER") {
        if (!isOnline) {
          notify(
            "error",
            `Desconto acima de ${config.limiteDescontoPct}% exige internet para validar PIN de gerente.`
          );
          return;
        }
        setPendingDiscountAction({ scope: "ITEM", cents, itemIdx: selectedCartIdx });
        setShowDiscountModal(false);
        setShowPinModal(true);
        return;
      }

      setCart((prev) =>
        prev.map((c, idx) =>
          idx === selectedCartIdx ? { ...c, descontoItemCentavos: cents } : c
        )
      );
      setShowDiscountModal(false);
      setDiscountInput("");
      focusSearch();
      return;
    }

    const base = subtotalCentavos - descontoItensCentavos;
    const raw =
      discountMode === "BRL"
        ? parseBRLToCents(discountInput)
        : Math.round((base * Number(discountInput.replace(",", ".") || 0)) / 100);
    const cents = Math.max(0, Math.min(base, raw));
    const pct = calcDiscountPct(subtotalCentavos, descontoItensCentavos + cents);

    if (pct > config.limiteDescontoPct && user?.perfil === "CASHIER") {
      if (!isOnline) {
        notify(
          "error",
          `Desconto acima de ${config.limiteDescontoPct}% exige internet para validar PIN de gerente.`
        );
        return;
      }
      setPendingDiscountAction({ scope: "TOTAL", cents, itemIdx: -1 });
      setShowDiscountModal(false);
      setShowPinModal(true);
      return;
    }

    setDescontoTotalCentavos(cents);
    setShowDiscountModal(false);
    setDiscountInput("");
    focusSearch();
  }

  async function handleValidateVoucher() {
    if (!voucherCodeInput.trim()) return;
    const res = await fetch(
      `/api/vales-troca/${encodeURIComponent(voucherCodeInput.trim())}`
    );
    const data = await res.json();
    if (!res.ok || !data.utilizavel) {
      notify("error", data.error || "Vale-Troca inválido, usado ou expirado.");
      setVoucherInfo(null);
      return;
    }
    setVoucherInfo({
      codigo: data.vale.codigo,
      saldoAtualCentavos: data.vale.saldoAtualCentavos,
    });
    const used = Math.min(data.vale.saldoAtualCentavos, remainingToPay);
    setPayAmountInput((used / 100).toFixed(2).replace(".", ","));
  }

  const totalPaidCentavos = payments.reduce((acc, p) => acc + p.valorCentavos, 0);
  const remainingToPay = Math.max(0, totalLiquidoCentavos - totalPaidCentavos);

  function handleAddPayment() {
    const amount = parseBRLToCents(payAmountInput);
    if (amount <= 0) return;
    if (amount > remainingToPay) {
      notify("error", "Valor maior que o saldo restante.");
      return;
    }

    if (payMethod === "STORE_CREDIT") {
      if (!voucherInfo) {
        notify("error", "Valide o código do Vale-Troca primeiro.");
        return;
      }
      if (amount > voucherInfo.saldoAtualCentavos) {
        notify("error", "Valor excede o saldo disponível do Vale-Troca.");
        return;
      }
    }

    let valorRecebido: number | null = null;
    if (payMethod === "CASH") {
      valorRecebido = Math.max(amount, parseBRLToCents(payCashReceivedInput));
    }

    const nextPayments: PaymentEntry[] = [
      ...payments,
      {
        metodo: payMethod,
        valorCentavos: amount,
        valorRecebidoCentavos: valorRecebido,
        bandeira:
          payMethod === "DEBIT_CARD" || payMethod === "CREDIT_CARD"
            ? payBandeira || null
            : null,
        parcelas: payMethod === "CREDIT_CARD" ? payParcelas : 1,
        valeTrocaCodigo: payMethod === "STORE_CREDIT" ? voucherInfo?.codigo : null,
      },
    ];
    setPayments(nextPayments);
    const nextRem = Math.max(
      0,
      totalLiquidoCentavos - nextPayments.reduce((a, p) => a + p.valorCentavos, 0)
    );
    setPayAmountInput((nextRem / 100).toFixed(2).replace(".", ","));
    setPayCashReceivedInput((nextRem / 100).toFixed(2).replace(".", ","));
    setVoucherInfo(null);
    setVoucherCodeInput("");
  }

  async function handleFinalizeSale() {
    if (remainingToPay > 0) {
      notify("error", "Complete o valor restante antes de finalizar.");
      return;
    }

    const finalizeOffline = async () => {
      const hasOnlineOnlyPayment = payments.some(
        (p) => p.metodo === "STORE_CREDIT" || p.metodo === "EXCHANGE_CREDIT"
      );
      if (hasOnlineOnlyPayment) {
        notify(
          "error",
          "Vale-Troca e Troca Imediata exigem internet. No modo offline use Dinheiro, Pix ou Cartão."
        );
        return;
      }

      const clientSaleId = `OFF-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2, 7)
        .toUpperCase()}`;
      const criadoEmOffline = new Date().toISOString();
      const offlinePayments = (
        payments.length > 0 ? payments : [{ metodo: "CASH" as PaymentMethod, valorCentavos: 0 }]
      ).map((p) => ({
        metodo: p.metodo,
        valorCentavos: p.valorCentavos,
        valorRecebidoCentavos: p.valorRecebidoCentavos ?? null,
        bandeira: p.bandeira ?? null,
        parcelas: p.parcelas ?? 1,
      }));

      const trocoOffline = offlinePayments
        .filter((p) => p.metodo === "CASH")
        .reduce(
          (acc, p) =>
            acc +
            Math.max(0, (p.valorRecebidoCentavos ?? p.valorCentavos) - p.valorCentavos),
          0
        );

      await enqueueOfflineSale({
        clientSaleId,
        createdAt: criadoEmOffline,
        totalLiquidoCentavos,
        attempts: 0,
        payload: {
          clientSaleId,
          criadoEmOffline,
          vendedorId,
          clienteId,
          descontoTotalCentavos,
          itens: cart.map((c) => ({
            variacaoId: c.variacaoId,
            quantidade: c.quantidade,
            descontoItemCentavos: c.descontoItemCentavos,
          })),
          pagamentos: offlinePayments,
        },
      });

      const updatedCache = await decrementCachedStock(
        cart.map((c) => ({ variacaoId: c.variacaoId, quantidade: c.quantidade }))
      );
      if (updatedCache) {
        setCachedProducts(updatedCache);
        setProducts(updatedCache);
      }

      const queue = await listPendingOfflineSales();
      setPendingOfflineCount(queue.length);

      const sellerObj = vendedores.find((v) => v.id === vendedorId);
      const clientObj = clientes.find((c) => c.id === clienteId);

      setReceiptData({
        loja: lojaInfo,
        venda: {
          numeroVenda: Number(String(Date.now()).slice(-6)),
          criadoEm: criadoEmOffline,
          operadorNome: `${user?.nome || "Caixa"} (OFFLINE)`,
          vendedorNome: sellerObj?.nome || null,
          clienteNome: clientObj?.nome || null,
          subtotalCentavos,
          descontoItensCentavos,
          descontoTotalCentavos,
          totalLiquidoCentavos,
          trocoCentavos: trocoOffline,
        },
        itens: cart.map((c) => ({
          sku: c.sku,
          produtoNome: c.produtoNome,
          cor: c.cor,
          tamanho: c.tamanho,
          quantidade: c.quantidade,
          precoUnitarioCentavos: c.precoUnitarioCentavos,
          subtotalLiquidoCentavos:
            c.precoUnitarioCentavos * c.quantidade - c.descontoItemCentavos,
        })),
        pagamentos: offlinePayments,
      });

      setShowPaymentModal(false);
      setCart([]);
      setDescontoTotalCentavos(0);
      setPinAuth(null);
      notify(
        "ok",
        `Venda salva na Fila Offline (${queue.length} pendente). Será sincronizada quando a internet voltar.`
      );
    };

    setSubmittingSale(true);
    try {
      if (!isOnline) {
        await finalizeOffline();
        return;
      }

      const res = await fetch("/api/vendas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vendedorId,
          clienteId,
          descontoTotalCentavos,
          trocaImediataId: trocaImediata?.trocaId ?? null,
          autorizacaoPin: pinAuth,
          itens: cart.map((c) => ({
            variacaoId: c.variacaoId,
            quantidade: c.quantidade,
            descontoItemCentavos: c.descontoItemCentavos,
          })),
          pagamentos: payments.length > 0 ? payments : [{ metodo: "CASH", valorCentavos: 0 }],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify("error", data.error || "Erro ao finalizar venda.");
        return;
      }

      // Buscar dados completos para recibo térmico 80mm
      const detailRes = await fetch(`/api/vendas/${data.vendaId}`);
      const detail = await detailRes.json();
      setReceiptData({
        ...detail,
        valeGerado: data.excessExchangeVoucher || null,
      });

      // Atualiza também o cache offline (IndexedDB) para não ficar defasado se a internet cair depois
      const updatedCache = await decrementCachedStock(
        cart.map((c) => ({ variacaoId: c.variacaoId, quantidade: c.quantidade }))
      );
      if (updatedCache) {
        setCachedProducts(updatedCache);
      }

      // Reset carrinho
      setShowPaymentModal(false);
      setCart([]);
      setDescontoTotalCentavos(0);
      setPinAuth(null);
      setTrocaImediata(null);
      if (trocaIdParam) router.replace("/pdv");
      searchCatalog("", selectedCatId);
      notify("ok", `Venda #${data.numeroVenda} finalizada!`);
    } catch {
      // Queda repentina de internet durante o envio -> salva em contingência offline
      setIsOnline(false);
      await finalizeOffline();
    } finally {
      setSubmittingSale(false);
    }
  }

  async function handleCreateQuickClient(e: FormEvent) {
    e.preventDefault();
    if (!newClientName.trim()) return;
    const res = await fetch("/api/clientes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome: newClientName.trim(),
        cpf: newClientCpf.trim() || null,
        telefone: newClientPhone.trim() || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      notify("error", data.error || "Erro ao cadastrar cliente.");
      return;
    }
    setClientes((prev) => [...prev, data.cliente]);
    setClienteId(data.cliente.id);
    setNewClientName("");
    setNewClientCpf("");
    setNewClientPhone("");
    setShowClientModal(false);
    focusSearch();
  }

  // Tela bloqueante de Abertura de Caixa
  if (sessionOpen === null) {
    return (
      <div className="flex h-[80vh] items-center justify-center text-slate-500">
        Carregando frente de caixa...
      </div>
    );
  }

  if (!sessionOpen) {
    return (
      <div className="flex min-h-[80vh] items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg">
          <div className="mb-4 flex items-center gap-3 text-indigo-600">
            <Vault className="h-7 w-7" />
            <div>
              <h1 className="text-xl font-bold text-slate-900">
                Abertura de Caixa
              </h1>
              <p className="text-xs text-slate-500">
                Operador: {user?.nome} · {new Date().toLocaleString("pt-BR")}
              </p>
            </div>
          </div>
          <p className="mb-4 text-sm text-slate-600">
            Informe o fundo de troco inicial em dinheiro na gaveta para liberar o
            PDV.
          </p>
          <form onSubmit={handleOpenCash} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Fundo de Troco (R$)
              </label>
              <input
                type="text"
                autoFocus
                required
                value={fundoInicialInput}
                onChange={(e) => setFundoInicialInput(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-lg font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={openingCash}
              className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {openingCash ? "Abrindo..." : "Abrir Caixa"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const selectedSeller = vendedores.find((v) => v.id === vendedorId);
  const selectedClient = clientes.find((c) => c.id === clienteId);

  return (
    <div className="relative flex h-[calc(100vh-52px)] flex-col">
      {toast && (
        <div
          className={`no-print fixed right-4 top-16 z-50 rounded-lg px-4 py-2.5 text-sm font-semibold text-white shadow-lg ${
            toast.type === "error" ? "bg-red-600" : "bg-emerald-600"
          }`}
        >
          {toast.text}
        </div>
      )}

      {/* Barra de Status Online / Modo Offline (Contingência) */}
      <div
        className={`no-print flex items-center justify-between px-4 py-1.5 text-xs font-semibold ${
          isOnline
            ? "bg-emerald-50 text-emerald-800 border-b border-emerald-200"
            : "bg-amber-100 text-amber-900 border-b border-amber-300"
        }`}
      >
        <div className="flex items-center gap-2">
          {isOnline ? (
            <>
              <Wifi className="h-3.5 w-3.5 text-emerald-600" />
              <span>Online · Catálogo sincronizado em cache local (pronto para contingência)</span>
            </>
          ) : (
            <>
              <WifiOff className="h-3.5 w-3.5 text-amber-700" />
              <span>
                Modo Offline (Contingência) — Vendas serão salvas localmente e enviadas ao Dashboard assim que a internet voltar
              </span>
            </>
          )}
        </div>
        {pendingOfflineCount > 0 && (
          <div className="flex items-center gap-2">
            <span className="rounded-full bg-amber-600 px-2.5 py-0.5 text-white">
              {pendingOfflineCount} venda(s) na fila
            </span>
            {isOnline && (
              <button
                type="button"
                disabled={syncingOffline}
                onClick={syncPendingSales}
                className="flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3 w-3 ${syncingOffline ? "animate-spin" : ""}`}
                />
                {syncingOffline ? "Sincronizando..." : "Sincronizar Agora"}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Layout 2 colunas */}
      <div className="no-print grid flex-1 grid-cols-1 gap-4 overflow-hidden p-4 lg:grid-cols-12">
        {/* Coluna Esquerda: Busca + Grade */}
        <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-7">
          <div className="border-b border-slate-200 p-3">
            <form onSubmit={handleSearchSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Barcode className="pointer-events-none absolute left-3 top-2.5 h-5 w-5 text-slate-400" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    if (e.target.value.length === 0 || e.target.value.length >= 2) {
                      searchCatalog(e.target.value.trim(), selectedCatId);
                    }
                  }}
                  placeholder="Bipe o código de barras, digite o SKU ou busque por nome (F2)..."
                  className="w-full rounded-lg border border-slate-300 py-2 pl-10 pr-3 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                />
              </div>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Buscar
              </button>
            </form>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedCatId(0)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  selectedCatId === 0
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                Todas
              </button>
              {categorias.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCatId(c.id)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    selectedCatId === c.id
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                  }`}
                >
                  {c.nome}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto p-3">
            {products.length === 0 ? (
              <p className="py-12 text-center text-sm text-slate-400">
                Nenhum produto encontrado.
              </p>
            ) : (
              products.map((prod) => (
                <div
                  key={prod.id}
                  className="rounded-xl border border-slate-200 p-3"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {prod.nome}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {prod.categoriaNome}
                        {prod.referencia ? ` · Ref: ${prod.referencia}` : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {prod.variacoes.map((v) => {
                      const outOfStock =
                        !config.permitirEstoqueNegativo && v.estoqueAtual <= 0;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          disabled={outOfStock}
                          onClick={() =>
                            addVariationToCart({
                              variacaoId: v.id,
                              produtoNome: prod.nome,
                              cor: v.cor,
                              tamanho: v.tamanho,
                              sku: v.sku,
                              precoVendaCentavos: v.precoVendaCentavos,
                              estoqueAtual: v.estoqueAtual,
                            })
                          }
                          className={`flex flex-col rounded-lg border px-3 py-1.5 text-left text-xs transition ${
                            outOfStock
                              ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through"
                              : "border-slate-300 bg-white hover:border-indigo-500 hover:bg-indigo-50"
                          }`}
                        >
                          <span className="font-semibold text-slate-800">
                            {v.cor === "Padrão" && v.tamanho === "ÚNICO"
                              ? "Unidade"
                              : `${v.cor} · ${v.tamanho}`}
                          </span>
                          <span className="font-bold text-indigo-700">
                            {formatBRL(v.precoVendaCentavos)}
                          </span>
                          <span className="text-[10px] text-slate-500">
                            Est: {v.estoqueAtual} · {v.sku}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Coluna Direita: Carrinho e Totais */}
        <section className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-5">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
            <h2 className="text-sm font-bold text-slate-900">
              Cupom / Carrinho ({cart.reduce((a, i) => a + i.quantidade, 0)}{" "}
              peças)
            </h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowSellerModal(true)}
                className="flex items-center gap-1 rounded bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
              >
                <UserCheck className="h-3.5 w-3.5" />
                {selectedSeller ? selectedSeller.nome : "Vendedor (F8)"}
              </button>
              <button
                type="button"
                onClick={() => setShowClientModal(true)}
                className="flex items-center gap-1 rounded bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {selectedClient ? selectedClient.nome : "Cliente (F9)"}
              </button>
            </div>
          </div>

          {trocaImediata ? (
            <div className="flex items-center justify-between bg-emerald-50 px-4 py-2 text-xs text-emerald-800">
              <span>
                Crédito de Troca #{trocaImediata.trocaId} disponível:{" "}
                <strong>{formatBRL(trocaImediata.creditoCentavos)}</strong>
              </span>
              <button
                type="button"
                onClick={() => setTrocaImediata(null)}
                className="text-emerald-700 underline"
              >
                Desvincular
              </button>
            </div>
          ) : trocasPendentes.length > 0 ? (
            <div className="flex items-center justify-between bg-amber-50 px-4 py-2 text-xs text-amber-900">
              <span>
                Troca pendente #{trocasPendentes[0].trocaId} (Venda #
                {trocasPendentes[0].numeroVendaOrigem}):{" "}
                <strong>{formatBRL(trocasPendentes[0].creditoCentavos)}</strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  setTrocaImediata({
                    trocaId: trocasPendentes[0].trocaId,
                    creditoCentavos: trocasPendentes[0].creditoCentavos,
                  })
                }
                className="font-semibold text-amber-800 underline"
              >
                Retomar crédito
              </button>
            </div>
          ) : null}

          <div className="flex-1 divide-y divide-slate-100 overflow-y-auto px-4">
            {cart.length === 0 ? (
              <p className="py-16 text-center text-sm text-slate-400">
                Bipe uma peça ou clique na grade à esquerda para iniciar a venda.
              </p>
            ) : (
              cart.map((item, idx) => (
                <div
                  key={item.variacaoId}
                  onClick={() => setSelectedCartIdx(idx)}
                  className={`flex items-center justify-between gap-2 py-2.5 ${
                    selectedCartIdx === idx ? "rounded bg-indigo-50/60 px-2" : ""
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {item.produtoNome}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.cor} · Tam {item.tamanho} · {item.sku} ·{" "}
                      {formatBRL(item.precoUnitarioCentavos)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCart((prev) =>
                          prev
                            .map((c, i) =>
                              i === idx
                                ? { ...c, quantidade: c.quantidade - 1 }
                                : c
                            )
                            .filter((c) => c.quantidade > 0)
                        );
                      }}
                      className="rounded border border-slate-300 p-1 hover:bg-slate-100"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-6 text-center text-sm font-bold">
                      {item.quantidade}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (
                          !config.permitirEstoqueNegativo &&
                          item.quantidade + 1 > item.estoqueAtual
                        ) {
                          notify("error", "Estoque máximo atingido.");
                          return;
                        }
                        setCart((prev) =>
                          prev.map((c, i) =>
                            i === idx
                              ? { ...c, quantidade: c.quantidade + 1 }
                              : c
                          )
                        );
                      }}
                      className="rounded border border-slate-300 p-1 hover:bg-slate-100"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <div className="w-20 text-right text-sm font-bold text-slate-900">
                    {formatBRL(
                      item.precoUnitarioCentavos * item.quantidade -
                        item.descontoItemCentavos
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setCart((prev) => prev.filter((_, i) => i !== idx));
                    }}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="border-t border-slate-200 bg-slate-50 p-4">
            <div className="space-y-1 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatBRL(subtotalCentavos)}</span>
              </div>
              {(descontoItensCentavos > 0 || descontoTotalCentavos > 0) && (
                <div className="flex justify-between text-amber-700">
                  <span>Descontos</span>
                  <span>
                    -{formatBRL(descontoItensCentavos + descontoTotalCentavos)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-xl font-extrabold text-slate-900">
                <span>Total Líquido</span>
                <span>{formatBRL(totalLiquidoCentavos)}</span>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => setShowDiscountModal(true)}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                <Percent className="h-4 w-4" />
                Desconto (F6)
              </button>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={openPaymentModal}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CreditCard className="h-4 w-4" />
                Pagar (F4)
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Barra de Atalhos */}
      <footer className="no-print flex flex-wrap items-center justify-center gap-4 border-t border-slate-200 bg-white px-4 py-1.5 text-xs text-slate-500">
        <span><strong>F2</strong> Buscar/Bipar</span>
        <span><strong>F4</strong> Pagamento</span>
        <span><strong>F6</strong> Desconto</span>
        <span><strong>F8</strong> Vendedor</span>
        <span><strong>F9</strong> Cliente</span>
        <span><strong>DEL</strong> Remover Item</span>
        <span><strong>ESC</strong> Fechar Modal</span>
      </footer>

      {/* Modal Desconto (F6) */}
      {showDiscountModal && (
        <div className="no-print fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Aplicar Desconto</h3>
              <button onClick={() => setShowDiscountModal(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            {selectedCartIdx >= 0 && cart[selectedCartIdx] && (
              <div className="mb-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => setDiscountScope("TOTAL")}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
                    discountScope === "TOTAL"
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  Total da Venda
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountScope("ITEM")}
                  className={`flex-1 rounded-lg py-1.5 text-xs font-semibold ${
                    discountScope === "ITEM"
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  Item ({cart[selectedCartIdx].sku})
                </button>
              </div>
            )}
            <div className="mb-3 flex gap-2">
              <button
                type="button"
                onClick={() => setDiscountMode("BRL")}
                className={`flex-1 rounded-lg py-1.5 text-sm font-semibold ${
                  discountMode === "BRL"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                Em R$
              </button>
              <button
                type="button"
                onClick={() => setDiscountMode("PCT")}
                className={`flex-1 rounded-lg py-1.5 text-sm font-semibold ${
                  discountMode === "PCT"
                    ? "bg-indigo-600 text-white"
                    : "bg-slate-100 text-slate-700"
                }`}
              >
                Em %
              </button>
            </div>
            <form onSubmit={handleApplyDiscount} className="space-y-3">
              <input
                type="text"
                autoFocus
                value={discountInput}
                onChange={(e) => setDiscountInput(e.target.value)}
                placeholder={discountMode === "BRL" ? "Ex: 15,00" : "Ex: 10"}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-lg font-bold"
              />
              <p className="text-xs text-slate-500">
                Limite sem PIN: {config.limiteDescontoPct}%
              </p>
              <button
                type="submit"
                className="w-full rounded-lg bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                Aplicar Desconto
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal PIN para Desconto acima do limite */}
      <ModalPin
        open={showPinModal}
        title="Desconto Acima do Limite"
        description={`Este desconto excede o limite de ${config.limiteDescontoPct}%. Solicite a autorização de um Gerente ou Administrador.`}
        onClose={() => setShowPinModal(false)}
        onConfirm={(auth) => {
          if (pendingDiscountAction?.scope === "ITEM" && pendingDiscountAction.itemIdx >= 0) {
            const idxTarget = pendingDiscountAction.itemIdx;
            const centsTarget = pendingDiscountAction.cents;
            setCart((prev) =>
              prev.map((c, idx) =>
                idx === idxTarget ? { ...c, descontoItemCentavos: centsTarget } : c
              )
            );
          } else if (pendingDiscountAction) {
            setDescontoTotalCentavos(pendingDiscountAction.cents);
          }
          // Define pinAuth após atualização do desconto
          setTimeout(() => setPinAuth(auth), 0);
          setShowPinModal(false);
          setDiscountInput("");
          focusSearch();
        }}
      />

      {/* Modal Vendedor (F8) */}
      {showSellerModal && (
        <div className="no-print fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Selecionar Vendedor</h3>
              <button onClick={() => setShowSellerModal(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  setVendedorId(null);
                  setShowSellerModal(false);
                }}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-left text-sm hover:bg-slate-50"
              >
                Sem vendedor
              </button>
              {vendedores.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    setVendedorId(v.id);
                    setShowSellerModal(false);
                  }}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-sm font-medium ${
                    vendedorId === v.id
                      ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {v.nome}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Cliente (F9) */}
      {showClientModal && (
        <div className="no-print fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Cliente da Venda</h3>
              <button onClick={() => setShowClientModal(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="mb-4 max-h-40 space-y-1.5 overflow-y-auto">
              <button
                type="button"
                onClick={() => {
                  setClienteId(null);
                  setShowClientModal(false);
                }}
                className="w-full rounded border border-slate-200 px-3 py-1.5 text-left text-xs hover:bg-slate-50"
              >
                Consumidor não identificado
              </button>
              {clientes.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    setClienteId(c.id);
                    setShowClientModal(false);
                  }}
                  className="w-full rounded border border-slate-200 px-3 py-1.5 text-left text-xs hover:bg-indigo-50"
                >
                  <strong>{c.nome}</strong> {c.cpf ? `· ${c.cpf}` : ""}
                </button>
              ))}
            </div>

            <form
              onSubmit={handleCreateQuickClient}
              className="space-y-2 border-t border-slate-200 pt-3"
            >
              <p className="text-xs font-semibold text-slate-700">
                Cadastro Rápido
              </p>
              <input
                type="text"
                required
                placeholder="Nome completo"
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="CPF (opcional)"
                  value={newClientCpf}
                  onChange={(e) => setNewClientCpf(e.target.value)}
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="Telefone"
                  value={newClientPhone}
                  onChange={(e) => setNewClientPhone(e.target.value)}
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-indigo-600 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Salvar e Selecionar
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal Multi-Pagamento (F4) */}
      {showPaymentModal && (
        <div className="no-print fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                Pagamento da Venda
              </h3>
              <button onClick={() => setShowPaymentModal(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="mb-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-100 p-3 text-center">
              <div>
                <p className="text-xs text-slate-500">Total</p>
                <p className="text-base font-bold">
                  {formatBRL(totalLiquidoCentavos)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Pago</p>
                <p className="text-base font-bold text-emerald-700">
                  {formatBRL(totalPaidCentavos)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Restante</p>
                <p className="text-base font-bold text-indigo-700">
                  {formatBRL(remainingToPay)}
                </p>
              </div>
            </div>

            {remainingToPay > 0 && (
              <div className="mb-4 space-y-3 rounded-xl border border-slate-200 p-3">
                <div className="grid grid-cols-5 gap-1.5">
                  {(
                    [
                      ["PIX", "Pix"],
                      ["CASH", "Dinheiro"],
                      ["DEBIT_CARD", "Débito"],
                      ["CREDIT_CARD", "Crédito"],
                      ["STORE_CREDIT", "Vale-Troca"],
                    ] as const
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayMethod(m)}
                      className={`rounded-lg py-2 text-xs font-semibold ${
                        payMethod === m
                          ? "bg-indigo-600 text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {payMethod === "STORE_CREDIT" && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Código do Vale-Troca (ex: VT-...)"
                      value={voucherCodeInput}
                      onChange={(e) => setVoucherCodeInput(e.target.value)}
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm uppercase"
                    />
                    <button
                      type="button"
                      onClick={handleValidateVoucher}
                      className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      Validar
                    </button>
                  </div>
                )}
                {voucherInfo && (
                  <p className="text-xs text-emerald-700">
                    Vale {voucherInfo.codigo} válido! Saldo:{" "}
                    <strong>{formatBRL(voucherInfo.saldoAtualCentavos)}</strong>
                  </p>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs text-slate-500">
                      Valor a aplicar (R$)
                    </label>
                    <input
                      type="text"
                      value={payAmountInput}
                      onChange={(e) => setPayAmountInput(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold"
                    />
                  </div>

                  {payMethod === "CASH" && (
                    <div>
                      <label className="text-xs text-slate-500">
                        Valor entregue (R$)
                      </label>
                      <input
                        type="text"
                        value={payCashReceivedInput}
                        onChange={(e) => setPayCashReceivedInput(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold"
                      />
                    </div>
                  )}

                  {(payMethod === "DEBIT_CARD" ||
                    payMethod === "CREDIT_CARD") && (
                    <div>
                      <label className="text-xs text-slate-500">
                        Bandeira (opcional)
                      </label>
                      <input
                        type="text"
                        placeholder="Visa / Master / Elo"
                        value={payBandeira}
                        onChange={(e) => setPayBandeira(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                  )}
                </div>

                {payMethod === "CREDIT_CARD" && (
                  <div>
                    <label className="text-xs text-slate-500">Parcelas</label>
                    <select
                      value={payParcelas}
                      onChange={(e) => setPayParcelas(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                    >
                      {Array.from({ length: 12 }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          {n}x
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleAddPayment}
                  className="w-full rounded-lg bg-slate-900 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  + Adicionar Forma de Pagamento
                </button>
              </div>
            )}

            {payments.length > 0 && (
              <div className="mb-4 space-y-1.5">
                <p className="text-xs font-semibold text-slate-600">
                  Pagamentos lançados:
                </p>
                {payments.map((p, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-sm"
                  >
                    <span>
                      {p.metodo}
                      {p.valeTrocaCodigo ? ` (${p.valeTrocaCodigo})` : ""}
                      {p.metodo === "CREDIT_CARD" ? ` ${p.parcelas}x` : ""}
                    </span>
                    <div className="flex items-center gap-2">
                      <strong>{formatBRL(p.valorCentavos)}</strong>
                      {p.metodo !== "EXCHANGE_CREDIT" && (
                        <button
                          type="button"
                          onClick={() =>
                            setPayments((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-red-500 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={remainingToPay > 0 || submittingSale}
              onClick={handleFinalizeSale}
              className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {submittingSale ? "Finalizando..." : "Confirmar e Emitir Recibo"}
            </button>
          </div>
        </div>
      )}

      {/* Modal Recibo Térmico 80mm / 58mm */}
      {receiptData && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:static print:bg-white print:p-0">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl print:max-h-none print:max-w-none print:p-0 print:shadow-none">
            <div className="no-print mb-3 flex items-center justify-between">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setReceiptWidth("80mm")}
                  className={`rounded px-2.5 py-1 text-xs font-semibold ${
                    receiptWidth === "80mm"
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  80mm
                </button>
                <button
                  type="button"
                  onClick={() => setReceiptWidth("58mm")}
                  className={`rounded px-2.5 py-1 text-xs font-semibold ${
                    receiptWidth === "58mm"
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  58mm
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReceiptData(null);
                    focusSearch();
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700"
                >
                  Fechar
                </button>
              </div>
            </div>
            <ReciboTermico80mm data={receiptData} width={receiptWidth} />
          </div>
        </div>
      )}
    </div>
  );
}

export default function PdvPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm text-slate-500">Carregando PDV...</div>}>
      <PdvContent />
    </Suspense>
  );
}
