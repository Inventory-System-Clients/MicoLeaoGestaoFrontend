// Relatórios (refeito do zero em 15/12/2026): tudo do sistema — financeiro,
// lojas, máquinas, movimentações, prêmios, estoque, manutenção, compras,
// ponto e operação — com os mesmos filtros, indicadores no topo, tabelas que
// abrem e exportação em Excel/PDF (uma tabela ou tudo de uma vez).
import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { IAgarraAssistente } from "../components/IAgarraAssistente";
import {
  BarraFiltros,
  BotoesExportar,
  COR,
  Carregando,
  Erro,
  GradeIndicadores,
  Indicador,
  Nota,
  Tabela,
  buscarSecao,
  colunasExportar,
  descreverFiltros,
  useFiltros,
  useOpcoes,
  useSecao,
} from "../relatorios/kit";
import { SECOES } from "../relatorios/secoes";
import { CartaoGrafico, GraficoEvolucao } from "../relatorios/graficos";

const BASE = "/relatorios";

// Monta as abas do Excel/PDF de uma seção (indicadores + tabelas)
const abasDaSecao = (secao, dados, filtrosTexto) => {
  const abas = [
    {
      nome: `${secao.nome}`.slice(0, 28),
      titulo: `${secao.nome} — indicadores`,
      filtros: filtrosTexto,
      colunas: [
        { label: "Indicador", key: "rotulo" },
        { label: "Valor", key: "valor" },
        { label: "Detalhe", key: "detalhe" },
      ],
      linhas: secao.indicadores(dados).map((i) => ({ rotulo: i.rotulo, valor: i.valor, detalhe: i.detalhe || "" })),
    },
  ];
  for (const t of secao.tabelas(dados)) {
    abas.push({
      nome: t.titulo,
      titulo: `${secao.nome} — ${t.titulo}`,
      filtros: filtrosTexto,
      colunas: colunasExportar(t.colunas),
      linhas: t.linhas,
      totais: t.totais,
    });
  }
  return abas;
};

// Nome de aba do Excel: até 31 letras, sem repetir e sem caracteres proibidos
const nomesUnicos = (abas) => {
  const usados = new Set();
  return abas.map((a) => {
    const base = String(a.nome).replace(/[\\/?*[\]:]/g, " ").slice(0, 28).trim() || "Aba";
    let nome = base;
    for (let i = 2; usados.has(nome.toLowerCase()); i += 1) nome = `${base.slice(0, 26)} ${i}`;
    usados.add(nome.toLowerCase());
    return { ...a, nome };
  });
};

