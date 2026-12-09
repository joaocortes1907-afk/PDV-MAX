---
name: spec-driven-dev
description: Fluxo de desenvolvimento guiado pela pasta /docs, mantendo consistência entre rotas, tipos e regras de negócio.
---

# Diretrizes de Desenvolvimento Guiado por Especificação

1. **Fonte da Verdade:** Antes de criar ou alterar qualquer rota, tabela ou tela, consulte `docs/01-REGRAS-NEGOCIO.md`, `docs/02-BANCO-DE-DADOS.md` e `docs/03-TELAS-E-FLUXOS.md`.
2. **Sem Escopo Fantasma:** Não adicione integrações fiscais complexas (SEFAZ/NFC-e) nem módulos não especificados em `/docs`.
3. **Validação de Build:** Ao concluir cada etapa do plano, verifique tipos, imports e consultas SQL/ORM antes de avançar para a próxima etapa.
