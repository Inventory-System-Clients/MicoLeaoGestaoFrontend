import { useMemo, useState } from "react";

// Permissões padrão de um perfil (cadastro de perfis). Marcado = quem tem o
// perfil pode. Ao marcar, marca junto o que a permissão precisa (requer); ao
// desmarcar, desmarca junto o que dependia dela.
//   valor = { acoes: [chaves], limites: { chave: { dias: 3, somenteProprias: true } } }
export function PermissoesDoPerfil({ catalogo, valor, aoMudar }) {
  const [busca, setBusca] = useState("");
  const [soMarcadas, setSoMarcadas] = useState(false);
  const [abertas, setAbertas] = useState(() => new Set());

  const acoesPorChave = useMemo(
    () => new Map((catalogo?.areas || []).flatMap((area) => area.acoes.map((acao) => [acao.chave, acao]))),
    [catalogo],
  );
  const marcadas = useMemo(() => new Set(valor.acoes || []), [valor.acoes]);
  const limites = valor.limites || {};

  const mudar = (novas, novosLimites = limites) => {
    // limite só fica nas ações marcadas
    const limpos = Object.fromEntries(Object.entries(novosLimites).filter(([chave]) => novas.has(chave)));
    aoMudar({ acoes: [...novas], limites: limpos });
  };

  const marcar = (conjunto, chave) => {
    if (conjunto.has(chave) || !acoesPorChave.has(chave)) return;
    conjunto.add(chave);
    (acoesPorChave.get(chave).requer || []).forEach((r) => marcar(conjunto, r));
  };
  const desmarcar = (conjunto, chave) => {
    if (!conjunto.has(chave)) return;
    conjunto.delete(chave);
    for (const [outra, acao] of acoesPorChave) {
      if ((acao.requer || []).includes(chave)) desmarcar(conjunto, outra);
    }
  };

  const alternar = (chave) => {
    const novas = new Set(marcadas);
    if (novas.has(chave)) desmarcar(novas, chave);
    else marcar(novas, chave);
    mudar(novas);
  };

  const alternarArea = (area, ligar) => {
    const novas = new Set(marcadas);
    area.acoes.forEach((acao) => (ligar ? marcar(novas, acao.chave) : desmarcar(novas, acao.chave)));
    mudar(novas);
  };

  const alterarLimite = (chave, limite, novoValor) => {
    const daAcao = { ...(limites[chave] || {}) };
    if (novoValor === undefined || novoValor === false || novoValor === "") delete daAcao[limite];
    else daAcao[limite] = novoValor;
    const novos = { ...limites };
    if (Object.keys(daAcao).length) novos[chave] = daAcao;
    else delete novos[chave];
    mudar(marcadas, novos);
  };

  if (!catalogo) return <p className="text-sm text-gray-500">Carregando permissões...</p>;

  const termo = busca.trim().toLowerCase();
  const areas = catalogo.areas
    .map((area) => ({
      ...area,
      todas: area.acoes,
      acoes: area.acoes.filter(
        (acao) =>
          (!soMarcadas || marcadas.has(acao.chave)) &&
          (!termo || acao.nome.toLowerCase().includes(termo) || area.nome.toLowerCase().includes(termo)),
      ),
    }))
    .filter((area) => area.acoes.length > 0);
  const total = acoesPorChave.size;
  const abrir = (area) =>
    setAbertas((atual) => {
      const nova = new Set(atual);
      if (nova.has(area)) nova.delete(area);
      else nova.add(area);
      return nova;
    });

  return (
    <div className="space-y-3 text-left">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          className="input-field min-w-[220px] flex-1 py-2"
          placeholder="🔎 Buscar permissão (ex.: dinheiro, excluir, usuário)"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-gray-100 px-3 py-2 text-sm font-semibold text-gray-700">
          <input type="checkbox" checked={soMarcadas} onChange={(e) => setSoMarcadas(e.target.checked)} />
          Só as marcadas
        </label>
        <span className="rounded-xl bg-primary/10 px-3 py-2 text-sm font-bold text-primary">
          {marcadas.size} de {total} permissões
        </span>
      </div>

      <div className="space-y-2">
        {areas.map((area) => {
          const marcadasArea = area.todas.filter((a) => marcadas.has(a.chave)).length;
          const aberta = Boolean(termo) || soMarcadas || abertas.has(area.area);
          const todasMarcadas = marcadasArea === area.todas.length;
          return (
            <div key={area.area} className="rounded-xl border border-gray-200 bg-white">
              <div className="flex items-center gap-2 px-3 py-2">
                <button type="button" onClick={() => abrir(area.area)} className="flex flex-1 items-center gap-2 text-left">
                  <span className="text-gray-400">{aberta ? "▾" : "▸"}</span>
                  <span className="font-semibold text-gray-800">{area.nome}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      marcadasArea === 0 ? "bg-gray-100 text-gray-500" : todasMarcadas ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {marcadasArea} de {area.todas.length}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => alternarArea(area, !todasMarcadas)}
                  className="rounded-lg px-2 py-1 text-xs font-semibold text-primary hover:bg-primary/10"
                >
                  {todasMarcadas ? "Desmarcar tudo" : "Marcar tudo"}
                </button>
              </div>
              {aberta && (
                <ul className="divide-y divide-gray-100 border-t border-gray-100">
                  {area.acoes.map((acao) => {
                    const ligada = marcadas.has(acao.chave);
                    const precisa = (acao.requer || []).map((r) => acoesPorChave.get(r)?.nome).filter(Boolean);
                    return (
                      <li key={acao.chave}>
                        <label className="flex cursor-pointer items-start gap-3 px-4 py-2 text-sm hover:bg-gray-50">
                          <input type="checkbox" className="mt-0.5" checked={ligada} onChange={() => alternar(acao.chave)} />
                          <span className="flex-1">
                            <span className="text-gray-800">{acao.nome}</span>
                            {precisa.length > 0 && <span className="block text-xs text-gray-400">Marca junto: {precisa.join(", ")}</span>}
                          </span>
                          {acao.telas?.length > 0 && <span className="text-xs text-gray-400" title={acao.telas.join(", ")}>🖥️ tela</span>}
                        </label>
                        {ligada && acao.limites?.length > 0 && (
                          <div className="flex flex-col gap-2 bg-gray-50 px-4 py-2 pl-10 text-sm">
                            <span className="text-xs font-semibold uppercase text-gray-500">Limites (vazio = sem limite)</span>
                            {acao.limites.map((limite) => {
                              const atual = limites[acao.chave]?.[limite.chave];
                              if (limite.tipo === "dias") {
                                return (
                                  <label key={limite.chave} className="flex flex-wrap items-center gap-2 text-gray-700">
                                    <input
                                      type="checkbox"
                                      checked={Boolean(atual)}
                                      onChange={(e) => alterarLimite(acao.chave, limite.chave, e.target.checked ? 3 : undefined)}
                                    />
                                    Só dos últimos
                                    <input
                                      type="number"
                                      min="1"
                                      max="3650"
                                      className="input-field w-20 py-1"
                                      value={atual || ""}
                                      disabled={!atual}
                                      onChange={(e) => alterarLimite(acao.chave, limite.chave, Math.max(1, parseInt(e.target.value, 10) || 1))}
                                    />
                                    dias
                                  </label>
                                );
                              }
                              return (
                                <label key={limite.chave} className="flex items-center gap-2 text-gray-700">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(atual)}
                                    onChange={(e) => alterarLimite(acao.chave, limite.chave, e.target.checked)}
                                  />
                                  {limite.nome}
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
        {areas.length === 0 && <p className="rounded-xl bg-gray-50 p-4 text-center text-sm text-gray-500">Nenhuma permissão encontrada.</p>}
      </div>
    </div>
  );
}

export default PermissoesDoPerfil;
