import { useState } from "react";
import api from "../services/api";
import { Modal } from "./UIComponents";
import { SelectBusca } from "./SelectBusca";
import { mensagemDeErro } from "../utils/tarefas";
import {
  COMBUSTIVEL,
  ROTULO_COMBUSTIVEL,
  SITUACOES,
  SITUACAO_VIAGEM,
  TIPOS_VEICULO,
  avisosDoVeiculo,
  comAvaria,
  diaHora,
  duracao,
  emojiDoVeiculo,
  kmBr,
  minutosDesde,
  palzinhos,
  precisaLimpar,
  situacaoDoVeiculo,
  textoEstado,
  textoLimpeza,
  tipoDoVeiculo,
  valorDoAbastecimento,
} from "../utils/veiculos";

// ---------------- Pedacinhos ----------------

// Tanque em 5 palzinhos
export function MedidorCombustivel({ rotulo, pequeno = false }) {
  const nivel = palzinhos(rotulo);
  const cor = nivel === null ? "bg-gray-300" : nivel <= 1 ? "bg-red-500" : nivel <= 2 ? "bg-amber-500" : "bg-emerald-500";
  return (
    <span className="inline-flex items-center gap-1.5" title={rotulo || "Sem informação"}>
      <span className="flex gap-0.5">
        {[1, 2, 3, 4, 5].map((i) => (
          <span key={i} className={`${pequeno ? "h-2.5 w-1.5" : "h-3.5 w-2.5"} rounded-sm ${nivel !== null && i <= nivel ? cor : "bg-gray-200"}`} />
        ))}
      </span>
      <span className={`${pequeno ? "text-xs" : "text-sm"} text-gray-600`}>{nivel === null ? "—" : nivel === 0 ? "vazio" : `${nivel}/5`}</span>
    </span>
  );
}

const Info = ({ titulo, children }) => (
  <div className="rounded-xl bg-gray-50 px-3 py-2">
    <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{titulo}</p>
    <div className="mt-0.5 text-sm font-medium text-gray-800">{children}</div>
  </div>
);

