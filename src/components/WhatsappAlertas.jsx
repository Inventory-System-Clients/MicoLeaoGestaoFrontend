import { useCallback, useEffect, useState } from "react";
import api from "../services/api";
import { mensagemDeErro } from "../utils/tarefas";

// Desenvolvimento → WhatsApp (10/12/2026): liga um número de WhatsApp pela
// Evolution API (a mesma do Grupo GK, numa instância própria) e manda alerta
// quando uma trocadora (Blynk) ou máquina do Vending Pago fica offline.

const ESTADOS = {
  open: { texto: "Conectado", cor: "bg-emerald-100 text-emerald-800" },
  connecting: { texto: "Esperando ler o QR Code", cor: "bg-amber-100 text-amber-800" },
  close: { texto: "Desconectado", cor: "bg-red-100 text-red-800" },
  inexistente: { texto: "Ainda não conectado", cor: "bg-gray-100 text-gray-700" },
  erro: { texto: "Erro ao falar com a Evolution", cor: "bg-red-100 text-red-800" },
};

const formatarNumero = (n) => {
  const d = String(n || "").replace(/^55/, "");
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : n;
};
const dataHora = (d) => (d ? new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "");

export function WhatsappAlertas() {
  const [config, setConfig] = useState(null);
  const [form, setForm] = useState(null);
  const [conexao, setConexao] = useState(null);
  const [qr, setQr] = useState(null);
  const [alertas, setAlertas] = useState(null);
  const [novoNumero, setNovoNumero] = useState({ nome: "", numero: "" });
  const [ocupado, setOcupado] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  const carregarConexao = useCallback(async () => {
    try {
      const { data } = await api.get("/whatsapp/conexao");
      setConexao(data);
      if (data.estado === "open") setQr(null);
    } catch (e) {
      setConexao({ configurado: true, estado: "erro", erro: mensagemDeErro(e, "Erro") });
    }
  }, []);

  const carregar = useCallback(async () => {
    try {
      const [c, a] = await Promise.all([api.get("/whatsapp/config"), api.get("/whatsapp/alertas")]);
      setConfig(c.data);
      setForm({ ...c.data, apiKey: "" });
      setAlertas(a.data);
      carregarConexao();
    } catch (e) {
      setErro(mensagemDeErro(e, "Não foi possível carregar o WhatsApp."));
    }
  }, [carregarConexao]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  // Enquanto o QR Code está na tela, confere a cada 5 s se já conectou
  useEffect(() => {
    if (!qr) return undefined;
    const t = setInterval(carregarConexao, 5000);
    return () => clearInterval(t);
  }, [qr, carregarConexao]);

  const acao = async (nome, fn, sucesso) => {
    setErro("");
    setAviso("");
    setOcupado(nome);
    try {
      const r = await fn();
      if (sucesso) setAviso(typeof sucesso === "function" ? sucesso(r) : sucesso);
      return r;
    } catch (e) {
      setErro(mensagemDeErro(e, "Não deu certo."));
      return null;
    } finally {
      setOcupado("");
    }
  };

  const salvar = (extra = {}) =>
    acao(
      "salvar",
      async () => {
        const corpo = {
          evolutionUrl: form.evolutionUrl || "",
          instancia: form.instancia || "",
          numeros: form.numeros,
          alertarTrocadoras: form.alertarTrocadoras,
          alertarVendPago: form.alertarVendPago,
          avisarQuandoVoltar: form.avisarQuandoVoltar,
          minutosTolerancia: Number(form.minutosTolerancia),
          ...(form.apiKey ? { apiKey: form.apiKey } : {}),
          ...extra,
        };
        const { data } = await api.put("/whatsapp/config", corpo);
        setConfig(data);
        setForm({ ...data, apiKey: "" });
        carregarConexao();
        return data;
      },
      extra.ativo === true ? "✅ Alertas ligados." : extra.ativo === false ? "Alertas desligados." : "✅ Salvo.",
    );

  const conectar = () =>
    acao("conectar", async () => {
      const { data } = await api.post("/whatsapp/conectar");
      if (data.estado === "open") {
        setQr(null);
        setAviso("✅ O WhatsApp já está conectado.");
      } else setQr(data);
      carregarConexao();
    });

  const testar = () =>
    acao("teste", async () => (await api.post("/whatsapp/teste")).data, (r) => `✅ Teste enviado para ${r.enviados} número(s).`);

  const verificarAgora = () =>
    acao("verificar", async () => {
      const { data } = await api.post("/whatsapp/verificar");
      setAlertas(data);
    }, "Verificado agora.");

  const adicionarNumero = () => {
    const digitos = novoNumero.numero.replace(/\D/g, "");
    if (digitos.length < 10) {
      setErro("Digite o número com DDD (ex.: 11 99999-0000).");
      return;
    }
    setErro("");
    setForm((f) => ({ ...f, numeros: [...f.numeros, { nome: novoNumero.nome.trim(), numero: digitos }] }));
    setNovoNumero({ nome: "", numero: "" });
  };

  if (!form) {
    return erro ? (
      <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</p>
    ) : (
      <p className="py-8 text-center text-gray-500">Carregando WhatsApp...</p>
    );
  }

  const estado = ESTADOS[conexao?.estado] || (conexao?.configurado ? { texto: "Verificando...", cor: "bg-gray-100 text-gray-700" } : null);
  const numerosMudaram = JSON.stringify(form.numeros) !== JSON.stringify(config.numeros);

  return (
    <div className="space-y-6">
      {erro && <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">{erro}</p>}
      {aviso && <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">{aviso}</p>}

      {/* Liga/desliga */}
      <section className="flex flex-col gap-3 rounded-2xl border border-gray-100 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-lg font-black text-gray-900">
            {config.ativo ? "🟢 Alertas ligados" : "⚪ Alertas desligados"}
          </p>
          <p className="text-sm text-gray-600">
            Manda WhatsApp quando uma trocadora ou máquina do Vending Pago fica offline (e quando volta).
          </p>
        </div>
        <button
          type="button"
          className={config.ativo ? "rounded-xl bg-gray-100 px-4 py-2 font-bold text-gray-800 hover:bg-gray-200" : "btn-primary"}
          disabled={Boolean(ocupado)}
          onClick={() => salvar({ ativo: !config.ativo })}
        >
          {config.ativo ? "Desligar" : "Ligar alertas"}
        </button>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Evolution API */}
        <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <h2 className="text-lg font-black text-gray-900">1. Evolution API</h2>
          <p className="mb-3 text-sm text-gray-600">
            A mesma do Grupo GK (mesma URL e chave). Use uma instância só do Mico Leão — não a do GK.
          </p>
          <label className="mb-1 block text-sm font-semibold text-gray-700">URL</label>
          <input
            className="input-field mb-3"
            placeholder="https://evolution.seudominio.com.br"
            value={form.evolutionUrl || ""}
            onChange={(e) => setForm({ ...form, evolutionUrl: e.target.value })}
          />
          <label className="mb-1 block text-sm font-semibold text-gray-700">Chave (apikey)</label>
          <input
            className="input-field mb-3"
            type="password"
            autoComplete="off"
            placeholder={config.apiKeyConfigurada ? `Salva (${config.apiKeyMascarada}) — deixe vazio para manter` : "Cole a apikey"}
            value={form.apiKey}
            onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
          />
          <label className="mb-1 block text-sm font-semibold text-gray-700">Instância</label>
          <input
            className="input-field mb-3"
            placeholder="micoleao-alertas"
            value={form.instancia || ""}
            onChange={(e) => setForm({ ...form, instancia: e.target.value })}
          />
          <button type="button" className="btn-primary" disabled={Boolean(ocupado)} onClick={() => salvar()}>
            {ocupado === "salvar" ? "Salvando..." : "Salvar"}
          </button>
        </section>

        {/* Conexão do número */}
        <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <h2 className="text-lg font-black text-gray-900">2. Conectar o WhatsApp</h2>
          <p className="mb-3 text-sm text-gray-600">
            O número que vai <b>mandar</b> os alertas. No celular: WhatsApp → Aparelhos conectados → Conectar aparelho → ler o QR Code.
          </p>
          {!conexao?.configurado ? (
            <p className="text-sm text-gray-500">Salve a URL, a chave e a instância primeiro.</p>
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                {estado && <span className={`rounded-full px-3 py-1 text-sm font-bold ${estado.cor}`}>{estado.texto}</span>}
                <button type="button" className="rounded-lg px-2 py-1 text-xs font-semibold text-gray-500 hover:bg-gray-100" onClick={carregarConexao}>
                  🔄 Atualizar
                </button>
              </div>
              {conexao.erro && <p className="mb-3 text-sm text-red-700">{conexao.erro}</p>}
              {conexao.estado !== "open" && (
                <button type="button" className="btn-primary" disabled={Boolean(ocupado)} onClick={conectar}>
                  {ocupado === "conectar" ? "Gerando..." : qr ? "Gerar outro QR Code" : "Gerar QR Code"}
                </button>
              )}
              {qr?.qrBase64 && conexao.estado !== "open" && (
                <img src={qr.qrBase64} alt="QR Code do WhatsApp" className="mt-3 h-64 w-64 rounded-xl border" />
              )}
              {qr?.pairingCode && conexao.estado !== "open" && (
                <p className="mt-2 text-sm text-gray-700">
                  Ou use o código: <b className="font-mono">{qr.pairingCode}</b>
                </p>
              )}
              {conexao.estado === "open" && (
                <button type="button" className="btn-primary" disabled={Boolean(ocupado) || !config.numeros.length} onClick={testar}>
                  {ocupado === "teste" ? "Enviando..." : "📨 Mandar mensagem de teste"}
                </button>
              )}
            </>
          )}
        </section>

        {/* Quem recebe */}
        <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <h2 className="text-lg font-black text-gray-900">3. Quem recebe os alertas</h2>
          <p className="mb-3 text-sm text-gray-600">Um ou mais números (com DDD). Todos recebem a mesma mensagem.</p>
          {form.numeros.length === 0 && <p className="mb-3 text-sm text-gray-500">Nenhum número ainda.</p>}
          <ul className="mb-3 space-y-2">
            {form.numeros.map((n, i) => (
              <li key={`${n.numero}-${i}`} className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2">
                <span className="text-sm">
                  <b>{formatarNumero(n.numero)}</b>
                  {n.nome && <span className="text-gray-600"> · {n.nome}</span>}
                </span>
                <button
                  type="button"
                  className="rounded px-2 text-sm text-red-600 hover:bg-red-50"
                  onClick={() => setForm({ ...form, numeros: form.numeros.filter((_, j) => j !== i) })}
                  title="Tirar"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <input
              className="input-field w-40 flex-1"
              placeholder="(11) 99999-0000"
              inputMode="tel"
              value={novoNumero.numero}
              onChange={(e) => setNovoNumero({ ...novoNumero, numero: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), adicionarNumero())}
            />
            <input
              className="input-field w-32 flex-1"
              placeholder="Nome (opcional)"
              value={novoNumero.nome}
              onChange={(e) => setNovoNumero({ ...novoNumero, nome: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), adicionarNumero())}
            />
            <button type="button" className="rounded-xl bg-gray-900 px-4 py-2 font-bold text-white" onClick={adicionarNumero}>
              + Adicionar
            </button>
          </div>
          {numerosMudaram && (
            <button type="button" className="btn-primary mt-3" disabled={Boolean(ocupado)} onClick={() => salvar()}>
              {ocupado === "salvar" ? "Salvando..." : "Salvar números"}
            </button>
          )}
        </section>

        {/* O que avisar */}
        <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <h2 className="text-lg font-black text-gray-900">4. O que avisar</h2>
          {[
            ["alertarTrocadoras", "Trocadora (Blynk) offline"],
            ["alertarVendPago", "Máquina do Vending Pago offline"],
            ["avisarQuandoVoltar", "Avisar também quando voltar a ficar online"],
          ].map(([campo, rotulo]) => (
            <label key={campo} className="mt-2 flex items-center gap-2 text-sm font-semibold text-gray-800">
              <input
                type="checkbox"
                className="h-4 w-4"
                checked={Boolean(form[campo])}
                onChange={(e) => setForm({ ...form, [campo]: e.target.checked })}
              />
              {rotulo}
            </label>
          ))}
          <label className="mt-4 block text-sm font-semibold text-gray-700">Esperar antes de avisar (trocadora)</label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0"
              max="240"
              className="input-field w-24"
              value={form.minutosTolerancia}
              onChange={(e) => setForm({ ...form, minutosTolerancia: e.target.value })}
            />
            <span className="text-sm text-gray-700">minutos offline (evita aviso por queda rápida de internet)</span>
          </div>
          <p className="mt-2 text-xs text-gray-500">
            Vending Pago: a situação vem da última vez que o atalho foi clicado no VendTEF, então o aviso sai quando os dados forem atualizados.
          </p>
          <button type="button" className="btn-primary mt-3" disabled={Boolean(ocupado)} onClick={() => salvar()}>
            {ocupado === "salvar" ? "Salvando..." : "Salvar"}
          </button>
        </section>
      </div>

      {/* Offline agora */}
      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-black text-gray-900">Offline agora</h2>
          <button
            type="button"
            className="rounded-lg bg-gray-100 px-3 py-1 text-sm font-semibold text-gray-800 hover:bg-gray-200"
            disabled={Boolean(ocupado) || !config.ativo}
            onClick={verificarAgora}
            title={config.ativo ? "" : "Ligue os alertas para verificar"}
          >
            {ocupado === "verificar" ? "Verificando..." : "🔄 Verificar agora"}
          </button>
        </div>
        <p className="mb-3 text-xs text-gray-500">
          O sistema confere sozinho a cada 2 minutos (com os alertas ligados).
          {alertas?.ultimaVerificacao && ` Última: ${dataHora(alertas.ultimaVerificacao.em)}.`}
          {alertas?.ultimaVerificacao?.erro && <span className="text-red-600"> {alertas.ultimaVerificacao.erro}</span>}
        </p>
        {!alertas?.offline?.length ? (
          <p className="text-sm text-gray-500">Nada offline.</p>
        ) : (
          <ul className="space-y-2">
            {alertas.offline.map((a) => (
              <li key={a.chave} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm">
                <span>
                  <b>{a.nome}</b> <span className="text-gray-600">· desde {dataHora(a.offlineDesde)}</span>
                </span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${a.avisadoEm ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"}`}>
                  {a.avisadoEm ? `avisado ${dataHora(a.avisadoEm)}` : "ainda não avisado"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default WhatsappAlertas;
