import { useEffect, useState } from "react";
import api from "../services/api";
import { Modal } from "./UIComponents";

const mensagemDeErro = (erro, padrao) => erro?.response?.data?.error || padrao;

// Cadastro dos transportadores (só o nome). Excluir: sem envios sai de vez;
// com envios no histórico só sai da lista (o backend decide e avisa).
export function Transportadores({ podeCriar, podeEditar, podeExcluir, onFechar, onMudou }) {
  const [lista, setLista] = useState(null);
  const [novo, setNovo] = useState("");
  const [editando, setEditando] = useState(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [recarregar, setRecarregar] = useState(0);

  useEffect(() => {
    api
      .get("/transportadores", { params: { comUso: "true" } })
      .then(({ data }) => setLista(Array.isArray(data) ? data : []))
      .catch((e) => setErro(mensagemDeErro(e, "Erro ao carregar os transportadores.")));
  }, [recarregar]);

  const executar = async (acao, mensagem) => {
    setSalvando(true);
    setErro("");
    setAviso("");
    try {
      const { data } = await acao();
      setRecarregar((n) => n + 1);
      onMudou?.();
      setAviso(data?.message || mensagem);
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
    if (await executar(() => api.post("/transportadores", { nome: novo.trim() }), `${novo.trim()} cadastrado.`)) setNovo("");
  };

  return (
    <Modal isOpen onClose={() => !salvando && onFechar()} title="🚚 Transportadores" size="sm">
      <div className="space-y-4">
        {podeCriar && (
          <form onSubmit={criar} className="flex gap-2">
            <input
              value={novo}
              onChange={(e) => setNovo(e.target.value)}
              placeholder="Novo transportador"
              className="input-field flex-1"
              maxLength={100}
              required
            />
            <button type="submit" disabled={salvando || !novo.trim()} className="btn-primary px-4">
              ➕ Cadastrar
            </button>
          </form>
        )}

        {erro && <p className="rounded-lg bg-rose-50 p-2 text-sm text-rose-700">{erro}</p>}
        {aviso && !erro && <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-700">{aviso}</p>}
        {!lista && !erro && <p className="text-sm text-gray-500">Carregando...</p>}
        {lista && lista.length === 0 && <p className="text-sm text-gray-500">Nenhum transportador cadastrado.</p>}

        {lista && lista.length > 0 && (
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
            {lista.map((t) => (
              <li key={t.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                {editando?.id === t.id ? (
                  <form
                    className="flex flex-1 gap-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (await executar(() => api.put(`/transportadores/${t.id}`, { nome: editando.nome }), "Transportador salvo.")) setEditando(null);
                    }}
                  >
                    <input
                      value={editando.nome}
                      onChange={(e) => setEditando((ed) => ({ ...ed, nome: e.target.value }))}
                      className="input-field flex-1 py-1"
                      maxLength={100}
                      autoFocus
                      required
                    />
                    <button type="submit" disabled={salvando} className="btn-primary px-3 py-1 text-xs">Salvar</button>
                    <button type="button" onClick={() => setEditando(null)} className="px-2 text-xs text-gray-500">Cancelar</button>
                  </form>
                ) : (
                  <>
                    <span className="flex-1">
                      <b>{t.nome}</b>{" "}
                      <span className="text-xs text-gray-500">({t.envios} envio{t.envios === 1 ? "" : "s"})</span>
                    </span>
                    {podeEditar && (
                      <button type="button" onClick={() => setEditando({ id: t.id, nome: t.nome })} className="text-xs font-semibold text-gray-600 hover:underline">
                        ✏️ Editar
                      </button>
                    )}
                    {podeExcluir && (
                      <button
                        type="button"
                        disabled={salvando}
                        onClick={() => {
                          const texto =
                            t.envios > 0
                              ? `${t.nome} tem ${t.envios} envio(s) no histórico. Ele sai da lista, mas os envios antigos continuam mostrando o nome. Continuar?`
                              : `Excluir ${t.nome}?`;
                          if (window.confirm(texto)) executar(() => api.delete(`/transportadores/${t.id}`), `${t.nome} excluído.`);
                        }}
                        className="text-xs font-semibold text-rose-600 hover:underline disabled:opacity-30"
                      >
                        🗑️ Excluir
                      </button>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}

export default Transportadores;
