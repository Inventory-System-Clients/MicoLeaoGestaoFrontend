import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { rotuloMaquina } from "../utils/maquinas";
import { useSearchParams } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageHeader } from "../components/UIComponents";
import { SelectBusca } from "../components/SelectBusca";
import { useAuth } from "../contexts/AuthContext";
import { pode } from "../utils/perfis";

// Tela Vending Pago (Operacional > Vending Pago): os terminais do VendTEF,
// com status, última venda e faturamento por dia, ligados às máquinas que
// geram dinheiro. O sistema não entra no portal da VendPago: os dados chegam
// pelo atalho "Trazer para o Mico Leão" (favorito do navegador) que a pessoa
// clica estando logada no VendTEF. O atalho abre esta tela com ?receber=1 e
// manda os dados por postMessage; só aceitamos mensagens vindas do VendTEF.

const ORIGENS_VENDTEF = ["https://www.portalvendtef.com.br", "https://portalvendtef.com.br"];
const COR_CARTAO = "#257de0";
const COR_PIX = "#16a34a";
const COR_DINHEIRO = "#f47230";

const STATUS = {
  operating: { nome: "Operando", cor: "bg-emerald-100 text-emerald-800 border-emerald-200", ponto: "bg-emerald-500", dica: "comunicou há menos de 1h" },
  attention: { nome: "Atenção", cor: "bg-amber-100 text-amber-800 border-amber-200", ponto: "bg-amber-500", dica: "sem comunicar de 1h a 1 dia" },
  critical: { nome: "Crítico", cor: "bg-red-100 text-red-800 border-red-200", ponto: "bg-red-500", dica: "sem comunicar há mais de 1 dia" },
  notOperating: { nome: "Não operando", cor: "bg-gray-100 text-gray-700 border-gray-200", ponto: "bg-gray-400", dica: "sem provisão" },
};

const reais = (centavos) =>
  (Number(centavos || 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const reaisCurto = (centavos) => {
  const v = Number(centavos || 0) / 100;
  return v >= 1000 ? `R$ ${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil` : reais(centavos);
};
const quandoFoi = (data) => {
  if (!data) return "—";
  const min = Math.round((Date.now() - new Date(data).getTime()) / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return `há ${d} dia${d > 1 ? "s" : ""}`;
};
const dataHora = (data) =>
  data
    ? new Date(data).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })
    : "—";
const nomeMes = (mes) => {
  if (!mes) return "";
  const [a, m] = mes.split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, 15)).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });
};

