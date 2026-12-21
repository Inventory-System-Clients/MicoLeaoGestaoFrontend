import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../services/api";
import { aviso, confirmar } from "../utils/alerts";
import { SelectBusca } from "./SelectBusca";
import { enviarImagemParaCloudinary } from "../utils/cloudinary";
import { rotuloPonto } from "../utils/lojas";
import { CampoDinheiro } from "./CampoDinheiro";
import { rotuloMalote } from "../utils/malote";

const FUSO = "America/Sao_Paulo";
const hojeBrasilia = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const diaBrasilia = (data) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(data));
const p2 = (n) => String(n).padStart(2, "0");
const somarDias = (dia, qtd) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + qtd);
  return d.toISOString().slice(0, 10);
};
const ultimoDia = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
const intervaloMes = (deslocamento) => {
  const [a, m] = hojeBrasilia().split("-").map(Number);
  const data = new Date(Date.UTC(a, m - 1 + deslocamento, 1));
  const ano = data.getUTCFullYear();
  const mes = data.getUTCMonth() + 1;
  const inicio = `${ano}-${p2(mes)}-01`;
  const fimMes = `${ano}-${p2(mes)}-${p2(ultimoDia(ano, mes))}`;
  return { inicio, fim: fimMes < hojeBrasilia() ? fimMes : hojeBrasilia() };
};
const nomeMes = (deslocamento) => {
  const [a, m] = hojeBrasilia().split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + deslocamento, 15)).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });
};
const dataBr = (dia) => (dia ? dia.split("-").reverse().join("/") : "—");
const reais = (v) =>
  v === null || v === undefined ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const dataHoraBr = (valor) =>
  valor
    ? new Date(valor).toLocaleString("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : null;
const haQuanto = (valor) => {
  if (!valor) return "";
  const min = Math.round((Date.now() - new Date(valor).getTime()) / 60000);
  if (min < 60) return `há ${Math.max(min, 1)} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `há ${h} h`;
  return `há ${Math.round(h / 24)} dias`;
};
const periodoBr = (f) => `${dataBr(diaBrasilia(f.inicio))} a ${dataBr(diaBrasilia(f.fim))}`;

// Passo a passo para atualizar os dados do Vending Pago (o servidor não
// entra no portal: quem atualiza é a pessoa, pelo favorito)
const PASSOS_VENDPAGO = [
  "Abra o portal VendTEF (portalvendtef.com.br) e entre com o seu login.",
  "Com o VendTEF aberto, clique no favorito 📥 Trazer para o Mico Leão (a primeira vez, arraste o botão da tela Vending Pago para a barra de favoritos).",
  "Espere uns 10 segundos: a tela Vending Pago abre e atualiza tudo. Depois volte aqui.",
];
const htmlPassosVendPago = () =>
  `<ol style="text-align:left;margin:8px 0 0 18px;list-style:decimal;font-size:14px">${PASSOS_VENDPAGO.map((p) => `<li>${p}</li>`).join("")}</ol>`;

function AvisoVendPago({ atualizadoEm }) {
  const [aberto, setAberto] = useState(false);
  const [agora] = useState(() => Date.now());
  const velho = !atualizadoEm || agora - new Date(atualizadoEm).getTime() > 24 * 3600e3;
  return (
    <div className={`rounded-xl border p-3 text-sm ${velho ? "border-amber-300 bg-amber-50 text-amber-900" : "border-sky-200 bg-sky-50 text-sky-900"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span>
          💳 Dados do Vending Pago atualizados{" "}
          {atualizadoEm ? (
            <b>
              em {dataHoraBr(atualizadoEm)} ({haQuanto(atualizadoEm)})
            </b>
          ) : (
            <b>— nunca foram trazidos para este terminal</b>
          )}
          {velho && ". Vendas depois disso não entram na conta."}
        </span>
        <button type="button" onClick={() => setAberto((v) => !v)} className="text-xs font-bold underline">
          {aberto ? "Fechar" : "Como atualizar?"}
        </button>
      </div>
      {aberto && (
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-xs">
          {PASSOS_VENDPAGO.map((passo) => (
            <li key={passo}>{passo}</li>
          ))}
          <li>
            Ou abra a tela{" "}
            <a href="/vending-pago" target="_blank" rel="noreferrer" className="font-semibold underline">
              Vending Pago
            </a>{" "}
            para ver o passo a passo com o botão do favorito.
          </li>
        </ol>
      )}
    </div>
  );
}

// Lista (fechada por padrão) das máquinas por shopping e loja, mostrando o
// que já foi fechado no período e o que falta
function FechamentosFeitos({ versao, aoEscolher }) {
  const [aberto, setAberto] = useState(false);
  const [deslocamento, setDeslocamento] = useState(0);
  const [dados, setDados] = useState(null);
  const [soFaltando, setSoFaltando] = useState(false);
  const { inicio, fim } = intervaloMes(deslocamento);

  useEffect(() => {
    let ativo = true;
    api
      .get("/registro-dinheiro/fechamentos", { params: { inicio, fim } })
      .then(({ data }) => ativo && setDados(data))
      .catch(() => ativo && setDados(null));
    return () => {
      ativo = false;
    };
  }, [inicio, fim, versao]);

  const maquinas = useMemo(() => dados?.maquinas || [], [dados]);
  const fechadas = maquinas.filter((m) => m.fechamentos.length > 0).length;
  const grupos = useMemo(() => {
    const porShopping = new Map();
    for (const m of maquinas) {
      if (soFaltando && m.fechamentos.length) continue;
      const sNome = m.shopping?.nome || "Sem shopping";
      if (!porShopping.has(sNome)) porShopping.set(sNome, new Map());
      const lojas = porShopping.get(sNome);
      if (!lojas.has(m.loja.id)) lojas.set(m.loja.id, { loja: m.loja, maquinas: [] });
      lojas.get(m.loja.id).maquinas.push(m);
    }
    const ultimo = (nome) => (nome === "Sem shopping" ? 1 : 0);
    return [...porShopping.entries()].sort((a, b) => ultimo(a[0]) - ultimo(b[0]) || a[0].localeCompare(b[0], "pt-BR"));
  }, [maquinas, soFaltando]);
  const totalLojaAntigo = (lojaId) => (dados?.totaisDeLoja || []).filter((t) => t.lojaId === lojaId);

  return (
    <div className="rounded-lg border border-gray-200 bg-white">
      <button type="button" onClick={() => setAberto((v) => !v)} className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left">
        <span className="text-sm font-bold text-gray-800">
          📋 Fechamentos já feitos{" "}
          <span className="font-normal text-gray-500">
            · {nomeMes(deslocamento)}: {dados ? `${fechadas} de ${maquinas.length} máquinas fechadas` : "carregando…"}
          </span>
        </span>
        <span className="whitespace-nowrap text-xs font-semibold text-gray-500">{aberto ? "Fechar ▴" : "Abrir ▾"}</span>
      </button>
      {aberto && (
        <div className="space-y-3 border-t border-gray-200 px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {[0, -1, -2].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDeslocamento(d)}
                className={`rounded-full px-3 py-1 font-semibold ${deslocamento === d ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
              >
                {nomeMes(d)}
              </button>
            ))}
            <label className="ml-auto flex items-center gap-1 text-gray-600">
              <input type="checkbox" checked={soFaltando} onChange={(e) => setSoFaltando(e.target.checked)} /> só as que faltam
            </label>
          </div>
          {!grupos.length && <p className="text-sm text-gray-500">{soFaltando ? "Todas as máquinas já foram fechadas. 🎉" : "Nenhuma máquina."}</p>}
          {grupos.map(([shopping, lojas]) => (
            <div key={shopping}>
              <div className="mb-1 text-xs font-black uppercase tracking-wide text-gray-400">{shopping}</div>
              <div className="space-y-2">
                {[...lojas.values()].map(({ loja, maquinas: lista }) => (
                  <div key={loja.id} className="rounded-lg bg-gray-50 p-2">
                    <div className="mb-1 text-sm font-semibold text-gray-800">
                      {loja.nome}
                      {totalLojaAntigo(loja.id).map((t) => (
                        <span key={t.id} className="ml-2 rounded bg-gray-200 px-1.5 py-0.5 text-[11px] font-normal text-gray-600">
                          total da loja (antigo) {periodoBr(t)}
                        </span>
                      ))}
                    </div>
                    <div className="space-y-1">
                      {lista.map((m) => (
                        <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                          <span>
                            {m.tipo === "TROCADORA" ? "⚡" : "🎮"} <b>{m.codigo}</b> <span className="text-xs text-gray-500">{m.nome}</span>
                          </span>
                          {m.fechamentos.length ? (
                            <span className="flex flex-wrap gap-1">
                              {m.fechamentos.map((f) => (
                                <span key={f.id} className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs font-semibold text-emerald-800">
                                  ✅ {periodoBr(f)} · {reais(f.total)}
                                  {f.diferenca !== null && Math.abs(f.diferenca) >= 0.01 && (
                                    <span className="ml-1 text-red-700">({f.diferenca > 0 ? "+" : ""}{reais(f.diferenca)})</span>
                                  )}
                                </span>
                              ))}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => aoEscolher(m)}
                              className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800 hover:bg-amber-200"
                            >
                              ⏳ falta · fechar agora
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const FONTE = {
  BLYNK: { nome: "Blynk", icone: "⚡" },
  VENDPAGO: { nome: "Vending Pago", icone: "💳" },
};
const numeroOuZero = (v) => Number(v || 0);
const pegaDinheiro = (c) => c.fonte === "BLYNK" || c.fonte === "VENDPAGO" || c.maquina.tipo === "TROCADORA";
const corDiferenca = (d) => (d === null ? "text-gray-400" : Math.abs(d) < 0.01 ? "text-emerald-700" : "text-red-700");
const textoDiferenca = (d) => (d === null ? "—" : Math.abs(d) < 0.01 ? "Bate ✅" : `${d > 0 ? "+" : ""}${reais(d)}`);

// Uma máquina da loja: malote x o que ela marcou, cartão/Pix e avisos
function CartaoMaquina({ c, escolhida, aoEscolher, dinheiroMalote, qtdMalotes, manual, aoManual, aoRegistrar, ocupado }) {
  const fonte = FONTE[c.fonte];
  const temFonte = Boolean(c.fonte);
  const diferenca = temFonte ? Number((dinheiroMalote - numeroOuZero(c.dinheiroMaquina)).toFixed(2)) : null;
  const ehTrocadora = c.maquina.tipo === "TROCADORA";
  return (
    <div className={`rounded-xl border p-3 transition ${escolhida ? "border-emerald-300 bg-white shadow-sm" : "border-gray-200 bg-gray-50 opacity-75"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <label className="flex min-w-0 cursor-pointer items-start gap-2">
          <input type="checkbox" className="mt-1" checked={escolhida} onChange={(e) => aoEscolher(e.target.checked)} />
          <span className="min-w-0">
            <span className="block font-bold text-gray-900">
              {ehTrocadora ? "⚡ Trocadora" : "🎮 Máquina"} {c.maquina.codigo}
              {c.maquina.nome ? <span className="font-normal text-gray-500"> · {c.maquina.nome}</span> : null}
            </span>
            <span className="block truncate text-xs text-gray-500">
              {temFonte ? `${fonte.icone} ${fonte.nome}: ${c.origem}` : "sem Blynk/Vending Pago ligado"}
              {c.ultimoFim ? ` · último fechamento até ${dataBr(diaBrasilia(c.ultimoFim))}` : " · nunca fechada"}
            </span>
          </span>
        </label>
        {escolhida && (
          <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-sm font-extrabold ${diferenca === null ? "bg-gray-100" : Math.abs(diferenca) < 0.01 ? "bg-emerald-100" : "bg-red-50"} ${corDiferenca(diferenca)}`}>
            {textoDiferenca(diferenca)}
          </span>
        )}
      </div>

      {escolhida && (
        <div className="mt-3 space-y-2">
          <div className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
            <div className="rounded-lg bg-gray-50 p-2">
              <div className="text-[11px] font-semibold uppercase text-gray-500">💰 Malote</div>
              {qtdMalotes > 0 ? (
                <>
                  <div className="text-lg font-extrabold">{reais(dinheiroMalote)}</div>
                  <div className="text-[11px] text-gray-500">{qtdMalotes} malote(s)</div>
                </>
              ) : (
                <>
                  <CampoDinheiro value={manual.dinheiro} aoMudar={(v) => aoManual({ dinheiro: v })} className="input-field mt-1 py-1 text-sm" />
                  <div className="text-[11px] text-gray-500">sem malote: digite se contou</div>
                </>
              )}
            </div>
            <div className="rounded-lg bg-gray-50 p-2">
              <div className="text-[11px] font-semibold uppercase text-gray-500">{fonte ? `${fonte.icone} Na máquina` : "Na máquina"}</div>
              <div className="text-lg font-extrabold">{temFonte ? reais(c.dinheiroMaquina) : "—"}</div>
              <div className="text-[11px] text-gray-500">dinheiro que ela marcou</div>
            </div>
            <div className="rounded-lg bg-gray-50 p-2">
              <div className="text-[11px] font-semibold uppercase text-gray-500">💳 Cartão e Pix</div>
              {temFonte ? (
                <div className="text-lg font-extrabold">{reais(c.cartaoPix)}</div>
              ) : (
                <CampoDinheiro value={manual.cartao} aoMudar={(v) => aoManual({ cartao: v })} className="input-field mt-1 py-1 text-sm" />
              )}
              {c.detalheCartao && (
                <div className="text-[11px] text-gray-500">
                  Créd. {reais(c.detalheCartao.credito)} · Déb. {reais(c.detalheCartao.debito)} · Pix {reais(c.detalheCartao.pix)}
                </div>
              )}
            </div>
          </div>
          {ehTrocadora && c.fichasTrocadora?.quantidade != null && (
            <p className="text-xs text-gray-600">
              🪙 Fichas que soltou: <b>{c.fichasTrocadora.exato ? "" : "≈ "}{c.fichasTrocadora.quantidade.toLocaleString("pt-BR")}</b>
              {c.fichasTrocadora.exato ? " (fechamento do mês no Blynk)" : " (estimado pelo valor vendido)"}
            </p>
          )}
          {c.jaFechado?.length > 0 && (
            <p className="rounded-lg bg-orange-50 p-2 text-xs text-orange-900">
              ⚠️ Já tem fechamento neste período: {c.jaFechado.map((f) => periodoBr(f)).join(", ")}. Dá para lançar mesmo assim.
            </p>
          )}
          {(c.fonte === "VENDPAGO" || (!ehTrocadora && !c.fonte)) && <AvisoVendPago atualizadoEm={c.atualizadoEm} />}
          {c.avisos?.length > 0 && (
            <ul className="space-y-0.5 text-xs text-amber-800">
              {c.avisos.map((a) => (
                <li key={a}>⚠️ {a}</li>
              ))}
            </ul>
          )}
          <div className="flex justify-end">
            <button type="button" onClick={aoRegistrar} disabled={ocupado} className="btn-secondary px-3 py-1.5 text-sm">
              🎁 Registrar só a {c.maquina.codigo}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Registrar Dinheiro (desde 09/12/2026): escolhida a loja, aparecem todas as
// máquinas que fecham dinheiro (trocadoras pelo Blynk, geradoras pelo
// Vending Pago), os malotes contados de cada uma e, nas trocadoras, as
// fichas soltas x lançadas no sistema. Fecha várias de uma vez: um registro
// por máquina. Período em dias inteiros, 00:00 a 23:59 de Brasília.
const RegistrarDinheiro = ({ lojas, usuarios, aoTerminar }) => {
  const [shoppings, setShoppings] = useState([]);
  const [shoppingSelecionado, setShoppingSelecionado] = useState("");
  const [lojaSelecionada, setLojaSelecionada] = useState("");
  const [dataInicio, setDataInicio] = useState(() => intervaloMes(0).inicio);
  const [dataFim, setDataFim] = useState(hojeBrasilia);
  const [periodoSugerido, setPeriodoSugerido] = useState(false);
  const [conf, setConf] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const [erroConf, setErroConf] = useState("");
  const [recarregar, setRecarregar] = useState(0);
  const [escolhidas, setEscolhidas] = useState([]);
  const [donoMalote, setDonoMalote] = useState({});
  const [manual, setManual] = useState({});
  const [verOutras, setVerOutras] = useState(false);
  const [observacoes, setObservacoes] = useState("");
  const [conferidoPorId, setConferidoPorId] = useState("");
  const [comprovanteUrl, setComprovanteUrl] = useState("");
  const [enviandoComprovante, setEnviandoComprovante] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [versaoLista, setVersaoLista] = useState(0);

  useEffect(() => {
    api
      .get("/shoppings")
      .then(({ data }) => setShoppings((Array.isArray(data) ? data : data?.shoppings || []).filter((s) => s.ativo !== false)))
      .catch(() => setShoppings([]));
  }, []);

  const lojasDoShopping = useMemo(
    () => (lojas || []).filter((l) => !shoppingSelecionado || l.shoppingId === shoppingSelecionado),
    [lojas, shoppingSelecionado],
  );

  const escolherShopping = (id) => {
    setShoppingSelecionado(id);
    const loja = (lojas || []).find((l) => l.id === lojaSelecionada);
    if (id && loja && loja.shoppingId !== id) setLojaSelecionada("");
  };
  const escolherLoja = useCallback(
    (id) => {
      setLojaSelecionada(id);
      setPeriodoSugerido(false);
      setResultado(null);
      const loja = (lojas || []).find((l) => l.id === id);
      if (loja?.shoppingId) setShoppingSelecionado(loja.shoppingId);
    },
    [lojas],
  );
  const escolherPelaLista = useCallback(
    (m) => {
      escolherLoja(m.loja.id);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [escolherLoja],
  );

  // Conferência da loja inteira
  useEffect(() => {
    if (!lojaSelecionada || !dataInicio || !dataFim || dataInicio > dataFim) {
      setConf(null);
      return undefined;
    }
    let ativo = true;
    setCarregando(true);
    setErroConf("");
    const t = setTimeout(() => {
      api
        .get("/registro-dinheiro/conferencia-loja", { params: { lojaId: lojaSelecionada, inicio: dataInicio, fim: dataFim } })
        .then(({ data }) => {
          if (!ativo) return;
          setConf(data);
          const doDinheiro = data.maquinas.filter(pegaDinheiro);
          // Já marcadas: as com Blynk/Vending Pago e as que têm malote dela
          const comMalote = new Set(data.malotes.map((m) => String(m.maquinaId || "")));
          setEscolhidas(data.maquinas.filter((c) => c.fonte || comMalote.has(String(c.maquina.id))).map((c) => c.maquina.id));
          // Malote vai para a máquina escolhida no cadastro dele; sem ela, vai
          // sozinho quando só uma máquina da loja pega dinheiro
          const dono = doDinheiro.length === 1 ? doDinheiro[0].maquina.id : "";
          const naLoja = new Set(data.maquinas.map((c) => String(c.maquina.id)));
          setDonoMalote(
            Object.fromEntries(
              data.malotes.map((m) => [m.id, m.maquinaId && naLoja.has(String(m.maquinaId)) ? m.maquinaId : dono]),
            ),
          );
          setManual({});
        })
        .catch((e) => ativo && (setConf(null), setErroConf(e?.response?.data?.error || "Não foi possível buscar os valores da loja.")))
        .finally(() => ativo && setCarregando(false));
    }, 250);
    return () => {
      ativo = false;
      clearTimeout(t);
    };
  }, [lojaSelecionada, dataInicio, dataFim, recarregar]);

  // Período sugerido (uma vez por loja): dia seguinte ao último fechamento
  // mais antigo entre as máquinas com Blynk/Vending Pago (se todas já têm)
  const sugestaoUltimo = useMemo(() => {
    const comFonte = (conf?.maquinas || []).filter((c) => c.fonte);
    // Alguma nunca fechada: fica no período escolhido (Este mês)
    if (!comFonte.length || comFonte.some((c) => !c.ultimoFim)) return null;
    const fins = comFonte.map((c) => diaBrasilia(c.ultimoFim));
    const proximo = somarDias(fins.sort()[0], 1);
    return proximo <= hojeBrasilia() ? proximo : hojeBrasilia();
  }, [conf]);
  useEffect(() => {
    if (!conf || periodoSugerido) return;
    setPeriodoSugerido(true);
    if (sugestaoUltimo && (sugestaoUltimo !== dataInicio || dataFim !== hojeBrasilia())) {
      setDataInicio(sugestaoUltimo);
      setDataFim(hojeBrasilia());
    }
  }, [conf, periodoSugerido, sugestaoUltimo, dataInicio, dataFim]);

  const maquinasConf = useMemo(() => conf?.maquinas || [], [conf]);
  const principais = maquinasConf.filter((c) => c.fonte || c.maquina.tipo === "TROCADORA");
  const outras = maquinasConf.filter((c) => !c.fonte && c.maquina.tipo !== "TROCADORA");
  const malotes = useMemo(() => conf?.malotes || [], [conf]);

  const dinheiroMaloteDe = (id) =>
    malotes.filter((m) => donoMalote[m.id] === id).reduce((t, m) => t + numeroOuZero(m.valorContado), 0);
  const qtdMalotesDe = (id) => malotes.filter((m) => donoMalote[m.id] === id).length;
  const dinheiroDe = (id) => (qtdMalotesDe(id) > 0 ? dinheiroMaloteDe(id) : numeroOuZero(manual[id]?.dinheiro));
  const cartaoDe = (c) => (c.fonte ? numeroOuZero(c.cartaoPix) : numeroOuZero(manual[c.maquina.id]?.cartao));

  const alternarMaquina = (id, marcar) => {
    setEscolhidas((atual) => (marcar ? [...new Set([...atual, id])] : atual.filter((x) => x !== id)));
    if (!marcar) setDonoMalote((d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v === id ? "" : v])));
  };
  const mudarManual = (id, campo) => setManual((m) => ({ ...m, [id]: { ...(m[id] || {}), ...campo } }));

  const selecionadas = maquinasConf.filter((c) => escolhidas.includes(c.maquina.id));
  const resumo = selecionadas.reduce(
    (t, c) => {
      t.malote += dinheiroDe(c.maquina.id);
      t.cartao += cartaoDe(c);
      if (c.fonte) {
        t.maquina += numeroOuZero(c.dinheiroMaquina);
        t.comparavel += dinheiroDe(c.maquina.id);
      }
      return t;
    },
    { malote: 0, cartao: 0, maquina: 0, comparavel: 0 },
  );
  const diferencaLoja = selecionadas.some((c) => c.fonte) ? Number((resumo.comparavel - resumo.maquina).toFixed(2)) : null;
  const malotesSemDono = malotes.filter((m) => !donoMalote[m.id]);

  const atalhos = [
    ["Este mês", () => intervaloMes(0)],
    [`Mês passado (${nomeMes(-1)})`, () => intervaloMes(-1)],
    ...(sugestaoUltimo ? [["Desde o último fechamento", () => ({ inicio: sugestaoUltimo, fim: hojeBrasilia() })]] : []),
  ];

  const handleSelecionarComprovante = async (e) => {
    const arquivo = e.target.files?.[0];
    if (!arquivo) return;
    try {
      setEnviandoComprovante(true);
      setComprovanteUrl(await enviarImagemParaCloudinary(arquivo));
    } catch {
      aviso("Erro no upload", "Não foi possível enviar a foto. Tente novamente.");
    } finally {
      setEnviandoComprovante(false);
      e.target.value = "";
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    registrar(selecionadas);
  };

  // Registra as máquinas da lista (uma só ou todas as marcadas): mostra
  // todas de uma vez na confirmação e salva um fechamento por máquina
  const registrar = async (lista) => {
    const selecionadas = lista;
    if (!lojaSelecionada || !conf) {
      aviso("Falta escolher", "Escolha a loja e espere os valores carregarem.");
      return;
    }
    if (!dataInicio || !dataFim || dataInicio > dataFim || dataFim > hojeBrasilia()) {
      aviso("Período inválido", "Confira as datas: o início não pode ser depois do fim, e o fim não pode ser no futuro.");
      return;
    }
    if (!selecionadas.length) {
      aviso("Nenhuma máquina", "Marque pelo menos uma máquina para fechar.");
      return;
    }
    if (enviandoComprovante) {
      aviso("Aguarde", "A foto ainda está sendo enviada.");
      return;
    }

    // Resumo + avisos (malote sem dono, repetidos, data do Vending Pago)
    const linhas = selecionadas
      .map((c) => {
        const d = c.fonte ? Number((dinheiroDe(c.maquina.id) - numeroOuZero(c.dinheiroMaquina)).toFixed(2)) : null;
        return `<tr><td style="text-align:left;padding:2px 6px"><b>${c.maquina.codigo}</b></td><td style="text-align:right;padding:2px 6px">${reais(
          dinheiroDe(c.maquina.id),
        )}</td><td style="text-align:right;padding:2px 6px">${c.fonte ? reais(c.dinheiroMaquina) : "—"}</td><td style="text-align:right;padding:2px 6px">${textoDiferenca(d)}</td></tr>`;
      })
      .join("");
    const partes = [
      `<table style="width:100%;font-size:13px"><tr style="color:#6b7280"><th style="text-align:left;padding:2px 6px">Máquina</th><th style="text-align:right;padding:2px 6px">Malote</th><th style="text-align:right;padding:2px 6px">Na máquina</th><th style="text-align:right;padding:2px 6px">Diferença</th></tr>${linhas}</table>`,
    ];
    if (malotesSemDono.length) {
      partes.push(
        `<p style="text-align:left;margin-top:10px">🔒 <b>${malotesSemDono.length} malote(s) sem máquina</b> (${malotesSemDono
          .map((m) => rotuloMalote(m))
          .join(", ")}) ficam livres para um próximo fechamento.</p>`,
      );
    }
    const repetidas = selecionadas.filter((c) => c.jaFechado?.length);
    if (repetidas.length) {
      partes.push(
        `<p style="text-align:left;margin-top:10px">⚠️ <b>Já têm fechamento neste período:</b><br>${repetidas
          .map((c) => `• ${c.maquina.codigo}: ${c.jaFechado.map((f) => periodoBr(f)).join(", ")}`)
          .join("<br>")}</p>`,
      );
    }
    const vendPago = selecionadas.filter((c) => c.fonte === "VENDPAGO" || (c.maquina.tipo !== "TROCADORA" && !c.fonte));
    if (vendPago.length) {
      partes.push(
        `<p style="text-align:left;margin-top:10px">💳 <b>Vending Pago</b> — dados atualizados em:<br>${vendPago
          .map((c) => `• ${c.maquina.codigo}: ${c.atualizadoEm ? `${dataHoraBr(c.atualizadoEm)} (${haQuanto(c.atualizadoEm)})` : "nunca trazidos"}`)
          .join("<br>")}<br>Vendas depois disso não entram na conta.</p><p style="text-align:left;font-size:13px;margin-top:6px">Para atualizar antes de registrar:</p>${htmlPassosVendPago()}`,
      );
    }
    const seguir = await confirmar({
      title: `Fechar ${selecionadas.length} máquina(s) de ${conf.loja.nome}?`,
      html: partes.join(""),
      confirmButtonText: repetidas.length ? "Lançar mesmo assim" : "Registrar",
      cancelButtonText: "Voltar",
      icon: repetidas.length ? "warning" : "question",
    });
    if (!seguir) return;

    setSalvando(true);
    const salvas = new Set();
    const feitos = [];
    for (const c of selecionadas) {
      const id = c.maquina.id;
      try {
        const { data } = await api.post("/registro-dinheiro", {
          loja: lojaSelecionada,
          maquina: id,
          registrarTotalLoja: false,
          inicio: `${dataInicio}T00:00:00-03:00`,
          fim: `${dataFim}T23:59:59-03:00`,
          valorDinheiro: Number(dinheiroDe(id).toFixed(2)),
          valorCartaoPix: Number(cartaoDe(c).toFixed(2)),
          valorBlink: 0,
          quantidadeFichasBlink: null,
          observacoes: observacoes.trim() === "" ? null : observacoes.trim(),
          conferidoPorId: conferidoPorId || null,
          comprovanteUrl: comprovanteUrl.trim() === "" ? null : comprovanteUrl.trim(),
          gastosVariaveis: [],
          maloteIds: malotes.filter((m) => donoMalote[m.id] === id).map((m) => m.id),
        });
        feitos.push({ codigo: c.maquina.codigo, ok: true, diferenca: c.fonte ? Number(data?.diferenca || 0) : null });
        salvas.add(id);
      } catch (err) {
        feitos.push({ codigo: c.maquina.codigo, ok: false, erro: err?.response?.data?.error || "erro ao salvar" });
      }
    }
    setSalvando(false);
    setResultado(feitos);
    setEscolhidas((atual) => atual.filter((x) => !salvas.has(x)));
    setVersaoLista((v) => v + 1);
    setRecarregar((v) => v + 1);
    setObservacoes("");
    setComprovanteUrl("");
    if (aoTerminar) aoTerminar();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <FechamentosFeitos versao={versaoLista} aoEscolher={escolherPelaLista} />

      {/* 1. Onde */}
      <div className="rounded-lg border border-orange-100 bg-orange-50/60 p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-orange-800">
          <span className="text-lg">🏬</span> 1. Shopping e loja
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">Shopping (opcional)</label>
            <SelectBusca
              opcoes={shoppings.map((s) => ({ valor: s.id, rotulo: s.nome }))}
              valor={shoppingSelecionado}
              aoMudar={escolherShopping}
              opcaoVazia="Todos os shoppings"
              placeholder="Buscar shopping"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">Loja</label>
            <SelectBusca
              opcoes={lojasDoShopping.map((l) => ({ valor: l.id, rotulo: rotuloPonto(l) }))}
              valor={lojaSelecionada}
              aoMudar={escolherLoja}
              placeholder="Selecione a loja"
              required
            />
          </div>
        </div>
        <p className="mt-2 text-xs text-gray-600">
          Aparecem todas as trocadoras (⚡ Blynk) e máquinas que pegam dinheiro (💳 Vending Pago) da loja. Marque as que quer fechar.
        </p>
      </div>

      {/* 2. Período */}
      <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-blue-800">
          <span className="text-lg">📅</span> 2. Data do fechamento
        </h3>
        <div className="mb-3 flex flex-wrap gap-2">
          {atalhos.map(([rotulo, calcular]) => {
            const { inicio, fim } = calcular();
            const ativo = inicio === dataInicio && fim === dataFim;
            return (
              <button
                key={rotulo}
                type="button"
                onClick={() => {
                  setDataInicio(inicio);
                  setDataFim(fim);
                }}
                className={`rounded-full px-3 py-1 text-sm font-semibold transition ${ativo ? "bg-blue-600 text-white" : "bg-white text-blue-800 ring-1 ring-blue-200 hover:bg-blue-100"}`}
              >
                {rotulo}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">Início</label>
            <div className="flex items-center gap-2">
              <input type="date" className="input-field" value={dataInicio} max={hojeBrasilia()} onChange={(e) => setDataInicio(e.target.value)} required />
              <span className="rounded-md bg-white px-2 py-1 text-sm font-semibold text-gray-500 ring-1 ring-gray-200">00:00</span>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">Fim</label>
            <div className="flex items-center gap-2">
              <input type="date" className="input-field" value={dataFim} max={hojeBrasilia()} onChange={(e) => setDataFim(e.target.value)} required />
              <span className="rounded-md bg-white px-2 py-1 text-sm font-semibold text-gray-500 ring-1 ring-gray-200">23:59</span>
            </div>
          </div>
        </div>
        <p className="mt-2 text-xs text-gray-500">
          Horário de Brasília. {sugestaoUltimo ? `O início já vem no dia seguinte ao último fechamento (${dataBr(sugestaoUltimo)}).` : ""}
        </p>
      </div>

      {/* 3. Conferência da loja */}
      <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-emerald-800">
          <span className="text-lg">🔎</span> 3. Conferência automática
        </h3>
        {!lojaSelecionada ? (
          <p className="text-sm text-gray-500">Escolha a loja: o sistema traz os malotes e o que cada máquina marcou.</p>
        ) : carregando && !conf ? (
          <p className="animate-pulse text-sm text-gray-500">Buscando malotes, Blynk e Vending Pago da loja…</p>
        ) : erroConf ? (
          <p className="text-sm text-red-600">{erroConf}</p>
        ) : conf ? (
          <div className={`space-y-3 ${carregando ? "opacity-60" : ""}`}>
            {resultado && (
              <div className="rounded-xl border border-emerald-300 bg-emerald-100 p-3 text-sm text-emerald-900">
                <b>Fechamentos salvos:</b>{" "}
                {resultado.map((r) => (
                  <span key={r.codigo} className={`mr-2 ${r.ok ? "" : "text-red-700"}`}>
                    {r.ok ? "✅" : "❌"} {r.codigo}
                    {r.ok ? (r.diferenca !== null && Math.abs(r.diferenca) >= 0.01 ? ` (dif. ${reais(r.diferenca)})` : "") : ` — ${r.erro}`}
                  </span>
                ))}
              </div>
            )}

            {/* Resumo da loja */}
            {selecionadas.length > 0 && (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  ["💰 Malotes", reais(resumo.malote)],
                  ["🖥️ Nas máquinas", selecionadas.some((c) => c.fonte) ? reais(resumo.maquina) : "—"],
                  ["⚖️ Diferença", textoDiferenca(diferencaLoja), corDiferenca(diferencaLoja)],
                  ["💳 Cartão e Pix", reais(resumo.cartao)],
                ].map(([titulo, valor, cor]) => (
                  <div key={titulo} className="min-w-0 rounded-xl border border-gray-200 bg-white p-2">
                    <div className="text-[11px] font-semibold uppercase text-gray-500">{titulo}</div>
                    <div className={`truncate text-lg font-extrabold ${cor || "text-gray-900"}`}>{valor}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Fichas: trocadoras x lançadas */}
            {conf.fichas && (
              <div
                className={`rounded-xl border p-3 text-sm ${
                  conf.fichas.diferenca === null ? "border-gray-200 bg-white" : Math.abs(conf.fichas.diferenca) === 0 ? "border-emerald-300 bg-emerald-50" : "border-amber-300 bg-amber-50"
                }`}
              >
                <div className="font-bold text-gray-800">🪙 Fichas da loja no período</div>
                <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1">
                  <span>
                    Trocadoras soltaram: <b>{conf.fichas.exato ? "" : "≈ "}{conf.fichas.trocadoras.toLocaleString("pt-BR")}</b>
                  </span>
                  <span>
                    Lançadas no sistema (movimentações): <b>{conf.fichas.lancadas.toLocaleString("pt-BR")}</b>
                  </span>
                  <span>
                    Diferença:{" "}
                    <b className={conf.fichas.diferenca === 0 ? "text-emerald-700" : "text-red-700"}>
                      {conf.fichas.diferenca === null
                        ? "—"
                        : conf.fichas.diferenca === 0
                          ? "Bate ✅"
                          : `${conf.fichas.diferenca > 0 ? "+" : ""}${conf.fichas.diferenca.toLocaleString("pt-BR")} fichas`}
                    </b>
                  </span>
                </div>
                <p className="mt-1 text-xs text-gray-500">
                  {conf.fichas.exato
                    ? "Fichas exatas: é o fechamento do mês passado gravado na trocadora."
                    : "Fichas das trocadoras estimadas pelo valor vendido (com o bônus dos combos do mês passado). Para número exato, feche o mês passado inteiro."}
                  {conf.fichas.diferenca !== null && conf.fichas.diferenca < 0 && " Menos fichas lançadas do que soltas: falta lançar coleta ou ficha ficou com o cliente."}
                  {conf.fichas.semBlynk > 0 && ` ${conf.fichas.semBlynk} trocadora(s) sem Blynk ligado não entram na conta.`}
                </p>
              </div>
            )}

            {/* Máquinas */}
            {principais.length === 0 && (
              <p className="text-sm text-amber-700">Esta loja não tem trocadora nem máquina ligada ao Vending Pago.</p>
            )}
            <div className="space-y-2">
              {principais.map((c) => (
                <CartaoMaquina
                  key={c.maquina.id}
                  c={c}
                  escolhida={escolhidas.includes(c.maquina.id)}
                  aoEscolher={(v) => alternarMaquina(c.maquina.id, v)}
                  dinheiroMalote={dinheiroMaloteDe(c.maquina.id) || numeroOuZero(manual[c.maquina.id]?.dinheiro)}
                  qtdMalotes={qtdMalotesDe(c.maquina.id)}
                  manual={manual[c.maquina.id] || {}}
                  aoManual={(campo) => mudarManual(c.maquina.id, campo)}
                  aoRegistrar={() => registrar([c])}
                  ocupado={salvando || carregando}
                />
              ))}
            </div>
            {outras.length > 0 && (
              <div>
                <button type="button" onClick={() => setVerOutras((v) => !v)} className="text-xs font-semibold text-gray-600 underline">
                  {verOutras ? "Esconder" : "Mostrar"} outras {outras.length} máquina(s) da loja sem Blynk/Vending Pago
                </button>
                {verOutras && (
                  <div className="mt-2 space-y-2">
                    {outras.map((c) => (
                      <CartaoMaquina
                        key={c.maquina.id}
                        c={c}
                        escolhida={escolhidas.includes(c.maquina.id)}
                        aoEscolher={(v) => alternarMaquina(c.maquina.id, v)}
                        dinheiroMalote={dinheiroMaloteDe(c.maquina.id) || numeroOuZero(manual[c.maquina.id]?.dinheiro)}
                        qtdMalotes={qtdMalotesDe(c.maquina.id)}
                        manual={manual[c.maquina.id] || {}}
                        aoManual={(campo) => mudarManual(c.maquina.id, campo)}
                        aoRegistrar={() => registrar([c])}
                        ocupado={salvando || carregando}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Malotes */}
            <div className="rounded-xl border border-gray-200 bg-white p-3">
              <div className="mb-2 text-sm font-bold text-gray-700">🔒 Malotes contados de {conf.loja.nome}</div>
              {malotes.length === 0 ? (
                <p className="text-sm text-gray-500">Nenhum malote contado e livre nesta loja. Se contou dinheiro fora do malote, digite no cartão da máquina.</p>
              ) : (
                <div className="space-y-1">
                  {malotes.map((m) => (
                    <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-2 py-1.5 hover:bg-gray-50">
                      <span className="text-sm">
                        {m.numeroMalote ? <>Malote <b>{m.numeroMalote}</b> · lacre </> : "Lacre "}<b>{m.numeroLacre}</b> <span className="text-xs text-gray-500">contado em {dataBr(m.dataContagem)}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <span className="font-semibold tabular-nums">{reais(m.valorContado)}</span>
                        <select
                          className="select-field py-1 text-sm"
                          value={donoMalote[m.id] || ""}
                          onChange={(e) => setDonoMalote((d) => ({ ...d, [m.id]: e.target.value }))}
                        >
                          <option value="">— de qual máquina? —</option>
                          {selecionadas.map((c) => (
                            <option key={c.maquina.id} value={c.maquina.id}>
                              {c.maquina.tipo === "TROCADORA" ? "⚡" : "🎮"} {c.maquina.codigo}
                            </option>
                          ))}
                        </select>
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {malotesSemDono.length > 0 && malotes.length > 0 && (
                <p className="mt-2 text-xs text-amber-700">
                  {malotesSemDono.length} malote(s) sem máquina: escolha de qual trocadora/máquina é cada um.
                </p>
              )}
            </div>
          </div>
        ) : null}
      </div>

      {/* 4. Quem conferiu e foto */}
      <div className="rounded-lg border border-violet-100 bg-violet-50/70 p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-violet-800">
          <span className="text-lg">✍️</span> 4. Conferido por
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">👤 Quem conferiu (opcional)</label>
            <SelectBusca
              opcoes={(usuarios || []).map((usuario) => ({ valor: usuario.id, rotulo: usuario.nome ?? "" }))}
              valor={conferidoPorId}
              aoMudar={setConferidoPorId}
              opcaoVazia="Ninguém conferiu junto"
              placeholder="Buscar pessoa"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">📸 Foto/comprovante (opcional)</label>
            <input
              type="file"
              accept="image/*"
              onChange={handleSelecionarComprovante}
              disabled={enviandoComprovante}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-orange-500"
            />
            {enviandoComprovante && <p className="mt-1 text-xs text-gray-500">Enviando foto...</p>}
            {!enviandoComprovante && comprovanteUrl && (
              <div className="mt-2 flex items-center gap-3">
                <img src={comprovanteUrl} alt="Comprovante" className="h-14 w-14 rounded-lg border border-gray-300 object-cover" />
                <span className="text-xs font-semibold text-emerald-700">✅ Foto anexada</span>
                <button type="button" onClick={() => setComprovanteUrl("")} className="text-xs font-bold text-red-600 hover:text-red-700">
                  Remover
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="mt-3">
          <label className="mb-1 block text-sm font-bold text-gray-700">📝 Observações (vão em todos os fechamentos)</label>
          <textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} className="input-field min-h-22.5" rows={3} />
        </div>
      </div>

      <p className="text-xs text-gray-500">
        Cada máquina marcada vira um fechamento. O total da loja no relatório é a soma das trocadoras; máquinas geradoras de dinheiro (avulsas) aparecem
        separadas. Gastos variáveis são lançados na tela Gastos Variáveis.
      </p>

      <button type="submit" className="btn-primary w-full" disabled={salvando || carregando || !conf || !selecionadas.length}>
        {salvando ? "Salvando…" : `🎁 Registrar todas as marcadas (${selecionadas.length})`}
      </button>
    </form>
  );
};

export default RegistrarDinheiro;
