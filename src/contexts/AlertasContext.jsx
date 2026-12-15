import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { nomeProduto } from "../utils/produtos";
import api from "../services/api";
import { useAuth } from "./AuthContext";
import { pode } from "../utils/perfis";

const AlertasContext = createContext(null);

const INTERVALO_ATUALIZACAO_MS = 3 * 60 * 1000;

const DEFINICAO_TIPOS = [
  // 10/12/2026: trocadora (Blynk) ou máquina do Vending Pago offline
  { id: "maquina-offline", label: "Máquina offline", icone: "📴", cor: "red" },
  {
    id: "movimentacao",
    label: "Movimentação (contador)",
    icone: "🔄",
    cor: "purple",
  },
  {
    id: "estoque-maquina",
    label: "Estoque baixo em máquina",
    icone: "🎮",
    cor: "red",
  },
  {
    id: "estoque-loja",
    label: "Estoque baixo em loja",
    icone: "🏪",
    cor: "orange",
  },
  {
    id: "abastecimento-incompleto",
    label: "Abastecimento incompleto",
    icone: "📦",
    cor: "amber",
  },
  {
    id: "desempenho",
    label: "Prêmios fora do esperado",
    icone: "⚠️",
    cor: "rose",
  },
  {
    id: "manutencao",
    label: "Manutenção pendente",
    icone: "🛠️",
    cor: "yellow",
  },
  {
    id: "manutencao-atrasada",
    label: "Manutenção atrasada",
    icone: "⏰",
    cor: "red",
  },
  {
    id: "manutencao-recorrente",
    label: "Manutenção recorrente",
    icone: "🔁",
    cor: "rose",
  },
  {
    id: "maquina-parada",
    label: "Máquina sem movimentação",
    icone: "⏸️",
    cor: "orange",
  },
  { id: "extintor", label: "Extintor vencendo", icone: "🧯", cor: "red" },
  { id: "contrato", label: "Contrato vencendo", icone: "📄", cor: "red" },
  {
    id: "carrinho-transito",
    label: "Carrinho não conferido",
    icone: "🔏",
    cor: "blue",
  },
  {
    id: "compra-pendente",
    label: "Compra pendente",
    icone: "🛒",
    cor: "amber",
  },
  {
    id: "sugestao-compra-pendente",
    label: "Sugestão de compra pendente",
    icone: "📝",
    cor: "purple",
  },
  { id: "veiculos", label: "Veículos", icone: "🚗", cor: "blue" },
  {
    id: "divergencia-blink",
    label: "Divergência Blink",
    icone: "⚡",
    cor: "amber",
  },
  {
    id: "divergencia-fichas-blink",
    label: "Divergência de fichas Blink",
    icone: "🎟️",
    cor: "amber",
  },
];

const tiposVazios = () =>
  DEFINICAO_TIPOS.map((tipo) => ({ ...tipo, itens: [], total: 0 }));

const extrairAlertas = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.alertas)) return data.alertas;
  return [];
};