// Código do atalho: roda no VendTEF, com o login da própria pessoa
const codigoDoAtalho = (origem) => {
  const corpo = `(async()=>{const M=${JSON.stringify(origem)};
if(!/portalvendtef\\.com\\.br$/.test(location.hostname)){alert("Abra o VendTEF (portalvendtef.com.br), entre com seu login e clique no atalho de novo.");return;}
const w=window.open(M+"/vending-pago?receber=1","micoleao_vendpago");
if(!w){alert("O navegador bloqueou a janela. Libere pop-ups para o VendTEF e clique de novo.");return;}
const a=document.createElement("div");a.style.cssText="position:fixed;top:12px;right:12px;z-index:2147483647;background:#065f46;color:#fff;padding:12px 16px;border-radius:12px;font:600 14px system-ui,sans-serif;box-shadow:0 4px 16px #0004;max-width:320px";document.body.appendChild(a);
let pronto=false,ultimo=null,D=null,enviado=false;
const manda=x=>{try{w.postMessage(x,M)}catch(e){}};
const msg=(t,erro)=>{a.textContent="Mico Leão: "+t;if(erro)a.style.background="#b91c1c";ultimo={tipo:erro?"vendpago-erro":"vendpago-progresso",texto:t};if(pronto)manda(ultimo);};
const tenta=()=>{if(pronto&&D&&!enviado){enviado=true;manda(D);}};
addEventListener("message",e=>{if(e.origin!==M||!e.data)return;if(e.data.tipo==="vendpago-pronto"){pronto=true;if(ultimo)manda(ultimo);tenta();}if(e.data.tipo==="vendpago-recebido"){a.style.background="#065f46";a.textContent="Mico Leão: pronto! Veja a aba do Mico Leão.";setTimeout(()=>a.remove(),6000);}});
const ping=setInterval(()=>{if(pronto||enviado)clearInterval(ping);else manda({tipo:"vendpago-ping"});},700);
setTimeout(()=>{clearInterval(ping);if(!pronto)msg("a aba do Mico Leão não respondeu. Veja se ela abriu e se você está logado no Mico Leão, e clique no atalho de novo.",true);},60000);
const CAIU="seu login no VendTEF caiu. Entre de novo no portal e clique no atalho outra vez.";
const ERRO=(etapa,det)=>new Error("não consegui ler "+etapa+" do VendTEF ("+det+"). Tire um print deste aviso e mande para quem cuida do Mico Leão.");
const viaXhr=u=>new Promise((ok,nok)=>{const x=new XMLHttpRequest();x.open("GET",u);x.setRequestHeader("X-Requested-With","XMLHttpRequest");x.setRequestHeader("Accept","application/json, text/javascript, */*");x.onload=()=>ok({status:x.status,url:x.responseURL,texto:x.responseText});x.onerror=()=>nok(new Error("XHR status "+x.status));x.send();});
const j=async(u,etapa)=>{let status,url,texto;try{const f=await fetch(u,{credentials:"same-origin",headers:{"X-Requested-With":"XMLHttpRequest","Accept":"application/json, text/javascript, */*"}});status=f.status;url=f.url;texto=await f.text();}catch(e1){try{const x=await viaXhr(u);status=x.status;url=x.url;texto=x.texto;}catch(e2){throw ERRO(etapa,"fetch: "+e1.name+" "+e1.message+" / "+e2.message);}}let x=null;try{x=JSON.parse(texto);}catch(e){}if(!x){if(/auth.login|login.index/i.test(url||"")||/type=.password|name=.password/i.test(texto||""))throw new Error(CAIU);throw ERRO(etapa,"status "+status+", a resposta não veio em JSON");}if(x.success===false)throw ERRO(etapa,"o portal recusou, status "+status);return x;};
try{msg("lendo terminais...");
const l=await j("/resumo-terminais/listar?format=json&status=operating%2Cattention%2Ccritical%2CnotOperating&page=1&pageSize=500","a lista de terminais");
const it=(l.data&&l.data.items)||[];const T=[];
for(let i=0;i<it.length;i++){msg("terminal "+(i+1)+" de "+it.length+"...");try{const d=await j("/resumo-terminais/detalhe?format=json&tid="+it[i].tid,"o terminal");T.push(Object.assign({},it[i],d.data||{}));}catch(e){T.push(it[i]);}await new Promise(r=>setTimeout(r,250));}
const F=[];const h=new Date();for(const k of [1,0]){const d=new Date(h.getFullYear(),h.getMonth()-k,1);const m=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0");msg("faturamento de "+m+"...");const f=await j("/relatoriogeral/relatorioFaturamentoDiarioPorTerminalGeral/format/json/mes/"+m,"o faturamento de "+m);F.push({mes:m,vendas:f.vendas||[]});}
D={tipo:"vendpago-dados",terminais:T,faturamento:F};msg(pronto?"enviando...":"esperando a aba do Mico Leão...");tenta();
}catch(e){msg(e.message,true);}})();`;
  return `javascript:${encodeURIComponent(corpo.replace(/\n/g, ""))}`;
};

// Copia texto; se o navegador bloquear a API nova, usa o jeito antigo
const copiarTexto = async (texto) => {
  try {
    await navigator.clipboard.writeText(texto);
    return;
  } catch {
    /* tenta o jeito antigo */
  }
  const campo = document.createElement("textarea");
  campo.value = texto;
  campo.setAttribute("readonly", "");
  campo.style.cssText = "position:fixed;top:-1000px;opacity:0";
  document.body.appendChild(campo);
  campo.select();
  const ok = document.execCommand("copy");
  campo.remove();
  if (!ok) throw new Error("copiar bloqueado");
};

function Cartao({ titulo, valor, detalhe, destaque }) {
  return (
    <div className={`rounded-2xl border p-4 shadow-sm ${destaque ? "border-emerald-200 bg-gradient-to-br from-emerald-50 to-white" : "border-gray-200 bg-white"}`}>
      <p className="text-xs font-bold uppercase tracking-wide text-gray-500">{titulo}</p>
      <p className="mt-1 text-2xl font-black text-gray-900">{valor}</p>
      {detalhe && <div className="mt-1 text-xs text-gray-500">{detalhe}</div>}
    </div>
  );
}

function Mix({ f }) {
  if (!f || !f.total) return <span className="text-gray-400">sem vendas</span>;
  const pct = (v) => `${Math.round((v / f.total) * 100)}%`;
  return (
    <span className="flex flex-wrap gap-x-2">
      <span style={{ color: COR_CARTAO }}>💳 {pct(f.cartao)}</span>
      <span style={{ color: COR_PIX }}>⚡ Pix {pct(f.pix)}</span>
      <span style={{ color: COR_DINHEIRO }}>💵 {pct(f.dinheiro)}</span>
    </span>
  );
}

