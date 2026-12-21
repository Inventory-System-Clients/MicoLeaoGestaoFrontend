import { useCallback, useEffect, useMemo, useState } from "react";
import { nomeProduto } from "../utils/produtos";
import { useNavigate } from "react-router-dom";
import api from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageLoader } from "../components/Loading";
import { AlertBox, Modal, PageHeader } from "../components/UIComponents";
import { SelectBusca } from "../components/SelectBusca";
import { confirmar } from "../utils/alerts";
import { pode } from "../utils/perfis";
import { rotuloMaquina } from "../utils/maquinas";

// Depósito Principal: tudo o que está guardado nele (máquinas sem loja,
// prêmios, insumos e peças) e a montagem de um produto a partir de outros
// (ex.: boneco + cápsula = 1 prêmio; o custo é a soma dos dois).

const ABAS = [
  { chave: "produtos", rotulo: "Prêmios / produtos", icone: "🎁" },
  { chave: "maquinas", rotulo: "Máquinas", icone: "🎰" },
  { chave: "insumos", rotulo: "Insumos", icone: "🧵" },
  { chave: "pecas", rotulo: "Peças", icone: "🔧" },
  { chave: "montagem", rotulo: "Montar produto", icone: "🧩" },
];

const STATUS_MAQUINA = {
  PARADA: "Parada",
  EM_MANUTENCAO: "Em manutenção",
  PRONTA_PARA_SAIDA: "Pronta para saída",
  EM_OPERACAO: "Em operação",
};

