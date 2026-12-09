# 02 - Modelagem do Banco de Dados (MySQL 8.0+)

## 1. Convenções Gerais (MySQL 8.0+)
- **Engine, Charset e Collation:** Todas as tabelas utilizam `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci` (suporte obrigatório a transações ACID, chaves estrangeiras e comparação case-insensitive em textos como cores/SKUs).
- **Chaves Primárias:** `id` padronizado em `BIGINT UNSIGNED AUTO_INCREMENT` (compatível com o padrão de SKU `[ID_PRODUTO]-[SIGLA_COR]-[TAMANHO]` e otimizado para índice *clustered* no InnoDB).
- **Valores Monetários:** Armazenados exclusivamente em **centavos** como inteiros (`INT` para valores unitários/itens e `BIGINT` para totalizadores de caixa e `quebra_caixa_centavos` assinado). Ex.: `R$ 129,90` = `12990`. Nunca usar `FLOAT` ou `DOUBLE`. Percentuais utilizam `DECIMAL(5,2)`.
- **Datas e Horários:** `DATETIME(3)` armazenado sempre em **UTC** e convertido para o fuso local na camada de apresentação.
- **Booleanos e JSON:** `TINYINT(1)` para flags booleanas (`0` = falso, `1` = verdadeiro) e tipo nativo `JSON` para metadados/auditoria.
- **Soft Delete / Auditoria:** Registros críticos (`vendas`, `produtos`, `variacoes_produto`, `usuarios`) usam `ativo` (`TINYINT(1)`) ou `status` (`VARCHAR`/`ENUM`) em vez de exclusão física.

---

## 2. Diagrama de Relacionamentos (Visão Geral)

- `usuarios` (1) ──< (N) `sessoes_caixa` (operador que abriu/fechou)
- `usuarios` (1) ──< (N) `movimentacoes_caixa` (quem registrou sangria/reforço/estorno)
- `usuarios` (1) ──< (N) `logs_auditoria` (quem executou ou autorizou ação sensível via PIN)
- `vendedores` (1) ──< (N) `vendas` (vendedor comissionado na venda)
- `clientes` (1) ──< (N) `vendas` (cliente opcional da venda)
- `clientes` (1) ──< (N) `vales_troca` (créditos emitidos ao cliente)
- `categorias` (1) ──< (N) `produtos`
- `produtos` (1) ──< (N) `variacoes_produto` (combinações de Cor + Tamanho)
- `sessoes_caixa` (1) ──< (N) `vendas`
- `sessoes_caixa` (1) ──< (N) `movimentacoes_caixa`
- `sessoes_caixa` (1) ──< (N) `trocas`
- `vendas` (1) ──< (N) `itens_venda` ──> (1) `variacoes_produto`
- `vendas` (1) ──< (N) `pagamentos_venda`
- `vendas` (1) ──< (N) `trocas` (venda original) e `vendas` (1) ──< (N) `trocas` (nova venda gerada, se houver)
- `trocas` (1) ──< (N) `itens_troca` ──> (1) `itens_venda` / `variacoes_produto`
- `trocas` (0..1) ──< (1) `vales_troca`
- `variacoes_produto` (1) ──< (N) `movimentacoes_estoque`

---

## 3. Tabelas e Colunas

### 3.1. `configuracoes_loja`
Armazena parâmetros globais configuráveis pelo Administrador (tabela singleton).
- `id` (`TINYINT UNSIGNED`, PK, DEFAULT `1`, `CHECK (id = 1)`)
- `nome_loja` (`VARCHAR(150)`, NOT NULL)
- `documento_loja` (`VARCHAR(30)`, NULL) — CNPJ ou CPF opcional para recibo
- `telefone_loja` (`VARCHAR(30)`, NULL)
- `endereco_loja` (`TEXT`, NULL)
- `mensagem_recibo` (`VARCHAR(255)`, NULL) — Ex.: *"Trocas em até 30 dias com comprovante"*
- `limite_desconto_pct` (`DECIMAL(5,2)`, NOT NULL, DEFAULT `10.00`) — Acima disso exige PIN de `MANAGER`/`ADMIN`
- `prazo_troca_dias` (`INT UNSIGNED`, NOT NULL, DEFAULT `30`)
- `validade_vale_troca_dias` (`INT UNSIGNED`, NOT NULL, DEFAULT `90`)
- `comissao_padrao_pct` (`DECIMAL(5,2)`, NOT NULL, DEFAULT `3.00`)
- `permitir_estoque_negativo` (`TINYINT(1)`, NOT NULL, DEFAULT `0`)
- `atualizado_em` (`DATETIME(3)`, NOT NULL)

