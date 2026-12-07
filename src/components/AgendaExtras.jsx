import { useCallback, useEffect, useState } from "react";
import api from "../services/api";
import { Modal } from "./UIComponents";
import { SelectBusca } from "./SelectBusca";
import { ICONE_TIPO, dataBr, mensagemDeErro } from "../utils/tarefas";
import { horaBr } from "../utils/agenda";
import { emojiDoVeiculo } from "../utils/veiculos";

// Agenda do dia: veículo da pessoa (moto, carro ou caminhão), tarefas que se repetem e as rotas antigas.

const COMBUSTIVEL = [
  ["5", "5 palzinhos"],
  ["4", "4 palzinhos"],
  ["3", "3 palzinhos"],
  ["2", "2 palzinhos"],
  ["1", "1 palzinho"],
  ["0", "Vazio"],
];
const ROTULO_COMBUSTIVEL = Object.fromEntries(COMBUSTIVEL);

// ---------------- Carro ----------------

export function BlocoCarro({ carro, podeUsar, dias, nomePessoa, aoMudar }) {
  const [modal, setModal] = useState(null); // "retirar" | "devolver"
  if (!carro) return null;
  const comigo = carro.comigo;
  const movimentos = (carro.movimentos || []).filter((m) => dias.includes(m.dia));
  return (
    <div className={`rounded-2xl border p-4 shadow-sm ${comigo ? "border-sky-200 bg-sky-50" : "border-gray-100 bg-white"}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-wide text-gray-500">🚗 Veículo</p>
          {comigo ? (
            <p className="text-sm text-gray-800">
              {podeUsar ? "Você está" : `${nomePessoa || "A pessoa"} está`} com{" "}
              <b>
                {emojiDoVeiculo(comigo.veiculo)} {comigo.veiculo.nome}
              </b>
              {comigo.veiculo.modelo ? ` (${comigo.veiculo.modelo})` : ""} desde{" "}
              {new Date(comigo.retiradaEm).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })} · saiu com {comigo.kmRetirada} km
            </p>
          ) : (
            <p className="text-sm text-gray-600">{podeUsar ? "Você não está com nenhum veículo (moto, carro ou caminhão)." : "Sem veículo agora."}</p>
          )}
        </div>
        {podeUsar &&
          (comigo ? (
            <button type="button" onClick={() => setModal("devolver")} className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-bold text-white hover:bg-black">
              🔑 Devolver {comigo.veiculo.nome}
            </button>
          ) : (
            <button type="button" onClick={() => setModal("retirar")} className="btn-primary px-4 py-2 text-sm">
              🔑 Pegar veículo
            </button>
          ))}
      </div>
      {movimentos.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {movimentos.map((m) => (
            <li key={m.id} className="rounded-full bg-white px-2.5 py-1 text-xs text-gray-700 ring-1 ring-gray-200">
              {m.tipo === "retirada" ? `${emojiDoVeiculo(m.veiculo)} Pegou` : "🔑 Devolveu"} {m.veiculo?.nome} · {dataBr(m.dia).slice(0, 5)} {horaBr(m.dataHora)} · {m.km} km
            </li>
          ))}
        </ul>
      )}
      {modal && (
        <ModalCarro
          modo={modal}
          carro={carro}
          onFechar={() => setModal(null)}
          onFeito={(texto) => {
            setModal(null);
            aoMudar(texto);
          }}
        />
      )}
    </div>
  );
}

function ModalCarro({ modo, carro, onFechar, onFeito }) {
  const retirar = modo === "retirar";
  const [form, setForm] = useState({ veiculoId: "", km: retirar ? "" : carro.comigo?.veiculo?.km ?? "", combustivel: "5", limpeza: "esta limpo", estado: "Bom", modo: "trabalho", obs: "" });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const mudar = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));
  const escolhido = (carro.livres || []).find((v) => v.id === form.veiculoId);
  const kmMinimo = retirar ? escolhido?.km ?? 0 : carro.comigo?.veiculo?.km ?? 0;

  const salvar = async (evento) => {
    evento.preventDefault();
    setSalvando(true);
    setErro("");
    try {
      const corpo = { ...form, combustivel: ROTULO_COMBUSTIVEL[form.combustivel] };
      const { data } = await api.post(`/agenda/carro/${retirar ? "retirar" : "devolver"}`, corpo);
      onFeito(retirar ? `Você pegou ${data.veiculo.nome}. Boa viagem! ${emojiDoVeiculo(escolhido)}` : `${carro.comigo?.veiculo?.nome || "Veículo"} devolvido. ${data.kmRodado} km rodados. 🔑`);
    } catch (error) {
      setErro(mensagemDeErro(error, "Não foi possível salvar."));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal isOpen onClose={() => !salvando && onFechar()} title={retirar ? "🔑 Pegar veículo" : `🔑 Devolver ${carro.comigo?.veiculo?.nome || "veículo"}`} size="sm">
      <form onSubmit={salvar} className="space-y-3 text-left">
        {retirar ? (
          <label className="block text-sm font-semibold text-gray-700">
            Veículo (moto, carro ou caminhão) *
            <div className="mt-1">
              <SelectBusca
                opcoes={(carro.livres || []).map((v) => ({ valor: v.id, rotulo: `${emojiDoVeiculo(v)} ${v.nome}`, detalhe: `${v.modelo || ""} · ${v.km ?? 0} km`.replace(/^ · /, "") }))}
                valor={form.veiculoId}
                aoMudar={(id) => {
                  const v = (carro.livres || []).find((x) => x.id === id);
                  setForm((f) => ({ ...f, veiculoId: id, estado: v?.estado || f.estado }));
                }}
                placeholder="Escolher veículo livre..."
                required
              />
            </div>
            {(carro.livres || []).length === 0 && <span className="mt-1 block text-xs font-normal text-rose-600">Nenhum veículo livre agora.</span>}
          </label>
        ) : (
          <p className="text-sm text-gray-700">
            <b>
              {emojiDoVeiculo(carro.comigo.veiculo)} {carro.comigo.veiculo.nome}
            </b>{" "}
            · saiu com {carro.comigo.kmRetirada} km
          </p>
        )}
        <label className="block text-sm font-semibold text-gray-700">
          KM agora *
          <input type="number" min={kmMinimo} required className="input-field mt-1" value={form.km} onChange={(e) => mudar("km", e.target.value)} />
          <span className="text-xs font-normal text-gray-500">Não pode ser menor que {kmMinimo} km.</span>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block text-sm font-semibold text-gray-700">
            Combustível
            <select className="input-field mt-1" value={form.combustivel} onChange={(e) => mudar("combustivel", e.target.value)}>
              {COMBUSTIVEL.map(([valor, rotulo]) => (
                <option key={valor} value={valor}>
                  {rotulo}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-gray-700">
            Limpeza
            <select className="input-field mt-1" value={form.limpeza} onChange={(e) => mudar("limpeza", e.target.value)}>
              <option value="esta limpo">Está limpo</option>
              <option value="precisa limpar">Precisa limpar</option>
            </select>
          </label>
          <label className="block text-sm font-semibold text-gray-700">
            Avaria
            <select className="input-field mt-1" value={form.estado} onChange={(e) => mudar("estado", e.target.value)}>
              <option value="Bom">Sem avaria</option>
              <option value="Ruim">Com avaria</option>
            </select>
          </label>
          {retirar && (
            <label className="block text-sm font-semibold text-gray-700">
              Uso
              <select className="input-field mt-1" value={form.modo} onChange={(e) => mudar("modo", e.target.value)}>
                <option value="trabalho">Trabalho</option>
                <option value="emprestado">Emprestado</option>
              </select>
            </label>
          )}
        </div>
        <input className="input-field" placeholder="Observação (opcional)" value={form.obs} onChange={(e) => mudar("obs", e.target.value)} maxLength={500} />
        {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onFechar} disabled={salvando}>
            Voltar
          </button>
          <button type="submit" className="btn-primary" disabled={salvando}>
            {salvando ? "Salvando..." : retirar ? "Pegar veículo" : "Devolver"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------- Tarefas que se repetem ----------------

export function ModalRepeticoes({ usuarioId, onFechar, aoMudar }) {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState("");
  const carregar = useCallback(
    () =>
      api
        .get("/agenda/repeticoes", { params: { usuarioId } })
        .then(({ data }) => setLista(data))
        .catch((error) => {
          setErro(mensagemDeErro(error, "Erro ao carregar as repetições."));
          setLista([]);
        }),
    [usuarioId],
  );
  useEffect(() => {
    carregar();
  }, [carregar]);

  const parar = async (repeticao) => {
    if (!window.confirm(`Parar de repetir "${repeticao.titulo}"? Os próximos dias que ninguém mexeu saem da agenda.`)) return;
    try {
      await api.delete(`/agenda/repeticoes/${repeticao.id}`);
      await carregar();
      aoMudar();
    } catch (error) {
      setErro(mensagemDeErro(error, "Não foi possível parar."));
    }
  };

  return (
    <Modal isOpen onClose={onFechar} title="🔁 Tarefas que se repetem" size="md">
      <div className="space-y-3 text-left">
        <p className="text-sm text-gray-600">
          Elas aparecem sozinhas na agenda nos dias marcados. Para criar uma nova, use <b>➕ Nova tarefa</b> e marque “Repetir toda semana”.
        </p>
        {lista === null && <p className="py-4 text-center text-gray-500">Carregando...</p>}
        {lista && lista.length === 0 && <p className="rounded-xl border border-dashed p-4 text-center text-sm text-gray-500">Nenhuma repetição.</p>}
        <ul className="space-y-2">
          {(lista || []).map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/50 px-3 py-2">
              <div>
                <p className="font-bold text-gray-900">
                  {ICONE_TIPO[r.tipo] || "📝"} {r.titulo}
                </p>
                <p className="text-xs text-gray-600">
                  {r.diasTexto}
                  {r.hora ? ` · ${r.hora}` : ""} · desde {dataBr(r.dataInicio)}
                  {r.dataFim ? ` até ${dataBr(r.dataFim)}` : ""}
                </p>
              </div>
              <button type="button" onClick={() => parar(r)} className="text-xs font-bold text-rose-600 hover:underline">
                Parar de repetir
              </button>
            </li>
          ))}
        </ul>
        {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
        <div className="flex justify-end">
          <button type="button" className="btn-secondary" onClick={onFechar}>
            Fechar
          </button>
        </div>
      </div>
    </Modal>
  );
}

// ---------------- Rotas antigas (só leitura) ----------------

const dataHora = (valor) =>
  valor ? new Date(valor).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";

export function ModalRotasAntigas({ onFechar }) {
  const [rotas, setRotas] = useState(null);
  const [erro, setErro] = useState("");
  const [aberta, setAberta] = useState(null);
  useEffect(() => {
    api
      .get("/roteiros", { params: { historico: 1 } })
      .then(({ data }) => setRotas(Array.isArray(data) ? data : []))
      .catch((error) => {
        setErro(mensagemDeErro(error, "Erro ao carregar as rotas antigas."));
        setRotas([]);
      });
  }, []);

  return (
    <Modal isOpen onClose={onFechar} title="📜 Rotas antigas (finalizadas)" size="lg">
      <div className="space-y-2 text-left">
        <p className="text-sm text-gray-600">As rotas de antes da agenda ficam aqui para consulta.</p>
        {rotas === null && <p className="py-4 text-center text-gray-500">Carregando...</p>}
        {rotas && rotas.length === 0 && !erro && <p className="rounded-xl border border-dashed p-4 text-center text-sm text-gray-500">Nenhuma rota finalizada.</p>}
        {(rotas || []).map((rota) => {
          const paradas = (rota.itens || []).filter((i) => i.tipo === "LOJA" || i.anotacao).sort((a, b) => a.ordem - b.ordem);
          const pessoas = (rota.pessoas || []).length ? rota.pessoas : rota.funcionario ? [rota.funcionario] : [];
          return (
            <div key={rota.id} className="rounded-xl border border-gray-100 bg-white p-3">
              <button type="button" onClick={() => setAberta(aberta === rota.id ? null : rota.id)} className="flex w-full flex-wrap items-center justify-between gap-2 text-left">
                <span>
                  <b className="text-gray-900">{rota.nome}</b>
                  <span className="block text-xs text-gray-500">
                    👤 {pessoas.map((p) => p.nome).join(", ") || "—"} · {rota.veiculo ? `${rota.veiculo.emoji || "🚗"} ${rota.veiculo.nome}` : "sem veículo"}
                  </span>
                </span>
                <span className="text-xs text-gray-500">
                  {dataHora(rota.iniciadaEm || rota.dataInicio)} → {dataHora(rota.dataFim)}
                  {rota.kmFinal != null && rota.kmInicial != null ? ` · ${rota.kmFinal - rota.kmInicial} km` : ""} {aberta === rota.id ? "▲" : "▼"}
                </span>
              </button>
              {aberta === rota.id && (
                <ol className="mt-2 space-y-1">
                  {paradas.map((item, indice) => (
                    <li key={item.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 px-2 py-1 text-xs">
                      <b className="w-4 text-gray-400">{indice + 1}</b>
                      <span className="flex-1 font-semibold">{item.loja?.nome || item.anotacao}</span>
                      {item.chegadaEm && <span>📍 {horaBr(item.chegadaEm)}</span>}
                      {item.concluido && <span className="text-emerald-700">✅ {item.concluidoEm ? horaBr(item.concluidoEm) : ""}</span>}
                      {item.saidaEm && <span>🚪 {horaBr(item.saidaEm)}</span>}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          );
        })}
        {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
      </div>
    </Modal>
  );
}
