import { useEffect, useState } from "react";
import api from "../services/api";
import { Modal } from "./UIComponents";

const mensagemDeErro = (erro, padrao) => erro?.response?.data?.error || padrao;

// Cadastro dos tipos de produto (21/12/2026): Prêmio (vai nas máquinas),
// Limpeza, Escritório... Renomear muda os produtos do tipo; excluir só sem
// produtos. Prêmio é do sistema: não renomeia nem exclui.
export function TiposProduto({ onFechar, onMudou }) {
  const [tipos, setTipos] = useState(null);
  const [nova, setNova] = useState("");
  const [editando, setEditando] = useState(null);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [recarregar, setRecarregar] = useState(0);

  useEffect(() => {
    api
      .get("/produtos/tipos/cadastro")
      .then(({ data }) => setTipos(Array.isArray(data) ? data : []))
      .catch((e) => setErro(mensagemDeErro(e, "Erro ao carregar os tipos.")));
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
    if (await executar(() => api.post("/produtos/tipos", { nome: nova }))) setNova("");
  };

  return (
    <Modal isOpen onClose={() => !salvando && onFechar()} title="🧺 Tipos de produto" size="sm">
      <div className="space-y-4">
        <form onSubmit={criar} className="flex gap-2">
          <input
            value={nova}
            onChange={(e) => setNova(e.target.value)}
            placeholder="Novo tipo (ex.: Escritório)"
            className="input-field flex-1"
            maxLength={40}
            required
            minLength={2}
          />
          <button type="submit" disabled={salvando} className="btn-primary px-4">
            ➕ Criar
          </button>
        </form>

        {erro && <p className="rounded-lg bg-rose-50 p-2 text-sm text-rose-700">{erro}</p>}
        {!tipos && !erro && <p className="text-sm text-gray-500">Carregando...</p>}
        {tipos && tipos.length === 0 && <p className="text-sm text-gray-500">Nenhum tipo ainda.</p>}

        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
          {(tipos || []).map((tipo) => (
            <li key={tipo.id} className="flex items-center gap-2 px-3 py-2 text-sm">
              {editando?.id === tipo.id ? (
                <form
                  className="flex flex-1 gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (await executar(() => api.put(`/produtos/tipos/${tipo.id}`, { nome: editando.nome }))) setEditando(null);
                  }}
                >
                  <input
                    value={editando.nome}
                    onChange={(e) => setEditando((ed) => ({ ...ed, nome: e.target.value }))}
                    className="input-field flex-1 py-1"
                    maxLength={40}
                    autoFocus
                  />
                  <button type="submit" disabled={salvando} className="btn-primary px-3 py-1 text-xs">Salvar</button>
                  <button type="button" onClick={() => setEditando(null)} className="px-2 text-xs text-gray-500">Cancelar</button>
                </form>
              ) : (
                <>
                  <span className="flex-1">
                    <b>{tipo.nome}</b>{" "}
                    <span className="text-xs text-gray-500">({tipo.produtos} produto{tipo.produtos === 1 ? "" : "s"})</span>
                  </span>
                  {tipo.fixo ? (
                    <span className="text-xs text-gray-500">do sistema (vai nas máquinas)</span>
                  ) : (
                  <>
                  <button type="button" onClick={() => setEditando({ id: tipo.id, nome: tipo.nome })} className="text-xs font-semibold text-gray-600 hover:underline">
                    ✏️ Renomear
                  </button>
                  <button
                    type="button"
                    disabled={salvando || tipo.produtos > 0}
                    title={tipo.produtos > 0 ? "Tem produtos desse tipo" : "Excluir"}
                    onClick={() => {
                      if (window.confirm(`Excluir o tipo "${tipo.nome}"?`)) executar(() => api.delete(`/produtos/tipos/${tipo.id}`));
                    }}
                    className="text-xs font-semibold text-rose-600 hover:underline disabled:opacity-30"
                  >
                    Excluir
                  </button>
                  </>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
        <p className="text-xs text-gray-500">
          Só os produtos do tipo Prêmio aparecem nas máquinas (abastecimento, prêmio da máquina). Todos os tipos entram no estoque, nas compras e nos envios. Renomear muda o tipo de todos os produtos dele; só dá para excluir tipo sem produtos.
        </p>
      </div>
    </Modal>
  );
}

export default TiposProduto;