### 3.2. `usuarios`
Usuários que acessam o sistema (Caixa, Gerente, Administrador).
- `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
- `nome` (`VARCHAR(120)`, NOT NULL)
- `email` (`VARCHAR(150)`, UNIQUE, NOT NULL)
- `senha_hash` (`VARCHAR(255)`, NOT NULL)
- `pin_autorizacao_hash` (`VARCHAR(255)`, NULL) — Hash (`bcrypt`/`argon2`) do PIN numérico (4–6 dígitos) para liberar descontos, trocas fora do prazo ou cancelamentos
- `perfil` (`VARCHAR(20)`, NOT NULL) — `CASHIER` | `MANAGER` | `ADMIN`
- `ativo` (`TINYINT(1)`, NOT NULL, DEFAULT `1`)
- `criado_em` (`DATETIME(3)`, NOT NULL)
- `atualizado_em` (`DATETIME(3)`, NOT NULL)

### 3.3. `vendedores`
Equipe de vendas vinculada às vendas para cálculo de comissão.
- `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
- `nome` (`VARCHAR(120)`, NOT NULL)
- `apelido_codigo` (`VARCHAR(30)`, NULL) — Código rápido para seleção no PDV
- `comissao_pct` (`DECIMAL(5,2)`, NULL) — Se `NULL`, herda `comissao_padrao_pct` de `configuracoes_loja`
- `ativo` (`TINYINT(1)`, NOT NULL, DEFAULT `1`)
- `criado_em` (`DATETIME(3)`, NOT NULL)

### 3.4. `clientes`
Cadastro opcional para histórico de compras, trocas e vale-troca.
- `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
- `nome` (`VARCHAR(150)`, NOT NULL)
- `telefone` (`VARCHAR(30)`, NULL)
- `cpf` (`VARCHAR(14)`, UNIQUE, NULL)
- `data_nascimento` (`DATE`, NULL) — Útil para campanhas de aniversariantes
- `observacoes` (`TEXT`, NULL)
- `ativo` (`TINYINT(1)`, NOT NULL, DEFAULT `1`)
- `criado_em` (`DATETIME(3)`, NOT NULL)
- `atualizado_em` (`DATETIME(3)`, NOT NULL)

### 3.5. `categorias`
Agrupamento de peças (ex.: Camisetas, Calças, Vestidos, Jaquetas, Acessórios).
- `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
- `nome` (`VARCHAR(100)`, UNIQUE, NOT NULL)
- `descricao` (`VARCHAR(255)`, NULL)
- `ativo` (`TINYINT(1)`, NOT NULL, DEFAULT `1`)

### 3.6. `produtos` (Produto Pai / Modelo)
Representa a peça base da grade.
- `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
- `categoria_id` (`BIGINT UNSIGNED`, FK -> `categorias.id`, NOT NULL)
- `referencia` (`VARCHAR(50)`, UNIQUE, NULL) — Código de referência da coleção/fornecedor
- `nome` (`VARCHAR(150)`, NOT NULL) — Ex.: *"Calça Jeans Mom Cintura Alta"*
- `descricao` (`TEXT`, NULL)
- `marca_colecao` (`VARCHAR(100)`, NULL)
- `genero` (`VARCHAR(20)`, NOT NULL, DEFAULT `'UNISSEX'`) — `FEMININO` | `MASCULINO` | `INFANTIL` | `UNISSEX`
- `ativo` (`TINYINT(1)`, NOT NULL, DEFAULT `1`)
- `criado_em` (`DATETIME(3)`, NOT NULL)
- `atualizado_em` (`DATETIME(3)`, NOT NULL)

### 3.7. `variacoes_produto` (Grade: Cor + Tamanho + SKU + Estoque)
Cada variação física vendável da peça.
- `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
- `produto_id` (`BIGINT UNSIGNED`, FK -> `produtos.id`, NOT NULL)
- `cor` (`VARCHAR(60)`, NOT NULL) — Ex.: *"Preto"*, *"Azul Médio"*
- `sigla_cor` (`VARCHAR(10)`, NOT NULL) — Ex.: *"PRT"*, *"AZM"*
- `tamanho` (`VARCHAR(20)`, NOT NULL) — Ex.: *"PP"*, *"P"*, *"M"*, *"G"*, *"GG"*, *"38"*, *"40"*
- `sku` (`VARCHAR(80)`, UNIQUE, NOT NULL) — Ex.: *"0142-PRT-M"*
- `codigo_barras` (`VARCHAR(60)`, UNIQUE, NULL) — EAN ou código interno gerado para etiqueta
- `preco_custo_centavos` (`INT UNSIGNED`, NOT NULL, DEFAULT `0`)
- `preco_venda_centavos` (`INT UNSIGNED`, NOT NULL)
- `estoque_atual` (`INT`, NOT NULL, DEFAULT `0`) — Assinado para suportar `permitir_estoque_negativo = 1`
- `estoque_minimo` (`INT UNSIGNED`, NOT NULL, DEFAULT `2`)
- `ativo` (`TINYINT(1)`, NOT NULL, DEFAULT `1`)
- `ativo_unique` (`TINYINT`, `GENERATED ALWAYS AS (IF(ativo = 1, 1, NULL)) STORED`) — Compatível com MySQL 8.0 para simular índice único parcial
- `criado_em` (`DATETIME(3)`, NOT NULL)
- `atualizado_em` (`DATETIME(3)`, NOT NULL)
- **Constraint Única:** `UNIQUE KEY uq_variacao_ativa (produto_id, cor, tamanho, ativo_unique)` (impede duas variações ativas com a mesma combinação, aproveitando `utf8mb4_unicode_ci` para ignorar diferença de maiúsculas/minúsculas).

