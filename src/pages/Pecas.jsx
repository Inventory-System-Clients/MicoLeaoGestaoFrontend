import { useEstadoTela } from "../utils/lembrarTela";
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import api from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageLoader } from "../components/Loading";
import { AlertBox, Badge } from "../components/UIComponents";
import { confirmar, erro } from "../utils/alerts";
import { pode } from "../utils/perfis";
import { SelectBusca } from "../components/SelectBusca";
import { CampoDinheiro } from "../components/CampoDinheiro";

const formPecaInicial = {
  codigo: "",
  nome: "",
  descricao: "",
  unidade: "un",
  quantidadeEstoque: "",
  estoqueMinimo: "",
  custoUnitario: "",
};

const formatarDataHora = (dataIso) => {
  if (!dataIso) return "-";
  const data = new Date(dataIso);
  if (Number.isNaN(data.getTime())) return "-";
  return data.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const moeda = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

const normalizarTexto = (valor) =>
  String(valor || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim()
    .toLowerCase();

const num = (v) => Number(v || 0);

const estaBaixo = (peca) =>
  peca.ativo !== false &&
  num(peca.estoqueMinimo) > 0 &&
  num(peca.quantidadeEstoque) < num(peca.estoqueMinimo);

// Mensagem clara mesmo quando o servidor não responde (sem internet, sistema
// reiniciando durante uma atualização) ou responde sem texto de erro.
const mensagemErro = (err, padrao) => {
  const doServidor = err?.response?.data?.error;
  if (doServidor) return `${padrao}: ${doServidor}`;
  if (!err?.response) {
    return `${padrao}: o servidor não respondeu (sem internet ou o sistema está reiniciando). Tente de novo em instantes.`;
  }
  return `${padrao} (código ${err.response.status}).`;
};

const FILTROS_STATUS = [
  ["ativas", "Ativas"],
  ["baixo", "Estoque baixo"],
  ["comFuncionarios", "Com funcionários"],
  ["quebradas", "Com quebradas"],
  ["todos", "Todas"],
  ["inativas", "Inativas"],
];

export default function Pecas() {
  const { usuario, loading: authLoading } = useAuth();
  // Acessos (permissoes): sem ajuste vale a regra de perfil de antes.
  // "Modo gestão" (estoque, carrinhos, envios) segue "ver envios de peças";
  // os botões dentro dele, o servidor confere ação por ação.
  const regraGestaoPecas = ["ADMIN", "DESENVOLVEDOR", "FUNCIONARIO_CADASTRO"].includes(
    usuario?.role,
  );
  const isAdmin = pode(usuario, "pecas.verEnvios", regraGestaoPecas);
  const podeCriarPeca = pode(usuario, "pecas.criar", regraGestaoPecas);
  // Quem tem carrinho de peças próprio (permissão "pecas.carrinhoProprio")
  const isFuncionario = pode(usuario, "pecas.carrinhoProprio");

  const [pecas, setPecas] = useState([]);
  const [funcionarios, setFuncionarios] = useState([]);
  const [envios, setEnvios] = useState([]);
  const [estoquesFuncionarios, setEstoquesFuncionarios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [recarregando, setRecarregando] = useState(false);
  const [falhasCarga, setFalhasCarga] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [formPeca, setFormPeca] = useState(formPecaInicial);
  const [editandoPeca, setEditandoPeca] = useState(null);
  const [mostrarFormulario, setMostrarFormulario] = useState(false);
  const [busca, setBusca] = useEstadoTela("busca", "");
  const [statusFiltro, setStatusFiltro] = useEstadoTela("status", "ativas");
  const [ordenacao, setOrdenacao] = useEstadoTela("ordenacao", "nome");
  const [verTodoHistorico, setVerTodoHistorico] = useState(false);
  const [filtroHistorico, setFiltroHistorico] = useState("");

  // "detalhe:<id>", "quantidade:<id>", "envio:<id>" ou "devolver:<id>"
  const [acaoAbertaId, setAcaoAbertaId] = useState(null);
  const [formQuantidade, setFormQuantidade] = useState({ quantidade: "" });
  const [formEnvio, setFormEnvio] = useState({
    funcionarioId: "",
    quantidade: "",
    observacao: "",
  });
  const [formDevolucao, setFormDevolucao] = useState({
    quantidade: "",
    observacao: "",
  });

  // Cada parte carrega sozinha: se uma chamada falhar, as outras continuam
  // aparecendo e o aviso diz qual parte não veio (antes uma falha zerava tudo).
  const carregarDados = useCallback(async () => {
    setRecarregando(true);
    const partes = isAdmin
      ? [
          ["peças", api.get("/pecas", { params: { incluirInativas: true } }), setPecas],
          ["funcionários", api.get("/manutencoes/funcionarios"), setFuncionarios],
          ["envios", api.get("/pecas/envios"), setEnvios],
          ["peças com funcionários", api.get("/pecas/estoque-funcionario"), setEstoquesFuncionarios],
        ]
      : [["suas peças", api.get("/pecas/estoque-funcionario"), setEstoquesFuncionarios]];

    const resultados = await Promise.allSettled(partes.map((p) => p[1]));
    const falhas = [];
    resultados.forEach((resultado, i) => {
      const [nome, , setter] = partes[i];
      if (resultado.status === "fulfilled") {
        setter(Array.isArray(resultado.value.data) ? resultado.value.data : []);
      } else {
        falhas.push(mensagemErro(resultado.reason, `Não carregou ${nome}`));
      }
    });
    setFalhasCarga(falhas);
    setLoading(false);
    setRecarregando(false);
  }, [isAdmin]);

  useEffect(() => {
    if (authLoading) return;
    carregarDados();
  }, [authLoading, carregarDados]);

  // Quanto de cada peça está com cada funcionário
  const carrinhosAtivos = useMemo(
    () => estoquesFuncionarios.filter((item) => num(item.quantidade) > 0),
    [estoquesFuncionarios],
  );

  const comFuncionariosPorPeca = useMemo(() => {
    const mapa = {};
    carrinhosAtivos.forEach((item) => {
      const id = item.peca?.id || item.pecaId;
      if (!mapa[id]) mapa[id] = { total: 0, itens: [] };
      mapa[id].total += num(item.quantidade);
      mapa[id].itens.push(item);
    });
    return mapa;
  }, [carrinhosAtivos]);

  const carrinhosPorFuncionario = useMemo(() => {
    const mapa = {};
    carrinhosAtivos.forEach((item) => {
      const id = item.funcionario?.id || item.funcionarioId;
      if (!mapa[id]) {
        mapa[id] = { id, nome: item.funcionario?.nome || "-", total: 0, itens: [] };
      }
      mapa[id].total += num(item.quantidade);
      mapa[id].itens.push(item);
    });
    return Object.values(mapa).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [carrinhosAtivos]);

  const enviosPorPeca = useMemo(() => {
    const mapa = {};
    envios.forEach((envio) => {
      const id = envio.peca?.id || envio.pecaId;
      if (!mapa[id]) mapa[id] = [];
      mapa[id].push(envio);
    });
    return mapa;
  }, [envios]);

  const pecasFiltradas = useMemo(() => {
    const termo = normalizarTexto(busca);
    const lista = pecas.filter((peca) => {
      const texto = normalizarTexto(
        [peca.codigo, peca.nome, peca.descricao].join(" "),
      );
      if (termo && !texto.includes(termo)) return false;
      if (statusFiltro === "ativas") return peca.ativo !== false;
      if (statusFiltro === "inativas") return peca.ativo === false;
      if (statusFiltro === "baixo") return estaBaixo(peca);
      if (statusFiltro === "comFuncionarios") return !!comFuncionariosPorPeca[peca.id];
      if (statusFiltro === "quebradas") return num(peca.quantidadeQuebrada) > 0;
      return true;
    });

    return [...lista].sort((a, b) => {
      if (ordenacao === "estoque") {
        return num(a.quantidadeEstoque) - num(b.quantidadeEstoque);
      }
      if (ordenacao === "recentes") {
        return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
      }
      return String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR");
    });
  }, [busca, statusFiltro, ordenacao, pecas, comFuncionariosPorPeca]);

  const resumo = useMemo(() => {
    const ativas = pecas.filter((peca) => peca.ativo !== false);
    return {
      ativas: ativas.length,
      inativas: pecas.length - ativas.length,
      baixoEstoque: ativas.filter(estaBaixo).length,
      totalCentral: ativas.reduce((acc, peca) => acc + num(peca.quantidadeEstoque), 0),
      totalCarrinhos: carrinhosAtivos.reduce((acc, item) => acc + num(item.quantidade), 0),
      quebradas: pecas.reduce((acc, peca) => acc + num(peca.quantidadeQuebrada), 0),
      valorDeposito: ativas.reduce(
        (acc, peca) => acc + num(peca.quantidadeEstoque) * num(peca.custoUnitario),
        0,
      ),
    };
  }, [carrinhosAtivos, pecas]);

  const historicoFiltrado = useMemo(() => {
    if (!filtroHistorico) return envios;
    return envios.filter(
      (envio) =>
        (envio.funcionario?.id || envio.funcionarioId) === filtroHistorico ||
        (envio.peca?.id || envio.pecaId) === filtroHistorico,
    );
  }, [envios, filtroHistorico]);

  const abrirNovaPeca = () => {
    setEditandoPeca(null);
    setFormPeca(formPecaInicial);
    setMostrarFormulario(true);
  };

  const abrirEdicao = (peca) => {
    setEditandoPeca(peca);
    setFormPeca({
      codigo: peca.codigo || "",
      nome: peca.nome || "",
      descricao: peca.descricao || "",
      unidade: peca.unidade || "un",
      quantidadeEstoque: peca.quantidadeEstoque ?? "",
      estoqueMinimo: peca.estoqueMinimo ?? "",
      custoUnitario: peca.custoUnitario ?? "",
    });
    setMostrarFormulario(true);
  };

  const fecharFormulario = () => {
    setEditandoPeca(null);
    setFormPeca(formPecaInicial);
    setMostrarFormulario(false);
  };

  const handleSalvarPeca = async (event) => {
    event.preventDefault();
    if (!formPeca.nome.trim()) {
      setError("Informe o nome da peça.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");

      const payload = {
        codigo: formPeca.codigo.trim() || null,
        nome: formPeca.nome.trim().toLocaleUpperCase("pt-BR"),
        descricao: formPeca.descricao.trim() || null,
        unidade: "un",
        quantidadeEstoque: Number(formPeca.quantidadeEstoque || 0),
        estoqueMinimo: Number(formPeca.estoqueMinimo || 0),
        custoUnitario: formPeca.custoUnitario || null,
      };

      if (editandoPeca) {
        await api.put(`/pecas/${editandoPeca.id}`, payload);
        setSuccess("Peça atualizada com sucesso.");
      } else {
        await api.post("/pecas", payload);
        setSuccess("Peça cadastrada com sucesso.");
      }

      fecharFormulario();
      await carregarDados();
    } catch (err) {
      setError(
        mensagemErro(err, editandoPeca ? "Erro ao atualizar peça" : "Erro ao cadastrar peça"),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleExcluirPeca = async (peca) => {
    const confirmado = await confirmar({
      title: `Excluir a peça "${peca.nome}"?`,
      text: "Ela some do cadastro de peças.",
      confirmButtonText: "Excluir",
    });
    if (!confirmado) return;

    const excluir = async (forcar) => {
      const response = await api.delete(`/pecas/${peca.id}${forcar ? "?forcar=1" : ""}`);
      setSuccess(response.data?.message || "Peça excluída.");
      await carregarDados();
    };

    try {
      setError("");
      setSuccess("");
      await excluir(false);
    } catch (err) {
      // Peça usada em manutenção ou no carrinho de alguém: avisa e, se
      // confirmar, exclui de todo lugar
      if (err?.response?.status === 409 && err.response.data?.precisaConfirmar) {
        const mesmoAssim = await confirmar({
          title: "Atenção: essa peça está em uso",
          text: `${err.response.data.error} Excluir mesmo assim?`,
          confirmButtonText: "Excluir de todo lugar",
        });
        if (!mesmoAssim) return;
        try {
          await excluir(true);
        } catch (err2) {
          erro("Não foi possível excluir", mensagemErro(err2, "Erro ao excluir peça"));
        }
        return;
      }
      // Popup: o aviso do topo da página não aparece para quem está lá embaixo na lista
      erro("Não foi possível excluir", mensagemErro(err, "Erro ao excluir peça"));
    }
  };

  const reativarPeca = async (peca) => {
    try {
      setError("");
      setSuccess("");
      await api.put(`/pecas/${peca.id}`, { ativo: true });
      setSuccess("Peça reativada.");
      await carregarDados();
    } catch (err) {
      setError(mensagemErro(err, "Erro ao reativar peça"));
    }
  };

  const abrirAcao = (id, tipo) => {
    const chave = `${tipo}:${id}`;
    setAcaoAbertaId((atual) => (atual === chave ? null : chave));
    setFormQuantidade({ quantidade: "" });
    setFormEnvio({ funcionarioId: "", quantidade: "", observacao: "" });
    setFormDevolucao({ quantidade: "", observacao: "" });
  };

  const handleLancarQuantidade = async (event, pecaId) => {
    event.preventDefault();
    const quantidadeNumerica = Number(formQuantidade.quantidade);
    if (!Number.isInteger(quantidadeNumerica) || quantidadeNumerica <= 0) {
      setError("Informe uma quantidade válida (inteiro maior que zero).");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");
      await api.post(`/pecas/${pecaId}/lancar-quantidade`, {
        quantidade: quantidadeNumerica,
      });
      setAcaoAbertaId(null);
      setSuccess("Quantidade adicionada ao depósito.");
      await carregarDados();
    } catch (err) {
      setError(mensagemErro(err, "Erro ao lançar quantidade"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnviarPeca = async (event, pecaId) => {
    event.preventDefault();
    const quantidadeNumerica = Number(formEnvio.quantidade);
    if (!formEnvio.funcionarioId) {
      setError("Selecione o funcionário.");
      return;
    }
    if (!Number.isInteger(quantidadeNumerica) || quantidadeNumerica <= 0) {
      setError("Informe uma quantidade válida (inteiro maior que zero).");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");
      await api.post(`/pecas/${pecaId}/enviar`, {
        funcionarioId: formEnvio.funcionarioId,
        quantidade: quantidadeNumerica,
        observacao: formEnvio.observacao || null,
      });
      setAcaoAbertaId(null);
      setSuccess("Peça enviada para o carrinho do funcionário.");
      await carregarDados();
    } catch (err) {
      setError(mensagemErro(err, "Erro ao enviar peça para o funcionário"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDevolverPeca = async (event, item) => {
    event.preventDefault();
    const quantidadeNumerica = Number(formDevolucao.quantidade);
    if (!Number.isInteger(quantidadeNumerica) || quantidadeNumerica <= 0) {
      setError("Informe uma quantidade válida (inteiro maior que zero).");
      return;
    }
    if (quantidadeNumerica > num(item.quantidade)) {
      setError("Você não tem essa quantidade para devolver.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");
      await api.post(`/pecas/${item.peca?.id}/devolver`, {
        quantidade: quantidadeNumerica,
        observacao: formDevolucao.observacao || null,
      });
      setAcaoAbertaId(null);
      setSuccess("Peça devolvida para o depósito.");
      await carregarDados();
    } catch (err) {
      setError(mensagemErro(err, "Erro ao devolver peça"));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading || authLoading) {
    return <PageLoader />;
  }

  const verCarrinhoDe = (funcionarioId) => {
    setFiltroHistorico(funcionarioId);
    setVerTodoHistorico(true);
    document.getElementById("historico-pecas")?.scrollIntoView({ behavior: "smooth" });
  };

  const cartoesResumo = isAdmin
    ? [
        { rotulo: "Peças ativas", valor: resumo.ativas, extra: resumo.inativas ? `${resumo.inativas} inativa(s)` : "", filtro: "ativas" },
        { rotulo: "Estoque baixo", valor: resumo.baixoEstoque, extra: "abaixo do mínimo", filtro: "baixo", alerta: resumo.baixoEstoque > 0 },
        { rotulo: "No depósito", valor: resumo.totalCentral, extra: resumo.valorDeposito ? moeda.format(resumo.valorDeposito) : "unidades", filtro: "ativas" },
        { rotulo: "Com funcionários", valor: resumo.totalCarrinhos, extra: `${carrinhosPorFuncionario.length} funcionário(s)`, filtro: "comFuncionarios" },
        { rotulo: "Quebradas", valor: resumo.quebradas, extra: "aguardando destino", filtro: "quebradas", alerta: resumo.quebradas > 0 },
      ]
    : [
        { rotulo: "Tipos de peça comigo", valor: carrinhosAtivos.length },
        { rotulo: "Unidades comigo", valor: resumo.totalCarrinhos },
      ];

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />

      <main className="mx-auto max-w-7xl space-y-5 px-4 py-8 sm:px-6 lg:px-8">
        {/* Cabeçalho */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-black text-gray-900">🧰 Peças</h1>
            <p className="text-sm text-gray-600">
              {isAdmin
                ? "Tudo do estoque de peças numa tela só: depósito, o que está com cada funcionário e os envios."
                : "Peças que estão com você para usar nas manutenções."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={carregarDados}
              disabled={recarregando}
              className="btn-secondary px-4 py-2 text-sm disabled:opacity-60"
            >
              {recarregando ? "Atualizando..." : "↻ Atualizar"}
            </button>
            {podeCriarPeca && (
              <button type="button" onClick={abrirNovaPeca} className="btn-primary px-4 py-2 text-sm">
                + Nova peça
              </button>
            )}
          </div>
        </header>

        {falhasCarga.length > 0 && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            <p className="font-bold">Parte dos dados não carregou:</p>
            <ul className="mt-1 list-disc pl-5">
              {falhasCarga.map((falha) => (
                <li key={falha}>{falha}</li>
              ))}
            </ul>
            <button
              type="button"
              onClick={carregarDados}
              disabled={recarregando}
              className="btn-secondary mt-3 px-3 py-1.5 text-xs disabled:opacity-60"
            >
              {recarregando ? "Tentando..." : "Tentar de novo"}
            </button>
          </div>
        )}
        {error && (
          <AlertBox type="error" message={error} onClose={() => setError("")} />
        )}
        {success && (
          <AlertBox type="success" message={success} onClose={() => setSuccess("")} />
        )}

        {/* Resumo: clicar filtra a lista */}
        <section className={`grid grid-cols-2 gap-3 ${isAdmin ? "md:grid-cols-5" : "md:grid-cols-2"}`}>
          {cartoesResumo.map((cartao) => {
            const ativo = isAdmin && cartao.filtro && statusFiltro === cartao.filtro && cartao.rotulo !== "No depósito";
            const Tag = isAdmin && cartao.filtro ? "button" : "div";
            return (
              <Tag
                key={cartao.rotulo}
                type={Tag === "button" ? "button" : undefined}
                onClick={Tag === "button" ? () => setStatusFiltro(cartao.filtro) : undefined}
                title={Tag === "button" ? "Clique para filtrar a lista" : undefined}
                className={`rounded-lg border p-4 text-left shadow-sm transition ${
                  cartao.alerta ? "border-red-200 bg-red-50" : "border-orange-100 bg-white"
                } ${Tag === "button" ? "hover:border-orange-400" : ""} ${
                  ativo ? "ring-2 ring-orange-400" : ""
                }`}
              >
                <p className="text-xs font-bold uppercase text-gray-500">{cartao.rotulo}</p>
                <p className={`mt-1 text-2xl font-black ${cartao.alerta ? "text-red-700" : "text-gray-900"}`}>
                  {cartao.valor}
                </p>
                {cartao.extra && <p className="text-xs text-gray-500">{cartao.extra}</p>}
              </Tag>
            );
          })}
        </section>

        {isAdmin ? (
          <section className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
            {/* Lista de peças */}
            <div className="card">
              <div className="mb-3 flex flex-wrap items-end gap-3">
                <div className="min-w-56 flex-1">
                  <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                    Buscar peça
                  </label>
                  <input
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    className="input-field"
                    placeholder="Nome, código ou descrição"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                    Ordenar
                  </label>
                  <select
                    value={ordenacao}
                    onChange={(e) => setOrdenacao(e.target.value)}
                    className="select-field"
                  >
                    <option value="nome">Nome (A-Z)</option>
                    <option value="estoque">Menor estoque primeiro</option>
                    <option value="recentes">Alteradas por último</option>
                  </select>
                </div>
              </div>

              <div className="mb-4 flex flex-wrap items-center gap-2">
                {FILTROS_STATUS.map(([valor, rotulo]) => (
                  <button
                    key={valor}
                    type="button"
                    onClick={() => setStatusFiltro(valor)}
                    className={`rounded-full border px-3 py-1 text-xs font-bold transition ${
                      statusFiltro === valor
                        ? "border-orange-500 bg-orange-500 text-white"
                        : "border-gray-200 bg-white text-gray-700 hover:border-orange-300"
                    }`}
                  >
                    {rotulo}
                  </button>
                ))}
                <span className="ml-auto text-xs font-bold text-gray-500">
                  {pecasFiltradas.length} peça(s)
                </span>
              </div>

              {pecasFiltradas.length === 0 ? (
                <div className="rounded-lg border border-dashed border-orange-200 p-8 text-center text-sm text-gray-600">
                  {pecas.length === 0
                    ? "Nenhuma peça cadastrada ainda."
                    : "Nenhuma peça encontrada com estes filtros."}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="table-modern [&_td]:px-3 [&_td]:py-3 [&_th]:px-3 [&_th]:py-3">
                    <thead>
                      <tr>
                        <th>Peça</th>
                        <th className="text-center" title="No depósito / estoque mínimo">Depósito</th>
                        <th className="text-center">Com func.</th>
                                                <th className="text-center">Quebradas</th>
                        <th>Custo un.</th>
                        <th className="text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pecasFiltradas.map((peca) => {
                        const baixo = estaBaixo(peca);
                        const comFunc = comFuncionariosPorPeca[peca.id];
                        const enviosDaPeca = enviosPorPeca[peca.id] || [];
                        const [modo, idAberto] = String(acaoAbertaId || "").split(":");
                        const aberta = idAberto === peca.id ? modo : null;
                        const inativa = peca.ativo === false;

                        return (
                          <Fragment key={peca.id}>
                            <tr className={inativa ? "opacity-60" : ""}>
                              <td className="whitespace-normal">
                                <button
                                  type="button"
                                  onClick={() => abrirAcao(peca.id, "detalhe")}
                                  className="min-w-40 max-w-xs text-left"
                                  title="Ver detalhes"
                                >
                                  <span className="flex flex-wrap items-center gap-2">
                                    <span className="font-black text-gray-900 hover:text-orange-600">
                                      {aberta === "detalhe" ? "▾" : "▸"} {peca.nome}
                                    </span>
                                    {inativa && (
                                      <Badge variant="danger" size="sm">Inativa</Badge>
                                    )}
                                    {baixo && (
                                      <Badge variant="danger" size="sm">Baixo</Badge>
                                    )}
                                  </span>
                                  <span className="block text-xs text-gray-500">
                                    {peca.codigo || "Sem código"}
                                    {peca.descricao ? ` · ${peca.descricao}` : ""}
                                  </span>
                                </button>
                              </td>
                              <td className="text-center">
                                <span className={`text-base font-black ${baixo ? "text-red-600" : "text-emerald-700"}`}>
                                  {num(peca.quantidadeEstoque)}
                                </span>
                                <span className="block text-[11px] text-gray-400">mín {num(peca.estoqueMinimo)}</span>
                              </td>
                              <td className="text-center">
                                {comFunc ? (
                                  <button
                                    type="button"
                                    onClick={() => abrirAcao(peca.id, "detalhe")}
                                    className="font-bold text-blue-700 hover:underline"
                                    title={comFunc.itens
                                      .map((i) => `${i.funcionario?.nome || "-"}: ${i.quantidade}`)
                                      .join("\n")}
                                  >
                                    {comFunc.total}
                                  </button>
                                ) : (
                                  <span className="text-xs text-gray-400">-</span>
                                )}
                              </td>
                              <td className="text-center">
                                {num(peca.quantidadeQuebrada) > 0 ? (
                                  <span
                                    className="font-bold text-red-600"
                                    title="Devolvidas quebradas em manutenções, aguardando descarte, conserto ou reposição"
                                  >
                                    {peca.quantidadeQuebrada}
                                  </span>
                                ) : (
                                  <span className="text-xs text-gray-400">-</span>
                                )}
                              </td>
                              <td>
                                {peca.custoUnitario ? moeda.format(Number(peca.custoUnitario)) : "-"}
                              </td>
                              <td>
                                <div className="flex justify-end gap-1.5">
                                  {inativa ? (
                                    <button
                                      type="button"
                                      className="btn-secondary px-2.5 py-1.5 text-xs whitespace-nowrap"
                                      onClick={() => reativarPeca(peca)}
                                    >
                                      Reativar
                                    </button>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        className={`px-2.5 py-1.5 text-xs whitespace-nowrap ${aberta === "quantidade" ? "btn-primary" : "btn-secondary"}`}
                                        onClick={() => abrirAcao(peca.id, "quantidade")}
                                        title="Somar unidades que chegaram ao depósito"
                                      >
                                        + Estoque
                                      </button>
                                      <button
                                        type="button"
                                        className={`px-2.5 py-1.5 text-xs whitespace-nowrap ${aberta === "envio" ? "btn-primary" : "btn-secondary"}`}
                                        onClick={() => abrirAcao(peca.id, "envio")}
                                        title="Mandar para o carrinho de um funcionário"
                                      >
                                        Enviar
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    className="btn-secondary px-2.5 py-1.5 text-xs whitespace-nowrap"
                                    onClick={() => abrirEdicao(peca)}
                                  >
                                    Editar
                                  </button>
                                  <button
                                    type="button"
                                    className="btn-danger px-2.5 py-1.5 text-xs whitespace-nowrap"
                                    onClick={() => handleExcluirPeca(peca)}
                                    title="Excluir a peça"
                                  >
                                    Excluir
                                  </button>
                                </div>
                              </td>
                            </tr>

                            {aberta && (
                              <tr>
                                <td colSpan={6} className="bg-orange-50/60 p-0 whitespace-normal">
                                  {aberta === "detalhe" && (
                                    <div className="grid grid-cols-1 gap-4 p-4 md:grid-cols-3">
                                      <div>
                                        <p className="mb-1 text-xs font-bold uppercase text-gray-500">Dados</p>
                                        <p className="text-sm text-gray-700">
                                          Código: <b>{peca.codigo || "-"}</b>
                                        </p>
                                        <p className="text-sm text-gray-700">
                                          Descrição: {peca.descricao || "-"}
                                        </p>
                                        <p className="text-sm text-gray-700">
                                          Valor no depósito:{" "}
                                          <b>
                                            {peca.custoUnitario
                                              ? moeda.format(num(peca.quantidadeEstoque) * num(peca.custoUnitario))
                                              : "-"}
                                          </b>
                                        </p>
                                        <p className="text-xs text-gray-400">
                                          Alterada em {formatarDataHora(peca.updatedAt)}
                                        </p>
                                      </div>
                                      <div>
                                        <p className="mb-1 text-xs font-bold uppercase text-gray-500">
                                          Com quem está
                                        </p>
                                        {comFunc ? (
                                          <ul className="space-y-1">
                                            {comFunc.itens.map((item) => (
                                              <li key={item.id} className="flex justify-between gap-2 text-sm">
                                                <span>{item.funcionario?.nome || "-"}</span>
                                                <b>{item.quantidade} un</b>
                                              </li>
                                            ))}
                                          </ul>
                                        ) : (
                                          <p className="text-sm text-gray-500">Nenhum funcionário com esta peça.</p>
                                        )}
                                      </div>
                                      <div>
                                        <p className="mb-1 text-xs font-bold uppercase text-gray-500">
                                          Últimos envios desta peça
                                        </p>
                                        {enviosDaPeca.length === 0 ? (
                                          <p className="text-sm text-gray-500">Nenhum envio ainda.</p>
                                        ) : (
                                          <ul className="space-y-1">
                                            {enviosDaPeca.slice(0, 4).map((envio) => {
                                              const devolucao = num(envio.quantidade) < 0;
                                              return (
                                                <li key={envio.id} className="text-sm">
                                                  <span className={devolucao ? "text-blue-700" : "text-emerald-700"}>
                                                    {devolucao ? "↩ Devolveu" : "→ Enviou"}{" "}
                                                    {Math.abs(num(envio.quantidade))}
                                                  </span>{" "}
                                                  {devolucao ? "" : "para "}
                                                  {envio.funcionario?.nome || "-"}
                                                  <span className="ml-1 text-xs text-gray-400">
                                                    {formatarDataHora(envio.dataEnvio)}
                                                  </span>
                                                </li>
                                              );
                                            })}
                                          </ul>
                                        )}
                                        {enviosDaPeca.length > 4 && (
                                          <button
                                            type="button"
                                            className="mt-1 text-xs font-bold text-orange-700 hover:underline"
                                            onClick={() => {
                                              setFiltroHistorico(peca.id);
                                              setVerTodoHistorico(true);
                                              document
                                                .getElementById("historico-pecas")
                                                ?.scrollIntoView({ behavior: "smooth" });
                                            }}
                                          >
                                            Ver todos ({enviosDaPeca.length})
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  )}

                                  {aberta === "quantidade" && (
                                    <form
                                      onSubmit={(e) => handleLancarQuantidade(e, peca.id)}
                                      className="flex flex-wrap items-end gap-3 p-4"
                                    >
                                      <div>
                                        <label className="mb-1 block text-xs font-bold text-gray-700">
                                          Quantas chegaram ao depósito?
                                        </label>
                                        <input
                                          type="number"
                                          min="1"
                                          step="1"
                                          autoFocus
                                          value={formQuantidade.quantidade}
                                          onChange={(e) => setFormQuantidade({ quantidade: e.target.value })}
                                          className="w-32 rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-orange-500"
                                        />
                                      </div>
                                      <p className="pb-2 text-xs text-gray-600">
                                        Hoje: {num(peca.quantidadeEstoque)} un
                                        {formQuantidade.quantidade && Number(formQuantidade.quantidade) > 0
                                          ? ` → ficará ${num(peca.quantidadeEstoque) + Number(formQuantidade.quantidade)} un`
                                          : ""}
                                      </p>
                                      <button
                                        type="submit"
                                        disabled={submitting}
                                        className="btn-primary px-4 py-2 text-xs disabled:opacity-60"
                                      >
                                        Somar ao estoque
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setAcaoAbertaId(null)}
                                        className="btn-secondary px-4 py-2 text-xs"
                                      >
                                        Cancelar
                                      </button>
                                    </form>
                                  )}

                                  {aberta === "envio" && (
                                    <form onSubmit={(e) => handleEnviarPeca(e, peca.id)} className="p-4">
                                      <p className="mb-2 text-xs text-gray-600">
                                        Disponível no depósito: <b>{num(peca.quantidadeEstoque)} un</b>
                                      </p>
                                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_100px_1fr_auto_auto]">
                                        <SelectBusca
                                          opcoes={funcionarios.map((funcionario) => ({
                                            valor: funcionario.id,
                                            rotulo: funcionario.nome ?? "",
                                          }))}
                                          valor={formEnvio.funcionarioId}
                                          aoMudar={(valorEscolhido) =>
                                            setFormEnvio((prev) => ({ ...prev, funcionarioId: valorEscolhido }))
                                          }
                                          opcaoVazia="Para qual funcionário?"
                                          placeholder="Para qual funcionário?"
                                          className="text-sm"
                                        />
                                        <input
                                          type="number"
                                          min="1"
                                          max={num(peca.quantidadeEstoque) || undefined}
                                          step="1"
                                          value={formEnvio.quantidade}
                                          onChange={(e) =>
                                            setFormEnvio((prev) => ({ ...prev, quantidade: e.target.value }))
                                          }
                                          className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-orange-500"
                                          placeholder="Qtd"
                                        />
                                        <input
                                          value={formEnvio.observacao}
                                          onChange={(e) =>
                                            setFormEnvio((prev) => ({ ...prev, observacao: e.target.value }))
                                          }
                                          className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-orange-500"
                                          placeholder="Observação (opcional)"
                                        />
                                        <button
                                          type="submit"
                                          disabled={submitting}
                                          className="btn-primary px-4 py-2 text-xs disabled:opacity-60"
                                        >
                                          Enviar
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setAcaoAbertaId(null)}
                                          className="btn-secondary px-4 py-2 text-xs"
                                        >
                                          Cancelar
                                        </button>
                                      </div>
                                    </form>
                                  )}
                                </td>
                              </tr>
                            )}
                          </Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="mt-2 text-xs text-gray-500">
                Clique no nome da peça para ver com quem ela está e os últimos envios.
              </p>
            </div>

            {/* Lateral: carrinhos e últimos envios */}
            <aside className="space-y-5">
              <div className="card">
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-base font-black text-gray-900">Com os funcionários</h2>
                  <span className="text-xs font-bold text-gray-500">{resumo.totalCarrinhos} un</span>
                </div>
                {carrinhosPorFuncionario.length === 0 ? (
                  <p className="text-sm text-gray-600">Nenhum funcionário com peças agora.</p>
                ) : (
                  <div className="space-y-3">
                    {carrinhosPorFuncionario.map((func) => (
                      <div key={func.id} className="rounded-lg border border-gray-100 p-3">
                        <div className="mb-1 flex items-center justify-between gap-2">
                          <p className="font-bold text-gray-900">{func.nome}</p>
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-black text-emerald-700">
                            {func.total} un
                          </span>
                        </div>
                        <ul className="space-y-0.5">
                          {func.itens.map((item) => (
                            <li key={item.id} className="flex justify-between gap-2 text-xs text-gray-700">
                              <span className="truncate">{item.peca?.nome || "-"}</span>
                              <b>{item.quantidade}</b>
                            </li>
                          ))}
                        </ul>
                        <button
                          type="button"
                          onClick={() => verCarrinhoDe(func.id)}
                          className="mt-1 text-xs font-bold text-orange-700 hover:underline"
                        >
                          Ver envios deste funcionário
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="card">
                <h2 className="mb-3 text-base font-black text-gray-900">Últimos envios</h2>
                {envios.length === 0 ? (
                  <p className="text-sm text-gray-600">Nenhum envio registrado.</p>
                ) : (
                  <ul className="space-y-2">
                    {envios.slice(0, 6).map((envio) => {
                      const devolucao = num(envio.quantidade) < 0;
                      return (
                        <li key={envio.id} className="border-b border-gray-100 pb-2 last:border-0">
                          <p className="text-sm">
                            <span className={`font-bold ${devolucao ? "text-blue-700" : "text-emerald-700"}`}>
                              {devolucao ? "↩" : "→"} {Math.abs(num(envio.quantidade))}
                            </span>{" "}
                            <b className="text-gray-900">{envio.peca?.nome || "-"}</b>
                          </p>
                          <p className="text-xs text-gray-600">
                            {devolucao ? "devolvida por" : "para"} {envio.funcionario?.nome || "-"} ·{" "}
                            {formatarDataHora(envio.dataEnvio)}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </aside>

            {/* Histórico completo */}
            <div id="historico-pecas" className="card xl:col-span-2">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-black text-gray-900">Histórico de envios e devoluções</h2>
                  <p className="text-sm text-gray-500">
                    Saídas do depósito para os funcionários e devoluções feitas por eles.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={filtroHistorico}
                    onChange={(e) => setFiltroHistorico(e.target.value)}
                    className="select-field text-sm"
                  >
                    <option value="">Todos</option>
                    <optgroup label="Funcionário">
                      {funcionarios.map((f) => (
                        <option key={f.id} value={f.id}>{f.nome}</option>
                      ))}
                    </optgroup>
                    <optgroup label="Peça">
                      {pecas.map((p) => (
                        <option key={p.id} value={p.id}>{p.nome}</option>
                      ))}
                    </optgroup>
                  </select>
                  <button
                    type="button"
                    onClick={() => setVerTodoHistorico((v) => !v)}
                    className="btn-secondary px-3 py-2 text-xs"
                  >
                    {verTodoHistorico ? "Esconder" : `Mostrar (${historicoFiltrado.length})`}
                  </button>
                </div>
              </div>

              {verTodoHistorico &&
                (historicoFiltrado.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-orange-200 p-6 text-center text-sm text-gray-600">
                    Nenhum envio registrado.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-lg border border-gray-200">
                    <table className="table-modern [&_td]:px-3 [&_td]:py-3 [&_th]:px-3 [&_th]:py-3">
                      <thead>
                        <tr>
                          <th>Data</th>
                          <th>Tipo</th>
                          <th>Peça</th>
                          <th>Funcionário</th>
                          <th>Quantidade</th>
                          <th>Enviado por</th>
                          <th>Observação</th>
                        </tr>
                      </thead>
                      <tbody>
                        {historicoFiltrado.map((envio) => {
                          const devolucao = num(envio.quantidade) < 0;
                          return (
                            <tr key={envio.id}>
                              <td>{formatarDataHora(envio.dataEnvio)}</td>
                              <td>
                                <span
                                  className={`rounded-full px-2 py-1 text-xs font-bold ${
                                    devolucao ? "bg-blue-50 text-blue-700" : "bg-emerald-50 text-emerald-700"
                                  }`}
                                >
                                  {devolucao ? "Devolução" : "Envio"}
                                </span>
                              </td>
                              <td>{envio.peca?.nome || "-"}</td>
                              <td>{envio.funcionario?.nome || "-"}</td>
                              <td>{Math.abs(num(envio.quantidade))} {envio.peca?.unidade || "un"}</td>
                              <td>{envio.enviadoPor?.nome || "-"}</td>
                              <td className="whitespace-normal text-xs text-gray-600">{envio.observacao || "-"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ))}
            </div>
          </section>
        ) : (
          /* Funcionário: o próprio carrinho (ou consulta, sem carrinho próprio) */
          <section className="card">
            <h2 className="mb-1 text-lg font-black text-gray-900">
              {isFuncionario ? "Meu carrinho de peças" : "Peças com os funcionários"}
            </h2>
            <p className="mb-4 text-sm text-gray-500">
              {isFuncionario
                ? "Use nas manutenções ou devolva o que sobrar para o depósito."
                : "Peças que saíram do depósito e estão com cada funcionário."}
            </p>

            {carrinhosAtivos.length === 0 ? (
              <div className="rounded-lg border border-dashed border-orange-200 p-8 text-center text-sm text-gray-600">
                {isFuncionario ? "Você não tem peças no carrinho agora." : "Nenhum funcionário com peças."}
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
                {carrinhosAtivos.map((item) => (
                  <article key={item.id} className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
                    <div className="mb-2 flex items-start justify-between gap-3">
                      <div>
                        <p className="font-black text-gray-900">{item.peca?.nome || "-"}</p>
                        <p className="text-xs text-gray-500">
                          {item.peca?.codigo || "Sem código"}
                          {!isFuncionario && ` · ${item.funcionario?.nome || "-"}`}
                        </p>
                      </div>
                      <span className="rounded-full bg-emerald-50 px-3 py-1 text-sm font-black text-emerald-700">
                        {item.quantidade} {item.peca?.unidade || "un"}
                      </span>
                    </div>
                    {isFuncionario && (
                      <div>
                        <button
                          type="button"
                          className="btn-secondary px-4 py-2 text-xs"
                          onClick={() => abrirAcao(item.id, "devolver")}
                        >
                          {acaoAbertaId === `devolver:${item.id}` ? "Cancelar" : "Devolver ao depósito"}
                        </button>

                        {acaoAbertaId === `devolver:${item.id}` && (
                          <form
                            onSubmit={(event) => handleDevolverPeca(event, item)}
                            className="mt-3 grid grid-cols-1 gap-2 rounded-lg border border-orange-100 bg-orange-50 p-3 sm:grid-cols-[90px_1fr_auto]"
                          >
                            <input
                              type="number"
                              min="1"
                              max={item.quantidade}
                              step="1"
                              value={formDevolucao.quantidade}
                              onChange={(e) =>
                                setFormDevolucao((prev) => ({ ...prev, quantidade: e.target.value }))
                              }
                              className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-orange-500"
                              placeholder="Qtd"
                            />
                            <input
                              value={formDevolucao.observacao}
                              onChange={(e) =>
                                setFormDevolucao((prev) => ({ ...prev, observacao: e.target.value }))
                              }
                              className="rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-orange-500"
                              placeholder="Observação"
                            />
                            <button
                              type="submit"
                              disabled={submitting}
                              className="btn-primary px-4 py-2 text-xs disabled:opacity-60"
                            >
                              Devolver
                            </button>
                          </form>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Cadastro / edição em janela */}
      {podeCriarPeca && mostrarFormulario && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 pt-16"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) fecharFormulario();
          }}
        >
          <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-black text-gray-900">
                  {editandoPeca ? `Editar peça: ${editandoPeca.nome}` : "Cadastrar nova peça"}
                </h2>
                <p className="text-sm text-gray-600">
                  Os campos com * são obrigatórios. A unidade é sempre "un".
                </p>
              </div>
              <button type="button" onClick={fecharFormulario} className="text-2xl leading-none text-gray-400 hover:text-gray-700" aria-label="Fechar">
                ×
              </button>
            </div>

            <form onSubmit={handleSalvarPeca} className="grid grid-cols-1 gap-4 sm:grid-cols-6">
              <div className="sm:col-span-4">
                <label className="mb-1 block text-sm font-bold text-gray-700">Nome *</label>
                <input
                  autoFocus
                  value={formPeca.nome}
                  onChange={(e) => setFormPeca((prev) => ({ ...prev, nome: e.target.value }))}
                  className="input-field uppercase"
                  placeholder="Ex: Bobina fina"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-sm font-bold text-gray-700">Código</label>
                <input
                  value={formPeca.codigo}
                  onChange={(e) => setFormPeca((prev) => ({ ...prev, codigo: e.target.value }))}
                  className="input-field"
                  placeholder="PC-001"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-sm font-bold text-gray-700">
                  {editandoPeca ? "Quantidade no depósito" : "Quantidade inicial"}
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={formPeca.quantidadeEstoque}
                  onChange={(e) => setFormPeca((prev) => ({ ...prev, quantidadeEstoque: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-sm font-bold text-gray-700">Estoque mínimo</label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={formPeca.estoqueMinimo}
                  onChange={(e) => setFormPeca((prev) => ({ ...prev, estoqueMinimo: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-sm font-bold text-gray-700">Custo unitário</label>
                <CampoDinheiro
                  value={formPeca.custoUnitario}
                  aoMudar={(v) => setFormPeca((prev) => ({ ...prev, custoUnitario: v }))}
                />
              </div>
              <div className="sm:col-span-6">
                <label className="mb-1 block text-sm font-bold text-gray-700">Descrição</label>
                <input
                  value={formPeca.descricao}
                  onChange={(e) => setFormPeca((prev) => ({ ...prev, descricao: e.target.value }))}
                  className="input-field"
                  placeholder="Ex: usada na garra, carrinho, fonte..."
                />
              </div>
              <div className="flex justify-end gap-3 sm:col-span-6">
                <button type="button" onClick={fecharFormulario} className="btn-secondary">
                  Cancelar
                </button>
                <button type="submit" disabled={submitting} className="btn-primary disabled:opacity-60">
                  {submitting ? "Salvando..." : editandoPeca ? "Salvar alterações" : "Cadastrar peça"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
