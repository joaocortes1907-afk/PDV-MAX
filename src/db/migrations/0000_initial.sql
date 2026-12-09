-- Migration 0000_initial.sql — MySQL 8.0+ (InnoDB / utf8mb4_unicode_ci)

CREATE TABLE IF NOT EXISTS configuracoes_loja (
  id TINYINT UNSIGNED NOT NULL DEFAULT 1,
  nome_loja VARCHAR(150) NOT NULL,
  documento_loja VARCHAR(30) NULL,
  telefone_loja VARCHAR(30) NULL,
  endereco_loja TEXT NULL,
  mensagem_recibo VARCHAR(255) NULL,
  limite_desconto_pct DECIMAL(5,2) NOT NULL DEFAULT 10.00,
  prazo_troca_dias INT UNSIGNED NOT NULL DEFAULT 30,
  validade_vale_troca_dias INT UNSIGNED NOT NULL DEFAULT 90,
  comissao_padrao_pct DECIMAL(5,2) NOT NULL DEFAULT 3.00,
  permitir_estoque_negativo TINYINT(1) NOT NULL DEFAULT 0,
  atualizado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  CONSTRAINT chk_config_singleton CHECK (id = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS usuarios (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nome VARCHAR(120) NOT NULL,
  email VARCHAR(150) NOT NULL,
  senha_hash VARCHAR(255) NOT NULL,
  pin_autorizacao_hash VARCHAR(255) NULL,
  perfil VARCHAR(20) NOT NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME(3) NOT NULL,
  atualizado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_usuarios_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vendedores (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nome VARCHAR(120) NOT NULL,
  apelido_codigo VARCHAR(30) NULL,
  comissao_pct DECIMAL(5,2) NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS clientes (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nome VARCHAR(150) NOT NULL,
  telefone VARCHAR(30) NULL,
  cpf VARCHAR(14) NULL,
  data_nascimento DATE NULL,
  observacoes TEXT NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME(3) NOT NULL,
  atualizado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_clientes_cpf (cpf)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categorias (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  nome VARCHAR(100) NOT NULL,
  descricao VARCHAR(255) NULL,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id),
  UNIQUE KEY uq_categorias_nome (nome)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS produtos (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  categoria_id BIGINT UNSIGNED NOT NULL,
  referencia VARCHAR(50) NULL,
  nome VARCHAR(150) NOT NULL,
  descricao TEXT NULL,
  marca_colecao VARCHAR(100) NULL,
  genero VARCHAR(20) NOT NULL DEFAULT 'UNISSEX',
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  criado_em DATETIME(3) NOT NULL,
  atualizado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_produtos_referencia (referencia),
  KEY idx_produtos_categoria (categoria_id),
  CONSTRAINT fk_produtos_categoria FOREIGN KEY (categoria_id) REFERENCES categorias(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS variacoes_produto (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  produto_id BIGINT UNSIGNED NOT NULL,
  cor VARCHAR(60) NOT NULL,
  sigla_cor VARCHAR(10) NOT NULL,
  tamanho VARCHAR(20) NOT NULL,
  sku VARCHAR(80) NOT NULL,
  codigo_barras VARCHAR(60) NULL,
  preco_custo_centavos INT UNSIGNED NOT NULL DEFAULT 0,
  preco_venda_centavos INT UNSIGNED NOT NULL,
  estoque_atual INT NOT NULL DEFAULT 0,
  estoque_minimo INT UNSIGNED NOT NULL DEFAULT 2,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  ativo_unique TINYINT GENERATED ALWAYS AS (IF(ativo = 1, 1, NULL)) STORED,
  criado_em DATETIME(3) NOT NULL,
  atualizado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_variacoes_sku (sku),
  UNIQUE KEY uq_variacoes_codigo_barras (codigo_barras),
  UNIQUE KEY uq_variacao_ativa (produto_id, cor, tamanho, ativo_unique),
  KEY idx_var_prod_ativo (produto_id, ativo),
  KEY idx_var_estoque (estoque_atual, estoque_minimo),
  CONSTRAINT fk_variacoes_produto FOREIGN KEY (produto_id) REFERENCES produtos(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS movimentacoes_estoque (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  variacao_id BIGINT UNSIGNED NOT NULL,
  usuario_id BIGINT UNSIGNED NOT NULL,
  tipo VARCHAR(30) NOT NULL,
  quantidade INT NOT NULL,
  saldo_anterior INT NOT NULL,
  saldo_posterior INT NOT NULL,
  referencia_origem VARCHAR(100) NULL,
  motivo VARCHAR(255) NULL,
  criado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_mov_est_var_data (variacao_id, criado_em),
  KEY idx_mov_est_tipo_data (tipo, criado_em),
  CONSTRAINT fk_mov_est_variacao FOREIGN KEY (variacao_id) REFERENCES variacoes_produto(id),
  CONSTRAINT fk_mov_est_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessoes_caixa (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_abertura_id BIGINT UNSIGNED NOT NULL,
  usuario_fechamento_id BIGINT UNSIGNED NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
  status_open_unique TINYINT GENERATED ALWAYS AS (IF(status = 'OPEN', 1, NULL)) STORED,
  fundo_inicial_centavos BIGINT NOT NULL,
  dinheiro_esperado_centavos BIGINT NULL,
  dinheiro_informado_centavos BIGINT NULL,
  pix_esperado_centavos BIGINT NULL,
  pix_informado_centavos BIGINT NULL,
  debito_esperado_centavos BIGINT NULL,
  debito_informado_centavos BIGINT NULL,
  credito_esperado_centavos BIGINT NULL,
  credito_informado_centavos BIGINT NULL,
  vale_troca_total_centavos BIGINT NULL,
  quebra_caixa_centavos BIGINT NULL,
  observacoes_fechamento TEXT NULL,
  aberto_em DATETIME(3) NOT NULL,
  fechado_em DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_sessao_aberta_operador (usuario_abertura_id, status_open_unique),
  KEY idx_sessao_aberto_em (aberto_em),
  CONSTRAINT fk_sessao_usr_abertura FOREIGN KEY (usuario_abertura_id) REFERENCES usuarios(id),
  CONSTRAINT fk_sessao_usr_fechamento FOREIGN KEY (usuario_fechamento_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vendas (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  numero_venda BIGINT UNSIGNED NOT NULL,
  sessao_caixa_id BIGINT UNSIGNED NOT NULL,
  usuario_id BIGINT UNSIGNED NOT NULL,
  vendedor_id BIGINT UNSIGNED NULL,
  cliente_id BIGINT UNSIGNED NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'COMPLETED',
  subtotal_centavos INT UNSIGNED NOT NULL,
  desconto_itens_centavos INT UNSIGNED NOT NULL DEFAULT 0,
  desconto_total_centavos INT UNSIGNED NOT NULL DEFAULT 0,
  total_liquido_centavos INT UNSIGNED NOT NULL,
  credito_troca_centavos INT UNSIGNED NOT NULL DEFAULT 0,
  troco_centavos INT UNSIGNED NOT NULL DEFAULT 0,
  comissao_pct_aplicada DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  comissao_valor_centavos INT UNSIGNED NOT NULL DEFAULT 0,
  autorizado_por_id BIGINT UNSIGNED NULL,
  cancelada_por_id BIGINT UNSIGNED NULL,
  motivo_cancelamento TEXT NULL,
  cancelada_em DATETIME(3) NULL,
  criado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_vendas_numero (numero_venda),
  KEY idx_vendas_sessao_status (sessao_caixa_id, status),
  KEY idx_vendas_data_status (criado_em, status),
  KEY idx_vendas_vendedor_data (vendedor_id, criado_em),
  KEY idx_vendas_cliente (cliente_id),
  CONSTRAINT fk_vendas_sessao FOREIGN KEY (sessao_caixa_id) REFERENCES sessoes_caixa(id),
  CONSTRAINT fk_vendas_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id),
  CONSTRAINT fk_vendas_vendedor FOREIGN KEY (vendedor_id) REFERENCES vendedores(id),
  CONSTRAINT fk_vendas_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id),
  CONSTRAINT fk_vendas_autorizado FOREIGN KEY (autorizado_por_id) REFERENCES usuarios(id),
  CONSTRAINT fk_vendas_cancelada_por FOREIGN KEY (cancelada_por_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS movimentacoes_caixa (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  sessao_caixa_id BIGINT UNSIGNED NOT NULL,
  venda_id BIGINT UNSIGNED NULL,
  usuario_id BIGINT UNSIGNED NOT NULL,
  autorizado_por_id BIGINT UNSIGNED NULL,
  tipo VARCHAR(30) NOT NULL,
  valor_centavos INT UNSIGNED NOT NULL,
  motivo VARCHAR(255) NOT NULL,
  criado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_mov_caixa_sessao (sessao_caixa_id),
  CONSTRAINT fk_mov_caixa_sessao FOREIGN KEY (sessao_caixa_id) REFERENCES sessoes_caixa(id),
  CONSTRAINT fk_mov_caixa_venda FOREIGN KEY (venda_id) REFERENCES vendas(id),
  CONSTRAINT fk_mov_caixa_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id),
  CONSTRAINT fk_mov_caixa_autorizado FOREIGN KEY (autorizado_por_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS itens_venda (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  venda_id BIGINT UNSIGNED NOT NULL,
  variacao_id BIGINT UNSIGNED NOT NULL,
  quantidade INT UNSIGNED NOT NULL,
  preco_unitario_centavos INT UNSIGNED NOT NULL,
  preco_custo_unitario_centavos INT UNSIGNED NOT NULL,
  desconto_item_centavos INT UNSIGNED NOT NULL DEFAULT 0,
  desconto_rateado_centavos INT UNSIGNED NOT NULL DEFAULT 0,
  subtotal_liquido_centavos INT UNSIGNED NOT NULL,
  quantidade_trocada INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  KEY idx_itens_venda_venda (venda_id),
  KEY idx_itens_venda_variacao (variacao_id),
  CONSTRAINT fk_itens_venda_venda FOREIGN KEY (venda_id) REFERENCES vendas(id),
  CONSTRAINT fk_itens_venda_variacao FOREIGN KEY (variacao_id) REFERENCES variacoes_produto(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS trocas (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  sessao_caixa_id BIGINT UNSIGNED NOT NULL,
  venda_origem_id BIGINT UNSIGNED NOT NULL,
  nova_venda_id BIGINT UNSIGNED NULL,
  usuario_id BIGINT UNSIGNED NOT NULL,
  autorizado_por_id BIGINT UNSIGNED NULL,
  credito_total_centavos INT UNSIGNED NOT NULL,
  comissao_estornada_centavos INT UNSIGNED NOT NULL DEFAULT 0,
  fora_do_prazo TINYINT(1) NOT NULL DEFAULT 0,
  observacoes TEXT NULL,
  criado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_trocas_venda_origem (venda_origem_id),
  KEY idx_trocas_sessao (sessao_caixa_id),
  CONSTRAINT fk_trocas_sessao FOREIGN KEY (sessao_caixa_id) REFERENCES sessoes_caixa(id),
  CONSTRAINT fk_trocas_venda_origem FOREIGN KEY (venda_origem_id) REFERENCES vendas(id),
  CONSTRAINT fk_trocas_nova_venda FOREIGN KEY (nova_venda_id) REFERENCES vendas(id),
  CONSTRAINT fk_trocas_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id),
  CONSTRAINT fk_trocas_autorizado FOREIGN KEY (autorizado_por_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS itens_troca (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  troca_id BIGINT UNSIGNED NOT NULL,
  item_venda_id BIGINT UNSIGNED NOT NULL,
  variacao_id BIGINT UNSIGNED NOT NULL,
  quantidade INT UNSIGNED NOT NULL,
  estado_peca VARCHAR(20) NOT NULL,
  valor_credito_centavos INT UNSIGNED NOT NULL,
  PRIMARY KEY (id),
  KEY idx_itens_troca_troca (troca_id),
  CONSTRAINT fk_itens_troca_troca FOREIGN KEY (troca_id) REFERENCES trocas(id),
  CONSTRAINT fk_itens_troca_item_venda FOREIGN KEY (item_venda_id) REFERENCES itens_venda(id),
  CONSTRAINT fk_itens_troca_variacao FOREIGN KEY (variacao_id) REFERENCES variacoes_produto(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vales_troca (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(40) NOT NULL,
  troca_id BIGINT UNSIGNED NOT NULL,
  cliente_id BIGINT UNSIGNED NULL,
  valor_inicial_centavos INT UNSIGNED NOT NULL,
  saldo_atual_centavos INT UNSIGNED NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  expira_em DATETIME(3) NOT NULL,
  criado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_vales_troca_codigo (codigo),
  KEY idx_vale_cliente_status (cliente_id, status, expira_em),
  CONSTRAINT fk_vales_troca_troca FOREIGN KEY (troca_id) REFERENCES trocas(id),
  CONSTRAINT fk_vales_troca_cliente FOREIGN KEY (cliente_id) REFERENCES clientes(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pagamentos_venda (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  venda_id BIGINT UNSIGNED NOT NULL,
  metodo VARCHAR(30) NOT NULL,
  valor_centavos INT UNSIGNED NOT NULL,
  valor_recebido_centavos INT UNSIGNED NULL,
  bandeira VARCHAR(30) NULL,
  parcelas TINYINT UNSIGNED NOT NULL DEFAULT 1,
  vale_troca_id BIGINT UNSIGNED NULL,
  criado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_pagamentos_venda_venda (venda_id),
  CONSTRAINT fk_pagamentos_venda FOREIGN KEY (venda_id) REFERENCES vendas(id),
  CONSTRAINT fk_pagamentos_vale_troca FOREIGN KEY (vale_troca_id) REFERENCES vales_troca(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS logs_auditoria (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  usuario_id BIGINT UNSIGNED NOT NULL,
  autorizado_por_id BIGINT UNSIGNED NULL,
  acao VARCHAR(80) NOT NULL,
  entidade VARCHAR(60) NOT NULL,
  entidade_id VARCHAR(100) NULL,
  detalhes_json JSON NULL,
  criado_em DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_audit_entidade (entidade, entidade_id),
  KEY idx_audit_data (criado_em),
  CONSTRAINT fk_audit_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id),
  CONSTRAINT fk_audit_autorizado FOREIGN KEY (autorizado_por_id) REFERENCES usuarios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
