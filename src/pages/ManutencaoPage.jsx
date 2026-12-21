import { useEstadoTela } from "../utils/lembrarTela";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageLoader } from "../components/Loading";
import { PageHeader, Modal } from "../components/UIComponents";
import { SelectBusca } from "../components/SelectBusca";
import { SeletorPessoas } from "../components/SeletorPessoas";
import { useAuth } from "../contexts/AuthContext";
import { obterPerfil, pode, usePerfis } from "../utils/perfis";
import {
  STATUS_MANUTENCAO,
  ORDEM_STATUS,
  TIPOS_PROBLEMA,
  ACOES_HISTORICO,
  ehParaMim,
  situacaoCompraPeca,
} from "../utils/manutencao";
import { CampoDinheiro } from "../components/CampoDinheiro";
import { SeloUrgencia, SeletorUrgencia, bordaUrgencia } from "../components/Urgencia";
import { hojeBrasilia } from "../utils/dataBrasilia";

// Manutenção: qualquer um solicita; Cadastro/admin autoriza mandando para um
// setor (perfil) ou uma pessoa (quando eles mesmos abrem, já vai). Quem aceitar fica com
// ela (some pros outros). Quem aceitou conclui, pede serviço de terceiro ou
// diz que não consegue (vai pro admin reenviar). O admin finaliza lançando o
// gasto (obrigatório, pode ser R$ 0).
// Todo mundo acompanha as das lojas dele; Consultor/Gestor de vendas aceitam
// as das lojas deles; o chefe do setor escolhe quem faz. Dá pra juntar outra
// ocorrência numa aberta, editar e adicionar peças (checando o estoque; a que
// falta vira pedido de compra e muda o prazo). O histórico mostra as finalizadas.

const FORM_VAZIO = {
  lojaId: "",
  maquinaId: "",
  titulo: "",
  descricao: "",
  tipoProblema: "",
  prazo: "",
  urgencia: "BAIXA",
  destinoTipo: "setor",
  setor: "",
  destinatariosIds: [],
};

const mensagemDeErro = (erro, padrao) => erro?.response?.data?.error || padrao;
const dataHora = (valor) =>
  valor ? new Date(valor).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "-";
