import { useEffect, useMemo, useState } from "react";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageHeader, AlertBox, Modal } from "../components/UIComponents";
import { useAuth } from "../contexts/AuthContext";
import { pode } from "../utils/perfis";
import { PageLoader } from "../components/Loading";
import RegistrarDinheiro from "../components/RegistrarDinheiro";
import { filtrarLojasOperacionais, rotuloPonto } from "../utils/lojas";
import { SelectBusca } from "../components/SelectBusca";

const formatCurrency = (value) =>
  Number(value || 0).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const formatDateTime = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return `${date.toLocaleDateString("pt-BR")} ${date.toLocaleTimeString(
    "pt-BR",
    { hour: "2-digit", minute: "2-digit" },
  )}`;
};

const formatDate = (value) => {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleDateString("pt-BR");
};

const paraDataISO = (data) => {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
};

const filtrosPadrao = () => {
  const hoje = new Date();
  const trintaDiasAtras = new Date();
  trintaDiasAtras.setDate(hoje.getDate() - 30);
  return {
    lojaId: "",
    maquinaId: "",
    conferidoPorId: "",
    dataInicio: paraDataISO(trintaDiasAtras),
    dataFim: paraDataISO(hoje),
  };
};

export function RegistroDinheiro() {
  const [lojas, setLojas] = useState([]);
  const [maquinas, setMaquinas] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [historico, setHistorico] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingHistorico, setLoadingHistorico] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [filtros, setFiltros] = useState(filtrosPadrao);
  const [filtrosAplicados, setFiltrosAplicados] = useState(filtrosPadrao);
  const { usuario } = useAuth();
  const podeEditar = pode(usuario, "dinheiro.editar");
  const podeExcluir = pode(usuario, "dinheiro.excluir");
  const [editando, setEditando] = useState(null); // registro em edição
  const [formEdicao, setFormEdicao] = useState({});
  const [salvandoEdicao, setSalvandoEdicao] = useState(false);
  const [excluindoId, setExcluindoId] = useState(null);

  const valorParaCampo = (v) =>
    v === null || v === undefined ? "" : Number(v).toFixed(2).replace(".", ",");

  // "1.234,56", "150,5" ou "150.5" -> número; inválido -> NaN
  const numeroDoCampo = (texto) => {
    const t = String(texto ?? "").trim();
    if (t === "") return 0;
    const normal = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
    return Number(normal);
  };

  const abrirEdicao = (item) => {
    setEditando(item);
    setFormEdicao({
      valorDinheiro: valorParaCampo(item.valorDinheiro),
      valorCartaoPix: valorParaCampo(item.valorCartaoPix),
      valorBlink: valorParaCampo(item.valorBlink),
      quantidadeFichasBlink:
        item.quantidadeFichasBlink === null || item.quantidadeFichasBlink === undefined
          ? ""
          : String(item.quantidadeFichasBlink),
      conferidoPorId: item.conferidoPorId || "",
      observacoes: item.observacoes || "",
    });
  };

  const salvarEdicao = async (event) => {
    event.preventDefault();
    if (!editando) return;
    const invalido = ["valorDinheiro", "valorCartaoPix", "valorBlink"].find((campo) => {
      const n = numeroDoCampo(formEdicao[campo]);
      return !Number.isFinite(n) || n < 0;
    });
    if (invalido) {
      setError("Confira os valores: use números, como 150,00.");
      return;
    }
    try {
      setSalvandoEdicao(true);
      setError("");
      setSuccess("");
      await api.put(`/registro-dinheiro/${editando.id}`, {
        valorDinheiro: numeroDoCampo(formEdicao.valorDinheiro),
        valorCartaoPix: numeroDoCampo(formEdicao.valorCartaoPix),
        valorBlink: numeroDoCampo(formEdicao.valorBlink),
        quantidadeFichasBlink: formEdicao.quantidadeFichasBlink,
        conferidoPorId: formEdicao.conferidoPorId || null,
        observacoes: formEdicao.observacoes,
      });
      setEditando(null);
      setSuccess("Registro de dinheiro atualizado. Relatórios e totais já usam os valores novos.");
      await carregarHistorico(filtrosAplicados);
    } catch (err) {
      setError(err?.response?.data?.error || "Erro ao editar registro.");
    } finally {
      setSalvandoEdicao(false);
    }
  };

  const excluirRegistro = async (item) => {
    try {
      setError("");
      setSuccess("");
      setExcluindoId(item.id);
      const { data: previa } = await api.get(`/registro-dinheiro/${item.id}/exclusao`);
      if (!previa.podeExcluir) {
        setError(`Não dá para excluir este registro. ${previa.motivo || ""}`);
        return;
      }
      const linhas = [
        `Excluir o registro de ${item.loja?.nome || "loja"} (${formatDate(item.inicio)} — ${formatDate(item.fim)})?`,
        "",
        "O que vai ser desfeito:",
        "• O valor sai dos relatórios, totais, gráficos e ranking.",
      ];
      if (previa.malotes?.length) {
        linhas.push(
          `• Malotes voltam para "Contado" e ficam livres para outro registro: ${previa.malotes
            .map((m) => `${m.numeroLacre} (R$ ${formatCurrency(m.valor)})`)
            .join(", ")}.`,
        );
      }
      if (previa.gastosVariaveis?.length) {
        linhas.push(
          `• Gastos variáveis lançados junto são apagados: ${previa.gastosVariaveis
            .map((g) => `${g.nome} (R$ ${formatCurrency(g.valor)})`)
            .join(", ")}.`,
        );
      }
      linhas.push("", "Isso não pode ser desfeito.");
      if (!window.confirm(linhas.join("\n"))) return;
      await api.delete(`/registro-dinheiro/${item.id}`);
      setSuccess("Registro de dinheiro excluído. Tudo o que ele mexia foi desfeito.");
      await carregarHistorico(filtrosAplicados);
    } catch (err) {
      setError(err?.response?.data?.error || "Erro ao excluir registro.");
    } finally {
      setExcluindoId(null);
    }
  };

  const carregarBase = async () => {
    try {
      setLoading(true);
      const [lojasRes, maquinasRes, usuariosRes] = await Promise.all([
        api.get("/lojas"),
        api.get("/maquinas"),
        // /usuarios é restrito a ADMIN/FUNCIONARIO_ESTOQUE; um DESENVOLVEDOR
        // pode não ter acesso, então isso não pode derrubar a página inteira.
        api.get("/usuarios").catch(() => ({ data: [] })),
      ]);
      setLojas(filtrarLojasOperacionais(lojasRes.data || []));
      setMaquinas(maquinasRes.data || []);
      setUsuarios(usuariosRes.data || []);
    } catch (err) {
      console.error("Erro ao carregar dados:", err);
      setError("Erro ao carregar dados iniciais.");
    } finally {
      setLoading(false);
    }
  };

  const carregarHistorico = async (filtrosAtuais) => {
    try {
      setLoadingHistorico(true);
      const params = {};
      if (filtrosAtuais.lojaId) params.lojaId = filtrosAtuais.lojaId;
      if (filtrosAtuais.maquinaId) params.maquinaId = filtrosAtuais.maquinaId;
      if (filtrosAtuais.conferidoPorId) {
        params.conferidoPorId = filtrosAtuais.conferidoPorId;
      }
      if (filtrosAtuais.dataInicio)
        params.dataInicio = filtrosAtuais.dataInicio;
      if (filtrosAtuais.dataFim) params.dataFim = filtrosAtuais.dataFim;

      const response = await api.get("/registro-dinheiro", { params });
      setHistorico(Array.isArray(response.data) ? response.data : []);
    } catch (err) {
      console.error("Erro ao carregar histórico de registro de dinheiro:", err);
      setError("Erro ao carregar histórico de registros.");
    } finally {
      setLoadingHistorico(false);
    }
  };

  useEffect(() => {
    carregarBase();
  }, []);

  useEffect(() => {
    carregarHistorico(filtrosAplicados);
  }, [filtrosAplicados]);

  const aplicarFiltros = (event) => {
    event.preventDefault();
    setFiltrosAplicados({ ...filtros });
  };

  const limparFiltros = () => {
    const padrao = filtrosPadrao();
    setFiltros(padrao);
    setFiltrosAplicados(padrao);
  };

  const maquinasDaLojaFiltro = useMemo(() => {
    if (!filtros.lojaId) return maquinas;
    return maquinas.filter((m) => m.lojaId === filtros.lojaId);
  }, [filtros.lojaId, maquinas]);

  const handleSubmit = async (data) => {
    try {
      setError("");
      setSuccess("");
      const response = await api.post("/registro-dinheiro", data);
      const diferenca = Number(response.data?.diferenca || 0);
      setSuccess(
        Math.abs(diferenca) >= 0.01
          ? `Registro salvo, mas com divergência de R$ ${diferenca.toFixed(2)} em relação ao valor esperado pelo sistema.`
          : "Registro de dinheiro salvo com sucesso, sem divergência!",
      );
      await carregarHistorico(filtrosAplicados);
      if (Math.abs(diferenca) >= 0.01) {
        window.location.reload();
      }
      return response.data;
    } catch (err) {
      setError(err?.response?.data?.error || "Erro ao registrar dinheiro.");
      return null;
    }
  };

  if (loading) {
    return <PageLoader />;
  }

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <PageHeader
          title="💵 Registrar Dinheiro"
          subtitle="Feche o caixa de uma máquina: o malote contado é comparado com o dinheiro que a trocadora (Blynk) ou a máquina (Vending Pago) marcou"
          icon="💵"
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

        <div className="card mb-6">
          <RegistrarDinheiro
            lojas={lojas}
            maquinas={maquinas}
            usuarios={usuarios}
            onSubmit={handleSubmit}
          />
        </div>

        <div className="card">
          <h2 className="text-xl font-bold text-gray-900 mb-4">
            Histórico de Registros
          </h2>

          <form
            onSubmit={aplicarFiltros}
            className="mb-6 rounded-lg border border-slate-200 bg-slate-50 p-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                  🏪 Loja
                </label>
                <SelectBusca
                  opcoes={lojas.map((loja) => ({ valor: loja.id, rotulo: rotuloPonto(loja) }))}
                  valor={filtros.lojaId}
                  aoMudar={(valorEscolhido) => setFiltros((prev) => ({
                      ...prev,
                      lojaId: valorEscolhido,
                      maquinaId: "",
                    }))}
                  opcaoVazia="Todas"
                  placeholder="Todas"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                  🎮 Máquina
                </label>
                <select
                  value={filtros.maquinaId}
                  onChange={(e) =>
                    setFiltros((prev) => ({
                      ...prev,
                      maquinaId: e.target.value,
                    }))
                  }
                  className="select-field"
                >
                  <option value="">Todas</option>
                  {maquinasDaLojaFiltro.map((maquina) => (
                    <option key={maquina.id} value={maquina.id}>
                      {maquina.codigo} - {maquina.nome}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                  👤 Quem conferiu
                </label>
                <SelectBusca
                  opcoes={usuarios.map((u) => ({ valor: u.id, rotulo: u.nome ?? "" }))}
                  valor={filtros.conferidoPorId}
                  aoMudar={(valorEscolhido) => setFiltros((prev) => ({
                      ...prev,
                      conferidoPorId: valorEscolhido,
                    }))}
                  opcaoVazia="Todos"
                  placeholder="Todos"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                    📅 De
                  </label>
                  <input
                    type="date"
                    value={filtros.dataInicio}
                    onChange={(e) =>
                      setFiltros((prev) => ({
                        ...prev,
                        dataInicio: e.target.value,
                      }))
                    }
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                    📅 Até
                  </label>
                  <input
                    type="date"
                    value={filtros.dataFim}
                    onChange={(e) =>
                      setFiltros((prev) => ({
                        ...prev,
                        dataFim: e.target.value,
                      }))
                    }
                    className="input-field"
                  />
                </div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="submit" className="btn-primary">
                Aplicar filtros
              </button>
              <button
                type="button"
                onClick={limparFiltros}
                className="btn-secondary"
              >
                Últimos 30 dias
              </button>
            </div>
          </form>

          {loadingHistorico ? (
            <div className="py-8 text-center text-gray-600">
              Carregando histórico...
            </div>
          ) : historico.length === 0 ? (
            <div className="py-8 text-center text-gray-600">
              Nenhum registro de dinheiro encontrado.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-gray-200">
              <table className="table-modern">
                <thead>
                  <tr>
                    <th>Loja</th>
                    <th>Máquina</th>
                    <th>Período</th>
                    <th>Contado</th>
                    <th>Esperado</th>
                    <th>Diferença</th>
                    <th>Fichas (Blink)</th>
                    <th>Conferido por</th>
                    <th>Registrado por</th>
                    <th>Registrado em</th>
                    {(podeEditar || podeExcluir) && <th>Ações</th>}
                  </tr>
                </thead>
                <tbody>
                  {historico.map((item) => {
                    // Blink só soma nos registros novos (antes era só comparação)
                    const contado =
                      Number(item.valorDinheiro || 0) +
                      Number(item.valorCartaoPix || 0) +
                      (item.blinkNoTotal ? Number(item.valorBlink || 0) : 0);
                    const diferenca = Number(item.diferenca || 0);

                    return (
                      <tr key={item.id}>
                        <td>{item.loja?.nome || "-"}</td>
                        <td>
                          {item.registrarTotalLoja
                            ? "Total da loja"
                            : item.maquina?.nome || "-"}
                        </td>
                        <td>
                          {formatDate(item.inicio)} — {formatDate(item.fim)}
                        </td>
                        <td>R$ {formatCurrency(contado)}</td>
                        <td>
                          {item.valorEsperadoSistema !== null
                            ? `R$ ${formatCurrency(item.valorEsperadoSistema)}`
                            : "-"}
                        </td>
                        <td
                          className={
                            Math.abs(diferenca) >= 0.01
                              ? "font-bold text-red-600"
                              : "text-emerald-600"
                          }
                        >
                          R$ {formatCurrency(diferenca)}
                        </td>
                        <td
                          className={
                            item.diferencaFichasBlink !== null &&
                            item.diferencaFichasBlink !== undefined &&
                            Number(item.diferencaFichasBlink) !== 0
                              ? "font-bold text-red-600"
                              : ""
                          }
                        >
                          {item.quantidadeFichasBlink !== null &&
                          item.quantidadeFichasBlink !== undefined
                            ? `${item.quantidadeFichasSistema ?? "-"} / ${item.quantidadeFichasBlink}`
                            : "-"}
                        </td>
                        <td>{item.conferidoPor?.nome || "-"}</td>
                        <td>{item.contadoPor?.nome || "-"}</td>
                        <td>{formatDateTime(item.createdAt)}</td>
                        {(podeEditar || podeExcluir) && (
                          <td className="whitespace-nowrap">
                            {podeEditar && (
                              <button
                                type="button"
                                onClick={() => abrirEdicao(item)}
                                className="mr-2 rounded px-2 py-1 text-sm hover:bg-slate-100"
                                title="Editar registro"
                              >
                                ✏️
                              </button>
                            )}
                            {podeExcluir && (
                              <button
                                type="button"
                                onClick={() => excluirRegistro(item)}
                                disabled={excluindoId === item.id}
                                className="rounded px-2 py-1 text-sm hover:bg-red-50 disabled:opacity-50"
                                title="Excluir registro"
                              >
                                {excluindoId === item.id ? "…" : "🗑️"}
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <Modal
        isOpen={!!editando}
        onClose={() => !salvandoEdicao && setEditando(null)}
        title="✏️ Editar registro de dinheiro"
      >
        {editando && (
          <form onSubmit={salvarEdicao} className="space-y-4 text-left">
            <p className="text-sm text-gray-600">
              {editando.loja?.nome || "-"} ·{" "}
              {editando.registrarTotalLoja ? "Total da loja" : editando.maquina?.nome || "-"} ·{" "}
              {formatDate(editando.inicio)} — {formatDate(editando.fim)}
            </p>
            <p className="rounded-lg bg-slate-50 p-3 text-xs text-gray-600">
              Loja, máquina e período não mudam aqui, porque o valor esperado e os gastos do período
              dependem deles. Para trocar, exclua e registre de novo. A diferença e a taxa do cartão
              são recalculadas.
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {[
                ["valorDinheiro", "💵 Dinheiro (R$)"],
                ["valorCartaoPix", "💳 Cartão/Pix (R$)"],
                ["valorBlink", "🟣 Blink (R$)"],
              ].map(([campo, rotulo]) => (
                <div key={campo}>
                  <label className="mb-1 block text-xs font-bold uppercase text-gray-500">{rotulo}</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={formEdicao[campo]}
                    onChange={(e) => setFormEdicao((f) => ({ ...f, [campo]: e.target.value }))}
                    className="input-field"
                  />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-gray-500">
                  🎟️ Fichas informadas (Blink)
                </label>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={formEdicao.quantidadeFichasBlink}
                  onChange={(e) => setFormEdicao((f) => ({ ...f, quantidadeFichasBlink: e.target.value }))}
                  className="input-field"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold uppercase text-gray-500">👤 Quem conferiu</label>
                <SelectBusca
                  opcoes={usuarios.map((u) => ({ valor: u.id, rotulo: u.nome ?? "" }))}
                  valor={formEdicao.conferidoPorId}
                  aoMudar={(v) => setFormEdicao((f) => ({ ...f, conferidoPorId: v }))}
                  opcaoVazia="Ninguém"
                  placeholder="Ninguém"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold uppercase text-gray-500">📝 Observações</label>
              <textarea
                rows={3}
                value={formEdicao.observacoes}
                onChange={(e) => setFormEdicao((f) => ({ ...f, observacoes: e.target.value }))}
                className="input-field"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setEditando(null)}
                disabled={salvandoEdicao}
              >
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={salvandoEdicao}>
                {salvandoEdicao ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Footer />
    </div>
  );
}

export default RegistroDinheiro;