export function AlertasProvider({ children }) {
  const { usuario } = useAuth();
  const [tipos, setTipos] = useState(tiposVazios);
  const [carregando, setCarregando] = useState(false);
  const emAndamentoRef = useRef(false);

  // "Ver alertas" = todos os tipos. Só o alerta de jogadas por prêmio
  // ("alertas.jogadas", ex.: Gerente e chefe de setor) = só esse tipo.
  const veTodos = pode(usuario, "alertas.ver");
  const veJogadas = pode(usuario, "alertas.jogadas");

  const carregar = useCallback(async () => {
    if ((!veTodos && !veJogadas) || emAndamentoRef.current) return;

    emAndamentoRef.current = true;
    setCarregando(true);

    try {
      if (!veTodos) {
        const { data } = await api
          .get("/relatorios/alertas-bom-desempenho")
          .catch(() => ({ data: { alertas: [] } }));
        const itens = extrairAlertas(data);
        const definicao = DEFINICAO_TIPOS.find((tipo) => tipo.id === "desempenho");
        setTipos([{ ...definicao, itens, total: itens.length }]);
        return;
      }

      const [
        estoqueMaquinaRes,
        desempenhoRes,
        abastecimentoRes,
        movOutRes,
        movInRes,
        lojasRes,
        manutencaoRes,
        veiculosRes,
        manutencaoAtrasadaRes,
        manutencaoRecorrenteRes,
        maquinaParadaRes,
        extintorRes,
        contratoRes,
        carrinhoTransitoRes,
        comprasPendentesRes,
        sugestoesCompraPendentesRes,
        divergenciaBlinkRes,
        divergenciaFichasBlinkRes,
        offlineRes,
      ] = await Promise.all([
        api
          .get("/relatorios/alertas-estoque")
          .catch(() => ({ data: { alertas: [] } })),
        veJogadas
          ? api
              .get("/relatorios/alertas-bom-desempenho")
              .catch(() => ({ data: { alertas: [] } }))
          : Promise.resolve({ data: { alertas: [] } }),
        api
          .get("/relatorios/alertas-abastecimento-incompleto")
          .catch(() => ({ data: { alertas: [] } })),
        api
          .get("/relatorios/alertas-movimentacao-out")
          .catch(() => ({ data: { alertas: [] } })),
        api
          .get("/relatorios/alertas-movimentacao-in")
          .catch(() => ({ data: { alertas: [] } })),
        api.get("/lojas").catch(() => ({ data: [] })),
        api.get("/manutencoes", { params: { abertas: 1 } }).catch(() => ({ data: [] })),
        api.get("/alertas-veiculos").catch(() => ({ data: [] })),
        api
          .get("/manutencoes/alertas/atrasadas")
          .catch(() => ({ data: { alertas: [] } })),
        api
          .get("/manutencoes/alertas/recorrentes")
          .catch(() => ({ data: { alertas: [] } })),
        api
          .get("/relatorios/alertas-maquina-parada")
          .catch(() => ({ data: { alertas: [] } })),
        api
          .get("/relatorios/alertas-extintor")
          .catch(() => ({ data: { alertas: [] } })),
        api
          .get("/relatorios/alertas-contrato")
          .catch(() => ({ data: { alertas: [] } })),
        api
          .get("/lacres/alertas/em-transito")
          .catch(() => ({ data: { alertas: [] } })),
        api
          .get("/compras", { params: { status: "PESQUISANDO,COMPRADO" } })
          .catch(() => ({ data: [] })),
        api
          .get("/sugestoes-compra", { params: { status: "PENDENTE" } })
          .catch(() => ({ data: [] })),
        api.get("/registro-dinheiro/alertas-blink").catch(() => ({ data: [] })),
        api
          .get("/registro-dinheiro/alertas-fichas-blink")
          .catch(() => ({ data: [] })),
        api
          .get("/relatorios/alertas-offline")
          .catch(() => ({ data: { alertas: [] } })),
      ]);

      const lojas = Array.isArray(lojasRes.data) ? lojasRes.data : [];
      // Estoque baixo de todas as lojas numa chamada só (antes: uma por loja)
      const lojaPorId = new Map(lojas.map((loja) => [loja.id, loja]));
      const alertasPorLoja = lojas.length
        ? [
            await api
              .get("/estoque-lojas/todas/alertas")
              .then((res) =>
                extrairAlertas(res.data)
                  .filter((item) => lojaPorId.has(item.loja?.id))
                  .map((item) => ({
                    ...item,
                    lojaNome: lojaPorId.get(item.loja.id).nome,
                    lojaId: item.loja.id,
                  })),
              )
              .catch(() => []),
          ]
        : [];

      const movimentacaoItens = [
        ...extrairAlertas(movOutRes.data),
        ...extrairAlertas(movInRes.data),
      ];
      const manutencaoItens = Array.isArray(manutencaoRes.data)
        ? manutencaoRes.data.filter((item) => !["CONCLUIDA", "FINALIZADA"].includes(item.status))
        : [];
      const veiculosItens = Array.isArray(veiculosRes.data)
        ? veiculosRes.data
        : [];
      const compraPendenteItens = Array.isArray(comprasPendentesRes.data)
        ? comprasPendentesRes.data.map((compra) => {
            // Pedido tem vários itens (compra.itens)
            const itens = Array.isArray(compra.itens) ? compra.itens : [];
            const nomeItem = (item) =>
              nomeProduto(item?.produto) || item?.insumo?.nome || item?.peca?.nome || item?.nomeItem || "item";
            const resumoItens = itens.length
              ? itens
                  .slice(0, 3)
                  .map((item) => `${Number(item.quantidade) ? Number(item.quantidade).toLocaleString("pt-BR") : "?"}x ${nomeItem(item)}`)
                  .join(", ") + (itens.length > 3 ? ` e mais ${itens.length - 3}` : "")
              : "sem itens";
            return {
              id: compra.id,
              titulo: `Pedido de compra${compra.fornecedor?.nome ? ` — ${compra.fornecedor.nome}` : ""}`,
              mensagem: `${resumoItens} — ${
                compra.status === "COMPRADO"
                  ? "comprado, aguardando recebimento"
                  : "em pesquisa"
              }`,
              createdAt: compra.createdAt,
            };
          })
        : [];

      const sugestaoCompraPendenteItens = Array.isArray(
        sugestoesCompraPendentesRes.data,
      )
        ? sugestoesCompraPendentesRes.data.map((sugestao) => ({
            id: sugestao.id,
            titulo: "Sugestão de compra",
            mensagem: `${sugestao.itens?.length || 0} item(ns) sugerido(s) por ${
              sugestao.criadoPor?.nome || "-"
            }`,
            createdAt: sugestao.createdAt,
          }))
        : [];

      const divergenciaBlinkItens = Array.isArray(divergenciaBlinkRes.data)
        ? divergenciaBlinkRes.data.map((registro) => {
            const contado =
              Number(registro.valorDinheiro || 0) +
              Number(registro.valorCartaoPix || 0);
            const blink = Number(registro.valorBlink || 0);
            const diferenca = Number(registro.diferencaBlink || 0);
            return {
              id: registro.id,
              titulo: "Divergência Blink",
              lojaNome: registro.loja?.nome,
              lojaId: registro.loja?.id,
              mensagem: `Dinheiro+Cartão/Pix: R$ ${contado.toFixed(2)} · Blink: R$ ${blink.toFixed(2)} · Diferença: R$ ${diferenca.toFixed(2)}`,
              createdAt: registro.createdAt,
            };
          })
        : [];

      const divergenciaFichasBlinkItens = Array.isArray(
        divergenciaFichasBlinkRes.data,
      )
        ? divergenciaFichasBlinkRes.data.map((registro) => {
            const sistema = Number(registro.quantidadeFichasSistema || 0);
            const blink = Number(registro.quantidadeFichasBlink || 0);
            const diferenca = Number(registro.diferencaFichasBlink || 0);
            return {
              id: registro.id,
              titulo: "Divergência de fichas Blink",
              lojaNome: registro.loja?.nome,
              lojaId: registro.loja?.id,
              mensagem: `Sistema: ${sistema} ficha(s) · Blink: ${blink} ficha(s) · Diferença: ${diferenca}`,
              createdAt: registro.createdAt,
            };
          })
        : [];

      const resultados = [
        { id: "maquina-offline", itens: extrairAlertas(offlineRes.data) },
        { id: "movimentacao", itens: movimentacaoItens },
        {
          id: "estoque-maquina",
          itens: extrairAlertas(estoqueMaquinaRes.data),
        },
        { id: "estoque-loja", itens: alertasPorLoja.flat() },
        {
          id: "abastecimento-incompleto",
          itens: extrairAlertas(abastecimentoRes.data),
        },
        { id: "desempenho", itens: extrairAlertas(desempenhoRes.data) },
        { id: "manutencao", itens: manutencaoItens },
        {
          id: "manutencao-atrasada",
          itens: extrairAlertas(manutencaoAtrasadaRes.data),
        },
        {
          id: "manutencao-recorrente",
          itens: extrairAlertas(manutencaoRecorrenteRes.data),
        },
        { id: "maquina-parada", itens: extrairAlertas(maquinaParadaRes.data) },
        { id: "extintor", itens: extrairAlertas(extintorRes.data) },
        { id: "contrato", itens: extrairAlertas(contratoRes.data) },
        {
          id: "carrinho-transito",
          itens: extrairAlertas(carrinhoTransitoRes.data),
        },
        { id: "compra-pendente", itens: compraPendenteItens },
        {
          id: "sugestao-compra-pendente",
          itens: sugestaoCompraPendenteItens,
        },
        { id: "veiculos", itens: veiculosItens },
        { id: "divergencia-blink", itens: divergenciaBlinkItens },
        {
          id: "divergencia-fichas-blink",
          itens: divergenciaFichasBlinkItens,
        },
      ].map((resultado) => {
        const definicao = DEFINICAO_TIPOS.find(
          (tipo) => tipo.id === resultado.id,
        );
        return {
          ...definicao,
          itens: resultado.itens,
          total: resultado.itens.length,
        };
      });

      setTipos(resultados);
    } catch (error) {
      console.error("Erro ao carregar alertas:", error);
    } finally {
      emAndamentoRef.current = false;
      setCarregando(false);
    }
  }, [veTodos, veJogadas]);

  useEffect(() => {
    if (!veTodos && !veJogadas) {
      setTipos(tiposVazios());
      return;
    }

    // Com a aba escondida não atualiza; ao voltar, atualiza se já passou o tempo
    let ultima = Date.now();
    const rodar = () => {
      ultima = Date.now();
      carregar();
    };
    carregar();
    const intervalo = setInterval(() => {
      if (!document.hidden) rodar();
    }, INTERVALO_ATUALIZACAO_MS);
    const aoVoltar = () => {
      if (!document.hidden && Date.now() - ultima >= INTERVALO_ATUALIZACAO_MS) rodar();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => {
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [veTodos, veJogadas, carregar]);

  const totalGeral = tipos.reduce((soma, tipo) => soma + tipo.total, 0);
  const valor = useMemo(() => ({ tipos, totalGeral, carregando, recarregar: carregar }), [tipos, totalGeral, carregando, carregar]);

  return (
    <AlertasContext.Provider value={valor}>
      {children}
    </AlertasContext.Provider>
  );
}

export function useAlertas() {
  const context = useContext(AlertasContext);
  if (!context) {
    throw new Error("useAlertas deve ser usado dentro de um AlertasProvider");
  }
  return context;
}