### 3.8. `movimentacoes_estoque`
Histórico auditável de toda entrada, saída, troca ou ajuste de estoque.
- `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
- `variacao_id` (`BIGINT UNSIGNED`, FK -> `variacoes_produto.id`, NOT NULL)
- `usuario_id` (`BIGINT UNSIGNED`, FK -> `usuarios.id`, NOT NULL)
- `tipo` (`VARCHAR(30)`, NOT NULL) — `ENTRADA_COMPRA` | `SAIDA_VENDA` | `ENTRADA_TROCA` | `AVARIA_TROCA` | `ENTRADA_CANCELAMENTO` | `AJUSTE_MANUAL`
- `quantidade` (`INT`, NOT NULL) — Positivo para entrada, negativo para saída; em `AVARIA_TROCA`, registra a quantidade avariada (positiva) apenas para rastreio de perdas, sem alterar o estoque vendável (`saldo_posterior = saldo_anterior`)
- `saldo_anterior` (`INT`, NOT NULL)
- `saldo_posterior` (`INT`, NOT NULL)
- `referencia_origem` (`VARCHAR(100)`, NULL) — Ex.: ID da venda, troca ou número de nota/pedido
- `motivo` (`VARCHAR(255)`, NULL) — Obrigatório em `AJUSTE_MANUAL`
- `criado_em` (`DATETIME(3)`, NOT NULL)

### 3.9. `sessoes_caixa`
Controle de abertura, operação e fechamento cego da gaveta/PDV.
- `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
- `usuario_abertura_id` (`BIGINT UNSIGNED`, FK -> `usuarios.id`, NOT NULL)
- `usuario_fechamento_id` (`BIGINT UNSIGNED`, FK -> `usuarios.id`, NULL)
- `status` (`VARCHAR(20)`, NOT NULL, DEFAULT `'OPEN'`) — `OPEN` | `CLOSED`
- `status_open_unique` (`TINYINT`, `GENERATED ALWAYS AS (IF(status = 'OPEN', 1, NULL)) STORED`) — Garante no máximo 1 sessão `OPEN` por operador
- `fundo_inicial_centavos` (`BIGINT`, NOT NULL)
- `dinheiro_esperado_centavos` (`BIGINT`, NULL) — Calculado no fechamento
- `dinheiro_informado_centavos` (`BIGINT`, NULL) — Contado fisicamente na gaveta
- `pix_esperado_centavos` (`BIGINT`, NULL)
- `pix_informado_centavos` (`BIGINT`, NULL)
- `debito_esperado_centavos` (`BIGINT`, NULL)
- `debito_informado_centavos` (`BIGINT`, NULL)
- `credito_esperado_centavos` (`BIGINT`, NULL)
- `credito_informado_centavos` (`BIGINT`, NULL)
- `vale_troca_total_centavos` (`BIGINT`, NULL) — Resumo informativo do total pago com `STORE_CREDIT`/`EXCHANGE_CREDIT` no turno
- `quebra_caixa_centavos` (`BIGINT`, NULL) — Diferença total informada vs. esperada (assinado: positivo = sobra, negativo = falta)
- `observacoes_fechamento` (`TEXT`, NULL)
- `aberto_em` (`DATETIME(3)`, NOT NULL)
- `fechado_em` (`DATETIME(3)`, NULL)
- **Constraint Única:** `UNIQUE KEY uq_sessao_aberta_operador (usuario_abertura_id, status_open_unique)`

