import { useEffect, useState } from "react";
import api from "../services/api";
import { Modal } from "./UIComponents";
import { reais, dataBr } from "../utils/campanhas";

// Gastos que já estão no sistema no período da campanha (gastos variáveis e
// contas a pagar): marca e puxa para a campanha. Puxado fica ligado à origem
// e não entra de novo no Financeiro.
// Pode puxar gasto de antes da campanha (ex.: comprou antes): o período De/Até
// começa 60 dias antes do início e dá para mudar.
// params: { campanhaId?, inicio, fim }; ignorarIds: origemId já escolhidos
const hoje = () => new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10);
const menosDias = (dia, n) => {
  const d = new Date(`${dia || hoje()}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

export function PuxarGastosCampanha({ params, ignorarIds = [], onFechar, onEscolher }) {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState("");
  const [marcados, setMarcados] = useState([]);
  const [busca, setBusca] = useState("");
  const [de, setDe] = useState(() => menosDias(params?.inicio, 60));
  const [ate, setAte] = useState(() => (params?.fim && params.fim > hoje() ? params.fim : hoje()));

  // Digitou (2+ letras): procura pelo nome em qualquer data; senão, o período
  const termoBusca = busca.trim().length >= 2 ? busca.trim() : "";
  useEffect(() => {
    if (!termoBusca && (!de || !ate)) return;
    const espera = setTimeout(() => {
      api
        .get("/campanhas/custos-do-sistema", {
          params: { campanhaId: params?.campanhaId, inicio: de, fim: ate, ...(termoBusca ? { busca: termoBusca } : {}) },
        })
        .then((r) => (setErro(""), setLista(r.data || [])))
        .catch((e) => setErro(e.response?.data?.error || "Erro ao buscar gastos."));
    }, termoBusca ? 350 : 0);
    return () => clearTimeout(espera);
  }, [de, ate, termoBusca, params?.campanhaId]);

  const visiveis = (lista || []).filter((g) => !ignorarIds.includes(g.origemId));
  const escolhidos = visiveis.filter((g) => marcados.includes(g.origemId));
  const total = escolhidos.reduce((s, g) => s + Number(g.valor || 0), 0);

  return (
    <Modal isOpen onClose={onFechar} title="📥 Puxar gastos do sistema" size="lg">
      <p className="mb-2 text-sm text-gray-600">
        Gastos que já estão lançados no sistema (gastos variáveis e contas a pagar), inclusive de antes da campanha. Marque os que são desta campanha:
        eles entram nos gastos dela (e continuam no Financeiro uma vez só). Para um gasto que ainda não existe, use “+ Novo gasto”.
      </p>
      <div className={`mb-2 flex flex-wrap items-end gap-3 text-sm ${termoBusca ? "opacity-40" : ""}`}>
        <label className="font-semibold text-gray-700">
          De
          <input type="date" className="input-field mt-1 block" value={de} max={ate} onChange={(e) => setDe(e.target.value)} />
        </label>
        <label className="font-semibold text-gray-700">
          Até
          <input type="date" className="input-field mt-1 block" value={ate} min={de} onChange={(e) => setAte(e.target.value)} />
        </label>
        <button type="button" className="btn-secondary px-3 py-2 text-xs" onClick={() => setDe(menosDias(de, 180))}>
          ⏪ Mais 6 meses para trás
        </button>
      </div>
      <input
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
        placeholder="🔍 Digite o nome do gasto (procura em qualquer data)..."
        className="input-field mb-1 w-full"
        autoFocus
      />
      <p className="mb-2 text-xs text-gray-500">
        {termoBusca ? `Procurando “${termoBusca}” em todas as datas.` : "Sem nada digitado, mostra os gastos do período abaixo."}
      </p>
      {erro && <p className="text-sm text-rose-600">{erro}</p>}
      {!lista && !erro && <p className="py-6 text-center text-gray-500">Carregando...</p>}
      {lista && visiveis.length === 0 && (
        <p className="py-6 text-center text-sm text-gray-500">
          {termoBusca ? `Nada encontrado com “${termoBusca}”.` : "Nenhum gasto variável ou conta a pagar lançado nesse período."} Use “+ Novo gasto”.
        </p>
      )}
      <div className="max-h-96 space-y-1 overflow-y-auto">
        {visiveis.map((g) => (
          <label key={g.origemId} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-gray-50">
            <input
              type="checkbox"
              checked={marcados.includes(g.origemId)}
              onChange={(e) => setMarcados((m) => (e.target.checked ? [...m, g.origemId] : m.filter((x) => x !== g.origemId)))}
            />
            <span className="w-20 shrink-0 text-xs text-gray-500">{dataBr(g.data)}</span>
            <span className="min-w-0 flex-1">
              <span className="font-medium">{g.nome}</span>
              <span className="block text-xs text-gray-500">
                {g.tipo}
                {g.detalhe ? ` · ${g.detalhe}` : ""}
              </span>
              {g.daCompra && (
                <span className="mt-0.5 block text-xs font-semibold text-amber-700">
                  ⚠️ Conta de uma compra. Se for compra de prêmios, não puxe: o custo dos prêmios já entra conforme eles saem (ligue a compra na aba Compras).
                </span>
              )}
            </span>
            <span className="font-semibold tabular-nums">{reais(g.valor)}</span>
          </label>
        ))}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="text-sm text-gray-700">
          {escolhidos.length} marcado(s) · <b>{reais(total)}</b>
        </span>
        <div className="flex gap-2">
          <button type="button" className="btn-secondary" onClick={onFechar}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={!escolhidos.length}
            onClick={() =>
              onEscolher(
                escolhidos.map((g) => ({
                  categoria: g.tipo === "Conta a pagar" ? "Conta a pagar" : "Gasto variável",
                  descricao: g.nome,
                  valor: String(g.valor),
                  data: g.data,
                  origem: g.origem,
                  origemId: g.origemId,
                })),
              )
            }
          >
            Puxar ({escolhidos.length})
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default PuxarGastosCampanha;
