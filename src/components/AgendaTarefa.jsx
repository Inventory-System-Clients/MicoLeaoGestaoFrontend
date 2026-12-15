import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import { Modal } from "./UIComponents";
import { SeletorPessoas } from "./SeletorPessoas";
import { CampoDinheiro } from "./CampoDinheiro";
import { SeloUrgencia, SeletorUrgencia, URGENCIAS, bordaUrgencia } from "./Urgencia";
import { ICONE_TIPO, TIPOS_SEM_ACAO, dataBr, linkDoLugar, mensagemDeErro } from "../utils/tarefas";
import { ABERTAS, STATUS_AGENDA, diaCompleto, horaBr, somarDias } from "../utils/agenda";

const urgenciaNome = (valor) => ({ MEDIA: "média", ALTA: "alta" })[valor] || "baixa";

// Agenda do dia (página de Rotas): cartão da tarefa, detalhes da visita e as
// janelas de mudar dia / feito / recusar / editar / cancelar.

const ACOES_HISTORICO = {
  CRIADA: "Criada",
  ACEITA: "Aceita",
  RECUSADA: "Recusada",
  FEITA: "Feita",
  CANCELADA: "Cancelada",
  EDITADA: "Editada",
  MOVIDA: "Mudou de dia",
  CHEGOU: "Chegou na loja",
  SAIU: "Saiu da loja",
  REABERTA: "Reaberta",
};

// ---------------- Ir até um lugar ----------------

export function LugarDaTarefa({ dados }) {
  const link = linkDoLugar(dados || {});
  if (!link) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-sky-50 p-3 text-sm">
      <p className="min-w-0 flex-1 text-gray-700">
        📍 {dados.local && <b>{dados.local}</b>}
        {dados.local && dados.endereco ? " · " : ""}
        {dados.endereco || (!dados.local ? "Lugar marcado no mapa" : "")}
      </p>
      <a
        href={link}
        target="_blank"
        rel="noreferrer"
        className="shrink-0 rounded-lg bg-sky-600 px-3 py-2 text-sm font-bold text-white hover:bg-sky-700"
      >
        🗺️ Abrir no Maps
      </a>
    </div>
  );
}

// ---------------- Visita à loja ----------------

