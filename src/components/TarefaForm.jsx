import { useEffect, useMemo, useState } from "react";
import { SeletorUrgencia } from "./Urgencia";
import { rotuloMaquina } from "../utils/maquinas";
import api from "../services/api";
import { Modal } from "./UIComponents";
import { SelectBusca } from "./SelectBusca";
import { SeletorPessoas } from "./SeletorPessoas";
import { ICONE_TIPO, TIPOS_SEM_ACAO, buscaNoMaps, dataBr, hojeBrasilia, mensagemDeErro, reais } from "../utils/tarefas";
import { NOME_DEPOSITO, ehDepositoPrincipal, rotuloPonto } from "../utils/lojas";
import { CampoDinheiro } from "./CampoDinheiro";

// Nova tarefa (Tarefas e Calendário). `inicial` pode vir com { data, tipo,
// dados } — ex.: do calendário, "Agendar pagamento" de uma conta.
// O tipo escolhido define o que acontece sozinho no "Feito".

// responsaveisIds: várias pessoas (vazio = ninguém em especial)
const VAZIO = { titulo: "", descricao: "", tipo: "LIVRE", dados: {}, data: "", dataFim: "", hora: "", urgencia: "BAIXA", responsaveisIds: [] };
// Tipos que podem se repetir (agenda do dia)
const TIPOS_QUE_REPETEM = ["LIVRE", "VISITAR_LOJA", "IR_LOCAL"];
const DIAS_SEMANA = [
  [1, "Seg"],
  [2, "Ter"],
  [3, "Qua"],
  [4, "Qui"],
  [5, "Sex"],
  [6, "Sáb"],
  [0, "Dom"],
];