const dataCurta = (valor) => (valor ? String(valor).slice(0, 10).split("-").reverse().join("/") : "");
const somarDias = (data, dias) => {
  if (!data) return "";
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};
const EM_ANDAMENTO = ["SOLICITADA", "PENDENTE", "ACEITA", "AGUARDANDO"];
const reais = (valor) => Number(valor || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function EscolhaDestino({ valor, aoMudar, destinos }) {
  return (
    <div className="space-y-3">
      <div className="inline-flex rounded-xl bg-gray-100 p-1">
        {[
          ["setor", "👥 Setor"],
          ["pessoa", "👤 Pessoas"],
        ].map(([tipo, rotulo]) => (
          <button
            key={tipo}
            type="button"
            onClick={() => aoMudar({ ...valor, destinoTipo: tipo })}
            className={`rounded-lg px-4 py-1.5 text-sm font-bold ${
              valor.destinoTipo === tipo ? "bg-white text-gray-900 shadow" : "text-gray-500"
            }`}
          >
            {rotulo}
          </button>
        ))}
      </div>
      {valor.destinoTipo === "setor" ? (
        <div className="flex flex-wrap gap-2">
          {(destinos.setores || []).map((setor) => (
            <button
              key={setor.valor}
              type="button"
              onClick={() => aoMudar({ ...valor, setor: setor.valor })}
              className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${
                valor.setor === setor.valor
                  ? "border-gray-900 bg-gray-900 text-white"
                  : "border-gray-200 bg-white text-gray-700 hover:border-gray-400"
              }`}
            >
              {setor.nome} <span className="opacity-60">({setor.pessoas})</span>
            </button>
          ))}
        </div>
      ) : (
        <SeletorPessoas
          opcoes={destinos.pessoas || []}
          valor={valor.destinatariosIds || []}
          aoMudar={(destinatariosIds) => aoMudar({ ...valor, destinatariosIds })}
          placeholder="Adicionar pessoa (pode ser mais de uma)..."
          vazio="Ninguém escolhido ainda"
        />
      )}
      <p className="text-xs text-gray-500">
        {valor.destinoTipo === "setor"
          ? "Todos do setor veem; quem aceitar primeiro fica com ela."
          : (valor.destinatariosIds || []).length > 1
            ? "Essas pessoas veem; quem aceitar primeiro fica com ela."
            : "Só essa pessoa vê e decide se aceita."}
      </p>
    </div>
  );
}

const destinoTexto = (m) => {
  if ((m.destinatarios || []).length > 1) return `👤 ${m.destinatarios.map((p) => p.nome).join(", ")}`;
  if (m.destinatario) return `👤 ${m.destinatario.nome}`;
  if (m.setor) return `👥 ${obterPerfil(m.setor).nome}`;
  const lista = m.funcionariosPermitidos || [];
  return lista.length ? `👥 ${lista.map((p) => p.nome).join(", ")}` : "—";
};

export default function ManutencaoPage() {
  usePerfis(); // nomes/cores dos perfis do cadastro
  const {
    usuario,
    loading: authLoading,
    atualizarMinhasManutencoesPendentesCount,
    atualizarAlertasManutencaoCount,
  } = useAuth();
  const [manutencoes, setManutencoes] = useState([]);
  const [destinos, setDestinos] = useState({ setores: [], pessoas: [], lojas: [], maquinas: [] });
  const [meuEstoque, setMeuEstoque] = useState([]);
  const [pecas, setPecas] = useState([]);
  const [alertasMovimentacao, setAlertasMovimentacao] = useState([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  const [abrindo, setAbrindo] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);
  const [enviando, setEnviando] = useState(false);

  const [aba, setAba] = useEstadoTela("aba", "ABERTAS");
  const [busca, setBusca] = useEstadoTela("busca", "");
  const [filtroLoja, setFiltroLoja] = useEstadoTela("filtroLoja", "");
  const [detalhesAbertos, setDetalhesAbertos] = useState({});
  const [modal, setModal] = useState(null);
  const [erroModal, setErroModal] = useState("");
  const [historico, setHistorico] = useState(null);
  // ?abrir=<id> (vem da agenda do dia): mostra a manutenção aberta e destacada
  const [parametros, setParametros] = useSearchParams();
  const [destacada, setDestacada] = useState(null);

  const regraGestao = ["ADMIN", "FUNCIONARIO_CADASTRO"].includes(usuario?.role);
  const veTodas = pode(usuario, "manutencao.gerenciarTodas", regraGestao);
  const ehAdmin = pode(usuario, "manutencao.administrar");
  // Autoriza solicitações (e já manda direto quando abre): Admin e Cadastro
  const podeAutorizar = pode(usuario, "manutencao.autorizar", regraGestao);
  const podeAbrir = pode(usuario, "manutencao.criar", true);
  const podeTirarPecaRegistrada = pode(usuario, "manutencao.removerPecaRegistrada", regraGestao);
  const veAlertasMovimentacao = pode(usuario, "alertas.ver", regraGestao);

  // Excluir (Admin/Dev): o servidor desfaz peças, gastos e tarefas ligadas
  const excluirManutencao = async (m) => {
    const ok = window.confirm(
      `Excluir a manutenção "${m.titulo}"?

Isso desfaz tudo o que ela fez: peças usadas voltam para o carrinho de quem usou, peças quebradas saem da conta, o gasto lançado sai da loja e as tarefas da agenda somem.

Não dá para desfazer.`,
    );
    if (!ok) return;
    setEnviando(true);
    setErro("");
    try {
      await api.delete(`/manutencoes/${m.id}`);
      setAviso(`Manutenção "${m.titulo}" excluída. 🗑️`);
      await carregar();
    } catch (e) {
      setErro(mensagemDeErro(e, "Não foi possível excluir a manutenção."));
    } finally {
      setEnviando(false);
    }
  };

  const carregar = useCallback(async () => {
    const semAcesso = () => ({ data: [] });
    try {
      const [lista, destinosRes, estoqueRes, pecasRes, alertasRes] = await Promise.all([
        api.get("/manutencoes"),
        api.get("/manutencoes/destinos").catch(() => ({ data: {} })),
        api.get("/pecas/estoque-funcionario").catch(semAcesso),
        api.get("/pecas").catch(semAcesso),
        veAlertasMovimentacao ? api.get("/alertas-movimentacao").catch(semAcesso) : semAcesso(),
      ]);
      setManutencoes(Array.isArray(lista.data) ? lista.data : []);
      setDestinos({ setores: [], pessoas: [], lojas: [], maquinas: [], ...destinosRes.data });
      setMeuEstoque((Array.isArray(estoqueRes.data) ? estoqueRes.data : []).filter((i) => i.quantidade > 0));
      setPecas(Array.isArray(pecasRes.data) ? pecasRes.data : []);
      setAlertasMovimentacao(Array.isArray(alertasRes.data) ? alertasRes.data : []);
      setErro("");
    } catch (e) {
      setErro(mensagemDeErro(e, "Erro ao carregar as manutenções"));
    } finally {
      setCarregando(false);
    }
  }, [veAlertasMovimentacao]);

  useEffect(() => {
    if (!authLoading) carregar();
  }, [authLoading, carregar]);

  const carregarHistorico = useCallback(async () => {
    try {
      const { data } = await api.get("/manutencoes", { params: { historico: 1 } });
      setHistorico(Array.isArray(data) ? data : []);
    } catch (e) {
      setErro(mensagemDeErro(e, "Erro ao carregar o histórico"));
      setHistorico([]);
    }
  }, []);

  useEffect(() => {
    if (aba === "HISTORICO" && historico === null) carregarHistorico();
  }, [aba, historico, carregarHistorico]);

  const atualizarTudo = async () => {
    await carregar();
    if (historico !== null) setHistorico(null);
    atualizarMinhasManutencoesPendentesCount?.();
  };

  // Abas: admin/gestão por status; quem trabalha vê o que é dele
  const abas = useMemo(() => {
    const conta = (filtro) => manutencoes.filter(filtro).length;
    if (veTodas) {
      return [
        { chave: "ABERTAS", rotulo: "Em aberto", filtro: (m) => !["FINALIZADA", "RECUSADA"].includes(m.status) },
        ...ORDEM_STATUS.map((status) => ({
          chave: status,
          rotulo:
            status === "SOLICITADA"
              ? "📥 Solicitações"
              : `${STATUS_MANUTENCAO[status].icone} ${STATUS_MANUTENCAO[status].rotulo}${status === "CONCLUIDA" ? " (a finalizar)" : ""}`,
          filtro: (m) => m.status === status,
          destaque: ["SOLICITADA", "AGUARDANDO", "CONCLUIDA"].includes(status),
        })),
        { chave: "HISTORICO", rotulo: "📜 Histórico", historico: true },
      ].map((a) => ({ ...a, total: a.historico ? historico?.length ?? "…" : conta(a.filtro) }));
    }
    return [
      { chave: "ABERTAS", rotulo: "Todas", filtro: () => true },
      {
        chave: "PARA_MIM",
        rotulo: "🕐 Para mim",
        filtro: (m) => m.status === "PENDENTE" && ehParaMim(m, usuario),
        destaque: true,
      },
      { chave: "COMIGO", rotulo: "🔧 Comigo", filtro: (m) => m.aceitaPorId === usuario?.id && m.status !== "CONCLUIDA" },
      ...(usuario?.chefeSetor ? [{ chave: "MEU_SETOR", rotulo: "👑 Meu setor", filtro: (m) => m.acoes?.chefe }] : []),
      { chave: "NAS_LOJAS", rotulo: "🏪 Nas minhas lojas", filtro: (m) => m.lojaId && m.criadoPorId !== usuario?.id && m.aceitaPorId !== usuario?.id && (m.acoes?.acompanhando || (m.acoes?.podeAceitar && !ehParaMim(m, usuario))) },
      { chave: "ABERTAS_POR_MIM", rotulo: "📝 Pedidas por mim", filtro: (m) => m.criadoPorId === usuario?.id },
      { chave: "HISTORICO", rotulo: "📜 Histórico", historico: true },
    ].map((a) => ({ ...a, total: a.historico ? historico?.length ?? "…" : conta(a.filtro) }));
  }, [manutencoes, veTodas, usuario, historico]);

  // Gestão: se tem solicitação esperando, abre direto nessa aba
  useEffect(() => {
    if (podeAutorizar && manutencoes.some((m) => m.status === "SOLICITADA")) setAba((a) => (a === "ABERTAS" ? "SOLICITADA" : a));
  }, [podeAutorizar, manutencoes]);

  useEffect(() => {
    const id = parametros.get("abrir");
    if (!id || carregando) return;
    const alvo = manutencoes.find((m) => String(m.id) === String(id));
    if (alvo) {
      setAba("ABERTAS");
      setBusca("");
      setFiltroLoja("");
      setDetalhesAbertos((d) => ({ ...d, [alvo.id]: true }));
      setDestacada(alvo.id);
      setTimeout(() => document.getElementById(`manutencao-${alvo.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
    } else {
      setAba("HISTORICO");
    }
    setParametros({}, { replace: true });
  }, [parametros, carregando, manutencoes, setParametros]);

  const abaAtual = abas.find((a) => a.chave === aba) || abas[0];
  const termo = busca.trim().toLowerCase();
  const visiveis = (abaAtual.historico ? historico || [] : manutencoes)
    .filter(abaAtual.historico ? () => true : abaAtual.filtro)
    .filter((m) => !filtroLoja || m.lojaId === filtroLoja)
    .filter(
      (m) =>
        !termo ||
        [m.titulo, m.descricao, m.loja?.nome, m.maquina?.codigo, m.maquina?.nome, m.aceitaPor?.nome, ...(m.ocorrencias || []).map((o) => o.descricao)]
          .filter(Boolean)
          .some((t) => String(t).toLowerCase().includes(termo)),
    )
    .sort((a, b) =>
      abaAtual.historico
        ? new Date(b.finalizadaEm || b.createdAt) - new Date(a.finalizadaEm || a.createdAt)
        : ORDEM_STATUS.indexOf(a.status) - ORDEM_STATUS.indexOf(b.status) || new Date(b.createdAt) - new Date(a.createdAt),
    );

  const maquinasDaLoja = (destinos.maquinas || []).filter((m) => m.lojaId === form.lojaId);
  // Já tem manutenção aberta nessa loja? Dá pra juntar o problema nela
  const abertasNaLoja = form.lojaId
    ? manutencoes.filter((m) => m.lojaId === form.lojaId && EM_ANDAMENTO.includes(m.status) && m.acoes?.podeOcorrencia)
    : [];

  const juntarNaAberta = async (manutencao) => {
    if (form.titulo.trim().length < 3 && form.descricao.trim().length < 3) {
      setErro("Escreva o que aconteceu antes de juntar.");
      return;
    }
    setErro("");
    setEnviando(true);
    try {
      await api.post(`/manutencoes/${manutencao.id}/ocorrencias`, {
        descricao: [form.titulo.trim(), form.descricao.trim()].filter(Boolean).join(" — "),
        maquinaId: form.maquinaId || null,
        tipoProblema: form.tipoProblema || null,
      });
      setForm(FORM_VAZIO);
      setAbrindo(false);
      setAviso(`Ocorrência juntada na manutenção "${manutencao.titulo}". ✅`);
      await atualizarTudo();
    } catch (e) {
      setErro(mensagemDeErro(e, "Erro ao juntar a ocorrência"));
    } finally {
      setEnviando(false);
    }
  };

  const abrirManutencao = async (evento) => {
    evento.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      const { data } = await api.post("/manutencoes", {
        titulo: form.titulo.trim(),
        descricao: form.descricao.trim(),
        lojaId: form.lojaId || null,
        maquinaId: form.maquinaId || null,
        tipoProblema: form.tipoProblema || null,
        prazo: form.prazo || null,
        urgencia: form.urgencia || "BAIXA",
        setor: podeAutorizar && form.destinoTipo === "setor" ? form.setor : null,
        destinatariosIds: podeAutorizar && form.destinoTipo === "pessoa" ? form.destinatariosIds : [],
      });
      setForm(FORM_VAZIO);
      setAbrindo(false);
      setAviso(
        data?.recorrente
          ? `Manutenção aberta. ⚠️ Máquina com manutenção repetida: ${(data.recorrenciaMotivos || []).join(" ")}`
          : data?.status === "SOLICITADA"
            ? "Solicitação enviada! ✅ O Cadastro/admin vai autorizar e mandar para quem vai fazer."
            : "Manutenção aberta! ✅",
      );
      await atualizarTudo();
    } catch (e) {
      setErro(mensagemDeErro(e, "Erro ao abrir a manutenção"));
    } finally {
      setEnviando(false);
    }
  };

  const acao = async (manutencao, caminho, corpo = {}, mensagem, metodo = "post") => {
    setErroModal("");
    setEnviando(true);
    try {
      await api[metodo](caminho ? `/manutencoes/${manutencao.id}/${caminho}` : `/manutencoes/${manutencao.id}`, corpo);
      setModal(null);
      if (mensagem) setAviso(mensagem);
      await atualizarTudo();
    } catch (e) {
      const texto = mensagemDeErro(e, "Não foi possível concluir a ação");
      if (modal) setErroModal(texto);
      else setErro(texto);
      if (e?.response?.status === 409) await atualizarTudo();
    } finally {
      setEnviando(false);
    }
  };

  const registrarPeca = async (manutencao, tipo, dados) => {
    setErroModal("");
    setEnviando(true);
    try {
      await api.post(`/manutencoes/${manutencao.id}/${tipo === "usada" ? "pecas" : "pecas-quebradas"}`, {
        pecaId: dados.pecaId,
        quantidade: Number(dados.quantidade),
        observacao: dados.observacao || null,
      });
      setModal(null);
      setAviso(tipo === "usada" ? "Peça usada registrada." : "Peça quebrada registrada.");
      await atualizarTudo();
    } catch (e) {
      setErroModal(mensagemDeErro(e, "Erro ao registrar a peça"));
    } finally {
      setEnviando(false);
    }
  };

  const removerPecaNecessaria = async (manutencao, item) => {
    if (!window.confirm(`Tirar ${item.quantidade}× ${item.nome} da manutenção?`)) return;
    try {
      await api.delete(`/manutencoes/${manutencao.id}/pecas-necessarias/${item.id}`);
      await atualizarTudo();
    } catch (e) {
      setErro(mensagemDeErro(e, "Erro ao tirar a peça"));
    }
  };

  // Tirar peça usada/quebrada já registrada (a usada volta ao carrinho de quem usou)
  const excluirPecaRegistrada = async (manutencao, item, tipo) => {
    const nome = item.peca?.nome || "peça";
    const texto =
      tipo === "usada"
        ? `Excluir ${item.quantidade}× ${nome} desta manutenção? A peça volta para o carrinho de ${item.usuario?.nome || "quem usou"}.`
        : `Excluir ${item.quantidade}× ${nome} quebrada desta manutenção? Sai do saldo de peças quebradas.`;
    if (!window.confirm(texto)) return;
    try {
      await api.delete(`/manutencoes/${manutencao.id}/${tipo === "usada" ? "pecas" : "pecas-quebradas"}/${item.id}`);
      setAviso(tipo === "usada" ? `${nome} tirada da manutenção e devolvida ao carrinho.` : `${nome} quebrada tirada da manutenção.`);
      await atualizarTudo();
    } catch (e) {
      setErro(mensagemDeErro(e, "Erro ao excluir a peça da manutenção"));
    }
  };

  // Peças: carrega o estoque (depósito + carrinho de quem vai fazer)
  const abrirPecas = async (manutencao) => {
    setErroModal("");
    setModal({ tipo: "pecas", manutencao, dados: { carregando: true, quantidade: "1", modo: "estoque" } });
    try {
      const { data } = await api.get(`/manutencoes/${manutencao.id}/pecas-disponiveis`);
      setModal((m) => m && m.tipo === "pecas" ? { ...m, dados: { ...m.dados, carregando: false, estoque: data.pecas || [], executor: data.executor } } : m);
    } catch (e) {
      setModal((m) => m && { ...m, dados: { ...m.dados, carregando: false, estoque: [] } });
      setErroModal(mensagemDeErro(e, "Erro ao carregar o estoque de peças"));
    }
  };

  const resolverAlerta = async (id) => {
    try {
      await api.patch(`/alertas-movimentacao/${id}/resolver`);
      await carregar();
      atualizarAlertasManutencaoCount?.();
    } catch (e) {
      setErro(mensagemDeErro(e, "Erro ao resolver alerta"));
    }
  };

  if (carregando || authLoading) return <PageLoader />;

  const abrirModal = (tipo, manutencao, inicial = {}) => {
    setErroModal("");
    setModal({ tipo, manutencao, dados: inicial });
  };
  const mudarModal = (campo, valor) => setModal((m) => ({ ...m, dados: { ...m.dados, [campo]: valor } }));

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title="Manutenção"
          subtitle="Solicite, acompanhe e resolva: do pedido até o gasto lançado"
          icon="🛠️"
          action={
            podeAbrir ? (
              <button type="button" onClick={() => setAbrindo((a) => !a)} className="btn-primary">
                {abrindo ? "Fechar" : podeAutorizar ? "➕ Abrir manutenção" : "➕ Solicitar manutenção"}
              </button>
            ) : null
          }
        />

        {erro && <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{erro}</div>}
        {aviso && (
          <div className="flex justify-between rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
            <span>{aviso}</span>
            <button type="button" onClick={() => setAviso("")}>✕</button>
          </div>
        )}

        {/* Abrir manutenção */}
        {abrindo && (
          <form onSubmit={abrirManutencao} className="card space-y-5">
            <h2 className="text-xl font-black text-gray-900">🛠️ {podeAutorizar ? "Abrir manutenção" : "Solicitar manutenção"}</h2>

            <section className="space-y-2">
              <p className="text-sm font-black text-gray-700">1. Onde é o problema?</p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                <SelectBusca
                  opcoes={(destinos.lojas || []).map((l) => ({ valor: l.id, rotulo: l.nome }))}
                  valor={form.lojaId}
                  aoMudar={(lojaId) => setForm((f) => ({ ...f, lojaId, maquinaId: "" }))}
                  placeholder="🏪 Loja"
                  required
                />
                <SelectBusca
                  opcoes={maquinasDaLoja.map((m) => ({ valor: m.id, rotulo: `${m.codigo}${m.tipo ? ` – ${m.tipo}` : ""}`, detalhe: m.nome || undefined }))}
                  valor={form.maquinaId}
                  aoMudar={(maquinaId) => setForm((f) => ({ ...f, maquinaId }))}
                  opcaoVazia="Problema na loja (não numa máquina)"
                  placeholder={form.lojaId ? "🎰 Máquina (opcional)" : "Escolha a loja primeiro"}
                  disabled={!form.lojaId}
                />
              </div>
            </section>

            {abertasNaLoja.length > 0 && (
              <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3">
                <p className="text-sm font-bold text-amber-900">
                  ⚠️ Essa loja já tem manutenção em aberto. Se for junto, escreva o problema abaixo e toque em "Juntar nesta":
                </p>
                {abertasNaLoja.map((m) => (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2 text-sm">
                    <span>
                      <b>{m.titulo}</b> · {STATUS_MANUTENCAO[m.status]?.rotulo}
                      {m.maquina ? ` · 🎰 ${m.maquina.codigo}` : ""}
                    </span>
                    <button type="button" disabled={enviando} onClick={() => juntarNaAberta(m)} className="btn-secondary px-3 py-1.5 text-sm">
                      ➕ Juntar nesta
                    </button>
                  </div>
                ))}
              </div>
            )}

            <section className="space-y-2">
              <p className="text-sm font-black text-gray-700">2. O que aconteceu?</p>
              <div className="flex flex-wrap gap-2">
                {TIPOS_PROBLEMA.map((t) => (
                  <button
                    key={t.valor}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, tipoProblema: f.tipoProblema === t.valor ? "" : t.valor }))}
                    className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${
                      form.tipoProblema === t.valor ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700"
                    }`}
                  >
                    {t.icone} {t.rotulo}
                  </button>
                ))}
              </div>
              <input
                value={form.titulo}
                onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
                placeholder="Resumo (ex.: garra não segura)"
                maxLength={150}
                className="input-field w-full"
                required
              />
              <textarea
                value={form.descricao}
                onChange={(e) => setForm((f) => ({ ...f, descricao: e.target.value }))}
                placeholder="Conte os detalhes: o que acontece, desde quando, o que já tentou..."
                rows={3}
                className="input-field w-full"
                required
              />
              <label className="flex items-center gap-2 text-sm text-gray-600">
                Prazo (opcional)
                <input type="date" value={form.prazo} onChange={(e) => setForm((f) => ({ ...f, prazo: e.target.value }))} className="input-field w-auto" />
              </label>
              <SeletorUrgencia valor={form.urgencia} aoMudar={(v) => setForm((f) => ({ ...f, urgencia: v }))} />
            </section>

            {podeAutorizar ? (
              <section className="space-y-2">
                <p className="text-sm font-black text-gray-700">3. Para quem vai?</p>
                <EscolhaDestino valor={form} aoMudar={setForm} destinos={destinos} />
              </section>
            ) : (
              <p className="rounded-lg bg-violet-50 p-3 text-sm text-violet-800">
                📥 Sua solicitação vai para o Cadastro/admin autorizar e escolher quem vai fazer. Você acompanha em "Pedidas por mim".
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAbrindo(false)} className="btn-secondary">Cancelar</button>
              <button
                type="submit"
                disabled={enviando || (podeAutorizar && (form.destinoTipo === "setor" ? !form.setor : !(form.destinatariosIds || []).length))}
                className="btn-primary disabled:opacity-50"
              >
                {enviando ? "Enviando..." : podeAutorizar ? "Abrir manutenção" : "Enviar solicitação"}
              </button>
            </div>
          </form>
        )}

        {/* Alertas de movimentação (gestão) */}
        {veAlertasMovimentacao && alertasMovimentacao.length > 0 && (
          <details className="card border-l-4 border-amber-500">
            <summary className="cursor-pointer text-lg font-bold text-gray-900">
              ⚠️ Alertas de movimentação ({alertasMovimentacao.length})
            </summary>
            <div className="mt-3 space-y-2">
              {alertasMovimentacao.map((alerta) => (
                <div key={alerta.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm">
                  <div>
                    <p className="font-semibold">
                      {alerta.loja?.nome || "-"} · {alerta.maquina ? `${alerta.maquina.codigo || ""} ${alerta.maquina.nome || ""}` : "-"}
                    </p>
                    <p className="text-gray-700">{alerta.observacao}</p>
                    <p className="text-xs text-gray-500">{alerta.usuario?.nome || "-"} · {dataHora(alerta.createdAt)}</p>
                  </div>
                  <button type="button" onClick={() => resolverAlerta(alerta.id)} className="btn-primary px-3 py-1.5 text-sm">Corrigido</button>
                </div>
              ))}
            </div>
          </details>
        )}

        {/* Meu carrinho de peças */}
        {meuEstoque.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3 text-sm shadow-sm">
            <span className="font-bold text-gray-700">🔩 Minhas peças:</span>
            {meuEstoque.map((item) => (
              <span key={item.id} className="rounded-full bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800">
                {item.peca?.nome}: {item.quantidade}
              </span>
            ))}
          </div>
        )}

        {/* Abas e filtros */}
        <div className="flex gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-sm">
          {abas.map((a) => (
            <button
              key={a.chave}
              type="button"
              onClick={() => setAba(a.chave)}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-bold ${
                abaAtual.chave === a.chave ? "bg-gray-900 text-white" : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              {a.rotulo}
              <span
                className={`rounded-full px-1.5 text-xs ${
                  a.destaque && a.total > 0 && abaAtual.chave !== a.chave ? "bg-rose-500 text-white" : "bg-black/10"
                }`}
              >
                {a.total}
              </span>
            </button>
          ))}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="🔍 Buscar por problema, loja, máquina, pessoa"
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm"
          />
          {(destinos.lojas || []).length > 0 && (
            <div className="w-full sm:w-72">
              <SelectBusca
                opcoes={(destinos.lojas || []).map((l) => ({ valor: l.id, rotulo: l.nome }))}
                valor={filtroLoja}
                aoMudar={setFiltroLoja}
                opcaoVazia="Todas as lojas"
                placeholder="Todas as lojas"
                className="text-sm"
              />
            </div>
          )}
        </div>

        {/* Lista */}
        {visiveis.length === 0 && (
          <div className="rounded-xl border border-dashed border-gray-300 bg-white/60 p-8 text-center text-sm text-gray-500">
            Nenhuma manutenção aqui.
          </div>
        )}
        <div className="space-y-3">
          {visiveis.map((m) => {
            const info = STATUS_MANUTENCAO[m.status] || STATUS_MANUTENCAO.PENDENTE;
            const tipo = TIPOS_PROBLEMA.find((t) => t.valor === m.tipoProblema);
            const minha = m.aceitaPorId === usuario?.id;
            const podeTrabalhar = minha || (veTodas && m.status === "ACEITA");
            const acoesM = m.acoes || {};
            const podeAceitar = m.status === "PENDENTE" && !ehAdmin && (acoesM.podeAceitar || ehParaMim(m, usuario) || veTodas);
            const comprasPendentes = (m.pecasNecessarias || []).filter((p) => p.situacao === "COMPRA_SOLICITADA");
            const aberto = Boolean(detalhesAbertos[m.id]);
            const atrasada = m.prazo && !["CONCLUIDA", "FINALIZADA"].includes(m.status) && m.prazo < hojeBrasilia();
            return (
              <div
                key={m.id}
                id={`manutencao-${m.id}`}
                className={`rounded-2xl border border-l-4 border-gray-100 bg-white p-4 shadow-sm ${info.borda} ${destacada === m.id ? "ring-2 ring-primary" : ""}`}
                style={bordaUrgencia(m.urgencia)}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="mb-1 flex flex-wrap items-center gap-2">
                      <SeloUrgencia valor={m.urgencia} />
                      <span className={`rounded-full border px-2.5 py-0.5 text-xs font-black ${info.classe}`}>
                        {info.icone} {info.rotulo}
                      </span>
                      {tipo && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-600">{tipo.icone} {tipo.rotulo}</span>}
                      {atrasada && <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-bold text-white">Atrasada</span>}
                      {acoesM.acompanhando && (
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-bold text-gray-600">👀 Acompanhando (sua loja)</span>
                      )}
                      {m.situacaoPecas === "TEM_PECA" && (
                        <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-xs font-bold text-white">✅ Agora tem peça</span>
                      )}
                      {m.situacaoPecas === "ESPERANDO_PECA" && comprasPendentes.length > 0 && (
                        <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-800">
                          🛒 Esperando peça (chega {dataCurta(comprasPendentes.filter((p) => !p.temAgora).map((p) => p.previsaoChegada).sort().slice(-1)[0])})
                        </span>
                      )}
                      {(m.ocorrencias || []).length > 0 && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                          +{m.ocorrencias.length} ocorrência{m.ocorrencias.length > 1 ? "s" : ""}
                        </span>
                      )}
                      {m.servicoExterno && m.status === "ACEITA" && (
                        <span className="rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-800">🛠️ {m.servicoExterno} solicitado</span>
                      )}
                    </div>
                    <h3 className="text-lg font-black text-gray-900">{m.titulo}</h3>
                    <p className="text-sm text-gray-600">
                      🏪 {m.loja?.nome || "—"}
                      {m.maquina && ` · 🎰 ${m.maquina.codigo}${m.maquina.tipo ? ` (${m.maquina.tipo})` : ""}`}
                    </p>
                  </div>
                  <div className="text-right text-xs text-gray-500">
                    <p>Aberta por <b>{m.criadoPor?.nome || "-"}</b></p>
                    <p>{dataHora(m.createdAt)}</p>
                    {m.prazo && <p>Prazo {dataCurta(m.prazo)}</p>}
                    {m.dataPrevista && m.status === "ACEITA" && <p className="font-bold text-sky-700">📅 Vai fazer {dataCurta(m.dataPrevista)}</p>}
                  </div>
                </div>

                <p className="mt-2 whitespace-pre-line text-sm text-gray-800">{m.descricao}</p>

                {(m.ocorrencias || []).length > 0 && (
                  <div className="mt-2 space-y-1 rounded-lg border border-amber-200 bg-amber-50/60 p-2">
                    <p className="text-xs font-black uppercase text-amber-800">Outras ocorrências juntadas</p>
                    {m.ocorrencias.map((o) => (
                      <p key={o.id} className="text-sm text-gray-800">
                        ➕ {o.maquinaCodigo && <b>🎰 {o.maquinaCodigo}: </b>}
                        {o.descricao}{" "}
                        <span className="text-xs text-gray-500">({o.usuarioNome} · {dataHora(o.em)})</span>
                      </p>
                    ))}
                  </div>
                )}

                {(m.pecasNecessarias || []).length > 0 && (
                  <div className="mt-2 space-y-1 rounded-lg border border-sky-200 bg-sky-50/60 p-2">
                    <p className="text-xs font-black uppercase text-sky-800">Peças para a manutenção</p>
                    {m.pecasNecessarias.map((p) => {
                      const situacao = p.situacao === "COMPRA_SOLICITADA" ? situacaoCompraPeca(p) : { texto: "Tem no estoque", classe: "bg-emerald-100 text-emerald-800" };
                      return (
                        <div key={p.id} className="flex flex-wrap items-center gap-2 text-sm">
                          <span>🔩 {p.quantidade}× <b>{p.nome}</b></span>
                          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${situacao.classe}`}>{situacao.texto}</span>
                          {p.previsaoChegada && <span className="text-xs text-gray-600">chega {dataCurta(p.previsaoChegada)}</span>}
                          {p.observacao && <span className="text-xs text-gray-500">· {p.observacao}</span>}
                          {acoesM.podePecas && (
                            <button type="button" onClick={() => removerPecaNecessaria(m, p)} className="text-xs text-gray-400 hover:text-rose-600" aria-label={`Tirar ${p.nome}`}>
                              ✕
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  {!["SOLICITADA", "RECUSADA"].includes(m.status) && (
                    <span className="text-gray-600">Para: <b className="text-gray-900">{destinoTexto(m)}</b></span>
                  )}
                  {m.aceitaPor && !["PENDENTE"].includes(m.status) && (
                    <span className="text-gray-600">Com: <b className="text-gray-900">{m.aceitaPor.nome}</b>{m.aceitaEm && ` desde ${dataHora(m.aceitaEm)}`}</span>
                  )}
                </div>

                {m.status === "SOLICITADA" && (
                  <p className="mt-2 rounded-lg bg-violet-50 p-2 text-sm text-violet-800">
                    📥 Aguardando autorização do Cadastro/admin.
                  </p>
                )}
                {m.status === "RECUSADA" && (
                  <p className="mt-2 rounded-lg bg-gray-50 p-2 text-sm text-gray-700">
                    ✖️ Recusada{m.autorizadaPor ? ` por ${m.autorizadaPor.nome}` : ""}: {m.motivoRecusa}
                  </p>
                )}
                {m.status === "AGUARDANDO" && m.motivoAguardando && (
                  <p className="mt-2 rounded-lg bg-rose-50 p-2 text-sm text-rose-800">
                    ⏸️ <b>{m.aceitaPor?.nome || "Quem aceitou"} não conseguiu fazer:</b> {m.motivoAguardando}
                  </p>
                )}
                {m.status === "CONCLUIDA" && (
                  <p className="mt-2 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">
                    ✅ Concluída por <b>{m.resolvidoPor?.nome || m.aceitaPor?.nome || "-"}</b> em {dataHora(m.resolvidoEm)}
                    {ehAdmin ? " — falta finalizar com o gasto." : " — aguardando o admin finalizar."}
                  </p>
                )}
                {m.status === "FINALIZADA" && (
                  <p className="mt-2 rounded-lg bg-gray-50 p-2 text-sm text-gray-700">
                    🏁 Finalizada{m.finalizadaPor ? ` por ${m.finalizadaPor.nome}` : ""} · gasto <b>{reais(m.custo)}</b>
                    {m.gastoDescricao && ` — ${m.gastoDescricao}`}
                  </p>
                )}

                {/* Ações */}
                <div className="mt-3 flex flex-wrap gap-2">
                  {podeAutorizar && m.status === "SOLICITADA" && (
                    <>
                      <button type="button" onClick={() => abrirModal("autorizar", m, { destinoTipo: "setor", setor: "", destinatariosIds: [], prazo: m.prazo || "" })} className="btn-primary px-4 py-2 text-sm">
                        👍 Autorizar e enviar
                      </button>
                      <button type="button" onClick={() => abrirModal("recusar", m)} className="btn-secondary px-3 py-2 text-sm">✖️ Recusar</button>
                    </>
                  )}
                  {podeAceitar && (
                    <button type="button" disabled={enviando} onClick={() => abrirModal("aceitar", m, { dataPrevista: m.prazo && m.prazo >= hojeBrasilia() ? m.prazo : "" })} className="btn-primary px-4 py-2 text-sm">
                      ✋ Aceitar
                    </button>
                  )}
                  {acoesM.podeDesignar && (
                    <button type="button" onClick={() => abrirModal("designar", m, { destinatariosIds: [] })} className="btn-secondary px-3 py-2 text-sm">
                      👑 Escolher quem faz
                    </button>
                  )}
                  {m.status === "ACEITA" && podeTrabalhar && (
                    <>
                      <button type="button" onClick={() => abrirModal("concluir", m)} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white hover:bg-emerald-700">✅ Concluir</button>
                      <button type="button" onClick={() => abrirModal("servico", m, { servico: m.servicoExterno || "" })} className="btn-secondary px-3 py-2 text-sm">🛠️ Pedir serviço</button>
                      <button type="button" onClick={() => abrirModal("aguardar", m)} className="btn-secondary px-3 py-2 text-sm">⏸️ Não consigo fazer</button>
                      {meuEstoque.length > 0 && minha && (
                        <button type="button" onClick={() => abrirModal("pecaUsada", m, { quantidade: "1" })} className="btn-secondary px-3 py-2 text-sm">🔩 Peça usada</button>
                      )}
                      {pecas.length > 0 && (
                        <button type="button" onClick={() => abrirModal("pecaQuebrada", m, { quantidade: "1" })} className="btn-secondary px-3 py-2 text-sm">💥 Peça quebrada</button>
                      )}
                    </>
                  )}
                  {acoesM.podePecas && (
                    <button type="button" onClick={() => abrirPecas(m)} className="btn-secondary px-3 py-2 text-sm">🔩 Adicionar peça</button>
                  )}
                  {acoesM.podeOcorrencia && (
                    <button type="button" onClick={() => abrirModal("ocorrencia", m, { descricao: "", maquinaId: "", tipoProblema: "" })} className="btn-secondary px-3 py-2 text-sm">
                      ➕ Outra ocorrência
                    </button>
                  )}
                  {acoesM.podeEditar && (
                    <button
                      type="button"
                      onClick={() => abrirModal("editar", m, { titulo: m.titulo, descricao: m.descricao, tipoProblema: m.tipoProblema || "", prazo: m.prazo || "", urgencia: m.urgencia || "BAIXA" })}
                      className="btn-secondary px-3 py-2 text-sm"
                    >
                      ✏️ Editar
                    </button>
                  )}
                  {ehAdmin && ["PENDENTE", "ACEITA", "AGUARDANDO"].includes(m.status) && (
                    <button
                      type="button"
                      onClick={() => abrirModal("reenviar", m, { destinoTipo: m.destinatarioId ? "pessoa" : "setor", setor: m.setor || "", destinatariosIds: (m.destinatariosIds || []).length ? m.destinatariosIds : [m.destinatarioId || m.aceitaPorId].filter(Boolean) })}
                      className={`${m.status === "AGUARDANDO" ? "btn-primary" : "btn-secondary"} px-3 py-2 text-sm`}
                    >
                      ↪️ Reenviar
                    </button>
                  )}
                  {ehAdmin && m.status === "CONCLUIDA" && (
                    <button type="button" onClick={() => abrirModal("finalizar", m, { custo: "", gastoDescricao: "" })} className="btn-primary px-4 py-2 text-sm">🏁 Finalizar (lançar gasto)</button>
                  )}
                  {acoesM.podeExcluir && (
                    <button
                      type="button"
                      disabled={enviando}
                      onClick={() => excluirManutencao(m)}
                      className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50"
                    >
                      🗑️ Excluir
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setDetalhesAbertos((d) => ({ ...d, [m.id]: !d[m.id] }))}
                    className="ml-auto px-2 py-2 text-sm font-semibold text-gray-500 hover:text-gray-800"
                  >
                    {aberto ? "Esconder detalhes ▲" : "Detalhes ▼"}
                  </button>
                </div>

                {aberto && (
                  <div className="mt-3 grid grid-cols-1 gap-4 border-t border-gray-100 pt-3 md:grid-cols-2">
                    <div>
                      <p className="mb-2 text-xs font-black uppercase text-gray-500">Linha do tempo</p>
                      <ol className="space-y-2 border-l-2 border-gray-200 pl-3">
                        {(m.historico || []).length === 0 && <li className="text-sm text-gray-500">Sem registro de etapas (manutenção antiga).</li>}
                        {(m.historico || []).map((h, i) => (
                          <li key={i} className="text-sm">
                            <p className="font-semibold text-gray-800">{ACOES_HISTORICO[h.acao] || h.acao}</p>
                            <p className="text-xs text-gray-500">{h.usuarioNome || "-"} · {dataHora(h.em)}</p>
                            {h.detalhe && <p className="text-xs text-gray-700">{h.detalhe}</p>}
                          </li>
                        ))}
                      </ol>
                    </div>
                    <div className="space-y-2 text-sm">
                      <p className="text-xs font-black uppercase text-gray-500">Peças</p>
                      {(m.pecasUsadas || []).length === 0 && (m.pecasQuebradas || []).length === 0 && <p className="text-gray-500">Nenhuma peça registrada.</p>}
                      {(m.pecasUsadas || []).map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-2">
                          <p>🔩 {p.quantidade}× {p.peca?.nome} <span className="text-xs text-gray-500">({p.usuario?.nome})</span></p>
                          {podeTirarPecaRegistrada && (
                            <button type="button" className="btn-danger px-2 py-1 text-xs" onClick={() => excluirPecaRegistrada(m, p, "usada")}>
                              Excluir
                            </button>
                          )}
                        </div>
                      ))}
                      {(m.pecasQuebradas || []).map((p) => (
                        <div key={p.id} className="flex items-center justify-between gap-2">
                          <p>💥 {p.quantidade}× {p.peca?.nome} quebrada <span className="text-xs text-gray-500">({p.funcionario?.nome})</span></p>
                          {podeTirarPecaRegistrada && (
                            <button type="button" className="btn-danger px-2 py-1 text-xs" onClick={() => excluirPecaRegistrada(m, p, "quebrada")}>
                              Excluir
                            </button>
                          )}
                        </div>
                      ))}
                      {m.servicoExterno && <p>🛠️ Serviço: {m.servicoExterno} ({dataHora(m.servicoSolicitadoEm)})</p>}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Modais das ações */}
      <Modal
        isOpen={Boolean(modal)}
        onClose={() => !enviando && setModal(null)}
        title={
          modal
            ? {
                autorizar: "👍 Autorizar e enviar",
                recusar: "✖️ Recusar solicitação",
                concluir: "✅ Concluir manutenção",
                servico: "🛠️ Pedir serviço de terceiro",
                aguardar: "⏸️ Não consigo fazer",
                reenviar: "↪️ Reenviar manutenção",
                finalizar: "🏁 Finalizar manutenção",
                pecaUsada: "🔩 Peça usada",
                pecaQuebrada: "💥 Peça quebrada",
                aceitar: "✋ Aceitar manutenção",
                designar: "👑 Escolher quem faz",
                ocorrencia: "➕ Juntar outra ocorrência",
                editar: "✏️ Editar manutenção",
                pecas: "🔩 Adicionar peça",
              }[modal.tipo]
            : ""
        }
        size="sm"
      >
        {modal && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const { tipo, manutencao: m, dados } = modal;
              if (tipo === "autorizar")
                acao(m, "autorizar", {
                  setor: dados.destinoTipo === "setor" ? dados.setor : null,
                  destinatariosIds: dados.destinoTipo === "pessoa" ? dados.destinatariosIds : [],
                  prazo: dados.prazo || null,
                }, "Autorizada e enviada. 👍");
              if (tipo === "recusar") acao(m, "recusar", { motivo: dados.motivo }, "Solicitação recusada.");
              if (tipo === "concluir") acao(m, "concluir", { observacao: dados.observacao }, "Manutenção concluída! O admin vai finalizar.");
              if (tipo === "servico") acao(m, "servico", { servico: dados.servico }, `Serviço "${dados.servico}" anotado.`);
              if (tipo === "aguardar") acao(m, "aguardar", { motivo: dados.motivo }, "Avisado: a manutenção voltou para o admin.");
              if (tipo === "reenviar")
                acao(m, "reenviar", {
                  setor: dados.destinoTipo === "setor" ? dados.setor : null,
                  destinatariosIds: dados.destinoTipo === "pessoa" ? dados.destinatariosIds : [],
                  observacao: dados.observacao,
                }, "Manutenção reenviada.");
              if (tipo === "finalizar") acao(m, "finalizar", { custo: dados.custo, gastoDescricao: dados.gastoDescricao }, "Manutenção finalizada. 🏁");
              if (tipo === "pecaUsada" || tipo === "pecaQuebrada") registrarPeca(m, tipo === "pecaUsada" ? "usada" : "quebrada", dados);
              if (tipo === "aceitar")
                acao(m, "aceitar", { dataPrevista: dados.dataPrevista || null }, "Manutenção aceita: agora ela é sua.");
              if (tipo === "designar")
                acao(m, "designar", { destinatariosIds: dados.destinatariosIds }, "Pronto: a manutenção foi para quem você escolheu.");
              if (tipo === "ocorrencia")
                acao(m, "ocorrencias", { descricao: dados.descricao, maquinaId: dados.maquinaId || null, tipoProblema: dados.tipoProblema || null }, "Ocorrência juntada. ✅");
              if (tipo === "editar")
                acao(m, "", { titulo: dados.titulo, descricao: dados.descricao, tipoProblema: dados.tipoProblema || null, prazo: dados.prazo || null, urgencia: dados.urgencia || "BAIXA" }, "Manutenção atualizada.", "put");
              if (tipo === "pecas") {
                if (dados.modo === "compra")
                  acao(
                    m,
                    "pedir-compra",
                    {
                      pecaId: dados.pecaId || null,
                      nomeItem: dados.pecaId ? null : dados.nomeItem,
                      quantidade: Number(dados.quantidade),
                      previsaoChegada: dados.previsaoChegada,
                      prazo: dados.prazo || null,
                      observacao: dados.observacao || null,
                    },
                    "Pedido de compra enviado. O prazo da manutenção mudou.",
                  );
                else
                  acao(m, "pecas-necessarias", { pecaId: dados.pecaId, quantidade: Number(dados.quantidade), observacao: dados.observacao || null }, "Peça adicionada à manutenção.");
              }
            }}
          >
            <p className="text-sm text-gray-600">
              <b>{modal.manutencao.titulo}</b> · {modal.manutencao.loja?.nome || ""}
              {modal.manutencao.maquina ? ` · ${modal.manutencao.maquina.codigo}` : ""}
            </p>

            {modal.tipo === "autorizar" && (
              <>
                <p className="text-sm whitespace-pre-line text-gray-700">{modal.manutencao.descricao}</p>
                <p className="text-sm font-black text-gray-700">Para quem vai?</p>
                <EscolhaDestino valor={modal.dados} aoMudar={(d) => setModal((mm) => ({ ...mm, dados: d }))} destinos={destinos} />
                <label className="flex items-center gap-2 text-sm text-gray-600">
                  Prazo (opcional)
                  <input type="date" value={modal.dados.prazo || ""} onChange={(e) => mudarModal("prazo", e.target.value)} className="input-field w-auto" />
                </label>
              </>
            )}
            {modal.tipo === "recusar" && (
              <textarea value={modal.dados.motivo || ""} onChange={(e) => mudarModal("motivo", e.target.value)} rows={3} placeholder="Por que não vai ser feita? (quem pediu vai ver)" className="input-field w-full" required minLength={3} />
            )}
            {modal.tipo === "concluir" && (
              <textarea value={modal.dados.observacao || ""} onChange={(e) => mudarModal("observacao", e.target.value)} rows={3} placeholder="O que foi feito? (opcional)" className="input-field w-full" />
            )}
            {modal.tipo === "servico" && (
              <>
                <input value={modal.dados.servico || ""} onChange={(e) => mudarModal("servico", e.target.value)} placeholder="Qual serviço? Ex.: serralheiro, eletricista" className="input-field w-full" required minLength={3} />
                <p className="text-xs text-gray-500">A manutenção continua com você. Quando o serviço for feito, toque em Concluir.</p>
              </>
            )}
            {modal.tipo === "aguardar" && (
              <>
                <textarea value={modal.dados.motivo || ""} onChange={(e) => mudarModal("motivo", e.target.value)} rows={3} placeholder="Por que não deu? Ex.: faltou a peça X" className="input-field w-full" required minLength={3} />
                <p className="text-xs text-gray-500">Ela volta para o admin, que reenvia para você ou para outra pessoa.</p>
              </>
            )}
            {modal.tipo === "reenviar" && (
              <>
                <EscolhaDestino valor={modal.dados} aoMudar={(d) => setModal((mm) => ({ ...mm, dados: d }))} destinos={destinos} />
                <input value={modal.dados.observacao || ""} onChange={(e) => mudarModal("observacao", e.target.value)} placeholder="Recado (opcional). Ex.: a peça chegou" className="input-field w-full" />
              </>
            )}
            {modal.tipo === "finalizar" && (
              <>
                <label className="block text-sm font-semibold text-gray-700">
                  Valor gasto (R$) *
                  <CampoDinheiro value={modal.dados.custo} aoMudar={(v) => mudarModal("custo", v)} className="input-field mt-1 w-full" required />
                </label>
                <textarea value={modal.dados.gastoDescricao} onChange={(e) => mudarModal("gastoDescricao", e.target.value)} rows={2} placeholder="O que foi gasto? Ex.: mola + serralheiro (ou: sem gasto, só ajuste)" className="input-field w-full" required minLength={3} />
                <p className="text-xs text-gray-500">Obrigatório. Pode ser R$ 0. Se for maior que zero, entra em Gasto Variável da loja.</p>
              </>
            )}
            {(modal.tipo === "pecaUsada" || modal.tipo === "pecaQuebrada") && (
              <>
                <SelectBusca
                  opcoes={
                    modal.tipo === "pecaUsada"
                      ? meuEstoque.map((i) => ({ valor: i.pecaId || i.peca?.id, rotulo: i.peca?.nome || "Peça", detalhe: `${i.quantidade} comigo` }))
                      : pecas.map((p) => ({ valor: p.id, rotulo: p.nome, detalhe: p.codigo || undefined }))
                  }
                  valor={modal.dados.pecaId || ""}
                  aoMudar={(pecaId) => mudarModal("pecaId", pecaId)}
                  placeholder="Buscar peça"
                  required
                />
                <input type="number" min="1" value={modal.dados.quantidade} onChange={(e) => mudarModal("quantidade", e.target.value)} className="input-field w-full" required />
                <input value={modal.dados.observacao || ""} onChange={(e) => mudarModal("observacao", e.target.value)} placeholder="Observação (opcional)" className="input-field w-full" />
              </>
            )}

            {modal.tipo === "aceitar" && (() => {
              const esperaPeca = (modal.manutencao.pecasNecessarias || []).filter((p) => p.situacao === "COMPRA_SOLICITADA");
              return (
                <>
                  {modal.manutencao.situacaoPecas === "TEM_PECA" && (
                    <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-800">
                      ✅ Agora tem peça: o que foi pedido para compra já está no estoque. Escolha o dia que você vai fazer.
                    </p>
                  )}
                  {esperaPeca.length > 0 && modal.manutencao.situacaoPecas !== "TEM_PECA" && (
                    <p className="rounded-lg bg-violet-50 p-2 text-sm text-violet-800">
                      🛒 Tem peça pedida para compra ({esperaPeca.map((p) => `${p.quantidade}× ${p.nome}, chega ${dataCurta(p.previsaoChegada)}`).join("; ")}). Escolha um dia depois que ela chegar.
                    </p>
                  )}
                  <label className="block text-sm font-semibold text-gray-700">
                    📅 Que dia você vai fazer?{esperaPeca.length > 0 ? " *" : " (opcional)"}
                    <input
                      type="date"
                      value={modal.dados.dataPrevista || ""}
                      min={hojeBrasilia()}
                      onChange={(e) => mudarModal("dataPrevista", e.target.value)}
                      className="input-field mt-1 w-full"
                      required={esperaPeca.length > 0}
                    />
                  </label>
                  {modal.manutencao.prazo && <p className="text-xs text-gray-500">Prazo da manutenção: {dataCurta(modal.manutencao.prazo)}</p>}
                </>
              );
            })()}
            {modal.tipo === "designar" && (
              <>
                <p className="text-sm text-gray-600">Escolha quem do setor vai fazer (pode ser você). Quem aceitar primeiro fica com ela.</p>
                <SeletorPessoas
                  opcoes={(destinos.pessoas || []).filter((p) => p.role === modal.manutencao.setor)}
                  valor={modal.dados.destinatariosIds || []}
                  aoMudar={(ids) => mudarModal("destinatariosIds", ids)}
                  placeholder="Adicionar pessoa do setor..."
                  vazio="Ninguém escolhido ainda"
                />
              </>
            )}
            {modal.tipo === "ocorrencia" && (
              <>
                <p className="text-xs text-gray-500">Outro problema na mesma loja que ainda não foi resolvido: fica junto nesta manutenção.</p>
                <SelectBusca
                  opcoes={(destinos.maquinas || [])
                    .filter((mq) => mq.lojaId === modal.manutencao.lojaId)
                    .map((mq) => ({ valor: mq.id, rotulo: `${mq.codigo}${mq.tipo ? ` – ${mq.tipo}` : ""}`, detalhe: mq.nome || undefined }))}
                  valor={modal.dados.maquinaId || ""}
                  aoMudar={(maquinaId) => mudarModal("maquinaId", maquinaId)}
                  opcaoVazia="Problema na loja (não numa máquina)"
                  placeholder="🎰 Máquina (opcional)"
                />
                <div className="flex flex-wrap gap-1.5">
                  {TIPOS_PROBLEMA.map((t) => (
                    <button
                      key={t.valor}
                      type="button"
                      onClick={() => mudarModal("tipoProblema", modal.dados.tipoProblema === t.valor ? "" : t.valor)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${modal.dados.tipoProblema === t.valor ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700"}`}
                    >
                      {t.icone} {t.rotulo}
                    </button>
                  ))}
                </div>
                <textarea value={modal.dados.descricao || ""} onChange={(e) => mudarModal("descricao", e.target.value)} rows={3} placeholder="O que aconteceu?" className="input-field w-full" required minLength={3} />
              </>
            )}
            {modal.tipo === "editar" && (
              <>
                <input value={modal.dados.titulo || ""} onChange={(e) => mudarModal("titulo", e.target.value)} maxLength={150} placeholder="Resumo" className="input-field w-full" required minLength={3} />
                <textarea value={modal.dados.descricao || ""} onChange={(e) => mudarModal("descricao", e.target.value)} rows={4} placeholder="Detalhes" className="input-field w-full" required minLength={3} />
                <div className="flex flex-wrap gap-1.5">
                  {TIPOS_PROBLEMA.map((t) => (
                    <button
                      key={t.valor}
                      type="button"
                      onClick={() => mudarModal("tipoProblema", modal.dados.tipoProblema === t.valor ? "" : t.valor)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${modal.dados.tipoProblema === t.valor ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white text-gray-700"}`}
                    >
                      {t.icone} {t.rotulo}
                    </button>
                  ))}
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-600">
                  Prazo
                  <input type="date" value={modal.dados.prazo || ""} onChange={(e) => mudarModal("prazo", e.target.value)} className="input-field w-auto" />
                </label>
                <SeletorUrgencia valor={modal.dados.urgencia} aoMudar={(v) => mudarModal("urgencia", v)} />
              </>
            )}
            {modal.tipo === "pecas" && (() => {
              const d = modal.dados;
              if (d.carregando) return <p className="text-sm text-gray-500">Carregando o estoque...</p>;
              const peca = (d.estoque || []).find((p) => p.id === d.pecaId);
              const quantidade = Number(d.quantidade) || 0;
              const falta = peca ? quantidade > peca.livre : false;
              const compra = d.modo === "compra";
              return (
                <>
                  <div className="inline-flex rounded-xl bg-gray-100 p-1">
                    {[
                      ["estoque", "📦 Do estoque"],
                      ["compra", "🛒 Pedir compra"],
                    ].map(([modo, rotulo]) => (
                      <button
                        key={modo}
                        type="button"
                        onClick={() => setModal((mm) => ({ ...mm, dados: { ...mm.dados, modo, prazo: mm.dados.prazo } }))}
                        className={`rounded-lg px-3 py-1.5 text-sm font-bold ${d.modo === modo ? "bg-white text-gray-900 shadow" : "text-gray-500"}`}
                      >
                        {rotulo}
                      </button>
                    ))}
                  </div>
                  <SelectBusca
                    opcoes={(d.estoque || []).map((p) => ({
                      valor: p.id,
                      rotulo: p.nome,
                      detalhe: `${p.livre} disponível${p.livre === 1 ? "" : "is"} (depósito ${p.central} + carrinho ${p.carrinho}${p.jaSeparada ? ` − ${p.jaSeparada} já nesta` : ""})`,
                    }))}
                    valor={d.pecaId || ""}
                    aoMudar={(pecaId) => mudarModal("pecaId", pecaId)}
                    opcaoVazia={compra ? "Peça não cadastrada (escrever o nome)" : undefined}
                    placeholder="Buscar peça"
                    required={!compra}
                  />
                  {compra && !d.pecaId && (
                    <input value={d.nomeItem || ""} onChange={(e) => mudarModal("nomeItem", e.target.value)} placeholder="Nome da peça" className="input-field w-full" required minLength={2} />
                  )}
                  <label className="block text-sm font-semibold text-gray-700">
                    Quantidade
                    <input type="number" min="1" step="1" value={d.quantidade} onChange={(e) => mudarModal("quantidade", e.target.value)} className="input-field mt-1 w-full" required />
                  </label>
                  {peca && (
                    <p className={`rounded-lg p-2 text-sm ${falta ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800"}`}>
                      {falta
                        ? `⚠️ Só tem ${peca.livre} no estoque (depósito ${peca.central} + carrinho de ${d.executor?.nome || "quem vai fazer"} ${peca.carrinho}). ${compra ? "" : "Peça a compra da que falta."}`
                        : `✅ Tem no estoque: ${peca.livre} (depósito ${peca.central} + carrinho de ${d.executor?.nome || "quem vai fazer"} ${peca.carrinho}).`}
                    </p>
                  )}
                  {falta && !compra && (
                    <button type="button" onClick={() => mudarModal("modo", "compra")} className="w-full rounded-lg border border-violet-300 bg-violet-50 px-3 py-2 text-sm font-bold text-violet-800">
                      🛒 Não tem: pedir compra dessa peça
                    </button>
                  )}
                  {compra && (
                    <>
                      <label className="block text-sm font-semibold text-gray-700">
                        Dia que a peça deve chegar *
                        <input
                          type="date"
                          min={hojeBrasilia()}
                          value={d.previsaoChegada || ""}
                          onChange={(e) => setModal((mm) => ({ ...mm, dados: { ...mm.dados, previsaoChegada: e.target.value, prazo: somarDias(e.target.value, 1) } }))}
                          className="input-field mt-1 w-full"
                          required
                        />
                      </label>
                      <label className="block text-sm font-semibold text-gray-700">
                        Novo prazo da manutenção
                        <input type="date" min={d.previsaoChegada || undefined} value={d.prazo || ""} onChange={(e) => mudarModal("prazo", e.target.value)} className="input-field mt-1 w-full" />
                        <span className="mt-1 block text-xs font-normal text-gray-500">
                          Já vem 1 dia depois da chegada. {modal.manutencao.aceitaPorId ? `A manutenção volta para ${modal.manutencao.aceitaPor?.nome || "quem estava com ela"} aceitar de novo e dizer o dia que vai fazer.` : ""}
                        </span>
                      </label>
                    </>
                  )}
                  <input value={d.observacao || ""} onChange={(e) => mudarModal("observacao", e.target.value)} placeholder="Observação (opcional)" className="input-field w-full" />
                </>
              );
            })()}

            {erroModal && <p className="text-sm text-rose-600">{erroModal}</p>}
            <div className="grid grid-cols-2 gap-3">
              <button type="button" onClick={() => setModal(null)} disabled={enviando} className="btn-secondary">Cancelar</button>
              <button
                type="submit"
                disabled={
                  enviando ||
                  (["reenviar", "autorizar"].includes(modal.tipo) &&
                    (modal.dados.destinoTipo === "setor" ? !modal.dados.setor : !(modal.dados.destinatariosIds || []).length)) ||
                  (modal.tipo === "designar" && !(modal.dados.destinatariosIds || []).length) ||
                  (modal.tipo === "pecas" &&
                    (modal.dados.carregando ||
                      (modal.dados.modo === "estoque" &&
                        (() => {
                          const peca = (modal.dados.estoque || []).find((p) => p.id === modal.dados.pecaId);
                          return !peca || Number(modal.dados.quantidade) > peca.livre;
                        })())))
                }
                className="btn-primary disabled:opacity-50"
              >
                {enviando ? "Salvando..." : modal.tipo === "pecas" && modal.dados.modo === "compra" ? "Enviar pedido de compra" : "Confirmar"}
              </button>
            </div>
          </form>
        )}
      </Modal>
      <Footer />
    </div>
  );
}
