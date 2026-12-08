import { useEffect, useState } from "react";
import api from "../services/api";
import { Modal } from "./UIComponents";

const mensagemDeErro = (erro, padrao) => erro?.response?.data?.error || padrao;

// Cadastro das subcategorias: escolhe a categoria e cria/renomeia/exclui as
// subcategorias dela. Renomear muda nos produtos; excluir só sem produtos.
export function SubcategoriasProduto({ onFechar, onMudou }) {
  const [categorias, setCategorias] = useState(null);
  const [subcategorias, setSubcategorias] = useState(null);
  const [categoriaId, setCategoriaId] = useState("");
  const [nova, setNova] = useState("");
  const [editando, setEditando] = useState(null);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [recarregar, setRecarregar] = useState(0);

  useEffect(() => {
    api
      .get("/produtos/categorias/cadastro")
      .then(({ data }) => {
        const lista = Array.isArray(data) ? data : [];
        setCategorias(lista);
        setCategoriaId((atual) => atual || lista[0]?.id || "");
      })
      .catch((e) => setErro(mensagemDeErro(e, "Erro ao carregar as categorias.")));
  }, []);

  useEffect(() => {
    api
      .get("/produtos/subcategorias/cadastro")
      .then(({ data }) => setSubcategorias(Array.isArray(data) ? data : []))
      .catch((e) => setErro(mensagemDeErro(e, "Erro ao carregar as subcategorias.")));
  }, [recarregar]);

  const executar = async (acao) => {
    setSalvando(true);
    setErro("");
    try {
      await acao();
      setRecarregar((n) => n + 1);
      onMudou?.();
      return true;
    } catch (e) {
      setErro(mensagemDeErro(e, "Não foi possível salvar."));
      return false;
    } finally {
      setSalvando(false);
    }
  };

  const criar = async (evento) => {
    evento.preventDefault();
    if (await executar(() => api.post("/produtos/subcategorias", { categoriaId, nome: nova }))) setNova("");
  };

  const categoria = (categorias || []).find((c) => c.id === categoriaId);
  const daCategoria = (subcategorias || []).filter((s) => s.categoriaId === categoriaId);
  const contagem = (id) => (subcategorias || []).filter((s) => s.categoriaId === id).length;

  return (
    <Modal isOpen onClose={() => !salvando && onFechar()} title="🗂️ Subcategorias de produto" size="sm">
      <div className="space-y-4">
        {categorias && categorias.length === 0 ? (
          <p className="text-sm text-gray-600">Cadastre uma categoria primeiro (botão 🏷️ Categorias).</p>
        ) : (
          <>
            <label className="block text-sm font-semibold text-gray-700">
              Categoria
              <select
                value={categoriaId}
                onChange={(e) => {
                  setCategoriaId(e.target.value);
                  setEditando(null);
                }}
                className="select-field mt-1 w-full"
              >
                {(categorias || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome} ({contagem(c.id)} subcategoria{contagem(c.id) === 1 ? "" : "s"})
                  </option>
                ))}
              </select>
            </label>

            <form onSubmit={criar} className="flex gap-2">
              <input
                value={nova}
                onChange={(e) => setNova(e.target.value)}
                placeholder={`Nova subcategoria${categoria ? ` em ${categoria.nome}` : ""}`}
                className="input-field flex-1"
                maxLength={50}
                required
                minLength={2}
                disabled={!categoriaId}
              />
              <button type="submit" disabled={salvando || !categoriaId} className="btn-primary px-4">
                ➕ Criar
              </button>
            </form>
          </>
        )}

        {erro && <p className="rounded-lg bg-rose-50 p-2 text-sm text-rose-700">{erro}</p>}
        {(!categorias || !subcategorias) && !erro && <p className="text-sm text-gray-500">Carregando...</p>}
        {categoria && subcategorias && daCategoria.length === 0 && (
          <p className="text-sm text-gray-500">{categoria.nome} ainda não tem subcategorias.</p>
        )}

        {daCategoria.length > 0 && (
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
            {daCategoria.map((sub) => (
              <li key={sub.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                {editando?.id === sub.id ? (
                  <form
                    className="flex flex-1 gap-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (await executar(() => api.put(`/produtos/subcategorias/${sub.id}`, { nome: editando.nome }))) setEditando(null);
                    }}
                  >
                    <input
                      value={editando.nome}
                      onChange={(e) => setEditando((ed) => ({ ...ed, nome: e.target.value }))}
                      className="input-field flex-1 py-1"
                      maxLength={50}
                      autoFocus
                    />
                    <button type="submit" disabled={salvando} className="btn-primary px-3 py-1 text-xs">Salvar</button>
                    <button type="button" onClick={() => setEditando(null)} className="px-2 text-xs text-gray-500">Cancelar</button>
                  </form>
                ) : (
                  <>
                    <span className="flex-1">
                      <b>{sub.nome}</b>{" "}
                      <span className="text-xs text-gray-500">({sub.produtos} produto{sub.produtos === 1 ? "" : "s"})</span>
                    </span>
                    <button type="button" onClick={() => setEditando({ id: sub.id, nome: sub.nome })} className="text-xs font-semibold text-gray-600 hover:underline">
                      ✏️ Renomear
                    </button>
                    <button
                      type="button"
                      disabled={salvando || sub.produtos > 0}
                      title={sub.produtos > 0 ? "Tem produtos nessa subcategoria" : "Excluir"}
                      onClick={() => {
                        if (window.confirm(`Excluir a subcategoria "${sub.nome}"?`)) executar(() => api.delete(`/produtos/subcategorias/${sub.id}`));
                      }}
                      className="text-xs font-semibold text-rose-600 hover:underline disabled:opacity-30"
                    >
                      Excluir
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-gray-500">
          No cadastro do produto, a subcategoria é opcional. Renomear muda nos produtos; só dá para excluir subcategoria sem produtos.
        </p>
      </div>
    </Modal>
  );
}

export default SubcategoriasProduto;
