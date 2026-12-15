import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import {
  BotoesExportar,
  Carregando,
  COR,
  CORES,
  Erro,
  GradeIndicadores,
  Indicador,
  Nota,
  Tabela,
  colunasExportar,
  pct,
  reais,
  somar,
} from "../relatorios/kit";
import { CartaoGrafico, GraficoEvolucao } from "../relatorios/graficos";
import { rotuloMaquina } from "../utils/maquinas";
import { STATUS_CAMPANHA, dataBr } from "../utils/campanhas";
import { hojeBrasilia } from "../utils/dataBrasilia";

// Relatório da campanha: faturamento bruto e líquido, custos por tipo, dia a
// dia, por máquina, por shopping e por loja, custos detalhados e compras.
// Tudo sai do GET /campanhas/:id (o resultado já traz a receita e os prêmios
// de cada máquina por dia). Receita digitada à mão e custos sem dia (pessoas,
// veículos, gastos sem data) ficam na linha "Sem dia".

const somarDias = (dia, n) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const diasEntre = (inicio, fim) => {
  const lista = [];
  for (let d = inicio; d <= fim && lista.length < 3700; d = somarDias(d, 1)) lista.push(d);
  return lista;
};
const r2 = (v) => Math.round(Number(v || 0) * 100) / 100;
const NOME_FONTE = { VENDPAGO: "VendPago", BLYNK: "Blynk", MOVIMENTACOES: "Movimentações", MANUAL: "Digitada" };

