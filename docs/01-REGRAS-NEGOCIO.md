# 01 - Regras de Negócio e Escopo do Sistema

## 1. Visão Geral
Sistema web de gestão comercial e frente de caixa (PDV) desenvolvido para uma loja de roupas de varejo local. O sistema divide-se em dois módulos operacionais com permissões isoladas:
- **Módulo PDV (Frente de Caixa):** Focado em agilidade no atendimento, leitura de código de barras, fechamento rápido de vendas, trocas e controle diário de gaveta.
- **Módulo Administrativo (Backoffice):** Focado em cadastro de produtos com grade (cor/tamanho), gestão de estoque, precificação, relatórios gerenciais, comissões e auditoria.

---

## 2. Perfis de Acesso e Permissões (RBAC)

O sistema possui **3 perfis de usuário** (vendedores não precisam necessariamente de login se apenas forem selecionados na venda, mas podem ter cadastro próprio):

| Funcionalidade / Permissão | Caixa (`CASHIER`) | Gerente (`MANAGER`) | Administrador (`ADMIN`) |
| :--- | :---: | :---: | :---: |
| Abrir e fechar o próprio caixa | Sim | Sim | Sim |
| Registrar vendas e receber pagamentos | Sim | Sim | Sim |
| Aplicar desconto até o limite padrão (ex: 10%) | Sim | Sim | Sim |
| Aplicar desconto acima do limite padrão | Não *(exige PIN)* | Sim | Sim |
| Realizar trocas e gerar vale-troca | Sim | Sim | Sim |
| Cancelar venda já finalizada | Não *(exige PIN)* | Sim | Sim |
| Cadastrar / editar produtos e grades | Não | Sim | Sim |
| Visualizar preço de custo e margem de lucro | Não | Não | Sim |
| Realizar entrada/ajuste manual de estoque | Não | Sim | Sim |
| Acessar relatórios operacionais e fechar outros caixas | Não | Sim *(sem custo/margem)* | Sim |
| Acessar relatórios financeiros completos (custo/margem) | Não | Não | Sim |
| Gerenciar usuários, permissões e configurações | Não | Não | Sim |

---

## 3. Catálogo de Produtos e Grade (Core da Loja de Roupas)

### 3.1. Estrutura Produto Pai x Variação
- **Produto Pai (Modelo):** Representa a peça conceitual (ex: *Camiseta Básica Algodão*, *Calça Jeans Wide Leg*). Contém: Nome, Descrição, Categoria, Marca/Coleção, Gênero e Status (Ativo/Inativo).
- **Variação (SKU):** Representa o item físico vendável, obrigatoriamente vinculado a um Produto Pai e a uma combinação única de **Cor + Tamanho**.
- **Regra de Unicidade:** Não pode existir duas variações ativas com a mesma combinação `(produto_pai_id + cor + tamanho)`.

### 3.2. Identificação e Precificação por Variação
- **SKU (Código Interno):** Gerado automaticamente no padrão `[ID_PRODUTO]-[SIGLA_COR]-[TAMANHO]` (ex: `0142-PRT-M`), podendo ser editado antes de salvar.
- **Código de Barras (EAN/Interno):** Campo único por variação para leitura óptica no PDV. Caso a peça de fábrica não tenha código de barras, o sistema gera um código numérico interno imprimível em etiqueta.
- **Preços:** Cada variação possui `preco_custo` e `preco_venda` próprios (permitindo, por exemplo, tamanhos Plus Size terem preço diferenciado se a loja desejar, embora por padrão herdem o valor definido no cadastro em lote).
- **Estoque Mínimo:** Cada variação possui um limite `estoque_minimo` (padrão: `2` unidades) para disparar alertas de reposição no painel Admin.

---

## 4. Regras da Frente de Caixa (PDV)

