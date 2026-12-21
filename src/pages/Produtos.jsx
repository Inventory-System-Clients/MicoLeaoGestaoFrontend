import { useEstadoTela } from "../utils/lembrarTela";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import {
  PageHeader,
  StatsGrid,
  DataTable,
  Badge,
  ConfirmDialog,
  AlertBox,
} from "../components/UIComponents";
import { PageLoader, EmptyState } from "../components/Loading";
import { useAuth } from "../contexts/AuthContext";
import { pode } from "../utils/perfis";
import { CategoriasProduto } from "../components/CategoriasProduto";
import { TiposProduto } from "../components/TiposProduto";
import { SubcategoriasProduto } from "../components/SubcategoriasProduto";
import { normalizarTexto, produtoBate } from "../utils/busca";

export function Produtos() {
  const navigate = useNavigate();
  const { usuario } = useAuth();
  // Acessos (permissoes): sem ajuste vale a regra de perfil de antes
  const regraCadastro = ["ADMIN", "FUNCIONARIO_CADASTRO"].includes(usuario?.role);
  const podeCriarProduto = pode(usuario, "produtos.criar", regraCadastro);
  const podeCategorias = pode(usuario, "produtos.categorias", regraCadastro);
  const [vendoCategorias, setVendoCategorias] = useState(false);
  const [vendoTipos, setVendoTipos] = useState(false);
  const [vendoSubcategorias, setVendoSubcategorias] = useState(false);
  const podeEditarProduto = pode(usuario, "produtos.editar", regraCadastro);
  const podeExcluirProduto = pode(usuario, "produtos.excluir", regraCadastro);
  const [produtos, setProdutos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleteId, setDeleteId] = useState(null);
  const [produtoParaDeletar, setProdutoParaDeletar] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [filtroCategoria, setFiltroCategoria] = useEstadoTela("filtroCategoria", "");
  const [filtroTipo, setFiltroTipo] = useEstadoTela("filtroTipo", "");
  const [filtroSubcategoria, setFiltroSubcategoria] = useEstadoTela("filtroSubcategoria", "");
  const [mostrarInativos, setMostrarInativos] = useEstadoTela("mostrarInativos", false);
  const [busca, setBusca] = useEstadoTela("busca", "");

  useEffect(() => {
    carregarProdutos();
  }, [mostrarInativos]); // Recarrega quando o filtro muda

  // silencioso: recarrega sem a tela de "carregando" (as janelas de
  // categorias/subcategorias continuam abertas)
  const carregarProdutos = async ({ silencioso = false } = {}) => {
    try {
      if (!silencioso) setLoading(true);
      const urlProdutos = mostrarInativos
        ? "/produtos?incluirInativos=true"
        : "/produtos";
      const response = await api.get(urlProdutos);
      setProdutos(response.data);
    } catch (error) {
      setError(
        "Erro ao carregar produtos: " +
          (error.response?.data?.error || error.message)
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    try {
      const response = await api.delete(`/produtos/${deleteId}`);

      // Verificar se foi soft delete ou hard delete
      if (response.data.permanentDelete) {
        setSuccess("✅ Produto excluído permanentemente com sucesso!");
      } else {
        setSuccess(
          "⚠️ Produto desativado! Clique novamente em excluir para deletar permanentemente."
        );
      }

      carregarProdutos();
      setDeleteId(null);
      setProdutoParaDeletar(null);
    } catch (error) {
      setError(
        "Erro ao excluir produto: " +
          (error.response?.data?.error || error.message)
      );
      setDeleteId(null);
      setProdutoParaDeletar(null);
    }
  };

  const handleAbrirDialogDeletar = (produto) => {
    setDeleteId(produto.id);
    setProdutoParaDeletar(produto);
  };

  const categorias = [
    ...new Set(produtos.map((p) => p.categoria).filter(Boolean)),
  ];
  const tipos = [...new Set(produtos.map((p) => p.tipo || "Prêmio"))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  // Subcategorias usadas nos produtos (da categoria escolhida no filtro)
  const subcategorias = [
    ...new Set(
      produtos
        .filter((p) => p.subcategoria && (!filtroCategoria || p.categoria === filtroCategoria))
        .map((p) => p.subcategoria),
    ),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const temSemSubcategoria = produtos.some((p) => !p.subcategoria && (!filtroCategoria || p.categoria === filtroCategoria));
  // Busca por nome ou código, sem diferenciar maiúscula/minúscula nem acento
  const termoBusca = normalizarTexto(busca.trim());
  const produtosFiltrados = produtos.filter(
    (p) =>
      (!filtroTipo || (p.tipo || "Prêmio") === filtroTipo) &&
      (!filtroCategoria || p.categoria === filtroCategoria) &&
      (!filtroSubcategoria ||
        (filtroSubcategoria === "__SEM__" ? !p.subcategoria : p.subcategoria === filtroSubcategoria)) &&
      produtoBate(p, termoBusca)
  );

  const stats = [
    {
      label: "Total de Produtos",
      value: produtos.length,
      icon: "🎁",
      gradient: "bg-gradient-to-br from-pink-500 to-pink-600",
    },
    {
      label: "Produtos Ativos",
      value: produtos.filter((p) => p.ativo).length,
      icon: "✅",
      gradient: "bg-gradient-to-br from-green-500 to-green-600",
    },
    {
      label: "Categorias",
      value: categorias.length,
      icon: "📁",
      gradient: "bg-gradient-to-br from-blue-500 to-blue-600",
    },
  ];

  const columns = [
    {
      key: "imagem",
      label: "",
      render: (produto) => (
        <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-primary/20 to-secondary/20 flex items-center justify-center text-2xl">
          {produto.emoji || "🎁"}
        </div>
      ),
    },
    { key: "codigo", label: "Código" },
    { key: "nome", label: "Nome" },
    {
      key: "tipo",
      label: "Tipo",
      render: (produto) => (
        <Badge variant={(produto.tipo || "Prêmio") === "Prêmio" ? "info" : "warning"}>{produto.tipo || "Prêmio"}</Badge>
      ),
    },
    {
      key: "categoria",
      label: "Categoria",
      render: (produto) => (
        <span>
          {produto.categoria || "-"}
          {produto.subcategoria && <span className="block text-xs text-gray-500">↳ {produto.subcategoria}</span>}
        </span>
      ),
    },
    {
      key: "ativo",
      label: "Status",
      render: (produto) => (
        <Badge variant={produto.ativo ? "success" : "danger"}>
          {produto.ativo ? "Ativo" : "Inativo"}
        </Badge>
      ),
    },
    {
      key: "acoes",
      label: "Ações",
      render: (produto) => (
        <div className="flex gap-2">
          {podeEditarProduto && (
              <button
                onClick={() => navigate(`/produtos/${produto.id}/editar`)}
                className="text-blue-600 hover:text-blue-800 font-semibold"
                title="Editar"
              >
                ✏️
              </button>
          )}
          {podeExcluirProduto && (
              <button
                onClick={() => handleAbrirDialogDeletar(produto)}
                className="text-red-600 hover:text-red-800 font-semibold"
                title="Excluir"
              >
                {produto.ativo ? "⚠️" : "🗑️"}
              </button>
          )}
          {!podeEditarProduto && !podeExcluirProduto && (
            <span className="text-gray-400 text-sm">Somente visualização</span>
          )}
        </div>
      ),
    },
  ];

  if (loading) return <PageLoader />;

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <PageHeader
          title="Produtos"
          subtitle="Prêmios, produtos de limpeza e o que mais vai para o estoque"
          icon="🎁"
          action={
            podeCriarProduto || podeCategorias ? (
              <div className="flex flex-wrap gap-2">
                {podeCategorias && (
                  <button type="button" onClick={() => setVendoTipos(true)} className="btn-secondary">
                    🧺 Tipos
                  </button>
                )}
                {podeCategorias && (
                  <button type="button" onClick={() => setVendoCategorias(true)} className="btn-secondary">
                    🏷️ Categorias
                  </button>
                )}
                {podeCategorias && (
                  <button type="button" onClick={() => setVendoSubcategorias(true)} className="btn-secondary">
                    🗂️ Subcategorias
                  </button>
                )}
                {podeCriarProduto && (
                  <button type="button" onClick={() => navigate("/produtos/novo")} className="btn-primary">
                    ➕ Novo Produto
                  </button>
                )}
              </div>
            ) : undefined
          }
        />
        {vendoTipos && <TiposProduto onFechar={() => setVendoTipos(false)} onMudou={() => carregarProdutos({ silencioso: true })} />}
        {vendoCategorias && <CategoriasProduto onFechar={() => setVendoCategorias(false)} onMudou={() => carregarProdutos({ silencioso: true })} />}
        {vendoSubcategorias && <SubcategoriasProduto onFechar={() => setVendoSubcategorias(false)} onMudou={() => carregarProdutos({ silencioso: true })} />}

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

        <StatsGrid stats={stats} />

        <div className="card-gradient">
          {/* Filtros */}
          <div className="mb-6 flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Pesquisar Produto
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="🔍 Buscar por nome ou código..."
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
            </div>
            {tipos.length > 1 && (
              <div className="flex-1">
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Tipo
                </label>
                <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)} className="select-field w-full">
                  <option value="">Todos os tipos</option>
                  {tipos.map((tipo) => (
                    <option key={tipo} value={tipo}>
                      {tipo}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {categorias.length > 0 && (
              <div className="flex-1">
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Filtrar por Categoria
                </label>
                <select
                  value={filtroCategoria}
                  onChange={(e) => {
                    setFiltroCategoria(e.target.value);
                    setFiltroSubcategoria("");
                  }}
                  className="select-field w-full"
                >
                  <option value="">Todas as Categorias</option>
                  {categorias.map((categoria) => (
                    <option key={categoria} value={categoria}>
                      {categoria}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {(subcategorias.length > 0 || filtroSubcategoria) && (
              <div className="flex-1">
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Filtrar por Subcategoria
                </label>
                <select
                  value={filtroSubcategoria}
                  onChange={(e) => setFiltroSubcategoria(e.target.value)}
                  className="select-field w-full"
                >
                  <option value="">Todas as Subcategorias</option>
                  {temSemSubcategoria && <option value="__SEM__">Sem subcategoria</option>}
                  {subcategorias.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex items-end">
              <label className="flex items-center gap-2 cursor-pointer bg-gray-50 px-4 py-2 rounded-lg border border-gray-300 hover:bg-gray-100 transition-colors">
                <input
                  type="checkbox"
                  checked={mostrarInativos}
                  onChange={(e) => setMostrarInativos(e.target.checked)}
                  className="w-4 h-4 text-primary focus:ring-primary"
                />
                <span className="text-sm font-medium text-gray-700">
                  Mostrar produtos inativos
                </span>
              </label>
            </div>
          </div>

          {produtosFiltrados.length > 0 ? (
            <DataTable headers={columns} data={produtosFiltrados} />
          ) : (
            <EmptyState
              icon="🎁"
              title="Nenhum produto encontrado"
              message={
                busca.trim()
                  ? `Nenhum produto encontrado para "${busca.trim()}".`
                  : filtroCategoria || filtroSubcategoria
                  ? "Não há produtos cadastrados nesta categoria. Experimente selecionar outra categoria."
                  : "Cadastre seu primeiro produto para começar!"
              }
              action={{
                label: "Novo Produto",
                onClick: () => navigate("/produtos/novo"),
              }}
            />
          )}
        </div>
      </div>

      <Footer />

      <ConfirmDialog
        isOpen={deleteId !== null}
        onClose={() => {
          setDeleteId(null);
          setProdutoParaDeletar(null);
        }}
        onConfirm={handleDelete}
        title={
          produtoParaDeletar?.ativo
            ? "Desativar Produto"
            : "Excluir Produto Permanentemente"
        }
        message={
          produtoParaDeletar?.ativo
            ? `Tem certeza que deseja desativar o produto "${produtoParaDeletar?.nome}"? O produto ficará inativo mas não será excluído. Para excluir permanentemente, clique em excluir novamente após desativar.`
            : `⚠️ ATENÇÃO: Esta ação irá EXCLUIR PERMANENTEMENTE o produto "${produtoParaDeletar?.nome}" do sistema. Esta ação NÃO PODE SER DESFEITA!`
        }
      />
    </div>
  );
}
