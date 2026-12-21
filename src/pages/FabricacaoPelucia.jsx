import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { nomeProduto } from "../utils/produtos";
import api from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageLoader } from "../components/Loading";
import { AlertBox, Badge, PageHeader } from "../components/UIComponents";
import { confirmar } from "../utils/alerts";
import { pode } from "../utils/perfis";
import { SelectBusca } from "../components/SelectBusca";
import { CampoDinheiro } from "../components/CampoDinheiro";

const formatarDataHora = (dataIso) => {
  if (!dataIso) return "-";
  const data = new Date(dataIso);
  if (Number.isNaN(data.getTime())) return "-";
  return data.toLocaleString("pt-BR");
};

const formatarMoeda = (valor) =>
  valor !== null && valor !== undefined ? `R$ ${Number(valor).toFixed(2)}` : "-";

const formatarNumero = (valor) => {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return "0";
  return numero.toFixed(4).replace(/0+$/, "").replace(/\.$/, "");
};

const paraDataISO = (data) => {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
};

const filtrosConcluidosPadrao = () => {
  const hoje = new Date();
  const seteDiasAtras = new Date();
  seteDiasAtras.setDate(hoje.getDate() - 6);
  return {
    produtoId: "",
    criadoPorId: "",
    concluidoPorId: "",
    dataInicio: paraDataISO(seteDiasAtras),
    dataFim: paraDataISO(hoje),
  };
};

