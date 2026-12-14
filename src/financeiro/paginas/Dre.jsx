// DRE gerencial por competência: meses (ou lojas) nas colunas, análise vertical (% da receita líquida)
// e abertura de cada categoria até o lançamento.
import { Fragment, useEffect, useState } from "react";
import api from "../../services/api";
import { Aviso, BotoesExportar, Cabecalho, Carregando, Periodo, Selecao, corValor, dataBr, erroApi, hoje, reais, useOpcoes } from "../ui";
import { ModalTitulo, PainelTitulo, SeletorLoja } from "../formularios";

const pct = (v) => (v === null || v === undefined ? "" : `${Number(v).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);
const nomeOrigem = (o) => {
  if (!o) return "";
  if (o.startsWith("SISTEMA:")) return `Sistema · ${o.slice(8)}`;
  return { TITULO: "Título", BAIXA: "Encargos da baixa", MOVIMENTO: "Lançamento na conta", RATEIO: "Título (rateio)" }[o] || o;
};

export function Dre() {
  const { opcoes, empresaId } = useOpcoes();
  const h = hoje();
  const [f, setF] = useState({ inicio: `${h.slice(0, 4)}-01-01`, fim: h, colunas: "mes", lojaId: "", sistema: opcoes?.config?.incluirSistemaNaDre === false ? "0" : "1" });
  const [d, setD] = useState(null);
  const [erro, setErro] = useState("");
  const [abertas, setAbertas] = useState(new Set());
  const [tituloAberto, setTituloAberto] = useState(null);
  const [editando, setEditando] = useState(null);
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    setD(null);
    api
      .get("/financeiro/relatorios/dre", { params: { ...f, lojaId: f.lojaId || undefined, empresaId: empresaId || undefined, detalhar: "1" } })
      .then((r) => setD(r.data))
      .catch((e) => setErro(erroApi(e)));
  }, [f, empresaId, recarga]);

  const alternar = (k) =>
    setAbertas((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const montar = () => {
    const colunas = [{ label: "Conta", key: "nome", largura: 44 }, ...d.colunas.map((c) => ({ label: c.nome, key: `c_${c.chave}`, tipo: "moeda" })), { label: "Total", key: "total", tipo: "moeda" }, { label: "% receita", key: "pct" }];
    const linhas = d.linhas.map((l) => ({
      nome: l.tipo === "categoria" ? `    ${l.codigo} ${l.nome}` : l.nome,
      ...Object.fromEntries(d.colunas.map((c) => [`c_${c.chave}`, l.meses[c.chave]])),
      total: l.total,
      pct: pct(l.percentualReceita),
      _negrito: l.tipo !== "categoria",
    }));
    const lancamentos = d.linhas
      .filter((l) => l.tipo === "categoria")
      .flatMap((l) => (l.itens || []).map((i) => ({ categoria: `${l.codigo} ${l.nome}`, ...i, origem: nomeOrigem(i.origem) })));
    return {
      titulo: "DRE gerencial",
      nomeArquivo: `dre-${d.inicio}-a-${d.fim}`,
      paisagem: true,
      abas: [
        {
          nome: "DRE",
          titulo: "DRE gerencial (competência)",
          filtros: [`Período: ${dataBr(d.inicio)} a ${dataBr(d.fim)}`, d.porLoja ? "Colunas por loja" : "Colunas por mês", d.incluirSistema ? "Inclui lançamentos do sistema Mico Leão" : "Somente o lançado no financeiro"],
          colunas,
          linhas,
        },
        {
          nome: "Lançamentos",
          titulo: "Lançamentos que formam a DRE",
          colunas: [
            { label: "Categoria", key: "categoria" },
            { label: "Data", key: "dia", tipo: "data" },
            { label: "Descrição", key: "descricao" },
            { label: "Origem", key: "origem" },
            { label: "Valor", key: "valor", tipo: "moeda" },
          ],
          linhas: lancamentos,
        },
      ],
    };
  };

  return (
    <div>
      <Cabecalho titulo="DRE gerencial" subtitulo="Regime de competência · clique numa categoria para ver os lançamentos">
        {d && <BotoesExportar montar={montar} />}
      </Cabecalho>
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <Periodo inicio={f.inicio} fim={f.fim} onChange={(inicio, fim) => setF((x) => ({ ...x, inicio, fim }))} />
        <Selecao value={f.colunas} onChange={(e) => setF((x) => ({ ...x, colunas: e.target.value }))} className="w-40">
          <option value="mes">Colunas por mês</option>
          <option value="loja">Colunas por loja</option>
        </Selecao>
        <SeletorLoja value={f.lojaId} onChange={(v) => setF((x) => ({ ...x, lojaId: v }))} vazio="Todas as lojas" className="w-44" />
        <label className="flex items-center gap-1.5 text-sm text-slate-700">
          <input type="checkbox" checked={f.sistema === "1"} onChange={(e) => setF((x) => ({ ...x, sistema: e.target.checked ? "1" : "0" }))} />
          Incluir o que vem do sistema Mico Leão (receita das máquinas, gastos, salários…)
        </label>
        {abertas.size > 0 && (
          <button type="button" className="text-xs text-slate-500 hover:underline" onClick={() => setAbertas(new Set())}>
            fechar todas
          </button>
        )}
      </div>
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      {!d ? (
        <Carregando texto="Montando a DRE…" />
      ) : (
        <div className="overflow-auto rounded-lg border border-slate-200 bg-white" style={{ maxHeight: "calc(100vh - 230px)" }}>
          <table className="w-full border-collapse text-[13px]">
            <thead className="sticky top-0 z-10 bg-slate-100 text-[11px] uppercase tracking-wide text-slate-600">
              <tr>
                <th className="sticky left-0 z-20 min-w-[260px] bg-slate-100 px-3 py-2 text-left">Conta</th>
                {d.colunas.map((c) => (
                  <th key={c.chave} className="whitespace-nowrap px-2 py-2 text-right">
                    {c.nome}
                  </th>
                ))}
                <th className="whitespace-nowrap px-2 py-2 text-right">Total</th>
                <th className="whitespace-nowrap px-2 py-2 text-right">% rec.</th>
              </tr>
            </thead>
            <tbody>
              {d.linhas.map((l) => {
                const k = `${l.tipo}:${l.chave}`;
                const aberta = abertas.has(k);
                const estilo =
                  l.tipo === "total"
                    ? "bg-slate-800 font-semibold text-white"
                    : l.tipo === "grupo"
                      ? "bg-slate-50 font-semibold text-slate-800"
                      : "cursor-pointer text-slate-700 hover:bg-amber-50";
                return (
                  <Fragment key={k}>
                    <tr className={`border-b border-slate-100 ${estilo}`} onClick={() => l.tipo === "categoria" && alternar(k)}>
                      <td className={`sticky left-0 px-3 py-1.5 ${l.tipo === "total" ? "bg-slate-800" : l.tipo === "grupo" ? "bg-slate-50" : "bg-white"} ${l.tipo === "categoria" ? "pl-7" : ""}`}>
                        {l.tipo === "categoria" && <span className="mr-1 inline-block w-3 text-slate-400">{aberta ? "▾" : "▸"}</span>}
                        {l.tipo === "categoria" && <span className="mr-1 text-slate-400">{l.codigo}</span>}
                        {l.nome}
                      </td>
                      {d.colunas.map((c) => (
                        <td key={c.chave} className={`whitespace-nowrap px-2 py-1.5 text-right tabular-nums ${l.tipo === "total" ? "" : Number(l.meses[c.chave]) ? "" : "text-slate-300"}`}>
                          {Number(l.meses[c.chave]) ? reais(l.meses[c.chave]) : "—"}
                        </td>
                      ))}
                      <td className={`whitespace-nowrap px-2 py-1.5 text-right font-semibold tabular-nums ${l.tipo === "total" ? (Number(l.total) < 0 ? "text-red-300" : "text-emerald-300") : ""}`}>{reais(l.total)}</td>
                      <td className="whitespace-nowrap px-2 py-1.5 text-right text-xs tabular-nums opacity-80">{pct(l.percentualReceita)}</td>
                    </tr>
                    {aberta && (
                      <tr className="bg-amber-50/40">
                        <td colSpan={d.colunas.length + 3} className="px-8 py-2">
                          {(l.itens || []).length === 0 ? (
                            <span className="text-xs text-slate-500">Sem lançamentos.</span>
                          ) : (
                            <table className="w-full text-xs">
                              <tbody>
                                {l.itens.map((i, n) => (
                                  <tr key={n} className="border-t border-amber-100">
                                    <td className="w-20 py-1">{dataBr(i.dia)}</td>
                                    <td className="py-1">
                                      {i.tituloId ? (
                                        <button type="button" className="text-left text-sky-700 hover:underline" onClick={() => setTituloAberto(i.tituloId)}>
                                          {i.descricao}
                                        </button>
                                      ) : i.link ? (
                                        <a href={i.link} target="_blank" rel="noreferrer" className="text-sky-700 hover:underline">
                                          {i.descricao}
                                        </a>
                                      ) : (
                                        i.descricao
                                      )}
                                    </td>
                                    <td className="w-48 py-1 text-slate-500">{nomeOrigem(i.origem)}</td>
                                    <td className={`w-28 py-1 text-right tabular-nums ${corValor(i.valor)}`}>{reais(i.valor)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <PainelTitulo
        tituloId={tituloAberto}
        onFechar={() => setTituloAberto(null)}
        onMudou={() => setRecarga((n) => n + 1)}
        onEditar={(id) => {
          setTituloAberto(null);
          setEditando(id);
        }}
      />
      <ModalTitulo aberto={Boolean(editando)} tipo="PAGAR" tituloId={editando} onFechar={() => setEditando(null)} onSalvo={() => setRecarga((n) => n + 1)} />
    </div>
  );
}
