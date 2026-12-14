// Gráficos (Recharts) com a cara do Mico Leão: traço fino, cantos
// arredondados na ponta, grade discreta, dica ao passar o mouse e "ver
// tabela" em todo gráfico (para quem prefere números ou não distingue cores).
import { useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CORES, numero, reais, reaisCurto, rotuloPeriodo } from "./kit";

const TEXTO = "#61514a";
const GRADE = "#ece1d9";
const eixo = { tick: { fill: TEXTO, fontSize: 11 }, axisLine: { stroke: GRADE }, tickLine: false };
const formatador = (tipo) => (tipo === "moeda" ? reais : (v) => numero(v, 1));
const formatadorCurto = (tipo) => (tipo === "moeda" ? reaisCurto : (v) => numero(v));

// ---------------------------------------------------------------- moldura

export function CartaoGrafico({ titulo, subtitulo, legenda, tabela, children, altura = 280, className = "", vazio, livre = false }) {
  const [verTabela, setVerTabela] = useState(false);
  return (
    <section className={`fin-painel flex flex-col p-4 ${className}`}>
      <header className="mb-2 flex items-start justify-between gap-3">
        <div>
          <h3 className="font-bold text-slate-900">{titulo}</h3>
          {subtitulo && <p className="text-xs text-slate-500">{subtitulo}</p>}
        </div>
        {tabela && !vazio && (
          <button type="button" onClick={() => setVerTabela((v) => !v)} className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 hover:bg-orange-50 hover:text-orange-700">
            {verTabela ? "📈 Ver gráfico" : "🔢 Ver tabela"}
          </button>
        )}
      </header>
      {legenda && !vazio && !verTabela && (
        <div className="mb-2 flex flex-wrap gap-3 text-xs text-slate-600">
          {legenda.map((l) => (
            <span key={l.nome} className="inline-flex items-center gap-1.5">
              <span className={`inline-block ${l.linha ? "h-0.5 w-4" : "h-2.5 w-2.5 rounded-sm"}`} style={{ background: l.cor }} />
              {l.nome}
            </span>
          ))}
        </div>
      )}
      <div style={{ minHeight: altura }} className="flex-1">
        {vazio ? (
          <div className="flex h-full min-h-[inherit] flex-col items-center justify-center text-sm text-slate-400">
            <span className="text-3xl">📭</span>
            Sem dados no período com esses filtros.
          </div>
        ) : verTabela && tabela ? (
          <div className="max-h-[320px] overflow-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  {tabela.colunas.map((c) => (
                    <th key={c.key} className={`px-2 py-1.5 ${c.tipo ? "text-right" : "text-left"}`}>
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tabela.linhas.map((l, i) => (
                  <tr key={i} className="border-b border-slate-100">
                    {tabela.colunas.map((c) => {
                      const v = typeof c.valor === "function" ? c.valor(l) : l[c.key];
                      return (
                        <td key={c.key} className={`px-2 py-1 ${c.tipo ? "text-right tabular-nums" : ""}`}>
                          {c.tipo === "moeda" ? reais(v) : c.tipo === "numero" ? numero(v, 1) : v}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : livre ? (
          children
        ) : (
          <div style={{ height: altura }}>
            <ResponsiveContainer width="100%" height="100%">
              {children}
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </section>
  );
}

function Dica({ active, payload, label, tipo, rotulo }) {
  if (!active || !payload?.length) return null;
  const f = formatador(tipo);
  return (
    <div className="rounded-xl border border-orange-100 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-bold text-slate-800">{rotulo ? rotulo(label, payload[0]?.payload) : label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="flex items-center gap-2 text-slate-700">
          <span className="inline-block h-2 w-2 rounded-sm" style={{ background: p.color || p.payload?.fill }} />
          <span>{p.name}:</span>
          <span className="ml-auto font-semibold tabular-nums">{f(p.value)}</span>
        </p>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- evolução no tempo

// series: [{ chave, nome, cor, tipo: "barra" | "linha" | "area" }]
export function GraficoEvolucao({ dados, series, tipo = "numero", altura = 280 }) {
  const somenteArea = series.every((s) => s.tipo === "area");
  const Grafico = somenteArea ? AreaChart : ComposedChart;
  return (
    <Grafico data={dados} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2} barCategoryGap="22%" height={altura}>
      <defs>
        {series.map((s) => (
          <linearGradient key={s.chave} id={`grad-${s.chave}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={s.cor} stopOpacity={0.35} />
            <stop offset="100%" stopColor={s.cor} stopOpacity={0.02} />
          </linearGradient>
        ))}
      </defs>
      <CartesianGrid vertical={false} stroke={GRADE} strokeDasharray="3 3" />
      <XAxis dataKey="periodo" tickFormatter={rotuloPeriodo} {...eixo} minTickGap={16} />
      <YAxis tickFormatter={formatadorCurto(tipo)} {...eixo} width={tipo === "moeda" ? 78 : 48} />
      <Tooltip content={<Dica tipo={tipo} rotulo={(l) => rotuloPeriodo(l)} />} cursor={{ fill: "rgba(244,81,30,0.06)", stroke: "#f4511e", strokeWidth: 1 }} />
      {series.map((s) =>
        s.tipo === "linha" ? (
          <Line key={s.chave} type="monotone" dataKey={s.chave} name={s.nome} stroke={s.cor} strokeWidth={2} dot={dados.length <= 20 ? { r: 4, strokeWidth: 2, fill: "#fff" } : false} activeDot={{ r: 5 }} animationDuration={600} />
        ) : s.tipo === "area" ? (
          <Area key={s.chave} type="monotone" dataKey={s.chave} name={s.nome} stroke={s.cor} strokeWidth={2} fill={`url(#grad-${s.chave})`} activeDot={{ r: 5 }} animationDuration={600} />
        ) : (
          <Bar key={s.chave} dataKey={s.chave} name={s.nome} fill={s.cor} radius={[4, 4, 0, 0]} maxBarSize={36} animationDuration={600} />
        ),
      )}
    </Grafico>
  );
}

// ---------------------------------------------------------------- ranking (barras deitadas)

// Valor na ponta da barra
function RotuloBarra({ x, y, width, height, value, tipo }) {
  if (value === null || value === undefined) return null;
  const inicio = Math.min(x, x + width);
  const fim = Math.max(x, x + width);
  // Negativo: dentro da barra (branco) se couber; senão, depois do zero
  const dentro = Number(value) < 0 && fim - inicio > 70;
  return (
    <text x={dentro ? inicio + 6 : fim + 4} y={y + height / 2} dy={4} textAnchor="start" fill={dentro ? "#fff" : TEXTO} fontSize={11} fontWeight={dentro ? 600 : 400}>
      {formatadorCurto(tipo)(value)}
    </text>
  );
}

// Positivo na cor da marca; negativo (prejuízo) no azul — duas cores, nunca vermelho/verde
export function GraficoRanking({ dados, chave, nome, rotulo, tipo = "numero", cor = CORES[0], corNegativo = CORES[1], altura }) {
  const h = altura || Math.max(180, dados.length * 30 + 20);
  return (
    <BarChart data={dados} layout="vertical" margin={{ top: 0, right: 64, left: 0, bottom: 0 }} height={h} barCategoryGap="20%">
      <CartesianGrid horizontal={false} stroke={GRADE} strokeDasharray="3 3" />
      <XAxis type="number" tickFormatter={formatadorCurto(tipo)} {...eixo} />
      <YAxis type="category" dataKey={rotulo} width={140} {...eixo} tick={{ fill: TEXTO, fontSize: 11 }} interval={0} tickFormatter={(t) => (String(t).length > 22 ? `${String(t).slice(0, 21)}…` : t)} />
      <Tooltip content={<Dica tipo={tipo} />} cursor={{ fill: "rgba(244,81,30,0.06)" }} />
      <Bar dataKey={chave} name={nome} radius={[0, 4, 4, 0]} maxBarSize={22} isAnimationActive={false}>
        <LabelList dataKey={chave} content={(p) => <RotuloBarra {...p} tipo={tipo} />} />
        {dados.map((d, i) => (
          <Cell key={i} fill={Number(d[chave]) < 0 ? corNegativo : cor} />
        ))}
      </Bar>
    </BarChart>
  );
}

// ---------------------------------------------------------------- composição (rosca)

// Até 8 fatias com cor própria; passando disso, 7 + "Outros"
export const fatias = (lista, chave, rotulo) => {
  const ordenada = [...lista].filter((l) => Number(l[chave]) > 0).sort((a, b) => b[chave] - a[chave]);
  if (ordenada.length <= 8) return ordenada.map((l) => ({ nome: l[rotulo], valor: Number(l[chave]) }));
  const resto = ordenada.slice(7).reduce((t, l) => t + Number(l[chave]), 0);
  return [...ordenada.slice(0, 7).map((l) => ({ nome: l[rotulo], valor: Number(l[chave]) })), { nome: "Outros", valor: resto }];
};

export function GraficoRosca({ dados, tipo = "numero", altura = 260, cores = CORES }) {
  const total = dados.reduce((t, d) => t + d.valor, 0);
  const f = formatador(tipo);
  return (
    <div className="flex h-full flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-full min-h-[220px] w-full sm:w-1/2">
        <ResponsiveContainer width="100%" height={altura}>
          <PieChart>
            <Pie data={dados} dataKey="valor" nameKey="nome" innerRadius="58%" outerRadius="88%" paddingAngle={1.5} stroke="#fff" strokeWidth={2} animationDuration={600}>
              {dados.map((d, i) => (
                <Cell key={d.nome} fill={cores[i % cores.length]} />
              ))}
            </Pie>
            <Tooltip content={<Dica tipo={tipo} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[10px] font-semibold uppercase text-slate-500">Total</span>
          <span className="text-sm font-extrabold text-slate-900">{tipo === "moeda" ? reaisCurto(total) : numero(total)}</span>
        </div>
      </div>
      <ul className="w-full space-y-1.5 text-sm sm:w-1/2">
        {dados.map((d, i) => (
          <li key={d.nome} className="flex items-center gap-2">
            <span className="h-3 w-3 shrink-0 rounded-sm" style={{ background: cores[i % cores.length] }} />
            <span className="truncate text-slate-700" title={d.nome}>
              {d.nome}
            </span>
            <span className="ml-auto whitespace-nowrap tabular-nums text-slate-900">{f(d.valor)}</span>
            <span className="w-10 text-right text-xs tabular-nums text-slate-500">{total ? Math.round((d.valor / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- colunas simples por categoria

export function GraficoColunas({ dados, rotulo, series, tipo = "numero", altura = 260 }) {
  return (
    <BarChart data={dados} margin={{ top: 16, right: 8, left: 0, bottom: 0 }} height={altura} barGap={2} barCategoryGap="24%">
      <CartesianGrid vertical={false} stroke={GRADE} strokeDasharray="3 3" />
      <XAxis dataKey={rotulo} {...eixo} interval={0} tickFormatter={(t) => (String(t).length > 12 ? `${String(t).slice(0, 11)}…` : t)} />
      <YAxis tickFormatter={formatadorCurto(tipo)} {...eixo} width={tipo === "moeda" ? 78 : 44} />
      <Tooltip content={<Dica tipo={tipo} />} cursor={{ fill: "rgba(244,81,30,0.06)" }} />
      {series.map((s) => (
        <Bar key={s.chave} dataKey={s.chave} name={s.nome} fill={s.cor} radius={[4, 4, 0, 0]} maxBarSize={40} animationDuration={600} />
      ))}
    </BarChart>
  );
}
