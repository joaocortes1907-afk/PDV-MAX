# 03 - Telas, Rotas, Fluxos e Atalhos de Teclado

## 1. Visão de Navegação e Rotas

O sistema separa claramente a operação diária de balcão da gestão administrativa, redirecionando o usuário após o login conforme o perfil (`CASHIER`, `MANAGER`, `ADMIN`) ou permitindo alternar entre módulos quando autorizado.

### Rotas Principais
- `/login` — Autenticação por e-mail/usuário e senha.
- `/pdv` — Frente de caixa principal (exige sessão de caixa `OPEN`; caso contrário, abre ou redireciona para abertura de caixa).
- `/pdv/trocas` — Fluxo de devolução, troca imediata e emissão/consulta de vale-troca (exige sessão de caixa `OPEN`).
- `/pdv/caixa` — Resumo da sessão ativa, sangria, reforço e fechamento cego de caixa.
- `/admin` — Dashboard gerencial e indicadores da loja.
- `/admin/produtos` — Cadastro de Produto Pai, geração em lote de grade (Cor + Tamanho) e gestão de SKUs/códigos de barras/etiquetas.
- `/admin/estoque` — Entrada de mercadorias, ajuste manual com motivo, alertas de estoque mínimo e histórico de `movimentacoes_estoque`.
- `/admin/vendas` — Histórico de vendas, detalhes de itens/pagamentos, reimpressão de recibo e cancelamento auditado.
- `/admin/equipe-clientes` — Cadastro de `vendedores` (comissões), `clientes` (histórico/aniversariantes) e `usuarios` (perfis e PIN de autorização).
- `/admin/relatorios` — Faturamento, ticket médio, ranking por modelo/cor/tamanho, margem de lucro (restrita a `ADMIN`), comissões e histórico de fechamentos de caixa.
- `/admin/configuracoes` — Parâmetros globais (`configuracoes_loja`: limite de desconto, prazo de troca, validade de vale-troca, comissão padrão, dados do recibo).

---

## 2. Módulo Frente de Caixa (PDV)

### 2.1. Tela de Abertura de Caixa (Modal ou Rota Bloqueante em `/pdv`)
- **Objetivo:** Iniciar uma `sessao_caixa` com fundo de troco inicial.
- **Componentes:**
  - Campo `fundo_inicial_centavos` (formatado em `R$`, foco automático).
  - Resumo do operador logado e data/hora atual.
  - Botão **Abrir Caixa**.
- **Fluxo:**
  1. Operador informa o valor inicial em dinheiro na gaveta e confirma.
  2. Sistema cria `sessoes_caixa` com `status = OPEN` e libera a tela de vendas.

### 2.2. Tela Principal de Venda (`/pdv`)
- **Layout sugerido (2 colunas em desktop):**
  - **Coluna Esquerda (Catálogo / Busca Rápida):**
    - Input de busca universal com **foco automático** após cada ação: lê código de barras/SKU (adiciona direto ao carrinho quando encontra match exato) ou filtra por nome/referência/categoria.
    - Grade visual rápida por categoria e seletor de **Cor + Tamanho** para peças consultadas por nome ou referência, exibindo saldo de `estoque_atual` por variação e preço de venda.
  - **Coluna Direita (Cupom / Carrinho e Totais):**
    - Lista de itens adicionados: descrição do produto, `cor`, `tamanho`, `sku`, quantidade (`-` / `+` / remover), desconto por item e subtotal da linha.
    - Seletor rápido de **Vendedor** (`vendedores`) e **Cliente** opcional (`clientes` — busca por nome/CPF ou botão de cadastro rápido).
    - Resumo financeiro: `Subtotal`, `Descontos`, `Total Líquido` em destaque grande e indicador informativo de `Crédito de Troca` pré-aplicado (quando vindo de `/pdv/trocas`, contabilizado como pagamento `EXCHANGE_CREDIT` sem abater duas vezes).
    - Barra de ações e atalhos de teclado na parte inferior.

### 2.3. Modal de Desconto e Autorização via PIN
- **Objetivo:** Aplicar desconto por item ou no total da venda respeitando `limite_desconto_pct`.
- **Fluxo:**
  1. Usuário escolhe desconto em `R$` ou `%`.
  2. Se o percentual total ficar dentro de `limite_desconto_pct`, aplica direto.
  3. Se ultrapassar o limite, abre modal **Autorização Necessária** com seletor do gestor (`MANAGER` ou `ADMIN`) e campo de PIN numérico (com *rate limit* após tentativas inválidas), registrando `autorizado_por_id` em `vendas` e `logs_auditoria`.