function GraficoDias({ dias }) {
  const dados = (dias || []).map((d) => ({
    dia: d.dia.slice(8, 10),
    Cartão: d.cartao / 100,
    Pix: d.pix / 100,
    Dinheiro: (d.dinheiro + d.outros) / 100,
  }));
  if (!dados.some((d) => d.Cartão || d.Pix || d.Dinheiro)) {
    return <p className="py-8 text-center text-sm text-gray-500">Sem faturamento no período.</p>;
  }
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer>
        <BarChart data={dados} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
          <XAxis dataKey="dia" tick={{ fontSize: 11 }} />
          <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} width={40} />
          <Tooltip formatter={(v) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} labelFormatter={(d) => `Dia ${d}`} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Cartão" stackId="a" fill={COR_CARTAO} />
          <Bar dataKey="Pix" stackId="a" fill={COR_PIX} />
          <Bar dataKey="Dinheiro" stackId="a" fill={COR_DINHEIRO} radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function ComoAtualizar({ aberto, aoFechar }) {
  const link = useRef(null);
  const [copiado, setCopiado] = useState(false);
  const codigo = useMemo(() => codigoDoAtalho(window.location.origin), []);
  // React não aceita "javascript:" em href: põe direto no elemento
  useEffect(() => {
    if (link.current) link.current.setAttribute("href", codigo);
  }, [codigo, aberto]);
  if (!aberto) return null;
  const copiar = async () => {
    try {
      await copiarTexto(codigo);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 3000);
    } catch {
      window.prompt("Copie o código do atalho:", codigo);
    }
  };
  return (
    <div className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/60 p-5">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-lg font-black text-emerald-900">Como trazer os dados do VendTEF</h3>
        <button type="button" onClick={aoFechar} className="text-sm font-semibold text-emerald-800 hover:underline">
          Fechar
        </button>
      </div>
      <p className="mt-1 text-sm text-emerald-900">
        O Mico Leão não entra no portal sozinho: quem traz os dados é um atalho no seu navegador, usando o seu login no VendTEF.
      </p>
      <ol className="mt-4 space-y-3 text-sm text-gray-800">
        <li>
          <b>1. Uma vez só:</b> arraste este botão para a barra de favoritos do navegador (Ctrl+Shift+B mostra a barra):
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <a
              ref={link}
              onClick={(e) => e.preventDefault()}
              className="cursor-grab rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white shadow hover:bg-emerald-700"
              title="Arraste para a barra de favoritos"
            >
              📥 Trazer para o Mico Leão
            </a>
            <button type="button" onClick={copiar} className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50">
              {copiado ? "✔ Copiado" : "Copiar código"}
            </button>
            <span className="text-xs text-gray-500">
              Não consegue arrastar? Crie um favorito novo e cole o código no lugar do endereço.
            </span>
          </div>
        </li>
        <li>
          <b>2.</b> Abra o{" "}
          <a href="https://www.portalvendtef.com.br" target="_blank" rel="noreferrer" className="font-semibold text-emerald-700 underline">
            VendTEF
          </a>{" "}
          e entre com o seu login normalmente.
        </li>
        <li>
          <b>3.</b> Com o VendTEF aberto, clique no favorito <b>📥 Trazer para o Mico Leão</b>. Ele lê os terminais e o faturamento do mês atual e do
          anterior, abre esta tela e atualiza tudo sozinho (leva uns 10 segundos).
        </li>
      </ol>
    </div>
  );
}

// Login do portal guardado no Render: copiar usuário e senha para entrar à
// mão. A senha nunca aparece na tela; vem do servidor só no clique.
function EntrarNoVendTEF() {
  const [acesso, setAcesso] = useState(null);
  const [copiado, setCopiado] = useState("");
  const [erro, setErro] = useState("");

  useEffect(() => {
    api
      .get("/vendpago/acesso")
      .then(({ data }) => setAcesso(data))
      .catch(() => setAcesso({ usuario: null, temSenha: false }));
  }, []);

  const copiar = async (qual) => {
    setErro("");
    try {
      const texto = qual === "usuario" ? acesso.usuario : (await api.post("/vendpago/acesso/senha")).data.senha;
      await copiarTexto(texto);
      setCopiado(qual);
      setTimeout(() => setCopiado(""), 3000);
      // A senha não fica esquecida na área de transferência
      if (qual === "senha") {
        setTimeout(() => {
          navigator.clipboard.writeText("").catch(() => {});
        }, 60000);
      }
    } catch (e) {
      setErro(e.response?.data?.error || "Não deu para copiar. Tente de novo.");
    }
  };

  if (!acesso) return null;
  if (!acesso.usuario && !acesso.temSenha) {
    return (
      <p className="text-xs text-gray-500">
        Para ter os botões de copiar o login da VendPago aqui, coloque <code>VENDPAGO_USUARIO</code> e <code>VENDPAGO_SENHA</code> nas variáveis do
        servidor (Render).
      </p>
    );
  }
  const botao = "rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50";
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <span className="font-semibold text-gray-600">Entrar no VendTEF:</span>
      {acesso.usuario && (
        <button type="button" className={botao} onClick={() => copiar("usuario")} title={acesso.usuario}>
          {copiado === "usuario" ? "✔ Usuário copiado" : `👤 Copiar usuário (${acesso.usuario})`}
        </button>
      )}
      {acesso.temSenha && (
        <button type="button" className={botao} onClick={() => copiar("senha")} title="A senha não aparece na tela">
          {copiado === "senha" ? "✔ Senha copiada (some em 1 min)" : "🔑 Copiar senha"}
        </button>
      )}
      <a href="https://www.portalvendtef.com.br" target="_blank" rel="noreferrer" className={`${botao} border-emerald-300 text-emerald-800`}>
        Abrir o login ↗
      </a>
      {erro && <span className="text-red-600">{erro}</span>}
    </div>
  );
}

