# PDV MAX — Sistema de Frente de Caixa (PDV) & Gestão Comercial

![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-8.0%2B-4479A1?logo=mysql&logoColor=white)
![Drizzle ORM](https://img.shields.io/badge/Drizzle-ORM-C5F74F?logo=drizzle&logoColor=black)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-v4-06B6D4?logo=tailwindcss&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-Passing-6E9F18?logo=vitest&logoColor=white)
![PWA Offline](https://img.shields.io/badge/PWA-Modo_Offline-4F46E5)

Sistema web **Full-Stack** de **Frente de Caixa (PDV)** e **Backoffice Administrativo** projetado para lojas de varejo (roupas, calçados, acessórios, cosméticos, presentes, papelaria e varejo geral), com suporte a **grade Cor × Tamanho**, **produto simples**, **impressão térmica 80mm/58mm** e **Modo Offline de Contingência** com sincronização automática.

---

## Destaques de Engenharia

Este projeto foi desenvolvido com foco em integridade financeira, concorrência real de balcão e desenvolvimento guiado por especificações ([`/docs`](./docs)):

- **Precisão Financeira (Centavos Inteiros):** Todos os valores monetários são armazenados e calculados exclusivamente como inteiros em centavos (`INT`/`BIGINT`), com rateio proporcional de desconto global (sem perda de centavos residuais) e conversão para `R$` apenas na UI.
- **Transações ACID + Anti-Deadlock (MySQL 8.0+):** Baixa de estoque, trocas, uso de vale-troca, fechamento cego e cancelamentos rodam em transações `InnoDB` utilizando `SELECT ... FOR UPDATE` ordenado por `id` para evitar *race conditions* e *deadlocks* entre caixas simultâneos.
- **Recursos Nativos do MySQL 8.0+:** Colunas geradas (`GENERATED ALWAYS AS ... STORED`) para garantir unicidade de variação ativa e sessão `OPEN` única por operador, `CHECK (id = 1)` para tabela singleton de configurações, `DATETIME(3)` em UTC e índices compostos para consultas quentes do PDV.
- **Modo Offline de Contingência (PWA + IndexedDB):** O `/pdv` mantém cache local do catálogo e uma fila persistente de vendas offline. Se a internet cair, o caixa continua bipando, vendendo e imprimindo recibo térmico 80mm; ao reconectar, sincroniza automaticamente com o MySQL de forma **idempotente** (`client_sale_id UNIQUE`), atualizando Dashboard, estoque e caixa sem risco de duplicação.
- **Segurança RBAC + PIN Auditado:** Sessões em JWT via cookies `HttpOnly`, senhas e PINs de autorização (4–6 dígitos) com `bcryptjs`, *rate limit* após 5 tentativas inválidas, bloqueio de visualização de custo/margem para não-`ADMIN` e trilha completa em `logs_auditoria`.

---

## Arquitetura do Fluxo PDV & Sincronização Offline

```mermaid
flowchart LR
  UI["Frente de Caixa (/pdv)\nLeitor USB + Atalhos F2–F9"] --> NET{"Conexão Online?"}
  NET -- "Sim" --> API["Next.js App Router API\n(/api/vendas)"]
  NET -- "Não (Contingência)" --> IDB["IndexedDB Local\n(Cache Catálogo + Fila Offline)"]
  IDB -- "Reconexão Automática\n(client_sale_id idempotente)" --> API
  API --> TX["Transação InnoDB\nSELECT ... FOR UPDATE"]
  TX --> DB[("MySQL 8.0+\n16 Tabelas + Auditoria")]
  DB --> DASH["Dashboard, Estoque,\nCaixa e Comissões"]
```

---

## Funcionalidades Principais

### Módulo Frente de Caixa (`/pdv`)
- **Abertura e Fechamento Cego de Caixa (`/pdv/caixa`):** Fundo inicial obrigatório, sangria/reforço com justificativa, conferência física por meio de pagamento e cálculo automático de quebra de caixa.
- **Atendimento Ultra-Rápido (`/pdv`):** Foco automático para leitor de código de barras USB, busca por SKU/nome/categoria, seletor visual de grade Cor × Tamanho (ou produto simples), desconto por item ou no total com autorização por PIN de Gerente/Admin.
- **Multi-Pagamento:** Combinação livre de Dinheiro (com cálculo automático de troco), Pix, Cartão de Débito/Crédito (bandeira + 1x a 12x) e Vale-Troca (`STORE_CREDIT`).
- **Trocas, Devoluções e Vale-Troca (`/pdv/trocas`):** Devolução parcial ou total com controle de estado (`PERFECT` retorna ao estoque / `DEFECTIVE` registra avaria), alerta de prazo vencido com PIN, troca por valor maior/igual/menor (gerando vale automático do saldo excedente) e estorno proporcional de comissão.
- **Impressão Térmica (`80mm` / `58mm`):** Recibo não-fiscal dedicado com `@media print` e etiquetas de produto com código de barras **Code 128** (`JsBarcode`).

### Módulo Administrativo (`/admin`)
- **Dashboard (`/admin`):** Faturamento hoje/mês, ticket médio, quantidade de vendas e alertas de estoque baixo/zerado/negativo.
- **Produtos & Grade (`/admin/produtos`):** Cadastro de **Produto Simples** (1 clique) ou **Produto Pai + Gerador de Grade em Lote** (Cor × Tamanho com SKU e EAN-13 automáticos) + impressão de etiquetas.
- **Estoque (`/admin/estoque`):** Entrada de mercadorias, ajuste manual auditado, filtros (`Normal`, `Baixo`, `Zerado`, `Negativo`) e histórico completo de movimentações.
- **Vendas (`/admin/vendas`):** Histórico, reimpressão de recibo e cancelamento auditado via PIN (com retorno de estoque, estorno de saldo de vale-troca e bloqueio se já houver troca vinculada).
- **Equipe & Clientes (`/admin/equipe-clientes`):** Gestão de vendedores, clientes e usuários (`CASHIER`, `MANAGER`, `ADMIN`) com ativação/desativação e reset de senha/PIN.
- **Relatórios (`/admin/relatorios`):** Ranking por modelo/cor/tamanho, comissões líquidas (abatendo estornos de trocas), histórico de caixas e margem bruta (restrita a `ADMIN`).
- **Configurações (`/admin/configuracoes`):** Nome da loja dinâmico no sistema e recibo, CNPJ/endereço, limite de desconto, prazo de troca, validade de vale-troca, comissão padrão e política de estoque negativo.

---

## Capturas de Tela

> *Adicione aqui os prints das telas principais na pasta `docs/screenshots/` (ex.: `login.png`, `pdv.png`, `dashboard.png`, `recibo.png`) para destacar ainda mais o portfólio!*

<!--
| Login | Frente de Caixa (PDV) |
| :---: | :---: |
| ![Login](./docs/screenshots/login.png) | ![PDV](./docs/screenshots/pdv.png) |
-->

---

## Documentação de Especificação (`/docs`)

Todo o sistema foi especificado antes da implementação:
- [01 — Regras de Negócio e RBAC](./docs/01-REGRAS-NEGOCIO.md)
- [02 — Modelagem do Banco de Dados (MySQL 8.0+)](./docs/02-BANCO-DE-DADOS.md)
- [03 — Telas, Rotas, Fluxos e Atalhos](./docs/03-TELAS-E-FLUXOS.md)
- [04 — Checklist de Alinhamento com o Cliente](./docs/04-CHECKLIST-CLIENTE.md)

---

## Como Rodar Localmente

### Pré-requisitos
- **Node.js 20+**
- **Docker Desktop** (para o MySQL 8.0) ou uma instância local de **MySQL 8.0+**

### Passo a passo
```bash
# 1. Clone o repositório e instale as dependências
git clone https://github.com/SEU-USUARIO/pdv-max.git
cd pdv-max
npm install

# 2. Configure as variáveis de ambiente
cp .env.example .env

# 3. Suba o MySQL 8.0 (porta 3307 para evitar conflito com MySQL local)
docker compose up -d --wait

# 4. Aplique as migrations e o seed inicial
npm run db:migrate
npm run db:seed

# 5. Inicie a aplicação
npm run dev
```

Acesse **http://localhost:3000/login**.

### Credenciais de Demonstração (Seed)
| Perfil | E-mail | Senha | PIN de Autorização |
| :--- | :--- | :--- | :--- |
| **Administrador** | `admin@loja.com` | `admin123` | `1234` |
| **Gerente** | `gerente@loja.com` | `gerente123` | `5678` |
| **Operador de Caixa** | `caixa@loja.com` | `caixa123` | — |

---

## Atalhos de Teclado no `/pdv`

| Atalho | Ação |
| :---: | :--- |
| `F2` | Foca imediatamente na busca / leitor de código de barras USB |
| `F4` | Abre o **Modal de Pagamento** |
| `F6` | Aplica **Desconto** (no item selecionado ou no total da venda) |
| `F8` | Seleciona ou altera o **Vendedor** |
| `F9` | Seleciona ou cadastra rápido o **Cliente** |
| `DEL` / `Backspace` | Remove o item selecionado do carrinho |
| `ESC` | Fecha o modal ativo ou limpa a busca |

---

## Instalação em PC Físico (Windows)

Para implantar diretamente em uma loja física com um único atalho na Área de Trabalho:
1. Execute `scripts/instalar-cliente.bat` (gera `JWT_SECRET` exclusivo, instala dependências, sobe o MySQL 8.0, aplica migrations/seed, gera o build de produção e cria o atalho **PDV MAX** na Área de Trabalho).
2. *(Opcional)* Execute `scripts/instalar-autostart.bat` para iniciar o sistema automaticamente ao ligar o Windows.

---

## Scripts de Qualidade e Testes

```bash
npm run typecheck   # Verificação estrita de tipos TypeScript
npm test            # Testes unitários financeiros e busca offline (Vitest)
npm run build       # Build de produção Next.js (39 rotas)
```

---

## Licença

Distribuído sob a licença **MIT**. Veja [LICENSE](./LICENSE) para mais detalhes.

Desenvolvido por **João Cortes**.