### 3.10. `movimentacoes_caixa`
Sangrias, reforços e estornos em dinheiro realizados durante uma sessão de caixa aberta.
- `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
- `sessao_caixa_id` (`BIGINT UNSIGNED`, FK -> `sessoes_caixa.id`, NOT NULL)
- `venda_id` (`BIGINT UNSIGNED`, FK -> `vendas.id`, NULL) — Preenchido quando `tipo = 'ESTORNO_CANCELAMENTO'`
- `usuario_id` (`BIGINT UNSIGNED`, FK -> `usuarios.id`, NOT NULL)
- `autorizado_por_id` (`BIGINT UNSIGNED`, FK -> `usuarios.id`, NULL)
- `tipo` (`VARCHAR(30)`, NOT NULL) — `SANGRIA` | `REFORCO` | `ESTORNO_CANCELAMENTO`
- `valor_centavos` (`INT UNSIGNED`, NOT NULL)
- `motivo` (`VARCHAR(255)`, NOT NULL)
- `criado_em` (`DATETIME(3)`, NOT NULL)

### 3.11. `vendas`
Cabeçalho da venda realizada no PDV.
- `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
- `numero_venda` (`BIGINT UNSIGNED`, UNIQUE, NOT NULL) — Sequencial legível para recibo
- `sessao_caixa_id` (`BIGINT UNSIGNED`, FK -> `sessoes_caixa.id`, NOT NULL)
- `usuario_id` (`BIGINT UNSIGNED`, FK -> `usuarios.id`, NOT NULL) — Operador do caixa
- `vendedor_id` (`BIGINT UNSIGNED`, FK -> `vendedores.id`, NULL) — Vendedor comissionado
- `cliente_id` (`BIGINT UNSIGNED`, FK -> `clientes.id`, NULL)
- `status` (`VARCHAR(20)`, NOT NULL, DEFAULT `'COMPLETED'`) — `COMPLETED` | `CANCELLED`
- `subtotal_centavos` (`INT UNSIGNED`, NOT NULL)
- `desconto_itens_centavos` (`INT UNSIGNED`, NOT NULL, DEFAULT `0`)
- `desconto_total_centavos` (`INT UNSIGNED`, NOT NULL, DEFAULT `0`)
- `total_liquido_centavos` (`INT UNSIGNED`, NOT NULL) — Valor final da venda após descontos (`subtotal - desconto_itens - desconto_total`). Deve bater exatamente com `SUM(pagamentos_venda.valor_centavos)`
- `credito_troca_centavos` (`INT UNSIGNED`, NOT NULL, DEFAULT `0`) — Campo resumo/derivado do total pago via `STORE_CREDIT`/`EXCHANGE_CREDIT` (não subtrai de `total_liquido_centavos`)
- `troco_centavos` (`INT UNSIGNED`, NOT NULL, DEFAULT `0`) — Calculado sobre pagamentos em `CASH` (`valor_recebido_centavos - valor_centavos`)
- `comissao_pct_aplicada` (`DECIMAL(5,2)`, NOT NULL, DEFAULT `0.00`)
- `comissao_valor_centavos` (`INT UNSIGNED`, NOT NULL, DEFAULT `0`) — Calculada apenas sobre meios novos (`CASH`, `PIX`, `DEBIT_CARD`, `CREDIT_CARD`)
- `autorizado_por_id` (`BIGINT UNSIGNED`, FK -> `usuarios.id`, NULL) — Gestor que autorizou desconto acima do limite
- `cancelada_por_id` (`BIGINT UNSIGNED`, FK -> `usuarios.id`, NULL) — Gestor (`MANAGER`/`ADMIN`) que autorizou o cancelamento
- `motivo_cancelamento` (`TEXT`, NULL)
- `cancelada_em` (`DATETIME(3)`, NULL)
- `criado_em` (`DATETIME(3)`, NOT NULL)