### 2.4. Modal de Pagamento e Finalização (`/pdv`)
- **Objetivo:** Concluir a venda com suporte a **multi-pagamento** (`CASH`, `PIX`, `DEBIT_CARD`, `CREDIT_CARD`, `STORE_CREDIT`, `EXCHANGE_CREDIT`).
- **Componentes:**
  - Indicadores de `Total a Pagar` (`total_liquido_centavos`), `Total Pago` (`SUM(pagamentos_venda.valor_centavos)`) e `Restante` / `Troco`.
  - Botões de forma de pagamento e lista de pagamentos adicionados na venda (com opção de remover parcela/pagamento antes de concluir).
  - Para `DEBIT_CARD` / `CREDIT_CARD`: seletor opcional de `bandeira` e, no crédito, seletor de `parcelas` (`1x` a `12x`).
  - Para `STORE_CREDIT`: campo de busca/validação do `codigo` do vale-troca (`vales_troca`), exibindo `saldo_atual_centavos` e `expira_em` (permite uso parcial e múltiplos vales na mesma venda).
  - Para `EXCHANGE_CREDIT`: preenchido automaticamente ao vir de `/pdv/trocas`. Se o crédito for igual ou maior que `Total a Pagar`, permite finalizar direto com restante `R$ 0,00` (e, se sobrar crédito em troca por peça de menor valor, emite automaticamente um **Vale-Troca** com o saldo excedente).
  - Para `CASH`: campo de valor entregue (`valor_recebido_centavos`) para cálculo automático de `troco_centavos` (`valor_centavos` registra o valor líquido aplicado à venda).
  - Checkbox/toggle de impressão automática do recibo térmico (80mm).
- **Fluxo:**
  1. Operador adiciona uma ou mais formas de pagamento até zerar o saldo restante (ou confirma direto quando `EXCHANGE_CREDIT` já cobre 100%).
  2. Ao confirmar, o backend executa em transação atômica com `SELECT ... FOR UPDATE`: cria `vendas`, `itens_venda` (com `desconto_rateado_centavos`), `pagamentos_venda`, atualiza `saldo_atual_centavos` de vale-troca (se usado) ou emite vale do excedente de troca, calcula comissão apenas sobre meios novos e baixa `estoque_atual` + grava `movimentacoes_estoque` (`SAIDA_VENDA`).
  3. Dispara visualização/impressão do comprovante não-fiscal e limpa o carrinho para o próximo cliente.

### 2.5. Tela de Trocas e Devoluções (`/pdv/trocas`)
- **Objetivo:** Processar devolução de peças de uma venda anterior (`vendas`), gerar vale-troca ou abater crédito em nova venda.
- **Componentes:**
  - Busca de venda original por `numero_venda`, `CPF/nome` do cliente ou bipagem do código de barras/SKU da peça.
  - Tabela de `itens_venda` da compra original mostrando quantidade comprada, já trocada (`quantidade_trocada`) e disponível para troca.
  - Para cada item devolvido: quantidade a devolver, seletor de `estado_peca` (`PERFECT` -> retorna ao estoque; `DEFECTIVE` -> registra avaria) e cálculo automático do crédito (`valor_credito_centavos`).
  - Alerta destacado se a compra excedeu `prazo_troca_dias` (exigindo PIN de `MANAGER`/`ADMIN`).
  - Escolha de destino do crédito: **Emitir Vale-Troca** (gera código em `vales_troca` com `expira_em`) ou **Abater na Compra Atual** (leva o crédito direto para o carrinho em `/pdv`).

### 2.6. Tela de Operação e Fechamento de Caixa (`/pdv/caixa`)
- **Objetivo:** Registrar sangrias/reforços e encerrar a sessão ativa (`sessoes_caixa`).
- **Componentes:**
  - **Modal Sangria / Reforço:** seleção de tipo (`SANGRIA` ou `REFORCO`), `valor_centavos` e `motivo` obrigatório (salva em `movimentacoes_caixa`).
  - **Formulário de Fechamento Cego:** campos para o operador digitar os valores apurados por método (`dinheiro_informado_centavos`, `pix_informado_centavos`, `debito_informado_centavos`, `credito_informado_centavos`) e `observacoes_fechamento`.
  - **Pós-Fechamento:** grava totais esperados no banco (incluindo resumo informativo de `vale_troca_total_centavos`), calcula `quebra_caixa_centavos`, muda `status` para `CLOSED` e exibe resumo para conferência/impressão.

---

## 3. Atalhos de Teclado no PDV

