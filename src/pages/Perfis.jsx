import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageLoader } from "../components/Loading";
import { Modal, PageHeader } from "../components/UIComponents";
import { PermissoesDoPerfil } from "../components/PermissoesDoPerfil";
import { CORES_PERFIL } from "../utils/perfis";
import { confirmar, erro as alertaErro, sucesso } from "../utils/alerts";
import { mensagemDeErro } from "../utils/tarefas";

// Cadastro de perfis (07/12/2026): perfil = nome + permissões padrão de quem
// tem o perfil. As permissões valem de verdade (o servidor bloqueia o que não
// está marcado). Admin e Desenvolvedor são fixos.
export default function Perfis() {
  const [perfis, setPerfis] = useState(null);
  const [catalogo, setCatalogo] = useState(null);
  const [erroCarga, setErroCarga] = useState("");
  const [editando, setEditando] = useState(null); // { perfil? , copiarDe? }

  const carregar = useCallback(
    () =>
      api
        .get("/perfis")
        .then(({ data }) => {
          setPerfis(Array.isArray(data) ? data : []);
          setErroCarga("");
        })
        .catch((error) => {
          setPerfis((atual) => atual || []);
          setErroCarga(mensagemDeErro(error, "Não foi possível carregar os perfis."));
        }),
    [],
  );

  useEffect(() => {
    carregar();
    api
      .get("/perfis/catalogo")
      .then(({ data }) => setCatalogo(data))
      .catch((error) => setErroCarga(mensagemDeErro(error, "Não foi possível carregar a lista de permissões.")));
  }, [carregar]);

  const totalPermissoes = useMemo(() => (catalogo?.areas || []).reduce((s, a) => s + a.acoes.length, 0), [catalogo]);

  const excluir = async (perfil) => {
    const ok = await confirmar({
      title: `Excluir o perfil ${perfil.nome}?`,
      text: "Só dá para excluir perfil sem nenhum usuário.",
      confirmButtonText: "Excluir",
    });
    if (!ok) return;
    try {
      await api.delete(`/perfis/${perfil.chave}`);
      sucesso("Pronto!", `Perfil ${perfil.nome} excluído.`);
      carregar();
    } catch (error) {
      alertaErro("Não deu para excluir", mensagemDeErro(error, "Não foi possível excluir o perfil."));
    }
  };

  if (perfis === null) return <PageLoader />;

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern pb-24">
      <Navbar />
      <main className="mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title="Perfis"
          subtitle="Cada perfil é um nome com as permissões padrão de quem tem esse perfil. O que estiver marcado a pessoa pode fazer de verdade; o que não estiver, o sistema bloqueia."
          icon="🛡️"
          action={
            <button type="button" onClick={() => setEditando({})} className="btn-primary" disabled={!catalogo}>
              ➕ Novo perfil
            </button>
          }
        />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link to="/usuarios" className="font-semibold text-primary hover:underline">
            ← Voltar para Usuários
          </Link>
          <span className="text-gray-500">
            · Para dar ou tirar uma permissão de uma pessoa só, edite o usuário (seção Acessos).
          </span>
        </div>

        {erroCarga && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{erroCarga}</p>}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {perfis.map((perfil) => {
            const ativos = perfil.usuarios?.ativos || 0;
            const inativos = perfil.usuarios?.inativos || 0;
            const travado = perfil.fixo || perfil.acessoTotal;
            return (
              <div key={perfil.chave} className="flex flex-col rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <span className={`rounded-full px-3 py-1 text-sm font-bold ${perfil.cor || "bg-gray-100 text-gray-800"}`}>{perfil.nome}</span>
                  {travado && <span className="text-xs font-semibold text-gray-500">🔒 fixo</span>}
                </div>
                <p className="mt-2 line-clamp-3 flex-1 text-sm text-gray-600">{perfil.descricao || "Sem descrição."}</p>
                <div className="mt-3 flex flex-wrap gap-2 text-xs">
                  <span className="rounded-full bg-gray-100 px-2 py-1 font-semibold text-gray-700">
                    👥 {ativos} usuário(s){inativos ? ` · ${inativos} desativado(s)` : ""}
                  </span>
                  <span className="rounded-full bg-gray-100 px-2 py-1 font-semibold text-gray-700">
                    {travado ? "✅ Tudo liberado" : `✅ ${perfil.acoes?.length || 0} de ${totalPermissoes || "?"} permissões`}
                  </span>
                </div>
                <div className="mt-3 flex gap-2">
                  {travado ? (
                    <p className="flex-1 rounded-lg bg-gray-50 px-3 py-2 text-center text-xs text-gray-500">
                      Administrador e Desenvolvedor sempre têm tudo e não podem ser mudados.
                    </p>
                  ) : (
                    <>
                      <button type="button" onClick={() => setEditando({ perfil })} className="btn-primary flex-1 py-2" disabled={!catalogo}>
                        ✏️ Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditando({ copiarDe: perfil })}
                        className="btn-secondary py-2"
                        title="Criar um perfil novo começando com as permissões deste"
                        disabled={!catalogo}
                      >
                        📄 Duplicar
                      </button>
                      <button
                        type="button"
                        onClick={() => excluir(perfil)}
                        className="rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
                        title={ativos + inativos ? "Tem usuários: troque o perfil deles antes" : "Excluir"}
                      >
                        🗑️
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>

      {editando && catalogo && (
        <EditorPerfil
          perfil={editando.perfil}
          copiarDe={editando.copiarDe}
          perfis={perfis}
          catalogo={catalogo}
          onFechar={() => setEditando(null)}
          onSalvo={(mensagem) => {
            setEditando(null);
            sucesso("Pronto!", mensagem);
            carregar();
          }}
        />
      )}
      <Footer />
    </div>
  );
}

function EditorPerfil({ perfil, copiarDe, perfis, catalogo, onFechar, onSalvo }) {
  const novo = !perfil;
  const base = perfil || copiarDe;
  const [form, setForm] = useState(() => ({
    nome: perfil?.nome || (copiarDe ? `${copiarDe.nome} (cópia)` : ""),
    nomeCurto: perfil?.nomeCurto || "",
    cor: base?.cor || CORES_PERFIL[0],
    descricao: perfil?.descricao || "",
    acoes: base?.acoes || [],
    limites: base?.limites || {},
  }));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const mudar = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));
  const editaveis = perfis.filter((p) => !p.acessoTotal && p.chave !== perfil?.chave);
  const usuarios = (perfil?.usuarios?.ativos || 0) + (perfil?.usuarios?.inativos || 0);

  const copiar = async (chave) => {
    const outro = perfis.find((p) => p.chave === chave);
    if (!outro) return;
    if (form.acoes.length) {
      const ok = await confirmar({
        title: `Trocar pelas permissões de ${outro.nome}?`,
        text: "As permissões marcadas agora serão substituídas.",
        confirmButtonText: "Trocar",
      });
      if (!ok) return;
    }
    setForm((f) => ({ ...f, acoes: outro.acoes || [], limites: outro.limites || {} }));
  };

  const salvar = async (e) => {
    e.preventDefault();
    setErro("");
    if (!form.nome.trim()) {
      setErro("Informe o nome do perfil.");
      return;
    }
    if (!novo && usuarios > 0) {
      const ok = await confirmar({
        title: "Salvar para todos?",
        text: `As permissões mudam na hora para os ${usuarios} usuário(s) com o perfil ${perfil.nome}.`,
        confirmButtonText: "Salvar",
        icon: "question",
      });
      if (!ok) return;
    }
    setSalvando(true);
    try {
      if (novo) await api.post("/perfis", form);
      else await api.put(`/perfis/${perfil.chave}`, form);
      onSalvo(novo ? `Perfil ${form.nome.trim()} criado. Agora é só escolher ele no cadastro do usuário.` : `Perfil ${form.nome.trim()} salvo.`);
    } catch (error) {
      setErro(mensagemDeErro(error, "Não foi possível salvar o perfil."));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal isOpen onClose={() => !salvando && onFechar()} title={novo ? "➕ Novo perfil" : `✏️ Perfil ${perfil.nome}`} size="xl">
      <form onSubmit={salvar} className="space-y-4 text-left">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <label className="block text-sm font-semibold text-gray-700 md:col-span-2">
            Nome do perfil *
            <input
              className="input-field mt-1"
              value={form.nome}
              maxLength={60}
              onChange={(e) => mudar("nome", e.target.value)}
              placeholder="Ex.: Auxiliar de Loja"
              required
              autoFocus
            />
          </label>
          <label className="block text-sm font-semibold text-gray-700">
            Nome curto (selo)
            <input
              className="input-field mt-1"
              value={form.nomeCurto}
              maxLength={30}
              onChange={(e) => mudar("nomeCurto", e.target.value)}
              placeholder={form.nome.slice(0, 30) || "Ex.: Auxiliar"}
            />
          </label>
        </div>

        <div>
          <p className="mb-1 text-sm font-semibold text-gray-700">Cor</p>
          <div className="flex flex-wrap gap-1.5">
            {CORES_PERFIL.map((cor) => (
              <button
                key={cor}
                type="button"
                onClick={() => mudar("cor", cor)}
                className={`rounded-full px-3 py-1 text-xs font-bold ${cor} ${form.cor === cor ? "ring-2 ring-gray-900 ring-offset-1" : ""}`}
              >
                {form.nomeCurto || form.nome || "Perfil"}
              </button>
            ))}
          </div>
        </div>

        <label className="block text-sm font-semibold text-gray-700">
          Descrição (o que esse perfil faz)
          <textarea
            rows={2}
            className="input-field mt-1"
            value={form.descricao}
            onChange={(e) => mudar("descricao", e.target.value)}
            placeholder="Ex.: Cuida da loja do shopping: abastece as máquinas e bate o ponto."
          />
        </label>

        <div className="rounded-2xl border border-gray-100 bg-gray-50 p-3">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-bold text-gray-800">Permissões</p>
              <p className="text-xs text-gray-500">Marcado = quem tem este perfil pode fazer (o sistema deixa). Desmarcado = o sistema bloqueia.</p>
            </div>
            <select className="input-field w-auto py-2 text-sm" value="" onChange={(e) => copiar(e.target.value)}>
              <option value="">📄 Copiar permissões de...</option>
              {editaveis.map((p) => (
                <option key={p.chave} value={p.chave}>
                  {p.nome} ({p.acoes?.length || 0})
                </option>
              ))}
            </select>
          </div>
          <PermissoesDoPerfil
            catalogo={catalogo}
            valor={{ acoes: form.acoes, limites: form.limites }}
            aoMudar={({ acoes, limites }) => setForm((f) => ({ ...f, acoes, limites }))}
          />
        </div>

        {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
        <div className="sticky bottom-0 flex gap-2 bg-white pt-2">
          <button type="button" onClick={onFechar} className="btn-secondary flex-1" disabled={salvando}>
            Cancelar
          </button>
          <button type="submit" disabled={salvando} className="btn-primary flex-1">
            {salvando ? "Salvando..." : novo ? "Criar perfil" : "Salvar perfil"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