### 4.1. Sessão de Caixa (Abertura, Movimentações e Fechamento)
1. **Bloqueio de Venda e Sessão Única:** Nenhuma venda pode ser iniciada se o operador não possuir uma **Sessão de Caixa Aberta** (`status = OPEN`). Cada operador pode manter no máximo **1 sessão `OPEN` simultânea**.
2. **Abertura:** Exige informar o **Fundo de Troco (Suprimento Inicial)** em dinheiro na gaveta.
3. **Sangria (Retirada):** Retirada de dinheiro da gaveta durante o expediente (ex: pagamento de motoboy ou envio ao cofre). Exige valor e justificativa obrigatória.
4. **Reforço (Suprimento):** Adição de dinheiro trocado na gaveta durante o expediente.
5. **Fechamento Cego (Conferência):**
   - Ao fechar o caixa, o operador informa os valores contados fisicamente por meio de pagamento (Dinheiro na gaveta, comprovantes de Cartão, Pix).
   - O sistema compara o **Valor Informado** vs. **Valor Esperado** (`Fundo Inicial + Vendas Líquidas em Dinheiro + Reforços - Sangrias - Estornos em Dinheiro`) e registra eventual **Quebra de Caixa** (sobra ou falta) para auditoria do Admin.
   - *(Convenção financeira: `pagamentos_venda.valor_centavos` em Dinheiro armazena o valor líquido aplicado à venda; o valor entregue pelo cliente fica em `valor_recebido_centavos` e o troco em `vendas.troco_centavos = valor_recebido_centavos - valor_centavos`, evitando dupla subtração do troco.)*
   - O resumo pós-fechamento exibe separadamente o total movimentado em **Vale-Troca / Crédito de Troca** (`STORE_CREDIT` / `EXCHANGE_CREDIT`) para fechamento completo do faturamento do turno.

### 4.2. Fluxo de Venda e Descontos
- **Estoque e Concorrência:** Por padrão, o PDV bloqueia a venda de variações com saldo `<= 0`. *(Configurável pelo Admin para permitir venda com estoque negativo em caso de erro de inventário).* A validação e baixa de estoque devem usar bloqueio pessimista (`SELECT ... FOR UPDATE`, ordenado por `variacao_id`) dentro da transação para impedir vendas simultâneas do último item.
- **Baixa Atômica:** Ao confirmar o pagamento, o estoque da variação exata é decrementado imediatamente e uma movimentação do tipo `SAIDA_VENDA` é gravada na mesma transação.
- **Regra de Descontos e Rateio:**
  - Descontos podem ser aplicados por item (em `R$` ou `%`) ou no total da venda.
  - Quando houver desconto no total da venda (`desconto_total_centavos`), o sistema calcula o **rateio proporcional** por item (`itens_venda.desconto_rateado_centavos`, ajustando eventual centavo residual no último item) para garantir cálculo exato em trocas parciais.
  - Se o desconto total ultrapassar o limite configurado pelo Admin (padrão: **10%**), o sistema abre um modal solicitando selecionar o gestor (`MANAGER` ou `ADMIN`) e informar seu **PIN numérico de 4 a 6 dígitos**, registrando quem autorizou (com *rate limit* após tentativas inválidas consecutivas).

### 4.3. Formas de Pagamento e Multi-pagamento
- Uma mesma venda pode ser paga combinando múltiplas formas (ex: `R$ 50,00` no Pix + `R$ 120,00` no Cartão de Crédito).
- **Dinheiro (`CASH`):** Calcula e exibe o troco automaticamente caso o valor entregue (`valor_recebido_centavos`) seja maior que o saldo restante (`valor_centavos` registra apenas o valor líquido aplicado à venda).
- **Pix (`PIX`):** Registra recebimento instantâneo (com opção de exibir QR Code estático/dinâmico configurado pela loja).
- **Cartão de Débito / Crédito (`DEBIT_CARD` / `CREDIT_CARD`):** Permite selecionar a bandeira (opcional) e o número de parcelas (`1x` a `12x` no crédito).
- **Vale-Troca / Crédito de Troca (`STORE_CREDIT` / `EXCHANGE_CREDIT`):** Entra como linha de pagamento em `pagamentos_venda`, garantindo a invariante `SUM(pagamentos_venda.valor_centavos) = vendas.total_liquido_centavos` sem abatimento duplicado.

---

## 5. Política de Trocas, Devoluções e Vale-Troca

1. **Identificação da Venda:** O operador busca a venda original pelo número do recibo, CPF/nome do cliente ou escaneando a peça.
2. **Prazo de Troca:** O sistema exibe um alerta visual caso a venda tenha ultrapassado o prazo padrão da loja (padrão: **30 dias corridos**), exigindo autorização (PIN) de `MANAGER` ou `ADMIN` para prosseguir fora do prazo.
3. **Destino da Peça Devolvida:**
   - **Peça em perfeito estado (`PERFECT`):** Retorna automaticamente ao estoque (`ENTRADA_TROCA`) na variação correspondente.
   - **Peça com defeito/avaria (`DEFECTIVE`):** Não retorna ao estoque vendável; entra em registro de perda/avaria (`AVARIA_TROCA`), mantendo `saldo_posterior = saldo_anterior` em `movimentacoes_estoque`.
