import { useEffect, useMemo, useState } from "react";
import api from "../services/api";
import { aviso } from "../utils/alerts";
import { SelectBusca } from "./SelectBusca";
import { enviarImagemParaCloudinary } from "../utils/cloudinary";
import { rotuloPonto } from "../utils/lojas";
import { CampoDinheiro } from "./CampoDinheiro";

// Registrar Dinheiro (desde 09/12/2026): o fechamento é sempre de UMA máquina.
// Shopping (opcional) → loja → máquina → período (dias inteiros, 00:00 a
// 23:59 no horário de Brasília). A tela traz sozinha o dinheiro dos malotes
// contados e compara com o dinheiro que a máquina marcou: trocadora pelo
// Blynk, máquina geradora pelo Vending Pago. Cartão/Pix vêm da mesma fonte.

const FUSO = "America/Sao_Paulo";
const hojeBrasilia = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const diaBrasilia = (data) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(data));
const p2 = (n) => String(n).padStart(2, "0");
const somarDias = (dia, qtd) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + qtd);
  return d.toISOString().slice(0, 10);
};
const ultimoDia = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
const intervaloMes = (deslocamento) => {
  const [a, m] = hojeBrasilia().split("-").map(Number);
  const data = new Date(Date.UTC(a, m - 1 + deslocamento, 1));
  const ano = data.getUTCFullYear();
  const mes = data.getUTCMonth() + 1;
  const inicio = `${ano}-${p2(mes)}-01`;
  const fimMes = `${ano}-${p2(mes)}-${p2(ultimoDia(ano, mes))}`;
  return { inicio, fim: fimMes < hojeBrasilia() ? fimMes : hojeBrasilia() };
};
const nomeMes = (deslocamento) => {
  const [a, m] = hojeBrasilia().split("-").map(Number);
  return new Date(Date.UTC(a, m - 1 + deslocamento, 15)).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });
};
const dataBr = (dia) => (dia ? dia.split("-").reverse().join("/") : "—");
const reais = (v) =>
  v === null || v === undefined ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const FONTE = {
  BLYNK: { nome: "Blynk", icone: "⚡" },
  VENDPAGO: { nome: "Vending Pago", icone: "💳" },
};