Os atalhos devem funcionar na tela `/pdv` (exceto quando o usuário estiver digitando dentro de um campo de texto que exija `Enter`, como busca por código de barras):

| Atalho | Ação no PDV |
| :--- | :--- |
| `F2` | Foca imediatamente no campo de busca de produto / leitura de código de barras |
| `F4` | Abre o **Modal de Pagamento** (se houver itens no carrinho) |
| `F6` | Aplica/abre **Desconto** no total ou item selecionado |
| `F8` | Seleciona ou altera o **Vendedor** da venda |
| `F9` | Seleciona ou cadastra rápido o **Cliente** da venda |
| `ESC` | Fecha modal aberto ou limpa a busca atual (nunca limpa carrinho com itens sem confirmação) |
| `DEL` / `Backspace` *(com item focado na lista)* | Remove item selecionado do carrinho |

---

## 4. Módulo Administrativo (Backoffice)

### 4.1. Dashboard (`/admin`)
- Cards de resumo: `Faturamento Hoje`, `Faturamento no Mês`, `Ticket Médio`, `Quantidade de Vendas` e `Peças com Estoque Baixo` (`estoque_atual <= estoque_minimo`).
- Gráfico/lista rápida de vendas por dia e atalhos para cadastrar produto/grade, lançar entrada de estoque ou abrir o PDV.

### 4.2. Cadastro de Produtos e Grade (`/admin/produtos`)
- **Formulário de Produto Pai (`produtos`):** `nome`, `categoria_id`, `referencia`, `marca_colecao`, `genero`, `descricao` e status `ativo`.
- **Gerador de Grade em Lote (`variacoes_produto`):**
  - Seleção múltipla de **Cores** (com sigla automática, ex: `Preto -> PRT`) e **Tamanhos** (ex: `PP, P, M, G, GG` ou numeração `36..44`).
  - Campos de `preco_custo_centavos`, `preco_venda_centavos`, `estoque_inicial` (opcional) e `estoque_minimo`.
  - Botão **Gerar Combinações**: cria as variações pendentes com `sku` e `codigo_barras` sugeridos, permitindo ajustar preços ou códigos individualmente antes de salvar.
- **Impressão de Etiquetas:** seleção de variações e quantidade de etiquetas para impressão em impressora térmica de etiquetas/recibo.

### 4.3. Controle de Estoque (`/admin/estoque`)
- **Entrada de Mercadoria (`ENTRADA_COMPRA`):** seleciona fornecedor/nota ou referência, adiciona variações e quantidades recebidas; atualiza `estoque_atual` e registra `movimentacoes_estoque`.
- **Ajuste Manual (`AJUSTE_MANUAL`):** permite corrigir contagem física informando `quantidade` (positiva ou negativa) e `motivo` obrigatório (registrado em `movimentacoes_estoque` e `logs_auditoria`).
- **Tabela de Estoque e Alertas:** filtro por categoria, cor, tamanho, status de estoque (`Normal`, `Estoque Baixo`, `Zerado`, `Negativo`) e histórico completo de movimentações.

### 4.4. Histórico de Vendas e Cancelamentos (`/admin/vendas`)
- Listagem de vendas por período, status (`COMPLETED` / `CANCELLED`), operador e vendedor.
- Drawer/Modal de detalhes com itens vendidos, descontos, formas de pagamento, botão de **Reimprimir Comprovante** e ação de **Cancelar Venda** (bloqueada se já houver trocas vinculadas; exige motivo obrigatório + seletor de gestor e PIN de `MANAGER`/`ADMIN`, estornando estoque, saldo de vale-troca utilizado e lançamento financeiro conforme regra de sessão aberta/fechada).

### 4.5. Equipe, Clientes, Relatórios e Configurações (`/admin/equipe-clientes`, `/admin/relatorios`, `/admin/configuracoes`)
- **`/admin/equipe-clientes`:** abas para `Vendedores` (percentual de comissão), `Clientes` (cadastro e histórico de compras/trocas) e `Usuários` (`CASHIER`, `MANAGER`, `ADMIN`, reset de senha e PIN de autorização).
- **`/admin/relatorios`:** filtros por data e vendedor; relatórios de vendas, desempenho por **modelo, cor e tamanho**, comissões a pagar, conferência de `sessoes_caixa` e **margem de lucro** (visível apenas para `ADMIN`).
- **`/admin/configuracoes`:** edição de `configuracoes_loja` (dados do recibo, `limite_desconto_pct`, `prazo_troca_dias`, `validade_vale_troca_dias`, `comissao_padrao_pct` e `permitir_estoque_negativo`).