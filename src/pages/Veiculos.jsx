import { useEstadoTela } from "../utils/lembrarTela";
import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageLoader } from "../components/Loading";
import { Modal, PageHeader } from "../components/UIComponents";
import { SelectBusca } from "../components/SelectBusca";
import {
  CartaoVeiculo,
  CartaoViagem,
  LinhaAbastecimento,
  MedidorCombustivel,
  ModalCadastroVeiculo,
  ModalRegistroVeiculo,
  ModalUsoVeiculo,
  PillSituacao,
  Ranking,
} from "../components/VeiculosPartes";
import { confirmar, erro as alertaErro, sucesso } from "../utils/alerts";
import { pode } from "../utils/perfis";
import { hojeBrasilia, mensagemDeErro } from "../utils/tarefas";
import { somarDias } from "../utils/agenda";
import {
  SITUACOES,
  TIPOS_VEICULO,
  avisosDoVeiculo,
  comAvaria,
  diaHora,
  duracao,
  emojiDoVeiculo,
  kmBr,
  minutosDesde,
  precisaLimpar,
  situacaoDoVeiculo,
  textoEstado,
  textoLimpeza,
  tipoDoVeiculo,
} from "../utils/veiculos";

const PERIODOS = [
  ["hoje", "Hoje"],
  ["7", "7 dias"],
  ["30", "30 dias"],
  ["mes", "Este mês"],
  ["livre", "Escolher datas"],
];

const periodoDe = (chave, hoje) => {
  if (chave === "hoje") return [hoje, hoje];
  if (chave === "7") return [somarDias(hoje, -6), hoje];
  if (chave === "mes") return [`${hoje.slice(0, 8)}01`, hoje];
  return [somarDias(hoje, -29), hoje];
};

const ROTULO_CONTAGEM = { livre: "Livres", emUso: "Em uso", atencao: "Precisam de atenção", parado: "Parados" };

function Numero({ icone, rotulo, valor, ativo, onClick, cor = "text-gray-900" }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      type={onClick ? "button" : undefined}
      onClick={onClick}
      className={`rounded-2xl border-2 bg-white p-3 text-left shadow-sm transition ${
        ativo ? "border-primary ring-2 ring-primary/20" : "border-transparent"
      } ${onClick ? "hover:border-primary/40" : ""}`}
    >
      <p className="text-xs font-semibold text-gray-500">
        {icone} {rotulo}
      </p>
      <p className={`text-2xl font-black ${cor}`}>{valor}</p>
    </Tag>
  );
}

