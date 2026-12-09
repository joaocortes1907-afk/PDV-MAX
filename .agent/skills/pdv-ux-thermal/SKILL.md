---
name: pdv-ux-thermal
description: Padrões de interface rápida para frente de caixa (PDV), leitor de código de barras, atalhos de teclado e impressão térmica 80mm.
---

# Padrões de UX do PDV e Recibo Térmico

1. **Velocidade e Foco no Leitor USB:** Na rota `/pdv`, o campo de busca por código de barras/SKU deve receber foco automático ao abrir a tela, ao fechar modais e após adicionar cada item. Ao detectar `Enter` com match exato de `codigo_barras` ou `sku`, adicione o item direto ao carrinho e limpe o input.
2. **Grade de Roupas (Cor + Tamanho):** Quando a busca for feita por nome ou referência do produto pai, exiba seletor rápido de **Cor** e **Tamanho** mostrando o saldo disponível de cada variação, bloqueando variações com `estoque_atual <= 0` (exceto se `permitir_estoque_negativo = true`).
3. **Atalhos de Teclado:** Implemente os atalhos globais de `docs/03-TELAS-E-FLUXOS.md` (`F2` buscar, `F4` pagamento, `F6` desconto, `F8` vendedor, `F9` cliente, `ESC` fechar modal) sem conflitar com digitação em inputs de texto.
4. **Recibo Não-Fiscal (80mm / 58mm):** O componente de comprovante deve ter CSS `@media print` dedicado, largura máxima de `80mm`, fonte monoespaçada legível, sem cabeçalhos/menus da aplicação e exibindo o aviso: *"Documento sem valor fiscal - Controle Interno"*.
