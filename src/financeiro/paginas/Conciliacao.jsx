// Conciliação bancária: importa OFX/CSV, casa sozinho o que bate (valor exato, ±2 dias)
// e deixa o resto lado a lado: extrato do banco × movimentos do sistema.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "../../services/api";
import {
  Aviso,
  Botao,
  BotoesExportar,
  Cabecalho,
  Campo,
  Carregando,
  Entrada,
  EntradaDinheiro,
  Modal,
  Periodo,
  Selecao,
  dataBr,
  dataHoraBr,
  erroApi,
  hoje,
  nomeCategoria,
  reais,
  somarDias,
  useOpcoes,
} from "../ui";
import { SeletorCategoria, SeletorConta, SeletorLoja } from "../formularios";

const cents = (v) => Math.round(Number(v || 0) * 100);
const assinado = (m) => (m.tipo === "CREDITO" ? 1 : -1) * Number(m.valor);

// OFX costuma vir em windows-1252; tenta UTF-8 e cai para 1252
const lerArquivo = async (arquivo) => {
  const buf = await arquivo.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
};

function ModalLancar({ item, onFechar, onSalvo }) {
  const aberto = Boolean(item);
  const credito = Number(item?.valor) >= 0;
  const [modo, setModo] = useState("movimento");
  const [f, setF] = useState({});
  const [titulos, setTitulos] = useState([]);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (!aberto) return;
    setErro("");
    setModo("movimento");
    setF({ descricao: item.descricao || "", categoriaId: "", lojaId: "", tituloId: "", juros: 0, multa: 0, desconto: 0, taxas: 0 });
    api
      .get("/financeiro/titulos", { params: { tipo: credito ? "RECEBER" : "PAGAR", status: "ABERTA" } })
      .then((r) => {
        const alvo = Math.abs(Number(item.valor));
        // os de valor igual primeiro, depois os de vencimento mais perto
        const lista = r.data.titulos.sort((a, b) => {
          const da = Math.abs(Number(a.saldo) - alvo) < 0.005 ? 0 : 1;
          const db = Math.abs(Number(b.saldo) - alvo) < 0.005 ? 0 : 1;
          if (da !== db) return da - db;
          return Math.abs(new Date(a.vencimento) - new Date(item.data)) - Math.abs(new Date(b.vencimento) - new Date(item.data));
        });
        setTitulos(lista);
      })
      .catch(() => setTitulos([]));
  }, [aberto, item, credito]);
  const titulo = titulos.find((t) => t.id === f.tituloId);
  const valor = Math.abs(Number(item?.valor || 0));
  // principal = valor do extrato − juros − multa + desconto ± taxas
  const principal = titulo
    ? Math.round((valor - Number(f.juros || 0) - Number(f.multa || 0) + Number(f.desconto || 0) + (credito ? Number(f.taxas || 0) : -Number(f.taxas || 0))) * 100) / 100
    : 0;
  const salvar = async () => {
    setSalvando(true);
    setErro("");
    try {
      const corpo = modo === "titulo" ? { tituloId: f.tituloId, valorPrincipal: principal, juros: f.juros, multa: f.multa, desconto: f.desconto, taxas: f.taxas } : { descricao: f.descricao, categoriaId: f.categoriaId, lojaId: f.lojaId };
      if (modo === "titulo" && !f.tituloId) throw new Error("Escolha o título.");
      await api.post(`/financeiro/conciliacao/itens/${item.id}/lancar`, corpo);
      onSalvo(modo === "titulo" ? "Baixa registrada e conciliada." : "Lançado e conciliado.");
    } catch (e) {
      setErro(erroApi(e));
    } finally {
      setSalvando(false);
    }
  };
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Modal
      aberto={aberto}
      titulo="Lançar a partir do extrato"
      onFechar={onFechar}
      rodape={
        <>
          <Botao onClick={onFechar}>Cancelar</Botao>
          <Botao variante="primario" onClick={salvar} disabled={salvando}>
            {salvando ? "Salvando…" : "Lançar e conciliar"}
          </Botao>
        </>
      }
    >
      {item && (
        <div className="mb-3 rounded-md bg-slate-50 p-2 text-sm">
          <b>{dataBr(item.data)}</b> · {item.descricao} · <b className={credito ? "text-emerald-700" : "text-red-700"}>{reais(item.valor)}</b>
        </div>
      )}
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      <div className="mb-3 flex overflow-hidden rounded-md border border-slate-300 text-sm">
        {[
          ["movimento", "Lançamento direto (tarifa, rendimento…)"],
          ["titulo", credito ? "Recebimento de um título" : "Pagamento de um título"],
        ].map(([v, n]) => (
          <button key={v} type="button" onClick={() => setModo(v)} className={`flex-1 px-3 py-1.5 ${modo === v ? "fin-gradiente text-white" : "bg-white hover:bg-slate-50"}`}>
            {n}
          </button>
        ))}
      </div>
      {modo === "movimento" ? (
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Descrição" className="col-span-2">
            <Entrada value={f.descricao || ""} onChange={(e) => set("descricao")(e.target.value)} />
          </Campo>
          <Campo rotulo="Categoria" className="col-span-2">
            <SeletorCategoria value={f.categoriaId} onChange={set("categoriaId")} natureza={credito ? "RECEITA" : "DESPESA"} />
          </Campo>
          <Campo rotulo="Loja">
            <SeletorLoja value={f.lojaId} onChange={set("lojaId")} />
          </Campo>
        </div>
      ) : (
        <div className="space-y-3">
          <Campo rotulo={`Título em aberto (${titulos.length})`} dica="Os de mesmo valor aparecem primeiro.">
            <Selecao value={f.tituloId} onChange={(e) => set("tituloId")(e.target.value)}>
              <option value="">— escolha —</option>
              {titulos.map((t) => (
                <option key={t.id} value={t.id}>
                  {dataBr(t.vencimento)} · {t.descricao} {t.fornecedor ? `· ${t.fornecedor.nome}` : ""} · em aberto {reais(t.saldo)}
                </option>
              ))}
            </Selecao>
          </Campo>
          {titulo && (
            <>
              <div className="grid grid-cols-4 gap-2">
                {["juros", "multa", "desconto", "taxas"].map((k) => (
                  <Campo key={k} rotulo={k[0].toUpperCase() + k.slice(1)}>
                    <EntradaDinheiro value={f[k]} onChange={set(k)} />
                  </Campo>
                ))}
              </div>
              <div className={`rounded-md p-2 text-sm ${principal > Number(titulo.saldo) + 0.005 || principal <= 0 ? "bg-red-50 text-red-800" : "bg-slate-50"}`}>
                Abate <b>{reais(principal)}</b> do título (em aberto {reais(titulo.saldo)}).
                {principal < Number(titulo.saldo) - 0.005 && principal > 0 && " Fica parcial."}
                {principal > Number(titulo.saldo) + 0.005 && " Passa do saldo: lance a diferença como juros/multa."}
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

export function Conciliacao() {
  const { opcoes } = useOpcoes();
  const contasAtivas = (opcoes?.contas || []).filter((c) => c.ativo);
  const [contaId, setContaId] = useState(contasAtivas[0]?.id || "");
  const [periodo, setPeriodo] = useState({ inicio: somarDias(hoje(), -45), fim: hoje() });
  const [d, setD] = useState(null);
  const [filtro, setFiltro] = useState("PENDENTE");
  const [itemSel, setItemSel] = useState(null);
  const [movSel, setMovSel] = useState(new Set());
  const [lancar, setLancar] = useState(null);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const arquivo = useRef(null);

  const carregar = useCallback(() => {
    if (!contaId) return;
    return api
      .get(`/financeiro/conciliacao/${contaId}`, { params: periodo })
      .then((r) => setD(r.data))
      .catch((e) => setErro(erroApi(e)));
  }, [contaId, periodo]);
  useEffect(() => {
    setD(null);
    setItemSel(null);
    setMovSel(new Set());
    carregar();
  }, [carregar]);

  const acao = async (fn, msg) => {
    setOcupado(true);
    setErro("");
    try {
      const r = await fn();
      setOk(typeof msg === "function" ? msg(r.data) : msg);
      setItemSel(null);
      setMovSel(new Set());
      await carregar();
    } catch (e) {
      setErro(erroApi(e));
    } finally {
      setOcupado(false);
    }
  };

  const importar = async (e) => {
    const arq = e.target.files?.[0];
    e.target.value = "";
    if (!arq) return;
    const conteudo = await lerArquivo(arq);
    acao(
      () => api.post(`/financeiro/conciliacao/${contaId}/importar`, { nomeArquivo: arq.name, conteudo }),
      (r) => `${arq.name}: ${r.novos} lançamento(s) novo(s), ${r.duplicados} já importado(s) antes, ${r.conciliados} conciliado(s) automaticamente.`,
    );
  };

  const itens = useMemo(() => (d?.itens || []).filter((i) => !filtro || i.status === filtro), [d, filtro]);
  const movimentosLivres = useMemo(() => (d?.movimentos || []).filter((m) => !m.conciliado), [d]);
  const item = d?.itens.find((i) => i.id === itemSel);
  const somaSel = movimentosLivres.filter((m) => movSel.has(m.id)).reduce((s, m) => s + cents(assinado(m)), 0);
  const bate = item && movSel.size > 0 && somaSel === cents(item.valor);

  // Sugestões: movimentos com o mesmo valor do item escolhido
  const sugeridos = useMemo(() => new Set(item ? movimentosLivres.filter((m) => cents(assinado(m)) === cents(item.valor)).map((m) => m.id) : []), [item, movimentosLivres]);

  const montar = () => ({
    titulo: `Conciliação · ${contasAtivas.find((c) => c.id === contaId)?.nome || ""}`,
    nomeArquivo: `conciliacao-${d.inicio}-a-${d.fim}`,
    abas: [
      {
        nome: "Extrato do banco",
        titulo: "Extrato do banco",
        filtros: [`Período: ${dataBr(d.inicio)} a ${dataBr(d.fim)}`],
        colunas: [
          { label: "Data", key: "data", tipo: "data" },
          { label: "Descrição", key: "descricao" },
          { label: "Documento", key: "documento" },
          { label: "Valor", key: "valor", tipo: "moeda" },
          { label: "Situação", key: "status" },
        ],
        linhas: d.itens,
      },
      {
        nome: "Sem extrato",
        titulo: "Movimentos do sistema ainda sem par no extrato",
        colunas: [
          { label: "Data", key: "data", tipo: "data" },
          { label: "Descrição", key: "descricao" },
          { label: "Categoria", key: "categoria", valor: (m) => (m.categoria ? nomeCategoria(m.categoria) : "") },
          { label: "Valor", key: "valor", tipo: "moeda", valor: assinado },
        ],
        linhas: movimentosLivres.filter((m) => m.data >= d.inicio && m.data <= d.fim),
      },
    ],
  });

  if (!contasAtivas.length) return <Aviso tipo="info">Cadastre uma conta bancária em Cadastros para conciliar.</Aviso>;

  return (
    <div>
      <Cabecalho titulo="Conciliação bancária" subtitulo="Importe o extrato (OFX ou CSV). O que bate valor e data (±2 dias) é conciliado sozinho.">
        <SeletorConta value={contaId} onChange={setContaId} vazio="— conta —" className="w-56" />
        <Periodo inicio={periodo.inicio} fim={periodo.fim} onChange={(inicio, fim) => setPeriodo({ inicio, fim })} />
      </Cabecalho>
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      <Aviso tipo="ok" onFechar={() => setOk("")}>
        {ok}
      </Aviso>

      <div className="mb-3 flex flex-wrap items-center gap-2 fin-painel p-3">
        <input ref={arquivo} type="file" accept=".ofx,.csv,.txt" className="hidden" onChange={importar} />
        <Botao variante="primario" onClick={() => arquivo.current?.click()} disabled={ocupado || !contaId}>
          ⬆ Importar extrato (OFX / CSV)
        </Botao>
        <Botao onClick={() => acao(() => api.post(`/financeiro/conciliacao/${contaId}/automatico`, {}), (r) => `${r.conciliados} item(ns) conciliado(s).`)} disabled={ocupado || !contaId}>
          ⚡ Conciliar automático
        </Botao>
        {d && (
          <div className="ml-auto flex flex-wrap gap-3 text-sm">
            <span className="text-amber-700">{d.resumo.pendentes} pendente(s)</span>
            <span className="text-emerald-700">{d.resumo.conciliados} conciliado(s)</span>
            <span className="text-slate-500">{d.resumo.ignorados} ignorado(s)</span>
            <span className="text-slate-700">{d.resumo.movimentosSemExtrato} movimento(s) do sistema sem extrato</span>
            <BotoesExportar montar={montar} />
          </div>
        )}
      </div>

      {!d ? (
        <Carregando />
      ) : (
        <>
          {item && (
            <div className={`mb-3 flex flex-wrap items-center gap-3 rounded-md border px-3 py-2 text-sm ${bate ? "border-emerald-300 bg-emerald-50" : "border-sky-200 bg-sky-50"}`}>
              <span>
                Extrato: <b>{reais(item.valor)}</b> · selecionado no sistema: <b>{reais(somaSel / 100)}</b>
                {movSel.size > 0 && !bate && <span className="text-red-700"> · diferença {reais((cents(item.valor) - somaSel) / 100)}</span>}
              </span>
              <Botao variante="sucesso" disabled={!bate || ocupado} onClick={() => acao(() => api.post(`/financeiro/conciliacao/itens/${item.id}/conciliar`, { movimentoIds: [...movSel] }), "Conciliado.")}>
                Conciliar selecionados
              </Botao>
              <Botao onClick={() => setLancar(item)}>Não está no sistema: lançar</Botao>
              <Botao variante="fantasma" onClick={() => acao(() => api.post(`/financeiro/conciliacao/itens/${item.id}/ignorar`), "Item ignorado.")}>
                Ignorar
              </Botao>
              <Botao
                variante="perigo"
                onClick={() => window.confirm(`Excluir "${item.descricao || "item"}" (${reais(item.valor)}) do extrato importado? Dá para restaurar pela lixeira.`) && acao(() => api.delete(`/financeiro/conciliacao/itens/${item.id}`), "Item do extrato excluído.")}
              >
                Excluir
              </Botao>
            </div>
          )}
          <div className="grid gap-3 xl:grid-cols-2">
            <div className="overflow-hidden fin-painel">
              <div className="flex items-center justify-between border-b border-slate-200 bg-slate-100 px-3 py-2">
                <h2 className="text-sm font-semibold text-slate-700">Extrato do banco</h2>
                <Selecao value={filtro} onChange={(e) => setFiltro(e.target.value)} className="w-36 py-1">
                  <option value="PENDENTE">Pendentes</option>
                  <option value="CONCILIADO">Conciliados</option>
                  <option value="IGNORADO">Ignorados</option>
                  <option value="">Todos</option>
                </Selecao>
              </div>
              <div className="max-h-[calc(100vh-360px)] overflow-auto">
                <table className="w-full text-[13px]">
                  <tbody>
                    {itens.length === 0 && (
                      <tr>
                        <td className="px-3 py-8 text-center text-slate-500">Nada aqui. Importe o extrato do banco.</td>
                      </tr>
                    )}
                    {itens.map((i) => (
                      <tr
                        key={i.id}
                        onClick={() => {
                          if (i.status !== "PENDENTE") return;
                          setItemSel(i.id === itemSel ? null : i.id);
                          setMovSel(new Set());
                        }}
                        className={`border-b border-slate-100 ${i.id === itemSel ? "bg-sky-100" : i.status === "PENDENTE" ? "cursor-pointer hover:bg-slate-50" : "text-slate-400"}`}
                      >
                        <td className="whitespace-nowrap px-2 py-1.5">{dataBr(i.data)}</td>
                        <td className="px-2 py-1.5">{i.descricao}</td>
                        <td className={`whitespace-nowrap px-2 py-1.5 text-right tabular-nums ${Number(i.valor) < 0 ? "text-red-700" : "text-emerald-700"}`}>{reais(i.valor)}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-right">
                          {i.status === "CONCILIADO" && (
                            <button type="button" className="text-xs text-slate-500 hover:underline" onClick={(e) => { e.stopPropagation(); acao(() => api.post(`/financeiro/conciliacao/itens/${i.id}/desconciliar`), "Conciliação desfeita."); }}>
                              ✔ desfazer
                            </button>
                          )}
                          {i.status === "IGNORADO" && (
                            <button type="button" className="text-xs text-slate-500 hover:underline" onClick={(e) => { e.stopPropagation(); acao(() => api.post(`/financeiro/conciliacao/itens/${i.id}/ignorar`), "Voltou a pendente."); }}>
                              voltar
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="overflow-hidden fin-painel">
              <div className="border-b border-slate-200 bg-slate-100 px-3 py-2">
                <h2 className="text-sm font-semibold text-slate-700">No sistema, ainda sem par no extrato</h2>
              </div>
              <div className="max-h-[calc(100vh-360px)] overflow-auto">
                <table className="w-full text-[13px]">
                  <tbody>
                    {movimentosLivres.length === 0 && (
                      <tr>
                        <td className="px-3 py-8 text-center text-slate-500">Tudo conciliado.</td>
                      </tr>
                    )}
                    {movimentosLivres.map((m) => (
                      <tr key={m.id} className={`border-b border-slate-100 ${movSel.has(m.id) ? "bg-sky-100" : sugeridos.has(m.id) ? "bg-amber-50" : ""}`}>
                        <td className="w-8 px-2 py-1.5">
                          <input
                            type="checkbox"
                            disabled={!item}
                            checked={movSel.has(m.id)}
                            onChange={() =>
                              setMovSel((s) => {
                                const n = new Set(s);
                                if (n.has(m.id)) n.delete(m.id);
                                else n.add(m.id);
                                return n;
                              })
                            }
                            aria-label="Marcar movimento"
                          />
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5">{dataBr(m.data)}</td>
                        <td className="px-2 py-1.5">
                          {m.descricao}
                          {m.categoria && <div className="text-[11px] text-slate-500">{nomeCategoria(m.categoria)}</div>}
                        </td>
                        <td className={`whitespace-nowrap px-2 py-1.5 text-right tabular-nums ${m.tipo === "DEBITO" ? "text-red-700" : "text-emerald-700"}`}>{reais(assinado(m))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!item && <div className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">Clique num item pendente do extrato para casar com um ou mais movimentos (os de mesmo valor ficam em amarelo).</div>}
            </div>
          </div>

          {d.importacoes.length > 0 && (
            <details className="mt-3 fin-painel p-3 text-sm">
              <summary className="cursor-pointer font-medium text-slate-700">Importações anteriores</summary>
              <ul className="mt-2 space-y-1 text-slate-600">
                {d.importacoes.map((i) => (
                  <li key={i.id}>
                    {dataHoraBr(i.created_at)} · {i.arquivoNome} ({i.formato}) · {i.quantidade} novo(s), {i.duplicados} repetido(s)
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}

      <ModalLancar
        item={lancar}
        onFechar={() => setLancar(null)}
        onSalvo={(msg) => {
          setLancar(null);
          setOk(msg);
          setItemSel(null);
          carregar();
        }}
      />
    </div>
  );
}