export default function Veiculos() {
  const { usuario } = useAuth();
  const meuId = usuario?.id;
  const naoMotorista = usuario?.role !== "MOTORISTA";
  const podeUsar = pode(usuario, "veiculos.registrarUso", true);
  const podeCriar = pode(usuario, "veiculos.criar", naoMotorista);
  const podeEditar = pode(usuario, "veiculos.editar", naoMotorista);
  const podeExcluir = pode(usuario, "veiculos.excluir", naoMotorista);

  const [veiculos, setVeiculos] = useState(null);
  const [erroCarga, setErroCarga] = useState("");
  const [pessoas, setPessoas] = useState([]);
  const [aba, setAba] = useEstadoTela("aba", "frota");
  const [filtroSituacao, setFiltroSituacao] = useEstadoTela("filtroSituacao", "");
  const [filtroTipo, setFiltroTipo] = useEstadoTela("filtroTipo", "");
  const [busca, setBusca] = useEstadoTela("busca", "");
  const [uso, setUso] = useState(null); // { modo, veiculo }
  const [cadastro, setCadastro] = useState(null); // { veiculo? }
  const [detalheId, setDetalheId] = useState(null);

  const carregar = useCallback(
    () =>
      api
        .get("/veiculos/painel")
        .then(({ data }) => {
          setVeiculos(Array.isArray(data) ? data : []);
          setErroCarga("");
        })
        .catch((error) => {
          setVeiculos((atual) => atual || []);
          setErroCarga(mensagemDeErro(error, "Não foi possível carregar os veículos."));
        }),
    [],
  );

  useEffect(() => {
    carregar();
    api
      .get("/tarefas/opcoes")
      .then(({ data }) => setPessoas(Array.isArray(data?.usuarios) ? data.usuarios : []))
      .catch(() => setPessoas([]));
  }, [carregar]);

  const lista = useMemo(() => veiculos || [], [veiculos]);
  const contagem = useMemo(() => {
    const c = { livre: 0, emUso: 0, atencao: 0, parado: 0 };
    for (const v of lista) c[situacaoDoVeiculo(v)] += 1;
    return c;
  }, [lista]);
  const meuVeiculo = lista.find((v) => v.emUso && v.comQuem?.pessoa?.id && String(v.comQuem.pessoa.id) === String(meuId));
  const termo = busca.trim().toLowerCase();
  const filtrados = lista.filter((v) => {
    if (filtroSituacao && situacaoDoVeiculo(v) !== filtroSituacao) return false;
    if (filtroTipo && v.tipo !== filtroTipo) return false;
    if (termo && ![v.nome, v.modelo, v.placa, v.comQuem?.pessoa?.nome].some((x) => String(x || "").toLowerCase().includes(termo))) return false;
    return true;
  });
  const detalhe = lista.find((v) => v.id === detalheId) || null;

  const terminou = (mensagem) => {
    setUso(null);
    setCadastro(null);
    sucesso("Pronto!", mensagem);
    carregar();
  };

  if (veiculos === null) return <PageLoader />;

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern pb-24">
      <Navbar />
      <main className="mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title="Veículos"
          subtitle="Quem está com cada veículo, como ele está e por onde andou."
          icon="🚚"
          action={
            podeCriar ? (
              <button type="button" onClick={() => setCadastro({})} className="btn-primary">
                ➕ Cadastrar veículo
              </button>
            ) : null
          }
        />

        {erroCarga && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{erroCarga}</p>}

        {meuVeiculo && (
          <div className="flex flex-col gap-3 rounded-2xl border-2 border-primary/30 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
            <span className="text-4xl">{emojiDoVeiculo(meuVeiculo)}</span>
            <div className="flex-1">
              <p className="text-lg font-bold text-gray-900">Você está com {meuVeiculo.nome}</p>
              <p className="text-sm text-gray-600">
                Saiu {diaHora(meuVeiculo.comQuem.desde)} (há {duracao(minutosDesde(meuVeiculo.comQuem.desde))}) com {kmBr(meuVeiculo.comQuem.kmSaida)}.
                Ao voltar, registre a devolução com o km do painel.
              </p>
            </div>
            {podeUsar && (
              <button type="button" onClick={() => setUso({ modo: "devolver", veiculo: meuVeiculo })} className="btn-primary">
                ↩️ Devolver agora
              </button>
            )}
          </div>
        )}

        {/* Abas */}
        <div className="flex gap-1 rounded-2xl bg-white p-1 shadow-sm">
          {[
            ["frota", `🚘 Frota (${lista.length})`],
            ["viagens", "🧭 Viagens e registros"],
          ].map(([chave, rotulo]) => (
            <button
              key={chave}
              type="button"
              onClick={() => setAba(chave)}
              className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-bold transition ${aba === chave ? "bg-primary text-white shadow" : "text-gray-600 hover:bg-gray-100"}`}
            >
              {rotulo}
            </button>
          ))}
        </div>

        {aba === "frota" ? (
          <>
            <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
              {["livre", "emUso", "atencao", "parado"].map((s) => (
                <Numero
                  key={s}
                  icone={SITUACOES[s].icone}
                  rotulo={ROTULO_CONTAGEM[s]}
                  valor={contagem[s]}
                  ativo={filtroSituacao === s}
                  onClick={() => setFiltroSituacao((atual) => (atual === s ? "" : s))}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2 shadow-sm">
              <div className="flex flex-wrap gap-1">
                {[{ valor: "", plural: "Todos", emoji: "" }, ...TIPOS_VEICULO].map((t) => {
                  const qtd = t.valor ? lista.filter((v) => v.tipo === t.valor).length : lista.length;
                  return (
                    <button
                      key={t.valor || "todos"}
                      type="button"
                      onClick={() => setFiltroTipo(t.valor)}
                      className={`rounded-xl px-3 py-1.5 text-sm font-semibold transition ${filtroTipo === t.valor ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
                    >
                      {t.emoji} {t.plural} <span className="opacity-60">{qtd}</span>
                    </button>
                  );
                })}
              </div>
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="🔎 Buscar por nome, modelo, placa ou pessoa"
                className="input-field min-w-[200px] flex-1 py-2"
              />
              {(filtroSituacao || filtroTipo || busca) && (
                <button
                  type="button"
                  onClick={() => {
                    setFiltroSituacao("");
                    setFiltroTipo("");
                    setBusca("");
                  }}
                  className="text-sm font-semibold text-primary hover:underline"
                >
                  Limpar filtros
                </button>
              )}
            </div>

            {lista.length === 0 ? (
              <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
                <p className="text-5xl">🚚</p>
                <p className="mt-2 text-lg font-bold text-gray-800">Nenhum veículo cadastrado ainda</p>
                <p className="text-sm text-gray-500">Cadastre motos, carros e caminhões para controlar quem pega, km rodado, combustível e limpeza.</p>
                {podeCriar && (
                  <button type="button" onClick={() => setCadastro({})} className="btn-primary mt-4">
                    ➕ Cadastrar o primeiro
                  </button>
                )}
              </div>
            ) : filtrados.length === 0 ? (
              <p className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-sm">Nenhum veículo com esses filtros.</p>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filtrados.map((v) => (
                  <CartaoVeiculo
                    key={v.id}
                    veiculo={v}
                    meuId={meuId}
                    podeUsar={podeUsar}
                    aoPegar={() => setUso({ modo: "pegar", veiculo: v })}
                    aoDevolver={() => setUso({ modo: "devolver", veiculo: v })}
                    aoDetalhes={() => setDetalheId(v.id)}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <Viagens veiculos={lista} pessoas={pessoas} aoMudarVeiculo={carregar} />
        )}
      </main>

      {uso && (
        <ModalUsoVeiculo modo={uso.modo} veiculo={uso.veiculo} meuId={meuId} pessoas={pessoas} onFechar={() => setUso(null)} onFeito={terminou} />
      )}
      {cadastro && <ModalCadastroVeiculo veiculo={cadastro.veiculo} onFechar={() => setCadastro(null)} onFeito={terminou} />}
      {detalhe && !uso && !cadastro && (
        <DetalheVeiculo
          veiculo={detalhe}
          podeUsar={podeUsar}
          podeEditar={podeEditar}
          podeExcluir={podeExcluir}
          onFechar={() => setDetalheId(null)}
          aoUsar={(modo) => setUso({ modo, veiculo: detalhe })}
          aoEditar={() => setCadastro({ veiculo: detalhe })}
          aoMudou={(mensagem, fechar) => {
            if (fechar) setDetalheId(null);
            sucesso("Pronto!", mensagem);
            carregar();
          }}
        />
      )}
      <Footer />
    </div>
  );
}