export function PillSituacao({ situacao }) {
  const s = SITUACOES[situacao];
  return <span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${s.pill}`}>{`${s.icone} ${s.rotulo}`}</span>;
}

// ---------------- Cartão da frota ----------------

export function CartaoVeiculo({ veiculo, meuId, podeUsar, aoPegar, aoDevolver, aoDetalhes }) {
  const situacao = situacaoDoVeiculo(veiculo);
  const avisos = avisosDoVeiculo(veiculo);
  const comQuem = veiculo.comQuem;
  const ehMeu = comQuem?.pessoa?.id && String(comQuem.pessoa.id) === String(meuId);
  const tipo = tipoDoVeiculo(veiculo.tipo);
  return (
    <div className={`flex flex-col rounded-2xl border-2 bg-white p-4 shadow-sm transition hover:shadow-md ${SITUACOES[situacao].borda} ${veiculo.parada ? "opacity-80" : ""}`}>
      <div className="flex items-start gap-3">
        <button
          type="button"
          onClick={aoDetalhes}
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gray-50 text-3xl"
          aria-label={`Detalhes de ${veiculo.nome}`}
        >
          {emojiDoVeiculo(veiculo)}
        </button>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={aoDetalhes} className="block max-w-full truncate text-left text-lg font-bold text-gray-900 hover:underline">
            {veiculo.nome}
          </button>
          <p className="truncate text-sm text-gray-500" title={`${veiculo.modelo}${veiculo.placa ? ` · ${veiculo.placa}` : ""}`}>
            {tipo.rotulo} · {veiculo.modelo}
            {veiculo.placa ? ` · ${veiculo.placa}` : ""}
          </p>
          <div className="mt-1">
            <PillSituacao situacao={situacao} />
          </div>
        </div>
      </div>

      {veiculo.emUso && (
        <div className={`mt-3 rounded-xl px-3 py-2 text-sm ${ehMeu ? "bg-primary/10 text-primary" : "bg-blue-50 text-blue-900"}`}>
          <p className="font-semibold">🔑 {ehMeu ? "Está com você" : `Com ${comQuem?.pessoa?.nome || "alguém"}`}</p>
          {comQuem?.desde && (
            <p className="text-xs opacity-80">
              Saiu {diaHora(comQuem.desde)} (há {duracao(minutosDesde(comQuem.desde))}) com {kmBr(comQuem.kmSaida)}
            </p>
          )}
        </div>
      )}
      {veiculo.parada && <div className="mt-3 rounded-xl bg-gray-100 px-3 py-2 text-sm font-semibold text-gray-600">⛔ Fora de uso — não pode sair</div>}

      <div className="mt-3 grid grid-cols-2 gap-2">
        <Info titulo="Quilometragem">{kmBr(veiculo.km)}</Info>
        <Info titulo="Combustível">
          <MedidorCombustivel rotulo={veiculo.nivelCombustivel} />
        </Info>
        <Info titulo="Limpeza">
          <span className={precisaLimpar(veiculo.nivelLimpeza) ? "text-amber-700" : ""}>{textoLimpeza(veiculo.nivelLimpeza)}</span>
        </Info>
        <Info titulo="Estado">
          <span className={comAvaria(veiculo.estado) ? "text-red-700" : ""}>{textoEstado(veiculo.estado)}</span>
        </Info>
      </div>

      {avisos.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {avisos.map((a) => (
            <span key={a.chave} className={`rounded-full px-2 py-0.5 text-xs font-semibold ${a.cor}`}>
              ⚠️ {a.texto}
            </span>
          ))}
        </div>
      )}

      <p className="mt-3 text-xs text-gray-500">
        Últimos 30 dias: <b>{veiculo.uso30dias?.viagens || 0}</b> viagem(ns) · <b>{kmBr(veiculo.uso30dias?.km)}</b>
        {veiculo.ultimoRegistro && (
          <>
            <br />
            Último registro: {NOME_REGISTRO[veiculo.ultimoRegistro.tipo] || veiculo.ultimoRegistro.tipo}
            {veiculo.ultimoRegistro.pessoa ? ` por ${veiculo.ultimoRegistro.pessoa.nome}` : ""} em {diaHora(veiculo.ultimoRegistro.dataHora)}
          </>
        )}
      </p>

      <div className="mt-auto flex gap-2 pt-3">
        {podeUsar && !veiculo.parada && !veiculo.emUso && (
          <button type="button" onClick={aoPegar} className="btn-primary flex-1 py-2">
            🔑 Pegar
          </button>
        )}
        {podeUsar && veiculo.emUso && (
          <button type="button" onClick={aoDevolver} className="btn-primary flex-1 py-2">
            ↩️ Devolver
          </button>
        )}
        <button type="button" onClick={aoDetalhes} className="btn-secondary flex-1 py-2">
          📋 Detalhes
        </button>
      </div>
    </div>
  );
}

const NOME_REGISTRO = { retirada: "saída", devolucao: "devolução", abastecimento: "abastecimento" };

// ---------------- Pegar / devolver ----------------

const valorCombustivel = (rotulo) => {
  const n = palzinhos(rotulo);
  return n === null ? "5" : String(n);
};

// Escolha em botões (mais rápido que select no celular)
function Escolha({ opcoes, valor, aoMudar }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {opcoes.map(([v, rotulo]) => (
        <button
          key={v}
          type="button"
          onClick={() => aoMudar(v)}
          className={`rounded-xl border px-3 py-1.5 text-sm font-semibold transition ${
            valor === v ? "border-primary bg-primary text-white" : "border-gray-200 bg-white text-gray-700 hover:border-primary/50"
          }`}
        >
          {rotulo}
        </button>
      ))}
    </div>
  );
}

// modo: "pegar" | "devolver"
export function ModalUsoVeiculo({ modo, veiculo, meuId, pessoas, onFechar, onFeito }) {
  const pegar = modo === "pegar";
  const [form, setForm] = useState({
    usuarioId: meuId || "",
    km: pegar ? String(veiculo.km ?? "") : "",
    combustivel: valorCombustivel(veiculo.nivelCombustivel),
    limpeza: precisaLimpar(veiculo.nivelLimpeza) ? "precisa limpar" : "está limpo",
    estado: comAvaria(veiculo.estado) ? "Ruim" : "Bom",
    modo: veiculo.modo === "emprestado" ? "emprestado" : "trabalho",
    obs: "",
  });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const mudar = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));
  const kmMinimo = Number(veiculo.km || 0);
  const kmRodado = !pegar && form.km !== "" && veiculo.comQuem ? Number(form.km) - Number(veiculo.comQuem.kmSaida || 0) : null;

  const salvar = async (e) => {
    e.preventDefault();
    setErro("");
    if (form.km === "" || Number(form.km) < kmMinimo) {
      setErro(`Informe o km do painel (no mínimo ${kmBr(kmMinimo)}).`);
      return;
    }
    setSalvando(true);
    try {
      const corpo = { ...form, km: Number(form.km), combustivel: ROTULO_COMBUSTIVEL[form.combustivel] };
      if (!pegar) delete corpo.usuarioId;
      const { data } = await api.post(`/veiculos/${veiculo.id}/${pegar ? "pegar" : "devolver"}`, corpo);
      onFeito(
        pegar
          ? `${veiculo.nome} saiu com ${data.pessoa || "você"}. Boa viagem! ${emojiDoVeiculo(veiculo)}`
          : `${veiculo.nome} devolvido. ${data.kmRodado} km rodados. 🔑`,
      );
    } catch (error) {
      setErro(mensagemDeErro(error, "Não foi possível salvar."));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal isOpen onClose={onFechar} title={`${pegar ? "🔑 Pegar" : "↩️ Devolver"} ${veiculo.nome}`} size="sm">
      <form onSubmit={salvar} className="space-y-4 text-left">
        <div className="flex items-center gap-3 rounded-xl bg-gray-50 p-3">
          <span className="text-3xl">{emojiDoVeiculo(veiculo)}</span>
          <div className="text-sm">
            <p className="font-bold text-gray-800">
              {veiculo.nome} <span className="font-normal text-gray-500">· {veiculo.modelo}</span>
            </p>
            {pegar ? (
              <p className="text-gray-500">Painel marcava {kmBr(veiculo.km)} na última vez.</p>
            ) : (
              <p className="text-gray-500">
                Com {veiculo.comQuem?.pessoa?.nome || "alguém"} desde {diaHora(veiculo.comQuem?.desde)} · saiu com {kmBr(veiculo.comQuem?.kmSaida)}
              </p>
            )}
          </div>
        </div>

        {pegar && pessoas.length > 0 && (
          <label className="block text-sm font-semibold text-gray-700">
            Quem vai usar?
            <div className="mt-1">
              <SelectBusca
                opcoes={pessoas.map((p) => ({ valor: p.id, rotulo: String(p.id) === String(meuId) ? `${p.nome} (eu)` : p.nome }))}
                valor={form.usuarioId}
                aoMudar={(v) => mudar("usuarioId", v || meuId)}
                placeholder="Quem vai usar"
              />
            </div>
          </label>
        )}

        <label className="block text-sm font-semibold text-gray-700">
          KM do painel agora *
          <input
            type="number"
            min={kmMinimo}
            required
            inputMode="numeric"
            className="input-field mt-1 text-lg"
            value={form.km}
            onChange={(e) => mudar("km", e.target.value)}
            autoFocus={!pegar}
          />
          <span className="text-xs font-normal text-gray-500">
            Não pode ser menor que {kmBr(kmMinimo)}.
            {kmRodado !== null && kmRodado >= 0 && <b className="text-gray-700"> Vai dar {kmBr(kmRodado)} rodados.</b>}
          </span>
        </label>

        <div>
          <p className="mb-1 text-sm font-semibold text-gray-700">⛽ Combustível</p>
          <Escolha
            opcoes={COMBUSTIVEL.map(([v]) => [v, v === "0" ? "Vazio" : `${v}/5`])}
            valor={form.combustivel}
            aoMudar={(v) => mudar("combustivel", v)}
          />
        </div>
        <div>
          <p className="mb-1 text-sm font-semibold text-gray-700">Limpeza</p>
          <Escolha
            opcoes={[
              ["está limpo", "✨ Limpo"],
              ["precisa limpar", "🧽 Precisa limpar"],
            ]}
            valor={form.limpeza}
            aoMudar={(v) => mudar("limpeza", v)}
          />
        </div>
        <div>
          <p className="mb-1 text-sm font-semibold text-gray-700">Estado</p>
          <Escolha
            opcoes={[
              ["Bom", "👍 Sem avaria"],
              ["Ruim", "🔧 Com avaria"],
            ]}
            valor={form.estado}
            aoMudar={(v) => mudar("estado", v)}
          />
        </div>
        {pegar && (
          <div>
            <p className="mb-1 text-sm font-semibold text-gray-700">Para quê?</p>
            <Escolha
              opcoes={[
                ["trabalho", "💼 Trabalho"],
                ["emprestado", "🤝 Emprestado"],
              ]}
              valor={form.modo}
              aoMudar={(v) => mudar("modo", v)}
            />
          </div>
        )}
        <label className="block text-sm font-semibold text-gray-700">
          Observação
          <textarea
            rows={2}
            className="input-field mt-1"
            placeholder={form.estado === "Ruim" ? "Qual a avaria? (ex.: pneu furado, risco na porta)" : "Opcional"}
            value={form.obs}
            onChange={(e) => mudar("obs", e.target.value)}
          />
        </label>

        {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onFechar} className="btn-secondary flex-1">
            Cancelar
          </button>
          <button type="submit" disabled={salvando} className="btn-primary flex-1">
            {salvando ? "Salvando..." : pegar ? "Confirmar saída" : "Confirmar devolução"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------- Cadastro / edição ----------------

export function ModalCadastroVeiculo({ veiculo, onFechar, onFeito }) {
  const editando = Boolean(veiculo);
  const [form, setForm] = useState(() => ({
    tipo: veiculo?.tipo || "carro",
    nome: veiculo?.nome || "",
    modelo: veiculo?.modelo || "",
    placa: veiculo?.placa || "",
    km: veiculo ? String(veiculo.km ?? 0) : "",
    emoji: veiculo?.emoji || tipoDoVeiculo(veiculo?.tipo || "carro").emoji,
    combustivel: valorCombustivel(veiculo?.nivelCombustivel),
    limpeza: veiculo && precisaLimpar(veiculo.nivelLimpeza) ? "precisa limpar" : "está limpo",
    estado: veiculo && comAvaria(veiculo.estado) ? "Ruim" : "Bom",
  }));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const mudar = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));
  const tipo = tipoDoVeiculo(form.tipo);

  const salvar = async (e) => {
    e.preventDefault();
    setErro("");
    if (!form.nome.trim() || !form.modelo.trim()) {
      setErro("Informe o nome e o modelo.");
      return;
    }
    setSalvando(true);
    try {
      const corpo = {
        tipo: form.tipo,
        nome: form.nome.trim(),
        modelo: form.modelo.trim(),
        placa: form.placa.trim(),
        emoji: form.emoji,
        km: Number(form.km || 0),
        nivelCombustivel: ROTULO_COMBUSTIVEL[form.combustivel],
        nivelLimpeza: form.limpeza,
        estado: form.estado,
      };
      if (editando && veiculo.emUso) delete corpo.km; // km muda na devolução
      if (editando) await api.put(`/veiculos/${veiculo.id}`, corpo);
      else await api.post("/veiculos", corpo);
      onFeito(editando ? "Veículo atualizado." : `${form.nome.trim()} cadastrado! ${form.emoji}`);
    } catch (error) {
      setErro(mensagemDeErro(error, "Não foi possível salvar o veículo."));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal isOpen onClose={onFechar} title={editando ? `✏️ Editar ${veiculo.nome}` : "➕ Cadastrar veículo"} size="md">
      <form onSubmit={salvar} className="space-y-4 text-left">
        <div>
          <p className="mb-1 text-sm font-semibold text-gray-700">Que tipo de veículo?</p>
          <div className="grid grid-cols-3 gap-2">
            {TIPOS_VEICULO.map((t) => (
              <button
                key={t.valor}
                type="button"
                onClick={() => setForm((f) => ({ ...f, tipo: t.valor, emoji: t.emojis.includes(f.emoji) ? f.emoji : t.emoji }))}
                className={`flex flex-col items-center rounded-2xl border-2 p-3 transition ${
                  form.tipo === t.valor ? "border-primary bg-primary/5" : "border-gray-100 bg-white hover:border-primary/40"
                }`}
              >
                <span className="text-3xl">{t.emoji}</span>
                <span className="mt-1 text-sm font-bold text-gray-800">{t.rotulo}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block text-sm font-semibold text-gray-700">
            Nome (como a equipe chama) *
            <input className="input-field mt-1" value={form.nome} onChange={(e) => mudar("nome", e.target.value)} placeholder={form.tipo === "caminhao" ? "Ex.: Caminhão Baú" : form.tipo === "moto" ? "Ex.: Moto da entrega" : "Ex.: Fiorino Branca"} required />
          </label>
          <label className="block text-sm font-semibold text-gray-700">
            Modelo *
            <input className="input-field mt-1" value={form.modelo} onChange={(e) => mudar("modelo", e.target.value)} placeholder={form.tipo === "caminhao" ? "Ex.: VW Delivery 9.170" : "Ex.: Fiat Fiorino 2020"} required />
          </label>
          <label className="block text-sm font-semibold text-gray-700">
            Placa
            <input className="input-field mt-1 uppercase" maxLength={10} value={form.placa} onChange={(e) => mudar("placa", e.target.value.toUpperCase())} placeholder="ABC1D23" />
          </label>
          <label className="block text-sm font-semibold text-gray-700">
            KM do painel {editando ? "" : "hoje"}
            <input
              type="number"
              min={0}
              inputMode="numeric"
              className="input-field mt-1"
              value={form.km}
              onChange={(e) => mudar("km", e.target.value)}
              disabled={editando && veiculo.emUso}
              placeholder="0"
            />
            {editando && veiculo.emUso && <span className="text-xs font-normal text-gray-500">Em uso: o km muda na devolução.</span>}
          </label>
        </div>

        <div>
          <p className="mb-1 text-sm font-semibold text-gray-700">Ícone</p>
          <div className="flex gap-2">
            {tipo.emojis.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => mudar("emoji", em)}
                className={`h-12 w-12 rounded-xl border-2 text-2xl ${form.emoji === em ? "border-primary bg-primary/5" : "border-gray-100 bg-white"}`}
              >
                {em}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-gray-50 p-3">
          <p className="mb-2 text-sm font-semibold text-gray-700">Como ele está agora</p>
          <div className="space-y-3">
            <Escolha opcoes={COMBUSTIVEL.map(([v]) => [v, v === "0" ? "⛽ Vazio" : `⛽ ${v}/5`])} valor={form.combustivel} aoMudar={(v) => mudar("combustivel", v)} />
            <Escolha
              opcoes={[
                ["está limpo", "✨ Limpo"],
                ["precisa limpar", "🧽 Precisa limpar"],
              ]}
              valor={form.limpeza}
              aoMudar={(v) => mudar("limpeza", v)}
            />
            <Escolha
              opcoes={[
                ["Bom", "👍 Sem avaria"],
                ["Ruim", "🔧 Com avaria"],
              ]}
              valor={form.estado}
              aoMudar={(v) => mudar("estado", v)}
            />
          </div>
        </div>

        {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onFechar} className="btn-secondary flex-1">
            Cancelar
          </button>
          <button type="submit" disabled={salvando} className="btn-primary flex-1">
            {salvando ? "Salvando..." : editando ? "Salvar" : "Cadastrar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}


// Botõezinhos ✏️ 🗑️ de um registro do histórico (Admin/Dev ou com permissão)
function AcoesRegistro({ registro, acoes, tipo, veiculo }) {
  if (!acoes || !registro?.id || (!acoes.podeEditar && !acoes.podeExcluir)) return null;
  return (
    <span className="ml-auto inline-flex gap-1">
      {acoes.podeEditar && (
        <button
          type="button"
          title="Corrigir registro"
          className="rounded px-1.5 py-0.5 text-xs hover:bg-gray-200"
          onClick={() => acoes.aoEditar({ registro, tipo, veiculo })}
        >
          ✏️
        </button>
      )}
      {acoes.podeExcluir && (
        <button
          type="button"
          title="Excluir registro"
          className="rounded px-1.5 py-0.5 text-xs hover:bg-red-100"
          onClick={() => acoes.aoExcluir({ registro, tipo, veiculo })}
        >
          🗑️
        </button>
      )}
    </span>
  );
}

// Corrigir um registro do histórico (saída, volta ou abastecimento)
export function ModalRegistroVeiculo({ alvo, onFechar, onFeito }) {
  const { registro, tipo, veiculo } = alvo;
  const [form, setForm] = useState({
    km: registro.km ?? "",
    combustivel: valorCombustivel(registro.combustivel),
    limpeza: precisaLimpar(registro.limpeza) ? "precisa limpar" : "está limpo",
    estado: comAvaria(registro.estado) ? "Ruim" : "Bom",
    obs: registro.obs || "",
  });
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const mudar = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }));

  const salvar = async (e) => {
    e.preventDefault();
    setErro("");
    if (form.km === "" || Number(form.km) < 0) {
      setErro("Informe o km do painel.");
      return;
    }
    setSalvando(true);
    try {
      await api.put(`/movimentacao-veiculos/${registro.id}`, {
        km: Number(form.km),
        combustivel: ROTULO_COMBUSTIVEL[form.combustivel],
        limpeza: form.limpeza,
        estado: form.estado,
        obs: form.obs,
      });
      onFeito("Registro corrigido.");
    } catch (error) {
      setErro(mensagemDeErro(error, "Não foi possível salvar."));
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Modal isOpen onClose={onFechar} title={`✏️ Corrigir ${tipo} · ${veiculo?.nome || "veículo"}`} size="sm">
      <form onSubmit={salvar} className="space-y-4 text-left">
        <p className="rounded-xl bg-gray-50 p-3 text-xs text-gray-600">
          {diaHora(registro.dataHora)}. Quem e quando não mudam aqui; para isso, exclua e registre de novo. Se for o último
          registro do veículo, o veículo também fica com estes dados.
        </p>
        <label className="block text-sm font-semibold text-gray-700">
          KM do painel *
          <input
            type="number"
            min="0"
            required
            inputMode="numeric"
            className="input-field mt-1 text-lg"
            value={form.km}
            onChange={(e) => mudar("km", e.target.value)}
          />
          <span className="text-xs font-normal text-gray-500">Fica entre o km do registro anterior e o do seguinte.</span>
        </label>
        <div>
          <p className="mb-1 text-sm font-semibold text-gray-700">⛽ Combustível</p>
          <Escolha
            opcoes={COMBUSTIVEL.map(([v]) => [v, v === "0" ? "Vazio" : `${v}/5`])}
            valor={form.combustivel}
            aoMudar={(v) => mudar("combustivel", v)}
          />
        </div>
        <div>
          <p className="mb-1 text-sm font-semibold text-gray-700">Limpeza</p>
          <Escolha
            opcoes={[
              ["está limpo", "✨ Limpo"],
              ["precisa limpar", "🧽 Precisa limpar"],
            ]}
            valor={form.limpeza}
            aoMudar={(v) => mudar("limpeza", v)}
          />
        </div>
        <div>
          <p className="mb-1 text-sm font-semibold text-gray-700">Estado</p>
          <Escolha
            opcoes={[
              ["Bom", "👍 Sem avaria"],
              ["Ruim", "🔧 Com avaria"],
            ]}
            valor={form.estado}
            aoMudar={(v) => mudar("estado", v)}
          />
        </div>
        <label className="block text-sm font-semibold text-gray-700">
          Observação
          <textarea rows={2} className="input-field mt-1" value={form.obs} onChange={(e) => mudar("obs", e.target.value)} />
        </label>
        {erro && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{erro}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={onFechar} className="btn-secondary flex-1">
            Cancelar
          </button>
          <button type="submit" disabled={salvando} className="btn-primary flex-1">
            {salvando ? "Salvando..." : "Salvar"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ---------------- Viagens ----------------

function Ponta({ titulo, registro, vazio, acoes, tipo, veiculo }) {
  if (!registro) return <div className="flex-1 rounded-xl border border-dashed border-gray-200 px-3 py-2 text-sm text-gray-400">{vazio}</div>;
  return (
    <div className="flex-1 rounded-xl bg-gray-50 px-3 py-2">
      <p className="flex items-center text-[11px] font-semibold uppercase tracking-wide text-gray-400">
        {titulo}
        <AcoesRegistro registro={registro} acoes={acoes} tipo={tipo} veiculo={veiculo} />
      </p>
      <p className="text-sm font-bold text-gray-800">
        {diaHora(registro.dataHora)} · {kmBr(registro.km)}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-600">
        <MedidorCombustivel rotulo={registro.combustivel} pequeno />
        <span className={precisaLimpar(registro.limpeza) ? "text-amber-700" : ""}>{textoLimpeza(registro.limpeza)}</span>
        <span className={comAvaria(registro.estado) ? "font-semibold text-red-700" : ""}>{textoEstado(registro.estado)}</span>
        {registro.modo === "emprestado" && <span className="text-purple-700">🤝 Emprestado</span>}
      </div>
      {registro.obs && <p className="mt-1 text-xs italic text-gray-500">“{registro.obs}”</p>}
    </div>
  );
}

export function CartaoViagem({ viagem, mostrarVeiculo = true, acoes }) {
  const s = SITUACAO_VIAGEM[viagem.situacao] || SITUACAO_VIAGEM.fechada;
  const naRua = viagem.situacao === "em_andamento" && viagem.saida ? minutosDesde(viagem.saida.dataHora) : null;
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-3 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        {mostrarVeiculo && (
          <span className="flex items-center gap-1.5 font-bold text-gray-800">
            <span className="text-xl">{emojiDoVeiculo(viagem.veiculo)}</span>
            {viagem.veiculo?.nome || "Veículo"}
          </span>
        )}
        <span className="text-sm text-gray-600">👤 {viagem.pessoa?.nome || "—"}</span>
        <span className={`ml-auto rounded-full px-2 py-0.5 text-xs font-bold ${s.pill}`}>{s.rotulo}</span>
      </div>
      <div className="mt-2 flex flex-col items-stretch gap-2 md:flex-row md:items-center">
        <Ponta titulo="🚀 Saiu" registro={viagem.saida} vazio="Saída não registrada" acoes={acoes} tipo="saída" veiculo={viagem.veiculo} />
        <div className="flex shrink-0 flex-row items-center justify-center gap-2 px-1 md:w-28 md:flex-col md:gap-0">
          {viagem.kmRodado !== null ? (
            <>
              <span className="text-lg font-black text-primary">{kmBr(viagem.kmRodado)}</span>
              <span className="text-xs text-gray-500">em {duracao(viagem.minutos)}</span>
            </>
          ) : naRua !== null ? (
            <span className="text-center text-xs font-semibold text-blue-700">na rua há {duracao(naRua)}</span>
          ) : (
            <span className="text-gray-300">→</span>
          )}
        </div>
        <Ponta
          titulo="🏁 Voltou"
          registro={viagem.volta}
          acoes={acoes}
          tipo="volta"
          veiculo={viagem.veiculo}
          vazio={viagem.situacao === "em_andamento" ? "Ainda não voltou" : "Devolução não registrada (saiu de novo depois)"}
        />
      </div>
      {viagem.abastecimentos?.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {viagem.abastecimentos.map((a) => (
            <span key={a.id} className="rounded-full bg-orange-50 px-2 py-0.5 text-xs font-semibold text-orange-700">
              ⛽ Abasteceu {valorDoAbastecimento(a.obs)} em {diaHora(a.dataHora)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function LinhaAbastecimento({ item, acoes }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-orange-100 bg-orange-50/60 px-3 py-2 text-sm">
      <span className="font-bold text-orange-800">⛽ {valorDoAbastecimento(item.obs) || "Abastecimento"}</span>
      <span className="text-gray-700">
        {emojiDoVeiculo(item.veiculo)} {item.veiculo?.nome}
      </span>
      <span className="text-gray-600">👤 {item.pessoa?.nome || "—"}</span>
      <span className="text-gray-500">
        {diaHora(item.dataHora)} · {kmBr(item.km)}
      </span>
      <MedidorCombustivel rotulo={item.combustivel} pequeno />
      <AcoesRegistro registro={item} acoes={acoes} tipo="abastecimento" veiculo={item.veiculo} />
    </div>
  );
}

// Barrinhas do resumo (por veículo / por pessoa)
export function Ranking({ titulo, linhas, rotulo }) {
  const maior = Math.max(1, ...linhas.map((l) => l.km));
  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
      <p className="mb-3 font-bold text-gray-800">{titulo}</p>
      {linhas.length === 0 && <p className="text-sm text-gray-400">Nada no período.</p>}
      <div className="space-y-2">
        {linhas.slice(0, 8).map((l, i) => (
          <div key={i}>
            <div className="flex justify-between gap-2 text-sm">
              <span className="truncate text-gray-700">{rotulo(l)}</span>
              <span className="whitespace-nowrap font-semibold text-gray-800">
                {kmBr(l.km)} <span className="font-normal text-gray-400">· {l.viagens} viagem(ns)</span>
              </span>
            </div>
            <div className="mt-1 h-2 rounded-full bg-gray-100">
              <div className="h-2 rounded-full bg-primary/70" style={{ width: `${Math.max(3, (l.km / maior) * 100)}%` }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
