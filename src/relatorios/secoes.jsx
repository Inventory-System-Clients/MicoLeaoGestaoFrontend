// O que cada seção dos Relatórios mostra: indicadores do topo, avisos e
// tabelas. A mesma definição serve para a tela e para o "Exportar tudo".
import { dataBr, horas, numero, pct, reais, rotuloPeriodo, somar } from "./kit";

const ind = (rotulo, valor, extra = {}) => ({ rotulo, valor, ...extra });
const comp = (i) => i?.variacao ?? null;

// Colunas reaproveitadas
const C = {
  periodo: { label: "Período", key: "periodo", valor: (l) => rotuloPeriodo(l.periodo) },
  loja: { label: "Loja", key: "loja" },
  shopping: { label: "Shopping", key: "shopping" },
  maquina: { label: "Máquina", key: "maquina" },
  qtd: (label = "Quantidade") => ({ label, key: "quantidade", tipo: "numero" }),
  fichas: { label: "Fichas", key: "fichas", tipo: "numero" },
  sairam: { label: "Prêmios saíram", key: "sairam", tipo: "numero" },
  abastecidas: { label: "Abastecidos", key: "abastecidas", tipo: "numero" },
  faturado: { label: "Faturamento (fichas)", key: "valorFaturado", tipo: "moeda" },
  fichasPorPremio: { label: "Fichas por prêmio", key: "fichasPorPremio", tipo: "numero" },
};

const NOTA_FILTRO_FIN = (d) =>
  d?.totais?.foraDoFiltroQuantidade
    ? `Filtrando por loja/shopping, ficam de fora ${d.totais.foraDoFiltroQuantidade} lançamentos sem loja (salários, despesas gerais), que somam ${reais(Math.abs(d.totais.foraDoFiltro))}.`
    : null;

