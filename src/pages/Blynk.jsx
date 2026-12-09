import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageHeader } from "../components/UIComponents";
import { useAuth } from "../contexts/AuthContext";
import { pode } from "../utils/perfis";

// Tela Blynk (Operacional > Blynk): as trocadoras de ficha das lojas, lidas
// do Blynk (blynk.cloud). De cara: faturamento de hoje e do período, ritmo do
// mês, fichas, a corrida das lojas e o estado de cada trocadora. Detalhes
// (dias, meses, últimas vendas, pacotes) abrem sob demanda. Reiniciar
// máquina/hopper/noteiro mexe na trocadora de verdade: pede confirmação e a
// permissão "blynk.reiniciar".

// Cores das séries (paleta validada: azul e laranja) e escala do calendário
const COR_CARTAO = "#257de0";
const COR_DINHEIRO = "#f47230";
const ESCALA_CALOR = ["#dbeafe", "#93c5fd", "#60a5fa", "#2563eb", "#1e3a8a"];

const FUSO = "America/Sao_Paulo";
const hojeSP = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const somaDias = (iso, dias) => {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};
const ultimoDiaMesAnterior = (iso) => {
  const d = new Date(`${iso.slice(0, 8)}01T12:00:00Z`);
  d.setUTCDate(0);
  return d.toISOString().slice(0, 10);
};
const voltarMeses = (iso, meses) => {
  const [a, m] = iso.split("-").map(Number);
  const d = new Date(Date.UTC(a, m - 1 - meses, 1, 12));
  return d.toISOString().slice(0, 10);
};

const ATALHOS = [
  { id: "hoje", nome: "Hoje", datas: (h) => [h, h] },
  { id: "ontem", nome: "Ontem", datas: (h) => [somaDias(h, -1), somaDias(h, -1)] },
  { id: "7dias", nome: "7 dias", datas: (h) => [somaDias(h, -6), h] },
  { id: "esteMes", nome: "Este mês", datas: (h) => [`${h.slice(0, 8)}01`, h] },
  { id: "mesPassado", nome: "Mês passado", datas: (h) => [`${ultimoDiaMesAnterior(h).slice(0, 8)}01`, ultimoDiaMesAnterior(h)] },
  { id: "3meses", nome: "Últimos 3 meses", datas: (h) => [voltarMeses(h, 2), h] },
  { id: "esteAno", nome: "Este ano", datas: (h) => [`${h.slice(0, 4)}-01-01`, h] },
];

const MESES = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const reais = (v, centavos = false) =>
  Number(v || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: centavos ? 2 : 0,
    maximumFractionDigits: centavos ? 2 : 0,
  });
const inteiro = (v) => Math.round(Number(v || 0)).toLocaleString("pt-BR");
const dataBr = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "");
const dataCurta = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");
const horaBr = (d) => (d ? new Date(d).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "");
const mensagemErro = (e, padrao) => e?.response?.data?.error || e?.response?.data?.error?.message || e?.message || padrao;

const ALVOS = {
  maquina: {
    nome: "Reiniciar máquina",
    curto: "Máquina",
    icone: "🔁",
    explica:
      "Reinício geral da trocadora: desliga e liga a placa, os noteiros e o computador do cartão (PDV). Leva de 2 a 5 minutos, e nesse tempo a loja não vende ficha.",
  },
  hopper: {
    nome: "Reiniciar hopper",
    curto: "Hopper",
    icone: "🪙",
    explica: "Reinicia só o hopper (o motor que solta as fichas). Use quando a trocadora vende mas não solta ficha, ou trava no meio.",
  },
  noteiro: {
    nome: "Reiniciar noteiro",
    curto: "Noteiro",
    icone: "💵",
    explica: "Reinicia só o(s) noteiro(s), que leem as notas de dinheiro. Use quando a trocadora não aceita nota.",
  },
};

// Estado da trocadora para a tela (cor + ícone + texto: nunca só cor)
const situacao = (t) => {
  if (t.reinicio?.emAndamento) return { chave: "reiniciando", nome: "Reiniciando", icone: "🔄", cor: "bg-violet-100 text-violet-800 border-violet-200", ponto: "bg-violet-500" };
  if (t.erro) return { chave: "erro", nome: "Sem leitura", icone: "❔", cor: "bg-gray-100 text-gray-700 border-gray-200", ponto: "bg-gray-400" };
  if (t.trocadora?.status && t.trocadora.status !== "ONLINE")
    return { chave: "offline", nome: "Offline", icone: "⛔", cor: "bg-red-100 text-red-800 border-red-200", ponto: "bg-red-500" };
  if (t.estado?.pronta) return { chave: "pronta", nome: "Pronta", icone: "✅", cor: "bg-emerald-100 text-emerald-800 border-emerald-200", ponto: "bg-emerald-500" };
  return { chave: "atencao", nome: "Atenção", icone: "⚠️", cor: "bg-amber-100 text-amber-800 border-amber-200", ponto: "bg-amber-500" };
};

// Número que "corre" até o valor novo
function NumeroAnimado({ valor, formato = reais, duracao = 900 }) {
  const [mostrado, setMostrado] = useState(valor || 0);
  const anterior = useRef(valor || 0);
  useEffect(() => {
    const de = anterior.current;
    const para = Number(valor || 0);
    if (de === para) return undefined;
    const inicio = performance.now();
    let quadro;
    const passo = (agora) => {
      const t = Math.min(1, (agora - inicio) / duracao);
      const suave = 1 - (1 - t) ** 3;
      setMostrado(de + (para - de) * suave);
      if (t < 1) quadro = requestAnimationFrame(passo);
      else anterior.current = para;
    };
    quadro = requestAnimationFrame(passo);
    return () => {
      cancelAnimationFrame(quadro);
      anterior.current = para;
    };
  }, [valor, duracao]);
  return <>{formato(mostrado)}</>;
}

// Display da trocadora, como o LCD da placa
function Lcd({ texto, grande = false }) {
  return (
    <div
      className={`relative overflow-hidden rounded-lg border-2 border-neutral-700 bg-[#0c1a0c] font-mono text-[#8dff6a] shadow-inner ${
        grande ? "px-5 py-4 text-xl md:text-2xl" : "px-3 py-2 text-xs"
      }`}
      style={{ textShadow: "0 0 6px rgba(141,255,106,.55)" }}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{ backgroundImage: "repeating-linear-gradient(0deg, transparent 0 2px, rgba(0,0,0,.6) 2px 3px)" }}
      />
      <span className="relative block truncate">{texto || "— sem sinal —"}</span>
    </div>
  );
}

// Nível de fichas no hopper (tanque)
function Tanque({ nivel }) {
  const v = Math.max(0, Math.min(100, Number(nivel || 0)));
  const cor = v < 20 ? "bg-red-500" : v < 40 ? "bg-amber-400" : "bg-emerald-500";
  const texto = v < 20 ? "Baixo" : v < 40 ? "Médio" : "Bom";
  return (
    <div className="flex items-center gap-2" title={`Nível do hopper: ${v}%`}>
      <div className="relative h-12 w-6 overflow-hidden rounded-md border-2 border-gray-300 bg-gray-100">
        <div className={`absolute bottom-0 left-0 right-0 ${cor} transition-all duration-1000`} style={{ height: `${v}%` }} />
      </div>
      <div className="leading-tight">
        <div className="text-sm font-bold text-gray-800">{v}%</div>
        <div className="text-[11px] text-gray-500">hopper · {texto}</div>
      </div>
    </div>
  );
}

