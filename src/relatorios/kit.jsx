// Peças comuns das telas de Relatórios e Gráficos (15/12/2026):
// filtros (guardados na URL), busca das seções no backend, cartões de
// indicador, tabelas que abrem e exportação para Excel/PDF.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../services/api";
import { SelectBusca } from "../components/SelectBusca";
import { exportarExcel, exportarPdf } from "../utils/exportar";
import "../financeiro/tema.css";

// ---------------------------------------------------------------- formatação

export const reais = (v) =>
  v === null || v === undefined || v === "" ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const reaisCurto = (v) => {
  const n = Number(v || 0);
  const abs = Math.abs(n);
  const sinal = n < 0 ? "−" : "";
  if (abs >= 1e6) return `${sinal}R$ ${(abs / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (abs >= 1e4) return `${sinal}R$ ${(abs / 1e3).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return reais(n);
};
export const numero = (v, casas = 0) =>
  v === null || v === undefined || v === "" ? "—" : Number(v).toLocaleString("pt-BR", { maximumFractionDigits: casas });
export const pct = (v) => (v === null || v === undefined ? "—" : `${Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);
export const horas = (min) => {
  if (min === null || min === undefined) return "—";
  const m = Math.round(Number(min));
  const s = m < 0 ? "−" : "";
  return `${s}${Math.floor(Math.abs(m) / 60)}h${String(Math.abs(m) % 60).padStart(2, "0")}`;
};
export const dataBr = (d) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—");
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
export const rotuloPeriodo = (chave) => {
  if (!chave) return "";
  if (/^\d{4}-\d{2}$/.test(chave)) return `${MESES[Number(chave.slice(5)) - 1]}/${chave.slice(2, 4)}`;
  return `${chave.slice(8, 10)}/${chave.slice(5, 7)}`;
};

// Paleta dos gráficos (validada: cores distintas também para daltonismo).
// Ordem fixa — a cor segue a coisa, nunca a posição no ranking.
export const CORES = ["#f4511e", "#257de0", "#00b894", "#f2a600", "#6a4ce2", "#008a17", "#ee7fac", "#a0522d"];
export const COR = { receita: CORES[0], despesa: CORES[1], resultado: CORES[2] };

// ---------------------------------------------------------------- datas e filtros

const hoje = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
const somarDias = (dia, n) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const fimDoMes = (dia) => {
  const [a, m] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
};
const mesAnterior = (dia) => {
  const [a, m] = dia.split("-").map(Number);
  return m === 1 ? `${a - 1}-12-01` : `${a}-${String(m - 1).padStart(2, "0")}-01`;
};

export const ATALHOS = [
  { chave: "hoje", nome: "Hoje", calc: (h) => [h, h] },
  { chave: "7d", nome: "7 dias", calc: (h) => [somarDias(h, -6), h] },
  { chave: "mes", nome: "Este mês", calc: (h) => [`${h.slice(0, 7)}-01`, h] },
  { chave: "mesPassado", nome: "Mês passado", calc: (h) => [mesAnterior(h), fimDoMes(mesAnterior(h))] },
  { chave: "30d", nome: "30 dias", calc: (h) => [somarDias(h, -29), h] },
  { chave: "90d", nome: "90 dias", calc: (h) => [somarDias(h, -89), h] },
  { chave: "ano", nome: "Este ano", calc: (h) => [`${h.slice(0, 4)}-01-01`, h] },
  { chave: "12m", nome: "12 meses", calc: (h) => [`${somarDias(h, -364).slice(0, 7)}-01`, h] },
];

const CAMPOS = ["inicio", "fim", "lojaId", "shoppingId", "maquinaId", "produtoId", "usuarioId", "agrupar"];
const DIA = /^\d{4}-\d{2}-\d{2}$/;

// Filtros na URL (dá pra mandar o link do relatório já filtrado)
export function useFiltros() {
  const [params, setParams] = useSearchParams();
  const filtros = useMemo(() => {
    const h = hoje();
    const f = Object.fromEntries(CAMPOS.map((c) => [c, params.get(c) || ""]));
    // Links antigos (assistente) usam dataInicio/dataFim
    if (!f.inicio && DIA.test(params.get("dataInicio") || "")) f.inicio = params.get("dataInicio");
    if (!f.fim && DIA.test(params.get("dataFim") || "")) f.fim = params.get("dataFim");
    if (!DIA.test(f.inicio)) f.inicio = `${h.slice(0, 7)}-01`;
    if (!DIA.test(f.fim)) f.fim = h;
    return f;
  }, [params]);
  const mudar = useCallback(
    (novos) => {
      const prox = { ...filtros, ...novos };
      // Trocou a loja/shopping: a máquina escolhida pode não ser mais dela
      if (("lojaId" in novos || "shoppingId" in novos) && !("maquinaId" in novos)) prox.maquinaId = "";
      const p = new URLSearchParams(params);
      p.delete("dataInicio");
      p.delete("dataFim");
      for (const c of CAMPOS) {
        if (prox[c]) p.set(c, prox[c]);
        else p.delete(c);
      }
      setParams(p, { replace: true });
    },
    [filtros, params, setParams],
  );
  return [filtros, mudar];
}

// Texto dos filtros (cabeçalho das exportações e resumo na tela)
export const descreverFiltros = (f, opcoes) => {
  const nome = (lista, id, campo = "nome") => (lista || []).find((x) => x.id === id)?.[campo];
  const linhas = [`Período: ${dataBr(f.inicio)} a ${dataBr(f.fim)}`];
  if (f.shoppingId) linhas.push(`Shopping: ${f.shoppingId === "sem" ? "Fora de shopping" : nome(opcoes?.shoppings, f.shoppingId) || "—"}`);
  if (f.lojaId) linhas.push(`Loja: ${nome(opcoes?.lojas, f.lojaId) || "—"}`);
  if (f.maquinaId) linhas.push(`Máquina: ${nome(opcoes?.maquinas, f.maquinaId, "codigo") || "—"}`);
  if (f.produtoId) linhas.push(`Prêmio: ${nome(opcoes?.produtos, f.produtoId) || "—"}`);
  if (f.usuarioId) linhas.push(`Pessoa: ${nome(opcoes?.usuarios, f.usuarioId) || "—"}`);
  return linhas;
};

// ---------------------------------------------------------------- dados

const cache = new Map();
const parametros = (f) => Object.fromEntries(Object.entries(f).filter(([, v]) => v));

// usarCache = false (botão Atualizar) também pede ao servidor para não usar
// a memória dele. O "completo" (todas as linhas) não fica guardado aqui.
export const buscarSecao = async (base, secao, filtros, { usarCache = true } = {}) => {
  const chave = `${base}|${secao}|${JSON.stringify(parametros(filtros))}`;
  const completo = Boolean(filtros?.completo);
  if (usarCache && !completo && cache.has(chave)) return cache.get(chave);
  const params = { ...parametros(filtros), ...(usarCache ? {} : { atualizar: "1" }) };
  const { data } = await api.get(`${base}/geral/${secao}`, { params, timeout: 180000 });
  if (!completo) {
    cache.set(chave, data);
    if (cache.size > 30) cache.delete(cache.keys().next().value);
  }
  return data;
};

export function useSecao(base, secao, filtros) {
  const [estado, setEstado] = useState({ dados: null, carregando: true, erro: "" });
  const pedido = useRef(0);
  const carregar = useCallback(
    (usarCache = true) => {
      if (!secao) return;
      const id = ++pedido.current;
      setEstado((e) => ({ ...e, carregando: true, erro: "" }));
      buscarSecao(base, secao, filtros, { usarCache })
        .then((dados) => id === pedido.current && setEstado({ dados, carregando: false, erro: "" }))
        .catch((e) =>
          id === pedido.current &&
          setEstado({ dados: null, carregando: false, erro: e?.response?.data?.error || "Não foi possível carregar. Tente de novo." }),
        );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [base, secao, JSON.stringify(filtros)],
  );
  useEffect(() => carregar(), [carregar]);
  return { ...estado, recarregar: () => carregar(false) };
}

export function useOpcoes(base) {
  const [opcoes, setOpcoes] = useState(null);
  useEffect(() => {
    buscarSecao(base, "opcoes", {}).then(setOpcoes).catch(() => setOpcoes({ lojas: [], shoppings: [], maquinas: [], produtos: [], usuarios: [] }));
  }, [base]);
  return opcoes;
}

// ---------------------------------------------------------------- filtros (tela)

const caixa = "rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-200";

export function BarraFiltros({ filtros, mudar, opcoes, carregando, onAtualizar, extra }) {
  const h = hoje();
  const atalhoAtivo = ATALHOS.find((a) => {
    const [i, fi] = a.calc(h);
    return i === filtros.inicio && fi === filtros.fim;
  })?.chave;
  const lojasDoShopping = (opcoes?.lojas || []).filter(
    (l) => !filtros.shoppingId || (filtros.shoppingId === "sem" ? !l.shoppingId : l.shoppingId === filtros.shoppingId),
  );
  const idsLojas = new Set(lojasDoShopping.map((l) => l.id));
  const maquinas = (opcoes?.maquinas || []).filter((m) => (filtros.lojaId ? m.lojaId === filtros.lojaId : !filtros.shoppingId || idsLojas.has(m.lojaId)));
  const temFiltro = ["lojaId", "shoppingId", "maquinaId", "produtoId", "usuarioId"].some((c) => filtros[c]);

  return (
    <div className="fin-painel mb-6 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 text-xs font-bold uppercase tracking-wide text-slate-500">Período</span>
        {ATALHOS.map((a) => (
          <button
            key={a.chave}
            type="button"
            onClick={() => {
              const [inicio, fim] = a.calc(h);
              mudar({ inicio, fim });
            }}
            className={`rounded-full px-3 py-1 text-sm font-semibold transition ${
              atalhoAtivo === a.chave ? "fin-gradiente text-white shadow-sm shadow-orange-500/30" : "bg-slate-100 text-slate-700 hover:bg-orange-50 hover:text-orange-700"
            }`}
          >
            {a.nome}
          </button>
        ))}
        <div className="flex items-center gap-1.5">
          <input type="date" value={filtros.inicio} max={filtros.fim} onChange={(e) => e.target.value && mudar({ inicio: e.target.value })} className={`${caixa} py-1`} aria-label="Data inicial" />
          <span className="text-slate-400">até</span>
          <input type="date" value={filtros.fim} min={filtros.inicio} onChange={(e) => e.target.value && mudar({ fim: e.target.value })} className={`${caixa} py-1`} aria-label="Data final" />
        </div>
        <div className="ml-auto flex items-center gap-2">
          {extra}
          {onAtualizar && (
            <button type="button" onClick={onAtualizar} disabled={carregando} className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:border-orange-300 hover:text-orange-700 disabled:opacity-50" title="Buscar os dados de novo">
              {carregando ? "⏳" : "↻"} Atualizar
            </button>
          )}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-6">
        <Filtro rotulo="🏬 Shopping">
          <SelectBusca
            opcoes={[{ valor: "sem", rotulo: "Fora de shopping" }, ...(opcoes?.shoppings || []).map((s) => ({ valor: s.id, rotulo: s.nome }))]}
            valor={filtros.shoppingId}
            aoMudar={(v) => mudar({ shoppingId: v, lojaId: "" })}
            opcaoVazia="Todos"
          />
        </Filtro>
        <Filtro rotulo="🏪 Loja">
          <SelectBusca
            opcoes={lojasDoShopping.map((l) => ({ valor: l.id, rotulo: `${l.tipo === "AVULSA" ? "🎮 " : ""}${l.nome}`, detalhe: l.ativo === false ? "inativa" : "" }))}
            valor={filtros.lojaId}
            aoMudar={(v) => mudar({ lojaId: v })}
            opcaoVazia="Todas"
          />
        </Filtro>
        <Filtro rotulo="🎰 Máquina">
          <SelectBusca
            opcoes={maquinas.map((m) => ({ valor: m.id, rotulo: m.codigo, detalhe: m.nome || "" }))}
            valor={filtros.maquinaId}
            aoMudar={(v) => mudar({ maquinaId: v })}
            opcaoVazia="Todas"
          />
        </Filtro>
        <Filtro rotulo="🎁 Prêmio">
          <SelectBusca
            opcoes={(opcoes?.produtos || []).map((p) => ({ valor: p.id, rotulo: `${p.emoji || ""} ${p.nome}`.trim(), detalhe: p.codigo || "" }))}
            valor={filtros.produtoId}
            aoMudar={(v) => mudar({ produtoId: v })}
            opcaoVazia="Todos"
          />
        </Filtro>
        <Filtro rotulo="👤 Pessoa">
          <SelectBusca
            opcoes={(opcoes?.usuarios || []).filter((u) => u.ativo !== false).map((u) => ({ valor: u.id, rotulo: u.nome }))}
            valor={filtros.usuarioId}
            aoMudar={(v) => mudar({ usuarioId: v })}
            opcaoVazia="Todas"
          />
        </Filtro>
        <Filtro rotulo="📅 Agrupar por">
          <select value={filtros.agrupar} onChange={(e) => mudar({ agrupar: e.target.value })} className={`${caixa} w-full`}>
            <option value="">Automático</option>
            <option value="dia">Dia</option>
            <option value="semana">Semana</option>
            <option value="mes">Mês</option>
          </select>
        </Filtro>
      </div>
      {temFiltro && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-500">Filtrando:</span>
          {descreverFiltros(filtros, opcoes)
            .slice(1)
            .map((t) => (
              <span key={t} className="rounded-full bg-orange-50 px-2 py-0.5 font-medium text-orange-800 ring-1 ring-orange-200">
                {t}
              </span>
            ))}
          <button type="button" onClick={() => mudar({ lojaId: "", shoppingId: "", maquinaId: "", produtoId: "", usuarioId: "" })} className="font-semibold text-orange-700 hover:underline">
            Limpar filtros
          </button>
        </div>
      )}
    </div>
  );
}

function Filtro({ rotulo, children }) {
  return (
    <label className="block text-xs font-semibold text-slate-600">
      <span className="mb-1 block">{rotulo}</span>
      {children}
    </label>
  );
}

// ---------------------------------------------------------------- blocos de tela

export function Indicador({ rotulo, valor, detalhe, variacao, inverter = false, icone, destaque = false, tom }) {
  const bom = variacao === null || variacao === undefined ? null : inverter ? variacao < 0 : variacao > 0;
  return (
    <div className={`fin-painel relative overflow-hidden p-4 ${destaque ? "ring-1 ring-orange-200" : ""}`}>
      {destaque && <div className="fin-gradiente absolute inset-x-0 top-0 h-1" />}
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{rotulo}</p>
        {icone && <span className="text-xl leading-none">{icone}</span>}
      </div>
      <p className={`mt-1 text-xl font-extrabold tabular-nums md:text-2xl ${tom || "text-slate-900"}`}>{valor}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
        {variacao !== null && variacao !== undefined && (
          <span className={`rounded-full px-1.5 py-0.5 font-bold ${bom ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`}>
            {variacao > 0 ? "▲" : variacao < 0 ? "▼" : "•"} {Math.abs(variacao).toLocaleString("pt-BR")}%
          </span>
        )}
        {detalhe && <span className="text-slate-500">{detalhe}</span>}
      </div>
    </div>
  );
}

export function GradeIndicadores({ children }) {
  return <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">{children}</div>;
}

export function Nota({ children, tipo = "info" }) {
  const cls = tipo === "alerta" ? "border-amber-200 bg-amber-50 text-amber-900" : "border-orange-100 bg-white/70 text-slate-600";
  return <div className={`mb-4 rounded-xl border px-4 py-2.5 text-sm ${cls}`}>{children}</div>;
}

export function Carregando({ texto = "Montando o relatório..." }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20 text-slate-500">
      <div className="spinner h-10 w-10" />
      <p className="text-sm">{texto}</p>
    </div>
  );
}

export function Erro({ texto, onTentar }) {
  return (
    <div className="fin-painel flex flex-col items-center gap-3 p-10 text-center">
      <p className="text-3xl">😕</p>
      <p className="text-slate-700">{texto}</p>
      {onTentar && (
        <button type="button" onClick={onTentar} className="btn-primary !px-4 !py-2 text-sm">
          Tentar de novo
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- tabelas

// Coluna: { label, key, tipo: texto|moeda|numero|percentual|data|horas, valor?(l), render?(l), alinhar? }
const formatar = (c, v) => {
  if (v === null || v === undefined || v === "") return "—";
  switch (c.tipo) {
    case "moeda":
      return reais(v);
    case "numero":
      return numero(v, c.casas ?? 1);
    case "percentual":
      return pct(v);
    case "data":
      return dataBr(v);
    case "horas":
      return horas(v);
    default:
      return String(v);
  }
};
const valorDe = (c, l) => (typeof c.valor === "function" ? c.valor(l) : l?.[c.key]);
const ehNumerica = (c) => ["moeda", "numero", "percentual", "horas"].includes(c.tipo);
const normalizar = (t) =>
  String(t ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

// Formato que o utils/exportar entende (horas vira texto)
export const colunasExportar = (colunas) =>
  colunas.map((c) =>
    c.tipo === "horas"
      ? { label: c.label, key: c.key, tipo: "texto", valor: (l) => horas(valorDe(c, l)) }
      : { label: c.label, key: c.key, tipo: c.tipo || "texto", valor: c.valor },
  );

export function BotoesExportar({ montar, compacto = false }) {
  const [ocupado, setOcupado] = useState("");
  const rodar = async (tipo) => {
    setOcupado(tipo);
    try {
      const dados = await montar();
      if (dados) await (tipo === "excel" ? exportarExcel(dados) : exportarPdf(dados));
    } catch (e) {
      console.error(e);
      window.alert("Não foi possível gerar o arquivo.");
    } finally {
      setOcupado("");
    }
  };
  const cls = compacto
    ? "rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-orange-50 hover:text-orange-700 disabled:opacity-50"
    : "inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:border-orange-300 hover:text-orange-700 disabled:opacity-50";
  return (
    <div className="flex items-center gap-1">
      <button type="button" className={cls} onClick={() => rodar("excel")} disabled={Boolean(ocupado)} title="Baixar em Excel">
        {ocupado === "excel" ? "⏳" : "📗"} Excel
      </button>
      <button type="button" className={cls} onClick={() => rodar("pdf")} disabled={Boolean(ocupado)} title="Baixar em PDF">
        {ocupado === "pdf" ? "⏳" : "📕"} PDF
      </button>
    </div>
  );
}

// Quantas linhas a mais cada "Mostrar mais" desenha (desenhar milhares de
// linhas de uma vez trava o navegador)
const PASSO_LINHAS = 200;

// corte: a lista veio cortada do servidor ({ total, mostrando, somas });
// carregarTudo() busca todas; montarCompleto() devolve todas as linhas para
// o Excel/PDF desta tabela.
export function Tabela({ titulo, subtitulo, colunas, linhas = [], totais, limite = 8, filtrosTexto = [], classeLinha, aberta = false, icone, semOrdenar = false, corte, carregarTudo, montarCompleto }) {
  const [aberto, setAberto] = useState(aberta);
  const [quantas, setQuantas] = useState(limite);
  const [busca, setBusca] = useState("");
  const [ordem, setOrdem] = useState(null); // { key, dir }

  const filtradas = useMemo(() => {
    const termo = normalizar(busca.trim());
    let lista = termo ? linhas.filter((l) => colunas.some((c) => normalizar(formatar(c, valorDe(c, l))).includes(termo))) : linhas;
    if (ordem) {
      const c = colunas.find((x) => x.key === ordem.key);
      lista = [...lista].sort((a, b) => {
        const va = valorDe(c, a);
        const vb = valorDe(c, b);
        const r = ehNumerica(c) ? Number(va ?? -Infinity) - Number(vb ?? -Infinity) : String(va ?? "").localeCompare(String(vb ?? ""), "pt-BR", { numeric: true });
        return ordem.dir === "asc" ? r : -r;
      });
    }
    return lista;
  }, [linhas, colunas, busca, ordem]);
  const visiveis = filtradas.slice(0, quantas);
  // Lista cortada: o total da linha de baixo vem do servidor (todas as linhas)
  const totaisVistos = corte && totais ? Object.fromEntries(Object.keys(totais).map((k) => [k, corte.somas?.[k] ?? totais[k]])) : totais;

  const montar = async () => ({
    titulo,
    subtitulo,
    filtros: filtrosTexto,
    colunas: colunasExportar(colunas),
    linhas: corte && montarCompleto && !busca ? await montarCompleto() : filtradas,
    totais: totaisVistos,
    nomeArquivo: `${titulo}`.toLowerCase().replace(/[^a-z0-9à-ú]+/gi, "-"),
  });

  return (
    <section className="fin-painel mb-4 overflow-hidden">
      <header className="flex flex-wrap items-center gap-3 px-4 py-3">
        <button type="button" onClick={() => setAberto((a) => !a)} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-expanded={aberto}>
          <span className={`text-xs text-orange-600 transition ${aberto ? "rotate-90" : ""}`}>▶</span>
          {icone && <span>{icone}</span>}
          <span className="font-bold text-slate-900">{titulo}</span>
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">{(corte?.total ?? linhas.length).toLocaleString("pt-BR")}</span>
          {subtitulo && <span className="hidden truncate text-xs text-slate-500 md:inline">{subtitulo}</span>}
        </button>
        <BotoesExportar montar={montar} compacto />
      </header>
      {aberto && (
        <div className="border-t border-slate-100">
          {corte && (
            <div className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
              <span>
                São <strong>{corte.total.toLocaleString("pt-BR")}</strong> linhas: aqui estão as {corte.mostrando.toLocaleString("pt-BR")} mais recentes. O total e o Excel/PDF desta tabela já contam todas.
              </span>
              {carregarTudo && (
                <button type="button" onClick={carregarTudo} className="rounded-lg bg-white px-2 py-1 font-semibold text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100">
                  Carregar todas
                </button>
              )}
            </div>
          )}
          {linhas.length > limite && (
            <div className="px-4 pt-3">
              <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="🔎 Procurar nesta tabela..." className={`${caixa} w-full max-w-sm py-1.5`} />
            </div>
          )}
          {linhas.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-slate-500">Nada no período com esses filtros.</p>
          ) : (
            <div className="overflow-x-auto px-2 pb-2 pt-2">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    {colunas.map((c) => (
                      <th
                        key={c.key}
                        onClick={() => !semOrdenar && setOrdem((o) => ({ key: c.key, dir: o?.key === c.key && o.dir === "desc" ? "asc" : "desc" }))}
                        className={`select-none whitespace-nowrap px-2 py-2 font-semibold ${semOrdenar ? "" : "cursor-pointer hover:text-orange-700"} ${ehNumerica(c) ? "text-right" : "text-left"} ${c.fixa ? "sticky left-0 z-10 bg-white" : ""}`}
                        title={semOrdenar ? undefined : "Ordenar"}
                      >
                        {c.label}
                        {ordem?.key === c.key ? (ordem.dir === "desc" ? " ↓" : " ↑") : ""}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visiveis.map((l, i) => (
                    <tr key={l.id || l.chave || i} className={`border-b border-slate-100 last:border-0 hover:bg-orange-50/50 ${classeLinha ? classeLinha(l) : ""}`}>
                      {colunas.map((c) => {
                        const v = valorDe(c, l);
                        return (
                          <td key={c.key} className={`px-2 py-1.5 ${ehNumerica(c) ? "whitespace-nowrap text-right tabular-nums" : ""} ${c.tipo === "moeda" && Number(v) < 0 ? "text-red-600" : ""} ${c.fixa ? "sticky left-0 z-10 whitespace-nowrap bg-white" : ""}`}>
                            {c.render ? c.render(l) : formatar(c, v)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
                {totaisVistos && (
                  <tfoot>
                    <tr className="border-t-2 border-orange-200 bg-orange-50/60 font-bold">
                      {colunas.map((c, i) => (
                        <td key={c.key} className={`px-2 py-2 ${ehNumerica(c) ? "whitespace-nowrap text-right tabular-nums" : ""}`}>
                          {totaisVistos[c.key] !== undefined ? formatar(c, totaisVistos[c.key]) : i === 0 ? "Total" : ""}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
          {filtradas.length > limite && (
            <div className="flex flex-wrap items-center justify-center gap-4 border-t border-slate-100 px-4 py-2 text-center text-sm">
              {quantas < filtradas.length && (
                <button
                  type="button"
                  onClick={() => setQuantas((q) => (q <= limite ? Math.min(filtradas.length, PASSO_LINHAS) : q + PASSO_LINHAS))}
                  className="font-semibold text-orange-700 hover:underline"
                >
                  {filtradas.length <= PASSO_LINHAS ? `Ver todas as ${filtradas.length} linhas` : `Mostrar mais (${Math.min(quantas, filtradas.length).toLocaleString("pt-BR")} de ${filtradas.length.toLocaleString("pt-BR")})`}
                </button>
              )}
              {quantas > limite && (
                <button type="button" onClick={() => setQuantas(limite)} className="font-semibold text-slate-500 hover:underline">
                  Mostrar menos
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

// Soma colunas numéricas para a linha de total
export const somar = (linhas = [], chaves) => Object.fromEntries(chaves.map((k) => [k, (linhas || []).reduce((t, l) => t + Number(l[k] || 0), 0)]));