const reais = (v) =>
  v === null || v === undefined ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const numero = (v) => Number(v || 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const dataHora = (v) => (v ? new Date(v).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "");
const mensagemDeErro = (e, padrao) => e?.response?.data?.error || padrao;
const contem = (texto, busca) => String(texto || "").toLowerCase().includes(busca);

function Cartao({ icone, rotulo, valor, detalhe, ativo, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-xl border p-3 text-left transition ${ativo ? "border-primary bg-primary/10" : "border-gray-200 bg-white hover:border-primary/50"}`}
    >
      <p className="text-xs font-semibold text-gray-500">{icone} {rotulo}</p>
      <p className="text-2xl font-bold text-gray-900">{valor}</p>
      {detalhe && <p className="text-xs text-gray-500">{detalhe}</p>}
    </button>
  );
}

function Tabela({ colunas, linhas, vazio }) {
  if (!linhas.length) return <p className="py-6 text-center text-sm text-gray-500">{vazio}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs uppercase text-gray-500">
            {colunas.map((c) => (
              <th key={c.rotulo} className={`px-3 py-2 ${c.direita ? "text-right" : ""}`}>{c.rotulo}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha, i) => (
            <tr key={linha.id || linha.produtoId || i} className="border-b last:border-0 hover:bg-gray-50">
              {colunas.map((c) => (
                <td key={c.rotulo} className={`px-3 py-2 ${c.direita ? "text-right tabular-nums" : ""}`}>{c.valor(linha)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const TIPOS_ITEM = [
  { valor: "PRODUTO", rotulo: "🎁 Produto" },
  { valor: "INSUMO", rotulo: "🧵 Insumo" },
  { valor: "PECA", rotulo: "🔧 Peça" },
];
const itemVazio = () => ({ tipo: "PRODUTO", componenteId: "", quantidadePorUnidade: "1" });
const quantidadeDe = (valor) => Number(String(valor || "").replace(",", ".")) || 0;

// Janela: do que o produto montado é feito (produtos, insumos e peças)
function EditarComposicao({ inicial, produtos, insumos, pecas, onFechar, onSalvou }) {
  const [produtoId, setProdutoId] = useState(inicial?.produto?.id || "");
  const [itens, setItens] = useState(
    inicial?.itens?.length
      ? inicial.itens.map((i) => ({ tipo: i.tipo || "PRODUTO", componenteId: i.componenteId, quantidadePorUnidade: String(i.quantidadePorUnidade) }))
      : [itemVazio(), itemVazio()],
  );
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const opcoes = useMemo(
    () => ({
      PRODUTO: produtos.map((p) => ({ valor: p.id, rotulo: `${p.emoji || ""} ${nomeProduto(p)}`.trim(), detalhe: p.codigo || "", custo: p.custoUnitario })),
      INSUMO: insumos.map((i) => ({ valor: i.id, rotulo: i.nome, detalhe: `${Number(i.quantidadeEstoque || 0)} ${i.unidade || ""}`.trim(), custo: i.custoUnitarioUltimo, unidade: i.unidade })),
      PECA: pecas.map((p) => ({ valor: p.id, rotulo: p.nome, detalhe: `${p.codigo || ""} · ${p.quantidadeEstoque || 0} no depósito`, custo: p.custoUnitario, unidade: p.unidade })),
    }),
    [produtos, insumos, pecas],
  );
  const opcao = (item) => opcoes[item.tipo]?.find((o) => o.valor === item.componenteId);
  const custo = itens.reduce((s, i) => s + Number(opcao(i)?.custo || 0) * quantidadeDe(i.quantidadePorUnidade), 0);
  const mudar = (indice, campo, valor) => setItens((lista) => lista.map((item, i) => (i === indice ? { ...item, [campo]: valor } : item)));

  const salvar = async (evento) => {
    evento.preventDefault();
    setErro("");
    if (!produtoId) return setErro("Escolha o produto montado.");
    const validos = itens.filter((i) => i.componenteId);
    if (!validos.length) return setErro("Escolha o que vai dentro.");
    setSalvando(true);
    try {
      await api.put(`/deposito-principal/composicoes/${produtoId}`, { itens: validos });
      onSalvou();
    } catch (e) {
      setErro(mensagemDeErro(e, "Erro ao salvar."));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal isOpen onClose={() => !salvando && onFechar()} title="🧩 Produto montado" size="md">
      <form onSubmit={salvar} className="space-y-4">
        <div>
          <p className="mb-1 text-sm font-bold text-gray-700">Produto montado (o que sai pronto) *</p>
          {inicial ? (
            <p className="rounded-lg bg-gray-50 p-2 text-sm font-semibold">{inicial.produto.emoji} {nomeProduto(inicial.produto)}</p>
          ) : (
            <SelectBusca opcoes={opcoes.PRODUTO} valor={produtoId} aoMudar={(v) => setProdutoId(v || "")} placeholder="Buscar produto..." />
          )}
          <p className="mt-1 text-xs text-gray-500">Se ele ainda não existe, cadastre antes em Cadastros › Produtos.</p>
        </div>

        <div>
          <p className="mb-1 text-sm font-bold text-gray-700">O que vai dentro de 1 unidade *</p>
          <div className="space-y-2">
            {itens.map((item, i) => (
              <div key={i} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                <select
                  value={item.tipo}
                  onChange={(e) => setItens((lista) => lista.map((x, j) => (j === i ? { ...x, tipo: e.target.value, componenteId: "" } : x)))}
                  className="select-field w-32"
                  title="Tipo do item"
                >
                  {TIPOS_ITEM.map((t) => <option key={t.valor} value={t.valor}>{t.rotulo}</option>)}
                </select>
                <div className="min-w-0 flex-1">
                  <SelectBusca
                    opcoes={(opcoes[item.tipo] || []).filter((o) => item.tipo !== "PRODUTO" || o.valor !== produtoId)}
                    valor={item.componenteId}
                    aoMudar={(v) => mudar(i, "componenteId", v || "")}
                    placeholder={item.tipo === "INSUMO" ? "Buscar insumo..." : item.tipo === "PECA" ? "Buscar peça..." : "Buscar produto..."}
                  />
                </div>
                <input
                  type="number"
                  min={item.tipo === "INSUMO" ? "0.01" : "1"}
                  step={item.tipo === "INSUMO" ? "0.01" : "1"}
                  value={item.quantidadePorUnidade}
                  onChange={(e) => mudar(i, "quantidadePorUnidade", e.target.value)}
                  className="input-field w-20"
                  title="Quantidade"
                />
                <span className="w-8 text-xs text-gray-500">{opcao(item)?.unidade || (item.tipo === "PRODUTO" ? "un" : "")}</span>
                <button
                  type="button"
                  onClick={() => setItens((lista) => lista.filter((_, j) => j !== i))}
                  className="text-gray-400 hover:text-red-600"
                  aria-label="Tirar item"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setItens((lista) => [...lista, itemVazio()])}
            className="btn-secondary mt-2 text-sm"
          >
            + Adicionar item
          </button>
        </div>

        <p className="rounded-lg bg-violet-50 p-3 text-sm text-violet-900">
          Custo de 1 unidade montada: <b>{reais(custo)}</b> (soma dos custos dos itens; insumo pelo custo da última compra). Esse vira o custo do produto quando você montar.
        </p>

        {erro && <p className="text-sm text-rose-600">{erro}</p>}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={onFechar} disabled={salvando} className="btn-secondary">Cancelar</button>
          <button type="submit" disabled={salvando} className="btn-primary">{salvando ? "Salvando..." : "Salvar"}</button>
        </div>
      </form>
    </Modal>
  );
}

// Janela: montar N unidades
function Montar({ composicao, saldo, onFechar, onMontou }) {
  const [quantidade, setQuantidade] = useState("1");
  const [observacao, setObservacao] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const qtd = parseInt(quantidade, 10) || 0;
  const maximo = Math.min(
    ...composicao.itens.map((i) => Math.floor(saldo(i) / i.quantidadePorUnidade)),
  );

  const montar = async (evento) => {
    evento.preventDefault();
    setErro("");
    if (qtd < 1) return setErro("Informe quantas unidades vai montar.");
    setSalvando(true);
    try {
      await api.post("/deposito-principal/montagens", { produtoId: composicao.produto.id, quantidade: qtd, observacao });
      onMontou(`✅ Montado: ${qtd}x ${composicao.produto.nome}. Os itens saíram do estoque.`);
    } catch (e) {
      setErro(mensagemDeErro(e, "Erro ao montar."));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal isOpen onClose={() => !salvando && onFechar()} title={`🧩 Montar ${nomeProduto(composicao.produto)}`} size="md">
      <form onSubmit={montar} className="space-y-4">
        <label className="block text-sm font-bold text-gray-700">
          Quantas unidades? *
          <input type="number" min="1" step="1" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} className="input-field mt-1 w-full" />
          <span className="text-xs font-normal text-gray-500">Dá para montar até {Math.max(maximo, 0)} com o que tem no estoque.</span>
        </label>
        <div className="rounded-lg bg-gray-50 p-3 text-sm">
          <p className="mb-1 font-bold text-gray-700">Vai sair do estoque:</p>
          {composicao.itens.map((i) => {
            const precisa = Math.round(i.quantidadePorUnidade * qtd * 100) / 100;
            const tem = saldo(i);
            return (
              <p key={`${i.tipo}:${i.componenteId}`} className={tem < precisa ? "text-rose-700" : "text-gray-700"}>
                • {numero(precisa)} {i.componente.unidade || "un"} {i.componente.emoji} {i.componente.nome} <span className="text-xs">(tem {numero(tem)})</span>
              </p>
            );
          })}
          <p className="mt-2 text-gray-700">Entra: <b>{qtd}x {nomeProduto(composicao.produto)}</b> com custo de <b>{reais(composicao.custoUnitario)}</b> cada.</p>
        </div>
        <label className="block text-sm font-bold text-gray-700">
          Observação
          <input value={observacao} onChange={(e) => setObservacao(e.target.value)} placeholder="Opcional" className="input-field mt-1 w-full" />
        </label>
        {erro && <p className="text-sm text-rose-600">{erro}</p>}
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={onFechar} disabled={salvando} className="btn-secondary">Cancelar</button>
          <button type="submit" disabled={salvando} className="btn-primary">{salvando ? "Montando..." : `Montar (${qtd})`}</button>
        </div>
      </form>
    </Modal>
  );
}

export default function DepositoPrincipal() {
  const { usuario, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [dados, setDados] = useState(null);
  const [composicoes, setComposicoes] = useState([]);
  const [montagens, setMontagens] = useState([]);
  const [produtos, setProdutos] = useState([]);
  const [aba, setAba] = useState("produtos");
  const [busca, setBusca] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [editando, setEditando] = useState(null); // {} = novo; composição = editar
  const [montando, setMontando] = useState(null);

  const admin = ["ADMIN", "DESENVOLVEDOR"].includes(usuario?.role);
  const podeCompor = pode(usuario, "depositoPrincipal.composicao", admin || ["FUNCIONARIO_ESTOQUE", "FUNCIONARIO_CADASTRO"].includes(usuario?.role));
  const podeMontar = pode(usuario, "depositoPrincipal.montar", admin || ["FUNCIONARIO_ESTOQUE", "FUNCIONARIO_CADASTRO"].includes(usuario?.role));
  const podeExcluir = pode(usuario, "depositoPrincipal.excluirMontagem", admin || ["FUNCIONARIO_ESTOQUE", "FUNCIONARIO_CADASTRO"].includes(usuario?.role));

  const carregar = useCallback(
    () =>
      Promise.all([
        api.get("/deposito-principal/resumo"),
        api.get("/deposito-principal/composicoes"),
        api.get("/deposito-principal/montagens"),
        api.get("/produtos").catch(() => ({ data: [] })),
      ])
        .then(([resumo, comp, mont, prods]) => {
          setDados(resumo.data);
          setComposicoes(comp.data || []);
          setMontagens(mont.data || []);
          setProdutos((prods.data || []).filter((p) => p.ativo !== false));
        })
        .catch((e) => setErro(mensagemDeErro(e, "Erro ao carregar o Depósito Principal."))),
    [],
  );

  useEffect(() => {
    if (authLoading) return;
    carregar();
  }, [authLoading, carregar]);

  const estoquePorProduto = useMemo(() => new Map((dados?.produtos || []).map((p) => [p.produtoId, p.quantidade])), [dados]);
  const saldos = useMemo(() => {
    const mapa = new Map();
    for (const p of dados?.produtos || []) mapa.set(`PRODUTO:${p.produtoId}`, Number(p.quantidade || 0));
    for (const i of dados?.insumos || []) mapa.set(`INSUMO:${i.id}`, Number(i.quantidadeEstoque || 0));
    for (const p of dados?.pecas || []) mapa.set(`PECA:${p.id}`, Number(p.quantidadeEstoque || 0));
    return mapa;
  }, [dados]);
  const saldo = (item) => saldos.get(`${item.tipo || "PRODUTO"}:${item.componenteId}`) || 0;
  const b = busca.trim().toLowerCase();
  const verCusto = dados?.verCusto;

  const excluirMontagem = async (m) => {
    const ok = await confirmar({
      title: "Excluir esta montagem?",
      text: `Desfaz a montagem: ${m.quantidade}x ${m.produto?.nome || "produto"} saem do depósito e os itens usados voltam.`,
      confirmButtonText: "Excluir",
    });
    if (!ok) return;
    try {
      await api.delete(`/deposito-principal/montagens/${m.id}`);
      setAviso("Montagem desfeita: os itens voltaram para o Depósito Principal.");
      carregar();
    } catch (e) {
      setErro(mensagemDeErro(e, "Erro ao excluir montagem."));
    }
  };

  const excluirComposicao = async (c) => {
    const ok = await confirmar({
      title: "Excluir este produto montado?",
      text: `"${c.produto.nome}" deixa de ser montado com outros produtos. O estoque e as montagens já feitas não mudam.`,
      confirmButtonText: "Excluir",
    });
    if (!ok) return;
    try {
      await api.put(`/deposito-principal/composicoes/${c.produto.id}`, { itens: [] });
      carregar();
    } catch (e) {
      setErro(mensagemDeErro(e, "Erro ao excluir."));
    }
  };

  if (!dados && !erro) return <PageLoader />;
  const t = dados?.totais || {};

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />
      <div className="mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title="Depósito Principal"
          subtitle="Máquinas, prêmios, insumos e peças guardados no depósito, e montagem de produtos"
          icon="🏭"
          action={
            podeCompor && (
              <button type="button" className="btn-primary" onClick={() => { setAba("montagem"); setEditando({}); }}>
                🧩 Novo produto montado
              </button>
            )
          }
        />

        {erro && <AlertBox type="error" message={erro} onClose={() => setErro("")} />}
        {aviso && <AlertBox type="success" message={aviso} onClose={() => setAviso("")} />}

        {dados && (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <Cartao icone="🎁" rotulo="Prêmios" valor={numero(t.produtos)} detalhe={verCusto ? reais(t.valorProdutos) : "unidades"} ativo={aba === "produtos"} onClick={() => setAba("produtos")} />
              <Cartao icone="🎰" rotulo="Máquinas" valor={numero(t.maquinas)} detalhe="no depósito" ativo={aba === "maquinas"} onClick={() => setAba("maquinas")} />
              <Cartao icone="🧵" rotulo="Insumos" valor={numero(t.insumos)} detalhe={verCusto ? reais(t.valorInsumos) : "tipos"} ativo={aba === "insumos"} onClick={() => setAba("insumos")} />
              <Cartao icone="🔧" rotulo="Peças" valor={numero(t.pecas)} detalhe={verCusto ? reais(t.valorPecas) : "unidades"} ativo={aba === "pecas"} onClick={() => setAba("pecas")} />
              <Cartao icone="🧩" rotulo="Produtos montados" valor={numero(composicoes.length)} detalhe={`${montagens.length} montagem(ns)`} ativo={aba === "montagem"} onClick={() => setAba("montagem")} />
            </div>

            <div className="card space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                {ABAS.map((a) => (
                  <button
                    key={a.chave}
                    type="button"
                    onClick={() => setAba(a.chave)}
                    className={`rounded-full px-3 py-1 text-sm font-semibold ${aba === a.chave ? "bg-primary text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
                  >
                    {a.icone} {a.rotulo}
                  </button>
                ))}
                <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar..." className="input-field ml-auto w-full sm:w-56" />
              </div>

              {aba === "produtos" && (
                <Tabela
                  vazio="Nenhum prêmio no Depósito Principal."
                  linhas={dados.produtos.filter((p) => !b || contem(p.nome, b) || contem(p.codigo, b))}
                  colunas={[
                    { rotulo: "Prêmio", valor: (p) => <span>{p.emoji} <b>{p.nome}</b> <span className="text-xs text-gray-500">{p.codigo}</span></span> },
                    { rotulo: "Qtd.", direita: true, valor: (p) => <span className={p.estoqueMinimo && p.quantidade <= p.estoqueMinimo ? "font-bold text-rose-600" : ""}>{numero(p.quantidade)}</span> },
                    ...(verCusto
                      ? [
                          { rotulo: "Custo un.", direita: true, valor: (p) => reais(p.custoUnitario) },
                          { rotulo: "Total", direita: true, valor: (p) => reais(p.quantidade * (p.custoUnitario || 0)) },
                        ]
                      : []),
                  ]}
                />
              )}

              {aba === "maquinas" && (
                <Tabela
                  vazio="Nenhuma máquina no Depósito Principal."
                  linhas={dados.maquinas.filter((m) => !b || contem(m.codigo, b) || contem(m.nome, b) || contem(m.tipo, b))}
                  colunas={[
                    { rotulo: "Máquina", valor: (m) => <button type="button" className="font-semibold text-primary hover:underline" onClick={() => navigate(`/maquinas/${m.id}`)}>{rotuloMaquina(m)}</button> },
                    { rotulo: "Tipo", valor: (m) => m.tipo || "—" },
                    { rotulo: "Situação", valor: (m) => `${STATUS_MAQUINA[m.statusOperacao] || m.statusOperacao}${m.motivoParada ? ` · ${m.motivoParada}` : ""}` },
                  ]}
                />
              )}

              {aba === "insumos" && (
                <Tabela
                  vazio="Nenhum insumo cadastrado."
                  linhas={dados.insumos.filter((i) => !b || contem(i.nome, b))}
                  colunas={[
                    { rotulo: "Insumo", valor: (i) => <b>{i.nome}</b> },
                    { rotulo: "Qtd.", direita: true, valor: (i) => <span className={Number(i.estoqueMinimo) && Number(i.quantidadeEstoque) <= Number(i.estoqueMinimo) ? "font-bold text-rose-600" : ""}>{numero(i.quantidadeEstoque)} {i.unidade || ""}</span> },
                    ...(verCusto ? [{ rotulo: "Custo (última compra)", direita: true, valor: (i) => reais(i.custoUnitarioUltimo) }] : []),
                  ]}
                />
              )}

              {aba === "pecas" && (
                <Tabela
                  vazio="Nenhuma peça cadastrada."
                  linhas={dados.pecas.filter((p) => !b || contem(p.nome, b) || contem(p.codigo, b))}
                  colunas={[
                    { rotulo: "Peça", valor: (p) => <span><b>{p.nome}</b> <span className="text-xs text-gray-500">{p.codigo}</span></span> },
                    { rotulo: "No depósito", direita: true, valor: (p) => <span className={p.estoqueMinimo && p.quantidadeEstoque <= p.estoqueMinimo ? "font-bold text-rose-600" : ""}>{numero(p.quantidadeEstoque)} {p.unidade || ""}</span> },
                    { rotulo: "Quebradas", direita: true, valor: (p) => numero(p.quantidadeQuebrada) },
                    ...(verCusto ? [{ rotulo: "Custo un.", direita: true, valor: (p) => reais(p.custoUnitario) }] : []),
                  ]}
                />
              )}

              {aba === "montagem" && (
                <div className="space-y-5">
                  <p className="rounded-lg bg-violet-50 p-3 text-sm text-violet-900">
                    Junte produtos, insumos e peças para formar outro produto (ex.: boneco + cápsula = 1 prêmio). Diga uma vez do que ele é feito e use <b>Montar</b>: os itens saem do estoque, o produto montado entra no Depósito Principal, e o custo dele vira a soma dos custos dos itens.
                  </p>
                  {composicoes.length === 0 && <p className="text-center text-sm text-gray-500">Nenhum produto montado ainda. Use “🧩 Novo produto montado”.</p>}
                  <div className="grid gap-3 md:grid-cols-2">
                    {composicoes
                      .filter((c) => !b || contem(c.produto.nome, b) || c.itens.some((i) => contem(i.componente.nome, b)))
                      .map((c) => (
                        <div key={c.produto.id} className="rounded-xl border border-gray-200 bg-white p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-bold text-gray-900">{c.produto.emoji} {nomeProduto(c.produto)}</p>
                              <p className="text-xs text-gray-500">No depósito: {numero(estoquePorProduto.get(c.produto.id) || 0)}{verCusto ? ` · custo ${reais(c.custoUnitario)}` : ""}</p>
                            </div>
                            <div className="flex gap-1">
                              {podeMontar && <button type="button" className="btn-primary px-3 py-1 text-sm" onClick={() => setMontando(c)}>Montar</button>}
                              {podeCompor && <button type="button" className="btn-secondary px-2 py-1 text-sm" onClick={() => setEditando(c)} title="Editar">✏️</button>}
                              {podeCompor && <button type="button" className="btn-secondary px-2 py-1 text-sm text-rose-600" onClick={() => excluirComposicao(c)} title="Excluir">🗑️</button>}
                            </div>
                          </div>
                          <ul className="mt-2 space-y-0.5 text-sm text-gray-700">
                            {c.itens.map((i) => (
                              <li key={`${i.tipo}:${i.componenteId}`}>
                                • {numero(i.quantidadePorUnidade)} {i.componente.unidade || "un"} {i.componente.emoji} {i.componente.nome}{" "}
                                <span className="text-xs text-gray-500">({verCusto ? `${reais(i.componente.custoUnitario)} · ` : ""}tem {numero(saldo(i))})</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                  </div>

                  <div>
                    <p className="mb-2 font-bold text-gray-800">Montagens feitas</p>
                    <Tabela
                      vazio="Nenhuma montagem ainda."
                      linhas={montagens.filter((m) => !b || contem(m.produto?.nome, b))}
                      colunas={[
                        { rotulo: "Quando", valor: (m) => dataHora(m.created_at || m.createdAt) },
                        { rotulo: "Produto", valor: (m) => <b>{m.quantidade}x {m.produto?.emoji} {nomeProduto(m.produto)}</b> },
                        { rotulo: "Itens usados", valor: (m) => (m.itens || []).map((i) => `${numero(i.quantidade)} ${i.unidade || "un"} ${i.nome}`).join(", ") },
                        ...(verCusto ? [{ rotulo: "Custo un.", direita: true, valor: (m) => reais(m.custoUnitario) }] : []),
                        { rotulo: "Quem", valor: (m) => m.usuario?.nome || "—" },
                        {
                          rotulo: "",
                          valor: (m) =>
                            podeExcluir && (
                              <button type="button" className="text-sm font-semibold text-rose-600 hover:underline" onClick={() => excluirMontagem(m)}>
                                Excluir
                              </button>
                            ),
                        },
                      ]}
                    />
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {editando && (
        <EditarComposicao
          inicial={editando.produto ? editando : null}
          produtos={produtos}
          insumos={dados?.insumos || []}
          pecas={dados?.pecas || []}
          onFechar={() => setEditando(null)}
          onSalvou={() => {
            setEditando(null);
            setAviso("Produto montado salvo.");
            carregar();
          }}
        />
      )}
      {montando && (
        <Montar
          composicao={montando}
          saldo={saldo}
          onFechar={() => setMontando(null)}
          onMontou={(msg) => {
            setMontando(null);
            setAviso(msg);
            carregar();
          }}
        />
      )}
      <Footer />
    </div>
  );
}
