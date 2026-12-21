import { useEstadoTela } from "../utils/lembrarTela";
import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageHeader, Modal, AlertBox } from "../components/UIComponents";
import { PageLoader } from "../components/Loading";
import { SelectBusca } from "../components/SelectBusca";
import { SeletorPessoas } from "../components/SeletorPessoas";
import { CampoDinheiro } from "../components/CampoDinheiro";
import { Paginacao, usePaginacao } from "../components/Paginacao";
import { confirmar } from "../utils/alerts";
import { dataBr, dataHoraBr, reais, mensagemDeErro } from "../utils/tarefas";
import { rotuloMalote } from "../utils/malote";

// Malotes de dinheiro (Financeiro > Malotes). Cada malote é um lacre de uma
// loja, com dia e pessoas pra recolher e dia e pessoas pra contar. Quem foi
// escolhido vê o malote aqui, na agenda do dia e (admin) no calendário, e marca
// recolhido / contado. Os contados entram no Registrar Dinheiro da loja.

const STATUS = {
  AGUARDANDO_RECOLHIMENTO: { nome: "Para recolher", icone: "⏳", cor: "bg-amber-100 text-amber-800 border-amber-200", passo: 0 },
  RECOLHIDO: { nome: "Para contar", icone: "📦", cor: "bg-sky-100 text-sky-800 border-sky-200", passo: 1 },
  CONTADO: { nome: "Contado", icone: "🧮", cor: "bg-emerald-100 text-emerald-800 border-emerald-200", passo: 2 },
  NO_REGISTRO: { nome: "No registro", icone: "✅", cor: "bg-gray-100 text-gray-700 border-gray-200", passo: 3 },
};
const PASSOS = ["Cadastrado", "Recolhido", "Contado", "No registro"];