function DetalhesVisita({ tarefa, podeMexer, aoAgir, ocupado }) {
  const detalhes = tarefa.visitaDetalhes;
  const visita = tarefa.visita || {};
  if (!detalhes) return null;
  const aberta = ABERTAS.includes(tarefa.status);
  const loja = detalhes.loja;
  return (
    <div className="mt-2 space-y-2 rounded-xl bg-gray-50 p-3 text-sm">
      {loja && (loja.endereco || loja.cidade) && (
        <p className="text-xs text-gray-600">
          📍 {[loja.endereco, loja.cidade].filter(Boolean).join(" · ")}{" "}
          <a
            className="font-semibold text-sky-700 hover:underline"
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([loja.nome, loja.endereco, loja.cidade].filter(Boolean).join(", "))}`}
            target="_blank"
            rel="noreferrer"
          >
            Abrir no mapa
          </a>
        </p>
      )}

      {detalhes.estaAqui && (
        <p className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-black text-emerald-800">
          🟢 Está nesta loja agora
        </p>
      )}

      {(visita.chegadaEm || visita.saidaEm) && (
        <p className="text-xs text-gray-700">
          {visita.chegadaEm && (
            <>
              Chegou <b>{horaBr(visita.chegadaEm)}</b>
              {visita.chegadaOrigem === "MOVIMENTACAO" ? " (pela movimentação)" : visita.chegadaOrigem === "ENTREGA" ? " (no feito)" : ""}
            </>
          )}
          {visita.saidaEm && (
            <>
              {" · "}Saiu <b>{horaBr(visita.saidaEm)}</b>
            </>
          )}
        </p>
      )}

      {detalhes.envios.length > 0 && (
        <div>
          <p className="text-xs font-black uppercase tracking-wide text-gray-500">📦 Levar</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {detalhes.envios.flatMap((envio) =>
              envio.lacres.length
                ? envio.lacres.map((lacre) => (
                    <span key={lacre.id} className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-gray-700 ring-1 ring-gray-200">
                      🔒 Lacre {lacre.numero}
                      {lacre.conferido ? " ✔" : ""}
                    </span>
                  ))
                : [
                    <span key={`e${envio.id}`} className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-gray-700 ring-1 ring-gray-200">
                      Envio #{envio.id}
                      {envio.despachado ? "" : " (ainda não saiu)"}
                    </span>,
                  ],
            )}
          </div>
          {detalhes.premios.length > 0 && (
            <p className="mt-1 text-xs text-gray-600">
              {detalhes.premios.map((p) => `${p.emoji} ${p.quantidade} ${p.nome}`).join(" · ")}
            </p>
          )}
        </div>
      )}

      {detalhes.malotes.length > 0 && (
        <div>
          <p className="text-xs font-black uppercase tracking-wide text-gray-500">👜 Malotes para recolher aqui</p>
          <ul className="mt-1 space-y-1">
            {detalhes.malotes.map((malote) => (
              <li key={malote.tarefaId} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2 py-1 ring-1 ring-amber-200">
                <span className="text-xs">
                  {malote.numeroMalote ? (
                    <>Malote <b>{malote.numeroMalote}</b> · lacre <b>{malote.numeroLacre}</b></>
                  ) : (
                    <>Lacre <b>{malote.numeroLacre}</b></>
                  )}
                  {malote.data < tarefa.data ? <span className="text-rose-600"> · era para {dataBr(malote.data)}</span> : null}
                </span>
                {malote.podeRecolher && (
                  <button
                    type="button"
                    disabled={ocupado}
                    onClick={() => aoAgir("recolherMalote", malote)}
                    className="rounded-lg bg-amber-500 px-2 py-1 text-xs font-bold text-white hover:bg-amber-600"
                  >
                    ✔ Recolhido
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {podeMexer && (
        <div className="flex flex-wrap gap-2 pt-1">
          {aberta && !visita.chegadaEm && (
            <button type="button" disabled={ocupado} onClick={() => aoAgir("chegada")} className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-700">
              📍 Cheguei
            </button>
          )}
          {/* Saí: também depois do feito (saiu da loja depois de entregar) */}
          {visita.chegadaEm && !visita.saidaEm && tarefa.status !== "CANCELADA" && (
            <button type="button" disabled={ocupado} onClick={() => aoAgir("saida")} className="rounded-lg bg-gray-800 px-3 py-1.5 text-xs font-bold text-white hover:bg-black">
              🚪 Saí
            </button>
          )}
          {aberta && visita.chegadaEm && !visita.saidaEm && (
            <button type="button" disabled={ocupado} onClick={() => aoAgir("desfazerChegada")} className="px-2 py-1.5 text-xs font-semibold text-gray-500 hover:underline">
              Desfazer chegada
            </button>
          )}
          {visita.saidaEm && tarefa.status !== "CANCELADA" && (
            <button type="button" disabled={ocupado} onClick={() => aoAgir("desfazerSaida")} className="px-2 py-1.5 text-xs font-semibold text-gray-500 hover:underline">
              Desfazer saída
            </button>
          )}
          {tarefa.status === "FEITA" && (
            <button type="button" disabled={ocupado} onClick={() => aoAgir("reabrir")} className="px-2 py-1.5 text-xs font-semibold text-gray-500 hover:underline">
              ↩ Desfazer feito
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------- Cartão da tarefa ----------------

// compacto: na semana (toque abre os detalhes). Completo: no dia e na janela.
export function CartaoAgenda({
  tarefa,
  compacto = false,
  mostrarPessoas = false,
  podeVerTodos = false,
  ocupado = false,
  aoAgir,
  aoAbrir,
  arrastavel = false,
  aoArrastar,
  aoSoltarSobre,
  subir,
  descer,
}) {
  const [verHistorico, setVerHistorico] = useState(false);
  const [trocarUrgencia, setTrocarUrgencia] = useState(false);
  const [sobre, setSobre] = useState(false);
  const status = STATUS_AGENDA[tarefa.status] || STATUS_AGENDA.ACEITA;
  const icone = ICONE_TIPO[tarefa.tipo] || "📝";
  const pessoas = (tarefa.pessoas || []).map((p) => p.nome?.split(" ")[0]).filter(Boolean);
  const feita = tarefa.status === "FEITA";
  const podeMexerNaVisita = tarefa.tipo === "VISITAR_LOJA" && (tarefa.visitaDetalhes?.souDaVisita || podeVerTodos);

  const arrasto = arrastavel
    ? {
        draggable: true,
        onDragStart: (e) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", String(tarefa.id));
          aoArrastar?.(tarefa);
        },
        onDragEnd: () => aoArrastar?.(null),
      }
    : {};
  const soltar = aoSoltarSobre
    ? {
        onDragOver: (e) => {
          e.preventDefault();
          setSobre(true);
        },
        onDragLeave: () => setSobre(false),
        onDrop: (e) => {
          e.preventDefault();
          e.stopPropagation();
          setSobre(false);
          aoSoltarSobre(tarefa);
        },
      }
    : {};

  if (compacto) {
    return (
      <button
        type="button"
        {...arrasto}
        onClick={() => aoAbrir?.(tarefa)}
        className={`group w-full rounded-lg border border-gray-100 border-l-4 bg-white px-2 py-1.5 text-left shadow-sm transition hover:shadow ${status.borda} ${
          feita ? "opacity-60" : ""
        } ${arrastavel ? "cursor-grab active:cursor-grabbing" : ""}`}
        title={`${tarefa.titulo} · ${status.nome} · urgência ${urgenciaNome(tarefa.urgencia)}`}
        style={bordaUrgencia(tarefa.urgencia)}
      >
        <span className="flex items-start gap-1 text-xs">
          <SeloUrgencia valor={tarefa.urgencia} curto className="!px-1 !py-0 text-[10px]" />
          <span>{icone}</span>
          <span className={`line-clamp-2 flex-1 font-semibold text-gray-800 ${feita ? "line-through" : ""}`}>
            {tarefa.hora ? <b className="text-gray-500">{tarefa.hora} </b> : null}
            {tarefa.titulo}
          </span>
        </span>
        {(mostrarPessoas && pessoas.length > 0) || tarefa.visitaDetalhes?.estaAqui || tarefa.origemNome ? (
          <span className="mt-0.5 block truncate text-[10px] text-gray-500">
            {tarefa.visitaDetalhes?.estaAqui ? "🟢 aqui agora · " : ""}
            {mostrarPessoas && pessoas.length ? `👤 ${pessoas.join(", ")}` : ""}
            {!mostrarPessoas && tarefa.origemNome ? `🔗 ${tarefa.origemNome}` : ""}
          </span>
        ) : null}
      </button>
    );
  }

  const botao = "rounded-lg px-3 py-1.5 text-xs font-bold";
  return (
    <div
      {...soltar}
      className={`rounded-2xl border border-gray-100 border-l-4 bg-white p-3 shadow-sm transition ${status.borda} ${sobre ? "ring-2 ring-primary" : ""} ${
        feita ? "bg-gray-50/80" : ""
      }`}
      style={bordaUrgencia(tarefa.urgencia)}
    >
      <div className="flex items-start gap-2" {...arrasto}>
        {arrastavel && (
          <span className="mt-1 hidden cursor-grab select-none text-gray-300 hover:text-gray-500 sm:block" title="Arraste para outro dia ou para mudar a ordem">
            ⠿
          </span>
        )}
        <span className="text-2xl leading-none">{icone}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {tarefa.pode?.urgencia ? (
              <button type="button" onClick={() => setTrocarUrgencia((v) => !v)} title="Mudar a urgência">
                <SeloUrgencia valor={tarefa.urgencia} />
              </button>
            ) : (
              <SeloUrgencia valor={tarefa.urgencia} />
            )}
            {tarefa.hora && <span className="rounded bg-gray-900 px-1.5 py-0.5 text-xs font-black text-white">{tarefa.hora}</span>}
            <h4 className={`font-black text-gray-900 ${feita ? "text-gray-500 line-through" : ""}`}>{tarefa.titulo}</h4>
          </div>
          <p className="mt-0.5 text-xs text-gray-500">
            {tarefa.tipoNome}
            {tarefa.codigo ? ` · ${tarefa.codigo}` : ""}
            {tarefa.dataFim ? ` · de ${dataBr(tarefa.data)} até ${dataBr(tarefa.dataFim)}` : ""}
            {(mostrarPessoas || pessoas.length > 1) && pessoas.length ? ` · 👤 ${pessoas.join(", ")}` : ""}
            {!pessoas.length ? " · 👥 sem ninguém" : ""}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-black ${status.classe}`}>{status.nome}</span>
      </div>

      {trocarUrgencia && tarefa.pode?.urgencia && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-gray-50 px-2 py-1.5 text-xs">
          <span className="font-semibold text-gray-600">Urgência:</span>
          {URGENCIAS.map((u) => (
            <button
              key={u.valor}
              type="button"
              disabled={ocupado}
              onClick={() => {
                setTrocarUrgencia(false);
                if (u.valor !== (tarefa.urgencia || "BAIXA")) aoAgir("urgencia", tarefa, u.valor);
              }}
              className={`rounded-full border px-2 py-0.5 font-bold ${u.fundo} ${u.valor === (tarefa.urgencia || "BAIXA") ? "ring-2 ring-offset-1" : "opacity-70"}`}
            >
              {u.bolinha} {u.nome}
            </button>
          ))}
        </div>
      )}

      {tarefa.origemNome && (
        <p className="mt-2 flex flex-wrap items-center gap-1 text-xs text-indigo-800">
          <span className="rounded-full bg-indigo-50 px-2 py-0.5 font-semibold">🔗 Vem de: {tarefa.origemNome}</span>
          {tarefa.origemLink && (
            <Link to={tarefa.origemLink} className="font-bold text-indigo-700 hover:underline">
              Abrir ↗
            </Link>
          )}
        </p>
      )}
      {tarefa.descricao && <p className="mt-2 whitespace-pre-line text-sm text-gray-700">{tarefa.descricao}</p>}
      {tarefa.status === "RECUSADA" && tarefa.motivoRecusa && <p className="mt-2 text-xs text-rose-700">Motivo: {tarefa.motivoRecusa}</p>}
      {feita && (tarefa.feitaPor || tarefa.resultado) && (
        <p className="mt-1 text-xs text-emerald-700">
          ✔ {tarefa.feitaPor ? `Feita por ${tarefa.feitaPor.nome}` : "Feita"}
          {tarefa.resultado?.mensagem ? ` · ${tarefa.resultado.mensagem}` : ""}
        </p>
      )}

      {tarefa.tipo === "VISITAR_LOJA" && (
        <DetalhesVisita tarefa={tarefa} podeMexer={podeMexerNaVisita} aoAgir={(acao, extra) => aoAgir(acao, tarefa, extra)} ocupado={ocupado} />
      )}

      {tarefa.tipo === "IR_LOCAL" && <LugarDaTarefa dados={tarefa.dados} />}

      {tarefa.soNaOrigem && ABERTAS.includes(tarefa.status) && (
        <p className="mt-2 rounded-lg bg-amber-50 px-2 py-1.5 text-xs text-amber-900">
          ℹ️ Aceitar e concluir são na tela de {tarefa.origemNome}.{" "}
          {tarefa.origemLink && (
            <Link to={tarefa.origemLink} className="font-bold underline">
              Ir para lá
            </Link>
          )}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {tarefa.pode?.aceitar && (
          <button type="button" disabled={ocupado} onClick={() => aoAgir("aceitar", tarefa)} className={`${botao} bg-sky-600 text-white hover:bg-sky-700`}>
            👍 Aceitar
          </button>
        )}
        {tarefa.pode?.feito && (
          <button type="button" disabled={ocupado} onClick={() => aoAgir("feito", tarefa)} className={`${botao} bg-emerald-600 text-white hover:bg-emerald-700`}>
            ✅ Feito
          </button>
        )}
        {tarefa.pode?.mover && (
          <button type="button" disabled={ocupado} onClick={() => aoAgir("mudarDia", tarefa)} className={`${botao} bg-gray-100 text-gray-800 hover:bg-gray-200`}>
            📅 Mudar dia
          </button>
        )}
        {subir && (
          <button type="button" onClick={subir} className="px-1 text-gray-400 hover:text-gray-700" title="Subir">
            ▲
          </button>
        )}
        {descer && (
          <button type="button" onClick={descer} className="px-1 text-gray-400 hover:text-gray-700" title="Descer">
            ▼
          </button>
        )}
        <span className="flex-1" />
        {tarefa.pode?.editar && (
          <button type="button" onClick={() => aoAgir("editar", tarefa)} className="text-xs font-semibold text-gray-600 hover:underline">
            ✏️ Editar
          </button>
        )}
        {tarefa.pode?.recusar && (
          <button type="button" onClick={() => aoAgir("recusar", tarefa)} className="text-xs font-semibold text-rose-600 hover:underline">
            Não vou fazer
          </button>
        )}
        {tarefa.pode?.cancelar && (
          <button type="button" onClick={() => aoAgir("cancelar", tarefa)} className="text-xs font-semibold text-rose-600 hover:underline">
            Cancelar
          </button>
        )}
        {(tarefa.historico || []).length > 0 && (
          <button type="button" onClick={() => setVerHistorico((v) => !v)} className="text-xs font-semibold text-gray-500 hover:underline">
            {verHistorico ? "Esconder histórico" : "📜 Histórico"}
          </button>
        )}
      </div>

      {verHistorico && (
        <ol className="mt-2 space-y-1 border-l-2 border-gray-100 pl-3 text-xs text-gray-600">
          {[...(tarefa.historico || [])].reverse().map((item, indice) => (
            <li key={indice}>
              <b>{new Date(item.em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}</b>{" "}
              · {ACOES_HISTORICO[item.acao] || item.acao} · {item.porNome || "Sistema"}
              {item.detalhe ? <span className="text-gray-500"> — {item.detalhe}</span> : null}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// ---------------- Mudar dia ----------------

export function ModalMudarDia({ tarefa, dataInicial, hoje, onFechar, onMovida }) {
  const [data, setData] = useState(dataInicial || tarefa.data);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const atalhos = [
    ["Hoje", hoje],
    ["Amanhã", somarDias(hoje, 1)],
    ["+1 dia", somarDias(tarefa.data, 1)],
    ["+1 semana", somarDias(tarefa.data, 7)],
  ].filter(([, valor], i, lista) => lista.findIndex(([, v]) => v === valor) === i);

  const salvar = async (evento) => {
    evento.preventDefault();
    if (data === tarefa.data) return onFechar();
    setSalvando(true);
    setErro("");
    try {
      const { data: resposta } = await api.patch(`/tarefas/${tarefa.id}/mover`, { data });
      onMovida(resposta, tarefa.data);
    } catch (error) {
      setErro(mensagemDeErro(error, "Não foi possível mudar o dia."));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal isOpen onClose={() => !salvando && onFechar()} title="📅 Mudar dia" size="sm">
      <form onSubmit={salvar} className="space-y-3 text-left">
        <p className="text-sm font-semibold text-gray-800">
          {ICONE_TIPO[tarefa.tipo] || "📝"} {tarefa.titulo}
        </p>
        <p className="text-xs text-gray-500">Hoje está em: {diaCompleto(tarefa.data)}</p>
        <div className="flex flex-wrap gap-1">
          {atalhos.map(([rotulo, valor]) => (
            <button
              key={rotulo}
              type="button"
              onClick={() => setData(valor)}
              className={`rounded-full border px-3 py-1 text-xs font-bold ${data === valor ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 text-gray-600"}`}
            >
              {rotulo}
            </button>
          ))}
        </div>
        <label className="block text-sm font-semibold text-gray-700">
          Novo dia
          <input type="date" required className="input-field mt-1" value={data} onChange={(e) => setData(e.target.value)} />
          {data && <span className="mt-1 block text-xs font-normal text-gray-500">{diaCompleto(data)}</span>}
        </label>
        {tarefa.avisoAoMover && (
          <p className={`rounded-lg px-3 py-2 text-sm ${tarefa.mudaOrigem ? "bg-amber-50 text-amber-900" : "bg-blue-50 text-blue-800"}`}>
            {tarefa.mudaOrigem ? "⚠️ " : "ℹ️ "}
            {tarefa.avisoAoMover}
            {tarefa.mudaOrigem && tarefa.origemNome ? <b> (muda também em {tarefa.origemNome})</b> : null}
          </p>
        )}
        {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onFechar} disabled={salvando}>
            Voltar
          </button>
          <button type="submit" className="btn-primary" disabled={salvando}>
            {salvando ? "Mudando..." : "Mudar dia"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------- Feito / recusar / editar / cancelar ----------------

const TITULOS_ACAO = { feito: "✅ Marcar como feita", recusar: "Não vou fazer", editar: "✏️ Editar tarefa", cancelar: "Cancelar tarefa" };

export function ModalAcaoAgenda({ acao, tarefa, onFechar, onFeito }) {
  // Feita ou cancelada: só título e descrição mudam (Admin/Dev)
  const fechada = ["FEITA", "CANCELADA"].includes(tarefa?.status);
  const [campos, setCampos] = useState({});
  const [usuarios, setUsuarios] = useState([]);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  useEffect(() => {
    setErro("");
    if (acao === "editar") {
      setCampos({
        titulo: tarefa.titulo,
        descricao: tarefa.descricao || "",
        data: tarefa.data,
        dataFim: tarefa.dataFim || "",
        hora: tarefa.hora || "",
        urgencia: tarefa.urgencia || "BAIXA",
        responsaveisIds: tarefa.pessoasIds || (tarefa.responsavelId ? [tarefa.responsavelId] : []),
      });
      api
        .get("/tarefas/opcoes")
        .then(({ data }) => setUsuarios(data.usuarios || []))
        .catch(() => setUsuarios([]));
    } else setCampos({});
  }, [acao, tarefa]);

  const mudar = (campo, valor) => setCampos((atual) => ({ ...atual, [campo]: valor }));
  const pede = tarefa.pedeNoFeito;

  const enviar = async (evento) => {
    evento.preventDefault();
    setSalvando(true);
    setErro("");
    try {
      const { data } =
        acao === "editar" ? await api.put(`/tarefas/${tarefa.id}`, campos) : await api.post(`/tarefas/${tarefa.id}/${acao}`, campos);
      onFeito(data);
    } catch (error) {
      setErro(mensagemDeErro(error, "Não foi possível salvar."));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal isOpen onClose={() => !salvando && onFechar()} title={TITULOS_ACAO[acao]} size="sm">
      <form onSubmit={enviar} className="space-y-3 text-left">
        <p className="text-sm font-semibold text-gray-800">
          {ICONE_TIPO[tarefa.tipo] || "📝"} {tarefa.titulo}
        </p>

        {acao === "feito" && (
          <>
            {!TIPOS_SEM_ACAO.includes(tarefa.tipo) && (
              <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800">
                ⚡ Ao confirmar, o sistema faz agora: <b>{tarefa.tipoNome.toLowerCase()}</b>.
              </p>
            )}
            {tarefa.tipo === "VISITAR_LOJA" && !tarefa.visita?.chegadaEm && (
              <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-800">A chegada na loja é marcada agora.</p>
            )}
            {pede && (
              <div className="block text-sm font-semibold text-gray-700">
                {pede.rotulo} {campos.semData ? "" : "*"}
                {pede.tipo === "dinheiro" ? (
                  <CampoDinheiro required className="input-field mt-1" value={campos[pede.campo] || ""} aoMudar={(v) => mudar(pede.campo, v)} />
                ) : (
                  <input type="date" required={!campos.semData} disabled={Boolean(campos.semData)} className="input-field mt-1" value={campos.semData ? "" : campos[pede.campo] || ""} onChange={(e) => mudar(pede.campo, e.target.value)} />
                )}
                {pede.semData && (
                  <label className="mt-2 flex items-center gap-2 text-sm font-normal text-gray-700">
                    <input type="checkbox" checked={Boolean(campos.semData)} onChange={(e) => mudar("semData", e.target.checked)} />
                    {pede.semData}
                  </label>
                )}
              </div>
            )}
            <label className="block text-sm font-semibold text-gray-700">
              Observação
              <textarea rows={2} className="input-field mt-1" value={campos.observacao || ""} onChange={(e) => mudar("observacao", e.target.value)} placeholder="Opcional" />
            </label>
          </>
        )}

        {(acao === "recusar" || acao === "cancelar") && (
          <label className="block text-sm font-semibold text-gray-700">
            {acao === "recusar" ? "Por que não vai fazer? *" : "Motivo"}
            <textarea rows={2} required={acao === "recusar"} className="input-field mt-1" value={campos.motivo || ""} onChange={(e) => mudar("motivo", e.target.value)} />
          </label>
        )}

        {acao === "editar" && (
          <>
            <label className="block text-sm font-semibold text-gray-700">
              Título
              <input className="input-field mt-1" required maxLength={200} value={campos.titulo || ""} onChange={(e) => mudar("titulo", e.target.value)} />
            </label>
            <SeletorUrgencia valor={campos.urgencia} aoMudar={(v) => mudar("urgencia", v)} />
            {fechada ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">Tarefa já {tarefa.status === "FEITA" ? "feita" : "cancelada"}: só o título e os detalhes mudam.</p>
            ) : (
              <>
              <div className="block text-sm font-semibold text-gray-700">
              Para quem
              <div className="mt-1">
                <SeletorPessoas opcoes={usuarios} valor={campos.responsaveisIds || []} aoMudar={(ids) => mudar("responsaveisIds", ids)} placeholder="Adicionar pessoa..." />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <label className="block text-sm font-semibold text-gray-700">
                Dia
                <input type="date" required className="input-field mt-1" value={campos.data || ""} onChange={(e) => mudar("data", e.target.value)} />
              </label>
              <label className="block text-sm font-semibold text-gray-700">
                Até
                <input type="date" min={campos.data || undefined} className="input-field mt-1" value={campos.dataFim || ""} onChange={(e) => mudar("dataFim", e.target.value)} />
              </label>
              <label className="block text-sm font-semibold text-gray-700">
                Horário
                <input type="time" className="input-field mt-1" value={campos.hora || ""} onChange={(e) => mudar("hora", e.target.value)} />
              </label>
            </div>
            {campos.data && campos.data !== tarefa.data && tarefa.avisoAoMover && (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">⚠️ {tarefa.avisoAoMover}</p>
            )}
              </>
            )}
            <label className="block text-sm font-semibold text-gray-700">
              Detalhes
              <textarea rows={2} className="input-field mt-1" value={campos.descricao || ""} onChange={(e) => mudar("descricao", e.target.value)} />
            </label>
          </>
        )}

        {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onFechar} disabled={salvando}>
            Voltar
          </button>
          <button type="submit" disabled={salvando} className={acao === "recusar" || acao === "cancelar" ? "btn-danger" : "btn-primary"}>
            {salvando ? "Salvando..." : acao === "feito" ? "✅ Confirmar" : acao === "editar" ? "Salvar" : acao === "recusar" ? "Não vou fazer" : "Cancelar tarefa"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