### 3.12. `itens_venda`
Itens de cada venda, preservando preços, descontos e rateio no momento da compra.
- `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
- `venda_id` (`BIGINT UNSIGNED`, FK -> `vendas.id`, NOT NULL)
- `variacao_id` (`BIGINT UNSIGNED`, FK -> `variacoes_produto.id`, NOT NULL)
- `quantidade` (`INT UNSIGNED`, NOT NULL)
- `preco_unitario_centavos` (`INT UNSIGNED`, NOT NULL)
- `preco_custo_unitario_centavos` (`INT UNSIGNED`, NOT NULL) — Snapshot para relatório de margem real
- `desconto_item_centavos` (`INT UNSIGNED`, NOT NULL, DEFAULT `0`)
- `desconto_rateado_centavos` (`INT UNSIGNED`, NOT NULL, DEFAULT `0`) — Parcela proporcional de `vendas.desconto_total_centavos` para cálculo exato de crédito em trocas parciais
- `subtotal_liquido_centavos` (`INT UNSIGNED`, NOT NULL) — `(quantidade * preco_unitario_centavos) - desconto_item_centavos - desconto_rateado_centavos`
- `quantidade_trocada` (`INT UNSIGNED`, NOT NULL, DEFAULT `0`) — Controla quanto desse item já foi devolvido em troca

### 3.13. `pagamentos_venda`
Permite múltiplos métodos de pagamento por venda (ex.: Pix + Cartão + Vale-Troca).
- `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
- `venda_id` (`BIGINT UNSIGNED`, FK -> `vendas.id`, NOT NULL)
- `metodo` (`VARCHAR(30)`, NOT NULL) — `CASH` | `PIX` | `DEBIT_CARD` | `CREDIT_CARD` | `STORE_CREDIT` (vale-troca) | `EXCHANGE_CREDIT` (crédito de troca imediata)
- `valor_centavos` (`INT UNSIGNED`, NOT NULL) — Valor líquido efetivamente aplicado à venda (`SUM(valor_centavos) = vendas.total_liquido_centavos`)
- `valor_recebido_centavos` (`INT UNSIGNED`, NULL) — Usado em `CASH` para registrar o valor entregue pelo cliente (quando maior que `valor_centavos`, gera `vendas.troco_centavos`)
- `bandeira` (`VARCHAR(30)`, NULL) — Opcional para `DEBIT_CARD` / `CREDIT_CARD` (ex.: Visa, Mastercard, Elo)
- `parcelas` (`TINYINT UNSIGNED`, NOT NULL, DEFAULT `1`) — Usado em `CREDIT_CARD` (`1` a `12`)
- `vale_troca_id` (`BIGINT UNSIGNED`, FK -> `vales_troca.id`, NULL) — Obrigatório quando `metodo = 'STORE_CREDIT'`
- `criado_em` (`DATETIME(3)`, NOT NULL)

### 3.14. `trocas` e `itens_troca`
Registra operações de troca/devolução vinculadas à venda original.
- **`trocas`:**
  - `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
  - `sessao_caixa_id` (`BIGINT UNSIGNED`, FK -> `sessoes_caixa.id`, NOT NULL) — Sessão de caixa aberta na qual a troca foi processada
  - `venda_origem_id` (`BIGINT UNSIGNED`, FK -> `vendas.id`, NOT NULL)
  - `nova_venda_id` (`BIGINT UNSIGNED`, FK -> `vendas.id`, NULL) — Preenchido se houver troca imediata por nova peça
  - `usuario_id` (`BIGINT UNSIGNED`, FK -> `usuarios.id`, NOT NULL)
  - `autorizado_por_id` (`BIGINT UNSIGNED`, FK -> `usuarios.id`, NULL) — Caso fora do prazo de dias (`MANAGER`/`ADMIN`)
  - `credito_total_centavos` (`INT UNSIGNED`, NOT NULL)
  - `comissao_estornada_centavos` (`INT UNSIGNED`, NOT NULL, DEFAULT `0`) — Comissão proporcional abatida do vendedor da venda original
  - `fora_do_prazo` (`TINYINT(1)`, NOT NULL, DEFAULT `0`)
  - `observacoes` (`TEXT`, NULL)
  - `criado_em` (`DATETIME(3)`, NOT NULL)
- **`itens_troca`:**
  - `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
  - `troca_id` (`BIGINT UNSIGNED`, FK -> `trocas.id`, NOT NULL)
  - `item_venda_id` (`BIGINT UNSIGNED`, FK -> `itens_venda.id`, NOT NULL)
  - `variacao_id` (`BIGINT UNSIGNED`, FK -> `variacoes_produto.id`, NOT NULL)
  - `quantidade` (`INT UNSIGNED`, NOT NULL)
  - `estado_peca` (`VARCHAR(20)`, NOT NULL) — `PERFECT` (volta ao estoque) | `DEFECTIVE` (registra avaria)
  - `valor_credito_centavos` (`INT UNSIGNED`, NOT NULL)

