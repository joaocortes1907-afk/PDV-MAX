---
name: mysql-pdv-rules
description: Regras obrigatórias de banco de dados MySQL, dinheiro em centavos, transações atômicas de estoque e segurança RBAC/PIN.
---

# Regras Técnicas e Financeiras (Obrigatório)

1. **Banco de Dados:** Utilize exclusivamente **MySQL 8.0+** seguindo `docs/02-BANCO-DE-DADOS.md`. Não substitua por SQLite ou PostgreSQL.
2. **Dinheiro em Centavos:** Todo valor monetário deve ser armazenado e calculado como inteiro em centavos (`INT` no MySQL / `number` inteiro no backend). Converta para `R$ 0,00` apenas na camada de apresentação (UI). Nunca use `FLOAT` ou `DOUBLE` para preços, troco, descontos ou comissões.
3. **Transações Atômicas:** Qualquer operação que altere estoque ou financeiro (finalizar venda, processar troca/vale-troca, cancelar venda, entrada ou ajuste manual de estoque) DEVE rodar dentro de uma transação única no banco (`START TRANSACTION` / `$transaction`), atualizando `variacoes_produto.estoque_atual` e inserindo o log correspondente em `movimentacoes_estoque` juntos.
4. **Segurança e Auditoria:**
   - Senhas e `pin_autorizacao_hash` devem ser validados via hash (`bcrypt`/`argon2`).
   - Descontos acima de `limite_desconto_pct`, trocas fora de `prazo_troca_dias` e cancelamentos exigem validação real do PIN de um usuário ativo com perfil `MANAGER` ou `ADMIN` no backend, gravando `autorizado_por_id` e um registro em `logs_auditoria`.
