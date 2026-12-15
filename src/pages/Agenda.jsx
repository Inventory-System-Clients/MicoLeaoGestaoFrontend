import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageLoader } from "../components/Loading";
import { PageHeader, Modal } from "../components/UIComponents";
import { SelectBusca } from "../components/SelectBusca";
import { PontoRapido } from "../components/PontoRapido";
import { TarefaForm } from "../components/TarefaForm";
import { CartaoAgenda, ModalAcaoAgenda, ModalMudarDia } from "../components/AgendaTarefa";
import { SeloUrgencia, bordaUrgencia } from "../components/Urgencia";
import {
  ABERTAS,
  DIAS_CURTOS,
  diaCompleto,
  diaDaSemana,
  inicioDaSemana,
  rotuloDia,
  somarDias,
  tarefaNoDia,
} from "../utils/agenda";
import { BlocoCarro, ModalRepeticoes, ModalRotasAntigas } from "../components/AgendaExtras";
import { useAuth } from "../contexts/AuthContext";
import { pode, obterPerfil, usePerfis } from "../utils/perfis";
import { ICONE_TIPO, dataBr, hojeBrasilia, mensagemDeErro } from "../utils/tarefas";
import { rotuloMalote } from "../utils/malote";

// Agenda do dia (página de Rotas, desde 07/12/2026 — ver PLANO_AGENDA_DO_DIA.md).
// Não se monta mais rota: cada pessoa tem as tarefas de cada dia (visitas às
// lojas, malotes, manutenções, tarefas livres...). Ela mesma adiciona as
// dela; quem tem permissão adiciona para os outros. Arrastar para outro dia
// (ou "Mudar dia") muda a data também onde a tarefa está ligada (malote,
// manutenção, projeto...). Carro do dia: pegar e devolver aqui.

const ordenarDoDia = (a, b) =>
  Number(a.status === "FEITA") - Number(b.status === "FEITA") ||
  (a.ordem ?? 9999) - (b.ordem ?? 9999) ||
  String(a.hora || "99").localeCompare(String(b.hora || "99")) ||
  a.id - b.id;

