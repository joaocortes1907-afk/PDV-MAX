"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Plus, Printer, Tag } from "lucide-react";
import {
  formatBRL,
  generateColorCode,
  parseBRLToCents,
} from "@/lib/money";
import {
  EtiquetaProduto,
  type LabelItem,
} from "@/components/print/EtiquetaProduto";

interface ProductRow {
  id: number;
  nome: string;
  referencia: string | null;
  categoriaNome: string;
  genero: string;
  variacoes: Array<{
    id: number;
    cor: string;
    tamanho: string;
    sku: string;
    codigoBarras: string | null;
    precoCustoCentavos?: number;
    precoVendaCentavos: number;
    estoqueAtual: number;
  }>;
}

export default function AdminProdutosPage() {
  const [userRole, setUserRole] = useState<string>("MANAGER");
  const [categorias, setCategorias] = useState<Array<{ id: number; nome: string }>>([]);
  const [produtos, setProdutos] = useState<ProductRow[]>([]);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  // Novo produto pai (ou produto simples em 1 clique)
  const [nome, setNome] = useState("");
  const [categoriaId, setCategoriaId] = useState<number>(0);
  const [referencia, setReferencia] = useState("");
  const [marcaColecao, setMarcaColecao] = useState("");
  const [genero, setGenero] = useState("UNISSEX");
  const [produtoSimples, setProdutoSimples] = useState(false);
  const [simplesCusto, setSimplesCusto] = useState("0,00");
  const [simplesVenda, setSimplesVenda] = useState("49,90");
  const [simplesEstoque, setSimplesEstoque] = useState("10");
  const [simplesBarcode, setSimplesBarcode] = useState("");

  // Gerador de grade
  const [gradeProdutoId, setGradeProdutoId] = useState<number>(0);
  const [coresInput, setCoresInput] = useState("Preto, Branco");
  const [tamanhosInput, setTamanhosInput] = useState("P, M, G");
  const [precoCusto, setPrecoCusto] = useState("30,00");
  const [precoVenda, setPrecoVenda] = useState("89,90");
  const [estoqueInicial, setEstoqueInicial] = useState("5");

  // Etiquetas para impressão
  const [labelsToPrint, setLabelsToPrint] = useState<LabelItem[]>([]);

  const loadData = useCallback(async () => {
    const [meRes, cRes, pRes] = await Promise.all([
      fetch("/api/auth/me"),
      fetch("/api/categorias"),
      fetch("/api/produtos"),
    ]);
    const meData = await meRes.json();
    if (meData.user?.perfil) setUserRole(meData.user.perfil);
    const cData = await cRes.json();
    const pData = await pRes.json();
    const cats = cData.categorias || [];
    setCategorias(cats);
    if (cats.length > 0 && categoriaId === 0) setCategoriaId(cats[0].id);
    const prods = pData.produtos || [];
    setProdutos(prods);
    if (prods.length > 0 && gradeProdutoId === 0) setGradeProdutoId(prods[0].id);
  }, [categoriaId, gradeProdutoId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreateProduct(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    const res = await fetch("/api/produtos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nome,
        categoriaId,
        referencia: referencia || null,
        marcaColecao: marcaColecao || null,
        genero,
        itemUnico: produtoSimples
          ? {
              precoCustoCentavos:
                userRole === "ADMIN" ? parseBRLToCents(simplesCusto) : 0,
              precoVendaCentavos: parseBRLToCents(simplesVenda),
              estoqueInicial: Math.max(0, Number(simplesEstoque) || 0),
              estoqueMinimo: 2,
              codigoBarras: simplesBarcode.trim() || null,
            }
          : null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Erro ao criar produto.");
      return;
    }
    setNome("");
    setReferencia("");
    setMarcaColecao("");
    setSimplesBarcode("");
    setGradeProdutoId(data.produto.id);
    setMsg(
      produtoSimples
        ? `Produto simples "${data.produto.nome}" cadastrado com SKU e código de barras prontos para venda!`
        : `Produto "${data.produto.nome}" cadastrado! Agora gere a grade abaixo.`
    );
    loadData();
  }

  async function handleGenerateGrade(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMsg("");
    const cores = coresInput
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const tamanhos = tamanhosInput
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

    if (!gradeProdutoId || cores.length === 0 || tamanhos.length === 0) {
      setError("Informe produto, ao menos uma cor e um tamanho.");
      return;
    }

    const variacoes = [];
    for (const cor of cores) {
      for (const tamanho of tamanhos) {
        variacoes.push({
          cor,
          siglaCor: generateColorCode(cor),
          tamanho,
          precoCustoCentavos:
            userRole === "ADMIN" ? parseBRLToCents(precoCusto) : 0,
          precoVendaCentavos: parseBRLToCents(precoVenda),
          estoqueInicial: Math.max(0, Number(estoqueInicial) || 0),
          estoqueMinimo: 2,
        });
      }
    }

    const res = await fetch(`/api/produtos/${gradeProdutoId}/grade`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ variacoes }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Erro ao gerar grade.");
      return;
    }
    setMsg(`${data.variacoes.length} variações geradas com SKU e código de barras!`);
    loadData();
  }

  return (
    <div className="space-y-6">
      <div className="no-print">
        <h1 className="text-2xl font-bold text-slate-900">
          Produtos, Grade (Cor × Tamanho) e Etiquetas
        </h1>
      </div>

      {error && (
        <div className="no-print rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">
          {error}
        </div>
      )}
      {msg && (
        <div className="no-print rounded-lg bg-emerald-50 px-4 py-2 text-sm text-emerald-700">
          {msg}
        </div>
      )}

      <div className="no-print grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Form Produto Pai */}
        <form
          onSubmit={handleCreateProduct}
          className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
            <Plus className="h-4 w-4 text-indigo-600" />
            1. Novo Produto (Simples ou com Grade)
          </h2>
          <label className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={produtoSimples}
              onChange={(e) => setProdutoSimples(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Produto simples (item único — sem grade de Cor × Tamanho)
          </label>
          <input
            type="text"
            required
            placeholder="Nome do produto (ex: Perfume 100ml, Caderno, Jaqueta)"
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={categoriaId}
              onChange={(e) => setCategoriaId(Number(e.target.value))}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {categorias.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
            <select
              value={genero}
              onChange={(e) => setGenero(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="UNISSEX">Geral / Unissex</option>
              <option value="FEMININO">Feminino</option>
              <option value="MASCULINO">Masculino</option>
              <option value="INFANTIL">Infantil</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              placeholder="Referência (opcional)"
              value={referencia}
              onChange={(e) => setReferencia(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              placeholder="Marca / Coleção"
              value={marcaColecao}
              onChange={(e) => setMarcaColecao(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          {produtoSimples && (
            <div className="space-y-2 rounded-lg border border-indigo-200 bg-indigo-50/50 p-3">
              <div className={`grid gap-2 ${userRole === "ADMIN" ? "grid-cols-3" : "grid-cols-2"}`}>
                {userRole === "ADMIN" && (
                  <div>
                    <label className="text-xs text-slate-600">Custo (R$)</label>
                    <input
                      type="text"
                      value={simplesCusto}
                      onChange={(e) => setSimplesCusto(e.target.value)}
                      className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                    />
                  </div>
                )}
                <div>
                  <label className="text-xs text-slate-600">Venda (R$)</label>
                  <input
                    type="text"
                    required
                    value={simplesVenda}
                    onChange={(e) => setSimplesVenda(e.target.value)}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="text-xs text-slate-600">Estoque Ini.</label>
                  <input
                    type="number"
                    min={0}
                    value={simplesEstoque}
                    onChange={(e) => setSimplesEstoque(e.target.value)}
                    className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                  />
                </div>
              </div>
              <input
                type="text"
                placeholder="Código de barras (deixe vazio para gerar EAN automático)"
                value={simplesBarcode}
                onChange={(e) => setSimplesBarcode(e.target.value)}
                className="w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          )}
          <button
            type="submit"
            className="w-full rounded-lg bg-indigo-600 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
          >
            {produtoSimples ? "Cadastrar Produto Simples" : "Cadastrar Produto Pai"}
          </button>
        </form>

        {/* Gerador de Grade */}
        <form
          onSubmit={handleGenerateGrade}
          className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="flex items-center gap-1.5 text-base font-bold text-slate-900">
            <Tag className="h-4 w-4 text-emerald-600" />
            2. Gerar Grade em Lote (Cor × Tamanho)
          </h2>
          <select
            value={gradeProdutoId}
            onChange={(e) => setGradeProdutoId(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            {produtos.map((p) => (
              <option key={p.id} value={p.id}>
                #{p.id} — {p.nome}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs text-slate-500">
                Cores (separadas por vírgula)
              </label>
              <input
                type="text"
                value={coresInput}
                onChange={(e) => setCoresInput(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">
                Tamanhos (separados por vírgula)
              </label>
              <input
                type="text"
                value={tamanhosInput}
                onChange={(e) => setTamanhosInput(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <div className={`grid gap-2 ${userRole === "ADMIN" ? "grid-cols-3" : "grid-cols-2"}`}>
            {userRole === "ADMIN" && (
              <div>
                <label className="text-xs text-slate-500">Custo (R$)</label>
                <input
                  type="text"
                  value={precoCusto}
                  onChange={(e) => setPrecoCusto(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
              </div>
            )}
            <div>
              <label className="text-xs text-slate-500">Venda (R$)</label>
              <input
                type="text"
                value={precoVenda}
                onChange={(e) => setPrecoVenda(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold"
              />
            </div>
            <div>
              <label className="text-xs text-slate-500">Estoque Ini.</label>
              <input
                type="number"
                min={0}
                value={estoqueInicial}
                onChange={(e) => setEstoqueInicial(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <button
            type="submit"
            className="w-full rounded-lg bg-emerald-600 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Gerar Combinações (SKU + EAN)
          </button>
        </form>
      </div>

      {/* Lista de Produtos e Variações */}
      <div className="no-print space-y-4">
        {produtos.map((p) => (
          <div
            key={p.id}
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-slate-900">
                  {p.nome}{" "}
                  <span className="text-xs font-normal text-slate-500">
                    ({p.categoriaNome} · {p.genero})
                  </span>
                </h3>
              </div>
              {p.variacoes.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setLabelsToPrint(
                      p.variacoes
                        .filter((v) => v.codigoBarras)
                        .map((v) => ({
                          produtoNome: p.nome,
                          cor: v.cor,
                          tamanho: v.tamanho,
                          sku: v.sku,
                          codigoBarras: v.codigoBarras!,
                          precoVendaCentavos: v.precoVendaCentavos,
                        }))
                    )
                  }
                  className="flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Etiquetas da Grade
                </button>
              )}
            </div>

            {p.variacoes.length === 0 ? (
              <p className="text-xs text-slate-400">
                Nenhuma variação cadastrada ainda.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-1.5">SKU</th>
                      <th className="py-1.5">Cód. Barras</th>
                      <th className="py-1.5">Cor</th>
                      <th className="py-1.5">Tam</th>
                      <th className="py-1.5">Venda</th>
                      <th className="py-1.5">Estoque</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {p.variacoes.map((v) => (
                      <tr key={v.id}>
                        <td className="py-1.5 font-mono font-semibold">
                          {v.sku}
                        </td>
                        <td className="py-1.5 font-mono text-slate-500">
                          {v.codigoBarras || "—"}
                        </td>
                        <td className="py-1.5">{v.cor}</td>
                        <td className="py-1.5 font-bold">{v.tamanho}</td>
                        <td className="py-1.5 font-semibold">
                          {formatBRL(v.precoVendaCentavos)}
                        </td>
                        <td className="py-1.5 font-bold">{v.estoqueAtual}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Área de Impressão de Etiquetas */}
      {labelsToPrint.length > 0 && (
        <div className="rounded-xl border border-indigo-200 bg-white p-5">
          <div className="no-print mb-3 flex items-center justify-between">
            <h3 className="font-bold text-slate-900">
              Pré-visualização de Etiquetas ({labelsToPrint.length})
            </h3>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Printer className="h-3.5 w-3.5" />
                Imprimir Etiquetas
              </button>
              <button
                type="button"
                onClick={() => setLabelsToPrint([])}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
              >
                Fechar
              </button>
            </div>
          </div>
          <div className="thermal-labels grid grid-cols-2 gap-3 sm:grid-cols-3">
            {labelsToPrint.map((item, idx) => (
              <EtiquetaProduto key={idx} item={item} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
