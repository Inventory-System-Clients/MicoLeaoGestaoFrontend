import { useEstadoTela } from "../utils/lembrarTela";
import { comSubcategoria, nomeProduto } from "../utils/produtos";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Footer } from "../components/Footer";
import { PageLoader } from "../components/Loading";
import { Navbar } from "../components/Navbar";
import { AlertBox, Badge, PageHeader } from "../components/UIComponents";
import api from "../services/api";
import { estoquePorLoja as buscarEstoquePorLoja, estoquePorMaquina as buscarEstoquePorMaquina } from "../utils/estoqueEmLote";
import { SelectBusca } from "../components/SelectBusca";
import { normalizarTexto, produtoBate } from "../utils/busca";

const ehGaragem = (loja) =>
  ["deposito principal", "depósito principal"].includes(
    String(loja?.nome || "").trim().toLowerCase(),
  );

const itemAtivo = (item) => item.ativo !== false;
const somarUnidades = (estoque = []) =>
  estoque.reduce((total, item) => total + Number(item.quantidade || 0), 0);

function ProdutoResumo({ item }) {
  const quantidade = Number(item.quantidade || 0);
  const minimo = Number(item.estoqueMinimo || item.produto?.estoqueMinimo || 0);
  const abaixoDoMinimo = minimo > 0 && quantidade < minimo;

  return (
    <div
      className={`flex items-center gap-2 rounded-full border px-3 py-2 text-sm ${
        abaixoDoMinimo
          ? "border-red-300 bg-red-50 text-red-800"
          : "border-orange-200 bg-white text-gray-800"
      }`}
    >
      <span>{item.produto?.emoji || "📦"}</span>
      <span className="max-w-40 truncate font-medium">
        {nomeProduto(item.produto) || "Produto"}
      </span>
      <strong className={abaixoDoMinimo ? "text-red-700" : "text-primary"}>
        {quantidade}
      </strong>
    </div>
  );
}