function montarRelatorio(c) {
  const res = c.resultado;
  const hoje = hojeBrasilia();
  const fim = c.dataFim || (hoje < c.dataInicio ? c.dataInicio : hoje);
  const dias = diasEntre(c.dataInicio, fim);
  const porDia = new Map(dias.map((d) => [d, { dia: d, faturamento: 0, premios: 0, custoPremios: 0, gastos: 0 }]));
  const semDia = { faturamento: 0, gastos: 0 };
  const noDia = (dia) => porDia.get(dia);

  const calcPorItem = new Map((res.maquinas || []).map((m) => [m.id, m]));
  const maquinas = (c.maquinas || []).map((item) => {
    const calc = calcPorItem.get(item.id) || {};
    for (const [dia, v] of Object.entries(calc.receitaPorDia || {})) {
      if (noDia(dia)) noDia(dia).faturamento += Number(v || 0);
      else semDia.faturamento += Number(v || 0);
    }
    if (calc.fonte === "MANUAL") semDia.faturamento += Number(calc.receita || 0);
    for (const [dia, p] of Object.entries(calc.premiosPorDia || {})) {
      const alvo = noDia(dia);
      if (alvo) {
        alvo.premios += p.quantidade;
        alvo.custoPremios += p.custo;
      } else semDia.gastos += p.custo;
    }
    const loja = item.maquina?.loja;
    const diasMaquina = calc.inicio && calc.fim && calc.fim >= calc.inicio ? diasEntre(calc.inicio, calc.fim).length : 0;
    const faturamento = Number(calc.receita || 0);
    return {
      maquina: rotuloMaquina(item.maquina) || "—",
      loja: loja?.nome || "Depósito Principal",
      tipoLoja: loja?.tipo === "AVULSA" ? "Avulsa" : loja ? "Loja" : "—",
      shopping: loja?.shopping?.nome || "—",
      shoppingId: loja?.shopping?.id || "",
      lojaId: loja?.id || "",
      fonte: NOME_FONTE[calc.fonte] || calc.fonte || "—",
      periodo: calc.inicio ? `${dataBr(calc.inicio)} a ${dataBr(calc.fim)}` : "—",
      dias: diasMaquina,
      faturamento,
      mediaDia: diasMaquina ? r2(faturamento / diasMaquina) : 0,
      premios: Number(calc.premiosQuantidade || 0),
      custoPremios: Number(calc.premiosCusto || 0),
      liquido: r2(faturamento - Number(calc.premiosCusto || 0)),
    };
  });

  for (const g of c.custos || []) {
    if (g.data && noDia(g.data)) noDia(g.data).gastos += Number(g.valor || 0);
    else semDia.gastos += Number(g.valor || 0);
  }
  semDia.gastos += Number(res.custos.pessoas || 0) + Number(res.custos.veiculos || 0);

  let acumulado = 0;
  const diario = dias.map((d) => {
    const x = porDia.get(d);
    const liquido = r2(x.faturamento - x.custoPremios - x.gastos);
    acumulado = r2(acumulado + liquido);
    return { ...x, faturamento: r2(x.faturamento), custoPremios: r2(x.custoPremios), gastos: r2(x.gastos), liquido, acumulado };
  });
  if (semDia.faturamento || semDia.gastos) {
    const liquido = r2(semDia.faturamento - semDia.gastos);
    acumulado = r2(acumulado + liquido);
    diario.push({ dia: null, rotulo: "Sem dia", faturamento: r2(semDia.faturamento), premios: 0, custoPremios: 0, gastos: r2(semDia.gastos), liquido, acumulado });
  }

  // Por shopping e por loja
  const agrupar = (chave, base) => {
    const mapa = new Map();
    for (const m of maquinas) {
      const k = m[chave] || "—";
      const g = mapa.get(k) || { ...base(m), maquinas: 0, faturamento: 0, premios: 0, custoPremios: 0, liquido: 0 };
      g.maquinas += 1;
      g.faturamento = r2(g.faturamento + m.faturamento);
      g.premios += m.premios;
      g.custoPremios = r2(g.custoPremios + m.custoPremios);
      g.liquido = r2(g.liquido + m.liquido);
      mapa.set(k, g);
    }
    return [...mapa.values()].sort((a, b) => b.faturamento - a.faturamento);
  };
  const porShopping = agrupar("shopping", (m) => ({ shopping: m.shopping }));
  const porLoja = agrupar("loja", (m) => ({ loja: m.loja, tipoLoja: m.tipoLoja, shopping: m.shopping }));

  // Custos detalhados
  const custos = [
    ...((res.custos.premios || 0) > 0 ? [{ tipo: "Prêmios que saíram", descricao: `${maquinas.reduce((s, m) => s + m.premios, 0)} prêmio(s) nas máquinas`, dia: null, valor: res.custos.premios }] : []),
    ...(c.custos || []).map((g) => ({
      tipo: g.origemId ? "Gasto (do sistema)" : "Outro gasto",
      descricao: [g.categoria, g.descricao].filter(Boolean).join(" — "),
      dia: g.data || null,
      valor: Number(g.valor || 0),
    })),
    ...(c.pessoas || []).map((p) => ({
      tipo: p.forma === "DIARIA" ? "Diária" : "Horas",
      descricao: `${p.usuario?.nome || p.nomeExterno || "—"}${p.usuarioId ? "" : " (terceiro)"} · ${
        p.forma === "DIARIA" ? `${Number(p.dias)} dia(s) × ${reais(p.valorDiaria)}` : `${Number(p.horas)} h × ${reais(p.custoHora)}`
      }`,
      dia: null,
      valor: Number(p.custoTotal || 0),
    })),
    ...(c.veiculos || []).map((v) => {
      const calc = (res.veiculos || []).find((x) => x.id === v.id) || {};
      return {
        tipo: "Veículo",
        descricao: `${v.veiculo?.nome || "—"}${calc.kmRodado !== null && calc.kmRodado !== undefined ? ` · ${calc.kmRodado} km` : ""}`,
        dia: null,
        valor: Number(calc.total || 0),
      };
    }),
  ];

  const premiosTotal = maquinas.reduce((s, m) => s + m.premios, 0);
  const diasComMovimento = diario.filter((d) => d.dia && d.faturamento > 0);
  const melhorDia = diasComMovimento.reduce((a, b) => (!a || b.faturamento > a.faturamento ? b : a), null);
  const nDias = dias.length || 1;

  return {
    dias: dias.length,
    fim,
    diario,
    maquinas: maquinas.sort((a, b) => b.faturamento - a.faturamento),
    porShopping,
    porLoja,
    custos,
    indicadores: {
      bruto: res.receita,
      custos: res.custos.total,
      liquido: res.lucro,
      margem: res.receita ? (res.lucro / res.receita) * 100 : null,
      retorno: res.custos.total ? (res.lucro / res.custos.total) * 100 : null,
      mediaBruto: res.receita / nDias,
      mediaLiquido: res.lucro / nDias,
      premios: premiosTotal,
      receitaPorPremio: premiosTotal ? res.receita / premiosTotal : null,
      custoPorPremio: premiosTotal ? res.custos.premios / premiosTotal : null,
      melhorDia,
      diasComMovimento: diasComMovimento.length,
    },
  };
}