const RegistrarDinheiro = ({ lojas, maquinas, usuarios, onSubmit }) => {
  const [shoppings, setShoppings] = useState([]);
  const [shoppingSelecionado, setShoppingSelecionado] = useState("");
  const [lojaSelecionada, setLojaSelecionada] = useState("");
  const [maquinaSelecionada, setMaquinaSelecionada] = useState("");
  const [dataInicio, setDataInicio] = useState(() => intervaloMes(0).inicio);
  const [dataFim, setDataFim] = useState(hojeBrasilia);
  const [ultimoFim, setUltimoFim] = useState(null);
  const [conferencia, setConferencia] = useState(null);
  const [carregando, setCarregando] = useState(false);
  const [erroConferencia, setErroConferencia] = useState("");
  const [malotesEscolhidos, setMalotesEscolhidos] = useState([]);
  const [dinheiroSemMalote, setDinheiroSemMalote] = useState("");
  const [cartaoManual, setCartaoManual] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [conferidoPorId, setConferidoPorId] = useState("");
  const [comprovanteUrl, setComprovanteUrl] = useState("");
  const [enviandoComprovante, setEnviandoComprovante] = useState(false);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    api
      .get("/shoppings")
      .then(({ data }) => setShoppings((Array.isArray(data) ? data : data?.shoppings || []).filter((s) => s.ativo !== false)))
      .catch(() => setShoppings([]));
  }, []);

  const lojasDoShopping = useMemo(
    () => (lojas || []).filter((l) => !shoppingSelecionado || l.shoppingId === shoppingSelecionado),
    [lojas, shoppingSelecionado],
  );
  const maquinasDaLoja = useMemo(
    () =>
      (maquinas || [])
        .filter((m) => m.lojaId === lojaSelecionada && m.geradoraReceita && m.ativo !== false)
        .sort((a, b) =>
          (a.categoriaGeradora === "TROCADORA" ? 0 : 1) - (b.categoriaGeradora === "TROCADORA" ? 0 : 1) ||
          String(a.codigo).localeCompare(String(b.codigo), "pt-BR", { numeric: true }),
        ),
    [maquinas, lojaSelecionada],
  );

  const escolherShopping = (id) => {
    setShoppingSelecionado(id);
    const loja = (lojas || []).find((l) => l.id === lojaSelecionada);
    if (id && loja && loja.shoppingId !== id) {
      setLojaSelecionada("");
      setMaquinaSelecionada("");
    }
  };
  const escolherLoja = (id) => {
    setLojaSelecionada(id);
    const loja = (lojas || []).find((l) => l.id === id);
    if (loja?.shoppingId && !shoppingSelecionado) setShoppingSelecionado(loja.shoppingId);
    const daLoja = (maquinas || []).filter((m) => m.lojaId === id && m.geradoraReceita && m.ativo !== false);
    setMaquinaSelecionada(daLoja.length === 1 ? daLoja[0].id : "");
  };

  // Início sugerido: dia seguinte ao último fechamento dessa máquina
  useEffect(() => {
    if (!lojaSelecionada || !maquinaSelecionada) return undefined;
    let ativo = true;
    api
      .get("/registro-dinheiro/ultimo-fechamento", { params: { lojaId: lojaSelecionada, maquinaId: maquinaSelecionada } })
      .then(({ data }) => {
        if (!ativo) return;
        const fim = data?.ultimoFim ? diaBrasilia(data.ultimoFim) : null;
        setUltimoFim(fim);
        if (fim) {
          const proximo = somarDias(fim, 1);
          setDataInicio(proximo <= hojeBrasilia() ? proximo : hojeBrasilia());
          setDataFim(hojeBrasilia());
        }
      })
      .catch(() => ativo && setUltimoFim(null));
    return () => {
      ativo = false;
    };
  }, [lojaSelecionada, maquinaSelecionada]);

  // Conferência automática: malotes + dinheiro e cartão/Pix da máquina
  useEffect(() => {
    if (!maquinaSelecionada || !dataInicio || !dataFim || dataInicio > dataFim) {
      setConferencia(null);
      return undefined;
    }
    let ativo = true;
    setCarregando(true);
    setErroConferencia("");
    const t = setTimeout(() => {
      api
        .get("/registro-dinheiro/conferencia", { params: { maquinaId: maquinaSelecionada, inicio: dataInicio, fim: dataFim } })
        .then(({ data }) => {
          if (!ativo) return;
          setConferencia(data);
          // Trocadora sozinha na loja ou máquina avulsa: os malotes são dela.
          // Loja com várias trocadoras: escolha quais malotes são desta.
          const todosDela = data.maquina.tipo !== "TROCADORA" || data.trocadorasNaLoja <= 1;
          setMalotesEscolhidos(todosDela ? data.malotes.map((m) => m.id) : []);
        })
        .catch((e) => ativo && (setConferencia(null), setErroConferencia(e?.response?.data?.error || "Não foi possível buscar os valores.")))
        .finally(() => ativo && setCarregando(false));
    }, 250);
    return () => {
      ativo = false;
      clearTimeout(t);
    };
  }, [maquinaSelecionada, dataInicio, dataFim]);

  const malotes = conferencia?.malotes || [];
  const temMalotes = malotes.length > 0;
  const dinheiroContado = temMalotes
    ? malotes.filter((m) => malotesEscolhidos.includes(m.id)).reduce((t, m) => t + Number(m.valorContado || 0), 0)
    : Number(dinheiroSemMalote || 0);
  const temFonte = Boolean(conferencia?.fonte);
  const diferenca = temFonte ? Number((dinheiroContado - Number(conferencia.dinheiroMaquina || 0)).toFixed(2)) : null;
  const bate = diferenca !== null && Math.abs(diferenca) < 0.01;
  const cartaoPix = temFonte ? Number(conferencia.cartaoPix || 0) : Number(cartaoManual || 0);
  const fonte = FONTE[conferencia?.fonte];
  const maquinaAtual = maquinasDaLoja.find((m) => m.id === maquinaSelecionada);

  const atalhos = [
    ["Este mês", () => intervaloMes(0)],
    [`Mês passado (${nomeMes(-1)})`, () => intervaloMes(-1)],
    ...(ultimoFim ? [["Desde o último fechamento", () => ({ inicio: somarDias(ultimoFim, 1), fim: hojeBrasilia() })]] : []),
  ];

  const alternarMalote = (id) =>
    setMalotesEscolhidos((atual) => (atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]));

  const handleSelecionarComprovante = async (e) => {
    const arquivo = e.target.files?.[0];
    if (!arquivo) return;
    try {
      setEnviandoComprovante(true);
      setComprovanteUrl(await enviarImagemParaCloudinary(arquivo));
    } catch {
      aviso("Erro no upload", "Não foi possível enviar a foto. Tente novamente.");
    } finally {
      setEnviandoComprovante(false);
      e.target.value = "";
    }
  };

  const limpar = () => {
    setMaquinaSelecionada("");
    setConferencia(null);
    setMalotesEscolhidos([]);
    setDinheiroSemMalote("");
    setCartaoManual("");
    setObservacoes("");
    setConferidoPorId("");
    setComprovanteUrl("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!lojaSelecionada || !maquinaSelecionada) {
      aviso("Falta escolher", "Escolha a loja e a máquina do fechamento.");
      return;
    }
    if (!dataInicio || !dataFim || dataInicio > dataFim) {
      aviso("Período inválido", "A data de início não pode ser depois da data fim.");
      return;
    }
    if (dataFim > hojeBrasilia()) {
      aviso("Período inválido", "A data fim não pode ser no futuro.");
      return;
    }
    if (enviandoComprovante) {
      aviso("Aguarde", "A foto ainda está sendo enviada.");
      return;
    }
    if (!conferencia) {
      aviso("Aguarde", "Ainda estou buscando os valores da máquina.");
      return;
    }
    if (temMalotes && conferencia.maquina.tipo === "TROCADORA" && conferencia.trocadorasNaLoja > 1 && !malotesEscolhidos.length) {
      aviso("Escolha os malotes", "Esta loja tem mais de uma trocadora: marque quais malotes são desta trocadora.");
      return;
    }
    setSalvando(true);
    try {
      const salvo = await onSubmit({
        loja: lojaSelecionada,
        maquina: maquinaSelecionada,
        registrarTotalLoja: false,
        inicio: `${dataInicio}T00:00:00-03:00`,
        fim: `${dataFim}T23:59:59-03:00`,
        valorDinheiro: Number(dinheiroContado.toFixed(2)),
        valorCartaoPix: Number(cartaoPix.toFixed(2)),
        valorBlink: 0,
        quantidadeFichasBlink: null,
        observacoes: observacoes.trim() === "" ? null : observacoes.trim(),
        conferidoPorId: conferidoPorId || null,
        comprovanteUrl: comprovanteUrl.trim() === "" ? null : comprovanteUrl.trim(),
        gastosVariaveis: [],
        maloteIds: temMalotes ? malotesEscolhidos : [],
      });
      if (salvo) limpar();
    } finally {
      setSalvando(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* 1. Onde */}
      <div className="rounded-lg border border-orange-100 bg-orange-50/60 p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-orange-800">
          <span className="text-lg">🏬</span> 1. Shopping, loja e máquina
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">Shopping (opcional)</label>
            <SelectBusca
              opcoes={shoppings.map((s) => ({ valor: s.id, rotulo: s.nome }))}
              valor={shoppingSelecionado}
              aoMudar={escolherShopping}
              opcaoVazia="Todos os shoppings"
              placeholder="Buscar shopping"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">Loja</label>
            <SelectBusca
              opcoes={lojasDoShopping.map((l) => ({ valor: l.id, rotulo: rotuloPonto(l) }))}
              valor={lojaSelecionada}
              aoMudar={escolherLoja}
              placeholder="Selecione a loja"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">Máquina</label>
            <SelectBusca
              opcoes={maquinasDaLoja.map((m) => ({
                valor: m.id,
                rotulo: `${m.categoriaGeradora === "TROCADORA" ? "⚡ Trocadora" : "🎮 Máquina"} ${m.codigo}${m.nome ? ` · ${m.nome}` : ""}`,
              }))}
              valor={maquinaSelecionada}
              aoMudar={setMaquinaSelecionada}
              placeholder={lojaSelecionada ? "Selecione a máquina" : "Escolha a loja antes"}
              disabled={!lojaSelecionada}
              required
            />
            {lojaSelecionada && !maquinasDaLoja.length && (
              <p className="mt-1 text-xs text-amber-700">Esta loja não tem trocadora nem máquina geradora de dinheiro cadastrada.</p>
            )}
          </div>
        </div>
        {maquinaAtual && (
          <p className="mt-2 text-xs text-gray-600">
            {maquinaAtual.categoriaGeradora === "TROCADORA"
              ? "⚡ Trocadora: dinheiro e cartão/Pix vêm do Blynk."
              : "💳 Máquina geradora de dinheiro: dinheiro e cartão/Pix vêm do Vending Pago."}
          </p>
        )}
      </div>

      {/* 2. Período */}
      <div className="rounded-lg border border-blue-100 bg-blue-50/60 p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-blue-800">
          <span className="text-lg">📅</span> 2. Data do fechamento
        </h3>
        <div className="mb-3 flex flex-wrap gap-2">
          {atalhos.map(([rotulo, calcular]) => {
            const { inicio, fim } = calcular();
            const ativo = inicio === dataInicio && fim === dataFim;
            return (
              <button
                key={rotulo}
                type="button"
                onClick={() => {
                  setDataInicio(inicio);
                  setDataFim(fim);
                }}
                className={`rounded-full px-3 py-1 text-sm font-semibold transition ${ativo ? "bg-blue-600 text-white" : "bg-white text-blue-800 ring-1 ring-blue-200 hover:bg-blue-100"}`}
              >
                {rotulo}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">Início</label>
            <div className="flex items-center gap-2">
              <input type="date" className="input-field" value={dataInicio} max={hojeBrasilia()} onChange={(e) => setDataInicio(e.target.value)} required />
              <span className="rounded-md bg-white px-2 py-1 text-sm font-semibold text-gray-500 ring-1 ring-gray-200">00:00</span>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">Fim</label>
            <div className="flex items-center gap-2">
              <input type="date" className="input-field" value={dataFim} max={hojeBrasilia()} onChange={(e) => setDataFim(e.target.value)} required />
              <span className="rounded-md bg-white px-2 py-1 text-sm font-semibold text-gray-500 ring-1 ring-gray-200">23:59</span>
            </div>
          </div>
        </div>
        <p className="mt-2 text-xs text-gray-500">
          Horário de Brasília. {ultimoFim ? `Último fechamento desta máquina terminou em ${dataBr(ultimoFim)}; o início já vem no dia seguinte.` : "Esta máquina ainda não tem fechamento."}
        </p>
      </div>

      {/* 3. Conferência automática */}
      <div className="rounded-lg border border-emerald-100 bg-emerald-50/50 p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-emerald-800">
          <span className="text-lg">🔎</span> 3. Conferência automática
        </h3>
        {!maquinaSelecionada ? (
          <p className="text-sm text-gray-500">Escolha a máquina para o sistema trazer o malote, o dinheiro da máquina e o cartão/Pix.</p>
        ) : carregando && !conferencia ? (
          <p className="animate-pulse text-sm text-gray-500">Buscando malotes e valores da máquina…</p>
        ) : erroConferencia ? (
          <p className="text-sm text-red-600">{erroConferencia}</p>
        ) : conferencia ? (
          <div className={`space-y-3 ${carregando ? "opacity-60" : ""}`}>
            {/* Resultado */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="min-w-0 rounded-xl border border-gray-200 bg-white p-3">
                <div className="text-xs font-semibold uppercase text-gray-500">💰 Dinheiro do malote</div>
                <div className="truncate text-2xl font-extrabold text-gray-900">{reais(dinheiroContado)}</div>
                <div className="text-xs text-gray-500">
                  {temMalotes ? `${malotesEscolhidos.length} de ${malotes.length} malote(s) contado(s)` : "sem malote contado"}
                </div>
              </div>
              <div className="min-w-0 rounded-xl border border-gray-200 bg-white p-3">
                <div className="text-xs font-semibold uppercase text-gray-500">
                  {fonte ? `${fonte.icone} Dinheiro na máquina (${fonte.nome})` : "Dinheiro na máquina"}
                </div>
                <div className="truncate text-2xl font-extrabold text-gray-900">{temFonte ? reais(conferencia.dinheiroMaquina) : "—"}</div>
                <div className="truncate text-xs text-gray-500" title={conferencia.origem || ""}>
                  {temFonte ? conferencia.origem : "sem fonte ligada"}
                </div>
              </div>
              <div
                className={`min-w-0 rounded-xl border p-3 ${
                  diferenca === null ? "border-gray-200 bg-white" : bate ? "border-emerald-300 bg-emerald-100" : "border-red-300 bg-red-50"
                }`}
              >
                <div className="text-xs font-semibold uppercase text-gray-500">⚖️ Diferença</div>
                <div className={`truncate text-2xl font-extrabold ${diferenca === null ? "text-gray-400" : bate ? "text-emerald-700" : "text-red-700"}`}>
                  {diferenca === null ? "—" : bate ? "Bate ✅" : `${diferenca > 0 ? "+" : ""}${reais(diferenca)}`}
                </div>
                <div className="text-xs text-gray-600">
                  {diferenca === null
                    ? "sem o dinheiro da máquina não dá para comparar"
                    : bate
                      ? "malote igual ao que a máquina marcou"
                      : diferenca > 0
                        ? "sobrou dinheiro no malote"
                        : "faltou dinheiro no malote"}
                </div>
              </div>
            </div>

            {/* Cartão e Pix */}
            <div className="rounded-xl border border-gray-200 bg-white p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-sm font-bold text-gray-700">💳 Cartão e Pix {fonte ? `(${fonte.nome})` : ""}</span>
                {temFonte ? (
                  <span className="text-xl font-extrabold text-gray-900">{reais(conferencia.cartaoPix)}</span>
                ) : (
                  <CampoDinheiro value={cartaoManual} aoMudar={setCartaoManual} className="input-field max-w-[10rem]" />
                )}
              </div>
              {conferencia.detalheCartao && (
                <div className="mt-1 flex flex-wrap gap-x-4 text-xs text-gray-500">
                  <span>Crédito {reais(conferencia.detalheCartao.credito)}</span>
                  <span>Débito {reais(conferencia.detalheCartao.debito)}</span>
                  <span>Pix {reais(conferencia.detalheCartao.pix)}</span>
                  {conferencia.detalheCartao.outros > 0 && <span>Outros {reais(conferencia.detalheCartao.outros)}</span>}
                </div>
              )}
              <div className="mt-2 border-t border-gray-100 pt-2 text-sm text-gray-700">
                Total do fechamento: <b>{reais(dinheiroContado + cartaoPix)}</b>
                <span className="text-xs text-gray-500"> (dinheiro do malote + cartão/Pix)</span>
              </div>
            </div>

            {/* Malotes */}
            {temMalotes ? (
              <div className="rounded-xl border border-gray-200 bg-white p-3">
                <div className="mb-2 text-sm font-bold text-gray-700">
                  🔒 Malotes contados de {conferencia.loja?.nome}
                  {conferencia.maquina.tipo === "TROCADORA" && conferencia.trocadorasNaLoja > 1 && (
                    <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-800">
                      a loja tem {conferencia.trocadorasNaLoja} trocadoras: marque só os desta
                    </span>
                  )}
                </div>
                <div className="space-y-1">
                  {malotes.map((m) => (
                    <label key={m.id} className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2 py-1.5 hover:bg-gray-50">
                      <span className="flex items-center gap-2 text-sm">
                        <input type="checkbox" checked={malotesEscolhidos.includes(m.id)} onChange={() => alternarMalote(m.id)} />
                        Lacre <b>{m.numeroLacre}</b>
                        <span className="text-xs text-gray-500">contado em {dataBr(m.dataContagem)}</span>
                      </span>
                      <span className="font-semibold tabular-nums">{reais(m.valorContado)}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-gray-200 bg-white p-3">
                <p className="mb-2 text-sm text-gray-600">
                  Nenhum malote contado e livre nesta loja. Se o dinheiro foi contado fora do malote, digite aqui:
                </p>
                <CampoDinheiro value={dinheiroSemMalote} aoMudar={setDinheiroSemMalote} className="input-field max-w-[12rem]" />
              </div>
            )}

            {conferencia.avisos?.length > 0 && (
              <ul className="space-y-1 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                {conferencia.avisos.map((a) => (
                  <li key={a}>⚠️ {a}</li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>

      {/* 4. Quem conferiu e foto */}
      <div className="rounded-lg border border-violet-100 bg-violet-50/70 p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-violet-800">
          <span className="text-lg">✍️</span> 4. Conferido por
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">👤 Quem conferiu (opcional)</label>
            <SelectBusca
              opcoes={(usuarios || []).map((usuario) => ({ valor: usuario.id, rotulo: usuario.nome ?? "" }))}
              valor={conferidoPorId}
              aoMudar={setConferidoPorId}
              opcaoVazia="Ninguém conferiu junto"
              placeholder="Buscar pessoa"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">📸 Foto/comprovante (opcional)</label>
            <input
              type="file"
              accept="image/*"
              onChange={handleSelecionarComprovante}
              disabled={enviandoComprovante}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-orange-500"
            />
            {enviandoComprovante && <p className="mt-1 text-xs text-gray-500">Enviando foto...</p>}
            {!enviandoComprovante && comprovanteUrl && (
              <div className="mt-2 flex items-center gap-3">
                <img src={comprovanteUrl} alt="Comprovante" className="h-14 w-14 rounded-lg border border-gray-300 object-cover" />
                <span className="text-xs font-semibold text-emerald-700">✅ Foto anexada</span>
                <button type="button" onClick={() => setComprovanteUrl("")} className="text-xs font-bold text-red-600 hover:text-red-700">
                  Remover
                </button>
              </div>
            )}
          </div>
        </div>
        <div className="mt-3">
          <label className="mb-1 block text-sm font-bold text-gray-700">📝 Observações</label>
          <textarea value={observacoes} onChange={(e) => setObservacoes(e.target.value)} className="input-field min-h-22.5" rows={3} />
        </div>
      </div>

      <p className="text-xs text-gray-500">
        O total da loja no relatório é a soma das trocadoras. Máquinas geradoras de dinheiro (avulsas) aparecem separadas. Gastos variáveis
        agora são lançados só na tela Gastos Variáveis.
      </p>

      <button type="submit" className="btn-primary w-full" disabled={salvando || carregando || !conferencia}>
        {salvando ? "Salvando…" : "🎁 Registrar fechamento"}
      </button>
    </form>
  );
};

export default RegistrarDinheiro;
