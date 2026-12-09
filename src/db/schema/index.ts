import {
  bigint,
  boolean,
  date,
  datetime,
  decimal,
  index,
  int,
  json,
  mysqlTable,
  text,
  tinyint,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";
import { sql } from "drizzle-orm";

export type UserRole = "CASHIER" | "MANAGER" | "ADMIN";
export type ProductGender = "FEMININO" | "MASCULINO" | "INFANTIL" | "UNISSEX";
export type StockMoveType =
  | "ENTRADA_COMPRA"
  | "SAIDA_VENDA"
  | "ENTRADA_TROCA"
  | "AVARIA_TROCA"
  | "ENTRADA_CANCELAMENTO"
  | "AJUSTE_MANUAL";
export type CashSessionStatus = "OPEN" | "CLOSED";
export type CashMoveType = "SANGRIA" | "REFORCO" | "ESTORNO_CANCELAMENTO";
export type SaleStatus = "COMPLETED" | "CANCELLED";
export type PaymentMethod =
  | "CASH"
  | "PIX"
  | "DEBIT_CARD"
  | "CREDIT_CARD"
  | "STORE_CREDIT"
  | "EXCHANGE_CREDIT";
export type ExchangeItemCondition = "PERFECT" | "DEFECTIVE";
export type VoucherStatus = "ACTIVE" | "USED" | "EXPIRED" | "CANCELLED";

// 3.1. configuracoes_loja (singleton id = 1)
export const configuracoesLoja = mysqlTable("configuracoes_loja", {
  id: tinyint("id", { unsigned: true }).primaryKey().default(1),
  nomeLoja: varchar("nome_loja", { length: 150 }).notNull(),
  documentoLoja: varchar("documento_loja", { length: 30 }),
  telefoneLoja: varchar("telefone_loja", { length: 30 }),
  enderecoLoja: text("endereco_loja"),
  mensagemRecibo: varchar("mensagem_recibo", { length: 255 }),
  limiteDescontoPct: decimal("limite_desconto_pct", { precision: 5, scale: 2 })
    .notNull()
    .default("10.00"),
  prazoTrocaDias: int("prazo_troca_dias", { unsigned: true })
    .notNull()
    .default(30),
  validadeValeTrocaDias: int("validade_vale_troca_dias", { unsigned: true })
    .notNull()
    .default(90),
  comissaoPadraoPct: decimal("comissao_padrao_pct", { precision: 5, scale: 2 })
    .notNull()
    .default("3.00"),
  permitirEstoqueNegativo: boolean("permitir_estoque_negativo")
    .notNull()
    .default(false),
  atualizadoEm: datetime("atualizado_em", { fsp: 3 }).notNull(),
});

// 3.2. usuarios
export const usuarios = mysqlTable("usuarios", {
  id: bigint("id", { mode: "number", unsigned: true })
    .autoincrement()
    .primaryKey(),
  nome: varchar("nome", { length: 120 }).notNull(),
  email: varchar("email", { length: 150 }).notNull().unique(),
  senhaHash: varchar("senha_hash", { length: 255 }).notNull(),
  pinAutorizacaoHash: varchar("pin_autorizacao_hash", { length: 255 }),
  perfil: varchar("perfil", { length: 20 }).$type<UserRole>().notNull(),
  ativo: boolean("ativo").notNull().default(true),
  criadoEm: datetime("criado_em", { fsp: 3 }).notNull(),
  atualizadoEm: datetime("atualizado_em", { fsp: 3 }).notNull(),
});

// 3.3. vendedores
export const vendedores = mysqlTable("vendedores", {
  id: bigint("id", { mode: "number", unsigned: true })
    .autoincrement()
    .primaryKey(),
  nome: varchar("nome", { length: 120 }).notNull(),
  apelidoCodigo: varchar("apelido_codigo", { length: 30 }),
  comissaoPct: decimal("comissao_pct", { precision: 5, scale: 2 }),
  ativo: boolean("ativo").notNull().default(true),
  criadoEm: datetime("criado_em", { fsp: 3 }).notNull(),
});

// 3.4. clientes
export const clientes = mysqlTable("clientes", {
  id: bigint("id", { mode: "number", unsigned: true })
    .autoincrement()
    .primaryKey(),
  nome: varchar("nome", { length: 150 }).notNull(),
  telefone: varchar("telefone", { length: 30 }),
  cpf: varchar("cpf", { length: 14 }).unique(),
  dataNascimento: date("data_nascimento", { mode: "string" }),
  observacoes: text("observacoes"),
  ativo: boolean("ativo").notNull().default(true),
  criadoEm: datetime("criado_em", { fsp: 3 }).notNull(),
  atualizadoEm: datetime("atualizado_em", { fsp: 3 }).notNull(),
});

// 3.5. categorias
export const categorias = mysqlTable("categorias", {
  id: bigint("id", { mode: "number", unsigned: true })
    .autoincrement()
    .primaryKey(),
  nome: varchar("nome", { length: 100 }).notNull().unique(),
  descricao: varchar("descricao", { length: 255 }),
  ativo: boolean("ativo").notNull().default(true),
});

// 3.6. produtos
export const produtos = mysqlTable("produtos", {
  id: bigint("id", { mode: "number", unsigned: true })
    .autoincrement()
    .primaryKey(),
  categoriaId: bigint("categoria_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => categorias.id),
  referencia: varchar("referencia", { length: 50 }).unique(),
  nome: varchar("nome", { length: 150 }).notNull(),
  descricao: text("descricao"),
  marcaColecao: varchar("marca_colecao", { length: 100 }),
  genero: varchar("genero", { length: 20 })
    .$type<ProductGender>()
    .notNull()
    .default("UNISSEX"),
  ativo: boolean("ativo").notNull().default(true),
  criadoEm: datetime("criado_em", { fsp: 3 }).notNull(),
  atualizadoEm: datetime("atualizado_em", { fsp: 3 }).notNull(),
});

// 3.7. variacoes_produto
export const variacoesProduto = mysqlTable(
  "variacoes_produto",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    produtoId: bigint("produto_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => produtos.id),
    cor: varchar("cor", { length: 60 }).notNull(),
    siglaCor: varchar("sigla_cor", { length: 10 }).notNull(),
    tamanho: varchar("tamanho", { length: 20 }).notNull(),
    sku: varchar("sku", { length: 80 }).notNull().unique(),
    codigoBarras: varchar("codigo_barras", { length: 60 }).unique(),
    precoCustoCentavos: int("preco_custo_centavos", { unsigned: true })
      .notNull()
      .default(0),
    precoVendaCentavos: int("preco_venda_centavos", {
      unsigned: true,
    }).notNull(),
    estoqueAtual: int("estoque_atual").notNull().default(0),
    estoqueMinimo: int("estoque_minimo", { unsigned: true })
      .notNull()
      .default(2),
    ativo: boolean("ativo").notNull().default(true),
    ativoUnique: tinyint("ativo_unique").generatedAlwaysAs(
      sql`IF(ativo = 1, 1, NULL)`,
      { mode: "stored" }
    ),
    criadoEm: datetime("criado_em", { fsp: 3 }).notNull(),
    atualizadoEm: datetime("atualizado_em", { fsp: 3 }).notNull(),
  },
  (table) => [
    uniqueIndex("uq_variacao_ativa").on(
      table.produtoId,
      table.cor,
      table.tamanho,
      table.ativoUnique
    ),
    index("idx_var_prod_ativo").on(table.produtoId, table.ativo),
    index("idx_var_estoque").on(table.estoqueAtual, table.estoqueMinimo),
  ]
);

// 3.8. movimentacoes_estoque
export const movimentacoesEstoque = mysqlTable(
  "movimentacoes_estoque",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    variacaoId: bigint("variacao_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => variacoesProduto.id),
    usuarioId: bigint("usuario_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => usuarios.id),
    tipo: varchar("tipo", { length: 30 }).$type<StockMoveType>().notNull(),
    quantidade: int("quantidade").notNull(),
    saldoAnterior: int("saldo_anterior").notNull(),
    saldoPosterior: int("saldo_posterior").notNull(),
    referenciaOrigem: varchar("referencia_origem", { length: 100 }),
    motivo: varchar("motivo", { length: 255 }),
    criadoEm: datetime("criado_em", { fsp: 3 }).notNull(),
  },
  (table) => [
    index("idx_mov_est_var_data").on(table.variacaoId, table.criadoEm),
    index("idx_mov_est_tipo_data").on(table.tipo, table.criadoEm),
  ]
);

// 3.9. sessoes_caixa
export const sessoesCaixa = mysqlTable(
  "sessoes_caixa",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    usuarioAberturaId: bigint("usuario_abertura_id", {
      mode: "number",
      unsigned: true,
    })
      .notNull()
      .references(() => usuarios.id),
    usuarioFechamentoId: bigint("usuario_fechamento_id", {
      mode: "number",
      unsigned: true,
    }).references(() => usuarios.id),
    status: varchar("status", { length: 20 })
      .$type<CashSessionStatus>()
      .notNull()
      .default("OPEN"),
    statusOpenUnique: tinyint("status_open_unique").generatedAlwaysAs(
      sql`IF(status = 'OPEN', 1, NULL)`,
      { mode: "stored" }
    ),
    fundoInicialCentavos: bigint("fundo_inicial_centavos", {
      mode: "number",
    }).notNull(),
    dinheiroEsperadoCentavos: bigint("dinheiro_esperado_centavos", {
      mode: "number",
    }),
    dinheiroInformadoCentavos: bigint("dinheiro_informado_centavos", {
      mode: "number",
    }),
    pixEsperadoCentavos: bigint("pix_esperado_centavos", { mode: "number" }),
    pixInformadoCentavos: bigint("pix_informado_centavos", { mode: "number" }),
    debitoEsperadoCentavos: bigint("debito_esperado_centavos", {
      mode: "number",
    }),
    debitoInformadoCentavos: bigint("debito_informado_centavos", {
      mode: "number",
    }),
    creditoEsperadoCentavos: bigint("credito_esperado_centavos", {
      mode: "number",
    }),
    creditoInformadoCentavos: bigint("credito_informado_centavos", {
      mode: "number",
    }),
    valeTrocaTotalCentavos: bigint("vale_troca_total_centavos", {
      mode: "number",
    }),
    quebraCaixaCentavos: bigint("quebra_caixa_centavos", { mode: "number" }),
    observacoesFechamento: text("observacoes_fechamento"),
    abertoEm: datetime("aberto_em", { fsp: 3 }).notNull(),
    fechadoEm: datetime("fechado_em", { fsp: 3 }),
  },
  (table) => [
    uniqueIndex("uq_sessao_aberta_operador").on(
      table.usuarioAberturaId,
      table.statusOpenUnique
    ),
    index("idx_sessao_aberto_em").on(table.abertoEm),
  ]
);

// 3.11. vendas (declarada antes de movimentacoes_caixa por referência FK)
export const vendas = mysqlTable(
  "vendas",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    numeroVenda: bigint("numero_venda", { mode: "number", unsigned: true })
      .notNull()
      .unique(),
    clientSaleId: varchar("client_sale_id", { length: 64 }).unique(),
    sessaoCaixaId: bigint("sessao_caixa_id", {
      mode: "number",
      unsigned: true,
    })
      .notNull()
      .references(() => sessoesCaixa.id),
    usuarioId: bigint("usuario_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => usuarios.id),
    vendedorId: bigint("vendedor_id", {
      mode: "number",
      unsigned: true,
    }).references(() => vendedores.id),
    clienteId: bigint("cliente_id", {
      mode: "number",
      unsigned: true,
    }).references(() => clientes.id),
    status: varchar("status", { length: 20 })
      .$type<SaleStatus>()
      .notNull()
      .default("COMPLETED"),
    subtotalCentavos: int("subtotal_centavos", { unsigned: true }).notNull(),
    descontoItensCentavos: int("desconto_itens_centavos", { unsigned: true })
      .notNull()
      .default(0),
    descontoTotalCentavos: int("desconto_total_centavos", { unsigned: true })
      .notNull()
      .default(0),
    totalLiquidoCentavos: int("total_liquido_centavos", {
      unsigned: true,
    }).notNull(),
    creditoTrocaCentavos: int("credito_troca_centavos", { unsigned: true })
      .notNull()
      .default(0),
    trocoCentavos: int("troco_centavos", { unsigned: true })
      .notNull()
      .default(0),
    comissaoPctAplicada: decimal("comissao_pct_aplicada", {
      precision: 5,
      scale: 2,
    })
      .notNull()
      .default("0.00"),
    comissaoValorCentavos: int("comissao_valor_centavos", { unsigned: true })
      .notNull()
      .default(0),
    autorizadoPorId: bigint("autorizado_por_id", {
      mode: "number",
      unsigned: true,
    }).references(() => usuarios.id),
    canceladaPorId: bigint("cancelada_por_id", {
      mode: "number",
      unsigned: true,
    }).references(() => usuarios.id),
    motivoCancelamento: text("motivo_cancelamento"),
    canceladaEm: datetime("cancelada_em", { fsp: 3 }),
    criadoEm: datetime("criado_em", { fsp: 3 }).notNull(),
  },
  (table) => [
    index("idx_vendas_sessao_status").on(table.sessaoCaixaId, table.status),
    index("idx_vendas_data_status").on(table.criadoEm, table.status),
    index("idx_vendas_vendedor_data").on(table.vendedorId, table.criadoEm),
    index("idx_vendas_cliente").on(table.clienteId),
  ]
);

// 3.10. movimentacoes_caixa
export const movimentacoesCaixa = mysqlTable("movimentacoes_caixa", {
  id: bigint("id", { mode: "number", unsigned: true })
    .autoincrement()
    .primaryKey(),
  sessaoCaixaId: bigint("sessao_caixa_id", {
    mode: "number",
    unsigned: true,
  })
    .notNull()
    .references(() => sessoesCaixa.id),
  vendaId: bigint("venda_id", { mode: "number", unsigned: true }).references(
    () => vendas.id
  ),
  usuarioId: bigint("usuario_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => usuarios.id),
  autorizadoPorId: bigint("autorizado_por_id", {
    mode: "number",
    unsigned: true,
  }).references(() => usuarios.id),
  tipo: varchar("tipo", { length: 30 }).$type<CashMoveType>().notNull(),
  valorCentavos: int("valor_centavos", { unsigned: true }).notNull(),
  motivo: varchar("motivo", { length: 255 }).notNull(),
  criadoEm: datetime("criado_em", { fsp: 3 }).notNull(),
});

// 3.12. itens_venda
export const itensVenda = mysqlTable("itens_venda", {
  id: bigint("id", { mode: "number", unsigned: true })
    .autoincrement()
    .primaryKey(),
  vendaId: bigint("venda_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => vendas.id),
  variacaoId: bigint("variacao_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => variacoesProduto.id),
  quantidade: int("quantidade", { unsigned: true }).notNull(),
  precoUnitarioCentavos: int("preco_unitario_centavos", {
    unsigned: true,
  }).notNull(),
  precoCustoUnitarioCentavos: int("preco_custo_unitario_centavos", {
    unsigned: true,
  }).notNull(),
  descontoItemCentavos: int("desconto_item_centavos", { unsigned: true })
    .notNull()
    .default(0),
  descontoRateadoCentavos: int("desconto_rateado_centavos", { unsigned: true })
    .notNull()
    .default(0),
  subtotalLiquidoCentavos: int("subtotal_liquido_centavos", {
    unsigned: true,
  }).notNull(),
  quantidadeTrocada: int("quantidade_trocada", { unsigned: true })
    .notNull()
    .default(0),
});

// 3.14. trocas
export const trocas = mysqlTable("trocas", {
  id: bigint("id", { mode: "number", unsigned: true })
    .autoincrement()
    .primaryKey(),
  sessaoCaixaId: bigint("sessao_caixa_id", {
    mode: "number",
    unsigned: true,
  })
    .notNull()
    .references(() => sessoesCaixa.id),
  vendaOrigemId: bigint("venda_origem_id", {
    mode: "number",
    unsigned: true,
  })
    .notNull()
    .references(() => vendas.id),
  novaVendaId: bigint("nova_venda_id", {
    mode: "number",
    unsigned: true,
  }).references(() => vendas.id),
  usuarioId: bigint("usuario_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => usuarios.id),
  autorizadoPorId: bigint("autorizado_por_id", {
    mode: "number",
    unsigned: true,
  }).references(() => usuarios.id),
  creditoTotalCentavos: int("credito_total_centavos", {
    unsigned: true,
  }).notNull(),
  comissaoEstornadaCentavos: int("comissao_estornada_centavos", {
    unsigned: true,
  })
    .notNull()
    .default(0),
  foraDoPrazo: boolean("fora_do_prazo").notNull().default(false),
  observacoes: text("observacoes"),
  criadoEm: datetime("criado_em", { fsp: 3 }).notNull(),
});

// 3.14b. itens_troca
export const itensTroca = mysqlTable("itens_troca", {
  id: bigint("id", { mode: "number", unsigned: true })
    .autoincrement()
    .primaryKey(),
  trocaId: bigint("troca_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => trocas.id),
  itemVendaId: bigint("item_venda_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => itensVenda.id),
  variacaoId: bigint("variacao_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => variacoesProduto.id),
  quantidade: int("quantidade", { unsigned: true }).notNull(),
  estadoPeca: varchar("estado_peca", { length: 20 })
    .$type<ExchangeItemCondition>()
    .notNull(),
  valorCreditoCentavos: int("valor_credito_centavos", {
    unsigned: true,
  }).notNull(),
});

// 3.15. vales_troca
export const valesTroca = mysqlTable(
  "vales_troca",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    codigo: varchar("codigo", { length: 40 }).notNull().unique(),
    trocaId: bigint("troca_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => trocas.id),
    clienteId: bigint("cliente_id", {
      mode: "number",
      unsigned: true,
    }).references(() => clientes.id),
    valorInicialCentavos: int("valor_inicial_centavos", {
      unsigned: true,
    }).notNull(),
    saldoAtualCentavos: int("saldo_atual_centavos", {
      unsigned: true,
    }).notNull(),
    status: varchar("status", { length: 20 })
      .$type<VoucherStatus>()
      .notNull()
      .default("ACTIVE"),
    expiraEm: datetime("expira_em", { fsp: 3 }).notNull(),
    criadoEm: datetime("criado_em", { fsp: 3 }).notNull(),
  },
  (table) => [
    index("idx_vale_cliente_status").on(
      table.clienteId,
      table.status,
      table.expiraEm
    ),
  ]
);

// 3.13. pagamentos_venda
export const pagamentosVenda = mysqlTable("pagamentos_venda", {
  id: bigint("id", { mode: "number", unsigned: true })
    .autoincrement()
    .primaryKey(),
  vendaId: bigint("venda_id", { mode: "number", unsigned: true })
    .notNull()
    .references(() => vendas.id),
  metodo: varchar("metodo", { length: 30 }).$type<PaymentMethod>().notNull(),
  valorCentavos: int("valor_centavos", { unsigned: true }).notNull(),
  valorRecebidoCentavos: int("valor_recebido_centavos", { unsigned: true }),
  bandeira: varchar("bandeira", { length: 30 }),
  parcelas: tinyint("parcelas", { unsigned: true }).notNull().default(1),
  valeTrocaId: bigint("vale_troca_id", {
    mode: "number",
    unsigned: true,
  }).references(() => valesTroca.id),
  criadoEm: datetime("criado_em", { fsp: 3 }).notNull(),
});

// 3.16. logs_auditoria
export const logsAuditoria = mysqlTable(
  "logs_auditoria",
  {
    id: bigint("id", { mode: "number", unsigned: true })
      .autoincrement()
      .primaryKey(),
    usuarioId: bigint("usuario_id", { mode: "number", unsigned: true })
      .notNull()
      .references(() => usuarios.id),
    autorizadoPorId: bigint("autorizado_por_id", {
      mode: "number",
      unsigned: true,
    }).references(() => usuarios.id),
    acao: varchar("acao", { length: 80 }).notNull(),
    entidade: varchar("entidade", { length: 60 }).notNull(),
    entidadeId: varchar("entidade_id", { length: 100 }),
    detalhesJson: json("detalhes_json"),
    criadoEm: datetime("criado_em", { fsp: 3 }).notNull(),
  },
  (table) => [
    index("idx_audit_entidade").on(table.entidade, table.entidadeId),
    index("idx_audit_data").on(table.criadoEm),
  ]
);
