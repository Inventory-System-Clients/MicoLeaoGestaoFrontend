import { useState } from "react";
import api from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import { pode } from "../utils/perfis";
import { carregarConfiguracoes, useConfiguracoes } from "../utils/configuracoes";
import { mensagemDeErro } from "../utils/tarefas";

// Desenvolvimento → Configurações: prazos e porcentagens dos alertas.
// Quem tem "configuracoes.editar" (padrão: Admin) muda; os outros só veem.
export function ConfiguracoesSistema() {
  const { usuario } = useAuth();
  const podeEditar = pode(usuario, "configuracoes.editar");
  const lista = useConfiguracoes();

  if (!lista) return <p className="py-8 text-center text-gray-500">Carregando configurações...</p>;

  const grupos = [...new Set(lista.map((c) => c.grupo))];

  return (
    <div className="space-y-6">
      {!podeEditar && (
        <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          🔒 Você só pode ver. Para mudar, peça a um administrador (permissão "Mudar as configurações do sistema").
        </p>
      )}
      {grupos.map((grupo) => (
        <section key={grupo}>
          <h2 className="mb-3 text-lg font-black text-gray-900">{grupo}</h2>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {lista
              .filter((c) => c.grupo === grupo)
              .map((config) => (
                <CartaoConfiguracao key={config.chave} config={config} podeEditar={podeEditar} />
              ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function CartaoConfiguracao({ config, podeEditar }) {
  const [valor, setValor] = useState(String(config.valor));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [salvo, setSalvo] = useState(false);
  const mudou = valor.trim() !== String(config.valor);

  const salvar = async (novo = valor) => {
    setErro("");
    setSalvo(false);
    setSalvando(true);
    try {
      await api.put(`/configuracoes/${config.chave}`, { valor: novo });
      await carregarConfiguracoes();
      setValor(String(novo));
      setSalvo(true);
    } catch (error) {
      setErro(mensagemDeErro(error, "Não foi possível salvar."));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        salvar();
      }}
      className="flex flex-col rounded-2xl border border-gray-100 bg-white p-4 shadow-sm"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="font-bold text-gray-900">{config.nome}</p>
        {config.alterada && (
          <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-xs font-semibold text-blue-700">alterado</span>
        )}
      </div>
      <p className="mt-1 flex-1 text-sm text-gray-600">{config.descricao}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <input
          type="number"
          inputMode="numeric"
          min={config.min}
          max={config.max}
          step="1"
          required
          disabled={!podeEditar || salvando}
          className="input-field w-28 py-2 text-lg font-bold"
          value={valor}
          onChange={(e) => {
            setValor(e.target.value);
            setSalvo(false);
          }}
        />
        <span className="text-sm font-semibold text-gray-700">{config.unidade}</span>
        {podeEditar && (
          <>
            {mudou && (
              <button type="submit" className="btn-primary ml-auto py-2" disabled={salvando}>
                {salvando ? "Salvando..." : "Salvar"}
              </button>
            )}
            {config.valor !== config.padrao && (
              <button
                type="button"
                className="rounded-lg px-2 py-2 text-xs font-semibold text-gray-500 hover:bg-gray-100"
                onClick={() => salvar(config.padrao)}
                disabled={salvando}
                title={`Voltar para ${config.padrao} ${config.unidade}`}
              >
                ↩️ Padrão ({config.padrao})
              </button>
            )}
          </>
        )}
      </div>
      <p className="mt-2 text-xs text-gray-400">
        Padrão: {config.padrao} {config.unidade} · de {config.min} a {config.max}
        {config.atualizadoPor && ` · mudado por ${config.atualizadoPor}`}
        {config.atualizadoEm && ` em ${new Date(config.atualizadoEm).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`}
      </p>
      {erro && <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
      {salvo && !mudou && <p className="mt-2 text-sm font-semibold text-emerald-700">✅ Salvo. Já vale para os alertas.</p>}
    </form>
  );
}

export default ConfiguracoesSistema;