export default function FabricacaoPelucia() {
  const { usuario, loading: authLoading } = useAuth();
  // Acessos (permissoes): sem ajuste vale a regra de perfil de antes
  const podeVerValores = pode(
    usuario,
    "compras.verValores",
    usuario?.role !== "FUNCIONARIO_ESTOQUE",
  );

  const [insumos, setInsumos] = useState([]);
  const [compras, setCompras] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [fornecedores, setFornecedores] = useState([]);
  const [pedidosPendentes, setPedidosPendentes] = useState([]);
  const podeEditarPedido = pode(usuario, "pedidosPelucia.editar");
  const podeExcluirPedido = pode(usuario, "pedidosPelucia.excluir");
  const [pedidoEditando, setPedidoEditando] = useState(null); // { id, quantidade, observacao, concluido }
  const [pedidosConcluidos, setPedidosConcluidos] = useState([]);
  const [carregandoConcluidos, setCarregandoConcluidos] = useState(false);
  const [receitas, setReceitas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [secaoAtiva, setSecaoAtiva] = useState("insumos");
  const [pedidosView, setPedidosView] = useState("pendentes");
  const [filtrosConcluidos, setFiltrosConcluidos] = useState(filtrosConcluidosPadrao);
  const [filtrosConcluidosAplicados, setFiltrosConcluidosAplicados] = useState(
    filtrosConcluidosPadrao,
  );

  const [formInsumo, setFormInsumo] = useState({
    nome: "",
    unidade: "",
    estoqueMinimo: "",
  });

  const [filtrosInsumo, setFiltrosInsumo] = useState({
    busca: "",
    status: "ativos",
    ordenacao: "nome",
  });

  const [acaoAbertaId, setAcaoAbertaId] = useState(null);
  const [formCompra, setFormCompra] = useState({
    quantidade: "",
    custoUnitario: "",
    fornecedorId: "",
    observacao: "",
  });
  const [formEditarInsumo, setFormEditarInsumo] = useState({
    nome: "",
    unidade: "",
    quantidadeEstoque: "",
    estoqueMinimo: "",
    custoUnitarioUltimo: "",
    observacao: "",
    ativo: true,
  });

  const [formPedido, setFormPedido] = useState({
    produtoId: "",
    quantidade: "",
    observacao: "",
  });

  const [produtoReceitaId, setProdutoReceitaId] = useState("");
  const [receitaReferencia, setReceitaReferencia] = useState(100);
  const [itensReceita, setItensReceita] = useState([]);

  const [baixaAbertaId, setBaixaAbertaId] = useState(null);
  const [itensBaixa, setItensBaixa] = useState([]);

  const carregarDados = useCallback(async () => {
    try {
      setError("");
      const [
        insumosRes,
        comprasRes,
        produtosRes,
        fornecedoresRes,
        pendentesRes,
        receitasRes,
      ] = await Promise.all([
        api.get("/insumos", { params: { incluirInativos: true } }),
        api.get("/insumos/compras"),
        api.get("/produtos", { params: { tipo: "Prêmio" } }), // fabricação faz prêmio
        api.get("/fornecedores"),
        api.get("/pedidos-pelucia", { params: { status: "PENDENTE" } }),
        api.get("/receitas"),
      ]);

      setInsumos(Array.isArray(insumosRes.data) ? insumosRes.data : []);
      setCompras(Array.isArray(comprasRes.data) ? comprasRes.data : []);
      setProdutos(Array.isArray(produtosRes.data) ? produtosRes.data : []);
      setFornecedores(
        Array.isArray(fornecedoresRes.data) ? fornecedoresRes.data : [],
      );
      setPedidosPendentes(Array.isArray(pendentesRes.data) ? pendentesRes.data : []);
      setReceitas(Array.isArray(receitasRes.data) ? receitasRes.data : []);
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao carregar dados");
    } finally {
      setLoading(false);
    }
  }, []);

  const carregarPedidosConcluidos = useCallback(async (filtros) => {
    try {
      setCarregandoConcluidos(true);
      setError("");
      const params = Object.fromEntries(
        Object.entries({ status: "CONCLUIDO", ...filtros }).filter(
          ([, valor]) => valor !== undefined && valor !== null && valor !== "",
        ),
      );
      const response = await api.get("/pedidos-pelucia", { params });
      setPedidosConcluidos(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      setError(
        err.response?.data?.error || "Erro ao carregar pedidos concluídos",
      );
    } finally {
      setCarregandoConcluidos(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    carregarDados();
  }, [authLoading, carregarDados]);

  useEffect(() => {
    if (authLoading || secaoAtiva !== "pedidos" || pedidosView !== "concluidos") {
      return;
    }
    carregarPedidosConcluidos(filtrosConcluidosAplicados);
  }, [
    authLoading,
    secaoAtiva,
    pedidosView,
    filtrosConcluidosAplicados,
    carregarPedidosConcluidos,
  ]);

  const handleCriarInsumo = async (event) => {
    event.preventDefault();
    if (!formInsumo.nome.trim()) {
      setError("Informe o nome do insumo.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      await api.post("/insumos", {
        nome: formInsumo.nome.trim().toLocaleUpperCase("pt-BR"),
        unidade: formInsumo.unidade.trim() || null,
        estoqueMinimo: formInsumo.estoqueMinimo || 0,
      });
      setFormInsumo({ nome: "", unidade: "", estoqueMinimo: "" });
      await carregarDados();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao criar insumo");
    } finally {
      setSubmitting(false);
    }
  };

  const insumosFiltrados = useMemo(() => {
    const busca = filtrosInsumo.busca.trim().toLowerCase();
    const lista = insumos.filter((insumo) => {
      const estoqueBaixo =
        insumo.estoqueMinimo !== null &&
        insumo.estoqueMinimo !== undefined &&
        Number(insumo.quantidadeEstoque || 0) < Number(insumo.estoqueMinimo || 0);

      if (filtrosInsumo.status === "ativos" && insumo.ativo === false) return false;
      if (filtrosInsumo.status === "inativos" && insumo.ativo !== false) return false;
      if (filtrosInsumo.status === "baixo" && !estoqueBaixo) return false;
      if (busca && !insumo.nome?.toLowerCase().includes(busca)) return false;
      return true;
    });

    return [...lista].sort((a, b) => {
      if (filtrosInsumo.ordenacao === "estoque") {
        return Number(a.quantidadeEstoque || 0) - Number(b.quantidadeEstoque || 0);
      }
      if (filtrosInsumo.ordenacao === "recentes") {
        return new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0);
      }
      return String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR");
    });
  }, [filtrosInsumo, insumos]);

  const abrirAcaoInsumo = (insumo, tipo) => {
    const chave = `${tipo}:${insumo.id}`;
    setAcaoAbertaId((atual) => (atual === chave ? null : chave));
    setFormCompra({
      quantidade: "",
      custoUnitario: "",
      fornecedorId: "",
      observacao: "",
    });
    setFormEditarInsumo({
      nome: insumo.nome || "",
      unidade: insumo.unidade || "",
      quantidadeEstoque: insumo.quantidadeEstoque ?? "",
      estoqueMinimo: insumo.estoqueMinimo ?? "",
      custoUnitarioUltimo: insumo.custoUnitarioUltimo ?? "",
      observacao: insumo.observacao || "",
      ativo: insumo.ativo !== false,
    });
  };

  const handleAtualizarInsumo = async (event, insumoId) => {
    event.preventDefault();
    if (!formEditarInsumo.nome.trim()) {
      setError("Informe o nome do insumo.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");
      await api.put(`/insumos/${insumoId}`, {
        nome: formEditarInsumo.nome.trim().toLocaleUpperCase("pt-BR"),
        unidade: formEditarInsumo.unidade.trim() || null,
        quantidadeEstoque: formEditarInsumo.quantidadeEstoque,
        estoqueMinimo: formEditarInsumo.estoqueMinimo,
        custoUnitarioUltimo: formEditarInsumo.custoUnitarioUltimo || null,
        observacao: formEditarInsumo.observacao || null,
        ativo: formEditarInsumo.ativo,
      });
      setAcaoAbertaId(null);
      setSuccess("Insumo atualizado com sucesso.");
      await carregarDados();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao atualizar insumo");
    } finally {
      setSubmitting(false);
    }
  };

  const handleExcluirInsumo = async (insumo) => {
    const confirmado = await confirmar({
      title: insumo.ativo === false ? "Excluir insumo definitivamente?" : "Desativar insumo?",
      text:
        insumo.ativo === false
          ? "Esse insumo ja esta inativo e sera removido permanentemente."
          : "O insumo fica inativo e pode ser removido definitivamente depois.",
      confirmButtonText: insumo.ativo === false ? "Excluir" : "Desativar",
    });

    if (!confirmado) return;

    try {
      setError("");
      setSuccess("");
      const response = await api.delete(`/insumos/${insumo.id}`);
      setSuccess(response.data?.message || "Insumo removido com sucesso.");
      await carregarDados();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao excluir insumo");
    }
  };

  const handleRegistrarCompra = async (event, insumoId) => {
    event.preventDefault();

    const quantidadeNumerica = Number(
      String(formCompra.quantidade).replace(",", "."),
    );
    if (!Number.isFinite(quantidadeNumerica) || quantidadeNumerica <= 0) {
      setError("Informe uma quantidade válida para a compra.");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      await api.post(`/insumos/${insumoId}/compras`, {
        quantidade: quantidadeNumerica,
        custoUnitario: formCompra.custoUnitario || null,
        fornecedorId: formCompra.fornecedorId || null,
        observacao: formCompra.observacao || null,
      });
      setAcaoAbertaId(null);
      setSuccess("Compra registrada com sucesso.");
      await carregarDados();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao registrar compra");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCriarPedido = async (event) => {
    event.preventDefault();

    const quantidadeNumerica = Number(formPedido.quantidade);
    if (!formPedido.produtoId) {
      setError("Selecione o prêmio a ser produzido.");
      return;
    }
    if (!Number.isInteger(quantidadeNumerica) || quantidadeNumerica <= 0) {
      setError("Informe uma quantidade válida (inteiro maior que zero).");
      return;
    }

    try {
      setSubmitting(true);
      setError("");
      await api.post("/pedidos-pelucia", {
        produtoId: formPedido.produtoId,
        quantidade: quantidadeNumerica,
        observacao: formPedido.observacao || null,
      });
      setFormPedido({ produtoId: "", quantidade: "", observacao: "" });
      await carregarDados();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao criar pedido de prêmio");
    } finally {
      setSubmitting(false);
    }
  };

  const produtosComReceita = useMemo(() => {
    const grupos = new Map();
    receitas.forEach((item) => {
      if (!grupos.has(item.produtoId)) grupos.set(item.produtoId, []);
      grupos.get(item.produtoId).push(item);
    });
    return Array.from(grupos.entries());
  }, [receitas]);

  const receitaSelecionadaExiste = useMemo(
    () => receitas.some((item) => item.produtoId === produtoReceitaId),
    [receitas, produtoReceitaId],
  );

  const selecionarProdutoReceita = (produtoId) => {
    setProdutoReceitaId(produtoId);
    const referenciaNumerica = Number(receitaReferencia) || 100;
    const existentes = receitas.filter((item) => item.produtoId === produtoId);

    setItensReceita(
      existentes.length > 0
        ? existentes.map((item) => ({
            insumoId: item.insumoId,
            quantidadeLote: formatarNumero(
              Number(item.quantidadePorUnidade) * referenciaNumerica,
            ),
          }))
        : [{ insumoId: "", quantidadeLote: "" }],
    );
  };

  const adicionarLinhaReceita = () =>
    setItensReceita((prev) => [...prev, { insumoId: "", quantidadeLote: "" }]);

  const removerLinhaReceita = (index) =>
    setItensReceita((prev) => prev.filter((_, itemIndex) => itemIndex !== index));

  const atualizarLinhaReceita = (index, campo, valor) =>
    setItensReceita((prev) =>
      prev.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [campo]: valor } : item,
      ),
    );

  const handleSalvarReceita = async () => {
    if (!produtoReceitaId) {
      setError("Selecione o produto para cadastrar a receita.");
      return;
    }

    const referenciaNumerica = Number(receitaReferencia);
    if (!Number.isFinite(referenciaNumerica) || referenciaNumerica <= 0) {
      setError("Informe uma quantidade de referência válida (maior que zero).");
      return;
    }

    const itens = itensReceita
      .filter((item) => item.insumoId && item.quantidadeLote)
      .map((item) => ({
        insumoId: item.insumoId,
        quantidadePorUnidade:
          Number(String(item.quantidadeLote).replace(",", ".")) /
          referenciaNumerica,
      }));

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");
      await api.put(`/receitas/produto/${produtoReceitaId}`, { itens });
      setSuccess("Receita salva com sucesso.");
      await carregarDados();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao salvar receita");
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoverReceita = async () => {
    if (!produtoReceitaId) return;

    const confirmado = await confirmar({
      title: "Remover receita deste produto?",
      text: "A baixa de pedidos desse produto vai parar de sugerir consumo de insumos automaticamente.",
      confirmButtonText: "Remover",
    });
    if (!confirmado) return;

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");
      await api.put(`/receitas/produto/${produtoReceitaId}`, { itens: [] });
      setItensReceita([{ insumoId: "", quantidadeLote: "" }]);
      setSuccess("Receita removida.");
      await carregarDados();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao remover receita");
    } finally {
      setSubmitting(false);
    }
  };

  const abrirBaixa = (pedido) => {
    if (baixaAbertaId === pedido.id) {
      setBaixaAbertaId(null);
      return;
    }

    const receitaProduto = receitas.filter(
      (item) => item.produtoId === pedido.produtoId,
    );

    setItensBaixa(
      receitaProduto.map((item) => ({
        insumoId: item.insumoId,
        quantidade: formatarNumero(
          Number(item.quantidadePorUnidade) * pedido.quantidade,
        ),
      })),
    );
    setBaixaAbertaId(pedido.id);
  };

  const adicionarLinhaBaixa = () =>
    setItensBaixa((prev) => [...prev, { insumoId: "", quantidade: "" }]);

  const removerLinhaBaixa = (index) =>
    setItensBaixa((prev) => prev.filter((_, itemIndex) => itemIndex !== index));

  const atualizarLinhaBaixa = (index, campo, valor) =>
    setItensBaixa((prev) =>
      prev.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [campo]: valor } : item,
      ),
    );

  const handleDarBaixa = async (id) => {
    const insumosPayload = itensBaixa
      .filter((item) => item.insumoId && item.quantidade)
      .map((item) => ({
        insumoId: item.insumoId,
        quantidade: item.quantidade,
      }));

    try {
      setSubmitting(true);
      setError("");
      setSuccess("");
      await api.patch(`/pedidos-pelucia/${id}/baixa`, {
        insumos: insumosPayload,
      });
      setBaixaAbertaId(null);
      setItensBaixa([]);
      setSuccess("Baixa registrada com sucesso.");
      await carregarDados();
      if (pedidosView === "concluidos") {
        await carregarPedidosConcluidos(filtrosConcluidosAplicados);
      }
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao dar baixa no pedido");
    } finally {
      setSubmitting(false);
    }
  };

  const recarregarPedidos = async () => {
    await carregarDados();
    if (pedidosView === "concluidos") {
      await carregarPedidosConcluidos(filtrosConcluidosAplicados);
    }
  };

  const salvarPedidoEditado = async () => {
    if (!pedidoEditando) return;
    const corpo = { observacao: pedidoEditando.observacao };
    if (!pedidoEditando.concluido) {
      const q = Number(pedidoEditando.quantidade);
      if (!Number.isInteger(q) || q <= 0) {
        setError("Informe uma quantidade válida (inteiro maior que zero).");
        return;
      }
      corpo.quantidade = q;
    }
    try {
      setSubmitting(true);
      setError("");
      setSuccess("");
      await api.put(`/pedidos-pelucia/${pedidoEditando.id}`, corpo);
      setPedidoEditando(null);
      setSuccess("Pedido atualizado.");
      await recarregarPedidos();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao editar pedido");
    } finally {
      setSubmitting(false);
    }
  };

  const excluirPedido = async (pedido) => {
    const concluido = pedido.status === "CONCLUIDO";
    const insumos = (pedido.insumosConsumidos || [])
      .map((c) => `${c.insumo?.nome || "insumo"}: ${c.quantidade} ${c.insumo?.unidade || ""}`.trim())
      .join(", ");
    const confirmado = await confirmar({
      title: "Excluir pedido de prêmio?",
      text: concluido
        ? `A baixa será desfeita: ${pedido.quantidade} un. de ${pedido.produto?.nome || "prêmio"} saem do Depósito Principal${
            insumos ? ` e os insumos voltam para o estoque (${insumos})` : ""
          }. Se o depósito já não tiver esses prêmios, o sistema não exclui e explica o motivo.`
        : "O pedido pendente será apagado. Isso não pode ser desfeito.",
      confirmButtonText: "Excluir",
    });
    if (!confirmado) return;
    try {
      setSubmitting(true);
      setError("");
      setSuccess("");
      await api.delete(`/pedidos-pelucia/${pedido.id}`);
      setSuccess(concluido ? "Pedido excluído e baixa desfeita." : "Pedido excluído.");
      await recarregarPedidos();
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao excluir pedido");
    } finally {
      setSubmitting(false);
    }
  };

  const acoesDoPedido = (pedido) => {
    if (!podeEditarPedido && !podeExcluirPedido) return null;
    const concluido = pedido.status === "CONCLUIDO";
    if (pedidoEditando?.id === pedido.id) {
      return (
        <div className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
          {!concluido ? (
            <label className="block text-xs font-bold text-gray-600">
              Quantidade
              <input
                type="number"
                min="1"
                step="1"
                className="input-field mt-1"
                value={pedidoEditando.quantidade}
                onChange={(e) => setPedidoEditando((p) => ({ ...p, quantidade: e.target.value }))}
              />
            </label>
          ) : (
            <p className="text-xs text-gray-500">
              Pedido concluído: só a observação muda. Para mudar a quantidade, exclua (a baixa é desfeita) e faça de novo.
            </p>
          )}
          <label className="block text-xs font-bold text-gray-600">
            Observação
            <textarea
              rows={2}
              className="input-field mt-1"
              value={pedidoEditando.observacao}
              onChange={(e) => setPedidoEditando((p) => ({ ...p, observacao: e.target.value }))}
            />
          </label>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={() => setPedidoEditando(null)} disabled={submitting}>
              Cancelar
            </button>
            <button type="button" className="btn-primary" onClick={salvarPedidoEditado} disabled={submitting}>
              Salvar
            </button>
          </div>
        </div>
      );
    }
    return (
      <div className="mt-3 flex flex-wrap gap-2">
        {podeEditarPedido && (
          <button
            type="button"
            className="rounded-md border border-gray-300 px-3 py-1 text-xs font-bold text-gray-700 hover:bg-gray-50"
            onClick={() =>
              setPedidoEditando({
                id: pedido.id,
                quantidade: String(pedido.quantidade),
                observacao: pedido.observacao || "",
                concluido,
              })
            }
          >
            ✏️ Editar
          </button>
        )}
        {podeExcluirPedido && (
          <button
            type="button"
            className="rounded-md bg-red-600 px-3 py-1 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-60"
            disabled={submitting}
            onClick={() => excluirPedido(pedido)}
          >
            🗑️ Excluir
          </button>
        )}
      </div>
    );
  };

  const opcoesCriadoPor = useMemo(() => {
    const mapa = new Map();
    pedidosConcluidos.forEach((pedido) => {
      if (pedido.criadoPor?.id) mapa.set(pedido.criadoPor.id, pedido.criadoPor.nome);
    });
    return Array.from(mapa.entries());
  }, [pedidosConcluidos]);

  const opcoesConcluidoPor = useMemo(() => {
    const mapa = new Map();
    pedidosConcluidos.forEach((pedido) => {
      if (pedido.concluidoPor?.id) {
        mapa.set(pedido.concluidoPor.id, pedido.concluidoPor.nome);
      }
    });
    return Array.from(mapa.entries());
  }, [pedidosConcluidos]);

  const aplicarFiltrosConcluidos = (event) => {
    event.preventDefault();
    setFiltrosConcluidosAplicados({ ...filtrosConcluidos });
  };

  const limparFiltrosConcluidos = () => {
    const padrao = filtrosConcluidosPadrao();
    setFiltrosConcluidos(padrao);
    setFiltrosConcluidosAplicados(padrao);
  };

  if (loading || authLoading) {
    return <PageLoader />;
  }

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />

      <div className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title="Fabricação de Prêmios"
          subtitle={`Usuário: ${usuario?.nome || "-"} (${usuario?.role || "-"})`}
          icon="🧵"
        />

        {error && (
          <AlertBox type="error" message={error} onClose={() => setError("")} />
        )}
        {success && (
          <AlertBox
            type="success"
            message={success}
            onClose={() => setSuccess("")}
          />
        )}

        <div className="card">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {[
              {
                key: "insumos",
                title: "Insumos",
                subtitle: "Cadastrar, controlar estoque e comprar.",
              },
              {
                key: "pedidos",
                title: "Pedidos de prêmios",
                subtitle: "Lançar produção e acompanhar status.",
              },
              {
                key: "receitas",
                title: "Receitas",
                subtitle: "Quanto cada produto gasta de insumos.",
              },
            ].map((opcao) => {
              const ativo = secaoAtiva === opcao.key;
              return (
                <button
                  key={opcao.key}
                  type="button"
                  onClick={() => setSecaoAtiva(opcao.key)}
                  className={`rounded-lg border px-4 py-3 text-left transition ${
                    ativo
                      ? "border-primary bg-primary text-white shadow-md"
                      : "border-slate-200 bg-white text-gray-900 hover:border-primary/50 hover:bg-orange-50"
                  }`}
                >
                  <span className="block text-sm font-bold">{opcao.title}</span>
                  <span
                    className={`mt-1 block text-xs ${
                      ativo ? "text-white/85" : "text-gray-500"
                    }`}
                  >
                    {opcao.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {secaoAtiva === "insumos" && (
          <>
        <div className="card">
          <h2 className="mb-3 text-lg font-semibold text-gray-900">
            Novo insumo
          </h2>
          <form
            onSubmit={handleCriarInsumo}
            className="grid grid-cols-1 gap-4 md:grid-cols-3"
          >
            <div className="md:col-span-1">
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Nome
              </label>
              <input
                value={formInsumo.nome}
                onChange={(e) =>
                  setFormInsumo((prev) => ({ ...prev, nome: e.target.value }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2 uppercase outline-none focus:border-blue-500"
                placeholder="Ex: Manta sintética"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Unidade
              </label>
              <input
                value={formInsumo.unidade}
                onChange={(e) =>
                  setFormInsumo((prev) => ({
                    ...prev,
                    unidade: e.target.value,
                  }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
                placeholder="Ex: kg, m, un"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Estoque mínimo
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={formInsumo.estoqueMinimo}
                onChange={(e) =>
                  setFormInsumo((prev) => ({
                    ...prev,
                    estoqueMinimo: e.target.value,
                  }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
                placeholder="Ex: 10"
              />
            </div>
            <div className="md:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="btn-primary disabled:opacity-60"
              >
                {submitting ? "Salvando..." : "Adicionar insumo"}
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">Insumos</h2>
              <p className="text-sm text-gray-500">
                Estoque de matéria-prima usada na fabricação.
              </p>
            </div>
            <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700">
              {insumosFiltrados.length} resultados
            </span>
          </div>

          <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                Buscar
              </label>
              <input
                value={filtrosInsumo.busca}
                onChange={(e) =>
                  setFiltrosInsumo((prev) => ({ ...prev, busca: e.target.value }))
                }
                className="input-field"
                placeholder="Nome do insumo"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                Status
              </label>
              <select
                value={filtrosInsumo.status}
                onChange={(e) =>
                  setFiltrosInsumo((prev) => ({ ...prev, status: e.target.value }))
                }
                className="select-field"
              >
                <option value="ativos">Ativos</option>
                <option value="baixo">Estoque baixo</option>
                <option value="todos">Todos</option>
                <option value="inativos">Inativos</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                Ordenar
              </label>
              <select
                value={filtrosInsumo.ordenacao}
                onChange={(e) =>
                  setFiltrosInsumo((prev) => ({
                    ...prev,
                    ordenacao: e.target.value,
                  }))
                }
                className="select-field"
              >
                <option value="nome">Nome</option>
                <option value="estoque">Menor estoque</option>
                <option value="recentes">Atualizados</option>
              </select>
            </div>
          </div>

          {insumosFiltrados.length === 0 ? (
            <div className="rounded-lg border border-dashed border-orange-200 p-8 text-center text-sm text-gray-600">
              Nenhum insumo encontrado com estes filtros.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-gray-200">
              <table className="table-modern">
                <thead>
                  <tr>
                    <th>Insumo</th>
                    <th>Estoque</th>
                    <th>Mínimo</th>
                    {podeVerValores && <th>Custo</th>}
                    <th className="text-right">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {insumosFiltrados.map((insumo) => {
                    const estoqueBaixo =
                      insumo.estoqueMinimo !== null &&
                      insumo.estoqueMinimo !== undefined &&
                      Number(insumo.quantidadeEstoque || 0) <
                        Number(insumo.estoqueMinimo || 0);
                    const chaveCompra = `compra:${insumo.id}`;
                    const chaveEditar = `editar:${insumo.id}`;
                    const acaoAberta =
                      acaoAbertaId === chaveCompra
                        ? "compra"
                        : acaoAbertaId === chaveEditar
                          ? "editar"
                          : null;

                    return (
                      <Fragment key={insumo.id}>
                        <tr>
                          <td className="whitespace-normal">
                            <div className="min-w-40 max-w-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-black text-gray-900">
                                  {insumo.nome}
                                </p>
                                {insumo.ativo === false && (
                                  <Badge variant="danger" size="sm">
                                    Inativo
                                  </Badge>
                                )}
                                {estoqueBaixo && (
                                  <Badge variant="danger" size="sm">
                                    Baixo
                                  </Badge>
                                )}
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="text-base font-black text-emerald-700">
                              {insumo.quantidadeEstoque || 0}
                            </span>{" "}
                            <span className="text-xs text-gray-500">
                              {insumo.unidade || "un"}
                            </span>
                          </td>
                          <td>{insumo.estoqueMinimo ?? 0}</td>
                          {podeVerValores && (
                            <td>{formatarMoeda(insumo.custoUnitarioUltimo)}</td>
                          )}
                          <td>
                            <div className="flex flex-wrap justify-end gap-2">
                              <button
                                type="button"
                                className="btn-secondary px-3 py-2 text-xs whitespace-nowrap"
                                onClick={() => abrirAcaoInsumo(insumo, "compra")}
                              >
                                {acaoAberta === "compra"
                                  ? "Cancelar"
                                  : "Registrar compra"}
                              </button>
                              <button
                                type="button"
                                className="btn-secondary px-3 py-2 text-xs whitespace-nowrap"
                                onClick={() => abrirAcaoInsumo(insumo, "editar")}
                              >
                                {acaoAberta === "editar" ? "Cancelar" : "Editar"}
                              </button>
                              <button
                                type="button"
                                className="btn-danger px-3 py-2 text-xs whitespace-nowrap"
                                onClick={() => handleExcluirInsumo(insumo)}
                              >
                                Excluir
                              </button>
                            </div>
                          </td>
                        </tr>

                        {acaoAberta && (
                          <tr>
                            <td colSpan={5} className="bg-orange-50/60 p-0">
                              {acaoAberta === "compra" && (
                                <form
                                  onSubmit={(e) =>
                                    handleRegistrarCompra(e, insumo.id)
                                  }
                                  className="grid grid-cols-1 gap-3 p-4 md:grid-cols-4"
                                >
                                  <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                      Quantidade
                                    </label>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      autoFocus
                                      value={formCompra.quantidade}
                                      onChange={(e) =>
                                        setFormCompra((prev) => ({
                                          ...prev,
                                          quantidade: e.target.value,
                                        }))
                                      }
                                      className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-blue-500"
                                    />
                                  </div>
                                  {podeVerValores && (
                                    <div>
                                      <label className="mb-1 block text-xs font-medium text-gray-700">
                                        Custo unitário (R$)
                                      </label>
                                      <CampoDinheiro
                                        value={formCompra.custoUnitario}
                                        aoMudar={(v) =>
                                          setFormCompra((prev) => ({ ...prev, custoUnitario: v }))
                                        }
                                        className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-blue-500"
                                      />
                                    </div>
                                  )}
                                  <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                      Fornecedor
                                    </label>
                                    <SelectBusca
                                      opcoes={fornecedores.map((fornecedor) => ({ valor: fornecedor.id, rotulo: fornecedor.nome ?? "" }))}
                                      valor={formCompra.fornecedorId}
                                      aoMudar={(valorEscolhido) => setFormCompra((prev) => ({
                                          ...prev,
                                          fornecedorId: valorEscolhido,
                                        }))}
                                      opcaoVazia="Selecione..."
                                      placeholder="Selecione..."
                                      className="text-sm"
                                    />
                                  </div>
                                  <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                      Observação
                                    </label>
                                    <input
                                      value={formCompra.observacao}
                                      onChange={(e) =>
                                        setFormCompra((prev) => ({
                                          ...prev,
                                          observacao: e.target.value,
                                        }))
                                      }
                                      className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-blue-500"
                                    />
                                  </div>
                                  <div className="md:col-span-4 flex justify-end">
                                    <button
                                      type="submit"
                                      disabled={submitting}
                                      className="btn-primary text-sm disabled:opacity-60"
                                    >
                                      {submitting
                                        ? "Salvando..."
                                        : "Confirmar compra"}
                                    </button>
                                  </div>
                                </form>
                              )}

                              {acaoAberta === "editar" && (
                                <form
                                  onSubmit={(e) =>
                                    handleAtualizarInsumo(e, insumo.id)
                                  }
                                  className="grid grid-cols-1 gap-3 p-4 md:grid-cols-4"
                                >
                                  <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                      Nome
                                    </label>
                                    <input
                                      autoFocus
                                      value={formEditarInsumo.nome}
                                      onChange={(e) =>
                                        setFormEditarInsumo((prev) => ({
                                          ...prev,
                                          nome: e.target.value,
                                        }))
                                      }
                                      className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm uppercase outline-none focus:border-blue-500"
                                    />
                                  </div>
                                  <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                      Unidade
                                    </label>
                                    <input
                                      value={formEditarInsumo.unidade}
                                      onChange={(e) =>
                                        setFormEditarInsumo((prev) => ({
                                          ...prev,
                                          unidade: e.target.value,
                                        }))
                                      }
                                      className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-blue-500"
                                      placeholder="Ex: kg, m, un"
                                    />
                                  </div>
                                  <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                      Estoque atual
                                    </label>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      value={formEditarInsumo.quantidadeEstoque}
                                      onChange={(e) =>
                                        setFormEditarInsumo((prev) => ({
                                          ...prev,
                                          quantidadeEstoque: e.target.value,
                                        }))
                                      }
                                      className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-blue-500"
                                    />
                                  </div>
                                  <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                      Estoque mínimo
                                    </label>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      value={formEditarInsumo.estoqueMinimo}
                                      onChange={(e) =>
                                        setFormEditarInsumo((prev) => ({
                                          ...prev,
                                          estoqueMinimo: e.target.value,
                                        }))
                                      }
                                      className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-blue-500"
                                    />
                                  </div>
                                  {podeVerValores && (
                                    <div>
                                      <label className="mb-1 block text-xs font-medium text-gray-700">
                                        Custo unitário última compra (R$)
                                      </label>
                                      <CampoDinheiro
                                        value={formEditarInsumo.custoUnitarioUltimo}
                                        aoMudar={(v) =>
                                          setFormEditarInsumo((prev) => ({ ...prev, custoUnitarioUltimo: v }))
                                        }
                                        className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-blue-500"
                                      />
                                    </div>
                                  )}
                                  <div className="md:col-span-2">
                                    <label className="mb-1 block text-xs font-medium text-gray-700">
                                      Observação
                                    </label>
                                    <input
                                      value={formEditarInsumo.observacao}
                                      onChange={(e) =>
                                        setFormEditarInsumo((prev) => ({
                                          ...prev,
                                          observacao: e.target.value,
                                        }))
                                      }
                                      className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-blue-500"
                                    />
                                  </div>
                                  <div className="flex items-end">
                                    <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                                      <input
                                        type="checkbox"
                                        checked={formEditarInsumo.ativo}
                                        onChange={(e) =>
                                          setFormEditarInsumo((prev) => ({
                                            ...prev,
                                            ativo: e.target.checked,
                                          }))
                                        }
                                      />
                                      Ativo
                                    </label>
                                  </div>
                                  <div className="md:col-span-4 flex justify-end">
                                    <button
                                      type="submit"
                                      disabled={submitting}
                                      className="btn-primary text-sm disabled:opacity-60"
                                    >
                                      {submitting
                                        ? "Salvando..."
                                        : "Salvar alterações"}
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
        </div>

        <div className="card">
          <h2 className="mb-3 text-lg font-semibold text-gray-900">
            Últimas compras de insumo
          </h2>
          {compras.length === 0 ? (
            <p className="text-sm text-gray-600">Nenhuma compra registrada.</p>
          ) : (
            <div className="space-y-2 text-xs text-gray-700">
              {compras.slice(0, 10).map((compra) => (
                <div
                  key={compra.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-2"
                >
                  <span>
                    {formatarDataHora(compra.dataCompra)} —{" "}
                    <strong>{compra.insumo?.nome}</strong>: +{compra.quantidade}{" "}
                    {compra.insumo?.unidade || ""}
                  </span>
                  <span className="text-gray-500">
                    {compra.fornecedor?.nome || "-"}
                    {podeVerValores ? ` · ${formatarMoeda(compra.custoTotal)}` : ""}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
          </>
        )}

        {secaoAtiva === "pedidos" && (
          <>
        <div className="card">
          <h2 className="mb-3 text-lg font-semibold text-gray-900">
            Lançar pedido de prêmio
          </h2>
          <form
            onSubmit={handleCriarPedido}
            className="grid grid-cols-1 gap-4 md:grid-cols-3"
          >
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Prêmio
              </label>
              <SelectBusca
                opcoes={produtos.map((produto) => ({ valor: produto.id, rotulo: `${(produto.emoji ? `${produto.emoji} ` : "") ?? ""} ${nomeProduto(produto)}`, detalhe: produto.codigo || undefined }))}
                valor={formPedido.produtoId}
                aoMudar={(valorEscolhido) => setFormPedido((prev) => ({
                    ...prev,
                    produtoId: valorEscolhido,
                  }))}
                opcaoVazia="Selecione..."
                placeholder="Selecione..."
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Quantidade
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={formPedido.quantidade}
                onChange={(e) =>
                  setFormPedido((prev) => ({
                    ...prev,
                    quantidade: e.target.value,
                  }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Observação
              </label>
              <input
                value={formPedido.observacao}
                onChange={(e) =>
                  setFormPedido((prev) => ({
                    ...prev,
                    observacao: e.target.value,
                  }))
                }
                className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
              />
            </div>
            <div className="md:col-span-3 flex justify-end">
              <button
                type="submit"
                disabled={submitting}
                className="btn-primary disabled:opacity-60"
              >
                {submitting ? "Salvando..." : "Lançar pedido"}
              </button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[
              {
                key: "pendentes",
                title: "Pendentes",
                subtitle: `${pedidosPendentes.length} aguardando produção`,
              },
              {
                key: "concluidos",
                title: "Concluídos",
                subtitle: "Histórico com filtros",
              },
            ].map((opcao) => {
              const ativo = pedidosView === opcao.key;
              return (
                <button
                  key={opcao.key}
                  type="button"
                  onClick={() => setPedidosView(opcao.key)}
                  className={`rounded-lg border px-4 py-3 text-left transition ${
                    ativo
                      ? "border-primary bg-primary text-white shadow-md"
                      : "border-slate-200 bg-white text-gray-900 hover:border-primary/50 hover:bg-orange-50"
                  }`}
                >
                  <span className="block text-sm font-bold">{opcao.title}</span>
                  <span
                    className={`mt-1 block text-xs ${
                      ativo ? "text-white/85" : "text-gray-500"
                    }`}
                  >
                    {opcao.subtitle}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {pedidosView === "pendentes" && (
          <div className="card">
            <h3 className="mb-3 text-base font-bold text-gray-900">
              Pendentes ({pedidosPendentes.length})
            </h3>

            {pedidosPendentes.length === 0 ? (
              <div className="rounded-lg border border-dashed border-orange-200 p-8 text-center text-sm text-gray-600">
                Nenhum pedido pendente.
              </div>
            ) : (
              <div className="space-y-3">
                {pedidosPendentes.map((pedido) => (
                  <div
                    key={pedido.id}
                    className="rounded-lg border border-gray-200 p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-base font-semibold text-gray-900">
                        {pedido.produto?.emoji ? `${pedido.produto.emoji} ` : ""}
                        {nomeProduto(pedido.produto) || "-"} — {pedido.quantidade} un.
                      </h3>
                      <Badge variant="warning" size="sm">
                        Pendente
                      </Badge>
                    </div>

                    {pedido.observacao && (
                      <p className="mt-2 text-sm text-gray-700">
                        {pedido.observacao}
                      </p>
                    )}

                    <div className="mt-2 space-y-1 text-xs text-gray-600">
                      <p>Criado por: {pedido.criadoPor?.nome || "-"}</p>
                      <p>Criado em: {formatarDataHora(pedido.createdAt)}</p>
                    </div>

                    {acoesDoPedido(pedido)}

                    <div className="mt-3">
                      <button
                        type="button"
                        onClick={() => abrirBaixa(pedido)}
                        className="btn-primary"
                      >
                        {baixaAbertaId === pedido.id
                          ? "Cancelar"
                          : "Dar baixa (entra no Depósito Principal)"}
                      </button>

                      {baixaAbertaId === pedido.id && (
                        <div className="mt-3 rounded-lg border border-orange-100 bg-orange-50 p-3">
                          <p className="mb-2 text-sm font-bold text-gray-900">
                            Insumos gastos nesta produção
                          </p>

                          {itensBaixa.length === 0 && (
                            <p className="mb-2 text-xs text-gray-600">
                              Nenhuma receita cadastrada para{" "}
                              {pedido.produto?.nome || "este produto"}. A
                              baixa não vai descontar nenhum insumo
                              automaticamente — adicione manualmente se
                              quiser registrar o consumo, ou cadastre a
                              receita na aba Receitas.
                            </p>
                          )}

                          <div className="space-y-2">
                            {itensBaixa.map((item, index) => (
                              <div
                                key={index}
                                className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_140px_auto]"
                              >
                                <SelectBusca
                                  opcoes={insumos.map((insumo) => ({ valor: insumo.id, rotulo: `${(insumo.nome) ?? ""} (estoque:  ${(insumo.quantidadeEstoque) ?? ""}  ${(insumo.unidade || "") ?? ""})` }))}
                                  valor={item.insumoId}
                                  aoMudar={(valorEscolhido) => atualizarLinhaBaixa(
                                      index,
                                      "insumoId",
                                      valorEscolhido,
                                    )}
                                  opcaoVazia="Selecione o insumo..."
                                  placeholder="Selecione o insumo..."
                                  className="text-sm"
                                />
                                <input
                                  type="number"
                                  min="0"
                                  step="0.0001"
                                  value={item.quantidade}
                                  onChange={(e) =>
                                    atualizarLinhaBaixa(
                                      index,
                                      "quantidade",
                                      e.target.value,
                                    )
                                  }
                                  placeholder="Quantidade"
                                  className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-blue-500"
                                />
                                <button
                                  type="button"
                                  onClick={() => removerLinhaBaixa(index)}
                                  className="btn-danger px-3 text-xs"
                                >
                                  Remover
                                </button>
                              </div>
                            ))}
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={adicionarLinhaBaixa}
                              className="btn-secondary text-xs"
                            >
                              + Adicionar insumo
                            </button>
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => handleDarBaixa(pedido.id)}
                              className="btn-primary text-sm disabled:opacity-60"
                            >
                              {submitting ? "Salvando..." : "Confirmar baixa"}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {pedidosView === "concluidos" && (
          <div className="card">
            <form
              onSubmit={aplicarFiltrosConcluidos}
              className="mb-4 rounded-lg border border-slate-200 bg-slate-50 p-3"
            >
              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                    Produto
                  </label>
                  <SelectBusca
                    opcoes={produtos.map((produto) => ({ valor: produto.id, rotulo: `${(produto.emoji ? `${produto.emoji} ` : "") ?? ""} ${nomeProduto(produto)}`, detalhe: produto.codigo || undefined }))}
                    valor={filtrosConcluidos.produtoId}
                    aoMudar={(valorEscolhido) => setFiltrosConcluidos((prev) => ({
                        ...prev,
                        produtoId: valorEscolhido,
                      }))}
                    opcaoVazia="Todos"
                    placeholder="Todos"
                    className="text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                    Quem pediu
                  </label>
                  <SelectBusca
                    opcoes={opcoesCriadoPor.map(([id, nome]) => ({ valor: id, rotulo: nome ?? "" }))}
                    valor={filtrosConcluidos.criadoPorId}
                    aoMudar={(criadoPorId) => setFiltrosConcluidos((prev) => ({ ...prev, criadoPorId }))}
                    opcaoVazia="Todos"
                    placeholder="Buscar..." className="text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                    Quem concluiu
                  </label>
                  <SelectBusca
                    opcoes={opcoesConcluidoPor.map(([id, nome]) => ({ valor: id, rotulo: nome ?? "" }))}
                    valor={filtrosConcluidos.concluidoPorId}
                    aoMudar={(concluidoPorId) => setFiltrosConcluidos((prev) => ({ ...prev, concluidoPorId }))}
                    opcaoVazia="Todos"
                    placeholder="Buscar..." className="text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                    Concluído de
                  </label>
                  <input
                    type="date"
                    value={filtrosConcluidos.dataInicio}
                    onChange={(e) =>
                      setFiltrosConcluidos((prev) => ({
                        ...prev,
                        dataInicio: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                    Concluído até
                  </label>
                  <input
                    type="date"
                    value={filtrosConcluidos.dataFim}
                    onChange={(e) =>
                      setFiltrosConcluidos((prev) => ({
                        ...prev,
                        dataFim: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
                  />
                </div>
                <div className="flex items-end gap-2">
                  <button type="submit" className="btn-primary flex-1">
                    Aplicar filtros
                  </button>
                  <button
                    type="button"
                    onClick={limparFiltrosConcluidos}
                    className="btn-secondary"
                  >
                    Últimos 7 dias
                  </button>
                </div>
              </div>
            </form>

            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-gray-900">
                Concluídos ({pedidosConcluidos.length})
              </h3>
              {carregandoConcluidos && (
                <span className="text-xs text-gray-500">Carregando...</span>
              )}
            </div>

            {pedidosConcluidos.length === 0 ? (
              <div className="rounded-lg border border-dashed border-orange-200 p-8 text-center text-sm text-gray-600">
                {carregandoConcluidos
                  ? "Carregando pedidos concluídos..."
                  : "Nenhum pedido concluído encontrado com estes filtros."}
              </div>
            ) : (
              <div className="space-y-3">
                {pedidosConcluidos.map((pedido) => (
                  <div
                    key={pedido.id}
                    className="rounded-lg border border-gray-200 p-4"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="text-base font-semibold text-gray-900">
                        {pedido.produto?.emoji ? `${pedido.produto.emoji} ` : ""}
                        {nomeProduto(pedido.produto) || "-"} — {pedido.quantidade} un.
                      </h3>
                      <Badge variant="success" size="sm">
                        Concluído
                      </Badge>
                    </div>

                    {pedido.observacao && (
                      <p className="mt-2 text-sm text-gray-700">
                        {pedido.observacao}
                      </p>
                    )}

                    <div className="mt-2 space-y-1 text-xs text-gray-600">
                      <p>Criado por: {pedido.criadoPor?.nome || "-"}</p>
                      <p>Criado em: {formatarDataHora(pedido.createdAt)}</p>
                      <p>Concluído por: {pedido.concluidoPor?.nome || "-"}</p>
                      <p>Concluído em: {formatarDataHora(pedido.concluidoEm)}</p>
                    </div>

                    {pedido.insumosConsumidos?.length > 0 && (
                      <div className="mt-2 rounded-lg bg-slate-50 p-2 text-xs text-gray-600">
                        <p className="font-bold text-gray-700">
                          Insumos consumidos:
                        </p>
                        {pedido.insumosConsumidos.map((consumo) => (
                          <p key={consumo.id}>
                            {consumo.insumo?.nome}: {consumo.quantidade}{" "}
                            {consumo.insumo?.unidade || ""}
                          </p>
                        ))}
                      </div>
                    )}

                    {acoesDoPedido(pedido)}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
          </>
        )}

        {secaoAtiva === "receitas" && (
          <>
        <div className="card">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-gray-900">
                Receita de produção
              </h2>
              <p className="text-sm text-gray-500">
                Cadastre quanto de cada insumo é gasto para produzir cada
                prêmio. Ao dar baixa em um pedido, o sistema sugere o
                consumo automaticamente com base nessa receita.
              </p>
            </div>
            {produtoReceitaId && receitaSelecionadaExiste && (
              <Badge variant="warning" size="sm">
                Editando receita existente
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Produto
              </label>
              <SelectBusca
                opcoes={produtos.map((produto) => ({ valor: produto.id, rotulo: `${(produto.emoji ? `${produto.emoji} ` : "") ?? ""} ${nomeProduto(produto)}`, detalhe: produto.codigo || undefined }))}
                valor={produtoReceitaId}
                aoMudar={(valorEscolhido) => selecionarProdutoReceita(valorEscolhido)}
                opcaoVazia="Selecione..."
                placeholder="Selecione..."
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">
                Quantidade de referência
              </label>
              <input
                type="number"
                min="1"
                step="1"
                value={receitaReferencia}
                onChange={(e) => setReceitaReferencia(e.target.value)}
                className="w-full rounded-lg border border-gray-300 px-3 py-2 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {produtoReceitaId ? (
            <div className="mt-4 rounded-2xl border border-orange-100 bg-orange-50/70 p-4">
              <p className="mb-3 text-sm text-gray-700">
                Para produzir <strong>{receitaReferencia || 0}</strong>{" "}
                unidades, quanto de cada insumo é gasto?
              </p>

              <div className="space-y-2">
                {itensReceita.map((item, index) => {
                  const insumoSelecionado = insumos.find(
                    (insumo) => insumo.id === item.insumoId,
                  );
                  return (
                    <div
                      key={index}
                      className="grid grid-cols-1 items-center gap-2 rounded-lg border border-orange-100 bg-white p-2 sm:grid-cols-[1fr_140px_auto]"
                    >
                      <SelectBusca
                        opcoes={insumos.map((insumo) => ({ valor: insumo.id, rotulo: `${(insumo.nome) ?? ""} ${(insumo.unidade ? ` (${insumo.unidade})` : "") ?? ""}` }))}
                        valor={item.insumoId}
                        aoMudar={(valorEscolhido) => atualizarLinhaReceita(index, "insumoId", valorEscolhido)}
                        opcaoVazia="Selecione o insumo..."
                        placeholder="Selecione o insumo..."
                        className="text-sm"
                      />
                      <div className="relative">
                        <input
                          type="number"
                          min="0"
                          step="0.0001"
                          value={item.quantidadeLote}
                          onChange={(e) =>
                            atualizarLinhaReceita(
                              index,
                              "quantidadeLote",
                              e.target.value,
                            )
                          }
                          placeholder="Quantidade"
                          className="w-full rounded-lg border border-gray-300 px-2 py-1.5 pr-10 text-sm outline-none focus:border-blue-500"
                        />
                        {insumoSelecionado?.unidade && (
                          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                            {insumoSelecionado.unidade}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => removerLinhaReceita(index)}
                        className="btn-danger px-3 py-1.5 text-xs"
                      >
                        Remover
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={adicionarLinhaReceita}
                  className="btn-secondary text-xs"
                >
                  + Adicionar insumo
                </button>
                <div className="flex flex-wrap gap-2">
                  {receitaSelecionadaExiste && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleRemoverReceita}
                      className="btn-danger text-sm disabled:opacity-60"
                    >
                      Remover receita
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSalvarReceita}
                    className="btn-primary text-sm disabled:opacity-60"
                  >
                    {submitting ? "Salvando..." : "Salvar receita"}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-orange-200 p-8 text-center text-sm text-gray-600">
              Selecione um produto acima para cadastrar ou editar a receita.
            </div>
          )}
        </div>

        <div className="card">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-bold text-gray-900">
              Produtos com receita cadastrada
            </h3>
            <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-bold text-orange-700">
              {produtosComReceita.length} produtos
            </span>
          </div>

          {produtosComReceita.length === 0 ? (
            <div className="rounded-lg border border-dashed border-orange-200 p-8 text-center text-sm text-gray-600">
              Nenhuma receita cadastrada ainda.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {produtosComReceita.map(([produtoId, itens]) => {
                const selecionado = produtoReceitaId === produtoId;
                return (
                  <button
                    key={produtoId}
                    type="button"
                    onClick={() => selecionarProdutoReceita(produtoId)}
                    className={`rounded-lg border p-3 text-left text-sm transition ${
                      selecionado
                        ? "border-primary bg-orange-50 shadow-sm"
                        : "border-gray-200 bg-white hover:border-primary/50 hover:bg-orange-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-bold text-gray-900">
                        {itens[0]?.produto?.emoji
                          ? `${itens[0].produto.emoji} `
                          : ""}
                        {nomeProduto(itens[0]?.produto) || "-"}
                      </p>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                        {itens.length} insumo{itens.length === 1 ? "" : "s"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-gray-600">
                      {itens
                        .map(
                          (item) =>
                            `${item.insumo?.nome}: ${formatarNumero(item.quantidadePorUnidade)} ${item.insumo?.unidade || ""}/un`,
                        )
                        .join(" · ")}
                    </p>
                    <span className="mt-2 inline-block text-xs font-bold text-primary">
                      Editar →
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
          </>
        )}
      </div>

      <Footer />
    </div>
  );
}
