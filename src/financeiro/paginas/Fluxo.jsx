// Fluxo de caixa: realizado (o que passou pelas contas) + previsto (títulos em aberto
// e o que o sistema Mico Leão ainda vai gerar), por dia, semana ou mês.
import { useEffect, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api from "../../services/api";
import { Aviso, BotoesExportar, Cabecalho, Carregando, Grade, Periodo, Selecao, colunasParaExportar, corValor, dataBr, erroApi, hoje, mesBr, nomeCategoria, reais, somarDias, useOpcoes } from "../ui";
import { SeletorConta } from "../formularios";

const nomePeriodo = (p, agrupar) => (agrupar === "mes" ? mesBr(p) : agrupar === "semana" ? `sem. ${dataBr(p).slice(0, 5)}` : dataBr(p));

export function Fluxo() {
  const { empresaId } = useOpcoes();
  const [f, setF] = useState({ inicio: hoje(), fim: somarDias(hoje(), 60), agrupar: "dia", contaId: "", sistema: "1" });
  const [d, setD] = useState(null);
  const [erro, setErro] = useState("");
  const [aba, setAba] = useState("periodos");

  useEffect(() => {
    setD(null);
    api
      .get("/financeiro/relatorios/fluxo", { params: { ...f, contaId: f.contaId || undefined, empresaId: empresaId || undefined } })
      .then((r) => setD(r.data))
      .catch((e) => setErro(erroApi(e)));
  }, [f, empresaId]);

  const colPeriodos = [
    { chave: "periodo", rotulo: f.agrupar === "mes" ? "Mês" : f.agrupar === "semana" ? "Semana" : "Dia", valor: (p) => p.periodo, render: (p) => nomePeriodo(p.periodo, f.agrupar), exportar: (p) => nomePeriodo(p.periodo, f.agrupar) },
    { chave: "entradasRealizadas", rotulo: "Entradas realizadas", tipo: "moeda" },
    { chave: "entradasPrevistas", rotulo: "Entradas previstas", tipo: "moeda" },
    { chave: "saidasRealizadas", rotulo: "Saídas realizadas", tipo: "moeda" },
    { chave: "saidasPrevistas", rotulo: "Saídas previstas", tipo: "moeda" },
    { chave: "saldoPeriodo", rotulo: "Saldo do período", tipo: "moeda", colorir: true },
    { chave: "saldoAcumulado", rotulo: "Saldo acumulado", tipo: "moeda", colorir: true },
  ];
  const colCategorias = [
    { chave: "tipo", rotulo: "Tipo", valor: (c) => (c.tipo === "ENTRADA" ? "Entrada" : "Saída") },
    { chave: "categoria", rotulo: "Categoria", valor: (c) => (c.categoria ? nomeCategoria(c.categoria) : "(sem categoria)") },
    { chave: "realizado", rotulo: "Realizado", tipo: "moeda" },
    { chave: "previsto", rotulo: "Previsto", tipo: "moeda" },
    { chave: "total", rotulo: "Total", tipo: "moeda" },
  ];
  const colItens = [
    { chave: "dia", rotulo: "Data", tipo: "data" },
    { chave: "tipo", rotulo: "Tipo", valor: (i) => (i.tipo === "ENTRADA" ? "Entrada" : "Saída") },
    { chave: "situacao", rotulo: "Situação", valor: (i) => (i.realizado ? "Realizado" : "Previsto") },
    { chave: "descricao", rotulo: "Descrição", quebrar: true },
    { chave: "categoria", rotulo: "Categoria", valor: (i) => (i.categoria ? nomeCategoria(i.categoria) : "") },
    { chave: "origem", rotulo: "Origem", valor: (i) => (String(i.origem || "").startsWith("SISTEMA:") ? `Sistema · ${i.origem.slice(8)}` : i.origem) },
    { chave: "conta", rotulo: "Conta", valor: (i) => i.conta || "" },
    { chave: "valor", rotulo: "Valor", tipo: "moeda", valor: (i) => (i.tipo === "ENTRADA" ? i.valor : -i.valor), colorir: true },
  ];

  const tot = (lista, k) => (lista || []).reduce((s, x) => s + Number(x[k] || 0), 0);
  const filtros = () => [`Período: ${dataBr(d.inicio)} a ${dataBr(d.fim)}`, `Saldo inicial: ${reais(d.saldoInicial)} · saldo final: ${reais(d.saldoFinal)}`, f.sistema === "1" ? "Inclui previsões do sistema Mico Leão" : "Sem previsões do sistema"];
  const montar = () => ({
    titulo: "Fluxo de caixa",
    nomeArquivo: `fluxo-de-caixa-${d.inicio}-a-${d.fim}`,
    paisagem: true,
    abas: [
      { nome: "Por período", titulo: "Fluxo de caixa", filtros: filtros(), colunas: colunasParaExportar(colPeriodos), linhas: d.periodos, totais: Object.fromEntries(["entradasRealizadas", "entradasPrevistas", "saidasRealizadas", "saidasPrevistas", "saldoPeriodo"].map((k) => [k, tot(d.periodos, k)])) },
      { nome: "Por categoria", titulo: "Fluxo de caixa por categoria", filtros: filtros(), colunas: colunasParaExportar(colCategorias), linhas: d.porCategoria },
      { nome: "Lançamentos", titulo: "Lançamentos do fluxo", filtros: filtros(), colunas: colunasParaExportar(colItens), linhas: d.itens },
    ],
  });

  return (
    <div>
      <Cabecalho titulo="Fluxo de caixa" subtitulo="Realizado = passou pelas contas · previsto = títulos em aberto (vencidos entram hoje) e o que o sistema ainda vai gerar">
        {d && <BotoesExportar montar={montar} />}
      </Cabecalho>
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <Periodo inicio={f.inicio} fim={f.fim} onChange={(inicio, fim) => setF((x) => ({ ...x, inicio, fim }))} />
        <Selecao value={f.agrupar} onChange={(e) => setF((x) => ({ ...x, agrupar: e.target.value }))} className="w-32">
          <option value="dia">Por dia</option>
          <option value="semana">Por semana</option>
          <option value="mes">Por mês</option>
        </Selecao>
        <SeletorConta value={f.contaId} onChange={(v) => setF((x) => ({ ...x, contaId: v }))} vazio="Todas as contas" className="w-48" />
        <label className="flex items-center gap-1.5 text-sm text-slate-700">
          <input type="checkbox" checked={f.sistema === "1"} onChange={(e) => setF((x) => ({ ...x, sistema: e.target.checked ? "1" : "0" }))} />
          Previsões do sistema Mico Leão (salários, aluguéis…)
        </label>
      </div>
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      {!d ? (
        <Carregando />
      ) : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2 text-sm md:grid-cols-5">
            {[
              ["Saldo inicial", d.saldoInicial],
              ["Entradas", tot(d.periodos, "entradas")],
              ["Saídas", -tot(d.periodos, "saidas")],
              ["Resultado", tot(d.periodos, "saldoPeriodo")],
              ["Saldo final", d.saldoFinal],
            ].map(([n, v]) => (
              <div key={n} className="rounded-md border border-slate-200 bg-white px-3 py-2">
                <div className="text-[11px] uppercase text-slate-500">{n}</div>
                <div className={`font-semibold tabular-nums ${corValor(v)}`}>{reais(v)}</div>
              </div>
            ))}
          </div>
          <div className="mb-3 h-64 rounded-lg border border-slate-200 bg-white p-2">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={d.periodos.map((p) => ({ ...p, saidasNeg: -(Number(p.saidas) || 0) }))} margin={{ left: 8, right: 8, top: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="periodo" tickFormatter={(v) => nomePeriodo(v, f.agrupar).replace(/\/\d{4}$/, "")} fontSize={11} />
                <YAxis fontSize={11} width={70} tickFormatter={(v) => Number(v).toLocaleString("pt-BR", { notation: "compact" })} />
                <Tooltip formatter={(v) => reais(Math.abs(v))} labelFormatter={(v) => nomePeriodo(v, f.agrupar)} />
                <Legend />
                <Bar isAnimationActive={false} dataKey="entradas" name="Entradas" fill="#34d399" />
                <Bar isAnimationActive={false} dataKey="saidasNeg" name="Saídas" fill="#f87171" />
                <Line isAnimationActive={false} dataKey="saldoAcumulado" name="Saldo acumulado" stroke="#0f172a" dot={false} strokeWidth={2} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div className="mb-2 flex gap-1">
            {[
              ["periodos", "Por período"],
              ["categorias", "Por categoria"],
              ["itens", `Lançamentos (${d.itens.length})`],
            ].map(([v, n]) => (
              <button key={v} type="button" onClick={() => setAba(v)} className={`rounded-md px-3 py-1.5 text-sm ${aba === v ? "bg-slate-900 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
                {n}
              </button>
            ))}
          </div>
          {aba === "periodos" && (
            <Grade colunas={colPeriodos} linhas={d.periodos} chaveLinha={(p) => p.periodo} classeLinha={(p) => (p.periodo < d.hoje.slice(0, p.periodo.length) ? "text-slate-500" : "")} totais={Object.fromEntries(["entradasRealizadas", "entradasPrevistas", "saidasRealizadas", "saidasPrevistas", "saldoPeriodo"].map((k) => [k, tot(d.periodos, k)]))} />
          )}
          {aba === "categorias" && <Grade colunas={colCategorias} linhas={d.porCategoria} chaveLinha={(c) => `${c.tipo}:${c.categoria?.id || "sem"}`} />}
          {aba === "itens" && <Grade colunas={colItens} linhas={d.itens.map((i, n) => ({ ...i, _k: n }))} chaveLinha={(i) => i._k} />}
        </>
      )}
    </div>
  );
}