function CartaoTerminal({ t, aberto, aoAbrir, maquinas, podeVincular, aoLigar, mesNome }) {
  const s = STATUS[t.saude] || STATUS.notOperating;
  const [dias, setDias] = useState(null);
  const [ligando, setLigando] = useState(false);

  useEffect(() => {
    if (!aberto || dias) return;
    api
      .get("/vendpago/faturamento", { params: { tid: t.tid } })
      .then(({ data }) => setDias(data.dias))
      .catch(() => setDias([]));
  }, [aberto, dias, t.tid]);

  const ligar = async (maquinaId) => {
    setLigando(true);
    await aoLigar(t, maquinaId || null);
    setLigando(false);
  };

  const opcoesMaquinas = maquinas.map((m) => ({
    valor: m.id,
    rotulo: rotuloMaquina(m, " · "),
    detalhe: [m.lojaNome, m.categoria === "TROCADORA" ? "trocadora" : null].filter(Boolean).join(" · ") || undefined,
  }));

  return (
    <div className={`rounded-2xl border bg-white shadow-sm transition ${aberto ? "border-emerald-300 ring-2 ring-emerald-100" : "border-gray-200"}`}>
      <button type="button" onClick={aoAbrir} className="w-full p-4 text-left">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-black text-gray-900" title={t.nome}>
              {t.nome}
            </p>
            <p className="mt-0.5 truncate text-xs text-gray-500">
              {t.maquina ? (
                <>
                  🎰 {t.maquina.codigo} · {t.maquina.loja?.nome || "sem loja"}
                  {t.ligadaPeloNome && <span className="ml-1 rounded bg-amber-100 px-1 text-amber-800">ligada pelo nome · confira</span>}
                </>
              ) : (
                <span className="text-amber-700">⚠️ sem máquina ligada</span>
              )}
            </p>
          </div>
          <span className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-bold ${s.cor}`} title={s.dica}>
            <span className={`mr-1 inline-block h-2 w-2 rounded-full ${s.ponto}`} />
            {s.nome}
          </span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
          <div className="rounded-xl bg-gray-50 p-2">
            <p className="text-[11px] font-bold uppercase text-gray-500">Hoje</p>
            <p className="font-black text-gray-900">{reais(t.faturamento.hoje.total)}</p>
          </div>
          <div className="rounded-xl bg-gray-50 p-2">
            <p className="text-[11px] font-bold uppercase text-gray-500">{mesNome}</p>
            <p className="font-black text-gray-900">{reais(t.faturamento.mes.total)}</p>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs text-gray-600">
          <span>
            {t.conexao === "online" ? "🟢 online" : "⚪ offline"} · falou {quandoFoi(t.ultimaComunicacao)}
          </span>
          <span>🛒 última venda {quandoFoi(t.ultimaVenda)}</span>
        </div>
        <div className="mt-1 text-xs">
          <Mix f={t.faturamento.mes} />
        </div>
      </button>

      {aberto && (
        <div className="space-y-4 border-t border-gray-100 p-4">
          <div>
            <p className="mb-1 text-sm font-bold text-gray-700">Faturamento por dia ({mesNome})</p>
            {dias ? <GraficoDias dias={dias} /> : <p className="py-6 text-center text-sm text-gray-500">Carregando…</p>}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            {[
              ["Ontem", t.faturamento.ontem.total],
              ["Mês passado", t.faturamento.mesAnterior.total],
              ["Vendas no mês", null, t.faturamento.mes.vendas],
              ["Ticket médio", t.faturamento.mes.vendas ? Math.round(t.faturamento.mes.total / t.faturamento.mes.vendas) : 0],
            ].map(([rotulo, valor, qtd]) => (
              <div key={rotulo} className="rounded-lg border border-gray-100 p-2">
                <p className="font-semibold text-gray-500">{rotulo}</p>
                <p className="text-sm font-black text-gray-900">{qtd !== undefined ? qtd : reais(valor)}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="rounded-lg p-2" style={{ background: "#257de014" }}>
              <p className="font-semibold" style={{ color: COR_CARTAO }}>💳 Cartão</p>
              <p className="font-black">{reais(t.faturamento.mes.cartao)}</p>
              <p className="text-gray-500">créd. {reais(t.faturamento.mes.credito)} · déb. {reais(t.faturamento.mes.debito)}</p>
            </div>
            <div className="rounded-lg p-2" style={{ background: "#16a34a14" }}>
              <p className="font-semibold" style={{ color: COR_PIX }}>⚡ Pix</p>
              <p className="font-black">{reais(t.faturamento.mes.pix)}</p>
            </div>
            <div className="rounded-lg p-2" style={{ background: "#f4723014" }}>
              <p className="font-semibold" style={{ color: COR_DINHEIRO }}>💵 Dinheiro</p>
              <p className="font-black">{reais(t.faturamento.mes.dinheiro + t.faturamento.mes.outros)}</p>
            </div>
          </div>

          {podeVincular && (
            <div>
              <p className="mb-1 text-sm font-bold text-gray-700">Máquina ligada a este terminal</p>
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-[240px] flex-1">
                  <SelectBusca
                    opcoes={opcoesMaquinas}
                    valor={t.maquinaId || ""}
                    aoMudar={(v) => ligar(v)}
                    opcaoVazia="Nenhuma máquina"
                    placeholder="🎰 Escolha a máquina que gera dinheiro..."
                  />
                </div>
                {t.maquinaId && (
                  <button type="button" disabled={ligando} onClick={() => ligar(null)} className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                    Desligar
                  </button>
                )}
              </div>
            </div>
          )}

          <div>
            <p className="mb-1 text-sm font-bold text-gray-700">Últimas vendas</p>
            {t.ultimasTransacoes?.length ? (
              <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100 text-sm">
                {t.ultimasTransacoes.map((v, i) => (
                  <li key={i} className="flex justify-between px-3 py-1.5">
                    <span className="text-gray-600">
                      {dataHora(v.data)}
                      {v.produto && v.produto !== "Produto não informado" ? ` · ${v.produto}` : ""}
                    </span>
                    <span className="font-bold">{reais(v.valor)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-500">Sem vendas recentes.</p>
            )}
          </div>

          <details className="text-xs text-gray-600">
            <summary className="cursor-pointer font-semibold text-gray-700">Dados do aparelho</summary>
            <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
              <dt>Terminal (tid)</dt>
              <dd className="font-mono">{t.tid}</dd>
              <dt>Situação</dt>
              <dd>{t.situacao || "—"}</dd>
              <dt>Nº de série</dt>
              <dd className="font-mono">{t.nserial || "—"}</dd>
              <dt>Matrícula</dt>
              <dd className="font-mono">{t.matricula || "—"}</dd>
              <dt>MAC</dt>
              <dd className="font-mono">{t.macAddress || "—"}</dd>
              <dt>Versão</dt>
              <dd>{[t.versaoAutomacao, t.versaoAdaptador].filter(Boolean).join(" · ") || "—"}</dd>
              <dt>Reiniciou</dt>
              <dd>{t.reiniciouEm || "—"}</dd>
              <dt>Última comunicação</dt>
              <dd>{dataHora(t.ultimaComunicacao)}</dd>
            </dl>
          </details>
        </div>
      )}
    </div>
  );
}

// Nome do relatório de faturamento sem terminal, num mês. Padrão: fora dos
// totais. Ligar a uma máquina ou "só no total geral" vale só para esse mês.
function NomeSemTerminal({ r, maquinas, podeVincular, aoDecidir }) {
  const [salvando, setSalvando] = useState(false);
  const decidir = async (escolha) => {
    setSalvando(true);
    await aoDecidir(r, escolha);
    setSalvando(false);
  };
  const opcoesMaquinas = maquinas.map((m) => ({
    valor: m.id,
    rotulo: rotuloMaquina(m, " · "),
    detalhe: m.lojaNome || undefined,
  }));
  const situacao = r.maquinaId
    ? { texto: `🎰 ligado a ${r.maquinaCodigo} neste mês`, cor: "bg-emerald-100 text-emerald-800" }
    : r.noTotal
      ? { texto: "só no total geral neste mês", cor: "bg-blue-100 text-blue-800" }
      : { texto: "fora dos totais", cor: "bg-gray-100 text-gray-600" };
  return (
    <li className={`rounded-xl border p-3 ${r.maquinaId || r.noTotal ? "border-emerald-200 bg-emerald-50/40" : "border-gray-200"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-gray-800">{r.nome}</p>
          <p className="text-xs text-gray-500">
            {nomeMes(r.mes)} de {r.mes.slice(0, 4)} ·{" "}
            <span className={`rounded px-1.5 py-0.5 font-semibold ${situacao.cor}`}>{situacao.texto}</span>
          </p>
        </div>
        <span className={`font-bold ${r.maquinaId || r.noTotal ? "text-gray-900" : "text-gray-400 line-through"}`}>{reais(r.total)}</span>
      </div>
      {podeVincular && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <div className="min-w-[220px] flex-1">
            <SelectBusca
              opcoes={opcoesMaquinas}
              valor={r.maquinaId || ""}
              aoMudar={(v) => decidir(v ? { maquinaId: v } : {})}
              opcaoVazia="Nenhuma máquina"
              placeholder="🎰 Vincular a uma máquina (só este mês)..."
            />
          </div>
          {!r.maquinaId && !r.noTotal && (
            <button
              type="button"
              disabled={salvando}
              onClick={() => decidir({ noTotal: true })}
              className="rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-50"
            >
              ➕ Só no total geral (este mês)
            </button>
          )}
          {(r.maquinaId || r.noTotal) && (
            <button
              type="button"
              disabled={salvando}
              onClick={() => decidir({})}
              className="rounded-lg border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Tirar dos totais
            </button>
          )}
        </div>
      )}
    </li>
  );
}

