import { useEffect, useState } from "react";
import api from "../services/api";
import { Modal } from "./UIComponents";
import { reais, dataBr } from "../utils/campanhas";

// Gastos que já estão no sistema no período da campanha (gastos variáveis e
// contas a pagar): marca e puxa para a campanha. Puxado fica ligado à origem
// e não entra de novo no Financeiro.
// params: { campanhaId } ou { inicio, fim }; ignorarIds: origemId já escolhidos
export function PuxarGastosCampanha({ params, ignorarIds = [], onFechar, onEscolher }) {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState("");
  const [marcados, setMarcados] = useState([]);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    api
      .get("/campanhas/custos-do-sistema", { params })
      .then((r) => setLista(r.data || []))
      .catch((e) => setErro(e.response?.data?.error || "Erro ao buscar gastos."));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const termo = busca.trim().toLowerCase();
  const visiveis = (lista || [])
    .filter((g) => !ignorarIds.includes(g.origemId))
    .filter((g) => !termo || `${g.nome} ${g.detalhe} ${g.tipo}`.toLowerCase().includes(termo));
  const escolhidos = visiveis.filter((g) => marcados.includes(g.origemId));
  const total = escolhidos.reduce((s, g) => s + Number(g.valor || 0), 0);

  return (
    <Modal isOpen onClose={onFechar} title="📥 Puxar gastos do sistema" size="lg">
      <p className="mb-2 text-sm text-gray-600">
        Gastos variáveis e contas a pagar do período da campanha. Marque os que são desta campanha. Eles continuam no Financeiro uma vez só.
      </p>
      <input value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar..." className="input-field mb-2 w-full" />
      {erro && <p className="text-sm text-rose-600">{erro}</p>}
      {!lista && !erro && <p className="py-6 text-center text-gray-500">Carregando...</p>}
      {lista && visiveis.length === 0 && <p className="py-6 text-center text-sm text-gray-500">Nenhum gasto no período.</p>}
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