4. **Destino do Crédito (Troca Maior, Igual ou Menor):**
   - O crédito de cada peça devolvida considera o valor efetivamente pago na venda original (incluindo `desconto_item_centavos` e `desconto_rateado_centavos`).
   - **Troca imediata por valor maior:** O crédito abate as novas peças via pagamento `EXCHANGE_CREDIT` e o cliente paga apenas a diferença.
   - **Troca imediata por valor igual:** A nova venda é concluída com pagamento integral via `EXCHANGE_CREDIT` (`restante = R$ 0,00`).
   - **Troca imediata por valor menor:** O excedente de crédito **não é devolvido em dinheiro** por padrão; o sistema gera automaticamente um **Vale-Troca** com o saldo restante e data de validade.
   - **Vale-Troca (Crédito Futuro):** Caso o cliente não leve nada na hora, o sistema gera um código único de **Vale-Troca** com saldo e data de validade, utilizável parcialmente em compras futuras (sempre validando `status = ACTIVE`, `expira_em > NOW()` e `saldo_atual_centavos > 0` com trava transacional `FOR UPDATE`).

---

## 6. Comissões de Vendedores

- Cada venda pode ser vinculada a um **Vendedor** cadastrado (selecionável no PDV antes de finalizar).
- O percentual de comissão padrão é configurável globalmente (ex: `3%`) e incide sobre o valor líquido pago por meios novos (`CASH`, `PIX`, `DEBIT_CARD`, `CREDIT_CARD`), **excluindo** valores pagos com `STORE_CREDIT` / `EXCHANGE_CREDIT` para evitar comissão em dobro sobre a mesma receita.
- Caso um item seja devolvido em troca posterior, o valor proporcional da comissão do item devolvido é registrado em `trocas.comissao_estornada_centavos` e abatido no relatório do vendedor.

---

## 7. Cancelamento de Vendas

- Vendas finalizadas **não são excluídas fisicamente** do banco de dados (soft delete / mudança de status para `CANCELLED`).
- O cancelamento exige motivo obrigatório e autorização via PIN de `MANAGER` ou `ADMIN` (registrando `cancelada_por_id` e `logs_auditoria`).
- **Bloqueio por Troca Existente:** Não é permitido cancelar uma venda que já possua itens devolvidos/trocados (`SUM(quantidade_trocada) > 0`), evitando duplicidade de estoque e crédito ativo indevido.
- Ao cancelar uma venda:
  1. Todos os itens retornam automaticamente ao estoque (`ENTRADA_CANCELAMENTO`).
  2. Se a venda utilizou **Vale-Troca (`STORE_CREDIT`)**, o valor consumido é estornado de volta ao `saldo_atual_centavos` do vale (retornando `status` para `ACTIVE` caso ainda esteja dentro da validade).
  3. **Estorno Financeiro:** Se a venda pertence à sessão de caixa `OPEN` atual, o cancelamento é abatido dos totais da sessão. Se pertence a uma sessão já `CLOSED`, **a sessão anterior nunca é alterada retroativamente** — quando houver devolução em dinheiro no balcão, registra-se uma movimentação `ESTORNO_CANCELAMENTO` vinculada à sessão aberta atual (com `venda_id`); nos demais meios (Cartão/Pix), registra-se apenas o estorno administrativo/auditoria.

---

## 8. Regras Não-Funcionais e Operacionais

- **Comprovante Não-Fiscal:** Geração de layout otimizado para impressão térmica **80mm** (e compatível com 58mm) via `window.print()` sem margens externas, contendo: Nome da Loja, CNPJ/Endereço (opcional), Data/Hora, Número da Venda, Itens (SKU, Descrição, Cor/Tam, Qtd, Valor), Descontos, Forma de Pagamento e aviso *"Documento sem valor fiscal - Controle Interno"*.
- **Integridade Monetária:** Todos os valores financeiros devem ser armazenados exclusivamente em **centavos (inteiros)** no banco de dados (`INT`/`BIGINT`) para evitar erros de arredondamento de ponto flutuante (`float`/`double`).
- **Auditoria:** Toda alteração manual de estoque, cancelamento de venda e desconto acima do limite deve registrar `usuario_id`, `data_hora` e `motivo`.