export const SECOES = [
  // ------------------------------------------------------------ resumo
  {
    id: "resumo",
    nome: "Resumo",
    icone: "✨",
    descricao: "O principal de tudo em uma tela, comparado com o período anterior do mesmo tamanho.",
    usa: ["período", "loja", "shopping", "máquina", "prêmio"],
    indicadores: (d) => {
      const i = d.indicadores;
      return [
        ind("Receita", reais(i.receita.atual), { variacao: comp(i.receita), icone: "💰", destaque: true }),
        ind("Despesas e custos", reais(i.despesas.atual), { variacao: comp(i.despesas), inverter: true, icone: "💸" }),
        ind("Lucro líquido", reais(i.lucroLiquido.atual), { variacao: comp(i.lucroLiquido), icone: "📈", tom: i.lucroLiquido.atual < 0 ? "text-red-600" : "text-emerald-700" }),
        ind("Margem", pct(i.margem.atual), { detalhe: "lucro ÷ receita", icone: "🎯" }),
        ind("Fichas", numero(i.fichas.atual), { variacao: comp(i.fichas), icone: "🪙" }),
        ind("Prêmios que saíram", numero(i.premios.atual), { variacao: comp(i.premios), icone: "🎁" }),
        ind("Movimentações", numero(i.movimentacoes.atual), { variacao: comp(i.movimentacoes), icone: "📝" }),
        ind("Fichas por prêmio", numero(i.fichasPorPremio.atual, 1), { detalhe: "quanto maior, mais a máquina segura", icone: "⚖️" }),
        ind("Máquinas operando", `${numero(d.maquinas.emOperacao)} de ${numero(d.maquinas.maquinas)}`, { detalhe: `${d.maquinas.semColeta7} sem coleta há +7 dias`, icone: "🎰" }),
        ind("Manutenções abertas", numero(d.manutencao.abertasHoje), { detalhe: `${d.manutencao.total} abertas no período`, icone: "🔧" }),
        ind("Estoque (valor)", reais(d.estoque.valorTotal), { detalhe: `${d.estoque.abaixoMinimo} itens abaixo do mínimo`, icone: "📦" }),
        ind("Compras no período", reais(d.compras.valorReais), { detalhe: `${d.compras.compras} pedidos`, icone: "🛒" }),
      ];
    },
    notas: (d) => [`As setas comparam com o período anterior do mesmo tamanho (${dataBr(d.periodoAnterior.inicio)} a ${dataBr(d.periodoAnterior.fim)}).`],
    tabelas: (d) => [
      {
        titulo: "Evolução no período",
        icone: "📅",
        aberta: true,
        colunas: [
          C.periodo,
          { label: "Receita", key: "receita", tipo: "moeda" },
          { label: "Despesas", key: "despesa", tipo: "moeda" },
          { label: "Resultado", key: "resultado", tipo: "moeda" },
          C.fichas,
          C.sairam,
        ],
        linhas: d.serie,
        totais: somar(d.serie, ["receita", "despesa", "resultado", "fichas", "sairam"]),
      },
      {
        titulo: "Lojas que mais faturaram",
        icone: "🏆",
        colunas: [C.loja, C.shopping, { label: "Receita", key: "receita", tipo: "moeda" }, { label: "Resultado", key: "resultado", tipo: "moeda" }, { label: "Margem", key: "margem", tipo: "percentual" }],
        linhas: d.topLojas,
      },
      {
        titulo: "Prêmios que mais saíram",
        icone: "🎁",
        colunas: [{ label: "Prêmio", key: "premio", valor: (l) => `${l.emoji} ${l.premio}` }, C.sairam, { label: "Custo", key: "custo", tipo: "moeda" }],
        linhas: d.topPremios,
      },
      {
        titulo: "Máquinas com mais fichas",
        icone: "🎰",
        colunas: [{ label: "Máquina", key: "codigo" }, C.loja, C.fichas, C.sairam, C.faturado],
        linhas: d.topMaquinas,
      },
      {
        titulo: "Atenção: máquinas sem coleta há mais de 7 dias",
        icone: "⚠️",
        colunas: [{ label: "Máquina", key: "codigo" }, C.loja, { label: "Última coleta", key: "ultimaColeta", tipo: "data" }, { label: "Dias", key: "diasSemColeta", tipo: "numero" }],
        linhas: d.atencao.maquinasSemColeta,
      },
      {
        titulo: "Atenção: estoque baixo ou zerado",
        icone: "📉",
        colunas: [{ label: "Local", key: "local" }, { label: "Prêmio", key: "premio" }, C.qtd(), { label: "Mínimo", key: "minimo", tipo: "numero" }, { label: "Situação", key: "situacao" }],
        linhas: d.atencao.estoqueBaixo,
      },
      {
        titulo: "Atenção: lojas no prejuízo",
        icone: "🔻",
        colunas: [C.loja, { label: "Receita", key: "receita", tipo: "moeda" }, { label: "Resultado", key: "resultado", tipo: "moeda" }],
        linhas: d.atencao.lojasNoPrejuizo,
      },
    ],
  },

  // ------------------------------------------------------------ financeiro
  {
    id: "financeiro",
    nome: "Financeiro",
    icone: "💰",
    descricao: "DRE gerencial: receitas, custos e despesas de todo o sistema, sem nada contado duas vezes.",
    usa: ["período", "loja", "shopping"],
    indicadores: (d) => {
      const t = d.totais;
      const lista = [
        ind("Receita bruta", reais(t.receitaBruta), { icone: "💰", destaque: true }),
        ind("Custo dos prêmios (CMV)", reais(t.custos), { icone: "🎁" }),
        ind("Lucro bruto", reais(t.lucroBruto), { icone: "🧮" }),
        ind("Despesas e custos", reais(t.despesas), { icone: "💸" }),
        ind("Resultado operacional", reais(t.resultadoOperacional), { tom: t.resultadoOperacional < 0 ? "text-red-600" : "text-emerald-700", icone: "⚙️" }),
        ind("Lucro líquido", reais(t.lucroLiquido), { tom: t.lucroLiquido < 0 ? "text-red-600" : "text-emerald-700", icone: "📈" }),
        ind("Margem líquida", pct(t.margem), { icone: "🎯" }),
        ind("Investimentos", reais(t.investimentos), { icone: "🏗️" }),
      ];
      if (d.contas) {
        lista.push(
          ind("A pagar em aberto", reais(d.contas.aPagar), { detalhe: `${reais(d.contas.pagarVencido)} vencido`, icone: "🧾" }),
          ind("A receber em aberto", reais(d.contas.aReceber), { detalhe: `${reais(d.contas.receberVencido)} vencido`, icone: "📥" }),
        );
      }
      return lista;
    },
    notas: (d) => [
      "Junta as contas do Financeiro com o que vem dos outros módulos (registro de dinheiro, gastos, salários, aluguéis, campanhas...). Malote já está no registro de dinheiro e manutenção já é gasto variável: nada entra duas vezes.",
      NOTA_FILTRO_FIN(d),
    ],
    tabelas: (d) => [
      {
        titulo: "DRE gerencial",
        icone: "🧮",
        aberta: true,
        limite: 60,
        colunas: [
          { label: "Linha", key: "nome", fixa: true, render: (l) => <span className={l.tipo === "categoria" ? "pl-4 text-slate-600" : ""}>{l.nome}</span> },
          ...(d.meses.length > 1 ? d.meses.map((m) => ({ label: rotuloPeriodo(m.chave), key: `m_${m.chave}`, tipo: "moeda", valor: (l) => l.meses[m.chave] })) : []),
          { label: "Total", key: "total", tipo: "moeda" },
        ],
        linhas: d.dre,
        semOrdenar: true,
        classeLinha: (l) => (l.tipo === "total" ? "bg-orange-50/70 font-bold" : l.tipo === "grupo" ? "font-semibold" : ""),
      },
      {
        titulo: "Resultado por loja",
        icone: "🏪",
        colunas: [
          C.loja,
          C.shopping,
          { label: "Receita", key: "receita", tipo: "moeda" },
          { label: "Custos", key: "custos", tipo: "moeda" },
          { label: "Despesas", key: "despesas", tipo: "moeda" },
          { label: "Resultado", key: "resultado", tipo: "moeda" },
          { label: "Margem", key: "margem", tipo: "percentual" },
        ],
        linhas: d.porLoja,
        totais: somar(d.porLoja, ["receita", "custos", "despesas", "resultado"]),
      },
      {
        titulo: "Resultado por shopping",
        icone: "🏬",
        colunas: [C.shopping, { label: "Lojas", key: "lojas", tipo: "numero" }, { label: "Receita", key: "receita", tipo: "moeda" }, { label: "Custos", key: "custos", tipo: "moeda" }, { label: "Despesas", key: "despesas", tipo: "moeda" }, { label: "Resultado", key: "resultado", tipo: "moeda" }],
        linhas: d.porShopping,
        totais: somar(d.porShopping, ["receita", "custos", "despesas", "resultado"]),
      },
      {
        titulo: "Por categoria",
        icone: "🗂️",
        colunas: [{ label: "Categoria", key: "nome", valor: (l) => `${l.codigo} · ${l.nome}` }, { label: "Grupo", key: "grupoNome" }, { label: "Tipo", key: "tipo" }, C.qtd("Lançamentos"), { label: "Valor", key: "valor", tipo: "moeda" }],
        linhas: d.porCategoria,
      },
      {
        titulo: "Receita por forma de recebimento",
        icone: "💳",
        colunas: [{ label: "Forma", key: "forma" }, { label: "Valor", key: "valor", tipo: "moeda" }],
        linhas: d.formasRecebimento,
        totais: somar(d.formasRecebimento, ["valor"]),
      },
      {
        titulo: "De onde vêm os valores",
        icone: "🧭",
        colunas: [{ label: "Origem", key: "origem" }, C.qtd("Lançamentos"), { label: "Receitas", key: "receita", tipo: "moeda" }, { label: "Despesas", key: "despesa", tipo: "moeda" }],
        linhas: d.porOrigem,
        totais: somar(d.porOrigem, ["quantidade", "receita", "despesa"]),
      },
      ...(d.contas
        ? [
            {
              titulo: "Contas em aberto por vencimento (hoje)",
              icone: "⏳",
              colunas: [{ label: "Faixa", key: "nome" }, { label: "A pagar", key: "PAGAR", tipo: "moeda" }, { label: "Qtd.", key: "quantidadePAGAR", tipo: "numero" }, { label: "A receber", key: "RECEBER", tipo: "moeda" }, { label: "Qtd. ", key: "quantidadeRECEBER", tipo: "numero" }],
              linhas: d.contas.faixas,
              totais: somar(d.contas.faixas, ["PAGAR", "quantidadePAGAR", "RECEBER", "quantidadeRECEBER"]),
            },
          ]
        : []),
      {
        titulo: "Todos os lançamentos",
        icone: "📒",
        colunas: [{ label: "Data", key: "dia", tipo: "data" }, { label: "Tipo", key: "tipo" }, { label: "Categoria", key: "categoria" }, { label: "Descrição", key: "descricao" }, C.loja, { label: "Origem", key: "origem" }, { label: "Valor", key: "valor", tipo: "moeda" }],
        linhas: d.lancamentos,
        limite: 15,
      },
    ],
  },

  // ------------------------------------------------------------ lojas
  {
    id: "lojas",
    nome: "Lojas e shoppings",
    icone: "🏪",
    descricao: "Cada loja e máquina avulsa: dinheiro, máquinas, fichas, prêmios, manutenção e estoque.",
    usa: ["período", "loja", "shopping"],
    indicadores: (d) => [
      ind("Lojas", numero(d.totais.lojas), { detalhe: `+ ${d.totais.avulsas} máquinas avulsas`, icone: "🏪", destaque: true }),
      ind("Receita das lojas", reais(d.totais.receita), { icone: "💰" }),
      ind("Resultado das lojas", reais(d.totais.resultado), { tom: d.totais.resultado < 0 ? "text-red-600" : "text-emerald-700", icone: "📈" }),
      ind("Despesas gerais (sem loja)", reais(d.totais.despesasGerais), { detalhe: "salários, administrativo...", icone: "🏢" }),
      ind("Máquinas", numero(d.totais.maquinas), { icone: "🎰" }),
      ind("Lojas no prejuízo", numero(d.totais.comPrejuizo), { icone: "🔻", tom: d.totais.comPrejuizo ? "text-red-600" : undefined }),
    ],
    notas: () => ["Resultado da loja = receita − custos − despesas lançados nela. Despesas gerais (sem loja) aparecem à parte."],
    tabelas: (d) => [
      {
        titulo: "Lojas",
        icone: "🏪",
        aberta: true,
        limite: 15,
        colunas: [
          C.loja,
          { label: "Tipo", key: "tipo" },
          C.shopping,
          { label: "Máquinas", key: "maquinas", tipo: "numero" },
          { label: "Receita", key: "receita", tipo: "moeda" },
          { label: "Custos", key: "custos", tipo: "moeda" },
          { label: "Despesas", key: "despesas", tipo: "moeda" },
          { label: "Resultado", key: "resultado", tipo: "moeda" },
          { label: "Margem", key: "margem", tipo: "percentual" },
          C.fichas,
          C.sairam,
          { label: "Manutenções", key: "manutencoes", tipo: "numero" },
          { label: "Estoque (R$)", key: "estoqueValor", tipo: "moeda" },
        ],
        linhas: d.lista,
        totais: somar(d.lista, ["maquinas", "receita", "custos", "despesas", "resultado", "fichas", "sairam", "manutencoes"]),
      },
      {
        titulo: "Por shopping",
        icone: "🏬",
        colunas: [C.shopping, { label: "Pontos", key: "lojas", tipo: "numero" }, { label: "Máquinas", key: "maquinas", tipo: "numero" }, { label: "Receita", key: "receita", tipo: "moeda" }, { label: "Resultado", key: "resultado", tipo: "moeda" }, { label: "Margem", key: "margem", tipo: "percentual" }, C.fichas, C.sairam],
        linhas: d.porShopping,
        totais: somar(d.porShopping, ["lojas", "maquinas", "receita", "resultado", "fichas", "sairam"]),
      },
    ],
  },

  // ------------------------------------------------------------ máquinas
  {
    id: "maquinas",
    nome: "Máquinas",
    icone: "🎰",
    descricao: "Desempenho de cada máquina, situação, coletas e transferências.",
    usa: ["período", "loja", "shopping", "máquina"],
    indicadores: (d) => [
      ind("Máquinas", numero(d.totais.maquinas), { icone: "🎰", destaque: true }),
      ind("Em operação", numero(d.totais.emOperacao), { icone: "✅" }),
      ind("Em manutenção", numero(d.totais.emManutencao), { icone: "🔧" }),
      ind("Paradas / sem loja", numero(d.totais.paradas), { icone: "⏸️" }),
      ind("Sem coleta há +7 dias", numero(d.totais.semColeta7), { icone: "⚠️", tom: d.totais.semColeta7 ? "text-amber-600" : undefined }),
      ind("Fichas", numero(d.totais.fichas), { icone: "🪙" }),
      ind("Faturamento pelas fichas", reais(d.totais.valorFaturado), { detalhe: "estimado: fichas × valor da ficha", icone: "🧮" }),
      ind("Dinheiro contado nas máquinas", reais(d.totais.receitaContada), { detalhe: "registro de dinheiro por máquina", icone: "💵" }),
    ],
    notas: () => ["Faturamento pelas fichas é uma estimativa da leitura. O dinheiro que conta no resultado é o registrado (seção Financeiro)."],
    tabelas: (d) => [
      {
        titulo: "Máquinas",
        icone: "🎰",
        aberta: true,
        limite: 15,
        colunas: [
          { label: "Código", key: "codigo" },
          { label: "Nome", key: "nome" },
          { label: "Tipo", key: "tipo" },
          C.loja,
          { label: "Situação", key: "status" },
          { label: "Prêmio", key: "premio" },
          { label: "Movim.", key: "movimentacoes", tipo: "numero" },
          C.fichas,
          C.sairam,
          C.fichasPorPremio,
          C.faturado,
          { label: "Dinheiro contado", key: "receitaContada", tipo: "moeda" },
          { label: "Última coleta", key: "ultimaColeta", tipo: "data" },
          { label: "Dias sem coleta", key: "diasSemColeta", tipo: "numero" },
          { label: "Manutenções", key: "manutencoes", tipo: "numero" },
        ],
        linhas: d.lista,
        totais: somar(d.lista, ["movimentacoes", "fichas", "sairam", "valorFaturado", "receitaContada", "manutencoes"]),
      },
      { titulo: "Por situação", icone: "🚦", colunas: [{ label: "Situação", key: "status" }, C.qtd("Máquinas")], linhas: d.porStatus },
      { titulo: "Por tipo de máquina", icone: "🧩", colunas: [{ label: "Tipo", key: "tipo" }, C.qtd("Máquinas"), C.fichas, C.sairam, C.faturado], linhas: d.porTipo },
      {
        titulo: "Transferências de máquinas",
        icone: "🚚",
        colunas: [{ label: "Data", key: "dia", tipo: "data" }, C.maquina, { label: "De", key: "origem" }, { label: "Para", key: "destino" }, { label: "Quem", key: "usuario" }, { label: "Observação", key: "observacao" }],
        linhas: d.transferencias,
      },
    ],
  },

  // ------------------------------------------------------------ movimentações
  {
    id: "movimentacoes",
    nome: "Movimentações",
    icone: "📝",
    descricao: "Coletas e abastecimentos das máquinas: quem fez, onde, quando e quanto.",
    usa: ["período", "loja", "shopping", "máquina", "prêmio", "pessoa"],
    indicadores: (d) => [
      ind("Movimentações", numero(d.totais.movimentacoes), { icone: "📝", destaque: true }),
      ind("Fichas", numero(d.totais.fichas), { icone: "🪙" }),
      ind("Prêmios que saíram", numero(d.totais.sairam), { icone: "🎁" }),
      ind("Prêmios abastecidos", numero(d.totais.abastecidas), { icone: "📥" }),
      ind("Fichas por prêmio", numero(d.totais.fichasPorPremio, 1), { icone: "⚖️" }),
      ind("Faturamento pelas fichas", reais(d.totais.valorFaturado), { icone: "🧮" }),
      ind("Máquinas visitadas", numero(d.totais.maquinas), { detalhe: `em ${d.totais.lojas} lojas`, icone: "🎰" }),
      ind("Pessoas", numero(d.totais.pessoas), { icone: "👥" }),
    ],
    tabelas: (d) => {
      const campos = [C.fichas, C.sairam, C.abastecidas, C.fichasPorPremio, C.faturado];
      return [
        { titulo: "Evolução", icone: "📅", aberta: true, colunas: [C.periodo, { label: "Movimentações", key: "movimentacoes", tipo: "numero" }, C.fichas, C.sairam, C.abastecidas, C.faturado], linhas: d.serie, totais: somar(d.serie, ["movimentacoes", "fichas", "sairam", "abastecidas", "valorFaturado"]) },
        { titulo: "Por loja", icone: "🏪", colunas: [C.loja, C.shopping, C.qtd("Movim."), ...campos], linhas: d.porLoja, totais: somar(d.porLoja, ["quantidade", "fichas", "sairam", "abastecidas", "valorFaturado"]) },
        { titulo: "Por pessoa", icone: "👤", colunas: [{ label: "Pessoa", key: "usuario" }, C.qtd("Movim."), ...campos], linhas: d.porUsuario, totais: somar(d.porUsuario, ["quantidade", "fichas", "sairam", "abastecidas", "valorFaturado"]) },
        { titulo: "Por máquina", icone: "🎰", colunas: [C.maquina, C.loja, C.qtd("Movim."), ...campos], linhas: d.porMaquina },
        { titulo: "Por dia da semana", icone: "🗓️", colunas: [{ label: "Dia", key: "dia" }, { label: "Movim.", key: "movimentacoes", tipo: "numero" }, C.fichas, C.sairam], linhas: d.porDiaSemana },
        {
          titulo: "Todas as movimentações",
          icone: "📋",
          limite: 15,
          colunas: [
            { label: "Data", key: "dia", tipo: "data" },
            { label: "Hora", key: "hora" },
            C.loja,
            C.maquina,
            { label: "Quem", key: "usuario" },
            { label: "Antes", key: "totalPre", tipo: "numero" },
            C.sairam,
            C.abastecidas,
            { label: "Depois", key: "totalPos", tipo: "numero" },
            C.fichas,
            C.faturado,
            { label: "Ocorrência", key: "ocorrencia" },
            { label: "Observações", key: "observacoes" },
          ],
          linhas: d.lista,
          totais: somar(d.lista, ["sairam", "abastecidas", "fichas", "valorFaturado"]),
        },
      ];
    },
  },

  // ------------------------------------------------------------ prêmios
  {
    id: "premios",
    nome: "Prêmios",
    icone: "🎁",
    descricao: "Quais prêmios saíram, quanto custaram e onde.",
    usa: ["período", "loja", "shopping", "máquina", "prêmio", "pessoa"],
    indicadores: (d) => [
      ind("Prêmios que saíram", numero(d.totais.sairam), { icone: "🎁", destaque: true }),
      ind("Custo dos prêmios", reais(d.totais.custo), { detalhe: "custo na data da saída", icone: "💸" }),
      ind("Custo médio por prêmio", reais(d.totais.custoMedio), { icone: "🏷️" }),
      ind("Abastecidos", numero(d.totais.abastecidas), { icone: "📥" }),
      ind("Retirados", numero(d.totais.retiradas), { icone: "↩️" }),
      ind("Prêmios diferentes", numero(d.totais.premiosDiferentes), { icone: "🧸" }),
    ],
    notas: () => ["O custo dos prêmios aqui é o mesmo “Custo dos prêmios (CMV)” do Financeiro — é a mesma conta vista por prêmio, não some os dois."],
    tabelas: (d) => [
      {
        titulo: "Prêmios",
        icone: "🎁",
        aberta: true,
        limite: 15,
        colunas: [
          { label: "Prêmio", key: "premio", valor: (l) => `${l.emoji} ${l.premio}` },
          { label: "Código", key: "codigo" },
          { label: "Categoria", key: "categoria" },
          C.sairam,
          C.abastecidas,
          { label: "Retirados", key: "retiradas", tipo: "numero" },
          { label: "Custo", key: "custo", tipo: "moeda" },
          { label: "Custo médio", key: "custoMedio", tipo: "moeda" },
          { label: "Máquinas", key: "maquinas", tipo: "numero" },
          { label: "Lojas", key: "lojas", tipo: "numero" },
        ],
        linhas: d.lista,
        totais: somar(d.lista, ["sairam", "abastecidas", "retiradas", "custo"]),
      },
      { titulo: "Por categoria", icone: "🗂️", colunas: [{ label: "Categoria", key: "categoria" }, C.sairam, C.abastecidas, { label: "Custo", key: "custo", tipo: "moeda" }], linhas: d.porCategoria, totais: somar(d.porCategoria, ["sairam", "abastecidas", "custo"]) },
      { titulo: "Por loja", icone: "🏪", colunas: [C.loja, C.sairam, C.abastecidas, { label: "Custo", key: "custo", tipo: "moeda" }], linhas: d.porLoja, totais: somar(d.porLoja, ["sairam", "abastecidas", "custo"]) },
      { titulo: "Evolução", icone: "📅", colunas: [C.periodo, C.sairam, C.abastecidas, { label: "Custo", key: "custo", tipo: "moeda" }], linhas: d.serie, totais: somar(d.serie, ["sairam", "abastecidas", "custo"]) },
    ],
  },

  // ------------------------------------------------------------ estoque
  {
    id: "estoque",
    nome: "Estoque",
    icone: "📦",
    descricao: "Onde estão os prêmios agora (depósito, lojas e dentro das máquinas), entradas e saídas no período e peças.",
    usa: ["período (entradas e saídas)", "loja", "shopping", "máquina", "prêmio"],
    indicadores: (d) => [
      ind("Valor em estoque", reais(d.totais.valorTotal), { detalhe: "depósito + lojas + máquinas", icone: "📦", destaque: true }),
      ind("No depósito", numero(d.totais.unidadesDeposito), { detalhe: reais(d.totais.valorDeposito), icone: "🏭" }),
      ind("Nas lojas", numero(d.totais.unidadesLojas), { detalhe: reais(d.totais.valorLojas), icone: "🏪" }),
      ind("Dentro das máquinas", numero(d.totais.unidadesMaquinas), { detalhe: reais(d.totais.valorMaquinas), icone: "🎰" }),
      ind("Abaixo do mínimo", numero(d.totais.abaixoMinimo), { icone: "📉", tom: d.totais.abaixoMinimo ? "text-amber-600" : undefined }),
      ind("Zerados", numero(d.totais.zerados), { icone: "🚫", tom: d.totais.zerados ? "text-red-600" : undefined }),
      ind("Entradas / saídas no período", `${numero(d.totais.entradas)} / ${numero(d.totais.saidas)}`, { icone: "🔁" }),
      ind("Peças (valor)", reais(d.totais.valorPecas), { detalhe: `${d.totais.pecasAbaixoMinimo} abaixo do mínimo`, icone: "🔩" }),
    ],
    notas: () => ["A posição do estoque é a de agora. O período vale para as entradas e saídas. Valores pelo custo atual do prêmio."],
    tabelas: (d) => [
      {
        titulo: "Por prêmio",
        icone: "🎁",
        aberta: true,
        limite: 12,
        colunas: [{ label: "Prêmio", key: "premio", valor: (l) => `${l.emoji} ${l.premio}` }, { label: "Categoria", key: "categoria" }, { label: "Depósito", key: "deposito", tipo: "numero" }, { label: "Lojas", key: "lojas", tipo: "numero" }, { label: "Total", key: "quantidade", tipo: "numero" }, { label: "Valor", key: "valor", tipo: "moeda" }],
        linhas: d.porPremio,
        totais: somar(d.porPremio, ["deposito", "lojas", "quantidade", "valor"]),
      },
      { titulo: "Por local", icone: "📍", colunas: [{ label: "Local", key: "local" }, { label: "Unidades", key: "quantidade", tipo: "numero" }, { label: "Valor", key: "valor", tipo: "moeda" }, { label: "Itens em alerta", key: "abaixoMinimo", tipo: "numero" }], linhas: d.porLocal, totais: somar(d.porLocal, ["quantidade", "valor", "abaixoMinimo"]) },
      {
        titulo: "Posição detalhada (local × prêmio)",
        icone: "🔎",
        limite: 15,
        colunas: [{ label: "Local", key: "local" }, { label: "Prêmio", key: "premio" }, { label: "Categoria", key: "categoria" }, C.qtd(), { label: "Mínimo", key: "minimo", tipo: "numero" }, { label: "Custo unit.", key: "custoUnitario", tipo: "moeda" }, { label: "Valor", key: "valor", tipo: "moeda" }, { label: "Situação", key: "situacao" }],
        linhas: d.posicoes,
        totais: somar(d.posicoes, ["quantidade", "valor"]),
        classeLinha: (l) => (l.situacao === "Zerado" ? "text-red-700" : l.situacao !== "OK" ? "text-amber-700" : ""),
      },
      {
        titulo: "Dentro das máquinas",
        icone: "🎰",
        colunas: [C.maquina, C.loja, { label: "Prêmio", key: "premio" }, C.qtd(), { label: "Capacidade", key: "capacidade", tipo: "numero" }, { label: "Ocupação", key: "ocupacao", tipo: "percentual" }, { label: "Valor", key: "valor", tipo: "moeda" }, { label: "Última coleta", key: "ultimaColeta", tipo: "data" }],
        linhas: d.naMaquina,
        totais: somar(d.naMaquina, ["quantidade", "capacidade", "valor"]),
      },
      {
        titulo: "Entradas e saídas no período",
        icone: "🔁",
        limite: 12,
        colunas: [{ label: "Data", key: "dia", tipo: "data" }, { label: "Local", key: "local" }, { label: "Prêmio", key: "premio" }, { label: "Tipo", key: "tipo" }, C.qtd(), { label: "Valor", key: "valor", tipo: "moeda" }, { label: "Quem", key: "usuario" }, { label: "Observação", key: "observacao" }],
        linhas: d.movimentos,
      },
      {
        titulo: "Peças",
        icone: "🔩",
        colunas: [{ label: "Código", key: "codigo" }, { label: "Peça", key: "peca" }, C.qtd(), { label: "Mínimo", key: "minimo", tipo: "numero" }, { label: "Quebradas", key: "quebradas", tipo: "numero" }, { label: "Custo unit.", key: "custoUnitario", tipo: "moeda" }, { label: "Valor", key: "valor", tipo: "moeda" }, { label: "Situação", key: "situacao" }],
        linhas: d.pecas,
        totais: somar(d.pecas, ["quantidade", "quebradas", "valor"]),
      },
    ],
  },

  // ------------------------------------------------------------ manutenção
  {
    id: "manutencao",
    nome: "Manutenção",
    icone: "🔧",
    descricao: "Chamados abertos no período: situação, tempo para resolver e custo.",
    usa: ["período", "loja", "shopping", "máquina"],
    indicadores: (d) => [
      ind("Chamados no período", numero(d.totais.total), { icone: "🔧", destaque: true }),
      ind("Ainda abertos", numero(d.totais.abertas), { icone: "⏳", tom: d.totais.abertas ? "text-amber-600" : undefined }),
      ind("Resolvidos", numero(d.totais.fechadas), { icone: "✅" }),
      ind("Tempo médio para resolver", d.totais.tempoMedioDias === null ? "—" : `${numero(d.totais.tempoMedioDias, 1)} dias`, { icone: "⏱️" }),
      ind("Custo das manutenções", reais(d.totais.custo), { detalhe: "já está nos gastos variáveis", icone: "💸" }),
      ind("Abertos hoje (todos)", numero(d.totais.abertasHoje), { icone: "📌" }),
    ],
    notas: () => ["O custo da manutenção já entra no Financeiro como gasto variável — aqui é só para consulta."],
    tabelas: (d) => [
      {
        titulo: "Chamados",
        icone: "🔧",
        aberta: true,
        limite: 12,
        colunas: [{ label: "Aberto em", key: "aberta", tipo: "data" }, { label: "Título", key: "titulo" }, C.loja, C.maquina, { label: "Tipo", key: "tipo" }, { label: "Situação", key: "status" }, { label: "Fechado em", key: "fechadaEm", tipo: "data" }, { label: "Dias", key: "dias", tipo: "numero" }, { label: "Custo", key: "custo", tipo: "moeda" }, { label: "Responsável", key: "responsavel" }, { label: "Aberto por", key: "abertaPor" }],
        linhas: d.lista,
        totais: somar(d.lista, ["custo"]),
      },
      { titulo: "Por situação", icone: "🚦", colunas: [{ label: "Situação", key: "status" }, C.qtd("Chamados")], linhas: d.porStatus },
      { titulo: "Por tipo de problema", icone: "🧩", colunas: [{ label: "Tipo", key: "tipo" }, C.qtd("Chamados"), { label: "Custo", key: "custo", tipo: "moeda" }], linhas: d.porTipo },
      { titulo: "Por loja", icone: "🏪", colunas: [C.loja, C.qtd("Chamados"), { label: "Custo", key: "custo", tipo: "moeda" }], linhas: d.porLoja },
      { titulo: "Máquinas com mais chamados", icone: "🎰", colunas: [C.maquina, C.loja, C.qtd("Chamados"), { label: "Custo", key: "custo", tipo: "moeda" }], linhas: d.porMaquina },
      { titulo: "Evolução", icone: "📅", colunas: [C.periodo, { label: "Abertos", key: "abertas", tipo: "numero" }, { label: "Fechados", key: "fechadas", tipo: "numero" }], linhas: d.serie, totais: somar(d.serie, ["abertas", "fechadas"]) },
    ],
  },

  // ------------------------------------------------------------ compras
  {
    id: "compras",
    nome: "Compras",
    icone: "🛒",
    descricao: "Pedidos de compra (prêmios, insumos, peças): fornecedores, itens e valores.",
    usa: ["período", "loja (itens da loja)", "prêmio"],
    indicadores: (d) => [
      ind("Valor comprado", reais(d.totais.valorReais), { detalhe: "em reais (dólar convertido)", icone: "🛒", destaque: true }),
      ind("Pedidos", numero(d.totais.compras), { detalhe: `${d.totais.itens} itens`, icone: "🧾" }),
      ind("Recebidos", numero(d.totais.recebidas), { icone: "✅" }),
      ind("A caminho", numero(d.totais.aCaminho), { icone: "🚚" }),
      ind("Pesquisando", numero(d.totais.pesquisando), { icone: "🔎" }),
      ind("Com pendência", numero(d.totais.comPendencia), { icone: "⚠️", tom: d.totais.comPendencia ? "text-amber-600" : undefined }),
      ind("Fornecedores", numero(d.totais.fornecedores), { icone: "🤝" }),
    ],
    notas: () => ["Valor comprado não é despesa do período: o prêmio vira custo quando sai da máquina, e o pagamento aparece no Financeiro (contas a pagar)."],
    tabelas: (d) => [
      {
        titulo: "Pedidos",
        icone: "🧾",
        aberta: true,
        limite: 12,
        colunas: [{ label: "Data", key: "dia", tipo: "data" }, { label: "Pedido", key: "pedido" }, { label: "Fornecedor", key: "fornecedor" }, { label: "Situação", key: "status" }, { label: "Itens", key: "itens", tipo: "numero" }, { label: "Moeda", key: "moeda" }, { label: "Valor (moeda)", key: "valor", tipo: "numero", casas: 2 }, { label: "Valor (R$)", key: "valorReais", tipo: "moeda" }, { label: "Recebido em", key: "recebidoEm", tipo: "data" }],
        linhas: d.lista,
        totais: somar(d.lista, ["itens", "valorReais"]),
      },
      {
        titulo: "Itens comprados",
        icone: "📦",
        limite: 12,
        colunas: [{ label: "Data", key: "dia", tipo: "data" }, { label: "Pedido", key: "pedido" }, { label: "Fornecedor", key: "fornecedor" }, { label: "Tipo", key: "tipo" }, { label: "Item", key: "item" }, C.qtd(), { label: "Recebido", key: "recebida", tipo: "numero" }, { label: "Moeda", key: "moeda" }, { label: "Valor unit.", key: "valorUnitario", tipo: "numero", casas: 2 }, { label: "Total (R$)", key: "valorReais", tipo: "moeda" }, C.loja],
        linhas: d.itens,
        totais: somar(d.itens, ["quantidade", "recebida", "valorReais"]),
      },
      { titulo: "Por fornecedor", icone: "🤝", colunas: [{ label: "Fornecedor", key: "fornecedor" }, C.qtd("Pedidos"), { label: "Valor (R$)", key: "valorReais", tipo: "moeda" }], linhas: d.porFornecedor, totais: somar(d.porFornecedor, ["quantidade", "valorReais"]) },
      { titulo: "Por item", icone: "🏷️", colunas: [{ label: "Tipo", key: "tipo" }, { label: "Item", key: "item" }, { label: "Quantidade", key: "itens", tipo: "numero" }, { label: "Valor (R$)", key: "valorReais", tipo: "moeda" }], linhas: d.porItem },
      { titulo: "Por tipo", icone: "🧩", colunas: [{ label: "Tipo", key: "tipo" }, { label: "Quantidade", key: "quantidade", tipo: "numero" }, { label: "Valor (R$)", key: "valorReais", tipo: "moeda" }], linhas: d.porTipo },
      { titulo: "Por situação", icone: "🚦", colunas: [{ label: "Situação", key: "status" }, C.qtd("Pedidos"), { label: "Valor (R$)", key: "valorReais", tipo: "moeda" }], linhas: d.porStatus },
    ],
  },

  // ------------------------------------------------------------ ponto
  {
    id: "ponto",
    nome: "Ponto",
    icone: "⏰",
    descricao: "Horas trabalhadas, extras e faltas de cada funcionário.",
    usa: ["período", "pessoa"],
    indicadores: (d) => [
      ind("Funcionários", numero(d.totais.funcionarios), { icone: "👥", destaque: true }),
      ind("Dias trabalhados", numero(d.totais.diasTrabalhados), { icone: "📅" }),
      ind("Horas trabalhadas", horas(d.totais.trabalhadoMinutos), { icone: "⏰" }),
      ind("Horas extras", horas(d.totais.extraMinutos), { icone: "➕" }),
      ind("Horas devendo", horas(d.totais.debitoMinutos), { icone: "➖" }),
      ind("Saldo", horas(d.totais.saldoMinutos), { icone: "⚖️", tom: d.totais.saldoMinutos < 0 ? "text-red-600" : "text-emerald-700" }),
      ind("Dias incompletos", numero(d.totais.diasIncompletos), { icone: "⚠️" }),
      ind("Batidas fora do local", numero(d.totais.foraDoLocal), { icone: "📍" }),
    ],
    tabelas: (d) => [
      {
        titulo: "Por funcionário",
        icone: "👤",
        aberta: true,
        limite: 20,
        colunas: [
          { label: "Funcionário", key: "nome" },
          { label: "Perfil", key: "perfil" },
          { label: "Dias", key: "diasTrabalhados", tipo: "numero" },
          { label: "Trabalhado", key: "trabalhadoMinutos", tipo: "horas" },
          { label: "Extras", key: "extraMinutos", tipo: "horas" },
          { label: "Devendo", key: "debitoMinutos", tipo: "horas" },
          { label: "Saldo", key: "saldoMinutos", tipo: "horas" },
          { label: "Incompletos", key: "diasIncompletos", tipo: "numero" },
          { label: "Fora do local", key: "foraDoLocal", tipo: "numero" },
          { label: "Ajustes", key: "ajustes", tipo: "numero" },
        ],
        linhas: d.lista,
        totais: somar(d.lista, ["diasTrabalhados", "trabalhadoMinutos", "extraMinutos", "debitoMinutos", "saldoMinutos", "diasIncompletos", "foraDoLocal", "ajustes"]),
      },
    ],
  },

  // ------------------------------------------------------------ operação
  {
    id: "operacao",
    nome: "Operação",
    icone: "🚚",
    descricao: "Malotes, tarefas da agenda, envios para as lojas e campanhas.",
    usa: ["período", "loja", "shopping", "pessoa (tarefas)"],
    indicadores: (d) => [
      ind("Malotes", numero(d.totais.malotes), { detalhe: `${d.totais.malotesContados} contados`, icone: "👜", destaque: true }),
      ind("Valor contado nos malotes", reais(d.totais.valorContado), { detalhe: "já está no registro de dinheiro", icone: "💵" }),
      ind("Tarefas", numero(d.totais.tarefas), { detalhe: `${d.totais.tarefasFeitas} feitas (${pct(d.totais.tarefasPercentual)})`, icone: "✅" }),
      ind("Envios para lojas", numero(d.totais.envios), { icone: "📦" }),
      ind("Campanhas no período", numero(d.totais.campanhas), { icone: "🎪" }),
    ],
    notas: () => ["O dinheiro dos malotes já entra pelo registro de dinheiro (Financeiro) — aqui é só o acompanhamento."],
    tabelas: (d) => [
      { titulo: "Malotes", icone: "👜", aberta: true, colunas: [{ label: "Criado em", key: "dia", tipo: "data" }, { label: "Malote", key: "malote" }, { label: "Lacre", key: "lacre" }, C.loja, { label: "Situação", key: "status" }, { label: "Recolhido em", key: "recolhidoEm", tipo: "data" }, { label: "Recolhido por", key: "recolhidoPor" }, { label: "Contado em", key: "contadoEm", tipo: "data" }, { label: "Valor contado", key: "valorContado", tipo: "moeda" }], linhas: d.malotes, totais: somar(d.malotes, ["valorContado"]) },
      { titulo: "Malotes por situação", icone: "🚦", colunas: [{ label: "Situação", key: "status" }, C.qtd("Malotes"), { label: "Valor contado", key: "valorContado", tipo: "moeda" }], linhas: d.malotesPorStatus },
      { titulo: "Tarefas por pessoa", icone: "👤", colunas: [{ label: "Pessoa", key: "pessoa" }, C.qtd("Tarefas"), { label: "Feitas", key: "feitas", tipo: "numero" }], linhas: d.tarefasPorPessoa },
      { titulo: "Tarefas por situação", icone: "🚦", colunas: [{ label: "Situação", key: "status" }, C.qtd("Tarefas")], linhas: d.tarefasPorStatus },
      { titulo: "Tarefas", icone: "📋", limite: 12, colunas: [{ label: "Dia", key: "dia", tipo: "data" }, { label: "Código", key: "codigo" }, { label: "Título", key: "titulo" }, { label: "Tipo", key: "tipo" }, C.loja, { label: "Situação", key: "status" }, { label: "Responsável", key: "responsavel" }, { label: "Feita por", key: "feitaPor" }], linhas: d.tarefas },
      { titulo: "Envios para as lojas", icone: "📦", colunas: [{ label: "Data", key: "dia", tipo: "data" }, { label: "Destino", key: "destino" }, { label: "Separado por", key: "separadoPor" }, { label: "Despachado", key: "despachado" }, { label: "Observação", key: "observacao" }], linhas: d.envios },
      { titulo: "Campanhas", icone: "🎪", colunas: [{ label: "Campanha", key: "nome" }, { label: "Início", key: "inicio", tipo: "data" }, { label: "Fim", key: "fim", tipo: "data" }, { label: "Situação", key: "status" }], linhas: d.campanhas },
    ],
  },
];
