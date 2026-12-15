import { useCallback, useEffect, useMemo, useState } from "react";
import { nomeProduto } from "../utils/produtos";
import { useLocation } from "react-router-dom";
import api from "../services/api";
import { hojeBrasilia } from "../utils/tarefas";
import { useAuth } from "../contexts/AuthContext";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageLoader } from "../components/Loading";
import { AlertBox, Modal, PageHeader } from "../components/UIComponents";
import { filtrarLojasOperacionais } from "../utils/lojas";
import { SelectBusca } from "../components/SelectBusca";
import { useEstadoTela } from "../utils/lembrarTela";
import Transportadores from "../components/Transportadores";
import { pode } from "../utils/perfis";

// Envios: histórico com filtros (situação, loja, período e busca), cada envio
// numa linha enxuta que abre os detalhes; "Montar envio" fica numa janela.

const STATUS_LACRE = {
  SEPARADO: { label: "Separado", cor: "bg-amber-100 text-amber-800" },
  EM_TRANSITO: { label: "Em trânsito", cor: "bg-sky-100 text-sky-800" },
  CONFERIDO: { label: "Conferido", cor: "bg-emerald-100 text-emerald-800" },
};

// Situação do envio (a partir dos lacres)
const SITUACOES = [
  { chave: "BAIXA", rotulo: "Para dar baixa", icone: "📦", cor: "border-amber-300 bg-amber-50 text-amber-900" },
  { chave: "TRANSITO", rotulo: "Em trânsito", icone: "🚚", cor: "border-sky-300 bg-sky-50 text-sky-900" },
  { chave: "PROBLEMA", rotulo: "Com problema", icone: "⚠️", cor: "border-rose-300 bg-rose-50 text-rose-900" },
  { chave: "CONFERIDO", rotulo: "Conferidos", icone: "✅", cor: "border-emerald-300 bg-emerald-50 text-emerald-900" },
  { chave: "TODOS", rotulo: "Todos", icone: "📋", cor: "border-gray-300 bg-white text-gray-900" },
];

const situacaoDoEnvio = (envio) => {
  const lacres = envio.lacres || [];
  if (!envio.despachadoEm) return "BAIXA";
  if (lacres.length && lacres.every((l) => l.status === "CONFERIDO")) return "CONFERIDO";
  return "TRANSITO";
};
const tentativasErradas = (envio) => (envio.lacres || []).reduce((t, l) => t + (l.tentativas || []).length, 0);
// "Com problema" = ainda em trânsito e alguém já digitou número errado.
const ehProblema = (envio) => tentativasErradas(envio) > 0 && situacaoDoEnvio(envio) === "TRANSITO";

const PERIODOS = [
  { chave: "7", rotulo: "7 dias" },
  { chave: "30", rotulo: "30 dias" },
  { chave: "MES", rotulo: "Este mês" },
  { chave: "90", rotulo: "90 dias" },
  { chave: "TUDO", rotulo: "Tudo" },
  { chave: "DATAS", rotulo: "Escolher datas" },
];
const menosDias = (dias) => new Date(Date.now() - 3 * 3600 * 1000 - dias * 86400 * 1000).toISOString().slice(0, 10);
const datasDoPeriodo = (periodo, inicio, fim) => {
  const hoje = hojeBrasilia();
  if (periodo === "TUDO") return {};
  if (periodo === "MES") return { dataInicio: `${hoje.slice(0, 7)}-01`, dataFim: hoje };
  if (periodo === "DATAS") return { ...(inicio ? { dataInicio: inicio } : {}), ...(fim ? { dataFim: fim } : {}) };
  return { dataInicio: menosDias(Number(periodo) - 1), dataFim: hoje };
};

const dataHora = (valor) =>
  valor ? new Date(valor).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "-";