const hojeBrasilia = () => new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
const diaSemana = (data) =>
  data ? new Date(`${String(data).slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "") : "";

// "hoje", "amanhã", "atrasado"... pro dia de recolher/contar
const etiquetaDia = (data, feito) => {
  if (!data || feito) return null;
  const hoje = hojeBrasilia();
  if (data < hoje) return { texto: "Atrasado", cor: "bg-red-100 text-red-700" };
  if (data === hoje) return { texto: "Hoje", cor: "bg-orange-100 text-orange-700" };
  const amanha = new Date(Date.now() - 3 * 60 * 60 * 1000 + 86400000).toISOString().slice(0, 10);
  if (data === amanha) return { texto: "Amanhã", cor: "bg-blue-100 text-blue-700" };
  return null;
};

const rotuloGeradora = (m) => (m ? [m.codigo, m.nome].filter(Boolean).join(" · ") : "");

const FORM_VAZIO = {
  numerosLacre: [],
  lacreDigitando: "",
  numeroMalote: "",
  numerosMalote: {}, // vários lacres: { LACRE: "12" }
  lojaId: "",
  maquinaId: "",
  dataRecolhimento: hojeBrasilia(),
  recolhimentoIds: [],
  dataContagem: hojeBrasilia(),
  contagemIds: [],
  mesmasPessoas: false,
  observacao: "",
};

export function Malotes() {
  const [malotes, setMalotes] = useState([]);
  const [gestor, setGestor] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [opcoes, setOpcoes] = useState({ lojas: [], usuarios: [], maquinas: [] });

  // Filtros
  const [escopo, setEscopo] = useState("todos");
  const [filtroStatus, setFiltroStatus] = useEstadoTela("filtroStatus", "");
  const [filtroLoja, setFiltroLoja] = useEstadoTela("filtroLoja", "");
  const [busca, setBusca] = useEstadoTela("busca", "");

  // Modais
  const [form, setForm] = useState(null); // { ...FORM_VAZIO, id? }
  // Máquinas geradoras de receita da loja escolhida no cadastro
  const maquinasDaLoja = useMemo(
    () => (form?.lojaId ? opcoes.maquinas.filter((m) => m.lojaId === form.lojaId) : []),
    [form?.lojaId, opcoes.maquinas],
  );
  const [salvando, setSalvando] = useState(false);
  const [erroForm, setErroForm] = useState("");
  const [contando, setContando] = useState(null); // { malote, valor, observacao }
  const [ocupadoId, setOcupadoId] = useState(null);

  const carregar = useCallback(async () => {
    try {
      setErro("");
      const { data } = await api.get("/malotes", { params: { escopo } });
      setMalotes(data.malotes || []);
      setGestor(Boolean(data.gestor));
    } catch (e) {
      setErro(mensagemDeErro(e, "Não foi possível carregar os malotes."));
    } finally {
      setCarregando(false);
    }
  }, [escopo]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    if (!gestor) return;
    api
      .get("/malotes/opcoes")
      .then(({ data }) => setOpcoes({ lojas: data.lojas || [], usuarios: data.usuarios || [], maquinas: data.maquinas || [] }))
      .catch(() => {});
  }, [gestor]);

  // Filtro da tela (status, loja, lacre) em cima da lista
  const termo = busca.trim().toUpperCase();
  const filtrados = useMemo(
    () =>
      malotes.filter(
        (m) =>
          (!filtroStatus || m.status === filtroStatus) &&
          (!filtroLoja || m.lojaId === filtroLoja) &&
          (!termo ||
            m.numeroLacre.includes(termo) ||
            String(m.numeroMalote || "").toUpperCase().includes(termo) ||
            (m.lojaNome || "").toUpperCase().includes(termo)),
      ),
    [malotes, filtroStatus, filtroLoja, termo],
  );
  const paginacao = usePaginacao(filtrados, {
    porPagina: 9,
    chaveReset: [filtroStatus, filtroLoja, termo, escopo].join("|"),
  });

  const totais = useMemo(() => {
    const t = { AGUARDANDO_RECOLHIMENTO: 0, RECOLHIDO: 0, CONTADO: 0, NO_REGISTRO: 0, valorContado: 0 };
    for (const m of malotes) {
      t[m.status] += 1;
      if (m.status === "CONTADO") t.valorContado += Number(m.valorContado || 0);
    }
    return t;
  }, [malotes]);

  // O que é pra mim fazer (recolher/contar), por data
  const minhasAcoes = useMemo(
    () =>
      malotes
        .filter((m) => (m.souRecolhimento && m.podeRecolher) || (m.souContagem && m.podeContar))
        .map((m) => ({
          malote: m,
          acao: m.podeRecolher ? "recolher" : "contar",
          data: m.podeRecolher ? m.dataRecolhimento : m.dataContagem,
        }))
        .sort((a, b) => String(a.data).localeCompare(String(b.data))),
    [malotes],
  );

  const atualizarNaLista = (atualizado) =>
    setMalotes((lista) => lista.map((m) => (m.id === atualizado.id ? atualizado : m)));

  // ---------- Cadastro / edição ----------
  const abrirNovo = () => {
    setErroForm("");
    setForm({ ...FORM_VAZIO, lojaId: filtroLoja || "" });
  };

  const abrirEdicao = (m) => {
    setErroForm("");
    setForm({
      id: m.id,
      numerosLacre: [m.numeroLacre],
      lacreDigitando: "",
      numeroMalote: m.numeroMalote || "",
      numerosMalote: {},
      lojaId: m.lojaId,
      maquinaId: m.maquinaId || "",
      dataRecolhimento: m.dataRecolhimento,
      recolhimentoIds: m.recolhimentoIds || [],
      dataContagem: m.dataContagem,
      contagemIds: m.contagemIds || [],
      mesmasPessoas:
        JSON.stringify([...(m.recolhimentoIds || [])].sort()) === JSON.stringify([...(m.contagemIds || [])].sort()),
      observacao: m.observacao || "",
      status: m.status,
      noRegistro: Boolean(m.noRegistro),
    });
  };

  const mudarForm = (campo, valor) =>
    setForm((f) => {
      const novo = { ...f, [campo]: valor };
      if (campo === "lojaId" && valor !== f.lojaId) novo.maquinaId = "";
      if (campo === "dataRecolhimento" && (!f.dataContagem || f.dataContagem < valor)) novo.dataContagem = valor;
      if (campo === "recolhimentoIds" && f.mesmasPessoas) novo.contagemIds = valor;
      if (campo === "mesmasPessoas" && valor) novo.contagemIds = f.recolhimentoIds;
      return novo;
    });

  // Lacres: digita e aperta Enter (ou vírgula/espaço) pra adicionar; dá pra colar vários
  const adicionarLacres = (texto) => {
    const novos = String(texto || "")
      .split(/[\s,;]+/)
      .map((n) => n.trim().toUpperCase())
      .filter(Boolean);
    if (!novos.length) return;
    setForm((f) => {
      const lista = f.id ? novos.slice(-1) : [...f.numerosLacre, ...novos.filter((n) => !f.numerosLacre.includes(n))];
      return { ...f, numerosLacre: lista, lacreDigitando: "" };
    });
  };

  const salvar = async (evento) => {
    evento.preventDefault();
    const lacres = [...form.numerosLacre];
    if (form.lacreDigitando.trim()) {
      form.lacreDigitando
        .split(/[\s,;]+/)
        .map((n) => n.trim().toUpperCase())
        .filter((n) => n && !lacres.includes(n))
        .forEach((n) => (form.id ? lacres.splice(0, lacres.length, n) : lacres.push(n)));
    }
    if (!lacres.length) return setErroForm("Informe o número do lacre.");
    // Número do malote: um por lacre (o 1º lacre usa o campo único)
    const numerosMalote = Object.fromEntries(
      lacres.map((n, i) => [n, String(form.numerosMalote[n] ?? (i === 0 ? form.numeroMalote : "")).trim().toUpperCase()]),
    );
    if (!form.id && lacres.some((n) => !numerosMalote[n])) {
      return setErroForm(lacres.length > 1 ? "Informe o número do malote de cada lacre." : "Informe o número do malote.");
    }
    if (!form.lojaId) return setErroForm("Escolha a loja.");
    if (!form.noRegistro && maquinasDaLoja.length > 1 && !form.maquinaId) {
      return setErroForm("Escolha de qual máquina é o dinheiro do malote.");
    }
    if (!form.recolhimentoIds.length) return setErroForm("Escolha quem vai recolher.");
    const contagemIds = form.mesmasPessoas ? form.recolhimentoIds : form.contagemIds;
    if (!contagemIds.length) return setErroForm("Escolha quem vai contar.");

    const corpo = {
      lojaId: form.lojaId,
      maquinaId: form.maquinaId || (maquinasDaLoja.length === 1 ? maquinasDaLoja[0].id : null),
      dataRecolhimento: form.dataRecolhimento,
      recolhimentoIds: form.recolhimentoIds,
      dataContagem: form.dataContagem,
      contagemIds,
      observacao: form.observacao,
    };
    try {
      setSalvando(true);
      setErroForm("");
      if (form.id) {
        const { data } = await api.put(`/malotes/${form.id}`, {
          ...corpo,
          numeroLacre: lacres[0],
          numeroMalote: form.numeroMalote.trim().toUpperCase(),
        });
        atualizarNaLista(data);
        setSucesso(`Malote ${rotuloMalote(data)} atualizado.`);
      } else {
        const { data } = await api.post("/malotes", { ...corpo, numerosLacre: lacres, numerosMalote });
        setMalotes((lista) => [...data, ...lista]);
        setSucesso(data.length === 1 ? `Malote ${rotuloMalote(data[0])} cadastrado.` : `${data.length} malotes cadastrados.`);
      }
      setForm(null);
    } catch (e) {
      setErroForm(mensagemDeErro(e, "Não foi possível salvar o malote."));
    } finally {
      setSalvando(false);
    }
  };

  // ---------- Ações ----------
  const executar = async (malote, chamada, mensagem) => {
    try {
      setOcupadoId(malote.id);
      setErro("");
      const { data } = await chamada();
      atualizarNaLista(data);
      setSucesso(mensagem(data));
      return true;
    } catch (e) {
      setErro(mensagemDeErro(e, "Não foi possível concluir a ação."));
      return false;
    } finally {
      setOcupadoId(null);
    }
  };

  const recolher = async (m) => {
    const ok = await confirmar({
      title: `Recolher malote ${rotuloMalote(m)}?`,
      text: `${m.lojaNome} — confirme que o malote está com você.`,
      confirmButtonText: "Recolhido",
    });
    if (ok) executar(m, () => api.patch(`/malotes/${m.id}/recolher`), (d) => `Malote ${rotuloMalote(d)} recolhido.`);
  };

  const confirmarContagem = async (evento) => {
    evento.preventDefault();
    if (contando.valor === "" || contando.valor === null) return;
    const deu = await executar(
      contando.malote,
      () => api.patch(`/malotes/${contando.malote.id}/contar`, { valorContado: contando.valor, observacao: contando.observacao }),
      (d) => `Malote ${rotuloMalote(d)} contado: ${reais(d.valorContado)}.`,
    );
    if (deu) setContando(null);
  };

  const desfazer = async (m) => {
    const volta = m.status === "CONTADO" ? "a contagem (o valor contado é apagado)" : "o recolhimento";
    const ok = await confirmar({ title: `Desfazer ${volta}?`, text: `Malote ${rotuloMalote(m)} · ${m.lojaNome}`, confirmButtonText: "Desfazer" });
    if (ok) executar(m, () => api.patch(`/malotes/${m.id}/desfazer`), (d) => `Malote ${rotuloMalote(d)}: voltou para "${STATUS[d.status].nome}".`);
  };

  const excluir = async (m) => {
    const ok = await confirmar({ title: `Excluir malote ${rotuloMalote(m)}?`, text: m.lojaNome, confirmButtonText: "Excluir" });
    if (!ok) return;
    try {
      setOcupadoId(m.id);
      await api.delete(`/malotes/${m.id}`);
      setMalotes((lista) => lista.filter((x) => x.id !== m.id));
      setSucesso(`Malote ${rotuloMalote(m)} excluído.`);
    } catch (e) {
      setErro(mensagemDeErro(e, "Não foi possível excluir o malote."));
    } finally {
      setOcupadoId(null);
    }
  };

  if (carregando) return <PageLoader message="Carregando malotes..." />;

  const lojasDoFiltro = gestor
    ? opcoes.lojas
    : [...new Map(malotes.map((m) => [m.lojaId, { id: m.lojaId, nome: m.lojaNome }])).values()];

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title="Malotes"
          subtitle={
            gestor
              ? "Cadastre os malotes das lojas, escolha quem recolhe e quem conta, e acompanhe até o registro de dinheiro"
              : "Malotes que você vai recolher ou contar"
          }
          icon="👜"
          action={
            gestor ? (
              <button type="button" onClick={abrirNovo} className="btn-primary">
                ➕ Novo malote
              </button>
            ) : undefined
          }
        />

        {erro && <AlertBox type="error" message={erro} onClose={() => setErro("")} />}
        {sucesso && <AlertBox type="success" message={sucesso} onClose={() => setSucesso("")} />}

        {/* Resumo: cada card filtra a lista */}
        <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            { status: "AGUARDANDO_RECOLHIMENTO", rodape: "esperando recolhimento", gradiente: "from-amber-500 to-orange-600" },
            { status: "RECOLHIDO", rodape: "recolhidos, falta contar", gradiente: "from-sky-500 to-blue-700" },
            { status: "CONTADO", rodape: reais(totais.valorContado) + " para registrar", gradiente: "from-emerald-500 to-emerald-700" },
            { status: "NO_REGISTRO", rodape: "já no registro de dinheiro", gradiente: "from-zinc-600 to-zinc-800" },
          ].map(({ status, rodape, gradiente }) => {
            const ativo = filtroStatus === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() => setFiltroStatus(ativo ? "" : status)}
                className={`rounded-xl bg-gradient-to-br ${gradiente} p-4 text-left text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg ${
                  ativo ? "ring-4 ring-orange-300 ring-offset-2" : ""
                }`}
              >
                <p className="text-sm font-semibold opacity-90">
                  {STATUS[status].icone} {STATUS[status].nome}
                </p>
                <p className="mt-1 text-3xl font-black">{totais[status]}</p>
                <p className="mt-1 text-xs opacity-80">{rodape}</p>
              </button>
            );
          })}
        </section>

        {/* Pra mim: o que fazer, por data */}
        {minhasAcoes.length > 0 && (
          <section className="mb-6 rounded-xl border-2 border-orange-200 bg-white p-4 shadow-sm">
            <h2 className="mb-3 text-lg font-black text-gray-900">🙋 Para você fazer</h2>
            <div className="flex flex-col gap-2">
              {minhasAcoes.slice(0, 6).map(({ malote: m, acao, data }) => {
                const etiqueta = etiquetaDia(data, false);
                return (
                  <div
                    key={`${m.id}-${acao}`}
                    className="flex flex-col gap-2 rounded-lg border border-orange-100 bg-orange-50/50 p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-gray-900">
                        {acao === "recolher" ? "🚚 Recolher" : "🧮 Contar"} malote{" "}
                        <span className="font-mono">{rotuloMalote(m)}</span> · {m.lojaNome}
                      </p>
                      <p className="text-sm text-gray-600">
                        {diaSemana(data)}, {dataBr(data)}
                        {etiqueta && (
                          <span className={`ml-2 rounded-full px-2 py-0.5 text-xs font-bold ${etiqueta.cor}`}>{etiqueta.texto}</span>
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={ocupadoId === m.id}
                      onClick={() =>
                        acao === "recolher" ? recolher(m) : setContando({ malote: m, valor: "", observacao: "" })
                      }
                      className={`shrink-0 rounded-lg px-4 py-2 text-sm font-bold text-white shadow-sm transition disabled:opacity-50 ${
                        acao === "recolher" ? "bg-amber-500 hover:bg-amber-600" : "bg-emerald-600 hover:bg-emerald-700"
                      }`}
                    >
                      {acao === "recolher" ? "✔ Marcar recolhido" : "🧮 Marcar contado"}
                    </button>
                  </div>
                );
              })}
              {minhasAcoes.length > 6 && (
                <p className="text-xs text-gray-500">+ {minhasAcoes.length - 6} na lista abaixo</p>
              )}
            </div>
          </section>
        )}

        {/* Filtros */}
        <section className="mb-6 rounded-xl border border-orange-100 bg-white p-4 shadow-sm">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <div className="relative md:col-span-2">
              <input
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="🔍 Buscar por nº do malote, lacre ou loja..."
                className="input-field w-full pr-10"
              />
              {busca && (
                <button
                  type="button"
                  onClick={() => setBusca("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  title="Limpar"
                >
                  ✕
                </button>
              )}
            </div>
            <SelectBusca
              opcoes={lojasDoFiltro.map((l) => ({ valor: l.id, rotulo: l.nome }))}
              valor={filtroLoja}
              aoMudar={setFiltroLoja}
              opcaoVazia="Todas as lojas"
              placeholder="🏪 Loja..."
            />
            <select value={filtroStatus} onChange={(e) => setFiltroStatus(e.target.value)} className="select-field w-full">
              <option value="">Todos os status</option>
              {Object.entries(STATUS).map(([chave, s]) => (
                <option key={chave} value={chave}>
                  {s.icone} {s.nome}
                </option>
              ))}
            </select>
          </div>
          {gestor && (
            <div className="mt-3 inline-flex rounded-lg border border-gray-200 bg-gray-50 p-1 text-sm font-semibold">
              {[
                ["todos", "Todos os malotes"],
                ["minhas", "Só os meus"],
              ].map(([valor, rotulo]) => (
                <button
                  key={valor}
                  type="button"
                  onClick={() => setEscopo(valor)}
                  className={`rounded-md px-3 py-1.5 transition ${escopo === valor ? "bg-white text-primary shadow" : "text-gray-600 hover:text-gray-900"}`}
                >
                  {rotulo}
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Lista */}
        {filtrados.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-orange-200 bg-white p-10 text-center">
            <p className="text-5xl">👜</p>
            <p className="mt-3 text-lg font-bold text-gray-800">
              {malotes.length === 0 ? "Nenhum malote ainda" : "Nenhum malote com esses filtros"}
            </p>
            <p className="mt-1 text-sm text-gray-500">
              {malotes.length === 0
                ? gestor
                  ? "Cadastre o primeiro malote com o número do lacre."
                  : "Quando você for escolhido para recolher ou contar um malote, ele aparece aqui."
                : "Tente outro status, loja ou número de lacre."}
            </p>
            {gestor && malotes.length === 0 && (
              <button type="button" onClick={abrirNovo} className="btn-primary mt-4">
                ➕ Novo malote
              </button>
            )}
          </div>
        ) : (
          <>
            <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {paginacao.itensPagina.map((m) => (
                <CartaoMalote
                  key={m.id}
                  malote={m}
                  ocupado={ocupadoId === m.id}
                  aoRecolher={() => recolher(m)}
                  aoContar={() => setContando({ malote: m, valor: "", observacao: "" })}
                  aoEditar={() => abrirEdicao(m)}
                  aoDesfazer={() => desfazer(m)}
                  aoExcluir={() => excluir(m)}
                />
              ))}
            </section>
            <Paginacao {...paginacao} rotulo="malotes" />
          </>
        )}
      </main>
      <Footer />

      {/* Novo / editar */}
      <Modal isOpen={!!form} onClose={() => !salvando && setForm(null)} title={form?.id ? "✏️ Editar malote" : "👜 Novo malote"} size="lg">
        {form && (
          <form onSubmit={salvar} className="space-y-5 text-left">
            {erroForm && <AlertBox type="error" message={erroForm} onClose={() => setErroForm("")} />}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">
                  {form.id ? "Número do lacre *" : "Número(s) do lacre *"}
                </label>
                <input
                  type="text"
                  value={form.lacreDigitando}
                  onChange={(e) => mudarForm("lacreDigitando", e.target.value)}
                  onKeyDown={(e) => {
                    if (["Enter", ",", ";"].includes(e.key)) {
                      e.preventDefault();
                      adicionarLacres(form.lacreDigitando);
                    }
                  }}
                  onBlur={() => adicionarLacres(form.lacreDigitando)}
                  onPaste={(e) => {
                    const texto = e.clipboardData.getData("text");
                    if (/[\s,;]/.test(texto.trim())) {
                      e.preventDefault();
                      adicionarLacres(texto);
                    }
                  }}
                  placeholder={form.id ? "Ex: 004512" : "Digite e aperte Enter"}
                  className="input-field w-full font-mono uppercase"
                  autoFocus
                />
                <p className="mt-1 text-xs text-gray-500">
                  {form.id
                    ? "O número que está no lacre do malote."
                    : "Vários malotes da mesma loja? Adicione um lacre de cada vez (ou cole vários)."}
                </p>
                {form.numerosLacre.length <= 1 ? (
                  <label className="mt-3 block text-sm font-bold text-gray-700">
                    Número do malote {form.id ? "" : "*"}
                    <input
                      type="text"
                      value={form.numeroMalote}
                      onChange={(e) => mudarForm("numeroMalote", e.target.value)}
                      placeholder="Ex: 12"
                      maxLength={50}
                      className="input-field mt-1 w-full font-mono uppercase"
                    />
                  </label>
                ) : (
                  <div className="mt-3 space-y-1">
                    <p className="text-sm font-bold text-gray-700">Número do malote de cada lacre *</p>
                    {form.numerosLacre.map((n, i) => (
                      <label key={n} className="flex items-center gap-2 text-sm">
                        <span className="w-28 shrink-0 font-mono font-bold">🔒 {n}</span>
                        <input
                          type="text"
                          value={form.numerosMalote[n] ?? (i === 0 ? form.numeroMalote : "")}
                          onChange={(e) => mudarForm("numerosMalote", { ...form.numerosMalote, [n]: e.target.value })}
                          placeholder="Nº do malote"
                          maxLength={50}
                          className="input-field w-full py-1 font-mono uppercase"
                        />
                      </label>
                    ))}
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-2">
                  {form.numerosLacre.map((n) => (
                    <span key={n} className="inline-flex items-center gap-1 rounded-full bg-zinc-800 px-3 py-1 font-mono text-sm font-bold text-white">
                      🔒 {n}
                      {!form.id && (
                        <button
                          type="button"
                          onClick={() => mudarForm("numerosLacre", form.numerosLacre.filter((x) => x !== n))}
                          className="ml-1 text-zinc-300 hover:text-red-300"
                          aria-label={`Tirar lacre ${n}`}
                        >
                          ✕
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">Loja *</label>
                {form.noRegistro ? (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                    Este malote já está num registro de dinheiro: a loja e o valor contado não mudam. Para mudar, exclua o
                    registro de dinheiro antes.
                  </p>
                ) : (
                <SelectBusca
                  opcoes={opcoes.lojas.map((l) => ({ valor: l.id, rotulo: l.nome, detalhe: l.tipo === "AVULSA" ? "avulsa" : undefined }))}
                  valor={form.lojaId}
                  aoMudar={(v) => mudarForm("lojaId", v)}
                  opcaoVazia="Escolha a loja..."
                  placeholder="🏪 Escolha a loja..."
                  required
                />
                )}
                {form.lojaId && !form.noRegistro && maquinasDaLoja.length > 0 && (
                  <div className="mt-3">
                    <label className="mb-1 block text-sm font-bold text-gray-700">
                      Máquina (de onde é o dinheiro) {maquinasDaLoja.length > 1 ? "*" : ""}
                    </label>
                    {maquinasDaLoja.length === 1 ? (
                      <p className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-sm">
                        {maquinasDaLoja[0].categoriaGeradora === "TROCADORA" ? "⚡" : "🎮"} {rotuloGeradora(maquinasDaLoja[0])}
                      </p>
                    ) : (
                      <select
                        value={form.maquinaId}
                        onChange={(e) => mudarForm("maquinaId", e.target.value)}
                        className="select-field w-full"
                        required
                      >
                        <option value="">Escolha a máquina...</option>
                        {maquinasDaLoja.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.categoriaGeradora === "TROCADORA" ? "⚡" : "🎮"} {rotuloGeradora(m)}
                          </option>
                        ))}
                      </select>
                    )}
                    <p className="mt-1 text-xs text-gray-500">Ao contar, o dinheiro já vai para essa máquina no Registrar Dinheiro.</p>
                  </div>
                )}
                {form.noRegistro && form.maquinaId && (
                  <p className="mt-2 text-xs text-gray-600">
                    Máquina: <b>{rotuloGeradora(opcoes.maquinas.find((m) => m.id === form.maquinaId)) || "—"}</b>
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <fieldset className="rounded-xl border-2 border-amber-200 bg-amber-50/40 p-4">
                <legend className="px-2 text-sm font-black text-amber-800">🚚 Recolhimento</legend>
                <label className="block text-sm font-semibold text-gray-700">
                  Dia *
                  <input
                    type="date"
                    value={form.dataRecolhimento}
                    onChange={(e) => mudarForm("dataRecolhimento", e.target.value)}
                    className="input-field mt-1 w-full"
                    required
                  />
                </label>
                <div className="mt-3 text-sm font-semibold text-gray-700">
                  Quem recolhe *
                  <div className="mt-1">
                    <SeletorPessoas
                      opcoes={opcoes.usuarios}
                      valor={form.recolhimentoIds}
                      aoMudar={(ids) => mudarForm("recolhimentoIds", ids)}
                      vazio="Ninguém escolhido ainda"
                    />
                  </div>
                </div>
                <p className="mt-2 text-xs text-gray-500">Aparece na agenda do dia e no calendário dessas pessoas.</p>
              </fieldset>

              <fieldset className="rounded-xl border-2 border-emerald-200 bg-emerald-50/40 p-4">
                <legend className="px-2 text-sm font-black text-emerald-800">🧮 Contagem</legend>
                <label className="block text-sm font-semibold text-gray-700">
                  Dia *
                  <input
                    type="date"
                    value={form.dataContagem}
                    min={form.dataRecolhimento}
                    onChange={(e) => mudarForm("dataContagem", e.target.value)}
                    className="input-field mt-1 w-full"
                    required
                  />
                </label>
                <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm font-semibold text-gray-700">
                  <input
                    type="checkbox"
                    checked={form.mesmasPessoas}
                    onChange={(e) => mudarForm("mesmasPessoas", e.target.checked)}
                    className="h-4 w-4"
                  />
                  Mesmas pessoas do recolhimento
                </label>
                <div className="mt-2 text-sm font-semibold text-gray-700">
                  Quem conta *
                  <div className="mt-1">
                    <SeletorPessoas
                      opcoes={opcoes.usuarios}
                      valor={form.mesmasPessoas ? form.recolhimentoIds : form.contagemIds}
                      aoMudar={(ids) => mudarForm("contagemIds", ids)}
                      vazio="Ninguém escolhido ainda"
                      disabled={form.mesmasPessoas}
                    />
                  </div>
                </div>
              </fieldset>
            </div>

            <label className="block text-sm font-bold text-gray-700">
              Observação
              <textarea
                value={form.observacao}
                onChange={(e) => mudarForm("observacao", e.target.value)}
                rows={2}
                className="input-field mt-1 w-full"
                placeholder="Opcional"
              />
            </label>

            <div className="flex flex-col-reverse gap-3 border-t pt-4 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setForm(null)} className="btn-secondary" disabled={salvando}>
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={salvando}>
                {salvando
                  ? "Salvando..."
                  : form.id
                    ? "Salvar alterações"
                    : form.numerosLacre.length > 1
                      ? `Cadastrar ${form.numerosLacre.length} malotes`
                      : "Cadastrar malote"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Contagem */}
      <Modal isOpen={!!contando} onClose={() => setContando(null)} title="🧮 Contagem do malote" size="sm">
        {contando && (
          <form onSubmit={confirmarContagem} className="space-y-4 text-left">
            <div className="rounded-lg bg-zinc-900 p-4 text-white">
              <p className="text-xs uppercase tracking-wide text-zinc-400">{contando.malote.numeroMalote ? "Malote" : "Lacre"}</p>
              <p className="font-mono text-2xl font-black">
                {contando.malote.numeroMalote ? `👜 ${contando.malote.numeroMalote}` : `🔒 ${contando.malote.numeroLacre}`}
              </p>
              {contando.malote.numeroMalote && <p className="font-mono text-sm text-zinc-300">🔒 Lacre {contando.malote.numeroLacre}</p>}
              <p className="mt-1 text-sm text-zinc-300">🏪 {contando.malote.lojaNome}</p>
              {contando.malote.maquinaRotulo && (
                <p className="text-sm text-zinc-300">🎮 {contando.malote.maquinaRotulo} — o valor vai para essa máquina</p>
              )}
            </div>
            <label className="block text-sm font-bold text-gray-700">
              Valor contado (R$) *
              <CampoDinheiro
                value={contando.valor}
                aoMudar={(v) => setContando((c) => ({ ...c, valor: v }))}
                className="input-field mt-1 w-full text-2xl font-black"
                autoFocus
                required
              />
            </label>
            <label className="block text-sm font-bold text-gray-700">
              Observação
              <textarea
                value={contando.observacao}
                onChange={(e) => setContando((c) => ({ ...c, observacao: e.target.value }))}
                rows={2}
                className="input-field mt-1 w-full"
                placeholder="Ex: nota rasgada, diferença..."
              />
            </label>
            <p className="text-xs text-gray-500">O valor vai para o Registrar Dinheiro da loja (somado aos outros malotes contados dela).</p>
            <div className="flex flex-col-reverse gap-3 border-t pt-4 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setContando(null)} className="btn-secondary">
                Cancelar
              </button>
              <button
                type="submit"
                className="btn-primary"
                disabled={contando.valor === "" || ocupadoId === contando.malote.id}
              >
                {ocupadoId === contando.malote.id ? "Salvando..." : "Confirmar contagem"}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

function Pessoas({ lista }) {
  if (!lista?.length) return <span className="text-xs text-gray-400">ninguém</span>;
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {lista.map((p) => (
        <span key={p.id} className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-gray-700 ring-1 ring-gray-200">
          {p.nome}
        </span>
      ))}
    </div>
  );
}

function CartaoMalote({ malote: m, ocupado, aoRecolher, aoContar, aoEditar, aoDesfazer, aoExcluir }) {
  const status = STATUS[m.status];
  const recolhido = status.passo >= 1;
  const contado = status.passo >= 2;
  const etiquetaRec = etiquetaDia(m.dataRecolhimento, recolhido);
  const etiquetaCont = etiquetaDia(m.dataContagem, contado);

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-orange-100 bg-white shadow-sm transition hover:shadow-md">
      <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-zinc-900 to-zinc-700 p-4 text-white">
        <div className="min-w-0">
          <p className="text-[11px] uppercase tracking-wide text-zinc-400">{m.numeroMalote ? "Malote" : "Lacre"}</p>
          <p className="truncate font-mono text-2xl font-black">{m.numeroMalote ? `👜 ${m.numeroMalote}` : `🔒 ${m.numeroLacre}`}</p>
          {m.numeroMalote && <p className="truncate font-mono text-sm text-zinc-300">🔒 Lacre {m.numeroLacre}</p>}
          <p className="truncate text-sm text-zinc-300">🏪 {m.lojaNome}</p>
          {m.maquinaRotulo && <p className="truncate text-sm text-zinc-300">🎮 {m.maquinaRotulo}</p>}
        </div>
        <span className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-bold ${status.cor}`}>
          {status.icone} {status.nome}
        </span>
      </div>

      {/* Passos */}
      <div className="flex items-center gap-1 px-4 pt-4">
        {PASSOS.map((passo, i) => (
          <div key={passo} className="flex flex-1 flex-col items-center gap-1">
            <div className={`h-1.5 w-full rounded-full ${i <= status.passo ? "bg-primary" : "bg-gray-200"}`} />
            <span className={`text-[10px] font-semibold ${i <= status.passo ? "text-primary" : "text-gray-400"}`}>{passo}</span>
          </div>
        ))}
      </div>

      <div className="grid flex-1 grid-cols-1 gap-3 p-4 text-sm">
        <div className={`rounded-lg p-3 ${recolhido ? "bg-gray-50" : "bg-amber-50"}`}>
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-gray-800">🚚 Recolher</p>
            <p className="text-xs text-gray-600">
              {diaSemana(m.dataRecolhimento)}, {dataBr(m.dataRecolhimento)}
              {etiquetaRec && <span className={`ml-1 rounded-full px-2 py-0.5 font-bold ${etiquetaRec.cor}`}>{etiquetaRec.texto}</span>}
            </p>
          </div>
          <Pessoas lista={m.recolhimento} />
          {recolhido && m.recolhidoPorNome && (
            <p className="mt-1 text-xs text-emerald-700">
              ✔ {m.recolhidoPorNome} · {dataHoraBr(m.recolhidoEm)}
            </p>
          )}
        </div>

        <div className={`rounded-lg p-3 ${contado ? "bg-gray-50" : recolhido ? "bg-emerald-50" : "bg-gray-50"}`}>
          <div className="flex items-center justify-between gap-2">
            <p className="font-bold text-gray-800">🧮 Contar</p>
            <p className="text-xs text-gray-600">
              {diaSemana(m.dataContagem)}, {dataBr(m.dataContagem)}
              {etiquetaCont && recolhido && (
                <span className={`ml-1 rounded-full px-2 py-0.5 font-bold ${etiquetaCont.cor}`}>{etiquetaCont.texto}</span>
              )}
            </p>
          </div>
          <Pessoas lista={m.contagem} />
          {contado && (
            <p className="mt-2 text-lg font-black text-emerald-700">
              {reais(m.valorContado)}
              {m.contadoPorNome && (
                <span className="ml-2 text-xs font-semibold text-gray-500">
                  por {m.contadoPorNome} · {dataHoraBr(m.contadoEm)}
                </span>
              )}
            </p>
          )}
          {m.observacaoContagem && <p className="mt-1 text-xs italic text-gray-600">“{m.observacaoContagem}”</p>}
        </div>

        {m.observacao && <p className="text-xs text-gray-500">📝 {m.observacao}</p>}
        {m.status === "NO_REGISTRO" && (
          <p className="text-xs font-semibold text-gray-500">💵 Usado no registro de dinheiro #{m.registroDinheiroId}</p>
        )}
      </div>

      {(m.podeRecolher || m.podeContar || m.podeEditar || m.podeDesfazer) && (
        <div className="flex flex-wrap gap-2 border-t border-gray-100 p-3">
          {m.podeRecolher && (
            <button
              type="button"
              disabled={ocupado}
              onClick={aoRecolher}
              className="flex-1 whitespace-nowrap rounded-lg bg-amber-500 px-3 py-2 text-sm font-bold text-white shadow-sm hover:bg-amber-600 disabled:opacity-50"
            >
              ✔ Marcar recolhido
            </button>
          )}
          {m.podeContar && (
            <button
              type="button"
              disabled={ocupado}
              onClick={aoContar}
              className="flex-1 whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
            >
              🧮 Marcar contado
            </button>
          )}
          {m.podeDesfazer && (
            <button
              type="button"
              disabled={ocupado}
              onClick={aoDesfazer}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              title="Voltar um passo"
            >
              ↩ Desfazer
            </button>
          )}
          {m.podeEditar && (
            <button
              type="button"
              disabled={ocupado}
              onClick={aoEditar}
              className="rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              ✏️ Editar
            </button>
          )}
          {m.podeExcluir && (
            <button
              type="button"
              disabled={ocupado}
              onClick={aoExcluir}
              className="rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
              title="Excluir"
            >
              🗑️
            </button>
          )}
        </div>
      )}
    </article>
  );
}

export default Malotes;
