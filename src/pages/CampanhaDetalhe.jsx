import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { SeloUrgencia } from "../components/Urgencia";
import { AlertBox, Badge, ConfirmDialog, Modal } from "../components/UIComponents";
import { PageLoader } from "../components/Loading";
import { SelectBusca } from "../components/SelectBusca";
import { CampoDinheiro } from "../components/CampoDinheiro";
import { PuxarGastosCampanha } from "../components/PuxarGastosCampanha";
import { useAuth } from "../contexts/AuthContext";
import { pode } from "../utils/perfis";
import { rotuloMaquina } from "../utils/maquinas";
import { reais, dataBr, STATUS_CAMPANHA } from "../utils/campanhas";
import { hojeBrasilia } from "../utils/dataBrasilia";

const FONTE_RECEITA = {
  VENDPAGO: "VendPago",
  BLYNK: "Blynk",
  MOVIMENTACOES: "Movimentações",
  MANUAL: "Digitada",
};
const STATUS_TAREFA = {
  PENDENTE: "Esperando aceite",
  ACEITA: "Aceita",
  FEITA: "Feita",
  RECUSADA: "Recusada",
  CANCELADA: "Cancelada",
};

function Cartao({ titulo, valor, cor = "text-gray-900", detalhe }) {
  return (
    <div className="card py-4">
      <p className="text-sm text-gray-500">{titulo}</p>
      <p className={`text-2xl font-bold ${cor}`}>{valor}</p>
      {detalhe && <p className="mt-1 text-xs text-gray-500">{detalhe}</p>}
    </div>
  );
}

// Bloco de um tipo de lançamento: título, subtotal, lista e formulário
function Bloco({ icone, titulo, subtotal, children, podeAdicionar, aoAdicionar, rotuloAdicionar = "+ Adicionar" }) {
  return (
    <section className="card mb-6">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-gray-800">
          {icone} {titulo}
        </h2>
        <div className="flex items-center gap-3">
          {subtotal !== undefined && <span className="font-semibold text-gray-700">{subtotal}</span>}
          {podeAdicionar && (
            <button type="button" className="btn-primary px-3 py-1 text-sm" onClick={aoAdicionar}>
              {rotuloAdicionar}
            </button>
          )}
        </div>
      </div>
      {children}
    </section>
  );
}

const Vazio = ({ texto }) => <p className="py-2 text-sm text-gray-500">{texto}</p>;

const BotoesItem = ({ aoEditar, aoRemover }) => (
  <div className="flex gap-3 whitespace-nowrap">
    {aoEditar && (
      <button type="button" className="text-sm font-medium text-blue-600 hover:text-blue-800" onClick={aoEditar}>
        Editar
      </button>
    )}
    {aoRemover && (
      <button type="button" className="text-sm font-medium text-red-600 hover:text-red-800" onClick={aoRemover}>
        Remover
      </button>
    )}
  </div>
);

const Rodape = ({ salvando, aoCancelar }) => (
  <div className="flex justify-end gap-2 sm:col-span-full">
    <button type="button" className="btn-secondary px-3 py-1 text-sm" onClick={aoCancelar}>
      Cancelar
    </button>
    <button type="submit" className="btn-primary px-3 py-1 text-sm" disabled={salvando}>
      {salvando ? "Salvando..." : "Salvar"}
    </button>
  </div>
);

const Campo = ({ rotulo, children, className = "" }) => (
  <div className={className}>
    <label className="mb-1 block text-xs font-medium text-gray-600">{rotulo}</label>
    {children}
  </div>
);