export function Agenda() {
  usePerfis(); // nomes/cores dos perfis do cadastro
  const { usuario } = useAuth();
  const hoje = hojeBrasilia();
  const meuId = String(usuario?.id || "");
  const ehGestor = pode(usuario, "roteiros.verTodos", ["ADMIN", "DESENVOLVEDOR", "FUNCIONARIO_ESTOQUE", "FUNCIONARIO_CADASTRO"].includes(usuario?.role));
  const ehMotorista = !ehGestor && pode(usuario, "roteiros.executar", false);

  const [modo, setModo] = useState(() => localStorage.getItem("agenda.modo") || "dia");
  const [dia, setDia] = useState(hoje);
  const [pessoa, setPessoa] = useState(meuId);
  const [dados, setDados] = useState(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState(null); // { texto, desfazer? }
  const [ocupado, setOcupado] = useState(false);
  const [arrastando, setArrastando] = useState(null);
  const [alvoDia, setAlvoDia] = useState(null);
  const [mudarDia, setMudarDia] = useState(null); // { tarefa, data }
  const [acao, setAcao] = useState(null); // { acao, tarefa }
  const [detalheId, setDetalheId] = useState(null);
  const [nova, setNova] = useState(null); // inicial do formulário
  const [verRepeticoes, setVerRepeticoes] = useState(false);
  const [verRotasAntigas, setVerRotasAntigas] = useState(false);

  const semana = inicioDaSemana(dia);
  const diasDaSemana = useMemo(() => Array.from({ length: 7 }, (_, i) => somarDias(semana, i)), [semana]);

  const carregar = useCallback(
    async (silencioso = false) => {
      if (!silencioso) setCarregando(true);
      try {
        const { data } = await api.get("/agenda", { params: { inicio: semana, fim: somarDias(semana, 6), usuarioId: pessoa } });
        setDados(data);
        setErro("");
      } catch (error) {
        setErro(mensagemDeErro(error, "Erro ao carregar a agenda."));
      } finally {
        setCarregando(false);
      }
    },
    [semana, pessoa],
  );

  useEffect(() => {
    carregar();
  }, [carregar]);

  useEffect(() => {
    localStorage.setItem("agenda.modo", modo);
  }, [modo]);

  const tarefas = useMemo(() => dados?.tarefas || [], [dados]);
  const doDia = useCallback((d) => tarefas.filter((t) => tarefaNoDia(t, d)).sort(ordenarDoDia), [tarefas]);
  const atrasadas = useMemo(() => {
    const daSemana = tarefas.filter((t) => ABERTAS.includes(t.status) && (t.dataFim || t.data) < hoje);
    return [...(dados?.atrasadas || []), ...daSemana];
  }, [dados, tarefas, hoje]);
  const todasPorId = useMemo(() => new Map([...tarefas, ...(dados?.atrasadas || [])].map((t) => [t.id, t])), [tarefas, dados]);
  const detalhe = detalheId ? todasPorId.get(detalheId) : null;

  const verTodas = pessoa === "todos";
  const nomePessoa =
    pessoa === meuId ? usuario?.nome : (dados?.pessoas || []).find((p) => String(p.id) === pessoa)?.nome || "";

  // ---------- ações ----------

  const rodar = async (fn, texto) => {
    setOcupado(true);
    setErro("");
    try {
      await fn();
      if (texto) setAviso({ texto });
      await carregar(true);
    } catch (error) {
      setErro(mensagemDeErro(error, "Não foi possível fazer isso."));
    } finally {
      setOcupado(false);
    }
  };

  const moverDireto = async (tarefa, novaData) => {
    const antiga = tarefa.data;
    setOcupado(true);
    setErro("");
    try {
      await api.patch(`/tarefas/${tarefa.id}/mover`, { data: novaData });
      setAviso({
        texto: `“${tarefa.titulo}” foi para ${rotuloDia(novaData, hoje).toLowerCase()}.${tarefa.avisoAoMover ? ` ${tarefa.avisoAoMover}` : ""}`,
        desfazer: () => rodar(() => api.patch(`/tarefas/${tarefa.id}/mover`, { data: antiga }), "Voltou para o dia de antes."),
      });
      await carregar(true);
    } catch (error) {
      setErro(mensagemDeErro(error, "Não foi possível mudar o dia."));
    } finally {
      setOcupado(false);
    }
  };

  // Mudar de dia: o que muda outra tela (malote, manutenção...) pede confirmação
  const levarParaDia = (tarefa, novaData) => {
    if (!tarefa || !tarefa.pode?.mover || novaData === tarefa.data) return;
    if (tarefa.mudaOrigem) setMudarDia({ tarefa, data: novaData });
    else moverDireto(tarefa, novaData);
  };

  const agir = (qual, tarefa, extra) => {
    switch (qual) {
      case "aceitar":
        return rodar(() => api.post(`/tarefas/${tarefa.id}/aceitar`), "Tarefa aceita. 👍");
      case "feito":
        // Visita sem nada a pedir: um toque só (dá para desfazer)
        if (tarefa.tipo === "VISITAR_LOJA" && !tarefa.pedeNoFeito) {
          return rodar(() => api.post(`/tarefas/${tarefa.id}/feito`, {}), "Visita feita. ✅");
        }
        return setAcao({ acao: "feito", tarefa });
      case "mudarDia":
        return setMudarDia({ tarefa, data: tarefa.data });
      case "editar":
      case "recusar":
      case "cancelar":
        return setAcao({ acao: qual, tarefa });
      case "chegada":
        return rodar(() => api.patch(`/agenda/visitas/${tarefa.id}/chegada`, {}), "Chegada marcada. 📍");
      case "desfazerChegada":
        return rodar(() => api.patch(`/agenda/visitas/${tarefa.id}/chegada`, { desfazer: true }), "Chegada desfeita.");
      case "saida":
        return rodar(() => api.patch(`/agenda/visitas/${tarefa.id}/saida`, {}), "Saída marcada. 🚪");
      case "desfazerSaida":
        return rodar(() => api.patch(`/agenda/visitas/${tarefa.id}/saida`, { desfazer: true }), "Saída desfeita.");
      case "reabrir":
        return rodar(() => api.patch(`/agenda/visitas/${tarefa.id}/reabrir`, {}), "A visita voltou a ficar aberta.");
      case "recolherMalote":
        return rodar(() => api.post(`/tarefas/${extra.tarefaId}/feito`, {}), `Malote ${rotuloMalote(extra)} recolhido. 👜`);
      case "praHoje":
        return levarParaDia(tarefa, hoje);
      case "urgencia":
        return rodar(() => api.patch(`/tarefas/${tarefa.id}/urgencia`, { urgencia: extra }), "Urgência mudada.");
      default:
        return null;
    }
  };

  // Nova ordem do dia (arrastar sobre outra tarefa, ou ▲▼)
  const salvarOrdem = (ids) => rodar(() => api.patch("/tarefas/ordem", { ids }));
  const movimentaveisDoDia = (d) => doDia(d).filter((t) => t.pode?.mover && t.data === d && t.status !== "FEITA");

  const soltarSobre = (alvo) => {
    const tarefa = arrastando;
    setArrastando(null);
    if (!tarefa || tarefa.id === alvo.id) return;
    if (!tarefaNoDia(tarefa, dia)) return levarParaDia(tarefa, dia);
    const lista = movimentaveisDoDia(dia).map((t) => t.id).filter((id) => id !== tarefa.id);
    const posicao = lista.indexOf(alvo.id);
    lista.splice(posicao < 0 ? lista.length : posicao, 0, tarefa.id);
    salvarOrdem(lista);
  };

  const trocar = (tarefa, direcao) => {
    const lista = movimentaveisDoDia(dia).map((t) => t.id);
    const i = lista.indexOf(tarefa.id);
    const j = i + direcao;
    if (i < 0 || j < 0 || j >= lista.length) return;
    [lista[i], lista[j]] = [lista[j], lista[i]];
    salvarOrdem(lista);
  };

  // Soltar num dia (coluna da semana ou dia da faixa)
  const zonaDeSoltar = (d) => ({
    onDragOver: (e) => {
      if (!arrastando) return;
      e.preventDefault();
      setAlvoDia(d);
    },
    onDragLeave: () => setAlvoDia((atual) => (atual === d ? null : atual)),
    onDrop: (e) => {
      e.preventDefault();
      setAlvoDia(null);
      const tarefa = arrastando;
      setArrastando(null);
      levarParaDia(tarefa, d);
    },
  });

  const abrirNova = (data = dia) =>
    setNova({
      data,
      responsaveisIds: pessoa === "todos" || pessoa === "sem" ? [] : [pessoa],
    });

  if (carregando && !dados) return <PageLoader />;

  // ---------- partes da tela ----------

  const opcoesPessoa = dados?.podeVerTodos
    ? [
        { valor: meuId, rotulo: "🙋 Minha agenda" },
        { valor: "todos", rotulo: "👥 Todas as pessoas" },
        { valor: "sem", rotulo: "❓ Sem ninguém" },
        ...(dados.pessoas || [])
          .filter((p) => String(p.id) !== meuId)
          .map((p) => ({ valor: String(p.id), rotulo: p.nome, detalhe: obterPerfil(p.role).curto })),
      ]
    : [];

  const contarAbertas = (d) => doDia(d).filter((t) => ABERTAS.includes(t.status)).length;
  const contarFeitas = (d) => doDia(d).filter((t) => t.status === "FEITA").length;

  const navegar = (passos) => setDia((d) => somarDias(d, modo === "semana" ? passos * 7 : passos));

  const cartao = (tarefa, extra = {}) => (
    <CartaoAgenda
      key={tarefa.id}
      tarefa={tarefa}
      mostrarPessoas={verTodas}
      podeVerTodos={Boolean(dados?.podeVerTodos)}
      ocupado={ocupado}
      aoAgir={agir}
      aoAbrir={(t) => setDetalheId(t.id)}
      arrastavel={Boolean(tarefa.pode?.mover)}
      aoArrastar={setArrastando}
      {...extra}
    />
  );

  const listaDoDia = doDia(dia);
  const abertasDoDia = listaDoDia.filter((t) => t.status !== "FEITA");
  const feitasDoDia = listaDoDia.filter((t) => t.status === "FEITA");
  const ordenaveis = movimentaveisDoDia(dia).map((t) => t.id);

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern pb-24">
      <Navbar />
      <main className="mx-auto max-w-6xl space-y-4 px-4 py-8 sm:px-6 lg:px-8">
        {ehMotorista && <PontoRapido />}
        <PageHeader
          title={pessoa === meuId ? "Minha agenda" : "Agenda do dia"}
          subtitle="O que cada pessoa tem para fazer em cada dia. Arraste uma tarefa para outro dia (ou use “Mudar dia”): a data muda também onde ela está ligada."
          icon="🗓️"
          action={
            <button type="button" onClick={() => abrirNova()} className="btn-primary">
              ➕ Nova tarefa
            </button>
          }
        />

        {/* Barra: pessoa, dia/semana, navegação */}
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-white p-2 shadow-sm">
          {dados?.podeVerTodos && (
            <div className="min-w-[220px] flex-1 sm:flex-none">
              <SelectBusca opcoes={opcoesPessoa} valor={pessoa} aoMudar={(v) => setPessoa(v || meuId)} placeholder="Agenda de quem?" />
            </div>
          )}
          <div className="flex rounded-xl bg-gray-100 p-1">
            {[
              ["dia", "Dia"],
              ["semana", "Semana"],
            ].map(([valor, rotulo]) => (
              <button
                key={valor}
                type="button"
                onClick={() => setModo(valor)}
                className={`rounded-lg px-3 py-1.5 text-sm font-bold ${modo === valor ? "bg-gray-900 text-white" : "text-gray-600"}`}
              >
                {rotulo}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => navegar(-1)} className="rounded-lg px-3 py-1.5 text-lg font-bold text-gray-600 hover:bg-gray-100" aria-label="Anterior">
              ‹
            </button>
            <button
              type="button"
              onClick={() => setDia(hoje)}
              className={`rounded-lg px-3 py-1.5 text-sm font-bold ${dia === hoje ? "bg-primary/10 text-primary" : "text-gray-700 hover:bg-gray-100"}`}
            >
              Hoje
            </button>
            <button type="button" onClick={() => navegar(1)} className="rounded-lg px-3 py-1.5 text-lg font-bold text-gray-600 hover:bg-gray-100" aria-label="Próximo">
              ›
            </button>
          </div>
          <span className="text-sm font-semibold text-gray-700">
            {modo === "semana" ? `${dataBr(semana).slice(0, 5)} a ${dataBr(somarDias(semana, 6))}` : diaCompleto(dia)}
          </span>
          <span className="flex-1" />
          <button type="button" onClick={() => setVerRepeticoes(true)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-indigo-700 hover:bg-indigo-50">
            🔁 Repetições
          </button>
          <button type="button" onClick={() => setVerRotasAntigas(true)} className="rounded-lg px-3 py-1.5 text-sm font-semibold text-gray-500 hover:bg-gray-100">
            📜 Rotas antigas
          </button>
        </div>

        {erro && (
          <div className="flex justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            <span>{erro}</span>
            <button type="button" onClick={() => setErro("")}>
              ✕
            </button>
          </div>
        )}
        {aviso && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
            <span>{aviso.texto}</span>
            <span className="flex items-center gap-3">
              {aviso.desfazer && (
                <button
                  type="button"
                  disabled={ocupado}
                  onClick={() => {
                    const desfazer = aviso.desfazer;
                    setAviso(null);
                    desfazer();
                  }}
                  className="font-black underline"
                >
                  Desfazer
                </button>
              )}
              <button type="button" onClick={() => setAviso(null)}>
                ✕
              </button>
            </span>
          </div>
        )}

        {dados?.carro && (
          <BlocoCarro
            carro={dados.carro}
            podeUsar={dados.podeUsarCarro}
            nomePessoa={nomePessoa}
            dias={modo === "semana" ? diasDaSemana : [dia]}
            aoMudar={(texto) => {
              setAviso({ texto });
              carregar(true);
            }}
          />
        )}

        {/* Atrasadas */}
        {atrasadas.length > 0 && (modo === "semana" || dia >= hoje) && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3">
            <p className="mb-2 text-sm font-black text-rose-800">⏰ Ficaram para trás ({atrasadas.length})</p>
            <ul className="space-y-1">
              {atrasadas.map((t) => (
                <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm shadow-sm" style={bordaUrgencia(t.urgencia)}>
                  <SeloUrgencia valor={t.urgencia} curto />
                  <span>{ICONE_TIPO[t.tipo] || "📝"}</span>
                  <button type="button" onClick={() => setDetalheId(t.id)} className="flex-1 text-left font-semibold text-gray-800 hover:underline">
                    {t.titulo}
                    <span className="block text-xs font-normal text-rose-600">
                      era para {rotuloDia(t.dataFim || t.data, hoje).toLowerCase()}
                      {verTodas && t.pessoas?.length ? ` · 👤 ${t.pessoas.map((p) => p.nome.split(" ")[0]).join(", ")}` : ""}
                    </span>
                  </button>
                  {t.pode?.feito && (
                    <button type="button" disabled={ocupado} onClick={() => agir("feito", t)} className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white">
                      ✅ Feito
                    </button>
                  )}
                  {t.pode?.mover && (
                    <button type="button" disabled={ocupado} onClick={() => agir("praHoje", t)} className="rounded-lg bg-gray-900 px-2.5 py-1 text-xs font-bold text-white">
                      ➡ Para hoje
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {modo === "semana" ? (
          // ---------- Semana ----------
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-7">
            {diasDaSemana.map((d) => {
              const lista = doDia(d);
              const passado = d < hoje;
              return (
                <div
                  key={d}
                  {...zonaDeSoltar(d)}
                  className={`flex min-h-[140px] flex-col rounded-2xl border p-2 transition ${
                    alvoDia === d
                      ? "border-primary bg-primary/5 ring-2 ring-primary"
                      : d === hoje
                        ? "border-primary/40 bg-white shadow"
                        : passado
                          ? "border-gray-100 bg-gray-50/80"
                          : "border-gray-100 bg-white/90"
                  }`}
                >
                  <div className="mb-2 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setDia(d);
                        setModo("dia");
                      }}
                      className={`text-left text-sm font-black hover:underline ${d === hoje ? "text-primary" : passado ? "text-gray-400" : "text-gray-800"}`}
                      title="Ver o dia"
                    >
                      {rotuloDia(d, hoje)}
                      <span className="block text-[11px] font-semibold text-gray-400">{dataBr(d).slice(0, 5)}</span>
                    </button>
                    <button type="button" onClick={() => abrirNova(d)} className="rounded-full px-2 text-lg font-bold text-gray-400 hover:bg-gray-100 hover:text-primary" title="Adicionar neste dia">
                      +
                    </button>
                  </div>
                  <div className="flex flex-1 flex-col gap-1.5">
                    {lista.map((t) => cartao(t, { compacto: true }))}
                    {lista.length === 0 && <p className="py-3 text-center text-xs text-gray-300">—</p>}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          // ---------- Dia ----------
          <>
            <div className="grid grid-cols-7 gap-1 rounded-2xl bg-white p-1 shadow-sm">
              {diasDaSemana.map((d) => {
                const abertas = contarAbertas(d);
                const feitas = contarFeitas(d);
                return (
                  <button
                    key={d}
                    type="button"
                    {...zonaDeSoltar(d)}
                    onClick={() => setDia(d)}
                    className={`rounded-xl px-1 py-2 text-center transition ${
                      alvoDia === d
                        ? "bg-primary/10 ring-2 ring-primary"
                        : d === dia
                          ? "bg-gray-900 text-white"
                          : d === hoje
                            ? "bg-primary/10 text-primary"
                            : "text-gray-600 hover:bg-gray-100"
                    }`}
                  >
                    <span className="block text-[11px] font-bold uppercase">{d === hoje ? "Hoje" : DIAS_CURTOS[diaDaSemana(d)]}</span>
                    <span className="block text-sm font-black">{dataBr(d).slice(0, 2)}</span>
                    <span className="mt-0.5 block text-[10px] font-semibold opacity-80">
                      {abertas ? (
                        <>
                          {abertas}
                          <span className="hidden sm:inline"> a fazer</span>
                        </>
                      ) : feitas ? (
                        "✔"
                      ) : (
                        "·"
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
            <p className="hidden text-center text-xs text-gray-400 sm:block">Dica: arraste uma tarefa para um dia acima para mudar o dia, ou sobre outra tarefa para mudar a ordem.</p>

            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2 className="text-2xl font-black text-gray-900">{rotuloDia(dia, hoje)}</h2>
                <p className="text-sm text-gray-500">
                  {diaCompleto(dia)} · {abertasDoDia.length} a fazer{feitasDoDia.length ? ` · ${feitasDoDia.length} feita${feitasDoDia.length > 1 ? "s" : ""}` : ""}
                </p>
              </div>
              <button type="button" onClick={() => abrirNova(dia)} className="btn-secondary px-3 py-2 text-sm">
                ➕ Adicionar neste dia
              </button>
            </div>

            {listaDoDia.length === 0 && (
              <div className="rounded-2xl border border-dashed border-gray-300 bg-white/60 p-8 text-center text-sm text-gray-500">
                Nada marcado para este dia.
                <button type="button" onClick={() => abrirNova(dia)} className="mt-2 block w-full font-bold text-primary hover:underline">
                  ➕ Adicionar uma tarefa
                </button>
              </div>
            )}

            <div className="space-y-3">
              {abertasDoDia.map((t) => {
                const i = ordenaveis.indexOf(t.id);
                return cartao(t, {
                  aoSoltarSobre: arrastando ? soltarSobre : undefined,
                  subir: i > 0 ? () => trocar(t, -1) : undefined,
                  descer: i >= 0 && i < ordenaveis.length - 1 ? () => trocar(t, 1) : undefined,
                });
              })}
            </div>

            {feitasDoDia.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-black uppercase tracking-wide text-emerald-700">✔ Feitas ({feitasDoDia.length})</p>
                {feitasDoDia.map((t) => cartao(t))}
              </div>
            )}
          </>
        )}
      </main>

      {/* Detalhes (semana / atrasadas) */}
      <Modal isOpen={Boolean(detalhe)} onClose={() => setDetalheId(null)} title={detalhe ? `${rotuloDia(detalhe.data, hoje)} · ${detalhe.tipoNome}` : ""} size="md">
        {detalhe && (
          <CartaoAgenda
            tarefa={detalhe}
            mostrarPessoas
            podeVerTodos={Boolean(dados?.podeVerTodos)}
            ocupado={ocupado}
            aoAgir={(qual, t, extra) => {
              if (["mudarDia", "editar", "recusar", "cancelar"].includes(qual) || (qual === "feito" && t.tipo !== "VISITAR_LOJA")) setDetalheId(null);
              agir(qual, t, extra);
            }}
          />
        )}
      </Modal>

      {mudarDia && (
        <ModalMudarDia
          tarefa={mudarDia.tarefa}
          dataInicial={mudarDia.data}
          hoje={hoje}
          onFechar={() => setMudarDia(null)}
          onMovida={(_, antiga) => {
            const { tarefa } = mudarDia;
            setMudarDia(null);
            setAviso({
              texto: `“${tarefa.titulo}” mudou de dia.${tarefa.mudaOrigem && tarefa.origemNome ? ` Mudou também em ${tarefa.origemNome}.` : ""}`,
              desfazer: tarefa.mudaOrigem ? undefined : () => rodar(() => api.patch(`/tarefas/${tarefa.id}/mover`, { data: antiga }), "Voltou para o dia de antes."),
            });
            carregar(true);
          }}
        />
      )}

      {acao && (
        <ModalAcaoAgenda
          acao={acao.acao}
          tarefa={acao.tarefa}
          onFechar={() => setAcao(null)}
          onFeito={(resposta) => {
            const textos = {
              feito: resposta?.resultado?.mensagem ? `Feita. ${resposta.resultado.mensagem}` : "Tarefa feita. ✅",
              recusar: "Tarefa recusada.",
              editar: "Tarefa salva.",
              cancelar: "Tarefa cancelada.",
            };
            setAviso({ texto: textos[acao.acao] });
            setAcao(null);
            carregar(true);
          }}
        />
      )}

      <TarefaForm
        aberto={Boolean(nova)}
        inicial={nova}
        permitirRepetir
        titulo="➕ Nova tarefa na agenda"
        onFechar={() => setNova(null)}
        onSalva={(salva) => {
          setAviso({ texto: salva?.diasTexto ? `Repetição criada: ${salva.diasTexto}. 🔁` : "Tarefa adicionada à agenda. ✅" });
          carregar(true);
        }}
      />

      {verRepeticoes && (
        <ModalRepeticoes usuarioId={pessoa === "sem" ? meuId : pessoa} onFechar={() => setVerRepeticoes(false)} aoMudar={() => carregar(true)} />
      )}
      {verRotasAntigas && <ModalRotasAntigas onFechar={() => setVerRotasAntigas(false)} />}
      <Footer />
    </div>
  );
}

export default Agenda;