export function Relatorios() {
  const [filtros, mudar] = useFiltros();
  const [params, setParams] = useSearchParams();
  const opcoes = useOpcoes(BASE);
  const secaoId = SECOES.some((s) => s.id === params.get("secao")) ? params.get("secao") : "resumo";
  const secao = SECOES.find((s) => s.id === secaoId);
  // "Carregar todas" vale para a seção e os filtros de agora
  const chaveConsulta = `${secaoId}|${JSON.stringify(filtros)}`;
  const [completoDe, setCompletoDe] = useState("");
  const completo = completoDe === chaveConsulta;
  const consulta = useMemo(() => (completo ? { ...filtros, completo: "1" } : filtros), [completo, filtros]);
  const resposta = useSecao(BASE, secaoId, consulta);
  const { carregando, erro, recarregar } = resposta;
  // Trocando de seção, os dados antigos ainda são da seção anterior
  const dados = resposta.dados?.secao === secaoId ? resposta.dados : null;
  const filtrosTexto = descreverFiltros(filtros, opcoes);
  const [progresso, setProgresso] = useState("");

  const irPara = (id) => {
    const p = new URLSearchParams(params);
    p.set("secao", id);
    setParams(p, { replace: true });
  };

  const temCorte = Object.keys(dados?.cortes || {}).length > 0;
  // Excel/PDF sempre com todas as linhas
  const dadosCompletos = async () => (temCorte ? buscarSecao(BASE, secaoId, { ...filtros, completo: "1" }) : dados);

  const montarSecao = async () => ({
    titulo: `Relatório — ${secao.nome}`,
    nomeArquivo: `relatorio-${secao.id}-${filtros.inicio}-a-${filtros.fim}`,
    abas: nomesUnicos(abasDaSecao(secao, await dadosCompletos(), filtrosTexto)),
  });

  // Tabela cuja lista veio cortada do servidor: aviso, total certo e exportação completa
  const extrasDaTabela = (t) => {
    const chave = Object.keys(dados?.cortes || {}).find((k) => dados[k] === t.linhas);
    if (!chave) return {};
    return {
      corte: dados.cortes[chave],
      carregarTudo: () => setCompletoDe(chaveConsulta),
      montarCompleto: async () => secao.tabelas(await dadosCompletos()).find((x) => x.titulo === t.titulo)?.linhas || t.linhas,
    };
  };

  const montarTudo = async () => {
    const abas = [];
    for (const [i, s] of SECOES.entries()) {
      setProgresso(`${i + 1}/${SECOES.length} ${s.nome}`);
      try {
        const d = await buscarSecao(BASE, s.id, { ...filtros, completo: "1" });
        abas.push(...abasDaSecao(s, d, filtrosTexto));
      } catch {
        abas.push({ nome: `${s.nome} (erro)`, titulo: s.nome, colunas: [{ label: "Aviso", key: "aviso" }], linhas: [{ aviso: "Não foi possível carregar esta seção." }] });
      }
    }
    setProgresso("");
    return { titulo: "Relatório completo Mico Leão", nomeArquivo: `relatorio-completo-${filtros.inicio}-a-${filtros.fim}`, abas: nomesUnicos(abas) };
  };

  return (
    <div className="fin-tema min-h-screen">
      <Navbar />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Cabeçalho */}
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="flex items-center gap-3 text-4xl font-extrabold">
              <span className="text-5xl">📊</span>
              <span className="text-gradient">Relatórios</span>
            </h1>
            <p className="mt-1 text-slate-600">Tudo do sistema em um só lugar: escolha o período, filtre e abra o que quiser ver em detalhe.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/graficos?${new URLSearchParams(Object.entries(filtros).filter(([, v]) => v))}`} className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:border-orange-300 hover:text-orange-700">
              📈 Ver em gráficos
            </Link>
            <div className="flex items-center gap-2 rounded-xl bg-white/70 px-2 py-1 ring-1 ring-orange-100">
              <span className="pl-1 text-xs font-bold uppercase tracking-wide text-slate-500">{progresso ? `Juntando ${progresso}…` : "Tudo"}</span>
              <BotoesExportar montar={montarTudo} />
            </div>
          </div>
        </div>
        <IAgarraAssistente />

        <BarraFiltros filtros={filtros} mudar={mudar} opcoes={opcoes} carregando={carregando} onAtualizar={recarregar} />

        {/* Seções */}
        <nav className="mb-6 -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Seções do relatório">
          {SECOES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => irPara(s.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-bold transition ${
                s.id === secaoId ? "fin-gradiente text-white shadow-md shadow-orange-500/30" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:text-orange-700 hover:ring-orange-300"
              }`}
              aria-current={s.id === secaoId ? "page" : undefined}
            >
              <span>{s.icone}</span>
              {s.nome}
            </button>
          ))}
        </nav>

        <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900">
              <span>{secao.icone}</span> {secao.nome}
            </h2>
            <p className="text-sm text-slate-600">{secao.descricao}</p>
            <p className="mt-1 text-xs text-slate-500">
              Filtros que valem aqui: <strong className="text-slate-700">{secao.usa.join(", ")}</strong>
            </p>
          </div>
          {dados && !carregando && <BotoesExportar montar={montarSecao} />}
        </div>

        {!dados && !erro ? (
          <Carregando />
        ) : erro ? (
          <Erro texto={erro} onTentar={recarregar} />
        ) : dados ? (
          <div className={`transition-opacity ${carregando ? "pointer-events-none opacity-50" : ""}`}>
            {(secao.notas?.(dados) || []).filter(Boolean).map((n) => (
              <Nota key={n}>{n}</Nota>
            ))}
            <GradeIndicadores>
              {secao.indicadores(dados).map((i) => (
                <Indicador key={i.rotulo} {...i} />
              ))}
            </GradeIndicadores>

            {secaoId === "resumo" && dados.serie?.length > 0 && (
              <div className="mb-6">
                <CartaoGrafico
                  titulo="Receita × despesas no período"
                  subtitulo="Barras por período; a linha é o resultado (receita − despesas)"
                  legenda={[
                    { nome: "Receita", cor: COR.receita },
                    { nome: "Despesas", cor: COR.despesa },
                    { nome: "Resultado", cor: COR.resultado, linha: true },
                  ]}
                  altura={240}
                >
                  <GraficoEvolucao
                    dados={dados.serie}
                    tipo="moeda"
                    series={[
                      { chave: "receita", nome: "Receita", cor: COR.receita, tipo: "barra" },
                      { chave: "despesa", nome: "Despesas", cor: COR.despesa, tipo: "barra" },
                      { chave: "resultado", nome: "Resultado", cor: COR.resultado, tipo: "linha" },
                    ]}
                  />
                </CartaoGrafico>
              </div>
            )}

            {secao.tabelas(dados).map((t) => (
              <Tabela key={`${secaoId}-${t.titulo}-${completo}`} {...t} {...extrasDaTabela(t)} filtrosTexto={filtrosTexto} />
            ))}
            <p className="mt-2 text-right text-xs text-slate-400">Gerado em {new Date(dados.geradoEm).toLocaleString("pt-BR")}</p>
          </div>
        ) : null}
      </div>
      <Footer />
    </div>
  );
}