export function CampanhaDetalhe() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { usuario, isAdmin } = useAuth();
  const [campanha, setCampanha] = useState(null);
  const [opcoes, setOpcoes] = useState({ usuarios: [], veiculos: [], maquinas: [], lojas: [], compras: [] });
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [editando, setEditando] = useState(null); // { tipo, id|null, dados }
  const [abastecimentos, setAbastecimentos] = useState([]);
  const [sugestao, setSugestao] = useState(null);
  const [confirmar, setConfirmar] = useState(null); // { titulo, mensagem, acao }
  const [aba, setAba] = useState("compras");
  const [finalizando, setFinalizando] = useState(null); // { data }
  const [puxandoGastos, setPuxandoGastos] = useState(false);

  const admin = isAdmin();
  const podeLancar = pode(usuario, "campanhas.lancar", admin);
  const podeEditar = pode(usuario, "campanhas.editar", admin);
  const podeExcluir = pode(usuario, "campanhas.excluir", admin);

  const carregar = useCallback(
    () =>
      api
        .get(`/campanhas/${id}`)
        .then((r) => setCampanha(r.data))
        .catch((err) => setError(err.response?.data?.error || "Erro ao carregar a campanha.")),
    [id],
  );

  useEffect(() => {
    carregar();
    api
      .get("/campanhas/opcoes")
      .then((r) => setOpcoes(r.data))
      .catch(() => {});
  }, [carregar]);

  const abrir = (tipo, item = null, dados = {}) => {
    setSugestao(null);
    setAbastecimentos([]);
    setEditando({ tipo, id: item?.id || null, dados });
    if (tipo === "veiculos" && dados.veiculoId) buscarAbastecimentos(dados.veiculoId);
  };
  const fechar = () => setEditando(null);
  const mudar = (campo, valor) => setEditando((e) => ({ ...e, dados: { ...e.dados, [campo]: valor } }));

  const buscarAbastecimentos = (veiculoId) => {
    setAbastecimentos([]);
    if (!veiculoId) return;
    api
      .get(`/campanhas/${id}/veiculos/abastecimentos`, { params: { veiculoId } })
      .then((r) => setAbastecimentos(r.data))
      .catch(() => {});
  };

  // Escolheu a pessoa: puxa as horas do ponto e o custo/hora do salário
  const escolherPessoa = (usuarioId) => {
    mudar("usuarioId", usuarioId);
    setSugestao(null);
    if (!usuarioId) return;
    api
      .get(`/campanhas/${id}/pessoas/sugestao`, { params: { usuarioId } })
      .then((r) => {
        setSugestao(r.data);
        setEditando((e) => ({
          ...e,
          dados: {
            ...e.dados,
            horas: String(r.data.horas),
            custoHora: String(r.data.custoHora),
            origemHoras: "PONTO",
            ...(r.data.valorDiaria ? { valorDiaria: String(r.data.valorDiaria) } : {}),
          },
        }));
      })
      .catch(() => {});
  };

  const salvarItem = async (ev) => {
    ev.preventDefault();
    if (!editando) return;
    setSalvando(true);
    try {
      let r;
      if (editando.tipo === "tarefa") {
        const d = editando.dados;
        await api.post("/tarefas", {
          titulo: d.titulo,
          descricao: d.descricao || "",
          data: d.data,
          responsaveisIds: d.pessoaId ? [d.pessoaId] : [],
          campanhaId: id,
        });
        r = await api.get(`/campanhas/${id}`);
      } else {
        const base = `/campanhas/${id}/${editando.tipo}`;
        r = editando.id ? await api.put(`${base}/${editando.id}`, editando.dados) : await api.post(base, editando.dados);
      }
      setCampanha(r.data);
      setEditando(null);
      setError("");
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  };

  const remover = (tipo, item, nome) =>
    setConfirmar({
      titulo: "Remover da campanha",
      mensagem: `Remover ${nome} desta campanha?`,
      acao: async () => {
        try {
          const r = await api.delete(`/campanhas/${id}/${tipo}/${item.id}`);
          setCampanha(r.data);
        } catch (err) {
          setError(err.response?.data?.error || "Erro ao remover.");
        }
      },
    });

  // Produtos acabaram (fim indeterminado): conclui com o fim hoje
  const concluirCampanha = () => setFinalizando({ data: hojeBrasilia() });

  // Finalizar quando quiser: status Concluída e o fim no dia escolhido
  const finalizar = async (ev) => {
    ev.preventDefault();
    setSalvando(true);
    try {
      const r = await api.put(`/campanhas/${id}`, { status: "CONCLUIDA", dataFim: finalizando.data });
      setCampanha(r.data);
      setFinalizando(null);
      setAviso("Campanha finalizada.");
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao finalizar.");
    } finally {
      setSalvando(false);
    }
  };

  // Puxou gastos do sistema: um por um para a campanha
  const puxarGastos = async (novos) => {
    setPuxandoGastos(false);
    let ultimo = null;
    for (const g of novos) {
      try {
        ultimo = await api.post(`/campanhas/${id}/custos`, g);
      } catch (err) {
        setError(err.response?.data?.error || "Erro ao puxar gasto.");
      }
    }
    if (ultimo) setCampanha(ultimo.data);
  };

  const excluirCampanha = () =>
    setConfirmar({
      titulo: "Excluir campanha",
      mensagem:
        "Excluir esta campanha? Os lançamentos dela (compras ligadas, pessoas, veículos, gastos e máquinas) também saem. As tarefas continuam na agenda, só deixam de estar ligadas. Não dá para desfazer.",
      acao: async () => {
        try {
          await api.delete(`/campanhas/${id}`);
          navigate("/campanhas");
        } catch (err) {
          setError(err.response?.data?.error || "Erro ao excluir.");
        }
      },
    });

  if (!campanha) return error ? <div className="p-8"><AlertBox type="error" message={error} /></div> : <PageLoader />;

  const { resultado } = campanha;
  const infoStatus = STATUS_CAMPANHA[campanha.status] || STATUS_CAMPANHA.PLANEJADA;
  const maquinaResultado = new Map((resultado.maquinas || []).map((m) => [m.id, m]));
  const veiculoResultado = new Map((resultado.veiculos || []).map((v) => [v.id, v]));
  const nomeLoja = (lojaId) => opcoes.lojas.find((l) => l.id === lojaId)?.nome;
  const form = (tipo) => editando?.tipo === tipo;
  const compras = resultado.compras;
  const ABAS = [
    { chave: "compras", rotulo: "📦 Compras", valor: compras ? `${compras.totais.saiu}/${compras.totais.comprado} saíram` : "—" },
    { chave: "maquinas", rotulo: "🎰 Máquinas", valor: reais(resultado.receita) },
    { chave: "pessoas", rotulo: "👥 Pessoas e diárias", valor: reais(resultado.custos.pessoas) },
    { chave: "veiculos", rotulo: "🚗 Veículos", valor: reais(resultado.custos.veiculos) },
    { chave: "custos", rotulo: "🧾 Outros gastos", valor: reais(resultado.custos.outros) },
    { chave: "tarefas", rotulo: "✅ Tarefas", valor: String(campanha.tarefas.length) },
  ];
  const trocarAba = (chave) => (setAba(chave), setEditando(null));
  const d = editando?.dados || {};

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <Link to="/campanhas" className="text-sm text-blue-600 hover:underline">
          ← Campanhas
        </Link>
        <div className="mb-6 mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">🎪 {campanha.nome}</h1>
            <p className="mt-1 text-gray-600">
              {dataBr(campanha.dataInicio)} {campanha.dataFim ? `a ${dataBr(campanha.dataFim)}` : "até acabarem os produtos"} ·{" "}
              <Badge variant={infoStatus.variant}>{infoStatus.label}</Badge>
              {campanha.responsaveis?.length > 0 && (
                <> · {campanha.responsaveis.length > 1 ? "Responsáveis" : "Responsável"}: {campanha.responsaveis.map((r) => r.nome).join(" e ")}</>
              )}
            </p>
            {(campanha.shoppings?.length > 0 || campanha.lojas?.length > 0) && (
              <div className="mt-2 flex flex-wrap gap-2">
                {campanha.shoppings.map((s) => (
                  <span key={s.id} className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700">🏬 {s.nome}</span>
                ))}
                {campanha.lojas.map((l) => (
                  <Link key={l.id} to={`/lojas/${l.id}`} className="rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700 hover:bg-gray-200">
                    {l.avulsa ? "🎮" : "🏪"} {l.nome}
                    {l.avulsa && <span className="ml-1 text-xs text-gray-500">(avulsa)</span>}
                  </Link>
                ))}
              </div>
            )}
            {campanha.descricao && <p className="mt-2 text-sm text-gray-700">{campanha.descricao}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link to={`/campanhas/${id}/relatorio`} className="btn-secondary">
              📊 Relatório
            </Link>
            {podeEditar && !["CONCLUIDA", "CANCELADA"].includes(campanha.status) && (
              <button type="button" className="btn-primary" onClick={() => setFinalizando({ data: hojeBrasilia() })}>
                🏁 Finalizar
              </button>
            )}
            {podeEditar && (
              <Link to={`/campanhas/${id}/editar`} className="btn-secondary">
                Editar
              </Link>
            )}
            {podeExcluir && (
              <button type="button" className="rounded-lg border border-red-300 px-4 py-2 text-red-600 hover:bg-red-50" onClick={excluirCampanha}>
                Excluir
              </button>
            )}
          </div>
        </div>

        {error && <AlertBox type="error" message={error} onClose={() => setError("")} />}
        {aviso && <AlertBox type="info" message={aviso} onClose={() => setAviso("")} />}

        {compras?.produtosAcabaram && campanha.status !== "CONCLUIDA" && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-amber-300 bg-amber-50 p-4">
            <p className="font-semibold text-amber-900">🔔 Os produtos da compra acabaram: todos já saíram nas máquinas da campanha.</p>
            {podeEditar && (
              <button type="button" className="btn-primary" onClick={concluirCampanha}>
                Concluir campanha
              </button>
            )}
          </div>
        )}

        <div className={`mb-6 grid grid-cols-1 gap-4 ${compras ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
          <Cartao titulo="Receita das máquinas" valor={reais(resultado.receita)} detalhe="No período de cada máquina na campanha" />
          <Cartao
            titulo="Custos"
            valor={reais(resultado.custos.total)}
            detalhe={`Pessoas ${reais(resultado.custos.pessoas)} · Veículos ${reais(resultado.custos.veiculos)} · Outros ${reais(resultado.custos.outros)} · Prêmios ${reais(resultado.custos.premios)}`}
          />
          <Cartao titulo={campanha.dataFim ? "Lucro" : "Lucro até hoje"} valor={reais(resultado.lucro)} cor={resultado.lucro >= 0 ? "text-green-700" : "text-red-600"} />
          {compras && (
            <Cartao
              titulo="Lucro se vender tudo"
              valor={compras.lucroSeVenderTudo === null ? "—" : reais(compras.lucroSeVenderTudo)}
              cor={compras.lucroSeVenderTudo === null ? "text-gray-400" : compras.lucroSeVenderTudo >= 0 ? "text-green-700" : "text-red-600"}
              detalhe={
                compras.lucroSeVenderTudo === null
                  ? "Aparece quando o primeiro prêmio sair"
                  : compras.totais.falta > 0
                    ? `Estimativa: faltam ${compras.totais.falta} prêmio(s), rendendo em média ${reais(compras.receitaPorPremio)} cada`
                    : "Todos os prêmios da compra já saíram"
              }
            />
          )}
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {ABAS.map((a) => (
            <button
              key={a.chave}
              type="button"
              onClick={() => trocarAba(a.chave)}
              className={`rounded-xl border px-3 py-2 text-left text-sm transition ${
                aba === a.chave ? "border-primary bg-primary text-white shadow" : "border-gray-200 bg-white text-gray-700 hover:border-primary/50"
              }`}
            >
              <span className="block font-semibold">{a.rotulo}</span>
              <span className={`block text-xs ${aba === a.chave ? "text-white/80" : "text-gray-500"}`}>{a.valor}</span>
            </button>
          ))}
        </div>

        {/* Compras (parâmetro: comprado / saiu / falta) */}
        {aba === "compras" && (
        <Bloco
          icone="📦"
          titulo="Compras da campanha"
          subtotal={compras ? `${reais(compras.totais.valor)} comprados` : undefined}
          podeAdicionar={podeLancar && !form("compras")}
          rotuloAdicionar="+ Ligar compra"
          aoAdicionar={() => abrir("compras", null, { compraId: "", observacao: "" })}
        >
          <p className="mb-3 text-xs text-gray-500">
            A compra é o parâmetro da campanha: mostra quanto foi comprado de cada prêmio, quanto já saiu nas máquinas da campanha e quanto falta. O
            custo da campanha continua sendo só o que saiu (não conta duas vezes).
          </p>
          {form("compras") && (
            <form onSubmit={salvarItem} className="mb-4 grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-4">
              <Campo rotulo="Compra *" className="sm:col-span-full">
                <SelectBusca
                  opcoes={(opcoes.compras || [])
                    .filter((c) => !(compras?.lista || []).some((l) => l.compraId === c.id))
                    .map((c) => ({
                      valor: c.id,
                      rotulo: `${c.numeroPedido ? `Pedido ${c.numeroPedido}` : "Compra"} · ${dataBr(String(c.data || "").slice(0, 10))}${c.fornecedor ? ` · ${c.fornecedor}` : ""}`,
                      detalhe: c.resumo,
                    }))}
                  valor={d.compraId}
                  aoMudar={(v) => mudar("compraId", v)}
                  placeholder="Buscar compra (pedido, fornecedor, prêmio)..."
                  required
                />
              </Campo>
              <Campo rotulo="Observação" className="sm:col-span-full">
                <input className="input-field" value={d.observacao || ""} onChange={(e) => mudar("observacao", e.target.value)} />
              </Campo>
              <Rodape salvando={salvando} aoCancelar={fechar} />
            </form>
          )}
          {!compras ? (
            <Vazio texto="Nenhuma compra ligada. Ligue a compra dos prêmios da campanha para acompanhar quanto já saiu e quanto falta." />
          ) : (
            <>
              <div className="mb-3 flex flex-wrap gap-2">
                {compras.lista.map((c) => (
                  <span key={c.id} className="inline-flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-700">
                    🛒 {c.numeroPedido ? `Pedido ${c.numeroPedido}` : "Compra"}
                    {c.dataCompra ? ` · ${dataBr(c.dataCompra)}` : ""}
                    {c.fornecedor ? ` · ${c.fornecedor}` : ""}
                    {podeLancar && (
                      <button type="button" className="text-gray-500 hover:text-red-600" onClick={() => remover("compras", c, "esta compra")} title="Remover">
                        ✕
                      </button>
                    )}
                  </span>
                ))}
              </div>
              <div className="mb-3">
                <div className="mb-1 flex justify-between text-sm">
                  <span className="font-semibold text-gray-700">
                    Saíram {compras.totais.saiu} de {compras.totais.comprado} ({compras.totais.percentualSaiu}%)
                  </span>
                  <span className="text-gray-600">Faltam {compras.totais.falta} · {reais(compras.totais.valorFalta)}</span>
                </div>
                <div className="h-3 w-full overflow-hidden rounded-full bg-gray-200">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${compras.totais.percentualSaiu}%` }} />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500">
                      <th className="py-1 pr-3">Prêmio</th>
                      <th className="py-1 pr-3">Comprado</th>
                      <th className="py-1 pr-3">Saiu</th>
                      <th className="py-1 pr-3">Falta</th>
                      <th className="py-1 pr-3">Custo un.</th>
                      <th className="py-1 pr-3">Valor que falta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {compras.itens.map((i) => (
                      <tr key={i.produtoId} className="border-t">
                        <td className="py-2 pr-3 font-medium">{i.nome}</td>
                        <td className="py-2 pr-3">{i.comprado}</td>
                        <td className="py-2 pr-3">
                          {i.saiu} <span className="text-xs text-gray-500">({i.percentualSaiu}%)</span>
                        </td>
                        <td className={`py-2 pr-3 ${i.falta === 0 ? "font-semibold text-green-700" : ""}`}>{i.falta === 0 ? "Acabou" : i.falta}</td>
                        <td className="py-2 pr-3">{reais(i.custoUnitario)}</td>
                        <td className="py-2 pr-3">{reais(i.valorFalta)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-gray-500">“Saiu” conta os prêmios que saíram nas máquinas da campanha a partir do início dela.</p>
            </>
          )}
        </Bloco>
        )}

        {/* Pessoas */}
        {aba === "pessoas" && (
        <Bloco
          icone="👥"
          titulo="Pessoas, horas e diárias"
          subtotal={reais(resultado.custos.pessoas)}
          podeAdicionar={podeLancar && !form("pessoas")}
          aoAdicionar={() =>
            abrir("pessoas", null, { externo: false, usuarioId: "", nomeExterno: "", forma: "DIARIA", horas: "", custoHora: "", dias: "", valorDiaria: "", origemHoras: "MANUAL" })
          }
        >
          {form("pessoas") && (
            <form onSubmit={salvarItem} className="mb-4 grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-4">
              <div className="flex flex-wrap gap-4 text-sm sm:col-span-full">
                <span className="font-medium text-gray-600">Quem:</span>
                <label className="flex items-center gap-1">
                  <input type="radio" checked={!d.externo} onChange={() => mudar("externo", false)} /> Da equipe
                </label>
                <label className="flex items-center gap-1">
                  <input type="radio" checked={Boolean(d.externo)} onChange={() => (mudar("externo", true), mudar("usuarioId", ""))} /> De fora (terceiro
                  contratado)
                </label>
                <span className="ml-4 font-medium text-gray-600">Paga por:</span>
                <label className="flex items-center gap-1">
                  <input type="radio" checked={d.forma === "DIARIA"} onChange={() => mudar("forma", "DIARIA")} /> Diária
                </label>
                <label className="flex items-center gap-1">
                  <input type="radio" checked={d.forma !== "DIARIA"} onChange={() => mudar("forma", "HORA")} /> Hora
                </label>
              </div>
              <Campo rotulo="Pessoa *" className="sm:col-span-2">
                {d.externo ? (
                  <input
                    className="input-field"
                    value={d.nomeExterno || ""}
                    onChange={(e) => mudar("nomeExterno", e.target.value)}
                    placeholder="Nome de quem é de fora"
                    maxLength={120}
                    required
                  />
                ) : (
                  <SelectBusca
                    opcoes={opcoes.usuarios.map((u) => ({ valor: u.id, rotulo: u.nome }))}
                    valor={d.usuarioId}
                    aoMudar={escolherPessoa}
                    placeholder="Escolher pessoa..."
                    required
                  />
                )}
              </Campo>
              {d.forma === "DIARIA" ? (
                <>
                  <Campo rotulo="Dias *">
                    <input type="number" step="0.5" min="0" className="input-field" value={d.dias} onChange={(e) => mudar("dias", e.target.value)} required />
                  </Campo>
                  <Campo rotulo="Valor da diária *">
                    <CampoDinheiro value={d.valorDiaria} aoMudar={(v) => mudar("valorDiaria", v)} required />
                  </Campo>
                  <p className="text-xs text-gray-600 sm:col-span-full">
                    Total: <b>{reais(Number(String(d.dias || 0).replace(",", ".")) * Number(d.valorDiaria || 0))}</b>
                    {!d.externo && sugestao && (sugestao.valorDiaria ? ` · Diária do cadastro: ${reais(sugestao.valorDiaria)}.` : " · Sem diária no cadastro: digite o valor.")}
                  </p>
                </>
              ) : (
                <>
              <Campo rotulo="Horas *">
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  className="input-field"
                  value={d.horas}
                  onChange={(e) => (mudar("horas", e.target.value), mudar("origemHoras", "MANUAL"))}
                  required
                />
              </Campo>
              <Campo rotulo="Custo por hora *">
                <CampoDinheiro value={d.custoHora} aoMudar={(v) => mudar("custoHora", v)} required />
              </Campo>
              {sugestao && !d.externo && (
                <p className="text-xs text-gray-600 sm:col-span-full">
                  Do ponto: {sugestao.horas} h em {sugestao.diasComPonto} dia(s) da campanha.{" "}
                  {sugestao.temSalario ? `Custo/hora do salário: ${reais(sugestao.custoHora)}.` : "Sem salário no cadastro: digite o custo por hora."} Dá para mudar os dois.
                </p>
              )}
                </>
              )}
              <Campo rotulo="Observação" className="sm:col-span-full">
                <input className="input-field" value={d.observacao || ""} onChange={(e) => mudar("observacao", e.target.value)} />
              </Campo>
              <Rodape salvando={salvando} aoCancelar={fechar} />
            </form>
          )}
          {campanha.pessoas.length === 0 ? (
            <Vazio texto="Ninguém lançado ainda." />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500">
                    <th className="py-1 pr-3">Pessoa</th>
                    <th className="py-1 pr-3">Quanto</th>
                    <th className="py-1 pr-3">Valor</th>
                    <th className="py-1 pr-3">Total</th>
                    <th className="py-1 pr-3" />
                  </tr>
                </thead>
                <tbody>
                  {campanha.pessoas.map((p) => (
                    <tr key={p.id} className="border-t">
                      <td className="py-2 pr-3">
                        {p.usuario?.nome || p.nomeExterno || "—"}
                        {!p.usuarioId && <span className="ml-1 rounded bg-gray-100 px-1.5 text-xs text-gray-600">terceiro</span>}
                        {p.observacao && <span className="block text-xs text-gray-500">{p.observacao}</span>}
                      </td>
                      <td className="py-2 pr-3">
                        {p.forma === "DIARIA" ? (
                          <>{Number(p.dias).toLocaleString("pt-BR")} diária(s)</>
                        ) : (
                          <>
                            {Number(p.horas).toLocaleString("pt-BR")} h{" "}
                            <span className="text-xs text-gray-500">({p.origemHoras === "PONTO" ? "do ponto" : "digitadas"})</span>
                          </>
                        )}
                      </td>
                      <td className="py-2 pr-3">{p.forma === "DIARIA" ? `${reais(p.valorDiaria)}/dia` : `${reais(p.custoHora)}/h`}</td>
                      <td className="py-2 pr-3 font-semibold">{reais(p.custoTotal)}</td>
                      <td className="py-2">
                        {podeLancar && (
                          <BotoesItem
                            aoEditar={() =>
                              abrir("pessoas", p, {
                                externo: !p.usuarioId,
                                usuarioId: p.usuarioId || "",
                                nomeExterno: p.nomeExterno || "",
                                forma: p.forma || "HORA",
                                dias: String(p.dias ?? ""),
                                valorDiaria: String(p.valorDiaria ?? ""),
                                horas: String(p.horas),
                                custoHora: String(p.custoHora),
                                origemHoras: p.origemHoras,
                                observacao: p.observacao || "",
                              })
                            }
                            aoRemover={() => remover("pessoas", p, p.usuario?.nome || p.nomeExterno || "esta pessoa")}
                          />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Bloco>
        )}

        {/* Veículos */}
        {aba === "veiculos" && (
        <Bloco
          icone="🚗"
          titulo="Veículos e combustível"
          subtotal={reais(resultado.custos.veiculos)}
          podeAdicionar={podeLancar && !form("veiculos")}
          aoAdicionar={() => abrir("veiculos", null, { veiculoId: "", kmInicial: "", kmFinal: "", valorCombustivel: "", gastoVariavelIds: [] })}
        >
          {form("veiculos") && (
            <form onSubmit={salvarItem} className="mb-4 grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-4">
              <Campo rotulo="Veículo *" className="sm:col-span-2">
                <SelectBusca
                  opcoes={opcoes.veiculos.map((v) => ({ valor: v.id, rotulo: `${v.emoji || ""} ${v.nome}`.trim(), detalhe: v.placa || v.modelo || "" }))}
                  valor={d.veiculoId}
                  aoMudar={(v) => (mudar("veiculoId", v), mudar("gastoVariavelIds", []), buscarAbastecimentos(v))}
                  placeholder="Escolher veículo..."
                  required
                />
              </Campo>
              <Campo rotulo="Km inicial">
                <input type="number" min="0" className="input-field" value={d.kmInicial ?? ""} onChange={(e) => mudar("kmInicial", e.target.value)} />
              </Campo>
              <Campo rotulo="Km final">
                <input type="number" min="0" className="input-field" value={d.kmFinal ?? ""} onChange={(e) => mudar("kmFinal", e.target.value)} />
              </Campo>
              {d.veiculoId && (
                <div className="sm:col-span-full">
                  <p className="mb-1 text-xs font-medium text-gray-600">Abastecimentos do veículo no período da campanha (marque os da campanha)</p>
                  {abastecimentos.length === 0 ? (
                    <p className="text-xs text-gray-500">Nenhum abastecimento lançado nos gastos variáveis neste período.</p>
                  ) : (
                    <div className="space-y-1">
                      {abastecimentos.map((g) => (
                        <label key={g.id} className="flex items-center gap-2 text-sm">
                          <input
                            type="checkbox"
                            checked={(d.gastoVariavelIds || []).includes(g.id)}
                            onChange={(e) =>
                              mudar(
                                "gastoVariavelIds",
                                e.target.checked ? [...(d.gastoVariavelIds || []), g.id] : (d.gastoVariavelIds || []).filter((x) => x !== g.id),
                              )
                            }
                          />
                          {new Date(g.data).toLocaleDateString("pt-BR")} · {g.nome} · <strong>{reais(g.valor)}</strong>
                          {g.loja && <span className="text-xs text-gray-500">({g.loja})</span>}
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              )}
              <Campo rotulo="Outro combustível (digitado)">
                <CampoDinheiro value={d.valorCombustivel} aoMudar={(v) => mudar("valorCombustivel", v)} />
              </Campo>
              <Campo rotulo="Observação" className="sm:col-span-3">
                <input className="input-field" value={d.observacao || ""} onChange={(e) => mudar("observacao", e.target.value)} />
              </Campo>
              <Rodape salvando={salvando} aoCancelar={fechar} />
            </form>
          )}
          {campanha.veiculos.length === 0 ? (
            <Vazio texto="Nenhum veículo lançado." />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500">
                    <th className="py-1 pr-3">Veículo</th>
                    <th className="py-1 pr-3">Km</th>
                    <th className="py-1 pr-3">Abastecimentos</th>
                    <th className="py-1 pr-3">Digitado</th>
                    <th className="py-1 pr-3">Total</th>
                    <th className="py-1 pr-3" />
                  </tr>
                </thead>
                <tbody>
                  {campanha.veiculos.map((v) => {
                    const calc = veiculoResultado.get(v.id) || {};
                    return (
                      <tr key={v.id} className="border-t">
                        <td className="py-2 pr-3">
                          {v.veiculo?.emoji} {v.veiculo?.nome || "—"}
                          {v.observacao && <span className="block text-xs text-gray-500">{v.observacao}</span>}
                        </td>
                        <td className="py-2 pr-3">
                          {v.kmInicial ?? "—"} → {v.kmFinal ?? "—"}
                          {calc.kmRodado !== null && calc.kmRodado !== undefined && <span className="block text-xs text-gray-500">{calc.kmRodado} km rodados</span>}
                        </td>
                        <td className="py-2 pr-3">
                          {reais(calc.abastecimentos)} <span className="text-xs text-gray-500">({(v.gastoVariavelIds || []).length})</span>
                        </td>
                        <td className="py-2 pr-3">{reais(v.valorCombustivel)}</td>
                        <td className="py-2 pr-3 font-semibold">{reais(calc.total)}</td>
                        <td className="py-2">
                          {podeLancar && (
                            <BotoesItem
                              aoEditar={() =>
                                abrir("veiculos", v, {
                                  veiculoId: v.veiculoId,
                                  kmInicial: v.kmInicial ?? "",
                                  kmFinal: v.kmFinal ?? "",
                                  valorCombustivel: String(v.valorCombustivel ?? ""),
                                  gastoVariavelIds: v.gastoVariavelIds || [],
                                  observacao: v.observacao || "",
                                })
                              }
                              aoRemover={() => remover("veiculos", v, v.veiculo?.nome || "este veículo")}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Bloco>
        )}

        {/* Outros gastos */}
        {aba === "custos" && (
        <Bloco
          icone="🧾"
          titulo="Outros gastos"
          subtotal={reais(resultado.custos.outros)}
          podeAdicionar={podeLancar && !form("custos")}
          rotuloAdicionar="+ Novo gasto"
          aoAdicionar={() => abrir("custos", null, { categoria: "", descricao: "", valor: "", data: "" })}
        >
          {podeLancar && (
            <button type="button" className="btn-secondary mb-3 px-3 py-1 text-sm" onClick={() => setPuxandoGastos(true)}>
              📥 Puxar do sistema (gastos variáveis e contas a pagar)
            </button>
          )}
          {form("custos") && (
            <form onSubmit={salvarItem} className="mb-4 grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-4">
              <Campo rotulo="Gasto *">
                <input className="input-field" value={d.categoria} onChange={(e) => mudar("categoria", e.target.value)} placeholder="Ex.: Adesivos" required />
              </Campo>
              <Campo rotulo="Descrição">
                <input className="input-field" value={d.descricao || ""} onChange={(e) => mudar("descricao", e.target.value)} />
              </Campo>
              <Campo rotulo="Valor *">
                <CampoDinheiro value={d.valor} aoMudar={(v) => mudar("valor", v)} required />
              </Campo>
              <Campo rotulo="Dia">
                <input type="date" className="input-field" value={d.data || ""} onChange={(e) => mudar("data", e.target.value)} />
              </Campo>
              <Rodape salvando={salvando} aoCancelar={fechar} />
            </form>
          )}
          {campanha.custos.length === 0 ? (
            <Vazio texto="Nenhum outro gasto lançado." />
          ) : (
            <table className="min-w-full text-sm">
              <tbody>
                {campanha.custos.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="py-2 pr-3 font-medium">
                      {c.categoria}
                      {c.origemId && <span className="ml-1 rounded bg-sky-100 px-1.5 text-xs text-sky-800">do sistema</span>}
                    </td>
                    <td className="py-2 pr-3 text-gray-600">{c.descricao || ""}</td>
                    <td className="py-2 pr-3 text-gray-600">{c.data ? dataBr(c.data) : ""}</td>
                    <td className="py-2 pr-3 font-semibold">{reais(c.valor)}</td>
                    <td className="py-2">
                      {podeLancar && (
                        <BotoesItem
                          aoEditar={() =>
                            abrir("custos", c, { categoria: c.categoria, descricao: c.descricao || "", valor: String(c.valor), data: c.data || "" })
                          }
                          aoRemover={() => remover("custos", c, `"${c.categoria}"`)}
                        />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Bloco>
        )}

        {/* Máquinas */}
        {aba === "maquinas" && (
        <Bloco
          icone="🎰"
          titulo="Máquinas da campanha"
          subtotal={`Receita ${reais(resultado.receita)} · Prêmios ${reais(resultado.custos.premios)}`}
          podeAdicionar={podeLancar && !form("maquinas")}
          aoAdicionar={() => abrir("maquinas", null, { maquinaId: "", dataInicio: "", dataFim: "", receitaManual: "" })}
        >
          <p className="mb-3 text-xs text-gray-500">
            A máquina continua na loja dela. A receita vem da telemetria (VendPago ou Blynk) dia a dia; sem telemetria, das movimentações coletadas no
            período. O custo dos prêmios que saíram no período entra nos custos.
          </p>
          {form("maquinas") && (
            <form onSubmit={salvarItem} className="mb-4 grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-4">
              <Campo rotulo="Máquina *" className="sm:col-span-full">
                <SelectBusca
                  opcoes={opcoes.maquinas.map((m) => ({ valor: m.id, rotulo: rotuloMaquina(m), detalhe: nomeLoja(m.lojaId) || "Depósito Principal" }))}
                  valor={d.maquinaId}
                  aoMudar={(v) => mudar("maquinaId", v)}
                  placeholder="Escolher máquina..."
                  required
                />
              </Campo>
              <Campo rotulo="Entrou no dia (opcional)">
                <input
                  type="date"
                  className="input-field"
                  min={campanha.dataInicio}
                  max={campanha.dataFim || undefined}
                  value={d.dataInicio || ""}
                  onChange={(e) => mudar("dataInicio", e.target.value)}
                />
              </Campo>
              <Campo rotulo="Saiu no dia (opcional)">
                <input
                  type="date"
                  className="input-field"
                  min={campanha.dataInicio}
                  max={campanha.dataFim || undefined}
                  value={d.dataFim || ""}
                  onChange={(e) => mudar("dataFim", e.target.value)}
                />
              </Campo>
              <Campo rotulo="Receita digitada (vale no lugar do cálculo)" className="sm:col-span-2">
                <CampoDinheiro value={d.receitaManual} aoMudar={(v) => mudar("receitaManual", v)} placeholder="Vazio = calculada" />
              </Campo>
              <Rodape salvando={salvando} aoCancelar={fechar} />
            </form>
          )}
          {campanha.maquinas.length === 0 ? (
            <Vazio texto="Nenhuma máquina na campanha." />
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead>
                  <tr className="text-left text-gray-500">
                    <th className="py-1 pr-3">Máquina</th>
                    <th className="py-1 pr-3">Período</th>
                    <th className="py-1 pr-3">Receita</th>
                    <th className="py-1 pr-3">Prêmios</th>
                    <th className="py-1 pr-3" />
                  </tr>
                </thead>
                <tbody>
                  {campanha.maquinas.map((m) => {
                    const calc = maquinaResultado.get(m.id) || {};
                    return (
                      <tr key={m.id} className="border-t">
                        <td className="py-2 pr-3">
                          <Link to={`/maquinas/${m.maquinaId}`} className="font-medium text-primary hover:underline">
                            {rotuloMaquina(m.maquina)}
                          </Link>
                          <span className="block text-xs text-gray-500">
                            {m.maquina?.loja ? (
                              <>
                                {m.maquina.loja.tipo === "AVULSA" ? "🎮 Avulsa · " : "🏪 "}
                                {m.maquina.loja.nome}
                                {m.maquina.loja.shopping ? ` · 🏬 ${m.maquina.loja.shopping.nome}` : ""}
                              </>
                            ) : (
                              nomeLoja(m.maquina?.lojaId) || "Depósito Principal"
                            )}
                          </span>
                        </td>
                        <td className="py-2 pr-3">
                          {dataBr(calc.inicio)} a {dataBr(calc.fim)}
                        </td>
                        <td className="py-2 pr-3">
                          <span className="font-semibold">{reais(calc.receita)}</span>
                          <span className="block text-xs text-gray-500">
                            {FONTE_RECEITA[calc.fonte] || calc.fonte}
                            {calc.fonte === "MANUAL"
                              ? ` (calculada: ${reais(calc.receitaCalculada)} por ${FONTE_RECEITA[calc.fonteCalculada] || ""})`
                              : ` · ${calc.detalheCalculada || ""}`}
                          </span>
                        </td>
                        <td className="py-2 pr-3">
                          {calc.premiosQuantidade || 0} · {reais(calc.premiosCusto)}
                        </td>
                        <td className="py-2">
                          {podeLancar && (
                            <BotoesItem
                              aoEditar={() =>
                                abrir("maquinas", m, {
                                  maquinaId: m.maquinaId,
                                  dataInicio: m.dataInicio || "",
                                  dataFim: m.dataFim || "",
                                  receitaManual: m.receitaManual ?? "",
                                })
                              }
                              aoRemover={() => remover("maquinas", m, rotuloMaquina(m.maquina))}
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Bloco>
        )}

        {/* Tarefas */}
        {aba === "tarefas" && (
        <Bloco
          icone="✅"
          titulo="Tarefas da campanha"
          podeAdicionar={podeLancar && !form("tarefa")}
          rotuloAdicionar="+ Nova tarefa"
          aoAdicionar={() => abrir("tarefa", null, { titulo: "", descricao: "", data: campanha.dataInicio, pessoaId: "" })}
        >
          {form("tarefa") && (
            <form onSubmit={salvarItem} className="mb-4 grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-4">
              <Campo rotulo="O que fazer *" className="sm:col-span-2">
                <input className="input-field" value={d.titulo} onChange={(e) => mudar("titulo", e.target.value)} required maxLength={200} />
              </Campo>
              <Campo rotulo="Dia *">
                <input type="date" className="input-field" value={d.data} onChange={(e) => mudar("data", e.target.value)} required />
              </Campo>
              <Campo rotulo="Para quem">
                <SelectBusca
                  opcoes={opcoes.usuarios.map((u) => ({ valor: u.id, rotulo: u.nome }))}
                  valor={d.pessoaId}
                  aoMudar={(v) => mudar("pessoaId", v)}
                  opcaoVazia="Ninguém em especial"
                  placeholder="Escolher..."
                />
              </Campo>
              <Campo rotulo="Detalhes" className="sm:col-span-full">
                <input className="input-field" value={d.descricao} onChange={(e) => mudar("descricao", e.target.value)} />
              </Campo>
              <Rodape salvando={salvando} aoCancelar={fechar} />
            </form>
          )}
          {campanha.tarefas.length === 0 ? (
            <Vazio texto="Nenhuma tarefa ligada. As tarefas criadas aqui vão para a agenda da pessoa e para o Calendário." />
          ) : (
            <ul className="divide-y text-sm">
              {campanha.tarefas.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span>
                    <SeloUrgencia valor={t.urgencia} curto className="mr-1" />
                    <span className={t.status === "FEITA" ? "line-through text-gray-500" : "font-medium"}>{t.titulo}</span>
                    <span className="ml-2 text-xs text-gray-500">
                      {dataBr(t.data)}
                      {t.dataFim ? ` a ${dataBr(t.dataFim)}` : ""} · {t.responsavel?.nome || "Sem responsável"}
                    </span>
                  </span>
                  <span className="text-xs text-gray-600">{STATUS_TAREFA[t.status] || t.status}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-xs text-gray-500">
            Para aceitar, mover ou concluir, use a <Link to="/tarefas" className="text-blue-600 hover:underline">agenda</Link>.
          </p>
        </Bloco>
        )}

        {campanha.observacoes && (
          <section className="card mb-6">
            <h2 className="mb-1 text-lg font-semibold text-gray-800">📝 Observações</h2>
            <p className="whitespace-pre-line text-sm text-gray-700">{campanha.observacoes}</p>
          </section>
        )}
      </div>

      {finalizando && (
        <Modal isOpen onClose={() => !salvando && setFinalizando(null)} title="🏁 Finalizar campanha" size="sm">
          <form onSubmit={finalizar} className="space-y-4">
            <p className="text-sm text-gray-600">A campanha fica como Concluída e as contas vão até o dia escolhido. Dá para reabrir depois em Editar.</p>
            <label className="block text-sm font-semibold text-gray-700">
              Terminou no dia *
              <input
                type="date"
                className="input-field mt-1 w-full"
                min={campanha.dataInicio}
                value={finalizando.data}
                onChange={(e) => setFinalizando({ data: e.target.value })}
                required
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" className="btn-secondary" onClick={() => setFinalizando(null)} disabled={salvando}>
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={salvando}>
                {salvando ? "Finalizando..." : "Finalizar"}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {puxandoGastos && (
        <PuxarGastosCampanha params={{ campanhaId: id }} onFechar={() => setPuxandoGastos(false)} onEscolher={puxarGastos} />
      )}
      <ConfirmDialog
        isOpen={Boolean(confirmar)}
        onClose={() => setConfirmar(null)}
        onConfirm={async () => {
          const acao = confirmar?.acao;
          setConfirmar(null);
          if (acao) await acao();
        }}
        title={confirmar?.titulo || ""}
        message={confirmar?.mensagem || ""}
        confirmText="Sim"
        cancelText="Cancelar"
        type="danger"
      />
      <Footer />
    </div>
  );
}

export default CampanhaDetalhe;
