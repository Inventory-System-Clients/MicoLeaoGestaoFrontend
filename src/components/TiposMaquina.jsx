import { useEffect, useRef, useState } from "react";
import api from "../services/api";
import { Modal } from "./UIComponents";

const mensagemDeErro = (erro, padrao) => erro?.response?.data?.error || padrao;

// Cadastro dos tipos de máquina: criar, editar (nome e capacidade padrão),
// desativar/reativar e excluir. Renomear muda nas máquinas desse tipo;
// excluir só tipo que nenhuma máquina usa (o backend confere).
export function TiposMaquina({ podeCriar, podeEditar, podeExcluir, onFechar, onMudou }) {
  const [tipos, setTipos] = useState(null);
  const [novo, setNovo] = useState({ nome: "", capacidadePadrao: "100" });
  const [editando, setEditando] = useState(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [recarregar, setRecarregar] = useState(0);
  const mudouRef = useRef(false);

  useEffect(() => {
    api
      .get("/tipos-maquina", { params: { incluirInativos: "true", comUso: "true" } })
      .then(({ data }) => setTipos(Array.isArray(data) ? data : []))
      .catch((e) => setErro(mensagemDeErro(e, "Erro ao carregar os tipos de máquina.")));
  }, [recarregar]);

  const executar = async (acao, mensagem) => {
    setSalvando(true);
    setErro("");
    setAviso("");
    try {
      const resposta = await acao();
      setRecarregar((n) => n + 1);
      mudouRef.current = true;
      onMudou?.();
      setAviso(typeof mensagem === "function" ? mensagem(resposta) : mensagem);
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
    const ok = await executar(
      () => api.post("/tipos-maquina", { nome: novo.nome.trim(), capacidadePadrao: Number(novo.capacidadePadrao) || 100 }),
      `Tipo "${novo.nome.trim()}" cadastrado.`,
    );
    if (ok) setNovo({ nome: "", capacidadePadrao: "100" });
  };

  const salvarEdicao = async (evento) => {
    evento.preventDefault();
    const ok = await executar(
      () => api.put(`/tipos-maquina/${editando.id}`, { nome: editando.nome, capacidadePadrao: Number(editando.capacidadePadrao) || 0 }),
      "Tipo de máquina salvo.",
    );
    if (ok) setEditando(null);
  };

  return (
    <Modal isOpen onClose={() => !salvando && onFechar(mudouRef.current)} title="🎰 Tipos de máquina" size="md">
      <div className="space-y-4">
        {podeCriar && (
          <form onSubmit={criar} className="flex flex-wrap items-end gap-2 rounded-xl bg-gray-50 p-3">
            <label className="min-w-[10rem] flex-1 text-xs font-semibold text-gray-600">
              Novo tipo
              <input
                value={novo.nome}
                onChange={(e) => setNovo((n) => ({ ...n, nome: e.target.value }))}
                placeholder="Ex: Garra, Poltrona, Takeball..."
                className="input-field mt-1"
                maxLength={100}
                required
              />
            </label>
            <label className="w-28 text-xs font-semibold text-gray-600">
              Capacidade
              <input
                type="number"
                min="0"
                value={novo.capacidadePadrao}
                onChange={(e) => setNovo((n) => ({ ...n, capacidadePadrao: e.target.value }))}
                className="input-field mt-1"
                required
              />
            </label>
            <button type="submit" disabled={salvando} className="btn-primary px-4">
              ➕ Cadastrar
            </button>
          </form>
        )}

        {erro && <p className="rounded-lg bg-rose-50 p-2 text-sm text-rose-700">{erro}</p>}
        {aviso && !erro && <p className="rounded-lg bg-emerald-50 p-2 text-sm text-emerald-700">{aviso}</p>}
        {!tipos && !erro && <p className="text-sm text-gray-500">Carregando...</p>}
        {tipos && tipos.length === 0 && <p className="text-sm text-gray-500">Nenhum tipo de máquina cadastrado.</p>}

        {tipos && tipos.length > 0 && (
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100">
            {tipos.map((tipo) => (
              <li key={tipo.id} className={`px-3 py-2 text-sm ${tipo.ativo === false ? "bg-gray-50" : ""}`}>
                {editando?.id === tipo.id ? (
                  <form className="flex flex-wrap items-center gap-2" onSubmit={salvarEdicao}>
                    <input
                      value={editando.nome}
                      onChange={(e) => setEditando((ed) => ({ ...ed, nome: e.target.value }))}
                      className="input-field min-w-[8rem] flex-1 py-1"
                      maxLength={100}
                      autoFocus
                      required
                    />
                    <input
                      type="number"
                      min="0"
                      value={editando.capacidadePadrao}
                      onChange={(e) => setEditando((ed) => ({ ...ed, capacidadePadrao: e.target.value }))}
                      className="input-field w-24 py-1"
                      title="Capacidade padrão"
                    />
                    <button type="submit" disabled={salvando} className="btn-primary px-3 py-1 text-xs">Salvar</button>
                    <button type="button" onClick={() => setEditando(null)} className="px-2 text-xs text-gray-500">Cancelar</button>
                  </form>
                ) : (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="min-w-0 flex-1">
                      <b className={tipo.ativo === false ? "text-gray-400" : "text-gray-900"}>{tipo.nome}</b>{" "}
                      <span className="text-xs text-gray-500">
                        · capacidade {tipo.capacidadePadrao} · {tipo.maquinas} máquina{tipo.maquinas === 1 ? "" : "s"}
                      </span>
                      {tipo.ativo === false && (
                        <span className="ml-2 rounded-full bg-gray-200 px-2 py-0.5 text-xs text-gray-600">desativado</span>
                      )}
                    </span>
                    {podeEditar && (
                      <>
                        <button
                          type="button"
                          onClick={() => setEditando({ id: tipo.id, nome: tipo.nome, capacidadePadrao: String(tipo.capacidadePadrao ?? "") })}
                          className="text-xs font-semibold text-gray-600 hover:underline"
                        >
                          ✏️ Editar
                        </button>
                        <button
                          type="button"
                          disabled={salvando}
                          onClick={() =>
                            executar(
                              () => api.put(`/tipos-maquina/${tipo.id}`, { ativo: tipo.ativo === false }),
                              tipo.ativo === false ? `"${tipo.nome}" voltou para o cadastro de máquina.` : `"${tipo.nome}" não aparece mais no cadastro de máquina.`,
                            )
                          }
                          className="text-xs font-semibold text-gray-600 hover:underline"
                          title={tipo.ativo === false ? "Volta a aparecer no cadastro de máquina" : "Some do cadastro de máquina; as máquinas continuam com esse tipo"}
                        >
                          {tipo.ativo === false ? "↩️ Reativar" : "⏸️ Desativar"}
                        </button>
                      </>
                    )}
                    {podeExcluir && (
                      <button
                        type="button"
                        disabled={salvando || tipo.maquinas > 0}
                        title={tipo.maquinas > 0 ? "Tem máquinas desse tipo: troque o tipo delas ou só desative" : "Excluir"}
                        onClick={() => {
                          if (window.confirm(`Excluir o tipo "${tipo.nome}"?`)) executar(() => api.delete(`/tipos-maquina/${tipo.id}`), `Tipo "${tipo.nome}" excluído.`);
                        }}
                        className="text-xs font-semibold text-rose-600 hover:underline disabled:opacity-30"
                      >
                        🗑️ Excluir
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-gray-500">
          A capacidade padrão preenche sozinha o cadastro da máquina quando o tipo é escolhido. Renomear muda o tipo nas máquinas
          também. Só dá para excluir tipo sem máquinas; com máquinas, use Desativar para ele sumir do cadastro.
        </p>
      </div>
    </Modal>
  );
}

export default TiposMaquina;