### 3.15. `vales_troca`
Crédito gerado quando o cliente devolve/troca sem levar outro item ou quando sobra saldo em troca por peça de menor valor.
- `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
- `codigo` (`VARCHAR(40)`, UNIQUE, NOT NULL) — Código impresso/informado no PDV
- `troca_id` (`BIGINT UNSIGNED`, FK -> `trocas.id`, NOT NULL)
- `cliente_id` (`BIGINT UNSIGNED`, FK -> `clientes.id`, NULL)
- `valor_inicial_centavos` (`INT UNSIGNED`, NOT NULL)
- `saldo_atual_centavos` (`INT UNSIGNED`, NOT NULL)
- `status` (`VARCHAR(20)`, NOT NULL, DEFAULT `'ACTIVE'`) — `ACTIVE` | `USED` | `EXPIRED` | `CANCELLED`
- `expira_em` (`DATETIME(3)`, NOT NULL)
- `criado_em` (`DATETIME(3)`, NOT NULL)

### 3.16. `logs_auditoria`
Trilha de eventos sensíveis para segurança e conferência administrativa.
- `id` (`BIGINT UNSIGNED`, PK, AUTO_INCREMENT)
- `usuario_id` (`BIGINT UNSIGNED`, FK -> `usuarios.id`, NOT NULL)
- `autorizado_por_id` (`BIGINT UNSIGNED`, FK -> `usuarios.id`, NULL)
- `acao` (`VARCHAR(80)`, NOT NULL) — Ex.: `DESCONTO_ACIMA_LIMITE`, `CANCELAMENTO_VENDA`, `TROCA_FORA_PRAZO`, `AJUSTE_ESTOQUE`, `FECHAMENTO_CAIXA`
- `entidade` (`VARCHAR(60)`, NOT NULL)
- `entidade_id` (`VARCHAR(100)`, NULL)
- `detalhes_json` (`JSON`, NULL)
- `criado_em` (`DATETIME(3)`, NOT NULL)

---

## 4. Índices Obrigatórios e Regras de Concorrência (MySQL 8.0+)

### 4.1. Índices Essenciais para PDV e Relatórios
- `variacoes_produto`: `UNIQUE(sku)`, `UNIQUE(codigo_barras)`, `UNIQUE(produto_id, cor, tamanho, ativo_unique)`, `INDEX idx_var_prod_ativo (produto_id, ativo)`, `INDEX idx_var_estoque (estoque_atual, estoque_minimo)`.
- `vendas`: `UNIQUE(numero_venda)`, `INDEX idx_vendas_sessao_status (sessao_caixa_id, status)`, `INDEX idx_vendas_data_status (criado_em, status)`, `INDEX idx_vendas_vendedor_data (vendedor_id, criado_em)`, `INDEX idx_vendas_cliente (cliente_id)`.
- `movimentacoes_estoque`: `INDEX idx_mov_est_var_data (variacao_id, criado_em)`, `INDEX idx_mov_est_tipo_data (tipo, criado_em)`.
- `sessoes_caixa`: `UNIQUE(usuario_abertura_id, status_open_unique)`, `INDEX idx_sessao_aberto_em (aberto_em)`.
- `vales_troca`: `UNIQUE(codigo)`, `INDEX idx_vale_cliente_status (cliente_id, status, expira_em)`.
- `logs_auditoria`: `INDEX idx_audit_entidade (entidade, entidade_id)`, `INDEX idx_audit_data (criado_em)`.

### 4.2. Bloqueios Transacionais (`InnoDB`)
- **Baixa de Estoque:** Antes de decrementar `variacoes_produto.estoque_atual`, executar `SELECT id, estoque_atual FROM variacoes_produto WHERE id IN (...) ORDER BY id FOR UPDATE` dentro da transação (a ordenação por `id` evita *deadlocks* entre caixas concorrentes).
- **Uso de Vale-Troca:** Executar `SELECT id, saldo_atual_centavos, status, expira_em FROM vales_troca WHERE codigo = ? FOR UPDATE`, validando `status = 'ACTIVE' AND expira_em > UTC_TIMESTAMP(3) AND saldo_atual_centavos >= valor_solicitado` antes de debitar.