// ---------------- Viagens e registros ----------------

const RESUMO_VAZIO = { viagens: [], abastecimentos: [], resumo: { viagens: 0, km: 0, minutos: 0, abastecimentos: 0, porVeiculo: [], porPessoa: [] } };

function Viagens({ veiculos, pessoas, aoMudarVeiculo }) {
  const { usuario } = useAuth();
  const ehAdmin = ["ADMIN", "DESENVOLVEDOR"].includes(usuario?.role);
  const [corrigindo, setCorrigindo] = useState(null); // { registro, tipo, veiculo }
  const [recarregar, setRecarregar] = useState(0);
  const [aviso, setAviso] = useState("");
  const depoisDeMudar = (mensagem) => {
    setCorrigindo(null);
    setAviso(mensagem);
    setRecarregar((n) => n + 1);
    aoMudarVeiculo?.();
  };
  const acoes = {
    podeEditar: pode(usuario, "veiculos.editarRegistro", ehAdmin),
    podeExcluir: pode(usuario, "veiculos.excluirRegistro", ehAdmin),
    aoEditar: (alvo) => setCorrigindo(alvo),
    aoExcluir: async ({ registro, tipo, veiculo }) => {
      const ok = await confirmar({
        title: `Excluir ${tipo}?`,
        text: `${veiculo?.nome || "Veículo"} · ${diaHora(registro.dataHora)}. Se for o último registro, o veículo volta ao km e ao estado do registro anterior; se for a última saída ou volta, volta também para quem estava com ele antes. Quando não dá para desfazer, o sistema não exclui e explica.`,
        confirmButtonText: "Excluir",
      });
      if (!ok) return;
      try {
        await api.delete(`/movimentacao-veiculos/${registro.id}`);
        depoisDeMudar("Registro excluído e veículo acertado.");
      } catch (error) {
        setAviso("");
        setErro(mensagemDeErro(error, "Não foi possível excluir."));
      }
    },
  };
  const hoje = hojeBrasilia();
  const [periodo, setPeriodo] = useState("30");
  const [datas, setDatas] = useState(() => periodoDe("30", hoje));
  const [veiculoId, setVeiculoId] = useState("");
  const [usuarioId, setUsuarioId] = useState("");
  const [mostrar, setMostrar] = useState("viagens");
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [inicio, fim] = datas;

  useEffect(() => {
    let vivo = true;
    api
      .get("/veiculos/viagens", { params: { inicio, fim, veiculoId: veiculoId || undefined, usuarioId: usuarioId || undefined } })
      .then(({ data }) => {
        if (!vivo) return;
        setDados(data);
        setErro("");
      })
      .catch((error) => {
        if (!vivo) return;
        setDados(RESUMO_VAZIO);
        setErro(mensagemDeErro(error, "Não foi possível carregar as viagens."));
      });
    return () => {
      vivo = false;
    };
  }, [inicio, fim, veiculoId, usuarioId, recarregar]);

  const escolherPeriodo = (chave) => {
    setPeriodo(chave);
    if (chave !== "livre") setDatas(periodoDe(chave, hoje));
  };
  const resumo = dados?.resumo;

  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-2xl bg-white p-3 shadow-sm">
        <div className="flex flex-wrap gap-1">
          {PERIODOS.map(([chave, rotulo]) => (
            <button
              key={chave}
              type="button"
              onClick={() => escolherPeriodo(chave)}
              className={`rounded-xl px-3 py-1.5 text-sm font-semibold transition ${periodo === chave ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}
            >
              {rotulo}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
          <label className="text-xs font-semibold text-gray-500">
            De
            <input
              type="date"
              value={inicio}
              max={fim}
              onChange={(e) => {
                setPeriodo("livre");
                if (e.target.value) setDatas([e.target.value, fim]);
              }}
              className="input-field mt-0.5 py-2"
            />
          </label>
          <label className="text-xs font-semibold text-gray-500">
            Até
            <input
              type="date"
              value={fim}
              min={inicio}
              onChange={(e) => {
                setPeriodo("livre");
                if (e.target.value) setDatas([inicio, e.target.value]);
              }}
              className="input-field mt-0.5 py-2"
            />
          </label>
          <label className="text-xs font-semibold text-gray-500">
            Veículo
            <div className="mt-0.5">
              <SelectBusca
                opcoes={veiculos.map((v) => ({ valor: v.id, rotulo: `${emojiDoVeiculo(v)} ${v.nome}`, detalhe: v.modelo }))}
                valor={veiculoId}
                aoMudar={(v) => setVeiculoId(v || "")}
                opcaoVazia="Todos os veículos"
                placeholder="Todos os veículos"
              />
            </div>
          </label>
          <label className="text-xs font-semibold text-gray-500">
            Pessoa
            <div className="mt-0.5">
              <SelectBusca
                opcoes={pessoas.map((p) => ({ valor: p.id, rotulo: p.nome }))}
                valor={usuarioId}
                aoMudar={(v) => setUsuarioId(v || "")}
                opcaoVazia="Todas as pessoas"
                placeholder="Todas as pessoas"
              />
            </div>
          </label>
        </div>
      </div>

      {erro && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</p>}
      {aviso && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-700">{aviso}</p>}
      {corrigindo && (
        <ModalRegistroVeiculo alvo={corrigindo} onFechar={() => setCorrigindo(null)} onFeito={depoisDeMudar} />
      )}

      {!dados ? (
        <p className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-sm">Carregando...</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <Numero icone="🧭" rotulo="Viagens" valor={resumo.viagens} />
            <Numero icone="🛣️" rotulo="Km rodados" valor={kmBr(resumo.km)} cor="text-primary" />
            <Numero icone="⏱️" rotulo="Tempo na rua" valor={duracao(resumo.minutos) || "0 min"} />
            <Numero icone="⛽" rotulo="Abastecimentos" valor={resumo.abastecimentos} />
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Ranking titulo="🚘 Por veículo" linhas={resumo.porVeiculo} rotulo={(l) => `${emojiDoVeiculo(l.veiculo)} ${l.veiculo?.nome || "—"}`} />
            <Ranking titulo="👤 Por pessoa" linhas={resumo.porPessoa} rotulo={(l) => l.pessoa?.nome || "—"} />
          </div>

          <div className="flex gap-1 rounded-xl bg-gray-100 p-1">
            {[
              ["viagens", `🧭 Viagens (${dados.viagens.length})`],
              ["abastecimentos", `⛽ Abastecimentos (${dados.abastecimentos.length})`],
            ].map(([chave, rotulo]) => (
              <button
                key={chave}
                type="button"
                onClick={() => setMostrar(chave)}
                className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold ${mostrar === chave ? "bg-white shadow" : "text-gray-600"}`}
              >
                {rotulo}
              </button>
            ))}
          </div>

          {mostrar === "viagens" ? (
            dados.viagens.length === 0 ? (
              <p className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-sm">Nenhuma viagem nesse período.</p>
            ) : (
              <div className="space-y-2">
                {dados.viagens.map((v) => (
                  <CartaoViagem key={v.id} viagem={v} acoes={acoes} />
                ))}
              </div>
            )
          ) : dados.abastecimentos.length === 0 ? (
            <p className="rounded-2xl bg-white p-6 text-center text-gray-500 shadow-sm">
              Nenhum abastecimento nesse período. Abastecimentos entram pelo lançamento de gasto variável de combustível.
            </p>
          ) : (
            <div className="space-y-2">
              {dados.abastecimentos.map((a) => (
                <LinhaAbastecimento key={a.id} item={a} acoes={acoes} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ---------------- Detalhe de um veículo ----------------

function DetalheVeiculo({ veiculo, podeUsar, podeEditar, podeExcluir, onFechar, aoUsar, aoEditar, aoMudou }) {
  const [viagens, setViagens] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const situacao = situacaoDoVeiculo(veiculo);
  const avisos = avisosDoVeiculo(veiculo);
  const recarga = `${veiculo.km}-${veiculo.emUso}`;

  useEffect(() => {
    let vivo = true;
    const hoje = hojeBrasilia();
    api
      .get("/veiculos/viagens", { params: { inicio: somarDias(hoje, -59), fim: hoje, veiculoId: veiculo.id } })
      .then(({ data }) => vivo && setViagens(data.viagens || []))
      .catch(() => vivo && setViagens([]));
    return () => {
      vivo = false;
    };
  }, [veiculo.id, recarga]);

  const alternarParada = async () => {
    const parar = !veiculo.parada;
    const ok = await confirmar({
      title: parar ? `Parar ${veiculo.nome}?` : `Voltar ${veiculo.nome} ao uso?`,
      text: parar
        ? "Ninguém vai conseguir pegar até ele voltar ao uso (ex.: oficina, documento vencido). O histórico fica guardado."
        : "Ele volta a aparecer como livre para pegar.",
      confirmButtonText: parar ? "Parar" : "Voltar ao uso",
    });
    if (!ok) return;
    setOcupado(true);
    try {
      await api.put(`/veiculos/${veiculo.id}`, { parada: parar });
      aoMudou(parar ? `${veiculo.nome} está parado (fora de uso).` : `${veiculo.nome} voltou ao uso.`);
    } catch (error) {
      alertaErro("Não deu", mensagemDeErro(error, "Não foi possível mudar."));
    } finally {
      setOcupado(false);
    }
  };

  const excluir = async () => {
    const ok = await confirmar({
      title: `Excluir ${veiculo.nome}?`,
      text: "O veículo sai da frota. Se quiser só tirar de uso por um tempo (ex.: oficina), use “Parar”.",
      confirmButtonText: "Excluir",
    });
    if (!ok) return;
    setOcupado(true);
    try {
      try {
        await api.delete(`/veiculos/${veiculo.id}`);
      } catch (error) {
        const d = error?.response?.data;
        if (!d?.precisaConfirmar) throw error;
        const certeza = await confirmar({
          title: "Apagar junto o histórico?",
          html:
            `<p><b>${veiculo.nome}</b> tem <b>${d.movimentos}</b> registro(s) de uso (saídas, devoluções e abastecimentos). Eles serão <b>apagados</b> junto e não dá para desfazer.</p>` +
            (d.gastos ? `<p style="margin-top:8px">Os <b>${d.gastos}</b> gasto(s) lançados com ele continuam guardados, só sem o veículo.</p>` : "") +
            (d.emUso ? `<p style="margin-top:8px;color:#b91c1c"><b>Ele está em uso agora.</b></p>` : ""),
          confirmButtonText: "Sim, excluir tudo",
        });
        if (!certeza) return;
        await api.delete(`/veiculos/${veiculo.id}`, { params: { confirmar: 1 } });
      }
      aoMudou(`${veiculo.nome} excluído.`, true);
    } catch (error) {
      alertaErro("Não deu para excluir", mensagemDeErro(error, "Não foi possível excluir."));
    } finally {
      setOcupado(false);
    }
  };

  const kmTotal = (viagens || []).reduce((s, v) => s + (v.kmRodado || 0), 0);

  return (
    <Modal isOpen onClose={onFechar} title={`${emojiDoVeiculo(veiculo)} ${veiculo.nome}`} size="lg">
      <div className="space-y-4 text-left">
        <div className="flex flex-wrap items-center gap-2">
          <PillSituacao situacao={situacao} />
          <span className="text-sm text-gray-600">
            {tipoDoVeiculo(veiculo.tipo).rotulo} · {veiculo.modelo}
            {veiculo.placa ? ` · Placa ${veiculo.placa}` : ""}
          </span>
        </div>

        {veiculo.emUso && veiculo.comQuem && (
          <p className="rounded-xl bg-blue-50 px-3 py-2 text-sm text-blue-900">
            🔑 Com <b>{veiculo.comQuem.pessoa?.nome || "alguém"}</b> desde {diaHora(veiculo.comQuem.desde)} (há {duracao(minutosDesde(veiculo.comQuem.desde))}) · saiu com{" "}
            {kmBr(veiculo.comQuem.kmSaida)}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          <div className="rounded-xl bg-gray-50 px-3 py-2">
            <p className="text-[11px] font-semibold uppercase text-gray-400">Km atual</p>
            <p className="font-bold text-gray-800">{kmBr(veiculo.km)}</p>
          </div>
          <div className="rounded-xl bg-gray-50 px-3 py-2">
            <p className="text-[11px] font-semibold uppercase text-gray-400">Combustível</p>
            <MedidorCombustivel rotulo={veiculo.nivelCombustivel} />
          </div>
          <div className="rounded-xl bg-gray-50 px-3 py-2">
            <p className="text-[11px] font-semibold uppercase text-gray-400">Limpeza</p>
            <p className={`text-sm font-semibold ${precisaLimpar(veiculo.nivelLimpeza) ? "text-amber-700" : "text-gray-800"}`}>{textoLimpeza(veiculo.nivelLimpeza)}</p>
          </div>
          <div className="rounded-xl bg-gray-50 px-3 py-2">
            <p className="text-[11px] font-semibold uppercase text-gray-400">Estado</p>
            <p className={`text-sm font-semibold ${comAvaria(veiculo.estado) ? "text-red-700" : "text-gray-800"}`}>{textoEstado(veiculo.estado)}</p>
          </div>
        </div>

        {avisos.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {avisos.map((a) => (
              <span key={a.chave} className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.cor}`}>
                ⚠️ {a.texto}
              </span>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {podeUsar && !veiculo.parada && !veiculo.emUso && (
            <button type="button" onClick={() => aoUsar("pegar")} className="btn-primary">
              🔑 Pegar
            </button>
          )}
          {podeUsar && veiculo.emUso && (
            <button type="button" onClick={() => aoUsar("devolver")} className="btn-primary">
              ↩️ Devolver
            </button>
          )}
          {podeEditar && (
            <button type="button" onClick={aoEditar} className="btn-secondary">
              ✏️ Editar
            </button>
          )}
          {podeEditar && !veiculo.emUso && (
            <button type="button" onClick={alternarParada} disabled={ocupado} className="btn-secondary">
              {veiculo.parada ? "▶️ Voltar ao uso" : "⛔ Parar (fora de uso)"}
            </button>
          )}
          {podeExcluir && (
            <button type="button" onClick={excluir} disabled={ocupado} className="rounded-lg px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50">
              🗑️ Excluir
            </button>
          )}
        </div>

        <div>
          <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-bold text-gray-800">🧭 Viagens dos últimos 60 dias</p>
            {viagens && (
              <p className="text-sm text-gray-500">
                {viagens.length} viagem(ns) · {kmBr(kmTotal)} rodados
              </p>
            )}
          </div>
          {viagens === null ? (
            <p className="text-sm text-gray-500">Carregando...</p>
          ) : viagens.length === 0 ? (
            <p className="rounded-xl bg-gray-50 p-4 text-center text-sm text-gray-500">Nenhuma viagem registrada nos últimos 60 dias.</p>
          ) : (
            <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
              {viagens.map((v) => (
                <CartaoViagem key={v.id} viagem={v} mostrarVeiculo={false} />
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