// Deixa claro qual trocadora do Blynk está ligada a qual máquina do sistema
const VINCULO = {
  cadastrado: { texto: "escolhida na tela", cor: "bg-emerald-50 text-emerald-700" },
  pelo_nome: { texto: "ligada pelo nome · confira", cor: "bg-amber-50 text-amber-700" },
};
function LigacaoBlynk({ t, escuro = false }) {
  const v = VINCULO[t.trocadora?.vinculo];
  return (
    <div className={`mt-1 flex min-w-0 flex-wrap items-center gap-1.5 text-xs ${escuro ? "text-white/70" : "text-gray-600"}`}>
      <span className={`rounded-md px-1.5 py-0.5 font-semibold ${escuro ? "bg-white/10" : "bg-gray-100 text-gray-800"}`}>Trocadora {t.maquina?.codigo}</span>
      <span aria-hidden>⇄</span>
      <span className="min-w-0 truncate" title={`Nome no Blynk: ${t.trocadora?.nome || "-"}`}>
        Blynk: <b className={escuro ? "text-white" : "text-gray-900"}>{t.trocadora?.nome || "—"}</b>
      </span>
      {v && !escuro && <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${v.cor}`}>{v.texto}</span>}
    </div>
  );
}
const nomeTrocadora = (t) => (t.trocadorasNaLoja > 1 ? `${t.loja.nome} · ${t.maquina?.codigo}` : t.loja.nome);

function Kpi({ titulo, valor, detalhe, icone, destaque, children }) {
  return (
    // @container: o número cresce conforme a largura do próprio card (no
    // painel lateral o card é estreito mesmo em tela grande)
    <div className={`@container min-w-0 overflow-hidden rounded-2xl border p-3 shadow-sm sm:p-4 ${destaque ? "border-transparent bg-linear-to-br from-neutral-900 to-red-950 text-white" : "border-gray-200 bg-white"}`}>
      <div className={`flex min-w-0 items-center gap-2 text-sm font-medium ${destaque ? "text-white/70" : "text-gray-500"}`}>
        <span>{icone}</span>
        <span className="truncate">{titulo}</span>
      </div>
      <div className="mt-1 whitespace-nowrap text-lg font-extrabold tracking-tight tabular-nums @[8rem]:text-xl @[11rem]:text-2xl @[14rem]:text-3xl">{valor}</div>
      {detalhe && <div className={`mt-1 text-xs break-words ${destaque ? "text-white/70" : "text-gray-500"}`}>{detalhe}</div>}
      {children}
    </div>
  );
}

function TooltipValores({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((s, p) => s + Number(p.value || 0), 0);
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-3 text-sm shadow-xl">
      <div className="mb-1 font-bold text-gray-800">{label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-4 text-gray-700">
          <span className="flex items-center gap-2">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: p.color }} />
            {p.name}
          </span>
          <span className="font-semibold">{reais(p.value)}</span>
        </div>
      ))}
      <div className="mt-1 flex justify-between border-t pt-1 font-bold text-gray-900 border-gray-200">
        <span>Total</span>
        <span>{reais(total)}</span>
      </div>
    </div>
  );
}

function GraficoEmpilhado({ dados, xKey, altura = 260 }) {
  return (
    <ResponsiveContainer width="100%" height={altura}>
      <BarChart data={dados} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
        <XAxis dataKey={xKey} tick={{ fontSize: 11, fill: "#666" }} tickLine={false} axisLine={{ stroke: "#ddd" }} />
        <YAxis tick={{ fontSize: 11, fill: "#666" }} tickLine={false} axisLine={false} width={64} tickFormatter={(v) => reais(v)} />
        <Tooltip content={<TooltipValores />} cursor={{ fill: "rgba(0,0,0,.04)" }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="cartaoPix" name="Cartão/Pix" stackId="a" fill={COR_CARTAO} stroke="#fff" strokeWidth={1} animationDuration={500} />
        <Bar dataKey="dinheiro" name="Dinheiro" stackId="a" fill={COR_DINHEIRO} stroke="#fff" strokeWidth={1} radius={[4, 4, 0, 0]} animationDuration={500} />
      </BarChart>
    </ResponsiveContainer>
  );
}

// Corrida das lojas: barras que se reordenam a cada atualização
function Corrida({ itens, aoAbrir, escuro = false }) {
  const max = Math.max(1, ...itens.map((i) => i.valor));
  return (
    <div className="space-y-2">
      {itens.map((i, pos) => (
        <button
          key={i.id}
          type="button"
          onClick={() => aoAbrir?.(i.id)}
          className={`group flex w-full items-center gap-3 rounded-lg px-1 py-0.5 text-left transition ${escuro ? "hover:bg-white/5" : "hover:bg-gray-50"}`}
        >
          <span className={`w-6 text-right text-sm font-bold ${escuro ? "text-white/60" : "text-gray-400"}`}>{pos + 1}º</span>
          <span className={`w-40 truncate text-sm font-medium md:w-56 ${escuro ? "text-white" : "text-gray-800"}`} title={i.nome}>
            {i.nome}
          </span>
          <span className={`relative h-6 flex-1 overflow-hidden rounded-md ${escuro ? "bg-white/10" : "bg-gray-100"}`}>
            <span
              className="absolute inset-y-0 left-0 rounded-md transition-all duration-1000 ease-out"
              style={{ width: `${Math.max(2, (i.valor / max) * 100)}%`, background: COR_CARTAO }}
            />
            {pos === 0 && i.valor > 0 && <span className="absolute inset-y-0 right-2 flex items-center text-sm">🏆</span>}
          </span>
          <span className={`w-28 text-right text-sm font-bold tabular-nums ${escuro ? "text-white" : "text-gray-900"}`}>{reais(i.valor)}</span>
        </button>
      ))}
      {itens.length === 0 && <p className="text-sm text-gray-500">Nenhuma trocadora no filtro.</p>}
    </div>
  );
}

// Calendário de calor: um quadradinho por dia, mais escuro = vendeu mais
function CalendarioCalor({ dias, inicio, fim }) {
  const [foco, setFoco] = useState(null);
  const porDia = useMemo(() => {
    const m = new Map();
    for (const d of dias) m.set(d.data, (m.get(d.data) || 0) + d.total);
    return m;
  }, [dias]);
  const valores = [...porDia.values()].filter((v) => v > 0).sort((a, b) => a - b);
  const corte = (q) => valores[Math.min(valores.length - 1, Math.floor(q * valores.length))] || 0;
  const cortes = [corte(0.2), corte(0.4), corte(0.6), corte(0.8)];
  const cor = (v) => (v === undefined ? "#f1f1f1" : ESCALA_CALOR[cortes.filter((c) => v > c).length]);

  const semanas = [];
  let semana = [];
  const primeiro = new Date(`${inicio}T12:00:00Z`);
  for (let i = 0; i < primeiro.getUTCDay(); i += 1) semana.push(null);
  for (let d = inicio; d <= fim; d = somaDias(d, 1)) {
    semana.push(d);
    if (semana.length === 7) {
      semanas.push(semana);
      semana = [];
    }
  }
  if (semana.length) semanas.push(semana);

  if (semanas.length > 60) return <p className="text-sm text-gray-500">Escolha um período de até ~1 ano para ver o calendário.</p>;
  return (
    <div>
      <div className="flex gap-1 overflow-x-auto pb-2">
        <div className="mr-1 flex flex-col gap-1 pt-0 text-[10px] text-gray-400">
          {["D", "S", "T", "Q", "Q", "S", "S"].map((l, i) => (
            <span key={i} className="flex h-4 items-center">{l}</span>
          ))}
        </div>
        {semanas.map((s, i) => (
          <div key={i} className="flex flex-col gap-1">
            {Array.from({ length: 7 }, (_, j) => s[j]).map((d, j) =>
              d ? (
                <button
                  key={d}
                  type="button"
                  onMouseEnter={() => setFoco(d)}
                  onFocus={() => setFoco(d)}
                  className={`h-4 w-4 rounded-[4px] ring-offset-1 transition hover:ring-2 hover:ring-gray-800 ${foco === d ? "ring-2 ring-gray-800" : ""}`}
                  style={{ background: cor(porDia.get(d)) }}
                  title={`${dataBr(d)}: ${porDia.has(d) ? reais(porDia.get(d)) : "sem leitura"}`}
                  aria-label={`${dataBr(d)}: ${porDia.has(d) ? reais(porDia.get(d)) : "sem leitura"}`}
                />
              ) : (
                <span key={j} className="h-4 w-4" />
              ),
            )}
          </div>
        ))}
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
        <span>
          {foco
            ? `${dataBr(foco)} (${new Date(`${foco}T12:00:00Z`).toLocaleDateString("pt-BR", { weekday: "long", timeZone: "UTC" })}): ${
                porDia.has(foco) ? reais(porDia.get(foco)) : "sem leitura"
              }`
            : "Passe o mouse num dia"}
        </span>
        <span className="flex items-center gap-1">
          menos
          {ESCALA_CALOR.map((c) => (
            <span key={c} className="inline-block h-3 w-3 rounded-sm" style={{ background: c }} />
          ))}
          mais
        </span>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ detalhes
function PainelDetalhes({ item, periodo, onFechar, podeReiniciar, aoReiniciar, podeVincular, dispositivos, aoLigar }) {
  const [aba, setAba] = useState("resumo");
  const [vendas, setVendas] = useState(null);
  const [carregandoVendas, setCarregandoVendas] = useState(false);
  const [erroVendas, setErroVendas] = useState("");
  const sit = situacao(item);

  useEffect(() => {
    const tecla = (e) => e.key === "Escape" && onFechar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [onFechar]);

  const buscarVendas = async () => {
    setCarregandoVendas(true);
    setErroVendas("");
    try {
      const { data } = await api.get(`/blynk/maquinas/${item.id}/ultimas-vendas`);
      setVendas(data);
    } catch (e) {
      setErroVendas(mensagemErro(e, "Não foi possível ler as últimas vendas."));
    } finally {
      setCarregandoVendas(false);
    }
  };

  const ag = item.agora || {};
  const dia = ag.dia || {};
  const mesAtual = Number(periodo.hoje.slice(5, 7));
  const meses = (item.meses || []).map((m, i) => ({ mes: MESES[i], cartaoPix: m.cartaoPix ?? 0, dinheiro: m.dinheiro ?? 0, futuro: m.total === null }))
    .filter((m, i) => i + 1 <= mesAtual);
  const dias = (item.periodo?.dias || []).map((d) => ({ ...d, dia: dataCurta(d.data) }));
  const abas = [
    ["resumo", "Resumo"],
    ["dias", "Por dia"],
    ["meses", "Por mês"],
    ["vendas", "Últimas vendas"],
    ["pacotes", "Pacotes"],
  ];
  const pctCartao = dia.total > 0 ? (dia.cartaoPix / dia.total) * 100 : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Fechar" className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onFechar} />
      <aside className="relative flex h-full w-full max-w-3xl flex-col overflow-y-auto bg-white shadow-2xl animate-[slideIn_.25s_ease-out]">
        <div className="sticky top-0 z-10 border-b bg-white/95 px-5 py-4 backdrop-blur border-gray-200">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wide text-gray-400">{item.loja.shopping?.nome || "Sem shopping"}</div>
              <h2 className="text-2xl font-extrabold text-gray-900">{nomeTrocadora(item)}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-semibold ${sit.cor} border-gray-200`}>
                  {sit.icone} {sit.nome}
                </span>
              </div>
              <LigacaoBlynk t={item} />
              {podeVincular && (
                <label className="mt-2 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                  Trocar a trocadora do Blynk:
                  <select
                    className="select-field max-w-xs py-1 text-xs"
                    value={String(item.trocadora?.id || "")}
                    onChange={(e) => aoLigar(item.id, e.target.value)}
                  >
                    {(dispositivos || []).map((d) => (
                      <option key={d.id} value={String(d.id)}>{d.nome} ({d.status})</option>
                    ))}
                  </select>
                  {item.trocadora?.vinculo === "cadastrado" && (
                    <button type="button" className="underline hover:text-gray-800" onClick={() => aoLigar(item.id, "")}>voltar a ligar pelo nome</button>
                  )}
                </label>
              )}
            </div>
            <button type="button" onClick={onFechar} className="rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Fechar">
              ✕
            </button>
          </div>
          <div className="mt-3 flex gap-1 overflow-x-auto">
            {abas.map(([id, nome]) => (
              <button
                key={id}
                type="button"
                onClick={() => setAba(id)}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                  aba === id ? "bg-neutral-900 text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {nome}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-5 p-5">
          {aba === "resumo" && (
            <>
              <Lcd texto={item.estado?.lcd} grande />
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                <Kpi titulo="Hoje" icone="☀️" valor={reais(dia.total)} detalhe={item.precoFicha > 0 ? `≈ ${inteiro(dia.total / item.precoFicha)} fichas` : "faturamento do dia"} />
                <Kpi titulo="No período" icone="📅" valor={reais(item.periodo?.total)} detalhe={`≈ ${inteiro(item.periodo?.fichasAprox)} fichas`} />
                <Kpi titulo="Este mês" icone="🗓️" valor={reais(ag.mes?.total)} detalhe={`Ano: ${reais(ag.ano?.total)}`} />
                <Kpi titulo="Ano passado" icone="⏮️" valor={reais(ag.anoPassado?.total)} detalhe="fechamento da placa" />
              </div>

              <div className="rounded-xl border p-4 border-gray-200">
                <div className="mb-2 flex items-center justify-between text-sm font-semibold text-gray-700">
                  <span>Como entrou o dinheiro hoje</span>
                  <span>{reais(dia.total)}</span>
                </div>
                <div className="flex h-4 overflow-hidden rounded-full bg-gray-100">
                  <div style={{ width: `${pctCartao}%`, background: COR_CARTAO }} className="transition-all duration-700" />
                  <div style={{ width: `${dia.total > 0 ? 100 - pctCartao : 0}%`, background: COR_DINHEIRO }} className="border-l-2 border-white transition-all duration-700" />
                </div>
                <div className="mt-2 flex justify-between text-sm text-gray-600">
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: COR_CARTAO }} /> Cartão/Pix {reais(dia.cartaoPix)}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: COR_DINHEIRO }} /> Dinheiro {reais(dia.dinheiro)}
                  </span>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="rounded-xl border p-4 border-gray-200">
                  <Tanque nivel={item.estado?.hopperNivelPercentual} />
                  <dl className="mt-3 space-y-1 text-sm">
                    <div className="flex justify-between"><dt className="text-gray-500">Contador de fichas da placa</dt><dd className="font-semibold">{inteiro(item.estado?.fichasLiberadasContador)}</dd></div>
                    <div className="flex justify-between"><dt className="text-gray-500">Fichas no mês passado</dt><dd className="font-semibold">{inteiro(ag.fichasUltimoMes)}</dd></div>
                    <div className="flex justify-between"><dt className="text-gray-500">Preço da ficha</dt><dd className="font-semibold">{reais(item.precoFicha, true)}</dd></div>
                  </dl>
                </div>
                <div className="rounded-xl border p-4 border-gray-200">
                  <div className="mb-2 text-sm font-semibold text-gray-700">Crédito remoto</div>
                  <dl className="space-y-1 text-sm">
                    <div className="flex justify-between"><dt className="text-gray-500">Neste mês</dt><dd className="font-semibold">{reais(ag.credito?.mes)}</dd></div>
                    <div className="flex justify-between"><dt className="text-gray-500">Mês passado</dt><dd className="font-semibold">{reais(ag.credito?.ultimoMes)}</dd></div>
                    <div className="flex justify-between"><dt className="text-gray-500">Última leitura</dt><dd className="font-semibold">{ag.atualizadoEm ? new Date(ag.atualizadoEm).toLocaleString("pt-BR") : "—"}</dd></div>
                  </dl>
                </div>
              </div>

              <div className="rounded-xl bg-gray-50 p-4 text-xs text-gray-600">
                <div className="mb-1 font-semibold text-gray-700">De onde vem o valor do período</div>
                {(item.periodo?.partes || []).map((p) => (
                  <div key={p.mes} className="flex justify-between">
                    <span>
                      {MESES[Number(p.mes.slice(5, 7)) - 1]}/{p.mes.slice(0, 4)}:{" "}
                      {p.fonte === "mes" ? "fechamento do mês na trocadora (exato)" : "soma dos dias gravados pelo sistema"}
                    </span>
                    <span className="font-semibold">{reais(p.total)}</span>
                  </div>
                ))}
                {item.periodo?.diasSemLeitura > 0 && (
                  <p className="mt-2 text-amber-700">
                    ⚠️ {item.periodo.diasSemLeitura} dia(s) do período sem leitura guardada (antes do sistema começar a gravar). Para meses inteiros o valor é exato.
                  </p>
                )}
              </div>

              {podeReiniciar && (
                <div className="rounded-xl border border-red-100 bg-red-50/50 p-4">
                  <div className="mb-2 text-sm font-semibold text-gray-800">Ações na trocadora</div>
                  <BotoesAcao item={item} aoReiniciar={aoReiniciar} />
                </div>
              )}
            </>
          )}

          {aba === "dias" && (
            <div>
              <p className="mb-2 text-sm text-gray-500">
                {dataBr(periodo.inicio)} a {dataBr(periodo.fim)} · {dias.length} dia(s) com leitura
              </p>
              {dias.length ? <GraficoEmpilhado dados={dias} xKey="dia" /> : <p className="text-sm text-gray-500">Sem dias gravados no período.</p>}
              {dias.length > 0 && (
                <div className="mt-4 max-h-72 overflow-y-auto rounded-xl border border-gray-200">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-gray-50 text-left text-xs uppercase text-gray-500">
                      <tr><th className="px-3 py-2">Dia</th><th className="px-3 py-2 text-right">Cartão/Pix</th><th className="px-3 py-2 text-right">Dinheiro</th><th className="px-3 py-2 text-right">Total</th><th className="px-3 py-2 text-right">≈ Fichas</th></tr>
                    </thead>
                    <tbody>
                      {[...dias].reverse().map((d) => (
                        <tr key={d.data} className="border-t border-gray-200">
                          <td className="px-3 py-1.5">{dataBr(d.data)}</td>
                          <td className="px-3 py-1.5 text-right">{reais(d.cartaoPix)}</td>
                          <td className="px-3 py-1.5 text-right">{reais(d.dinheiro)}</td>
                          <td className="px-3 py-1.5 text-right font-semibold">{reais(d.total)}</td>
                          <td className="px-3 py-1.5 text-right">{inteiro(d.fichasAprox)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {aba === "meses" && (
            <div>
              <p className="mb-2 text-sm text-gray-500">Faturamento de cada mês de {periodo.hoje.slice(0, 4)}, direto da trocadora (o mês atual vai até agora).</p>
              <GraficoEmpilhado dados={meses} xKey="mes" />
              <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-xl border p-3 border-gray-200"><div className="text-gray-500">Ano até agora</div><div className="text-xl font-bold">{reais(ag.ano?.total)}</div></div>
                <div className="rounded-xl border p-3 border-gray-200"><div className="text-gray-500">Ano passado inteiro</div><div className="text-xl font-bold">{reais(ag.anoPassado?.total)}</div></div>
              </div>
            </div>
          )}

          {aba === "vendas" && (
            <div>
              {!vendas && (
                <div className="rounded-xl border border-dashed p-6 text-center border-gray-200">
                  <p className="mb-3 text-sm text-gray-600">Pede à trocadora a lista das últimas vendas (como no app do Blynk, em Fat › Últimas Vendas). Leva alguns segundos.</p>
                  <button type="button" className="btn-primary" onClick={buscarVendas} disabled={carregandoVendas}>
                    {carregandoVendas ? "Lendo a trocadora..." : "🧾 Buscar últimas vendas"}
                  </button>
                  {erroVendas && <p className="mt-3 text-sm text-red-600">{erroVendas}</p>}
                </div>
              )}
              {vendas && <UltimasVendas dados={vendas} aoAtualizar={buscarVendas} carregando={carregandoVendas} />}
            </div>
          )}

          {aba === "pacotes" && (
            <div className="grid gap-3 sm:grid-cols-2">
              {(item.pacotes || []).map((p) => (
                <div key={p.preco} className="rounded-xl border p-4 border-gray-200">
                  <div className="text-2xl font-extrabold">{reais(p.preco)}</div>
                  <div className="text-sm text-gray-600">{p.fichas} fichas · {reais(p.preco / Math.max(1, p.fichas), true)} por ficha</div>
                  <div className="mt-1 font-mono text-xs text-gray-400">{p.texto}</div>
                </div>
              ))}
              {!item.pacotes?.length && <p className="text-sm text-gray-500">A trocadora não informou pacotes.</p>}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

function UltimasVendas({ dados, aoAtualizar, carregando }) {
  const vendas = dados.vendas || [];
  const total = vendas.reduce((s, v) => s + v.valor, 0);
  const fichas = vendas.reduce((s, v) => s + (v.fichas || 0), 0);
  const corTipo = { PIX: "bg-teal-100 text-teal-800", DEB: "bg-sky-100 text-sky-800", CRE: "bg-indigo-100 text-indigo-800" };
  const nomeTipo = { PIX: "Pix", DEB: "Débito", CRE: "Crédito" };
  if (dados.offline) return <p className="text-sm text-red-600">A trocadora está offline: não dá para pedir as vendas agora.</p>;
  return (
    <div>
      <div className="mb-3 grid grid-cols-3 gap-3">
        <Kpi titulo="Vendas" icone="🧾" valor={vendas.length} />
        <Kpi titulo="Somam" icone="💰" valor={reais(total)} detalhe={`ticket médio ${reais(vendas.length ? total / vendas.length : 0, true)}`} />
        <Kpi titulo="Fichas" icone="🪙" valor={inteiro(fichas)} />
      </div>
      <div className="overflow-hidden rounded-xl border border-gray-200">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
            <tr><th className="px-3 py-2">Quando</th><th className="px-3 py-2">Meio</th><th className="px-3 py-2 text-right">Valor</th><th className="px-3 py-2 text-right">Fichas</th><th className="px-3 py-2 text-right">Final</th></tr>
          </thead>
          <tbody>
            {vendas.map((v, i) => (
              <tr key={`${v.quando}-${i}`} className="border-t border-gray-200">
                <td className="px-3 py-1.5 tabular-nums">{v.dia} {v.hora}</td>
                <td className="px-3 py-1.5"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${corTipo[v.tipo] || "bg-gray-100"}`}>{nomeTipo[v.tipo] || v.tipo}</span></td>
                <td className="px-3 py-1.5 text-right font-semibold">{reais(v.valor, true)}</td>
                <td className="px-3 py-1.5 text-right">{v.fichas}</td>
                <td className="px-3 py-1.5 text-right font-mono text-xs text-gray-500">**{v.final}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!vendas.length && <p className="p-4 text-sm text-gray-500">A trocadora não mandou vendas.</p>}
      </div>
      <button type="button" className="btn-secondary mt-3" onClick={aoAtualizar} disabled={carregando}>
        {carregando ? "Lendo..." : "⟳ Ler de novo"}
      </button>
    </div>
  );
}

function BotoesAcao({ item, aoReiniciar, compacto = false }) {
  const offline = item.trocadora?.status && item.trocadora.status !== "ONLINE";
  const ocupado = item.reinicio?.emAndamento;
  return (
    <div className={`grid grid-cols-3 gap-2 ${compacto ? "" : "max-w-md"}`}>
      {Object.entries(ALVOS).map(([alvo, a]) => (
        <button
          key={alvo}
          type="button"
          disabled={offline || ocupado || Boolean(item.erro)}
          onClick={(e) => {
            e.stopPropagation();
            aoReiniciar(item, alvo);
          }}
          title={offline ? "Trocadora offline" : a.nome}
          className="flex flex-col items-center gap-0.5 rounded-xl border border-gray-200 bg-white px-2 py-2 text-xs font-semibold text-gray-700 shadow-sm transition hover:-translate-y-0.5 hover:border-red-300 hover:text-red-700 hover:shadow disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
        >
          <span className="text-lg leading-none">{a.icone}</span>
          {a.curto}
        </button>
      ))}
    </div>
  );
}

// ------------------------------------------------------------ reiniciar
function JanelaReinicio({ pedido, simulado, onFechar, aoTerminar }) {
  const { item, alvo } = pedido;
  const a = ALVOS[alvo];
  const [etapa, setEtapa] = useState("confirmar");
  const [motivo, setMotivo] = useState("");
  const [certeza, setCerteza] = useState(false);
  const [erro, setErro] = useState("");
  const [estado, setEstado] = useState(null);
  const [agora, setAgora] = useState(() => Date.now());

  useEffect(() => {
    if (etapa !== "acompanhando") return undefined;
    const relogio = setInterval(() => setAgora(Date.now()), 1000);
    const consulta = setInterval(async () => {
      try {
        const { data } = await api.get(`/blynk/maquinas/${item.id}/reinicio`);
        if (data) setEstado(data);
        if (data && !data.emAndamento) {
          clearInterval(consulta);
          setEtapa("fim");
          aoTerminar();
        }
      } catch {
        // tenta de novo no próximo ciclo
      }
    }, 1500);
    return () => {
      clearInterval(relogio);
      clearInterval(consulta);
    };
  }, [etapa, item.id, aoTerminar]);

  const enviar = async () => {
    setErro("");
    try {
      const { data } = await api.post(`/blynk/maquinas/${item.id}/reiniciar`, { alvo, motivo, confirmado: true });
      setEstado(data);
      setEtapa("acompanhando");
    } catch (e) {
      setErro(mensagemErro(e, "Não foi possível reiniciar."));
    }
  };

  const linha = estado?.linhaDoTempo || [];
  const lcdAgora = linha[linha.length - 1]?.lcd || "Enviando comando...";
  const segundos = estado?.inicio ? Math.round(((estado.fim ? new Date(estado.fim).getTime() : agora) - new Date(estado.inicio).getTime()) / 1000) : 0;
  const deuCerto = etapa === "fim" && !estado?.erro && estado?.resultado?.voltouPronta;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <button type="button" aria-label="Fechar" className="absolute inset-0 bg-black/60" onClick={etapa === "acompanhando" ? undefined : onFechar} />
      <div className="relative w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-red-600">Ação na máquina de verdade</div>
        <h3 className="text-2xl font-extrabold text-gray-900">
          {a.icone} {a.nome}
        </h3>
        <p className="text-sm text-gray-500">{item.loja.nome}</p>
        <LigacaoBlynk t={item} />

        {simulado && (
          <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">
            🧪 Modo simulado: nada é enviado para nenhuma trocadora real.
          </div>
        )}

        {etapa === "confirmar" && (
          <div className="mt-4 space-y-4">
            <p className="text-sm text-gray-700">{a.explica}</p>
            <div>
              <label className="mb-1 block text-sm font-semibold text-gray-700">Motivo (fica no histórico)</label>
              <textarea className="input-field" rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: não está soltando ficha" maxLength={500} />
            </div>
            <label className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
              <input type="checkbox" className="mt-0.5" checked={certeza} onChange={(e) => setCerteza(e.target.checked)} />
              <span>
                Confirmo que quero <b>{a.nome.toLowerCase()}</b> da trocadora <b>{item.maquina?.codigo}</b> ({item.trocadora?.nome}) da loja <b>{item.loja.nome}</b> agora.
              </span>
            </label>
            {erro && <p className="text-sm text-red-600">{erro}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={onFechar}>Cancelar</button>
              <button type="button" className="btn-danger disabled:cursor-not-allowed disabled:opacity-50" disabled={!certeza} onClick={enviar}>
                {a.icone} {a.nome}
              </button>
            </div>
          </div>
        )}

        {etapa !== "confirmar" && (
          <div className="mt-4 space-y-4">
            <Lcd texto={lcdAgora} grande />
            <div className="flex items-center justify-between text-sm">
              <span className="flex items-center gap-2 font-semibold text-gray-700">
                {etapa === "acompanhando" ? (
                  <>
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-gray-300 border-t-red-600" /> Acompanhando o display...
                  </>
                ) : deuCerto ? (
                  <span className="text-emerald-700">✅ Voltou PRONTA</span>
                ) : (
                  <span className="text-amber-700">⚠️ {estado?.erro || "Terminou sem voltar a PRONTA. Confira a trocadora."}</span>
                )}
              </span>
              <span className="tabular-nums text-gray-500">{Math.floor(segundos / 60)}:{String(segundos % 60).padStart(2, "0")}</span>
            </div>
            <div className="max-h-56 overflow-y-auto">
            <ol className="relative ml-2 space-y-2 border-l-2 border-gray-200 pl-4">
              {linha.map((l, i) => (
                <li key={`${l.em}-${i}`} className="relative text-sm">
                  <span className={`absolute -left-[23px] top-1 h-3 w-3 rounded-full border-2 border-white ${i === linha.length - 1 && etapa === "acompanhando" ? "animate-pulse bg-red-500" : "bg-gray-400"}`} />
                  <span className="font-mono text-gray-800">{l.lcd}</span>
                  <span className="ml-2 text-xs text-gray-400">{horaBr(l.em)}</span>
                </li>
              ))}
            </ol>
            </div>
            {etapa === "acompanhando" && <p className="text-xs text-gray-500">O reinício geral pode levar até 5 minutos. Pode fechar a janela: ele continua.</p>}
            <div className="flex justify-end">
              <button type="button" className="btn-secondary" onClick={onFechar}>
                {etapa === "acompanhando" ? "Continuar em segundo plano" : "Fechar"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ modo TV
function ModoTv({ dados, resumo, ranking, onSair }) {
  const [hora, setHora] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setHora(new Date()), 1000);
    const tecla = (e) => e.key === "Escape" && onSair();
    window.addEventListener("keydown", tecla);
    document.documentElement.requestFullscreen?.().catch(() => {});
    return () => {
      clearInterval(t);
      window.removeEventListener("keydown", tecla);
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, [onSair]);
  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-neutral-950 p-6 text-white md:p-10">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(220,38,38,.25),transparent_60%)]" />
      <div className="relative mx-auto max-w-7xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/LogoMicoLeao.png" alt="" className="h-14 w-14 object-contain" onError={(e) => (e.currentTarget.style.display = "none")} />
            <div>
              <div className="text-sm uppercase tracking-[.3em] text-white/50">Trocadoras ao vivo</div>
              <div className="text-2xl font-bold">Mico Leão · Blynk</div>
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono text-4xl font-bold tabular-nums">{hora.toLocaleTimeString("pt-BR")}</div>
            <button type="button" onClick={onSair} className="text-xs text-white/50 hover:text-white">Sair (Esc)</button>
          </div>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          <div className="md:col-span-2">
            <div className="flex items-center gap-2 text-white/60">
              <span className="relative flex h-3 w-3"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" /><span className="relative inline-flex h-3 w-3 rounded-full bg-red-500" /></span>
              Faturamento de hoje
            </div>
            <div className="mt-2 text-7xl font-black tracking-tight tabular-nums md:text-8xl">
              <NumeroAnimado valor={resumo.hoje} duracao={1600} />
            </div>
          </div>
          <div className="space-y-4">
            <div className="rounded-2xl bg-white/5 p-5"><div className="text-white/60">Este mês</div><div className="text-4xl font-bold tabular-nums"><NumeroAnimado valor={resumo.mes} /></div></div>
            <div className="rounded-2xl bg-white/5 p-5"><div className="text-white/60">Projeção do mês</div><div className="text-4xl font-bold tabular-nums"><NumeroAnimado valor={resumo.projecao} /></div></div>
          </div>
        </div>

        <div className="mt-10 grid gap-8 md:grid-cols-2">
          <div>
            <div className="mb-3 text-lg font-bold">🏁 Corrida de hoje</div>
            <Corrida itens={ranking} escuro />
          </div>
          <div>
            <div className="mb-3 text-lg font-bold">📟 Trocadoras</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {dados.trocadoras.map((t) => {
                const s = situacao(t);
                return (
                  <div key={t.id} className="rounded-xl bg-white/5 p-3">
                    <div className="mb-1.5 flex items-center justify-between text-sm">
                      <span className="truncate font-semibold">{nomeTrocadora(t)}</span>
                      <span className="flex items-center gap-1.5 text-xs text-white/70"><span className={`h-2.5 w-2.5 rounded-full ${s.ponto} ${s.chave === "pronta" ? "animate-pulse" : ""}`} />{s.nome}</span>
                    </div>
                    <Lcd texto={t.estado?.lcd} />
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ página
export function Blynk() {
  const { usuario, isAdmin } = useAuth();
  const podeReiniciar = pode(usuario, "blynk.reiniciar", isAdmin());
  const podeVincular = pode(usuario, "blynk.vincular", isAdmin());

  const [filtros, setFiltros] = useState(() => {
    const h = hojeSP();
    return { shoppingId: "", lojaId: "", inicio: `${h.slice(0, 8)}01`, fim: h, atalho: "esteMes" };
  });
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState("");
  const [aoVivo, setAoVivo] = useState(true);
  const [proxima, setProxima] = useState(30);
  const [abertoId, setAbertoId] = useState(null);
  const [pedidoReinicio, setPedidoReinicio] = useState(null);
  const [tv, setTv] = useState(false);
  const [rankingPor, setRankingPor] = useState("hoje");
  const [maisAberto, setMaisAberto] = useState(false);
  const [vinculoAberto, setVinculoAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const pedidoAtual = useRef(0);

  const carregar = useCallback(
    async (silencioso = false) => {
      const id = ++pedidoAtual.current;
      if (silencioso) setAtualizando(true);
      else setCarregando(true);
      try {
        const params = { inicio: filtros.inicio, fim: filtros.fim };
        if (filtros.shoppingId) params.shoppingId = filtros.shoppingId;
        if (filtros.lojaId) params.lojaId = filtros.lojaId;
        const { data } = await api.get("/blynk/painel", { params });
        if (id !== pedidoAtual.current) return;
        setDados(data);
        setErro("");
      } catch (e) {
        if (id === pedidoAtual.current) setErro(mensagemErro(e, "Não foi possível ler o Blynk."));
      } finally {
        if (id === pedidoAtual.current) {
          setCarregando(false);
          setAtualizando(false);
          setProxima(30);
        }
      }
    },
    [filtros],
  );

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Ao vivo: atualiza a cada 30 s (só com a aba visível)
  useEffect(() => {
    if (!aoVivo) return undefined;
    const t = setInterval(() => {
      if (document.hidden) return;
      setProxima((s) => {
        if (s <= 1) {
          carregar(true);
          return 30;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [aoVivo, carregar]);

  const aplicarAtalho = (atalho) => {
    const [inicio, fim] = atalho.datas(hojeSP());
    setFiltros((f) => ({ ...f, inicio, fim, atalho: atalho.id }));
  };

  const trocadoras = useMemo(() => dados?.trocadoras || [], [dados]);
  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return termo ? trocadoras.filter((t) => `${t.loja.nome} ${t.loja.shopping?.nome || ""} ${t.maquina?.codigo || ""} ${t.trocadora?.nome || ""}`.toLowerCase().includes(termo)) : trocadoras;
  }, [trocadoras, busca]);

  const resumo = useMemo(() => {
    const soma = (fn) => trocadoras.reduce((s, t) => s + Number(fn(t) || 0), 0);
    const hoje = dados?.periodo?.hoje || hojeSP();
    const [a, m, d] = hoje.split("-").map(Number);
    const diasMes = new Date(Date.UTC(a, m, 0)).getUTCDate();
    const agora = new Date();
    const horaSP = Number(new Intl.DateTimeFormat("en-GB", { timeZone: FUSO, hour: "2-digit", hour12: false }).format(agora));
    const fracao = Math.max(0.02, (d - 1 + horaSP / 24) / diasMes);
    const mes = soma((t) => t.agora?.mes?.total);
    const mesPassado = m > 1 ? soma((t) => t.meses?.[m - 2]?.total) : null;
    const projecao = mes / fracao;
    const online = trocadoras.filter((t) => t.trocadora?.status === "ONLINE").length;
    const prontas = trocadoras.filter((t) => situacao(t).chave === "pronta").length;
    return {
      hoje: soma((t) => t.agora?.dia?.total),
      hojeCartao: soma((t) => t.agora?.dia?.cartaoPix),
      hojeDinheiro: soma((t) => t.agora?.dia?.dinheiro),
      periodo: soma((t) => t.periodo?.total),
      periodoCartao: soma((t) => t.periodo?.cartaoPix),
      periodoDinheiro: soma((t) => t.periodo?.dinheiro),
      fichas: soma((t) => t.periodo?.fichasAprox),
      mes,
      mesPassado,
      projecao,
      ritmo: mesPassado ? ((projecao - mesPassado) / mesPassado) * 100 : null,
      online,
      prontas,
      total: trocadoras.length,
      semLeitura: Math.max(0, ...trocadoras.map((t) => t.periodo?.diasSemLeitura || 0)),
    };
  }, [trocadoras, dados]);

  const ranking = useMemo(
    () =>
      trocadoras
        .map((t) => ({
          id: t.id,
          nome: nomeTrocadora(t),
          valor: Number((rankingPor === "hoje" ? t.agora?.dia?.total : rankingPor === "mes" ? t.agora?.mes?.total : t.periodo?.total) || 0),
        }))
        .sort((x, y) => y.valor - x.valor),
    [trocadoras, rankingPor],
  );
  const rankingHoje = useMemo(
    () => trocadoras.map((t) => ({ id: t.id, nome: nomeTrocadora(t), valor: Number(t.agora?.dia?.total || 0) })).sort((x, y) => y.valor - x.valor),
    [trocadoras],
  );

  const todosOsDias = useMemo(() => trocadoras.flatMap((t) => t.periodo?.dias || []), [trocadoras]);
  const mesesSomados = useMemo(() => {
    const mesAtual = Number((dados?.periodo?.hoje || hojeSP()).slice(5, 7));
    return MESES.slice(0, mesAtual).map((nome, i) => ({
      mes: nome,
      cartaoPix: trocadoras.reduce((s, t) => s + Number(t.meses?.[i]?.cartaoPix || 0), 0),
      dinheiro: trocadoras.reduce((s, t) => s + Number(t.meses?.[i]?.dinheiro || 0), 0),
    }));
  }, [trocadoras, dados]);
  const porShopping = useMemo(() => {
    const m = new Map();
    for (const t of trocadoras) {
      const chave = t.loja.shopping?.nome || "Sem shopping";
      const atual = m.get(chave) || { nome: chave, lojas: 0, hoje: 0, periodo: 0, fichas: 0 };
      atual.lojas += 1;
      atual.hoje += Number(t.agora?.dia?.total || 0);
      atual.periodo += Number(t.periodo?.total || 0);
      atual.fichas += Number(t.periodo?.fichasAprox || 0);
      m.set(chave, atual);
    }
    return [...m.values()].sort((a, b) => b.periodo - a.periodo);
  }, [trocadoras]);

  const aberto = trocadoras.find((t) => t.id === abertoId);
  const opcoes = dados?.opcoes || { shoppings: [], lojas: [] };
  const lojasDoFiltro = opcoes.lojas.filter((l) => !filtros.shoppingId || l.shoppingId === filtros.shoppingId);
  const fecharDetalhes = useCallback(() => setAbertoId(null), []);
  const depoisDoReinicio = useCallback(() => carregar(true), [carregar]);
  const sairDaTv = useCallback(() => setTv(false), []);

  const vincular = async (maquinaId, deviceId) => {
    try {
      await api.put(`/blynk/maquinas/${maquinaId}/trocadora`, { deviceId: deviceId || null });
      carregar(true);
    } catch (e) {
      setErro(mensagemErro(e, "Não foi possível ligar a trocadora."));
    }
  };

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title="Blynk · Trocadoras"
          subtitle="Faturamento, fichas e estado das trocadoras de cada loja, ao vivo"
          icon="⚡"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAoVivo((v) => !v)}
                className={`flex items-center gap-2 rounded-full border px-3 py-2 text-sm font-semibold transition ${aoVivo ? "border-red-200 bg-red-50 text-red-700" : "border-gray-200 bg-white text-gray-600"}`}
                title="Atualiza sozinho a cada 30 segundos"
              >
                <span className="relative flex h-2.5 w-2.5">
                  {aoVivo && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />}
                  <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${aoVivo ? "bg-red-500" : "bg-gray-400"}`} />
                </span>
                {aoVivo ? `Ao vivo · ${proxima}s` : "Pausado"}
              </button>
              <button type="button" className="btn-secondary" onClick={() => carregar(true)} disabled={atualizando}>
                {atualizando ? "Lendo..." : "⟳ Atualizar"}
              </button>
              <button type="button" className="btn-primary" onClick={() => setTv(true)} disabled={!trocadoras.length}>
                📺 Modo TV
              </button>
            </div>
          }
        />

        {dados?.simulado && (
          <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            🧪 <b>Modo simulado.</b> Trocadoras e números de teste; nenhum comando vai para máquina real.
          </div>
        )}

        {/* Filtros */}
        <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap gap-2">
            {ATALHOS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => aplicarAtalho(a)}
                className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${filtros.atalho === a.id ? "bg-neutral-900 text-white shadow" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
              >
                {a.nome}
              </button>
            ))}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-sm">
              <span className="mb-1 block font-semibold text-gray-600">Shopping</span>
              <select className="select-field" value={filtros.shoppingId} onChange={(e) => setFiltros((f) => ({ ...f, shoppingId: e.target.value, lojaId: "" }))}>
                <option value="">Todos os shoppings</option>
                {opcoes.shoppings.map((s) => (
                  <option key={s.id} value={s.id}>{s.nome}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-semibold text-gray-600">Loja</span>
              <select className="select-field" value={filtros.lojaId} onChange={(e) => setFiltros((f) => ({ ...f, lojaId: e.target.value }))}>
                <option value="">Todas as lojas</option>
                {lojasDoFiltro.map((l) => (
                  <option key={l.id} value={l.id}>{l.tipo === "AVULSA" ? "🎯 " : ""}{l.nome}</option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-semibold text-gray-600">De</span>
              <input type="date" className="input-field" value={filtros.inicio} max={filtros.fim} onChange={(e) => e.target.value && setFiltros((f) => ({ ...f, inicio: e.target.value, atalho: "" }))} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-semibold text-gray-600">Até</span>
              <input type="date" className="input-field" value={filtros.fim} min={filtros.inicio} onChange={(e) => e.target.value && setFiltros((f) => ({ ...f, fim: e.target.value, atalho: "" }))} />
            </label>
          </div>
        </div>

        {erro && <div className="alert alert-error mb-4">{erro}</div>}

        {carregando && !dados ? (
          <div className="grid gap-4 md:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl bg-white/70" />
            ))}
          </div>
        ) : dados && !dados.configurado ? (
          <div className="rounded-2xl border border-gray-200 bg-white p-8 text-center shadow-sm">
            <div className="text-5xl">🔌</div>
            <h2 className="mt-3 text-xl font-bold">Falta ligar o Blynk</h2>
            <p className="mx-auto mt-2 max-w-lg text-gray-600">
              Para ler as trocadoras, o servidor precisa do login da conta do Blynk (variáveis <code>BLYNK_EMAIL</code> e <code>BLYNK_PASSWORD</code> no Render). Assim que estiverem lá, esta tela acende sozinha.
            </p>
          </div>
        ) : dados ? (
          <div className={`space-y-6 transition-opacity ${carregando ? "opacity-60" : ""}`}>
            {/* Essencial */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Kpi titulo="Hoje, ao vivo" icone="☀️" destaque valor={<NumeroAnimado valor={resumo.hoje} />} detalhe={`Cartão/Pix ${reais(resumo.hojeCartao)} · Dinheiro ${reais(resumo.hojeDinheiro)}`} />
              <Kpi
                titulo={filtros.inicio === filtros.fim ? `Dia ${dataBr(filtros.inicio)}` : `${dataCurta(filtros.inicio)} a ${dataCurta(filtros.fim)}`}
                icone="📅"
                valor={<NumeroAnimado valor={resumo.periodo} />}
                detalhe={`Cartão/Pix ${reais(resumo.periodoCartao)} · Dinheiro ${reais(resumo.periodoDinheiro)}`}
              />
              <Kpi titulo="Ritmo do mês" icone="🚀" valor={<NumeroAnimado valor={resumo.projecao} />} detalhe={`projeção · até agora ${reais(resumo.mes)}`}>
                {resumo.ritmo !== null && Number.isFinite(resumo.ritmo) && (
                  <div className={`mt-1 text-xs font-bold ${resumo.ritmo >= 0 ? "text-emerald-600" : "text-red-600"}`}>
                    {resumo.ritmo >= 0 ? "▲" : "▼"} {Math.abs(resumo.ritmo).toFixed(1)}% vs mês passado ({reais(resumo.mesPassado)})
                  </div>
                )}
              </Kpi>
              <Kpi titulo="Fichas no período" icone="🪙" valor={<NumeroAnimado valor={resumo.fichas} formato={(v) => `≈ ${inteiro(v)}`} />} detalhe="faturamento ÷ preço da ficha">
                <div className="mt-2 flex items-center gap-2 text-xs text-gray-600">
                  <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" /> {resumo.prontas}/{resumo.total} prontas
                  <span className="inline-flex h-2 w-2 rounded-full bg-red-500" /> {resumo.total - resumo.online} offline
                </div>
              </Kpi>
            </div>

            {/* Corrida */}
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-gray-900">🏁 Corrida das lojas</h2>
                <div className="flex rounded-full bg-gray-100 p-1 text-sm">
                  {[["hoje", "Hoje"], ["periodo", "Período"], ["mes", "Mês"]].map(([id, nome]) => (
                    <button key={id} type="button" onClick={() => setRankingPor(id)} className={`rounded-full px-3 py-1 font-semibold transition ${rankingPor === id ? "bg-white text-gray-900 shadow" : "text-gray-500"}`}>
                      {nome}
                    </button>
                  ))}
                </div>
              </div>
              <Corrida itens={ranking} aoAbrir={setAbertoId} />
            </div>

            {/* Trocadoras */}
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-gray-900">📟 Trocadoras ({visiveis.length})</h2>
                <input className="input-field max-w-xs" placeholder="Buscar loja, shopping, código ou nome no Blynk..." value={busca} onChange={(e) => setBusca(e.target.value)} />
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {visiveis.map((t) => {
                  const s = situacao(t);
                  return (
                    <div
                      key={t.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setAbertoId(t.id)}
                      onKeyDown={(e) => e.key === "Enter" && setAbertoId(t.id)}
                      className="group cursor-pointer rounded-2xl border border-gray-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold uppercase tracking-wide text-gray-400">{t.loja.shopping?.nome || "Sem shopping"}</div>
                          <div className="truncate text-lg font-bold text-gray-900">{nomeTrocadora(t)}</div>
                          <LigacaoBlynk t={t} />
                        </div>
                        <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-semibold ${s.cor} border-gray-200`}>
                          <span className={`h-2 w-2 rounded-full ${s.ponto} ${s.chave === "pronta" ? "animate-pulse" : ""}`} />
                          {s.nome}
                        </span>
                      </div>
                      <div className="mt-3">
                        {t.erro ? <p className="rounded-lg bg-gray-50 p-2 text-xs text-gray-600">{t.erro}</p> : <Lcd texto={t.estado?.lcd} />}
                      </div>
                      {!t.erro && (
                        <div className="mt-3 flex items-end justify-between gap-2">
                          <div>
                            <div className="text-xs text-gray-500">Hoje</div>
                            <div className="text-2xl font-extrabold tabular-nums text-gray-900"><NumeroAnimado valor={t.agora?.dia?.total} /></div>
                            <div className="text-xs text-gray-500">período {reais(t.periodo?.total)}</div>
                          </div>
                          <Tanque nivel={t.estado?.hopperNivelPercentual} />
                        </div>
                      )}
                      <div className="mt-3 flex items-center justify-between gap-2 border-t pt-3 border-gray-200">
                        {podeReiniciar ? <BotoesAcao item={t} aoReiniciar={(item, alvo) => setPedidoReinicio({ item, alvo })} compacto /> : <span />}
                        <span className="whitespace-nowrap text-xs font-semibold text-gray-400 group-hover:text-red-600">Detalhes ›</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              {!visiveis.length && (
                <div className="rounded-2xl border border-dashed bg-white/70 p-8 text-center text-gray-500 border-gray-200">Nenhuma trocadora no filtro.</div>
              )}
            </div>

            {/* Mais análises (sob demanda) */}
            <div className="rounded-2xl border border-gray-200 bg-white shadow-sm">
              <button type="button" onClick={() => setMaisAberto((v) => !v)} className="flex w-full items-center justify-between px-5 py-4 text-left">
                <span className="text-lg font-bold text-gray-900">📊 Mais análises</span>
                <span className="text-sm text-gray-500">{maisAberto ? "Fechar ▴" : "Calendário de calor, meses e por shopping ▾"}</span>
              </button>
              {maisAberto && (
                <div className="space-y-8 border-t px-5 py-5 border-gray-200">
                  <section>
                    <h3 className="mb-1 font-bold text-gray-800">🔥 Calendário de calor do período</h3>
                    <p className="mb-3 text-xs text-gray-500">Soma das trocadoras do filtro, dia a dia. Mais escuro = vendeu mais.</p>
                    <CalendarioCalor dias={todosOsDias} inicio={filtros.inicio} fim={filtros.fim} />
                    {resumo.semLeitura > 0 && <p className="mt-2 text-xs text-amber-700">Dias em cinza: sem leitura guardada (o sistema grava a partir do dia em que a tela foi ligada).</p>}
                  </section>
                  <section>
                    <h3 className="mb-3 font-bold text-gray-800">🗓️ Meses do ano (todas as trocadoras do filtro)</h3>
                    <GraficoEmpilhado dados={mesesSomados} xKey="mes" altura={280} />
                  </section>
                  <section>
                    <h3 className="mb-3 font-bold text-gray-800">🏬 Por shopping</h3>
                    <div className="overflow-x-auto rounded-xl border border-gray-200">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
                          <tr><th className="px-3 py-2">Shopping</th><th className="px-3 py-2 text-right">Trocadoras</th><th className="px-3 py-2 text-right">Hoje</th><th className="px-3 py-2 text-right">Período</th><th className="px-3 py-2 text-right">≈ Fichas</th></tr>
                        </thead>
                        <tbody>
                          {porShopping.map((s) => (
                            <tr key={s.nome} className="border-t border-gray-200">
                              <td className="px-3 py-2 font-medium">{s.nome}</td>
                              <td className="px-3 py-2 text-right">{s.lojas}</td>
                              <td className="px-3 py-2 text-right">{reais(s.hoje)}</td>
                              <td className="px-3 py-2 text-right font-semibold">{reais(s.periodo)}</td>
                              <td className="px-3 py-2 text-right">{inteiro(s.fichas)}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="border-t-2 bg-gray-50 font-bold border-gray-200">
                          <tr>
                            <td className="px-3 py-2">Total</td>
                            <td className="px-3 py-2 text-right">{resumo.total}</td>
                            <td className="px-3 py-2 text-right">{reais(resumo.hoje)}</td>
                            <td className="px-3 py-2 text-right">{reais(resumo.periodo)}</td>
                            <td className="px-3 py-2 text-right">{inteiro(resumo.fichas)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </section>
                </div>
              )}
            </div>

            {/* Ligar trocadora do Blynk ↔ máquina trocadora do sistema */}
            {(dados.maquinasSemTrocadora?.length > 0 || dados.dispositivosSemMaquina?.length > 0) && (
              <div className="rounded-2xl border border-amber-200 bg-white shadow-sm">
                <button type="button" onClick={() => setVinculoAberto((v) => !v)} className="flex w-full items-center justify-between gap-2 px-5 py-4 text-left">
                  <span className="font-bold text-gray-900">
                    🔗 Trocadoras do sistema sem Blynk ({dados.maquinasSemTrocadora.length}) · do Blynk sem máquina ({dados.dispositivosSemMaquina.length})
                  </span>
                  <span className="whitespace-nowrap text-sm text-gray-500">{vinculoAberto ? "Fechar ▴" : "Ligar ▾"}</span>
                </button>
                {vinculoAberto && (
                  <div className="space-y-2 border-t border-gray-200 px-5 py-4">
                    <p className="text-xs text-gray-500">
                      Cada máquina trocadora do sistema (categoria Trocadora, cadastrada na loja) fica ligada a uma trocadora do Blynk. O sistema liga sozinho quando o nome deixa claro. Quando não dá (ex.: duas lojas no mesmo shopping), escolha aqui.
                    </p>
                    {dados.maquinasSemTrocadora.map((m) => (
                      <div key={m.maquina.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2">
                        <span className="text-sm">
                          <b>Trocadora {m.maquina.codigo}</b> · {m.loja.nome} <span className="text-xs text-gray-400">{m.loja.shopping?.nome}</span>
                        </span>
                        {podeVincular ? (
                          <select className="select-field max-w-xs" defaultValue="" onChange={(e) => e.target.value && vincular(m.maquina.id, e.target.value)}>
                            <option value="">Escolher no Blynk...</option>
                            {dados.dispositivosSemMaquina.map((d) => (
                              <option key={d.id} value={d.id}>{d.nome} ({d.status})</option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs text-gray-400">sem trocadora do Blynk</span>
                        )}
                      </div>
                    ))}
                    {dados.dispositivosSemMaquina.length > 0 && (
                      <p className="pt-1 text-xs text-gray-500">
                        No Blynk e sem máquina no sistema: {dados.dispositivosSemMaquina.map((d) => d.nome).join(", ")}
                        {dados.maquinasSemTrocadora.length === 0 && " (cadastre a máquina como Trocadora na loja para aparecer aqui)"}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            <p className="text-center text-xs text-gray-400">
              Lido do Blynk às {dados.lidoEm ? horaBr(dados.lidoEm) : "—"} · o sistema guarda o fechamento de cada dia a cada 20 minutos
            </p>
          </div>
        ) : null}
      </main>
      <Footer />

      {aberto && dados && (
        <PainelDetalhes
          item={aberto}
          periodo={dados.periodo}
          onFechar={fecharDetalhes}
          podeReiniciar={podeReiniciar}
          aoReiniciar={(item, alvo) => setPedidoReinicio({ item, alvo })}
          podeVincular={podeVincular}
          dispositivos={dados.dispositivos}
          aoLigar={vincular}
        />
      )}
      {pedidoReinicio && (
        <JanelaReinicio pedido={pedidoReinicio} simulado={dados?.simulado} onFechar={() => setPedidoReinicio(null)} aoTerminar={depoisDoReinicio} />
      )}
      {tv && dados && <ModoTv dados={dados} resumo={resumo} ranking={rankingHoje} onSair={sairDaTv} />}
    </div>
  );
}

export default Blynk;
