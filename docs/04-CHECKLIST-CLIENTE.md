# 04 - Checklist de Alinhamento com o Dono da Loja

Use este roteiro em uma conversa rápida (15 a 30 minutos) antes de iniciar a implementação do sistema. Marque `[x]` conforme confirmar cada ponto e registre as decisões para atualizar `01-REGRAS-NEGOCIO.md` e `configuracoes_loja` se necessário.

---

## 1. Operação Fiscal e Comprovantes
- [ ] **Emissão fiscal:** A loja já emite cupom/nota fiscal (ex: NFC-e) no caixa ou precisa apenas de controle interno com **recibo não-fiscal** neste primeiro momento?
- [ ] **Dados no recibo:** Quais informações devem aparecer no comprovante (nome da loja, telefone/WhatsApp, endereço, CNPJ opcional e mensagem de troca)?
- [ ] **Impressão:** O recibo será impresso em impressora térmica (80mm ou 58mm), em folha comum ou enviado por WhatsApp/PDF?

## 2. Equipamentos e Ambiente de Trabalho
- [ ] **Computadores e telas:** Quantos caixas existem e qual o tamanho/resolução das telas (ex: notebook, monitor horizontal, touchscreen)?
- [ ] **Leitor de código de barras:** Há leitor USB acoplado ao caixa? As peças vêm com código de barras do fornecedor ou a loja precisará gerar etiquetas internas?
- [ ] **Gaveta de dinheiro:** Existe gaveta conectada à impressora ou ao caixa? Como funciona a abertura dela?
- [ ] **Internet e acesso:** O sistema será acessado de casa/outro local pelo dono (exige acesso remoto/nuvem) ou há risco frequente de queda de internet na loja (exige modo local/offline ou contingência)?

## 3. Produtos, Grade (Cor e Tamanho) e Estoque
- [ ] **Padrão de grade:** Quais grades de tamanho a loja utiliza com frequência (ex: `PP, P, M, G, GG`, numeração `36..44`, infantil, etc.)?
- [ ] **Preço por tamanho/cor:** Todas as variações de um mesmo modelo têm o mesmo preço ou peças maiores/especiais podem ter preço diferente?
- [ ] **Venda sem estoque:** Se o sistema indicar `0` unidades de um tamanho/cor, o caixa deve **bloquear** a venda ou apenas **alertar** caso a peça esteja na arara/provador e ainda não tenha sido lançada no sistema?
- [ ] **Inventário inicial:** Como o estoque atual será carregado no início (planilha Excel, contagem manual por categoria ou cadastro gradual conforme as peças forem vendidas)?

## 4. Regras do Caixa, Pagamentos e Trocas
- [ ] **Meios de pagamento:** Além de Dinheiro, Pix, Débito e Crédito (parcelamento até quantas vezes?), a loja trabalha com **crediário próprio / "fiado"** da casa?
- [ ] **Descontos:** Qual o desconto máximo que o operador de caixa pode dar sem pedir autorização do gerente/dono (padrão sugerido: `10%`)?
- [ ] **Política de troca:** Qual o prazo padrão de troca da loja (padrão sugerido: `30` dias) e o vale-troca terá data de validade (ex: `90` dias)?
- [ ] **Troca por peça mais barata:** Quando o cliente devolve uma peça e leva outra de valor menor, a diferença vira **Vale-Troca** automaticamente (padrão sugerido) ou a loja devolve troco em dinheiro?
- [ ] **Sangria e fechamento:** Quem faz a abertura, sangria (retirada de dinheiro para despesas/cofre) e fechamento do caixa ao fim do dia?

## 5. Vendedores, Comissões e Permissões
- [ ] **Comissão:** Os vendedores recebem comissão por venda? Se sim, qual o percentual padrão (ex: `3%`) e vendas pagas com **Vale-Troca** geram comissão novamente ou apenas sobre a diferença paga (padrão sugerido)?
- [ ] **Visibilidade financeira:** O perfil `CASHIER` (caixa) e `MANAGER` (gerente) podem ver preço de custo e margem de lucro, ou isso deve ficar restrito apenas ao `ADMIN` (dono)?
- [ ] **Prioridade de lançamento:** Se precisarmos entregar em fases (MVP), o que é indispensável para começar a usar já na primeira semana?

---

## 6. Resumo das Decisões (Preencher Após a Reunião)
- **Responsável pela loja:** ___________________________
- **Data da validação:** ____/____/2026
- **Decisões críticas / exceções às regras padrão:**
  - __________________________________________________
  - __________________________________________________
  - __________________________________________________