const COLS_DIARIO = [
  { label: "Dia", key: "dia", valor: (l) => (l.dia ? dataBr(l.dia) : l.rotulo) },
  { label: "Faturamento", key: "faturamento", tipo: "moeda" },
  { label: "Prêmios", key: "premios", tipo: "numero", casas: 0 },
  { label: "Custo dos prêmios", key: "custoPremios", tipo: "moeda" },
  { label: "Outros custos", key: "gastos", tipo: "moeda" },
  { label: "Líquido", key: "liquido", tipo: "moeda" },
  { label: "Acumulado", key: "acumulado", tipo: "moeda" },
];
const COLS_MAQUINA = [
  { label: "Máquina", key: "maquina" },
  { label: "Loja", key: "loja" },
  { label: "Tipo", key: "tipoLoja" },
  { label: "Shopping", key: "shopping" },
  { label: "Período", key: "periodo" },
  { label: "Receita por", key: "fonte" },
  { label: "Faturamento", key: "faturamento", tipo: "moeda" },
  { label: "Média/dia", key: "mediaDia", tipo: "moeda" },
  { label: "Prêmios", key: "premios", tipo: "numero", casas: 0 },
  { label: "Custo prêmios", key: "custoPremios", tipo: "moeda" },
  { label: "Fat. − prêmios", key: "liquido", tipo: "moeda" },
];
const COLS_SHOPPING = [
  { label: "Shopping", key: "shopping" },
  { label: "Máquinas", key: "maquinas", tipo: "numero", casas: 0 },
  { label: "Faturamento", key: "faturamento", tipo: "moeda" },
  { label: "Prêmios", key: "premios", tipo: "numero", casas: 0 },
  { label: "Custo prêmios", key: "custoPremios", tipo: "moeda" },
  { label: "Fat. − prêmios", key: "liquido", tipo: "moeda" },
];
const COLS_LOJA = [
  { label: "Loja", key: "loja" },
  { label: "Tipo", key: "tipoLoja" },
  { label: "Shopping", key: "shopping" },
  { label: "Máquinas", key: "maquinas", tipo: "numero", casas: 0 },
  { label: "Faturamento", key: "faturamento", tipo: "moeda" },
  { label: "Prêmios", key: "premios", tipo: "numero", casas: 0 },
  { label: "Custo prêmios", key: "custoPremios", tipo: "moeda" },
  { label: "Fat. − prêmios", key: "liquido", tipo: "moeda" },
];
const COLS_CUSTOS = [
  { label: "Tipo", key: "tipo" },
  { label: "Descrição", key: "descricao" },
  { label: "Dia", key: "dia", tipo: "data" },
  { label: "Valor", key: "valor", tipo: "moeda" },
];
const COLS_COMPRAS = [
  { label: "Prêmio", key: "nome" },
  { label: "Comprado", key: "comprado", tipo: "numero", casas: 0 },
  { label: "Saiu", key: "saiu", tipo: "numero", casas: 0 },
  { label: "% saiu", key: "percentualSaiu", tipo: "percentual" },
  { label: "Falta", key: "falta", tipo: "numero", casas: 0 },
  { label: "Custo un.", key: "custoUnitario", tipo: "moeda" },
  { label: "Valor comprado", key: "valor", tipo: "moeda" },
  { label: "Valor que falta", key: "valorFalta", tipo: "moeda" },
];
const COLS_INDICADORES = [
  { label: "Indicador", key: "nome" },
  { label: "Valor", key: "valor" },
];