function ProdutoDetalhe({ item }) {
  const quantidade = Number(item.quantidade || 0);
  const minimo = Number(item.estoqueMinimo || item.produto?.estoqueMinimo || 0);
  const abaixoDoMinimo = minimo > 0 && quantidade < minimo;

  return (
    <div
      className={`rounded-lg border-2 p-4 ${
        abaixoDoMinimo
          ? "border-red-300 bg-red-50"
          : "border-orange-100 bg-white"
      }`}
    >
      <div className="flex items-start gap-3">
        <span className="text-3xl">{item.produto?.emoji || "📦"}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold text-gray-900">
            {nomeProduto(item.produto) || "Produto"}
          </p>
          {item.produto?.codigo && (
            <p className="text-xs text-gray-500">Código: {item.produto.codigo}</p>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-end justify-between border-t border-orange-100 pt-3">
        <div>
          <p className="text-xs text-gray-500">Quantidade</p>
          <p
            className={`text-3xl font-black ${
              abaixoDoMinimo ? "text-red-600" : "text-primary"
            }`}
          >
            {quantidade}
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-500">Estoque mínimo</p>
          <p className="text-lg font-bold text-gray-700">{minimo}</p>
        </div>
      </div>

      {abaixoDoMinimo && (
        <p className="mt-3 rounded-lg bg-red-100 p-2 text-xs font-bold text-red-800">
          ⚠️ Estoque abaixo do mínimo
        </p>
      )}
    </div>
  );
}

function MaquinaCard({ maquina }) {
  const estoque = Number(maquina.estoqueAtual || 0);
  const capacidade = Number(maquina.capacidadePadrao || 0);
  const percentual =
    capacidade > 0 ? Math.min(100, (estoque / capacidade) * 100) : 0;

  return (
    <Link
      to={`/maquinas/${maquina.id}`}
      className={`block rounded-lg border-2 p-4 transition hover:-translate-y-0.5 hover:shadow-md ${
        maquina.alertaEstoqueBaixo
          ? "border-red-300 bg-red-50"
          : "border-orange-100 bg-white"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-bold text-gray-900">
            {comSubcategoria(maquina.nome, maquina.produto?.subcategoria) || maquina.codigo}
          </p>
          <p className="text-xs text-gray-500">{maquina.codigo}</p>
        </div>
        <span className="text-2xl">🎰</span>
      </div>
      <div className="mt-3 flex items-end justify-between">
        <div>
          <p className="text-xs text-gray-500">Na máquina</p>
          <p className="text-2xl font-black text-primary">{estoque}</p>
        </div>
        <p className="text-sm font-semibold text-gray-600">
          de {capacidade || "-"}
        </p>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-200">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{
            width: `${percentual}%`,
            minWidth: percentual > 0 ? "6px" : 0,
            backgroundColor: maquina.alertaEstoqueBaixo ? "#EF4444" : "#F97316",
          }}
        />
      </div>
    </Link>
  );
}

function DepositoCard({ loja, destaque, expandido, onToggle, onEdit }) {
  const estoqueVisivel = (loja.estoque || []).filter(itemAtivo);

  return (
    <section
      className={`overflow-hidden rounded-lg border-2 shadow-sm ${
        destaque ? "border-primary text-white" : "border-orange-100 bg-white"
      }`}
      style={
        destaque
          ? {
              background:
                "linear-gradient(135deg, #111827 0%, #991B1B 55%, #F97316 100%)",
            }
          : undefined
      }
    >
      <div className="p-5">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={onToggle}
            className="flex flex-1 items-center gap-4 text-left"
            aria-expanded={expandido}
          >
            <span className="text-4xl">{destaque ? "🏭" : "🏪"}</span>
            <div>
              <h2 className="text-xl font-black">
                {destaque ? "Depósito Principal" : loja.nome}
              </h2>
              <p
                className={`text-sm ${
                  destaque ? "text-orange-50" : "text-gray-500"
                }`}
              >
                {estoqueVisivel.length} produtos · {loja.totalUnidades} unidades
              </p>
              {loja.lojaDoEstoqueNome && (
                <p className="text-xs font-semibold text-blue-700">
                  📦 Usa o estoque de {loja.lojaDoEstoqueNome}
                </p>
              )}
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            <button
              type="button"
              onClick={onEdit}
              className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-bold shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${
                destaque
                  ? "bg-white text-red-700 hover:bg-orange-50"
                  : "bg-primary text-white hover:bg-primary/90"
              }`}
            >
              ✏️ Editar
            </button>
            <button
              type="button"
              onClick={onToggle}
              className={`inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-bold transition ${
                destaque
                  ? "text-white hover:bg-white/10"
                  : "text-primary hover:bg-orange-50"
              }`}
            >
              {expandido ? "Fechar detalhes ▲" : "Ver todo o estoque ▼"}
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {estoqueVisivel.length > 0 ? (
            estoqueVisivel.map((item) => (
              <ProdutoResumo key={item.id || item.produtoId} item={item} />
            ))
          ) : (
            <p className={`text-sm ${destaque ? "text-orange-50" : "text-gray-500"}`}>
              Nenhum produto registrado neste estoque.
            </p>
          )}
        </div>
      </div>

      {expandido && (
        <div
          className={`border-t p-5 ${
            destaque
              ? "border-white/20 bg-white text-gray-900"
              : "border-orange-100 bg-orange-50/30"
          }`}
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {estoqueVisivel.map((item) => (
              <ProdutoDetalhe key={item.id || item.produtoId} item={item} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export function Estoque() {
  const [lojas, setLojas] = useState([]);
  const [maquinas, setMaquinas] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [expandidos, setExpandidos] = useState({});
  // Alertas mostram só os primeiros; "Ver mais" abre a lista toda
  const [alertasAbertos, setAlertasAbertos] = useState({ depositos: false, maquinas: false });
  // Filtro de loja (embaixo da IA Mico): vale pra alertas, totais, estoques e máquinas
  const [filtroLoja, setFiltroLoja] = useEstadoTela("filtroLoja", "");
  // Pesquisa de produto (nome ou código): filtra os itens dos estoques das lojas
  const [busca, setBusca] = useEstadoTela("busca", "");
  // Pesquisa dentro da janela "Editar estoque" (só esconde da lista, salva tudo)
  const [buscaEdicao, setBuscaEdicao] = useState("");
  const [estoqueEditando, setEstoqueEditando] = useState(null);
  const [salvandoEstoque, setSalvandoEstoque] = useState(false);
  const [modalMovimentacao, setModalMovimentacao] = useState(false);
  const [salvandoMovimentacao, setSalvandoMovimentacao] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [movimentacaoLojaId, setMovimentacaoLojaId] = useState("");
  const [movimentacaoOrigemId, setMovimentacaoOrigemId] = useState("");
  const [produtosMovimentacao, setProdutosMovimentacao] = useState([
    { produtoId: "", quantidade: "" },
  ]);

  const carregarDados = useCallback(async ({ exibirLoading = true } = {}) => {
    try {
      if (exibirLoading) setLoading(true);
      setError("");

      const [lojasRes, maquinasRes, produtosRes] = await Promise.all([
        api.get("/lojas"),
        api.get("/maquinas"),
        api.get("/produtos"),
      ]);

      const lojasData = lojasRes.data || [];
      const maquinasData = maquinasRes.data || [];

      // Duas chamadas em vez de uma por loja e uma por máquina
      const [estoquePorLoja, estoquePorMaquina] = await Promise.all([
        buscarEstoquePorLoja().catch(() => ({})),
        buscarEstoquePorMaquina({ ids: maquinasData.map((m) => m.id).join(",") }).catch(() => ({})),
      ]);

      setLojas(
        lojasData.map((loja) => {
          const estoque = estoquePorLoja[loja.id] || [];
          // Estoque emprestado: mostra o da loja dona
          const dona = loja.estoqueLojaId ? lojasData.find((l) => l.id === loja.estoqueLojaId) : null;
          return {
            ...loja,
            estoque,
            totalUnidades: somarUnidades(estoque.filter(itemAtivo)),
            lojaDoEstoqueNome: loja.estoqueLojaId ? dona?.nome || "outra loja" : null,
          };
        }),
      );
      setMaquinas(
        maquinasData.map((maquina) => ({
          ...maquina,
          ...(estoquePorMaquina[maquina.id] || {}),
        })),
      );
      setProdutos(produtosRes.data || []);
    } catch (err) {
      console.error("Erro ao carregar estoque:", err);
      setError(err.response?.data?.error || "Não foi possível carregar o estoque.");
    } finally {
      if (exibirLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  const termoBusca = normalizarTexto(busca.trim());
  const lojasVisiveis = useMemo(() => {
    const porLoja = filtroLoja
      ? lojas.filter((loja) => String(loja.id) === String(filtroLoja))
      : lojas;
    if (!termoBusca) return porLoja;
    // Com pesquisa: cada loja mostra só os produtos que batem, e some quem não tem nenhum
    return porLoja
      .map((loja) => {
        const estoque = (loja.estoque || []).filter((item) =>
          produtoBate(item.produto, termoBusca),
        );
        return { ...loja, estoque, totalUnidades: somarUnidades(estoque.filter(itemAtivo)) };
      })
      .filter((loja) => loja.estoque.some(itemAtivo));
  }, [lojas, filtroLoja, termoBusca]);
  const maquinasVisiveis = useMemo(
    () =>
      filtroLoja
        ? maquinas.filter((maquina) => String(maquina.lojaId) === String(filtroLoja))
        : maquinas,
    [maquinas, filtroLoja],
  );
  const garagem = useMemo(() => lojasVisiveis.find(ehGaragem), [lojasVisiveis]);
  // Pesquisa achou produto cadastrado que não está no Depósito Principal:
  // mostra para adicionar lá (sem isso o produto novo não aparecia em lugar nenhum)
  const produtosForaDoDeposito = useMemo(() => {
    if (!termoBusca) return [];
    const deposito = lojas.find(ehGaragem);
    const noDeposito = new Set((deposito?.estoque || []).filter(itemAtivo).map((item) => String(item.produtoId)));
    return produtos.filter((produto) => produto.ativo !== false && produtoBate(produto, termoBusca) && !noDeposito.has(String(produto.id)));
  }, [produtos, lojas, termoBusca]);
  // Movimentação usa sempre a lista completa (não depende do filtro/pesquisa da tela)
  const depositoPrincipal = useMemo(() => lojas.find(ehGaragem), [lojas]);
  // Origem: qualquer loja com estoque próprio (quem usa o de outra movimenta o da dona)
  const lojasOrigem = useMemo(() => lojas.filter((loja) => !loja.estoqueLojaId), [lojas]);
  const lojasDestino = useMemo(
    () => lojas.filter((loja) => String(loja.id) !== String(movimentacaoOrigemId)),
    [lojas, movimentacaoOrigemId],
  );
  const lojasOperacionais = useMemo(
    () => lojasVisiveis.filter((loja) => !ehGaragem(loja)),
    [lojasVisiveis],
  );

  // Quem usa o estoque de outra loja não soma (já está na loja dona)
  const totalDepositos = lojasVisiveis.reduce(
    (total, loja) => total + (loja.estoqueLojaId ? 0 : loja.totalUnidades),
    0,
  );
  const totalMaquinas = maquinasVisiveis.reduce(
    (total, maquina) => total + Number(maquina.estoqueAtual || 0),
    0,
  );
  const alertasDepositos = useMemo(
    () =>
      lojasVisiveis.flatMap((loja) =>
        (loja.estoque || [])
          .filter((item) => {
            const minimo = Number(item.estoqueMinimo || item.produto?.estoqueMinimo || 0);
            return itemAtivo(item) && minimo > 0 && Number(item.quantidade || 0) < minimo;
          })
          .map((item) => ({
            id: `${loja.id}-${item.produtoId}`,
            lojaNome: ehGaragem(loja) ? "Depósito Principal" : loja.nome,
            produtoNome: nomeProduto(item.produto) || "Produto",
            quantidade: Number(item.quantidade || 0),
            minimo: Number(item.estoqueMinimo || item.produto?.estoqueMinimo || 0),
          })),
      ),
    [lojasVisiveis],
  );
  const alertasMaquinas = useMemo(
    () =>
      maquinasVisiveis
        .filter(
          (maquina) =>
            Number(maquina.capacidadePadrao || 0) > 0 &&
            Number(maquina.estoqueAtual || 0) < Number(maquina.capacidadePadrao || 0),
        )
        .map((maquina) => ({
          ...maquina,
          lojaNome:
            lojas.find((loja) => String(loja.id) === String(maquina.lojaId))
              ?.nome || "Loja não informada",
        })),
    [lojas, maquinasVisiveis],
  );
  const possuiAlertas = alertasDepositos.length > 0 || alertasMaquinas.length > 0;
  const LIMITE_ALERTAS = 5;
  const alternarAlertas = (lista) =>
    setAlertasAbertos((atual) => ({ ...atual, [lista]: !atual[lista] }));

  const alternarExpandido = (lojaId) => {
    setExpandidos((atual) => ({ ...atual, [lojaId]: !atual[lojaId] }));
  };

  // Abre sempre com o estoque COMPLETO da loja (o da tela pode estar
  // filtrado pela pesquisa: salvar com ele zerava os outros produtos)
  const abrirEdicaoEstoque = (lojaDaTela, buscaInicial = "") => {
    const loja = lojas.find((l) => String(l.id) === String(lojaDaTela.id)) || lojaDaTela;
    const estoquePorProduto = new Map(
      (loja.estoque || []).map((item) => [String(item.produtoId), item]),
    );

    setBuscaEdicao(buscaInicial);
    setEstoqueEditando({
      lojaId: loja.id,
      lojaNome: loja.nome,
      itens: produtos.map((produto) => {
        const existente = estoquePorProduto.get(String(produto.id));
        return {
          produtoId: produto.id,
          nome: nomeProduto(produto),
          codigo: produto.codigo,
          emoji: produto.emoji,
          quantidade: Number(existente?.quantidade || 0),
          estoqueMinimo: Number(existente?.estoqueMinimo || produto.estoqueMinimo || 0),
          ativo: existente?.ativo ?? Boolean(existente),
        };
      }),
    });
    setError("");
    setSuccess("");
  };

  const alterarItemEstoque = (produtoId, campo, valor) => {
    const numero = Math.max(0, Number.parseInt(valor || "0", 10) || 0);
    setEstoqueEditando((atual) => ({
      ...atual,
      itens: atual.itens.map((item) =>
        item.produtoId === produtoId ? { ...item, [campo]: numero } : item,
      ),
    }));
  };

  const alternarAtivoItem = (produtoId) => {
    setEstoqueEditando((atual) => ({
      ...atual,
      itens: atual.itens.map((item) =>
        item.produtoId === produtoId ? { ...item, ativo: !item.ativo } : item,
      ),
    }));
  };

  const salvarEdicaoEstoque = async () => {
    try {
      setSalvandoEstoque(true);
      setError("");
      await api.put(`/estoque-lojas/${estoqueEditando.lojaId}/varios`, {
        estoques: estoqueEditando.itens
          .map((item) => ({
            produtoId: item.produtoId,
            quantidade: item.quantidade,
            estoqueMinimo: item.estoqueMinimo,
            ativo: item.ativo,
          })),
      });
      setEstoqueEditando(null);
      setSuccess("Estoque atualizado com sucesso.");
      await carregarDados({ exibirLoading: false });
    } catch (err) {
      console.error("Erro ao editar estoque:", err);
      setError(err.response?.data?.error || "Não foi possível salvar o estoque.");
    } finally {
      setSalvandoEstoque(false);
    }
  };

  const abrirMovimentacao = () => {
    // Na aba de uma loja, a origem já vem com ela; senão, o Depósito Principal
    const lojaDaAba = lojas.find((loja) => String(loja.id) === String(filtroLoja));
    const origem = lojaDaAba ? lojaDaAba.estoqueLojaId || lojaDaAba.id : depositoPrincipal?.id || "";
    setMovimentacaoOrigemId(origem ? String(origem) : "");
    setMovimentacaoLojaId("");
    setProdutosMovimentacao([{ produtoId: "", quantidade: "" }]);
    setModalMovimentacao(true);
    setError("");
    setSuccess("");
  };

  const alterarProdutoMovimentacao = (index, campo, valor) => {
    setProdutosMovimentacao((atual) =>
      atual.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [campo]: valor } : item,
      ),
    );
  };

  const adicionarProdutoMovimentacao = () => {
    setProdutosMovimentacao((atual) => [
      ...atual,
      { produtoId: "", quantidade: "" },
    ]);
  };

  const removerProdutoMovimentacao = (index) => {
    setProdutosMovimentacao((atual) =>
      atual.length === 1
        ? atual
        : atual.filter((_, itemIndex) => itemIndex !== index),
    );
  };

  const salvarMovimentacao = async (event) => {
    event.preventDefault();
    const itensValidos = produtosMovimentacao.filter(
      (item) => item.produtoId && Number(item.quantidade) > 0,
    );

    if (!movimentacaoOrigemId || !movimentacaoLojaId || itensValidos.length === 0) {
      setError("Selecione a origem, o destino e informe pelo menos um produto.");
      return;
    }

    try {
      setSalvandoMovimentacao(true);
      setError("");

      await api.post("/movimentacao-estoque-loja/transferir-do-deposito-principal", {
        lojaOrigemId: movimentacaoOrigemId,
        lojaDestinoId: movimentacaoLojaId,
        produtos: itensValidos.map((item) => ({
          produtoId: item.produtoId,
          quantidade: Number(item.quantidade),
        })),
      });

      setModalMovimentacao(false);
      setSuccess("Produtos transferidos com sucesso.");
      await carregarDados({ exibirLoading: false });
    } catch (err) {
      console.error("Erro ao movimentar estoque:", err);
      setError(err.response?.data?.error || "Não foi possível registrar a movimentação.");
    } finally {
      setSalvandoMovimentacao(false);
    }
  };

  if (loading) return <PageLoader />;

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title="Estoque"
          subtitle="Depósito Principal, lojas e máquinas em um só lugar"
          icon="📦"
        />

        <div className="mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="w-full md:w-96">
            <SelectBusca
              opcoes={lojas.map((loja) => ({
                valor: loja.id,
                rotulo: ehGaragem(loja) ? "Depósito Principal" : loja.nome,
              }))}
              valor={filtroLoja}
              aoMudar={setFiltroLoja}
              opcaoVazia="Todas as lojas"
              placeholder="🏪 Buscar loja..."
            />
          </div>
          <div className="relative w-full md:flex-1">
            <input
              type="text"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="🔍 Pesquisar produto por nome ou código..."
              className="input-field w-full pr-10"
            />
            {busca && (
              <button
                type="button"
                onClick={() => setBusca("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                title="Limpar pesquisa"
              >
                ✕
              </button>
            )}
          </div>
          <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={abrirMovimentacao}
            className="inline-flex items-center gap-3 rounded-lg bg-green-600 px-6 py-3 font-black text-white shadow-lg transition hover:-translate-y-0.5 hover:bg-green-700"
          >
            <span className="text-xl">🔄</span>
            Movimentação de Estoque
          </button>
          </div>
        </div>

        {error && (
          <div className="mb-4">
            <AlertBox type="error" message={error} onClose={() => setError("")} />
          </div>
        )}
        {success && (
          <div className="mb-4">
            <AlertBox type="success" message={success} onClose={() => setSuccess("")} />
          </div>
        )}

        {possuiAlertas && (
          <section className="mb-8 overflow-hidden rounded-lg border-2 border-orange-300 bg-white shadow-lg">
            <div className="flex flex-col gap-3 bg-gradient-to-r from-orange-500 to-red-500 p-4 text-white sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="text-3xl">⚠️</span>
                <div>
                  <h2 className="text-lg font-black">Alertas de estoque</h2>
                  <p className="text-sm text-orange-50">
                    Existem itens que precisam de reposição.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2 text-xs font-bold">
                <span className="rounded-full bg-white/20 px-3 py-1.5">
                  📦 {alertasDepositos.length} em lojas
                </span>
                <span className="rounded-full bg-white/20 px-3 py-1.5">
                  🎰 {alertasMaquinas.length} em máquinas
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-2">
              {alertasDepositos.length > 0 && (
                <div>
                  <h3 className="mb-3 font-black text-gray-900">
                    📦 Estoques abaixo do mínimo
                  </h3>
                  <div className="space-y-2">
                    {(alertasAbertos.depositos
                      ? alertasDepositos
                      : alertasDepositos.slice(0, LIMITE_ALERTAS)
                    ).map((alerta) => (
                      <div
                        key={alerta.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3"
                      >
                        <div>
                          <p className="font-bold text-gray-900">{alerta.produtoNome}</p>
                          <p className="text-xs text-gray-600">{alerta.lojaNome}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-black text-red-600">
                            {alerta.quantidade} unidades
                          </p>
                          <p className="text-xs text-red-700">mínimo: {alerta.minimo}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  {alertasDepositos.length > LIMITE_ALERTAS && (
                    <button
                      type="button"
                      onClick={() => alternarAlertas("depositos")}
                      className="mt-2 w-full rounded-lg border border-red-200 bg-white py-2 text-sm font-bold text-red-700 transition hover:bg-red-50"
                    >
                      {alertasAbertos.depositos
                        ? "Ver menos"
                        : `Ver mais (${alertasDepositos.length - LIMITE_ALERTAS})`}
                    </button>
                  )}
                </div>
              )}

              {alertasMaquinas.length > 0 && (
                <div>
                  <h3 className="mb-3 font-black text-gray-900">
                    🎰 Máquinas abaixo da capacidade
                  </h3>
                  <div className="space-y-2">
                    {(alertasAbertos.maquinas
                      ? alertasMaquinas
                      : alertasMaquinas.slice(0, LIMITE_ALERTAS)
                    ).map((maquina) => (
                      <Link
                        key={maquina.id}
                        to={`/maquinas/${maquina.id}`}
                        className="flex items-center justify-between gap-3 rounded-lg border border-orange-200 bg-orange-50 p-3 transition hover:border-orange-400 hover:shadow-sm"
                      >
                        <div>
                          <p className="font-bold text-gray-900">
                            {comSubcategoria(maquina.nome, maquina.produto?.subcategoria) || maquina.codigo}
                          </p>
                          <p className="text-xs text-gray-600">
                            {maquina.lojaNome} · {maquina.codigo}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="font-black text-orange-700">
                            {Number(maquina.estoqueAtual || 0)} de{" "}
                            {Number(maquina.capacidadePadrao || 0)}
                          </p>
                          <p className="text-xs text-orange-700">ver máquina</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                  {alertasMaquinas.length > LIMITE_ALERTAS && (
                    <button
                      type="button"
                      onClick={() => alternarAlertas("maquinas")}
                      className="mt-2 w-full rounded-lg border border-orange-200 bg-white py-2 text-sm font-bold text-orange-700 transition hover:bg-orange-50"
                    >
                      {alertasAbertos.maquinas
                        ? "Ver menos"
                        : `Ver mais (${alertasMaquinas.length - LIMITE_ALERTAS})`}
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>
        )}

        <section className="mb-8 grid grid-cols-1 gap-5 md:grid-cols-3">
          <div className="stat-card bg-gradient-to-br from-orange-500 to-red-600">
            <p className="text-sm opacity-90">Estoque das lojas</p>
            <p className="text-3xl font-bold">{totalDepositos}</p>
            <p className="mt-1 text-xs opacity-75">{lojasVisiveis.length} estoque(s)</p>
          </div>
          <div className="stat-card bg-gradient-to-br from-blue-500 to-blue-700">
            <p className="text-sm opacity-90">Estoque nas máquinas</p>
            <p className="text-3xl font-bold">{totalMaquinas}</p>
            <p className="mt-1 text-xs opacity-75">{maquinasVisiveis.length} máquina(s)</p>
          </div>
          <div className="stat-card bg-gradient-to-br from-red-500 to-red-700">
            <p className="text-sm opacity-90">Alertas</p>
            <p className="text-3xl font-bold">
              {alertasDepositos.length + alertasMaquinas.length}
            </p>
            <p className="mt-1 text-xs opacity-75">itens para acompanhar</p>
          </div>
        </section>

        <div className="space-y-5">
          {termoBusca && lojasVisiveis.length === 0 && produtosForaDoDeposito.length === 0 && (
            <p className="rounded-lg border border-orange-200 bg-white p-6 text-center text-gray-600">
              Nenhum estoque tem produto que corresponda a "{busca.trim()}".
            </p>
          )}
          {produtosForaDoDeposito.length > 0 && depositoPrincipal && (
            <div className="rounded-xl border-2 border-dashed border-orange-300 bg-white p-4">
              <p className="text-sm font-bold text-gray-800">
                {produtosForaDoDeposito.length === 1
                  ? "Este produto ainda não está no Depósito Principal:"
                  : `${produtosForaDoDeposito.length} produtos ainda não estão no Depósito Principal:`}
              </p>
              <ul className="mt-2 space-y-1 text-sm text-gray-700">
                {produtosForaDoDeposito.slice(0, 5).map((produto) => (
                  <li key={produto.id}>
                    {produto.emoji || "📦"} <b>{nomeProduto(produto)}</b>
                    {produto.codigo ? <span className="text-xs text-gray-500"> · {produto.codigo}</span> : null}
                  </li>
                ))}
                {produtosForaDoDeposito.length > 5 && <li className="text-xs text-gray-500">e mais {produtosForaDoDeposito.length - 5}...</li>}
              </ul>
              <button
                type="button"
                className="btn-primary mt-3 text-sm"
                onClick={() => abrirEdicaoEstoque(depositoPrincipal, busca.trim())}
              >
                ➕ Adicionar no Depósito Principal
              </button>
            </div>
          )}
          {garagem && (
            <DepositoCard
              loja={garagem}
              destaque
              expandido={!!expandidos[garagem.id]}
              onToggle={() => alternarExpandido(garagem.id)}
              onEdit={() => abrirEdicaoEstoque(garagem)}
            />
          )}

          {lojasOperacionais.map((loja) => (
            <DepositoCard
              key={loja.id}
              loja={loja}
              expandido={!!expandidos[loja.id]}
              onToggle={() => alternarExpandido(loja.id)}
              onEdit={() => abrirEdicaoEstoque(loja)}
            />
          ))}
        </div>

        <section className="mt-8 rounded-lg border border-orange-100 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-black text-gray-900">
                🎰 Estoque das máquinas
              </h2>
              <p className="text-sm text-gray-600">
                Acompanhe capacidade e estoque atual de cada máquina.
              </p>
            </div>
            <Badge variant="info">{maquinasVisiveis.length} máquina(s)</Badge>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {maquinasVisiveis.map((maquina) => (
              <MaquinaCard key={maquina.id} maquina={maquina} />
            ))}
          </div>
        </section>
      </main>

      {estoqueEditando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-lg bg-white shadow-2xl">
            <div className="flex items-center justify-between gap-4 bg-gradient-to-r from-neutral-950 to-red-800 p-5 text-white">
              <div>
                <h2 className="text-xl font-black">✏️ Editar estoque</h2>
                <p className="text-sm text-orange-50">{estoqueEditando.lojaNome}</p>
              </div>
              <button
                type="button"
                onClick={() => setEstoqueEditando(null)}
                disabled={salvandoEstoque}
                className="rounded-lg p-2 text-2xl hover:bg-white/10"
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            <div className="overflow-y-auto p-5">
              <p className="mb-5 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">
                Marque os produtos que fazem parte deste estoque, corrija a
                quantidade e defina o estoque mínimo.
              </p>

              <input
                type="text"
                value={buscaEdicao}
                onChange={(e) => setBuscaEdicao(e.target.value)}
                placeholder="🔍 Pesquisar produto por nome ou código..."
                className="input-field mb-4 w-full"
              />

              <div className="space-y-3">
                {estoqueEditando.itens
                  .filter((item) => produtoBate(item, normalizarTexto(buscaEdicao.trim())))
                  .map((item) => (
                  <div
                    key={item.produtoId}
                    className={`rounded-lg border-2 p-4 ${
                      item.ativo
                        ? "border-gray-200"
                        : "border-gray-200 bg-gray-50 opacity-70"
                    }`}
                  >
                    <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-[1fr_150px_150px]">
                      <div className="flex min-w-0 items-center gap-3">
                        <input
                          type="checkbox"
                          checked={item.ativo}
                          onChange={() => alternarAtivoItem(item.produtoId)}
                          className="h-5 w-5 shrink-0 cursor-pointer rounded text-primary focus:ring-2 focus:ring-primary"
                          disabled={salvandoEstoque}
                        />
                        <span className="text-3xl">{item.emoji || "📦"}</span>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-gray-900">{item.nome}</p>
                          {item.codigo && (
                            <p className="text-xs text-gray-500">Código: {item.codigo}</p>
                          )}
                        </div>
                      </div>
                      <label className="text-sm font-semibold text-gray-700">
                        Quantidade
                        <input
                          type="number"
                          min="0"
                          value={item.quantidade}
                          onChange={(event) =>
                            alterarItemEstoque(item.produtoId, "quantidade", event.target.value)
                          }
                          className="input-field mt-1"
                          disabled={salvandoEstoque || !item.ativo}
                        />
                      </label>
                      <label className="text-sm font-semibold text-gray-700">
                        Estoque mínimo
                        <input
                          type="number"
                          min="0"
                          value={item.estoqueMinimo}
                          onChange={(event) =>
                            alterarItemEstoque(
                              item.produtoId,
                              "estoqueMinimo",
                              event.target.value,
                            )
                          }
                          className="input-field mt-1"
                          disabled={salvandoEstoque || !item.ativo}
                        />
                      </label>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t bg-gray-50 p-5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setEstoqueEditando(null)}
                className="btn-secondary"
                disabled={salvandoEstoque}
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={salvarEdicaoEstoque}
                className="btn-primary"
                disabled={salvandoEstoque}
              >
                {salvandoEstoque ? "Salvando..." : "Salvar estoque"}
              </button>
            </div>
          </div>
        </div>
      )}

      {modalMovimentacao && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={salvarMovimentacao}
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between gap-4 bg-gradient-to-r from-green-600 to-green-700 p-5 text-white">
              <div>
                <h2 className="text-xl font-black">🔄 Movimentação de estoque</h2>
                <p className="text-sm text-green-50">
                  Transfira produtos entre o Depósito Principal, shoppings e lojas.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalMovimentacao(false)}
                className="rounded-lg p-2 text-2xl hover:bg-white/10"
                disabled={salvandoMovimentacao}
                aria-label="Fechar"
              >
                ×
              </button>
            </div>

            <div className="overflow-y-auto p-5">
              <label className="mb-4 block text-sm font-semibold text-gray-700">
                Sai de (origem) *
                <SelectBusca
                  opcoes={lojasOrigem.map((loja) => ({
                    valor: String(loja.id),
                    rotulo: `${ehGaragem(loja) ? "🏭" : "🏪"} ${loja.nome ?? ""}`,
                  }))}
                  valor={movimentacaoOrigemId}
                  aoMudar={(valorEscolhido) => {
                    setMovimentacaoOrigemId(valorEscolhido);
                    if (String(valorEscolhido) === String(movimentacaoLojaId)) setMovimentacaoLojaId("");
                  }}
                  opcaoVazia="Selecione a origem..."
                  placeholder="Selecione a origem..."
                  required
                />
              </label>

              <label className="text-sm font-semibold text-gray-700">
                Vai para (destino) *
                <SelectBusca
                  opcoes={lojasDestino.map((loja) => ({
                    valor: loja.id,
                    rotulo: `${ehGaragem(loja) ? "🏭" : "🏪"} ${loja.nome ?? ""}`,
                    detalhe: loja.estoqueLojaId ? "usa o estoque de outra loja" : undefined,
                  }))}
                  valor={movimentacaoLojaId}
                  aoMudar={(valorEscolhido) => setMovimentacaoLojaId(valorEscolhido)}
                  opcaoVazia="Selecione a loja..."
                  placeholder="Selecione a loja..."
                  required
                />
              </label>

              <ProdutosMovimentacaoEditor
                titulo="Produtos"
                produtos={produtos}
                itens={produtosMovimentacao}
                onAdd={adicionarProdutoMovimentacao}
                onRemove={removerProdutoMovimentacao}
                onChange={alterarProdutoMovimentacao}
              />
            </div>

            <div className="flex flex-col-reverse gap-3 border-t bg-gray-50 p-5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setModalMovimentacao(false)}
                className="btn-secondary"
                disabled={salvandoMovimentacao}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={salvandoMovimentacao}
              >
                {salvandoMovimentacao ? "Transferindo..." : "Transferir"}
              </button>
            </div>
          </form>
        </div>
      )}

      <Footer />
    </div>
  );
}

function ProdutosMovimentacaoEditor({
  titulo,
  produtos,
  itens,
  onAdd,
  onRemove,
  onChange,
}) {
  return (
    <div className="mt-6">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h3 className="font-black text-gray-900">{titulo}</h3>
        <button
          type="button"
          onClick={onAdd}
          className="rounded-lg bg-primary px-3 py-2 text-sm font-bold text-white"
        >
          + Adicionar produto
        </button>
      </div>

      <div className="space-y-3">
        {itens.map((item, index) => (
          <div
            key={index}
            className="grid grid-cols-[1fr_110px_auto] items-end gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3"
          >
            <label className="text-sm font-semibold text-gray-700">
              Produto
              <SelectBusca
                opcoes={produtos.map((produto) => ({ valor: produto.id, rotulo: `${(produto.emoji || "📦") ?? ""} ${nomeProduto(produto)}`, detalhe: produto.codigo || undefined }))}
                valor={item.produtoId}
                aoMudar={(valorEscolhido) => onChange(index, "produtoId", valorEscolhido)}
                opcaoVazia="Selecione..."
                placeholder="Selecione..."
                required
              />
            </label>
            <label className="text-sm font-semibold text-gray-700">
              Quantidade
              <input
                type="number"
                min="1"
                value={item.quantidade}
                onChange={(event) => onChange(index, "quantidade", event.target.value)}
                className="input-field mt-1"
                required
              />
            </label>
            <button
              type="button"
              onClick={() => onRemove(index)}
              disabled={itens.length === 1}
              className="mb-1 rounded-lg px-3 py-3 font-bold text-red-600 hover:bg-red-50 disabled:opacity-30"
              title="Remover produto"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export default Estoque;
