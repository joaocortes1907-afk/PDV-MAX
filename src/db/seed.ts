import "dotenv/config";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, pool } from "./index";
import {
  categorias,
  clientes,
  configuracoesLoja,
  movimentacoesEstoque,
  produtos,
  usuarios,
  variacoesProduto,
  vendedores,
} from "./schema";

async function seed() {
  const now = new Date();

  // 1. Configurações da loja (singleton id = 1)
  const existingConfig = await db
    .select()
    .from(configuracoesLoja)
    .where(eq(configuracoesLoja.id, 1));

  if (existingConfig.length === 0) {
    await db.insert(configuracoesLoja).values({
      id: 1,
      nomeLoja: "Moda Local Boutique",
      documentoLoja: "12.345.678/0001-90",
      telefoneLoja: "(11) 99999-0000",
      enderecoLoja: "Rua das Flores, 123 - Centro",
      mensagemRecibo: "Trocas em até 30 dias com comprovante e etiqueta intacta.",
      limiteDescontoPct: "10.00",
      prazoTrocaDias: 30,
      validadeValeTrocaDias: 90,
      comissaoPadraoPct: "3.00",
      permitirEstoqueNegativo: false,
      atualizadoEm: now,
    });
    console.log("[seed] configuracoes_loja criada.");
  }

  // 2. Usuários padrão (Admin, Gerente, Caixa)
  const defaultUsers = [
    {
      nome: "Administrador",
      email: "admin@loja.com",
      senha: "admin123",
      pin: "1234",
      perfil: "ADMIN" as const,
    },
    {
      nome: "Gerente Loja",
      email: "gerente@loja.com",
      senha: "gerente123",
      pin: "5678",
      perfil: "MANAGER" as const,
    },
    {
      nome: "Operador Caixa",
      email: "caixa@loja.com",
      senha: "caixa123",
      pin: null,
      perfil: "CASHIER" as const,
    },
  ];

  let adminId = 1;
  for (const u of defaultUsers) {
    const existing = await db
      .select()
      .from(usuarios)
      .where(eq(usuarios.email, u.email));
    if (existing.length === 0) {
      const senhaHash = await bcrypt.hash(u.senha, 10);
      const pinAutorizacaoHash = u.pin ? await bcrypt.hash(u.pin, 10) : null;
      const [res] = await db.insert(usuarios).values({
        nome: u.nome,
        email: u.email,
        senhaHash,
        pinAutorizacaoHash,
        perfil: u.perfil,
        ativo: true,
        criadoEm: now,
        atualizadoEm: now,
      });
      if (u.perfil === "ADMIN") adminId = res.insertId;
      console.log(`[seed] usuário criado: ${u.email} (${u.perfil})`);
    } else if (u.perfil === "ADMIN") {
      adminId = existing[0].id;
    }
  }

  // 3. Vendedores
  const existingVendedores = await db.select().from(vendedores);
  if (existingVendedores.length === 0) {
    await db.insert(vendedores).values([
      {
        nome: "Ana Paula",
        apelidoCodigo: "ANA",
        comissaoPct: null,
        ativo: true,
        criadoEm: now,
      },
      {
        nome: "Carlos Eduardo",
        apelidoCodigo: "CARLOS",
        comissaoPct: "4.00",
        ativo: true,
        criadoEm: now,
      },
    ]);
    console.log("[seed] vendedores criados.");
  }

  // 4. Cliente exemplo
  const existingClientes = await db.select().from(clientes);
  if (existingClientes.length === 0) {
    await db.insert(clientes).values({
      nome: "Maria Silva",
      telefone: "(11) 98888-7777",
      cpf: "123.456.789-00",
      dataNascimento: "1995-06-15",
      observacoes: "Cliente VIP",
      ativo: true,
      criadoEm: now,
      atualizadoEm: now,
    });
    console.log("[seed] cliente exemplo criado.");
  }

  // 5. Categorias e Produtos com Grade (Cor + Tamanho)
  const existingCats = await db.select().from(categorias);
  if (existingCats.length === 0) {
    const [catCamisetas] = await db.insert(categorias).values({
      nome: "Camisetas",
      descricao: "Camisetas básicas e estampadas",
      ativo: true,
    });
    const [catCalcas] = await db.insert(categorias).values({
      nome: "Calças",
      descricao: "Jeans, alfaiataria e sarja",
      ativo: true,
    });
    const [catVestidos] = await db.insert(categorias).values({
      nome: "Vestidos",
      descricao: "Vestidos casuais e festa",
      ativo: true,
    });

    const [p1] = await db.insert(produtos).values({
      categoriaId: catCamisetas.insertId,
      referencia: "CAM-001",
      nome: "Camiseta Básica Algodão",
      descricao: "100% algodão fio 30.1 penteado",
      marcaColecao: "Essenciais 2026",
      genero: "UNISSEX",
      ativo: true,
      criadoEm: now,
      atualizadoEm: now,
    });

    const [p2] = await db.insert(produtos).values({
      categoriaId: catCalcas.insertId,
      referencia: "CAL-002",
      nome: "Calça Jeans Mom Cintura Alta",
      descricao: "Jeans 100% algodão lavagem média",
      marcaColecao: "Denim Studio",
      genero: "FEMININO",
      ativo: true,
      criadoEm: now,
      atualizadoEm: now,
    });

    const [p3] = await db.insert(produtos).values({
      categoriaId: catVestidos.insertId,
      referencia: "VES-003",
      nome: "Vestido Midi Viscose",
      descricao: "Caimento leve com alça regulável",
      marcaColecao: "Verão 2026",
      genero: "FEMININO",
      ativo: true,
      criadoEm: now,
      atualizadoEm: now,
    });

    const seedVariations = [
      // Camiseta Básica Algodão
      { produtoId: p1.insertId, cor: "Preto", siglaCor: "PRT", tamanho: "P", sku: "0001-PRT-P", codigoBarras: "7891000000011", custo: 2500, venda: 6990, estoque: 10 },
      { produtoId: p1.insertId, cor: "Preto", siglaCor: "PRT", tamanho: "M", sku: "0001-PRT-M", codigoBarras: "7891000000028", custo: 2500, venda: 6990, estoque: 12 },
      { produtoId: p1.insertId, cor: "Preto", siglaCor: "PRT", tamanho: "G", sku: "0001-PRT-G", codigoBarras: "7891000000035", custo: 2500, venda: 6990, estoque: 6 },
      { produtoId: p1.insertId, cor: "Branco", siglaCor: "BRC", tamanho: "M", sku: "0001-BRC-M", codigoBarras: "7891000000042", custo: 2500, venda: 6990, estoque: 8 },
      // Calça Jeans Mom
      { produtoId: p2.insertId, cor: "Azul Médio", siglaCor: "AZM", tamanho: "38", sku: "0002-AZM-38", codigoBarras: "7891000000059", custo: 7500, venda: 18990, estoque: 5 },
      { produtoId: p2.insertId, cor: "Azul Médio", siglaCor: "AZM", tamanho: "40", sku: "0002-AZM-40", codigoBarras: "7891000000066", custo: 7500, venda: 18990, estoque: 4 },
      { produtoId: p2.insertId, cor: "Azul Médio", siglaCor: "AZM", tamanho: "42", sku: "0002-AZM-42", codigoBarras: "7891000000073", custo: 7500, venda: 18990, estoque: 1 },
      // Vestido Midi
      { produtoId: p3.insertId, cor: "Terracota", siglaCor: "TER", tamanho: "P", sku: "0003-TER-P", codigoBarras: "7891000000080", custo: 6200, venda: 15990, estoque: 3 },
      { produtoId: p3.insertId, cor: "Terracota", siglaCor: "TER", tamanho: "M", sku: "0003-TER-M", codigoBarras: "7891000000097", custo: 6200, venda: 15990, estoque: 2 },
    ];

    for (const v of seedVariations) {
      const [res] = await db.insert(variacoesProduto).values({
        produtoId: v.produtoId,
        cor: v.cor,
        siglaCor: v.siglaCor,
        tamanho: v.tamanho,
        sku: v.sku,
        codigoBarras: v.codigoBarras,
        precoCustoCentavos: v.custo,
        precoVendaCentavos: v.venda,
        estoqueAtual: v.estoque,
        estoqueMinimo: 2,
        ativo: true,
        criadoEm: now,
        atualizadoEm: now,
      });
      await db.insert(movimentacoesEstoque).values({
        variacaoId: res.insertId,
        usuarioId: adminId,
        tipo: "ENTRADA_COMPRA",
        quantidade: v.estoque,
        saldoAnterior: 0,
        saldoPosterior: v.estoque,
        referenciaOrigem: "SEED-INICIAL",
        motivo: "Carga inicial de estoque",
        criadoEm: now,
      });
    }
    console.log("[seed] categorias, produtos e variações criados.");
  }
}

seed()
  .then(async () => {
    await pool.end();
    console.log("[seed] concluído com sucesso.");
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("[seed] erro:", err);
    await pool.end();
    process.exit(1);
  });