const dataCurta = (valor) => (valor ? new Date(valor).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }) : "-");
const numeroLacrePendente = (numero) => String(numero || "").startsWith("PENDENTE-");
const nomeLacre = (numero) => (numeroLacrePendente(numero) ? "sem número ainda" : numero);
const normalizar = (texto) =>
  String(texto || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const quemLeva = (envio) =>
  envio.visita
    ? `🗓️ ${envio.visita.responsavel?.nome || "pessoa"} · ${String(envio.visita.data || "").split("-").reverse().join("/")}`
    : envio.roteiro
      ? `🚚 rota ${envio.roteiro.nome}`
      : envio.transportador?.nome
        ? `🚚 ${envio.transportador.nome}`
        : "-";
const totalPremios = (envio) =>
  (envio.lacres || []).reduce((t, l) => t + (l.itens || []).reduce((s, i) => s + Number(i.quantidade || 0), 0), 0);

const novoLacreVazio = () => ({ numero: "", produtoId: "", quantidade: "" });

export default function Envios() {
  const { usuario, loading: authLoading } = useAuth();
  // Cadastro de transportadores (editar/excluir: Admin/Dev ou quem ganhou a permissão)
  const podeCriarTransportador = pode(usuario, "transportadores.criar");
  const podeEditarTransportador = pode(usuario, "transportadores.editar");
  const podeExcluirTransportador = pode(usuario, "transportadores.excluir");
  // Editar/excluir envio: Admin/Dev (ou quem ganhou a permissão)
  const podeEditarEnvio = pode(usuario, "envios.editar");
  const podeExcluirEnvio = pode(usuario, "envios.excluir");
  const podeCorrigirConferido = pode(usuario, "envios.corrigirLacreConferido");
  const [transportadoresAberto, setTransportadoresAberto] = useState(false);
  const location = useLocation();
  const prefill = location.state;

  const [envios, setEnvios] = useState([]);
  const [lojas, setLojas] = useState([]);
  const [transportadores, setTransportadores] = useState([]);
  const [pessoas, setPessoas] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  // Filtros (ficam guardados ao sair e voltar)
  const [situacao, setSituacao] = useEstadoTela("situacao", "TODOS");
  const [periodo, setPeriodo] = useEstadoTela("periodo", "30");
  const [dataInicio, setDataInicio] = useEstadoTela("dataInicio", "");
  const [dataFim, setDataFim] = useEstadoTela("dataFim", "");
  const [filtroLoja, setFiltroLoja] = useEstadoTela("filtroLoja", "");
  const [busca, setBusca] = useEstadoTela("busca", "");

  const [aberto, setAberto] = useState(null);
  const [montando, setMontando] = useState(Boolean(prefill?.produtoId || prefill?.lojaDestinoId));

  const carregarEnvios = useCallback(async () => {
    setAtualizando(true);
    try {
      const params = { ...datasDoPeriodo(periodo, dataInicio, dataFim), ...(filtroLoja ? { lojaDestinoId: filtroLoja } : {}) };
      const { data } = await api.get("/envios", { params });
      setEnvios(Array.isArray(data) ? data : []);
    } catch (e) {
      setErro(e.response?.data?.error || "Erro ao carregar os envios");
    } finally {
      setAtualizando(false);
      setCarregando(false);
    }
  }, [periodo, dataInicio, dataFim, filtroLoja]);

  useEffect(() => {
    if (authLoading) return;
    carregarEnvios();
  }, [authLoading, carregarEnvios]);

  const carregarTransportadores = useCallback(
    () => api.get("/transportadores").then((r) => setTransportadores(Array.isArray(r.data) ? r.data : [])).catch(() => {}),
    [],
  );

  useEffect(() => {
    if (authLoading) return;
    Promise.all([
      api.get("/lojas").then((r) => setLojas(filtrarLojasOperacionais(Array.isArray(r.data) ? r.data : []))),
      carregarTransportadores(),
      api.get("/tarefas/opcoes").then((r) => setPessoas(Array.isArray(r.data?.usuarios) ? r.data.usuarios : [])).catch(() => {}),
      api.get("/produtos").then((r) => setProdutos(Array.isArray(r.data) ? r.data : [])),
    ]).catch((e) => setErro(e.response?.data?.error || "Erro ao carregar dados"));
  }, [authLoading, carregarTransportadores]);

  // Busca e contagem por situação (na lista do período/loja)
  const termo = normalizar(busca.trim());
  const daBusca = useMemo(
    () =>
      envios.filter((envio) => {
        if (!termo) return true;
        const texto = normalizar(
          [
            envio.lojaDestino?.nome,
            envio.transportador?.nome,
            envio.visita?.responsavel?.nome,
            envio.separadoPor?.nome,
            envio.observacao,
            ...(envio.lacres || []).flatMap((l) => [l.numero, ...(l.itens || []).map((i) => i.produto?.nome)]),
          ].join(" "),
        );
        return texto.includes(termo);
      }),
    [envios, termo],
  );
  const contagem = useMemo(() => {
    const c = { BAIXA: 0, TRANSITO: 0, PROBLEMA: 0, CONFERIDO: 0, TODOS: daBusca.length };
    for (const envio of daBusca) {
      const s = situacaoDoEnvio(envio);
      if (ehProblema(envio)) c.PROBLEMA += 1;
      if (s !== "PROBLEMA") c[s] += 1;
    }
    return c;
  }, [daBusca]);
  const lista = daBusca.filter((envio) =>
    situacao === "TODOS" ? true : situacao === "PROBLEMA" ? ehProblema(envio) : situacaoDoEnvio(envio) === situacao,
  );

  const depoisDeMudar = async (mensagem) => {
    if (mensagem) setAviso(mensagem);
    await carregarEnvios();
  };

  if (carregando || authLoading) return <PageLoader />;

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />

      <div className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title="Envios"
          subtitle="Do depósito para as lojas: monte, dê baixa e acompanhe a conferência"
          icon="📦"
          action={
            <div className="flex flex-wrap gap-2">
              {(podeEditarTransportador || podeExcluirTransportador) && (
                <button type="button" onClick={() => setTransportadoresAberto(true)} className="btn-secondary">
                  🚚 Transportadores
                </button>
              )}
              <button type="button" onClick={() => setMontando(true)} className="btn-primary">
                ➕ Montar envio
              </button>
            </div>
          }
        />

        {transportadoresAberto && (
          <Transportadores
            podeCriar={podeCriarTransportador}
            podeEditar={podeEditarTransportador}
            podeExcluir={podeExcluirTransportador}
            onFechar={() => setTransportadoresAberto(false)}
            onMudou={() => {
              carregarTransportadores();
              carregarEnvios();
            }}
          />
        )}

        {erro && <AlertBox type="error" message={erro} onClose={() => setErro("")} />}
        {aviso && <AlertBox type="success" message={aviso} onClose={() => setAviso("")} />}

        {/* Situação */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {SITUACOES.map((s) => (
            <button
              key={s.chave}
              type="button"
              onClick={() => setSituacao(s.chave)}
              className={`rounded-2xl border-2 px-3 py-3 text-left transition ${
                situacao === s.chave ? `${s.cor} shadow-md` : "border-transparent bg-white text-gray-600 hover:border-gray-200"
              }`}
            >
              <span className="block text-2xl font-black">{contagem[s.chave]}</span>
              <span className="block text-xs font-semibold">
                {s.icone} {s.rotulo}
              </span>
            </button>
          ))}
        </div>

        {/* Filtros */}
        <div className="card space-y-3">
          <div className="flex flex-col gap-3 md:flex-row">
            <div className="relative flex-1">
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="🔍 Buscar loja, nº do lacre, prêmio ou pessoa..."
                className="input-field w-full pr-9"
              />
              {busca && (
                <button type="button" onClick={() => setBusca("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  ✕
                </button>
              )}
            </div>
            <div className="md:w-64">
              <SelectBusca
                opcoes={lojas.map((loja) => ({ valor: loja.id, rotulo: loja.nome ?? "" }))}
                valor={filtroLoja}
                aoMudar={(valor) => setFiltroLoja(valor)}
                opcaoVazia="Todas as lojas"
                placeholder="Todas as lojas"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-gray-500">Período:</span>
            {PERIODOS.map((p) => (
              <button
                key={p.chave}
                type="button"
                onClick={() => setPeriodo(p.chave)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                  periodo === p.chave ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                }`}
              >
                {p.rotulo}
              </button>
            ))}
            {periodo === "DATAS" && (
              <span className="flex items-center gap-1">
                <input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} className="input-field py-1 text-xs" />
                <span className="text-xs text-gray-500">até</span>
                <input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} className="input-field py-1 text-xs" />
              </span>
            )}
            {atualizando && <span className="text-xs text-gray-400">atualizando...</span>}
          </div>
        </div>

        {/* Lista */}
        <div className="space-y-2">
          {lista.length === 0 ? (
            <div className="card text-center text-sm text-gray-500">
              Nenhum envio {situacao !== "TODOS" ? `"${SITUACOES.find((s) => s.chave === situacao)?.rotulo}" ` : ""}nesse filtro.
            </div>
          ) : (
            lista.map((envio) => (
              <LinhaEnvio
                key={envio.id}
                envio={envio}
                aberto={aberto === envio.id}
                aoAbrir={() => setAberto((atual) => (atual === envio.id ? null : envio.id))}
                aoMudar={depoisDeMudar}
                aoErro={setErro}
                podeEditar={podeEditarEnvio}
                podeExcluir={podeExcluirEnvio}
                podeCorrigirConferido={podeCorrigirConferido}
                transportadores={transportadores}
              />
            ))
          )}
        </div>
      </div>

      {montando && (
        <MontarEnvio
          prefill={prefill}
          lojas={lojas}
          pessoas={pessoas}
          produtos={produtos}
          transportadores={transportadores}
          setTransportadores={setTransportadores}
          onFechar={() => setMontando(false)}
          onCriado={async () => {
            setMontando(false);
            setSituacao("BAIXA");
            await depoisDeMudar("Envio montado. Agora é só dar baixa quando sair do depósito. 📦");
          }}
        />
      )}

      <Footer />
    </div>
  );
}

// ---------- Uma linha (abre os detalhes) ----------
function LinhaEnvio({ envio, aberto, aoAbrir, aoMudar, aoErro, podeEditar, podeExcluir, podeCorrigirConferido, transportadores = [] }) {
  const s = situacaoDoEnvio(envio);
  const info = SITUACOES.find((x) => x.chave === s);
  const lacres = envio.lacres || [];
  const conferidos = lacres.filter((l) => l.status === "CONFERIDO").length;
  const erradas = tentativasErradas(envio);
  const [numeros, setNumeros] = useState({});
  const [enviando, setEnviando] = useState(false);
  const [edicao, setEdicao] = useState(null); // { observacao, transportadorId, numeros: {id: numero} }

  const abrirEdicao = () =>
    setEdicao({
      observacao: envio.observacao || "",
      transportadorId: envio.transportadorId || "",
      numeros: Object.fromEntries(lacres.map((l) => [l.id, numeroLacrePendente(l.numero) ? "" : l.numero])),
    });

  const salvarEdicao = async () => {
    setEnviando(true);
    aoErro("");
    try {
      await api.put(`/envios/${envio.id}`, {
        observacao: edicao.observacao,
        transportadorId: edicao.transportadorId || null,
        lacres: lacres
          .filter((l) => l.status !== "CONFERIDO" && edicao.numeros[l.id])
          .map((l) => ({ id: l.id, numero: edicao.numeros[l.id] })),
      });
      setEdicao(null);
      await aoMudar("Envio salvo.");
    } catch (e) {
      aoErro(e.response?.data?.error || "Erro ao salvar o envio");
    } finally {
      setEnviando(false);
    }
  };

  const excluir = async () => {
    const desfaz = [];
    if (envio.despachadoEm) desfaz.push("os prêmios voltam para o Depósito Principal");
    if (conferidos > 0) desfaz.push(`o que a loja já conferiu (${conferidos} lacre(s)) sai do estoque dela`);
    const texto = `Excluir o envio para ${envio.lojaDestino?.nome || "a loja"}?${desfaz.length ? `\n\nO sistema desfaz: ${desfaz.join("; ")}.` : ""}`;
    if (!window.confirm(texto)) return;
    setEnviando(true);
    aoErro("");
    try {
      const { data } = await api.delete(`/envios/${envio.id}`);
      await aoMudar(data?.message || "Envio excluído.");
    } catch (e) {
      aoErro(e.response?.data?.error || "Erro ao excluir o envio");
    } finally {
      setEnviando(false);
    }
  };

  const darBaixa = async () => {
    setEnviando(true);
    aoErro("");
    try {
      await api.patch(`/envios/${envio.id}/despachar`, {
        lacres: lacres.map((l) => ({ id: l.id, numero: numeros[l.id] || (numeroLacrePendente(l.numero) ? "" : l.numero) })),
      });
      await aoMudar(`Baixa dada: o envio para ${envio.lojaDestino?.nome || "a loja"} saiu do depósito. 🚚`);
    } catch (e) {
      aoErro(e.response?.data?.error || "Erro ao dar baixa no envio");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className={`overflow-hidden rounded-2xl border bg-white shadow-sm transition ${aberto ? "border-gray-300 shadow-md" : "border-gray-100"}`}>
      <button type="button" onClick={aoAbrir} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-gray-50">
        <span className={`rounded-full border px-2 py-0.5 text-xs font-bold ${info.cor}`}>
          {info.icone} {s === "BAIXA" ? "Para dar baixa" : info.rotulo.replace(/s$/, "")}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-bold text-gray-900">{envio.lojaDestino?.nome || "-"}</span>
          <span className="block truncate text-xs text-gray-500">
            {dataCurta(envio.createdAt)} · {quemLeva(envio)} · {lacres.length} lacre{lacres.length === 1 ? "" : "s"} · {totalPremios(envio)} prêmio
            {totalPremios(envio) === 1 ? "" : "s"}
          </span>
        </span>
        {envio.despachadoEm && (
          <span className="flex items-center gap-2 text-xs text-gray-600">
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-gray-100">
              <span className="block h-full bg-emerald-500" style={{ width: `${lacres.length ? (conferidos / lacres.length) * 100 : 0}%` }} />
            </span>
            {conferidos}/{lacres.length} conferido{lacres.length === 1 ? "" : "s"}
          </span>
        )}
        {erradas > 0 && (
          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700" title="Números digitados errado na conferência">
            ✏️ {erradas} erro{erradas === 1 ? "" : "s"} de digitação
          </span>
        )}
        <span className="text-gray-400">{aberto ? "▲" : "▼"}</span>
      </button>

      {aberto && (
        <div className="space-y-4 border-t border-gray-100 bg-gray-50/50 px-4 py-4">
          {/* Linha do tempo */}
          <ol className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-gray-600">
            <li>
              📦 Montado {dataHora(envio.createdAt)} por <b>{envio.separadoPor?.nome || "-"}</b>
            </li>
            <li>
              {envio.despachadoEm ? (
                <>
                  🚚 Saiu {dataHora(envio.despachadoEm)} por <b>{envio.despachadoPor?.nome || "-"}</b>
                </>
              ) : (
                <span className="text-amber-700">🚚 Ainda não saiu do depósito</span>
              )}
            </li>
            {envio.despachadoEm && (
              <li>{conferidos === lacres.length && lacres.length ? "✅ Tudo conferido na loja" : `⏳ ${lacres.length - conferidos} lacre(s) esperando conferência`}</li>
            )}
          </ol>
          {envio.observacao && <p className="text-sm text-gray-700">📝 {envio.observacao}</p>}

          {/* Lacres */}
          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {lacres.map((lacre) => {
              const st = STATUS_LACRE[lacre.status] || STATUS_LACRE.SEPARADO;
              return (
                <div key={lacre.id} className="rounded-xl border border-gray-200 bg-white p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-gray-900">🔏 {nomeLacre(lacre.numero)}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${st.cor}`}>{st.label}</span>
                  </div>
                  <p className="mt-1 text-xs text-gray-600">
                    {(lacre.itens || []).map((i) => `${i.quantidade}× ${nomeProduto(i.produto) || "-"}`).join(", ")}
                  </p>
                  {lacre.status === "CONFERIDO" && (
                    <p className="mt-1 text-xs text-emerald-700">
                      ✅ {lacre.conferidoPor?.nome || "-"} · {dataHora(lacre.conferidoEm)}
                    </p>
                  )}
                  {(lacre.tentativas || []).length > 0 && (
                    <details className="mt-2 text-xs">
                      <summary className="cursor-pointer font-semibold text-rose-700">
                        ✏️ {lacre.tentativas.length} tentativa{lacre.tentativas.length === 1 ? "" : "s"} com número errado
                      </summary>
                      <ul className="mt-1 space-y-0.5 text-gray-600">
                        {lacre.tentativas.map((t, i) => (
                          <li key={i}>
                            <b>{t.numeroDigitado}</b> · {t.usuarioNome || "-"} · {dataHora(t.em)}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  {!envio.despachadoEm && (
                    <input
                      value={numeros[lacre.id] ?? (numeroLacrePendente(lacre.numero) ? "" : lacre.numero)}
                      onChange={(e) => setNumeros((n) => ({ ...n, [lacre.id]: e.target.value }))}
                      placeholder="Número do lacre que vai"
                      className="input-field mt-2 w-full py-1.5 text-sm"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {edicao && (
            <div className="space-y-3 rounded-xl border border-gray-200 bg-white p-3 text-sm">
              <p className="font-bold text-gray-800">✏️ Editar envio</p>
              <label className="block text-xs font-semibold text-gray-600">
                🚚 Transportador {envio.tarefaId && <span className="font-normal text-gray-400">(opcional: já tem a pessoa da visita)</span>}
                <select
                  value={edicao.transportadorId}
                  onChange={(e) => setEdicao((ed) => ({ ...ed, transportadorId: e.target.value }))}
                  className="select-field mt-1 w-full"
                >
                  <option value="">— nenhum —</option>
                  {transportadores.map((t) => (
                    <option key={t.id} value={t.id}>{t.nome}</option>
                  ))}
                  {envio.transportador && !transportadores.some((t) => t.id === envio.transportadorId) && (
                    <option value={envio.transportadorId}>{envio.transportador.nome}</option>
                  )}
                </select>
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {lacres.map((l) => (
                  <label key={l.id} className="block text-xs font-semibold text-gray-600">
                    🔏 Nº do lacre {l.status === "CONFERIDO" && <span className="font-normal text-gray-400">(já conferido)</span>}
                    <input
                      value={edicao.numeros[l.id] ?? ""}
                      disabled={l.status === "CONFERIDO" && !podeCorrigirConferido}
                      onChange={(e) => setEdicao((ed) => ({ ...ed, numeros: { ...ed.numeros, [l.id]: e.target.value } }))}
                      placeholder="Número do lacre"
                      className="input-field mt-1 py-1.5 text-sm disabled:bg-gray-100"
                    />
                  </label>
                ))}
              </div>
              <label className="block text-xs font-semibold text-gray-600">
                📝 Observação
                <input
                  value={edicao.observacao}
                  onChange={(e) => setEdicao((ed) => ({ ...ed, observacao: e.target.value }))}
                  className="input-field mt-1 py-1.5 text-sm"
                />
              </label>
              <p className="text-xs text-gray-500">Para mudar os prêmios, exclua o envio e monte de novo.</p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setEdicao(null)} className="btn-secondary px-3 py-1.5 text-sm">Cancelar</button>
                <button type="button" disabled={enviando} onClick={salvarEdicao} className="btn-primary px-4 py-1.5 text-sm">
                  {enviando ? "Salvando..." : "Salvar"}
                </button>
              </div>
            </div>
          )}

          {(podeEditar || podeExcluir) && !edicao && (
            <div className="flex flex-wrap justify-end gap-2">
              {podeEditar && (
                <button type="button" onClick={abrirEdicao} className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                  ✏️ Editar
                </button>
              )}
              {podeExcluir && (
                <button type="button" disabled={enviando} onClick={excluir} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-rose-600 hover:bg-rose-50">
                  🗑️ Excluir envio
                </button>
              )}
            </div>
          )}

          {!envio.despachadoEm && (
            <div className="flex flex-wrap items-center justify-end gap-3">
              <span className="text-xs text-gray-500">Dar baixa = saiu do depósito (o estoque sai do depósito e a loja passa a conferir o lacre).</span>
              <button type="button" disabled={enviando} onClick={darBaixa} className="btn-primary px-4 py-2 text-sm">
                {enviando ? "Dando baixa..." : "🚚 Dar baixa"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------- Montar envio (janela) ----------
function MontarEnvio({ prefill, lojas, pessoas, produtos, transportadores, setTransportadores, onFechar, onCriado }) {
  const [form, setForm] = useState({
    lojaDestinoId: prefill?.lojaDestinoId || "",
    transportadorId: "",
    entregadorId: "",
    dataEntrega: hojeBrasilia(),
    observacao: "",
    lacres: [prefill?.produtoId ? { numero: "", produtoId: prefill.produtoId, quantidade: prefill.quantidade || "" } : novoLacreVazio()],
  });
  const [novoTransportador, setNovoTransportador] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const mudar = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));
  const mudarLacre = (indice, campo, valor) =>
    setForm((f) => ({ ...f, lacres: f.lacres.map((l, i) => (i === indice ? { ...l, [campo]: valor } : l)) }));

  const cadastrarTransportador = async () => {
    const nome = novoTransportador.trim();
    if (!nome) return;
    try {
      const { data } = await api.post("/transportadores", { nome });
      setTransportadores((lista) => [...lista, data].sort((a, b) => a.nome.localeCompare(b.nome)));
      mudar("transportadorId", data.id);
      setNovoTransportador("");
    } catch (e) {
      setErro(e.response?.data?.error || "Erro ao cadastrar transportador");
    }
  };

  const salvar = async (evento) => {
    evento.preventDefault();
    if (!form.lojaDestinoId || (!form.transportadorId && !form.entregadorId)) {
      setErro("Escolha a loja e quem leva (uma pessoa num dia ou o transportador).");
      return;
    }
    if (form.lacres.some((l) => !l.produtoId || !(Number(l.quantidade) > 0))) {
      setErro("Em cada lacre, escolha o prêmio e a quantidade.");
      return;
    }
    setSalvando(true);
    setErro("");
    try {
      await api.post("/envios", {
        lojaDestinoId: form.lojaDestinoId,
        transportadorId: form.transportadorId || null,
        entregadorId: form.entregadorId || null,
        dataEntrega: form.entregadorId ? form.dataEntrega : null,
        observacao: form.observacao || null,
        lacres: form.lacres.map((l) => ({ numero: l.numero, itens: [{ produtoId: l.produtoId, quantidade: Number(l.quantidade) }] })),
      });
      await onCriado();
    } catch (e) {
      setErro(e.response?.data?.error || "Erro ao montar o envio");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal isOpen onClose={() => !salvando && onFechar()} title="📦 Montar envio" size="lg">
      <form onSubmit={salvar} className="space-y-5 text-left">
        {prefill?.produtoId && (
          <p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-900">Loja e prêmio já vieram da compra recebida. Falta o lacre e quem leva.</p>
        )}
        <section className="space-y-3">
          <h4 className="text-sm font-bold text-gray-700">1. Para onde e quem leva</h4>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <label className="block text-sm font-medium text-gray-700">
              Loja de destino *
              <SelectBusca
                opcoes={lojas.map((loja) => ({ valor: loja.id, rotulo: loja.nome ?? "" }))}
                valor={form.lojaDestinoId}
                aoMudar={(v) => mudar("lojaDestinoId", v)}
                opcaoVazia="Escolha a loja"
                placeholder="Escolha a loja"
              />
            </label>
            <label className="block text-sm font-medium text-gray-700">
              Observação
              <input value={form.observacao} onChange={(e) => mudar("observacao", e.target.value)} className="input-field mt-1 w-full" placeholder="Opcional" />
            </label>
            <div className="text-sm font-medium text-gray-700">
              🗓️ Uma pessoa nossa leva
              <SelectBusca
                opcoes={pessoas.map((p) => ({ valor: p.id, rotulo: p.nome }))}
                valor={form.entregadorId}
                aoMudar={(v) => mudar("entregadorId", v)}
                opcaoVazia="Ninguém nosso"
                placeholder="Buscar pessoa"
              />
              {form.entregadorId && (
                <input type="date" value={form.dataEntrega} onChange={(e) => mudar("dataEntrega", e.target.value)} className="input-field mt-2 w-full py-1.5" required />
              )}
              <span className="mt-1 block text-xs font-normal text-gray-500">Vira visita na agenda dela nesse dia.</span>
            </div>
            <div className="text-sm font-medium text-gray-700">
              🚚 Transportador {form.entregadorId && <span className="font-normal text-gray-400">(opcional)</span>}
              <SelectBusca
                opcoes={transportadores.map((t) => ({ valor: t.id, rotulo: t.nome ?? "" }))}
                valor={form.transportadorId}
                aoMudar={(v) => mudar("transportadorId", v)}
                opcaoVazia="Nenhum"
                placeholder="Escolha"
              />
              <div className="mt-2 flex gap-2">
                <input
                  value={novoTransportador}
                  onChange={(e) => setNovoTransportador(e.target.value)}
                  placeholder="Novo transportador"
                  className="input-field w-full py-1.5 text-sm"
                />
                <button type="button" onClick={cadastrarTransportador} disabled={!novoTransportador.trim()} className="btn-secondary whitespace-nowrap px-3 text-xs">
                  + Cadastrar
                </button>
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-2">
          <h4 className="text-sm font-bold text-gray-700">2. Lacres e prêmios</h4>
          {form.lacres.map((lacre, indice) => (
            <div key={indice} className="grid grid-cols-12 items-end gap-2 rounded-xl border border-gray-200 p-3">
              <label className="col-span-12 block text-xs font-medium text-gray-700 sm:col-span-3">
                Nº do lacre
                <input value={lacre.numero} onChange={(e) => mudarLacre(indice, "numero", e.target.value)} className="input-field mt-1 w-full py-1.5" placeholder="Pode ser depois" />
              </label>
              <div className="col-span-8 text-xs font-medium text-gray-700 sm:col-span-6">
                Prêmio *
                <SelectBusca
                  opcoes={produtos.map((p) => ({ valor: p.id, rotulo: nomeProduto(p), detalhe: p.codigo || undefined }))}
                  valor={lacre.produtoId}
                  aoMudar={(v) => mudarLacre(indice, "produtoId", v)}
                  opcaoVazia="Escolha"
                  placeholder="Buscar prêmio"
                  className="text-sm"
                />
              </div>
              <label className="col-span-3 block text-xs font-medium text-gray-700 sm:col-span-2">
                Qtd. *
                <input type="number" min="1" step="1" value={lacre.quantidade} onChange={(e) => mudarLacre(indice, "quantidade", e.target.value)} className="input-field mt-1 w-full py-1.5" />
              </label>
              <div className="col-span-1 flex justify-end">
                {form.lacres.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, lacres: f.lacres.filter((_, i) => i !== indice) }))}
                    className="rounded-lg px-2 py-2 text-rose-600 hover:bg-rose-50"
                    title="Tirar lacre"
                  >
                    ✕
                  </button>
                )}
              </div>
            </div>
          ))}
          <button type="button" onClick={() => setForm((f) => ({ ...f, lacres: [...f.lacres, novoLacreVazio()] }))} className="btn-secondary px-3 py-1.5 text-sm">
            + Outro lacre
          </button>
        </section>

        {erro && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{erro}</p>}
        <div className="flex justify-end gap-2 border-t pt-4">
          <button type="button" onClick={onFechar} disabled={salvando} className="btn-secondary">
            Cancelar
          </button>
          <button type="submit" disabled={salvando} className="btn-primary">
            {salvando ? "Salvando..." : "📦 Montar envio"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