export function CampanhaRelatorio() {
  const { id } = useParams();
  const [campanha, setCampanha] = useState(null);
  const [erro, setErro] = useState("");
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    api
      .get(`/campanhas/${id}`)
      .then((r) => setCampanha(r.data))
      .catch((e) => setErro(e.response?.data?.error || "Erro ao carregar a campanha."));
  }, [id, tentativa]);

  const rel = useMemo(() => (campanha ? montarRelatorio(campanha) : null), [campanha]);

  if (erro) {
    return (
      <div className="fin-tema min-h-screen p-8">
        <Erro texto={erro} onTentar={() => (setErro(""), setTentativa((t) => t + 1))} />
      </div>
    );
  }
  if (!campanha || !rel) return <div className="fin-tema min-h-screen p-8"><Carregando /></div>;

  const res = campanha.resultado;
  const ind = rel.indicadores;
  const compras = res.compras;
  const status = STATUS_CAMPANHA[campanha.status] || STATUS_CAMPANHA.PLANEJADA;
  const periodo = `${dataBr(campanha.dataInicio)} a ${campanha.dataFim ? dataBr(campanha.dataFim) : `${dataBr(rel.fim)} (em aberto)`}`;
  const filtrosTexto = [`Campanha: ${campanha.nome}`, `Período: ${periodo}`, `Situação: ${status.label}`];

  const linhasIndicadores = [
    ["Faturamento bruto", reais(ind.bruto)],
    ["Custos totais", reais(ind.custos)],
    ["   Prêmios que saíram", reais(res.custos.premios)],
    ["   Pessoas e diárias", reais(res.custos.pessoas)],
    ["   Veículos e combustível", reais(res.custos.veiculos)],
    ["   Outros gastos", reais(res.custos.outros)],
    ["Faturamento líquido", reais(ind.liquido)],
    ["Margem (líquido ÷ bruto)", pct(ind.margem)],
    ["Retorno (líquido ÷ custos)", pct(ind.retorno)],
    ["Dias de campanha", String(rel.dias)],
    ["Dias com faturamento", String(ind.diasComMovimento)],
    ["Faturamento médio por dia", reais(ind.mediaBruto)],
    ["Líquido médio por dia", reais(ind.mediaLiquido)],
    ["Melhor dia", ind.melhorDia ? `${dataBr(ind.melhorDia.dia)} · ${reais(ind.melhorDia.faturamento)}` : "—"],
    ["Máquinas", String(rel.maquinas.length)],
    ["Prêmios que saíram", String(ind.premios)],
    ["Faturamento por prêmio", ind.receitaPorPremio === null ? "—" : reais(ind.receitaPorPremio)],
    ["Custo por prêmio", ind.custoPorPremio === null ? "—" : reais(ind.custoPorPremio)],
    ...(compras
      ? [
          ["Compra: comprados / saíram / faltam", `${compras.totais.comprado} / ${compras.totais.saiu} / ${compras.totais.falta}`],
          ["Lucro se vender tudo (estimativa)", compras.lucroSeVenderTudo === null ? "—" : reais(compras.lucroSeVenderTudo)],
        ]
      : []),
  ].map(([nome, valor]) => ({ nome, valor }));

  const tabelas = [
    { nome: "Dia a dia", titulo: "Dia a dia", colunas: COLS_DIARIO, linhas: rel.diario, totais: somar(rel.diario, ["faturamento", "premios", "custoPremios", "gastos", "liquido"]) },
    { nome: "Por máquina", titulo: "Por máquina", colunas: COLS_MAQUINA, linhas: rel.maquinas, totais: somar(rel.maquinas, ["faturamento", "premios", "custoPremios", "liquido"]) },
    { nome: "Por shopping", titulo: "Por shopping", colunas: COLS_SHOPPING, linhas: rel.porShopping, totais: somar(rel.porShopping, ["maquinas", "faturamento", "premios", "custoPremios", "liquido"]) },
    { nome: "Por loja", titulo: "Por loja", colunas: COLS_LOJA, linhas: rel.porLoja, totais: somar(rel.porLoja, ["maquinas", "faturamento", "premios", "custoPremios", "liquido"]) },
    { nome: "Custos", titulo: "Custos detalhados", colunas: COLS_CUSTOS, linhas: rel.custos, totais: somar(rel.custos, ["valor"]) },
    ...(compras ? [{ nome: "Compras", titulo: "Compras da campanha", colunas: COLS_COMPRAS, linhas: compras.itens, totais: somar(compras.itens, ["comprado", "saiu", "falta", "valor", "valorFalta"]) }] : []),
  ];

  const montarExportacao = async () => ({
    titulo: `Campanha ${campanha.nome}`,
    nomeArquivo: `Campanha_${campanha.nome}`,
    abas: [
      { nome: "Resumo", titulo: `Campanha ${campanha.nome} — resumo`, filtros: filtrosTexto, colunas: COLS_INDICADORES, linhas: linhasIndicadores },
      ...tabelas.map((t) => ({ nome: t.nome, titulo: `${campanha.nome} — ${t.titulo}`, filtros: filtrosTexto, colunas: colunasExportar(t.colunas), linhas: t.linhas, totais: t.totais })),
    ],
  });

  const tom = (v) => (v >= 0 ? "text-emerald-700" : "text-red-600");

  return (
    <div className="fin-tema min-h-screen">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Link to={`/campanhas/${id}`} className="text-sm text-blue-600 hover:underline">
          ← Voltar para a campanha
        </Link>
        <div className="mb-6 mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">📊 Relatório · {campanha.nome}</h1>
            <p className="mt-1 text-slate-600">
              {periodo} · {status.label}
              {campanha.responsaveis?.length > 0 && <> · {campanha.responsaveis.map((r) => r.nome).join(" e ")}</>}
            </p>
          </div>
          <BotoesExportar montar={montarExportacao} />
        </div>

        {!campanha.dataFim && <Nota>Campanha em aberto: os números vão até hoje ({dataBr(rel.fim)}).</Nota>}

        <GradeIndicadores>
          <Indicador rotulo="Faturamento bruto" valor={reais(ind.bruto)} icone="💰" destaque detalhe={`${reais(ind.mediaBruto)} por dia`} />
          <Indicador rotulo="Custos totais" valor={reais(ind.custos)} icone="🧾" detalhe={`Prêmios ${reais(res.custos.premios)}`} />
          <Indicador rotulo="Faturamento líquido" valor={reais(ind.liquido)} icone="✅" tom={tom(ind.liquido)} destaque detalhe={`${reais(ind.mediaLiquido)} por dia`} />
          <Indicador rotulo="Margem" valor={pct(ind.margem)} icone="📈" detalhe={`Retorno sobre custos ${pct(ind.retorno)}`} />
          <Indicador rotulo="Dias de campanha" valor={String(rel.dias)} icone="📅" detalhe={`${ind.diasComMovimento} com faturamento`} />
          <Indicador
            rotulo="Melhor dia"
            valor={ind.melhorDia ? reais(ind.melhorDia.faturamento) : "—"}
            icone="🏆"
            detalhe={ind.melhorDia ? dataBr(ind.melhorDia.dia) : "Sem faturamento ainda"}
          />
          <Indicador rotulo="Prêmios que saíram" valor={String(ind.premios)} icone="🎁" detalhe={ind.receitaPorPremio === null ? "" : `${reais(ind.receitaPorPremio)} de faturamento cada`} />
          <Indicador rotulo="Máquinas" valor={String(rel.maquinas.length)} icone="🎰" detalhe={`${rel.porShopping.filter((s) => s.shopping !== "—").length} shopping(s)`} />
          {compras && (
            <>
              <Indicador rotulo="Compra: já saiu" valor={`${compras.totais.percentualSaiu}%`} icone="📦" detalhe={`${compras.totais.saiu} de ${compras.totais.comprado} · faltam ${compras.totais.falta}`} />
              <Indicador
                rotulo="Lucro se vender tudo"
                valor={compras.lucroSeVenderTudo === null ? "—" : reais(compras.lucroSeVenderTudo)}
                icone="🔮"
                tom={compras.lucroSeVenderTudo === null ? undefined : tom(compras.lucroSeVenderTudo)}
                detalhe="Estimativa"
              />
            </>
          )}
        </GradeIndicadores>

        <div className="mb-6 grid gap-4 lg:grid-cols-3">
          <CartaoGrafico
            className="lg:col-span-2"
            titulo="Dia a dia"
            subtitulo="Faturamento e custos de cada dia; a linha é o líquido acumulado"
            legenda={[
              { nome: "Faturamento", cor: COR.receita },
              { nome: "Custos do dia", cor: COR.despesa },
              { nome: "Líquido acumulado", cor: COR.resultado, linha: true },
            ]}
            altura={260}
            vazio={!rel.diario.some((d) => d.dia)}
          >
            <GraficoEvolucao
              dados={rel.diario.filter((d) => d.dia).map((d) => ({ periodo: d.dia, faturamento: d.faturamento, custos: r2(d.custoPremios + d.gastos), acumulado: d.acumulado }))}
              tipo="moeda"
              series={[
                { chave: "faturamento", nome: "Faturamento", cor: COR.receita, tipo: "barra" },
                { chave: "custos", nome: "Custos do dia", cor: COR.despesa, tipo: "barra" },
                { chave: "acumulado", nome: "Líquido acumulado", cor: COR.resultado, tipo: "linha" },
              ]}
            />
          </CartaoGrafico>
          <section className="fin-painel p-4">
            <h3 className="mb-3 font-bold text-slate-900">Para onde foi o dinheiro</h3>
            {[
              ["Prêmios que saíram", res.custos.premios, CORES[0]],
              ["Pessoas e diárias", res.custos.pessoas, CORES[1]],
              ["Veículos e combustível", res.custos.veiculos, CORES[3]],
              ["Outros gastos", res.custos.outros, CORES[4]],
            ].map(([nome, valor, cor]) => {
              const parte = res.custos.total ? (Number(valor) / res.custos.total) * 100 : 0;
              return (
                <div key={nome} className="mb-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-700">{nome}</span>
                    <span className="font-semibold tabular-nums">{reais(valor)}</span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full" style={{ width: `${parte}%`, background: cor }} />
                  </div>
                </div>
              );
            })}
            <div className="mt-4 border-t pt-3 text-sm">
              <div className="flex justify-between">
                <span>Faturamento bruto</span>
                <b className="tabular-nums">{reais(ind.bruto)}</b>
              </div>
              <div className="flex justify-between">
                <span>− Custos</span>
                <b className="tabular-nums">{reais(ind.custos)}</b>
              </div>
              <div className={`flex justify-between text-base ${tom(ind.liquido)}`}>
                <span className="font-bold">= Líquido</span>
                <b className="tabular-nums">{reais(ind.liquido)}</b>
              </div>
            </div>
          </section>
        </div>

        <div className="space-y-4">
          {tabelas.map((t, i) => (
            <Tabela
              key={t.nome}
              titulo={t.titulo}
              colunas={t.colunas}
              linhas={t.linhas}
              totais={t.totais}
              filtrosTexto={filtrosTexto}
              aberta={i < 2}
              limite={t.nome === "Dia a dia" ? 31 : 10}
              semOrdenar={t.nome === "Dia a dia"}
            />
          ))}
        </div>
        <p className="mt-4 text-xs text-slate-500">
          “Sem dia”: receita digitada à mão e custos sem data (pessoas, diárias, veículos e gastos sem dia). O líquido de cada máquina desconta só os
          prêmios dela; os outros custos são da campanha toda.
        </p>
      </main>
      <Footer />
    </div>
  );
}

export default CampanhaRelatorio;