export function VendingPago() {
  const { usuario } = useAuth();
  const regraSoAdmin = ["ADMIN", "DESENVOLVEDOR"].includes(usuario?.role);
  const podeImportar = pode(usuario, "vendpago.importar", regraSoAdmin);
  const podeVincular = pode(usuario, "vendpago.vincular", regraSoAdmin);
  const [params, setParams] = useSearchParams();
  const recebendo = params.get("receber") === "1";

  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [progresso, setProgresso] = useState(recebendo ? "Esperando os dados do VendTEF…" : "");
  const [mostrarComo, setMostrarComo] = useState(false);
  const [aberto, setAberto] = useState(null);
  const [busca, setBusca] = useState("");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [soSemMaquina, setSoSemMaquina] = useState(false);
  const [ordem, setOrdem] = useState("mes");
  const [diasGeral, setDiasGeral] = useState(null);
  const importando = useRef(false);

  const carregar = useCallback(async () => {
    try {
      const [{ data }, { data: fat }] = await Promise.all([api.get("/vendpago/painel"), api.get("/vendpago/faturamento")]);
      setDados(data);
      setDiasGeral(fat.dias);
      setErro("");
    } catch (e) {
      setErro(e.response?.data?.error || "Erro ao carregar o Vending Pago.");
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Recebe os dados do atalho (só do VendTEF)
  useEffect(() => {
    if (!recebendo) return undefined;
    const avisarPronto = (destino) => {
      for (const origem of ORIGENS_VENDTEF) {
        try {
          destino?.postMessage({ tipo: "vendpago-pronto" }, origem);
        } catch {
          /* outra origem */
        }
      }
    };
    const ouvir = async (evento) => {
      if (!ORIGENS_VENDTEF.includes(evento.origin) || !evento.data?.tipo) return;
      const { tipo } = evento.data;
      if (tipo === "vendpago-ping") return avisarPronto(evento.source);
      if (tipo === "vendpago-progresso") return setProgresso(`VendTEF: ${evento.data.texto}`);
      if (tipo === "vendpago-erro") {
        setProgresso("");
        setErro(`VendTEF: ${evento.data.texto}`);
        return undefined;
      }
      if (tipo !== "vendpago-dados" || importando.current) return;
      if (!podeImportar) {
        setErro("Você não tem permissão para trazer os dados do VendTEF.");
        return;
      }
      importando.current = true;
      setProgresso("Gravando no Mico Leão…");
      try {
        const { data } = await api.post("/vendpago/importar", {
          terminais: evento.data.terminais,
          faturamento: evento.data.faturamento,
        });
        evento.source?.postMessage({ tipo: "vendpago-recebido" }, evento.origin);
        setAviso(`✔ ${data.mensagem}${data.ligadosPeloNome ? ` ${data.ligadosPeloNome} ligado(s) pelo nome: confira.` : ""}`);
        await carregar();
      } catch (e) {
        setErro(e.response?.data?.error || "Erro ao gravar os dados do VendTEF.");
      } finally {
        importando.current = false;
        setProgresso("");
        setParams({}, { replace: true });
      }
    };
    window.addEventListener("message", ouvir);
    avisarPronto(window.opener);
    // Nada chegou: o aviso do que houve fica na aba do VendTEF
    const semResposta = setTimeout(() => {
      setProgresso((atual) =>
        atual === "Esperando os dados do VendTEF…"
          ? "Esperando os dados do VendTEF… Se demorar, veja o aviso no canto da aba do VendTEF e clique no atalho de novo."
          : atual,
      );
    }, 20000);
    return () => {
      clearTimeout(semResposta);
      window.removeEventListener("message", ouvir);
    };
  }, [recebendo, podeImportar, carregar, setParams]);

  const ligar = async (terminal, maquinaId) => {
    try {
      await api.put(`/vendpago/terminais/${terminal.tid}/maquina`, { maquinaId });
      setAviso(maquinaId ? `Terminal "${terminal.nome}" ligado à máquina.` : `Terminal "${terminal.nome}" ficou sem máquina.`);
      await carregar();
    } catch (e) {
      setErro(e.response?.data?.error || "Erro ao ligar o terminal.");
    }
  };

  const decidirNome = async (r, escolha) => {
    try {
      await api.put("/vendpago/nomes", { nome: r.nome, mes: r.mes, ...escolha });
      setAviso(
        escolha.maquinaId
          ? `"${r.nome}" vinculado à máquina em ${nomeMes(r.mes)}.`
          : escolha.noTotal
            ? `"${r.nome}" entra só no total geral em ${nomeMes(r.mes)}.`
            : `"${r.nome}" ficou fora dos totais em ${nomeMes(r.mes)}.`,
      );
      await carregar();
    } catch (e) {
      setErro(e.response?.data?.error || "Erro ao vincular o nome.");
    }
  };

  const terminais = useMemo(() => {
    if (!dados) return [];
    const termo = busca.trim().toLowerCase();
    const lista = dados.terminais.filter(
      (t) =>
        (!filtroStatus || t.saude === filtroStatus) &&
        (!soSemMaquina || !t.maquinaId) &&
        (!termo ||
          [t.nome, t.nserial, t.matricula, t.maquina?.codigo, t.maquina?.nome, t.maquina?.loja?.nome]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(termo))),
    );
    const tempo = (d) => (d ? new Date(d).getTime() : 0);
    const ordens = {
      mes: (a, b) => b.faturamento.mes.total - a.faturamento.mes.total,
      hoje: (a, b) => b.faturamento.hoje.total - a.faturamento.hoje.total,
      venda: (a, b) => tempo(b.ultimaVenda) - tempo(a.ultimaVenda),
      problema: (a, b) =>
        ["critical", "attention", "notOperating", "operating"].indexOf(a.saude) -
        ["critical", "attention", "notOperating", "operating"].indexOf(b.saude),
      nome: (a, b) => a.nome.localeCompare(b.nome),
    };
    return [...lista].sort(ordens[ordem]);
  }, [dados, busca, filtroStatus, soSemMaquina, ordem]);

  const mesNome = nomeMes(dados?.mes);
  const idadeMin = dados?.importacao ? (Date.now() - new Date(dados.importacao.em).getTime()) / 60000 : 0;
  const desatualizado = idadeMin > 60;
  const muitoVelho = idadeMin > 24 * 60;
  const semMaquina = dados?.terminais.filter((t) => !t.maquinaId).length || 0;
  // "Não operando" fica numa lista à parte, fechada (a não ser que filtre por ele)
  const verParados = filtroStatus === "notOperating";
  const ativos = verParados ? terminais : terminais.filter((t) => t.saude !== "notOperating");
  const parados = verParados ? [] : terminais.filter((t) => t.saude === "notOperating");
  const semTerminal = dados?.relatorioSemTerminal || [];
  const naoVinculados = semTerminal.filter((r) => !r.maquinaId && !r.noTotal);
  const cartaoTerminal = (t) => (
    <CartaoTerminal
      key={t.tid}
      t={t}
      aberto={aberto === t.tid}
      aoAbrir={() => setAberto((a) => (a === t.tid ? null : t.tid))}
      maquinas={dados.maquinas}
      podeVincular={podeVincular}
      aoLigar={ligar}
      mesNome={mesNome}
    />
  );

  return (
    <div className="min-h-screen bg-gray-50">
      <Navbar />
      <main className="mx-auto max-w-7xl space-y-5 px-4 py-6">
        <PageHeader title="Vending Pago · Terminais" subtitle="Maquininhas do VendTEF: status, vendas e faturamento de cada máquina" icon="💳" />

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="text-sm">
            {dados?.importacao ? (
              <>
                <p className={`font-bold ${desatualizado ? "text-amber-700" : "text-gray-800"}`}>
                  {desatualizado ? "⚠️ " : "🕒 "}Dados de {dataHora(dados.importacao.em)} ({quandoFoi(dados.importacao.em)})
                </p>
                <p className="text-xs text-gray-500">
                  Trazidos por {dados.importacao.por || "—"}. Status e vendas são de quando o atalho foi clicado.
                </p>
                {desatualizado && (
                  <p className={`mt-1 rounded-lg px-2 py-1 text-xs font-semibold ${muitoVelho ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-800"}`}>
                    {muitoVelho
                      ? "Os dados têm mais de 1 dia: os status (online, crítico) podem estar errados. Entre no VendTEF e clique no atalho."
                      : "Faz mais de 1 hora: para ver o status de agora, entre no VendTEF e clique no atalho."}
                  </p>
                )}
              </>
            ) : (
              <p className="font-bold text-gray-800">Ainda não há dados do VendTEF. Veja como trazer ao lado.</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {podeImportar && (
              <button type="button" onClick={() => setMostrarComo((v) => !v)} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white shadow hover:bg-emerald-700">
                📥 Atualizar dados
              </button>
            )}
            <a href="https://www.portalvendtef.com.br" target="_blank" rel="noreferrer" className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
              Abrir VendTEF ↗
            </a>
          </div>
        </div>

        {pode(usuario, "vendpago.copiarAcesso", regraSoAdmin) && (
          <div className="-mt-2 rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
            <EntrarNoVendTEF />
          </div>
        )}

        <ComoAtualizar aberto={mostrarComo || (!dados?.importacao && podeImportar && !recebendo)} aoFechar={() => setMostrarComo(false)} />

        {progresso && <p className="animate-pulse rounded-xl bg-blue-50 px-4 py-3 text-sm font-semibold text-blue-800">⏳ {progresso}</p>}
        {aviso && (
          <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800" onClick={() => setAviso("")}>
            {aviso}
          </p>
        )}
        {erro && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700">{erro}</p>}

        {dados && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Cartao titulo="Hoje" valor={reais(dados.totais.hoje.total)} detalhe={<Mix f={dados.totais.hoje} />} destaque />
              <Cartao titulo="Ontem" valor={reais(dados.totais.ontem.total)} detalhe={`${dados.totais.ontem.vendas} vendas`} />
              <Cartao
                titulo={`Este mês (${mesNome})`}
                valor={reaisCurto(dados.totais.mes.total)}
                detalhe={<Mix f={dados.totais.mes} />}
              />
              <Cartao
                titulo={`Mês passado (${nomeMes(dados.mesAnterior)})`}
                valor={reaisCurto(dados.totais.mesAnterior.total)}
                detalhe={`${dados.totais.mesAnterior.vendas} vendas`}
              />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                ["", "Todos", dados.contagem.total, "bg-white"],
                ...Object.entries(STATUS).map(([k, s]) => [k, s.nome, dados.contagem[k], ""]),
              ].map(([chave, nome, qtd]) => (
                <button
                  key={chave || "todos"}
                  type="button"
                  onClick={() => setFiltroStatus(chave)}
                  className={`rounded-xl border p-3 text-left shadow-sm transition ${
                    filtroStatus === chave ? "border-emerald-400 ring-2 ring-emerald-100" : "border-gray-200"
                  } bg-white hover:bg-gray-50`}
                  title={STATUS[chave]?.dica}
                >
                  <p className="text-xs font-bold uppercase text-gray-500">
                    {STATUS[chave] && <span className={`mr-1 inline-block h-2 w-2 rounded-full ${STATUS[chave].ponto}`} />}
                    {nome}
                  </p>
                  <p className="text-2xl font-black text-gray-900">{qtd}</p>
                </button>
              ))}
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
              <p className="mb-2 font-bold text-gray-800">Faturamento por dia · {mesNome} (todos os terminais)</p>
              {diasGeral ? <GraficoDias dias={diasGeral} /> : <p className="py-6 text-center text-sm text-gray-500">Carregando…</p>}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="search"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="🔍 Buscar terminal, máquina, loja ou nº de série…"
                className="input-field min-w-[240px] flex-1"
              />
              <select value={ordem} onChange={(e) => setOrdem(e.target.value)} className="input-field w-auto">
                <option value="mes">Mais faturou no mês</option>
                <option value="hoje">Mais faturou hoje</option>
                <option value="venda">Venda mais recente</option>
                <option value="problema">Problemas primeiro</option>
                <option value="nome">Nome</option>
              </select>
              {semMaquina > 0 && (
                <label className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800">
                  <input type="checkbox" checked={soSemMaquina} onChange={(e) => setSoSemMaquina(e.target.checked)} />
                  Só sem máquina ({semMaquina})
                </label>
              )}
            </div>

            {ativos.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-gray-300 bg-white py-10 text-center text-gray-500">
                {parados.length ? "Nenhum terminal operando com esses filtros." : "Nenhum terminal com esses filtros."}
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{ativos.map(cartaoTerminal)}</div>
            )}

            {parados.length > 0 && (
              <details className="rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-600">
                <summary className="cursor-pointer font-semibold text-gray-800">
                  <span className={`mr-1 inline-block h-2 w-2 rounded-full ${STATUS.notOperating.ponto}`} />
                  Terminais não operando ({parados.length})
                </summary>
                <p className="mt-2 text-xs">Terminais sem provisão no VendTEF. Ficam aqui para não misturar com os que estão funcionando.</p>
                <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">{parados.map(cartaoTerminal)}</div>
              </details>
            )}

            {semTerminal.length > 0 && (
              <details className="rounded-2xl border border-gray-200 bg-white p-4 text-sm text-gray-600">
                <summary className="cursor-pointer font-semibold text-gray-800">
                  Nomes do relatório de faturamento sem terminal ({semTerminal.length})
                  {naoVinculados.length > 0 && (
                    <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-800">{naoVinculados.length} fora dos totais</span>
                  )}
                </summary>
                <p className="mt-2 text-xs">
                  O relatório da VendPago identifica a máquina só pelo nome. Estes nomes não bateram com nenhum terminal atual (terminal renomeado ou
                  removido). <b>Por padrão ficam fora dos totais.</b> Para contar, vincule a uma máquina (entra na máquina e no total) ou marque “só no
                  total geral”. A escolha vale só para aquele mês.
                </p>
                <ul className="mt-3 space-y-2">
                  {semTerminal.map((r) => (
                    <NomeSemTerminal key={`${r.mes}|${r.nome}`} r={r} maquinas={dados.maquinas} podeVincular={podeVincular} aoDecidir={decidirNome} />
                  ))}
                </ul>
              </details>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}
