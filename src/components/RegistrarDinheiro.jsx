import { useEffect, useState } from "react";
import api from "../services/api";
import { aviso } from "../utils/alerts";
import { SelectBusca } from "./SelectBusca";
import { enviarImagemParaCloudinary } from "../utils/cloudinary";
import { rotuloPonto } from "../utils/lojas";
import { CampoDinheiro } from "./CampoDinheiro";

const paraDataISO = (data) => {
  const ano = data.getFullYear();
  const mes = String(data.getMonth() + 1).padStart(2, "0");
  const dia = String(data.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
};

const dataDeHoje = () => paraDataISO(new Date());

const dataDiasAtras = (dias) => {
  const data = new Date();
  data.setDate(data.getDate() - dias);
  return paraDataISO(data);
};

const diaSeguinte = (dataISO) => {
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  const data = new Date(ano, mes - 1, dia);
  data.setDate(data.getDate() + 1);
  return paraDataISO(data);
};

const RegistrarDinheiro = ({ lojas, maquinas, usuarios, onSubmit }) => {
  const [lojaSelecionada, setLojaSelecionada] = useState("");
  const [maquinaSelecionada, setMaquinaSelecionada] = useState("");
  const [registrarTotalLoja, setRegistrarTotalLoja] = useState(false);
  const [dataInicio, setDataInicio] = useState(() => dataDiasAtras(30));
  const [dataFim, setDataFim] = useState(dataDeHoje);
  const [valorDinheiro, setValorDinheiro] = useState("");
  const [valorCartaoPix, setValorCartaoPix] = useState("");
  const [valorBlink, setValorBlink] = useState("");
  const [quantidadeFichasBlink, setQuantidadeFichasBlink] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [gastosVariaveis, setGastosVariaveis] = useState([]);
  const [conferidoPorId, setConferidoPorId] = useState("");
  const [comprovanteUrl, setComprovanteUrl] = useState("");
  const [enviandoComprovante, setEnviandoComprovante] = useState(false);
  const [valorEsperado, setValorEsperado] = useState(null);
  const [carregandoEsperado, setCarregandoEsperado] = useState(false);
  const [quantidadeFichasSistema, setQuantidadeFichasSistema] = useState(null);
  // Malotes contados da loja (ainda não usados): os escolhidos se somam no Dinheiro
  const [malotesDisponiveis, setMalotesDisponiveis] = useState([]);
  const [malotesEscolhidos, setMalotesEscolhidos] = useState([]);

  const somaMalotes = (lista, ids) =>
    lista.filter((m) => ids.includes(m.id)).reduce((total, m) => total + Number(m.valorContado || 0), 0);
  const paraVirgula = (numero) => Number(numero).toFixed(2).replace(".", ",");

  useEffect(() => {
    if (!registrarTotalLoja || !lojaSelecionada) {
      setMalotesDisponiveis([]);
      setMalotesEscolhidos([]);
      return undefined;
    }
    let cancelado = false;
    api
      .get("/malotes/disponiveis", { params: { lojaId: lojaSelecionada } })
      .then(({ data }) => {
        if (cancelado) return;
        const lista = Array.isArray(data) ? data : [];
        const ids = lista.map((m) => m.id);
        setMalotesDisponiveis(lista);
        setMalotesEscolhidos(ids);
        // Já preenche o Dinheiro com a soma (se ainda estiver vazio)
        if (lista.length) setValorDinheiro((atual) => (atual === "" ? paraVirgula(somaMalotes(lista, ids)) : atual));
      })
      .catch(() => {
        if (!cancelado) {
          setMalotesDisponiveis([]);
          setMalotesEscolhidos([]);
        }
      });
    return () => {
      cancelado = true;
    };
  }, [lojaSelecionada, registrarTotalLoja]);

  const alternarMalote = (id) => {
    const ids = malotesEscolhidos.includes(id)
      ? malotesEscolhidos.filter((x) => x !== id)
      : [...malotesEscolhidos, id];
    setMalotesEscolhidos(ids);
    setValorDinheiro(ids.length ? paraVirgula(somaMalotes(malotesDisponiveis, ids)) : "");
  };

  // Sempre que a loja/máquina (ou "total da loja") muda, busca o último
  // fechamento já registrado pra esse recorte e usa o dia seguinte como
  // início sugerido — assim os períodos ficam contínuos, sem buracos nem
  // sobreposição. Se nunca fechou antes, cai pros últimos 30 dias.
  useEffect(() => {
    const temEscopo = registrarTotalLoja
      ? Boolean(lojaSelecionada)
      : Boolean(lojaSelecionada && maquinaSelecionada);

    if (!temEscopo) return undefined;

    let cancelado = false;

    api
      .get("/registro-dinheiro/ultimo-fechamento", {
        params: {
          lojaId: lojaSelecionada,
          maquinaId: registrarTotalLoja ? undefined : maquinaSelecionada,
          registrarTotalLoja,
        },
      })
      .then((response) => {
        if (cancelado) return;
        const ultimoFim = response.data?.ultimoFim;
        setDataInicio(
          ultimoFim ? diaSeguinte(paraDataISO(new Date(ultimoFim))) : dataDiasAtras(30),
        );
        setDataFim(dataDeHoje());
      })
      .catch(() => {
        // Busca falhou: mantém as datas atuais, o campo continua editável.
      });

    return () => {
      cancelado = true;
    };
  }, [lojaSelecionada, maquinaSelecionada, registrarTotalLoja]);

  const parseLocaleNumber = (value) => {
    if (value === "" || value === null || value === undefined) return null;

    const raw = String(value).trim();
    if (!raw) return null;

    // Aceita formatos como 10,50 e 1.234,56 sem quebrar o parse no backend.
    const normalized = raw.includes(",")
      ? raw.replace(/\./g, "").replace(",", ".")
      : raw;
    const parsed = Number(normalized);

    return Number.isFinite(parsed) ? parsed : null;
  };

  const handleAddGasto = () => {
    setGastosVariaveis([
      ...gastosVariaveis,
      { nome: "", valor: "", observacao: "" },
    ]);
  };

  const handleRemoveGasto = (idx) => {
    setGastosVariaveis(gastosVariaveis.filter((_, i) => i !== idx));
  };

  const handleChangeGasto = (idx, field, value) => {
    setGastosVariaveis(
      gastosVariaveis.map((g, i) => (i === idx ? { ...g, [field]: value } : g)),
    );
  };

  const handleLojaChange = (e) => {
    setLojaSelecionada(e.target.value);
    setMaquinaSelecionada("");
  };

  const handleSelecionarComprovante = async (e) => {
    const arquivo = e.target.files?.[0];
    if (!arquivo) return;

    try {
      setEnviandoComprovante(true);
      const url = await enviarImagemParaCloudinary(arquivo);
      setComprovanteUrl(url);
    } catch {
      aviso("Erro no upload", "Não foi possível enviar a foto. Tente novamente.");
    } finally {
      setEnviandoComprovante(false);
      e.target.value = "";
    }
  };

  // Busca o valor esperado pelo sistema (fichas x valor da ficha) assim que
  // loja/máquina/período estiverem preenchidos, pra já mostrar a divergência
  // em tempo real enquanto a pessoa conta o dinheiro.
  useEffect(() => {
    if (
      !lojaSelecionada ||
      !dataInicio ||
      !dataFim ||
      (!registrarTotalLoja && !maquinaSelecionada)
    ) {
      setValorEsperado(null);
      setQuantidadeFichasSistema(null);
      return undefined;
    }

    let cancelado = false;
    setCarregandoEsperado(true);

    api
      .get("/registro-dinheiro/valor-esperado", {
        params: {
          lojaId: lojaSelecionada,
          maquinaId: registrarTotalLoja ? undefined : maquinaSelecionada,
          registrarTotalLoja,
          inicio: `${dataInicio}T00:00:00`,
          fim: `${dataFim}T23:59:59`,
        },
      })
      .then((response) => {
        if (!cancelado) {
          setValorEsperado(response.data?.valorEsperadoSistema ?? 0);
          setQuantidadeFichasSistema(
            response.data?.quantidadeFichasSistema ?? null,
          );
        }
      })
      .catch(() => {
        if (!cancelado) {
          setValorEsperado(null);
          setQuantidadeFichasSistema(null);
        }
      })
      .finally(() => {
        if (!cancelado) setCarregandoEsperado(false);
      });

    return () => {
      cancelado = true;
    };
  }, [lojaSelecionada, maquinaSelecionada, registrarTotalLoja, dataInicio, dataFim]);

  // Desde 26/11/2026 o Blink é faturamento: soma no valor contado (Dinheiro +
  // Cartão/Pix + Blink), que é comparado com o esperado pelo sistema.
  const valorContadoTotal =
    (parseLocaleNumber(valorDinheiro) || 0) +
    (parseLocaleNumber(valorCartaoPix) || 0) +
    (parseLocaleNumber(valorBlink) || 0);

  const diferenca =
    valorEsperado !== null ? Number((valorContadoTotal - valorEsperado).toFixed(2)) : null;

  // Fichas informadas x fichas do sistema (loja toda ou só a máquina)
  const quantidadeFichasBlinkNumeroPreview =
    quantidadeFichasBlink === "" ? null : Number(quantidadeFichasBlink);
  const diferencaFichasBlinkPreview =
    quantidadeFichasSistema !== null &&
    quantidadeFichasBlinkNumeroPreview !== null &&
    Number.isFinite(quantidadeFichasBlinkNumeroPreview)
      ? quantidadeFichasSistema - quantidadeFichasBlinkNumeroPreview
      : null;

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Garantir que campos obrigatórios estejam preenchidos corretamente
    if (!lojaSelecionada || !dataInicio || !dataFim) {
      aviso("Campos obrigatórios", "Preencha loja e o período de fechamento.");
      return;
    }

    if (dataInicio > dataFim) {
      aviso(
        "Período inválido",
        "A data de início não pode ser depois da data fim.",
      );
      return;
    }

    if (enviandoComprovante) {
      aviso("Aguarde", "A foto ainda está sendo enviada.");
      return;
    }

    const dinheiroNumero = parseLocaleNumber(valorDinheiro);
    const cartaoPixNumero = parseLocaleNumber(valorCartaoPix);
    const blinkNumero = parseLocaleNumber(valorBlink);

    if (valorDinheiro !== "" && dinheiroNumero === null) {
      aviso("Valor inválido", "Valor de dinheiro inválido.");
      return;
    }

    if (valorCartaoPix !== "" && cartaoPixNumero === null) {
      aviso("Valor inválido", "Valor de cartão/pix inválido.");
      return;
    }

    if (valorBlink !== "" && blinkNumero === null) {
      aviso("Valor inválido", "Valor do Blink inválido.");
      return;
    }

    let quantidadeFichasBlinkNumero = null;
    if (quantidadeFichasBlink !== "") {
      quantidadeFichasBlinkNumero = Number(quantidadeFichasBlink);
      if (
        !Number.isFinite(quantidadeFichasBlinkNumero) ||
        !Number.isInteger(quantidadeFichasBlinkNumero) ||
        quantidadeFichasBlinkNumero < 0
      ) {
        aviso(
          "Valor inválido",
          "Quantidade de fichas do Blink inválida.",
        );
        return;
      }
    }

    const gastosNormalizados = registrarTotalLoja
      ? gastosVariaveis.map((gasto) => ({
          ...gasto,
          valor: parseLocaleNumber(gasto.valor),
        }))
      : [];

    if (gastosNormalizados.some((gasto) => gasto.valor === null)) {
      aviso("Gastos inválidos", "Preencha os valores dos gastos variáveis corretamente.");
      return;
    }

    await onSubmit({
      loja: lojaSelecionada,
      maquina: registrarTotalLoja ? null : maquinaSelecionada || null,
      registrarTotalLoja,
      inicio: `${dataInicio}T00:00:00`,
      fim: `${dataFim}T23:59:59`,
      valorDinheiro: dinheiroNumero,
      valorCartaoPix: cartaoPixNumero,
      valorBlink: blinkNumero,
      quantidadeFichasBlink: quantidadeFichasBlinkNumero,
      observacoes: observacoes === "" ? null : observacoes,
      conferidoPorId: conferidoPorId || null,
      comprovanteUrl: comprovanteUrl.trim() === "" ? null : comprovanteUrl.trim(),
      gastosVariaveis: gastosNormalizados,
      maloteIds: registrarTotalLoja ? malotesEscolhidos : [],
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Loja e máquina */}
      <div className="rounded-lg border border-orange-100 bg-orange-50/70 p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-orange-800">
          <span className="text-lg">🏪</span> Loja e máquina
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">
              Loja
            </label>
            <SelectBusca
              opcoes={(lojas || []).map((loja) => ({ valor: loja.id, rotulo: rotuloPonto(loja) }))}
              valor={lojaSelecionada}
              aoMudar={(lojaId) => handleLojaChange({ target: { value: lojaId } })}
              opcaoVazia="Selecione a loja"
              placeholder="Buscar loja"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">
              🎮 Máquina
            </label>
            <SelectBusca
              opcoes={(maquinas || [])
                .filter((m) => m.lojaId === lojaSelecionada && m.geradoraReceita)
                .map((maquina) => ({ valor: maquina.id, rotulo: maquina.nome ?? "" }))}
              valor={maquinaSelecionada}
              aoMudar={setMaquinaSelecionada}
              disabled={registrarTotalLoja}
              opcaoVazia="Selecione a máquina"
              placeholder="Buscar máquina"
            />
          </div>
        </div>

        <label className="mt-3 flex items-center gap-2 text-sm font-medium text-gray-700">
          <input
            type="checkbox"
            checked={registrarTotalLoja}
            onChange={(e) => {
              setRegistrarTotalLoja(e.target.checked);
            }}
          />
          Registrar valor total da loja (não selecionar máquina)
        </label>
      </div>

      {/* Gastos Variáveis - só aparece se registrarTotalLoja estiver marcado */}
      {registrarTotalLoja && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-wide text-amber-800">
              <span className="text-lg">🧾</span> Gastos Variáveis
            </h3>
            <button
              type="button"
              onClick={handleAddGasto}
              className="btn-secondary px-4 py-2 text-xs"
            >
              + Adicionar Gasto
            </button>
          </div>
          {gastosVariaveis.length === 0 && (
            <p className="mb-2 text-sm text-gray-600">
              Nenhum gasto adicionado.
            </p>
          )}
          <div className="space-y-3">
            {gastosVariaveis.map((gasto, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 gap-2 rounded-lg border border-amber-100 bg-white p-2 sm:grid-cols-[2fr_1fr_2fr_auto]"
              >
                <div>
                  <label className="mb-1 block text-xs font-bold text-gray-600">
                    Nome
                  </label>
                  <input
                    type="text"
                    value={gasto.nome}
                    onChange={(e) =>
                      handleChangeGasto(idx, "nome", e.target.value)
                    }
                    required
                    placeholder="Ex: Energia, Limpeza..."
                    className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-gray-600">
                    Valor (R$)
                  </label>
                  <CampoDinheiro
                    saida="virgula"
                    value={gasto.valor}
                    aoMudar={(v) => handleChangeGasto(idx, "valor", v)}
                    required
                    className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-gray-600">
                    Observação
                  </label>
                  <input
                    type="text"
                    value={gasto.observacao}
                    onChange={(e) =>
                      handleChangeGasto(idx, "observacao", e.target.value)
                    }
                    placeholder="Opcional"
                    className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm outline-none focus:border-orange-500"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={() => handleRemoveGasto(idx)}
                    className="btn-danger px-3 py-1.5 text-xs"
                  >
                    Remover
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Período */}
      <div className="rounded-lg border border-blue-100 bg-blue-50/70 p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-blue-800">
          <span className="text-lg">📅</span> Fechamento
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:max-w-md">
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">
              Data início
            </label>
            <input
              type="date"
              value={dataInicio}
              onChange={(e) => setDataInicio(e.target.value)}
              required
              className="input-field"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">
              Data fim
            </label>
            <input
              type="date"
              value={dataFim}
              onChange={(e) => setDataFim(e.target.value)}
              required
              className="input-field"
            />
          </div>
        </div>
        <p className="mt-2 text-xs text-gray-500">
          A data início já vem preenchida com o dia seguinte ao último
          fechamento dessa loja/máquina (ou os últimos 30 dias, se for o
          primeiro). Pode alterar livremente.
        </p>
      </div>

      {/* Malotes contados da loja */}
      {malotesDisponiveis.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4">
          <h3 className="mb-1 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-amber-800">
            <span className="text-lg">👜</span> Malotes contados desta loja
          </h3>
          <p className="mb-3 text-xs text-gray-600">
            Os marcados se somam no campo 💵 Dinheiro e ficam ligados a este registro.
          </p>
          <div className="space-y-2">
            {malotesDisponiveis.map((malote) => (
              <label
                key={malote.id}
                className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border bg-white p-3 ${
                  malotesEscolhidos.includes(malote.id) ? "border-amber-400" : "border-gray-200 opacity-70"
                }`}
              >
                <span className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={malotesEscolhidos.includes(malote.id)}
                    onChange={() => alternarMalote(malote.id)}
                    className="h-4 w-4"
                  />
                  <span>
                    <span className="font-mono font-bold text-gray-900">🔒 {malote.numeroLacre}</span>
                    <span className="block text-xs text-gray-500">
                      Contado{malote.contadoPorNome ? ` por ${malote.contadoPorNome}` : ""}
                      {malote.dataContagem ? ` · ${String(malote.dataContagem).split("-").reverse().join("/")}` : ""}
                    </span>
                  </span>
                </span>
                <span className="font-black text-emerald-700">
                  {Number(malote.valorContado || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                </span>
              </label>
            ))}
          </div>
          <p className="mt-3 text-right text-sm font-bold text-gray-800">
            Soma dos malotes:{" "}
            <span className="text-lg text-emerald-700">
              {somaMalotes(malotesDisponiveis, malotesEscolhidos).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
            </span>
          </p>
        </div>
      )}

      {/* Valores contados */}
      <div className="rounded-lg border border-emerald-100 bg-emerald-50/70 p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-emerald-800">
          <span className="text-lg">💰</span> Valores contados
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">
              💵 Dinheiro
            </label>
            <CampoDinheiro
              saida="virgula"
              value={valorDinheiro}
              aoMudar={setValorDinheiro}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">
              💳 Cartão / Pix
            </label>
            <CampoDinheiro
              saida="virgula"
              value={valorCartaoPix}
              aoMudar={setValorCartaoPix}
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">
              ⚡ Blink (R$)
            </label>
            <CampoDinheiro
              saida="virgula"
              value={valorBlink}
              aoMudar={setValorBlink}
            />
          </div>
        </div>
        <p className="mt-2 text-xs text-gray-600">
          ⚡ O <strong>Blink soma no total</strong>: Dinheiro + Cartão/Pix + Blink é o valor contado.
        </p>

        {(
          <div className="mt-4 rounded-lg border border-slate-200 bg-white p-3">
            <h4 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-emerald-800">
              <span className="text-lg">🎟️</span> Fichas
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-bold text-gray-700">
                  🎟️ Fichas (lidas no Blink ou contadas)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={quantidadeFichasBlink}
                  onChange={(e) =>
                    setQuantidadeFichasBlink(
                      e.target.value.replace(/\D/g, ""),
                    )
                  }
                  placeholder="Ex: 320"
                  className="input-field"
                />
              </div>
              <div className="rounded-lg bg-slate-50 p-2 text-sm">
                <span className="block text-xs font-bold text-gray-600">🧮 Sistema no período</span>
                <strong className="text-lg">{quantidadeFichasSistema ?? "—"}</strong>
                <span className="block text-xs text-gray-500">
                  {registrarTotalLoja
                    ? "Fichas das movimentações da loja (máquinas que geram receita, exceto Cascata)"
                    : "Fichas das movimentações desta máquina"}
                </span>
              </div>
            </div>

            <p className="mt-3 text-xs text-gray-600">
              Digite as fichas e o sistema mostra na hora a diferença com o que
              foi registrado nas movimentações. Se houver diferença, um alerta é
              criado na página de <strong>Alertas</strong>.
            </p>

            {diferencaFichasBlinkPreview !== null && (
              <p
                className={`mt-1 text-sm font-black ${
                  diferencaFichasBlinkPreview === 0
                    ? "text-emerald-700"
                    : "text-red-700"
                }`}
              >
                {diferencaFichasBlinkPreview === 0
                  ? "✅ Quantidade de fichas bate com o sistema"
                  : diferencaFichasBlinkPreview > 0
                    ? `⚠️ Faltam ${diferencaFichasBlinkPreview} ficha(s): o sistema tem ${quantidadeFichasSistema} e você informou ${quantidadeFichasBlinkNumeroPreview}`
                    : `⚠️ Sobram ${Math.abs(diferencaFichasBlinkPreview)} ficha(s): você informou ${quantidadeFichasBlinkNumeroPreview} e o sistema tem ${quantidadeFichasSistema}`}
              </p>
            )}
          </div>
        )}

        {(valorEsperado !== null || carregandoEsperado) && (
          <div
            className={`mt-4 rounded-lg border-2 p-3 ${
              diferenca === null
                ? "border-gray-200 bg-gray-50"
                : Math.abs(diferenca) < 0.01
                  ? "border-emerald-300 bg-emerald-100"
                  : "border-red-300 bg-red-50"
            }`}
          >
            {carregandoEsperado ? (
              <span className="text-sm text-gray-600">
                🧮 Calculando valor esperado...
              </span>
            ) : (
              <>
                <p className="text-sm font-semibold text-gray-700">
                  🧮 Esperado pelo sistema: R$ {valorEsperado.toFixed(2)} ·
                  Contado: R$ {valorContadoTotal.toFixed(2)}
                </p>
                <p
                  className={`mt-1 font-black ${
                    Math.abs(diferenca) < 0.01
                      ? "text-emerald-700"
                      : "text-red-700"
                  }`}
                >
                  {Math.abs(diferenca) < 0.01
                    ? "✅ Sem divergência"
                    : `⚠️ Divergência de R$ ${diferenca.toFixed(2)}`}
                </p>
              </>
            )}
          </div>
        )}
      </div>

      {/* Conferência e comprovante */}
      <div className="rounded-lg border border-violet-100 bg-violet-50/70 p-4">
        <h3 className="mb-3 flex items-center gap-2 text-sm font-black uppercase tracking-wide text-violet-800">
          <span className="text-lg">🔎</span> Conferência
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">
              👤 Quem conferiu (opcional)
            </label>
            <SelectBusca
              opcoes={(usuarios || []).map((usuario) => ({ valor: usuario.id, rotulo: usuario.nome ?? "" }))}
              valor={conferidoPorId}
              aoMudar={setConferidoPorId}
              opcaoVazia="Ninguém conferiu junto"
              placeholder="Buscar pessoa"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-bold text-gray-700">
              📸 Foto/comprovante (opcional)
            </label>
            <input
              type="file"
              accept="image/*"
              onChange={handleSelecionarComprovante}
              disabled={enviandoComprovante}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-orange-500"
            />
            {enviandoComprovante && (
              <p className="mt-1 text-xs text-gray-500">Enviando foto...</p>
            )}
            {!enviandoComprovante && comprovanteUrl && (
              <div className="mt-2 flex items-center gap-3">
                <img
                  src={comprovanteUrl}
                  alt="Comprovante"
                  className="h-14 w-14 rounded-lg border border-gray-300 object-cover"
                />
                <span className="text-xs font-semibold text-emerald-700">
                  ✅ Foto anexada
                </span>
                <button
                  type="button"
                  onClick={() => setComprovanteUrl("")}
                  className="text-xs font-bold text-red-600 hover:text-red-700"
                >
                  Remover
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div>
        <label className="mb-1 block text-sm font-bold text-gray-700">
          📝 Observações
        </label>
        <textarea
          value={observacoes}
          onChange={(e) => setObservacoes(e.target.value)}
          className="input-field min-h-22.5"
          rows={3}
        />
      </div>

      <div className="rounded-lg border border-gray-200 bg-slate-50 p-3 text-xs text-gray-600">
        <ul className="list-disc space-y-1 pl-4">
          <li>Se marcar valor total da loja, não selecione máquina.</li>
          <li>
            O lançamento do dinheiro de cada máquina não soma no dinheiro total
            da loja.
          </li>
          <li>O dinheiro das fichas não soma mais no valor inteiro da loja.</li>
        </ul>
      </div>

      <button type="submit" className="btn-primary w-full">
        🎁 Registrar
      </button>
    </form>
  );
};

export default RegistrarDinheiro;