// permitirRepetir: mostra "Repetir" (agenda do dia) -> cria uma repetição
// em /agenda/repeticoes em vez de uma tarefa só.
export function TarefaForm({ aberto, onFechar, onSalva, inicial, permitirRepetir = false, titulo: tituloModal }) {
  const [opcoes, setOpcoes] = useState(null);
  const [form, setForm] = useState(VAZIO);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [variosDias, setVariosDias] = useState(false);
  const [repetir, setRepetir] = useState(null); // { diasSemana: [], ate: "" }

  useEffect(() => {
    if (!aberto) return;
    setErro("");
    setVariosDias(Boolean(inicial?.dataFim));
    setRepetir(null);
    setForm({
      ...VAZIO,
      data: hojeBrasilia(),
      ...inicial,
      responsaveisIds: inicial?.responsaveisIds || (inicial?.responsavelId ? [inicial.responsavelId] : []),
      dados: { ...(inicial?.dados || {}) },
    });
    api
      .get("/tarefas/opcoes")
      .then(({ data }) => setOpcoes(data))
      .catch((error) => setErro(mensagemDeErro(error, "Erro ao carregar as opções.")));
  }, [aberto, inicial]);

  const mudar = (campo, valor) => setForm((atual) => ({ ...atual, [campo]: valor }));
  const mudarDado = (campo, valor) => setForm((atual) => ({ ...atual, dados: { ...atual.dados, [campo]: valor } }));

  const lojas = useMemo(() => opcoes?.lojas || [], [opcoes]);
  const nomeDaLoja = useMemo(() => new Map(lojas.map((loja) => [loja.id, loja.nome])), [lojas]);
  const opcoesMaquinas = useMemo(
    () =>
      (opcoes?.maquinas || []).map((maquina) => ({
        valor: maquina.id,
        rotulo: rotuloMaquina(maquina, " · "),
        detalhe: maquina.lojaId ? nomeDaLoja.get(maquina.lojaId) || "" : NOME_DEPOSITO,
      })),
    [opcoes, nomeDaLoja],
  );
  const opcoesLojas = lojas.map((loja) => ({ valor: loja.id, rotulo: rotuloPonto(loja) }));
  const opcoesContas = (opcoes?.contas || []).map((conta) => ({
    valor: conta.id,
    rotulo: `${conta.descricao}${conta.totalParcelas > 1 ? ` (${conta.numeroParcela}/${conta.totalParcelas})` : ""}`,
    detalhe: `${reais(conta.valorBrl ?? conta.valor)} · vence ${dataBr(conta.vencimento)}`,
  }));
  const opcoesExtintores = (opcoes?.extintores || []).map((extintor) => ({
    valor: String(extintor.id),
    rotulo: `${nomeDaLoja.get(extintor.lojaId) || "Loja"}${extintor.identificacao ? ` · ${extintor.identificacao}` : ""}`,
    detalhe: `vence ${dataBr(extintor.dataVencimento)}`,
  }));
  const maquinaEscolhida = (opcoes?.maquinas || []).find((maquina) => maquina.id === form.dados.maquinaId);
  const tipoEscolhido = (opcoes?.tipos || []).find((tipo) => tipo.tipo === form.tipo);

  const salvar = async (evento) => {
    evento.preventDefault();
    setSalvando(true);
    setErro("");
    try {
      const { data } = repetir
        ? await api.post("/agenda/repeticoes", {
            titulo: form.titulo,
            descricao: form.descricao,
            tipo: form.tipo,
            dados: form.dados,
            responsaveisIds: form.responsaveisIds,
            hora: form.hora,
            urgencia: form.urgencia,
            diasSemana: repetir.diasSemana,
            dataInicio: form.data,
            dataFim: repetir.ate || null,
          })
        : await api.post("/tarefas", { ...form, dataFim: variosDias ? form.dataFim : "" });
      onSalva?.(data);
      onFechar();
    } catch (error) {
      setErro(mensagemDeErro(error, "Erro ao criar a tarefa."));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal isOpen={aberto} onClose={() => !salvando && onFechar()} title={tituloModal || "Nova tarefa"} size="md">
      {!opcoes && !erro && <p className="py-6 text-center text-gray-500">Carregando...</p>}
      {opcoes && (
        <form onSubmit={salvar} className="space-y-4 text-left">
          {/* Tipo */}
          <div>
            <p className="mb-2 text-sm font-semibold text-gray-700">O que vai ser feito?</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {opcoes.tipos.map((tipo) => (
                <button
                  key={tipo.tipo}
                  type="button"
                  onClick={() => {
                    setForm((atual) => ({ ...atual, tipo: tipo.tipo, dados: {} }));
                    if (!TIPOS_QUE_REPETEM.includes(tipo.tipo)) setRepetir(null);
                  }}
                  className={`rounded-lg border px-3 py-2 text-left text-sm font-semibold transition ${
                    form.tipo === tipo.tipo
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                  }`}
                >
                  <span className="mr-1">{ICONE_TIPO[tipo.tipo]}</span>
                  {tipo.nome}
                </button>
              ))}
            </div>
            {!TIPOS_SEM_ACAO.includes(form.tipo) && (
              <p className="mt-2 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">
                ⚡ Quando o responsável marcar <b>Feito</b>, o sistema faz isso sozinho
                {tipoEscolhido?.pedeNoFeito ? ` (na hora ele informa: ${tipoEscolhido.pedeNoFeito.rotulo.toLowerCase()})` : ""}.
              </p>
            )}
          </div>

          {/* Campos da ação */}
          {["TRANSFERIR_MAQUINA", "STATUS_MAQUINA", "PRECO_MAQUINA"].includes(form.tipo) && (
            <label className="block text-sm font-semibold text-gray-700">
              Máquina *
              <div className="mt-1">
                <SelectBusca opcoes={opcoesMaquinas} valor={form.dados.maquinaId || ""} aoMudar={(valor) => mudarDado("maquinaId", valor)} placeholder="Buscar máquina..." required />
              </div>
              {maquinaEscolhida && (
                <span className="mt-1 block text-xs font-normal text-gray-500">
                  Hoje: {maquinaEscolhida.lojaId ? nomeDaLoja.get(maquinaEscolhida.lojaId) : `no ${NOME_DEPOSITO}`} ·{" "}
                  {maquinaEscolhida.statusOperacao === "PARADA" ? "parada" : "em operação"} ·{" "}
                  {maquinaEscolhida.categoriaGeradora === "MAQUINA"
                    ? `jogada ${reais(maquinaEscolhida.valorJogada)}`
                    : `ficha ${reais(maquinaEscolhida.valorFicha)}`}
                </span>
              )}
            </label>
          )}

          {form.tipo === "TRANSFERIR_MAQUINA" && (
            <label className="block text-sm font-semibold text-gray-700">
              Para onde *
              <div className="mt-1">
                <SelectBusca opcoes={opcoesLojas.filter((o) => !ehDepositoPrincipal(lojas.find((l) => l.id === o.valor)))} valor={form.dados.lojaDestinoId || ""} aoMudar={(valor) => mudarDado("lojaDestinoId", valor || null)} opcaoVazia={`📦 ${NOME_DEPOSITO}`} placeholder="Buscar loja..." />
              </div>
            </label>
          )}

          {form.tipo === "STATUS_MAQUINA" && (
            <div className="space-y-2">
              <div className="flex gap-2">
                {[
                  ["PARADA", "⏸️ Parar"],
                  ["EM_OPERACAO", "▶️ Ligar (voltar a operar)"],
                ].map(([valor, rotulo]) => (
                  <button
                    key={valor}
                    type="button"
                    onClick={() => mudarDado("statusOperacao", valor)}
                    className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold ${
                      form.dados.statusOperacao === valor ? "border-primary bg-primary/10 text-primary" : "border-gray-200 text-gray-700"
                    }`}
                  >
                    {rotulo}
                  </button>
                ))}
              </div>
              {form.dados.statusOperacao === "PARADA" && (
                <input className="input-field" placeholder="Motivo (ex.: reforma do shopping)" value={form.dados.motivoParada || ""} onChange={(e) => mudarDado("motivoParada", e.target.value)} />
              )}
            </div>
          )}

          {form.tipo === "PRECO_MAQUINA" && (
            <label className="block text-sm font-semibold text-gray-700">
              Novo valor da {maquinaEscolhida?.categoriaGeradora === "MAQUINA" ? "jogada" : "ficha"} (R$) *
              <CampoDinheiro required className="input-field mt-1" value={form.dados.valor || ""} aoMudar={(v) => mudarDado("valor", v)} />
            </label>
          )}

          {form.tipo === "PAGAR_CONTA" && (
            <label className="block text-sm font-semibold text-gray-700">
              Conta a pagar *
              <div className="mt-1">
                <SelectBusca
                  opcoes={opcoesContas}
                  valor={form.dados.contaPagarId || ""}
                  aoMudar={(valor) => {
                    const conta = opcoes.contas.find((c) => c.id === valor);
                    setForm((atual) => ({ ...atual, data: conta?.vencimento || atual.data, dados: { contaPagarId: valor } }));
                  }}
                  placeholder="Buscar conta..."
                  required
                />
              </div>
            </label>
          )}

          {form.tipo === "TROCAR_EXTINTOR" && (
            <label className="block text-sm font-semibold text-gray-700">
              Extintor *
              <div className="mt-1">
                <SelectBusca opcoes={opcoesExtintores} valor={form.dados.extintorId ? String(form.dados.extintorId) : ""} aoMudar={(valor) => mudarDado("extintorId", valor)} placeholder="Buscar loja..." required />
              </div>
            </label>
          )}

          {form.tipo === "VISITAR_LOJA" && (
            <label className="block text-sm font-semibold text-gray-700">
              Loja da visita *
              <div className="mt-1">
                <SelectBusca opcoes={opcoesLojas} valor={form.dados.lojaId || ""} aoMudar={(valor) => mudarDado("lojaId", valor)} placeholder="Buscar loja..." required />
              </div>
            </label>
          )}

          {form.tipo === "IR_LOCAL" && (
            <div className="space-y-3 rounded-xl border border-sky-100 bg-sky-50/60 p-3">
              <label className="block text-sm font-semibold text-gray-700">
                Nome do lugar
                <input
                  className="input-field mt-1"
                  maxLength={120}
                  placeholder="Ex.: Fornecedor de pelúcias, Banco, Depósito"
                  value={form.dados.local || ""}
                  onChange={(e) => mudarDado("local", e.target.value)}
                />
              </label>
              <label className="block text-sm font-semibold text-gray-700">
                Endereço {form.dados.linkMapa ? "" : "*"}
                <div className="mt-1 flex gap-2">
                  <input
                    className="input-field flex-1"
                    maxLength={300}
                    required={!form.dados.linkMapa}
                    placeholder="Ex.: Rua das Flores, 123 - Centro, Campinas"
                    value={form.dados.endereco || ""}
                    onChange={(e) => mudarDado("endereco", e.target.value)}
                  />
                  <a
                    href={buscaNoMaps([form.dados.local, form.dados.endereco].filter(Boolean).join(", ") || "")}
                    target="_blank"
                    rel="noreferrer"
                    className={`shrink-0 rounded-lg border border-sky-300 bg-white px-3 py-2 text-sm font-semibold text-sky-700 hover:bg-sky-50 ${
                      form.dados.local || form.dados.endereco ? "" : "pointer-events-none opacity-50"
                    }`}
                    title="Abre o Google Maps para achar e conferir o lugar"
                  >
                    🗺️ Procurar no Maps
                  </a>
                </div>
              </label>
              <label className="block text-sm font-semibold text-gray-700">
                Link do Google Maps (opcional)
                <input
                  className="input-field mt-1"
                  type="url"
                  maxLength={1000}
                  placeholder="Cole aqui o link do lugar"
                  value={form.dados.linkMapa || ""}
                  onChange={(e) => mudarDado("linkMapa", e.target.value.trim())}
                />
                <span className="mt-1 block text-xs font-normal text-gray-500">
                  Achou o lugar no Maps? Toque em <b>Compartilhar → Copiar link</b> e cole aqui: assim abre no ponto exato. Quem for fazer a tarefa toca em
                  <b> 📍 Abrir no Maps</b> e já sai com o caminho.
                </span>
              </label>
            </div>
          )}

          {form.tipo === "RENOVAR_CONTRATO" && (
            <label className="block text-sm font-semibold text-gray-700">
              Loja *
              <div className="mt-1">
                <SelectBusca opcoes={opcoesLojas} valor={form.dados.lojaId || ""} aoMudar={(valor) => mudarDado("lojaId", valor)} placeholder="Buscar loja..." required />
              </div>
            </label>
          )}

          {/* Comum */}
          <label className="block text-sm font-semibold text-gray-700">
            {form.tipo === "LIVRE" ? "O que precisa ser feito? *" : "Título (opcional)"}
            <input
              className="input-field mt-1"
              required={form.tipo === "LIVRE"}
              maxLength={200}
              placeholder={form.tipo === "LIVRE" ? "Ex.: Montar a decoração de Natal no Shopping X" : "Em branco: o sistema escreve sozinho"}
              value={form.titulo}
              onChange={(e) => mudar("titulo", e.target.value)}
            />
          </label>

          <div className="block text-sm font-semibold text-gray-700">
            Para quem
            <div className="mt-1">
              <SeletorPessoas
                opcoes={opcoes.usuarios || []}
                valor={form.responsaveisIds}
                aoMudar={(ids) => mudar("responsaveisIds", ids)}
                placeholder="Adicionar pessoa (pode ser mais de uma)..."
              />
            </div>
          </div>

          <div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-sm font-semibold text-gray-700">
                {repetir ? "Começa no dia *" : variosDias ? "Do dia *" : "Dia *"}
                <input type="date" required className="input-field mt-1" value={form.data} onChange={(e) => mudar("data", e.target.value)} />
              </label>
              <label className="block text-sm font-semibold text-gray-700">
                Horário
                <input type="time" className="input-field mt-1" value={form.hora || ""} onChange={(e) => mudar("hora", e.target.value)} />
                <span className="mt-1 block text-xs font-normal text-gray-500">Opcional. Ajuda a pessoa a se organizar no dia.</span>
              </label>
              {variosDias && !repetir && (
                <label className="block text-sm font-semibold text-gray-700">
                  Até o dia *
                  <input type="date" required min={form.data || undefined} className="input-field mt-1" value={form.dataFim} onChange={(e) => mudar("dataFim", e.target.value)} />
                </label>
              )}
            </div>
            {!repetir && (
            <label className="mt-2 flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={variosDias}
                onChange={(e) => {
                  setVariosDias(e.target.checked);
                  if (e.target.checked && !form.dataFim) mudar("dataFim", form.data);
                }}
              />
              Dura vários dias (ex.: decoração de Natal de 01/12 a 31/12)
            </label>
            )}
            {permitirRepetir && TIPOS_QUE_REPETEM.includes(form.tipo) && (
              <div className="mt-2 rounded-lg border border-indigo-100 bg-indigo-50/60 p-3">
                <label className="flex items-center gap-2 text-sm font-semibold text-indigo-900">
                  <input
                    type="checkbox"
                    checked={Boolean(repetir)}
                    onChange={(e) => {
                      if (!e.target.checked) return setRepetir(null);
                      setVariosDias(false);
                      const diaDaSemana = new Date(`${form.data || hojeBrasilia()}T12:00:00Z`).getUTCDay();
                      setRepetir({ diasSemana: [diaDaSemana], ate: "" });
                    }}
                  />
                  🔁 Repetir toda semana
                </label>
                {repetir && (
                  <div className="mt-2 space-y-2">
                    <div className="flex flex-wrap gap-1">
                      {DIAS_SEMANA.map(([dia, nome]) => {
                        const marcado = repetir.diasSemana.includes(dia);
                        return (
                          <button
                            key={dia}
                            type="button"
                            onClick={() =>
                              setRepetir((r) => ({
                                ...r,
                                diasSemana: marcado ? r.diasSemana.filter((d) => d !== dia) : [...r.diasSemana, dia],
                              }))
                            }
                            className={`rounded-full border px-3 py-1 text-xs font-bold ${
                              marcado ? "border-indigo-600 bg-indigo-600 text-white" : "border-gray-200 bg-white text-gray-600"
                            }`}
                          >
                            {nome}
                          </button>
                        );
                      })}
                    </div>
                    <label className="block text-xs font-semibold text-gray-700">
                      Até quando (opcional)
                      <input type="date" min={form.data || undefined} className="input-field mt-1" value={repetir.ate} onChange={(e) => setRepetir((r) => ({ ...r, ate: e.target.value }))} />
                    </label>
                    <p className="text-xs text-indigo-800">
                      A tarefa aparece sozinha na agenda nesses dias (até 3 semanas para a frente). Cada dia pode ser mudado sem mexer na repetição.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          <SeletorUrgencia valor={form.urgencia} aoMudar={(v) => mudar("urgencia", v)} />

          <label className="block text-sm font-semibold text-gray-700">
            Detalhes
            <textarea className="input-field mt-1" rows={2} value={form.descricao} onChange={(e) => mudar("descricao", e.target.value)} placeholder="Opcional" />
          </label>

          <p className="text-xs text-gray-500">
            {form.responsaveisIds.length > 1
              ? "A tarefa é do grupo: qualquer uma das pessoas aceita e, quando fizer, marca Feito."
              : form.responsaveisIds.length === 1
                ? "A pessoa escolhida precisa aceitar a tarefa e, quando fizer, marcar Feito."
                : "Sem responsável: você pode marcar Feito, pegar para você ou escolher alguém depois."}
            {variosDias ? " O prazo é o último dia." : ""}
          </p>

          {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}

          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onFechar} disabled={salvando}>
              Cancelar
            </button>
            <button type="submit" className="btn-primary" disabled={salvando}>
              {salvando ? "Salvando..." : repetir ? "Criar repetição" : "Criar tarefa"}
            </button>
          </div>
        </form>
      )}
      {!opcoes && erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
    </Modal>
  );
}

export default TarefaForm;
