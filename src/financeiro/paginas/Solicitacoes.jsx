// Financeiro → Solicitações (14/12/2026, ver PLANO_SOLICITACOES.md): o que os
// funcionários pediram pelo Mico Leão (Pedir ao Financeiro). Aprovar cria o
// título a pagar; compra pode virar "compra simples" (título) ou "pedido em
// Compras" (tela de Compras com os itens carregados).
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { acessoATela, pode } from "../../utils/perfis";
import { Aviso, Botao, Cabecalho, Campo, Carregando, Entrada, EntradaDinheiro, Modal, NOMES_FORMA, Selecao, dataBr, dataHoraBr, erroApi, hoje, reais, useOpcoes } from "../ui";
import { PainelTitulo, SeletorCategoria, SeletorConta, SeletorLoja, SeletorPessoa } from "../formularios";

const TIPOS = {
  COMPRA: { nome: "Compra", icone: "🛒", cor: "from-orange-500 to-red-600" },
  REEMBOLSO: { nome: "Reembolso", icone: "🧾", cor: "from-amber-500 to-orange-600" },
  ADIANTAMENTO: { nome: "Adiantamento / vale", icone: "💵", cor: "from-emerald-500 to-emerald-700" },
  BOLETO: { nome: "Boleto / conta", icone: "📄", cor: "from-zinc-700 to-black" },
};
const SITUACOES = [
  ["PENDENTE", "Aguardando"],
  ["RESPONDIDAS", "Respondidas"],
  ["TODAS", "Todas"],
];
const ITEM = { PECA: "🔧", PRODUTO: "🧸", INSUMO: "🧵", OUTRO: "🧽" };

const avisarSolicitacoes = () => window.dispatchEvent(new Event("fin:solicitacoes"));

function Anexos({ anexos }) {
  if (!anexos?.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2">
      {anexos.map((a) => (
        <a key={a.url} href={a.url} target="_blank" rel="noreferrer" title={a.nome || "Abrir anexo"}>
          {/\.pdf$/i.test(a.url) ? (
            <span className="flex h-14 w-14 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-xl">📄</span>
          ) : (
            <img src={a.url} alt={a.nome || "Anexo"} className="h-14 w-14 rounded-lg border border-slate-200 object-cover transition hover:scale-105" />
          )}
        </a>
      ))}
    </div>
  );
}

function ModalAprovar({ item, onFechar, onFeito }) {
  const { opcoes } = useOpcoes();
  const [d, setD] = useState(null);
  const [f, setF] = useState(null);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    api
      .get(`/financeiro/solicitacoes/${item.origem}/${item.id}`)
      .then((r) => {
        setD(r.data);
        setF({
          descricao: r.data.sugestao.descricao,
          valor: r.data.valor ?? "",
          vencimento: r.data.vencimento || hoje(),
          categoriaId: r.data.sugestao.categoriaId || "",
          fornecedorId: "",
          lojaId: r.data.loja?.id || "",
          formaPagamento: r.data.tipo === "BOLETO" ? "BOLETO" : "PIX",
          contaPrevistaId: opcoes?.config?.contaPadraoPagamento || "",
          recado: "",
          jaPago: false,
          contaId: opcoes?.config?.contaPadraoPagamento || "",
          dataPagamento: hoje(),
        });
      })
      .catch((e) => setErro(erroApi(e)));
  }, [item, opcoes]);

  const mudar = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const salvar = async () => {
    setErro("");
    setSalvando(true);
    try {
      await api.post(`/financeiro/solicitacoes/${item.origem}/${item.id}/aprovar`, {
        descricao: f.descricao,
        valor: f.valor,
        vencimento: f.vencimento,
        categoriaId: f.categoriaId || null,
        fornecedorId: f.fornecedorId || null,
        lojaId: f.lojaId || null,
        formaPagamento: f.formaPagamento,
        contaPrevistaId: f.contaPrevistaId || null,
        recado: f.recado || null,
        pagarAgora: f.jaPago ? { contaId: f.contaId || null, dataPagamento: f.dataPagamento } : null,
      });
      onFeito(f.jaPago ? "Aprovada e já marcada como paga." : "Aprovada: a conta a pagar foi criada.");
    } catch (e) {
      setErro(erroApi(e));
    } finally {
      setSalvando(false);
    }
  };

  const paraFuncionario = ["REEMBOLSO", "ADIANTAMENTO"].includes(item.tipo);
  return (
    <Modal
      aberto
      titulo={`${TIPOS[item.tipo].icone} Aprovar ${item.tipo === "COMPRA" ? "como compra simples" : TIPOS[item.tipo].nome.toLowerCase()}`}
      onFechar={onFechar}
      rodape={
        <>
          <Botao onClick={onFechar}>Cancelar</Botao>
          <Botao variante="primario" onClick={salvar} disabled={!f || salvando}>
            {salvando ? "Salvando…" : f?.jaPago ? "✓ Aprovar e marcar pago" : "✓ Aprovar e criar conta a pagar"}
          </Botao>
        </>
      }
    >
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      {!f ? (
        <Carregando />
      ) : (
        <div className="space-y-3">
          <div className="rounded-xl border border-orange-100 bg-orange-50/60 p-3 text-sm">
            <b>{d.criadoPor?.nome}</b> pediu em {dataHoraBr(d.criadoEm)}: {d.descricao}
            {paraFuncionario && (
              <div className="mt-1 text-slate-700">
                A conta fica no nome de <b>{d.criadoPor?.nome}</b>
                {d.chavePix ? (
                  <>
                    {" "}
                    · Pix <b className="select-all">{d.chavePix}</b>
                  </>
                ) : (
                  " (não informou chave Pix)"
                )}
              </div>
            )}
            <Anexos anexos={d.anexos} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo rotulo="Descrição da conta" className="sm:col-span-2">
              <Entrada value={f.descricao} onChange={mudar("descricao")} />
            </Campo>
            <Campo rotulo="Valor">
              <EntradaDinheiro value={f.valor} onChange={mudar("valor")} autoFocus={item.tipo === "COMPRA"} />
            </Campo>
            <Campo rotulo="Vencimento">
              <Entrada type="date" value={f.vencimento} onChange={mudar("vencimento")} />
            </Campo>
            <Campo rotulo="Categoria" dica={item.tipo === "ADIANTAMENTO" ? "Adiantamento não é despesa: fica fora da DRE." : undefined}>
              <SeletorCategoria value={f.categoriaId} onChange={mudar("categoriaId")} natureza="DESPESA" />
            </Campo>
            {!paraFuncionario && (
              <Campo rotulo="Fornecedor" dica={item.favorecidoNome ? `Cobrança de: ${item.favorecidoNome}` : undefined}>
                <SeletorPessoa value={f.fornecedorId} onChange={mudar("fornecedorId")} tipo="PAGAR" />
              </Campo>
            )}
            <Campo rotulo="Loja">
              <SeletorLoja value={f.lojaId} onChange={mudar("lojaId")} />
            </Campo>
            <Campo rotulo="Forma de pagamento">
              <Selecao value={f.formaPagamento} onChange={mudar("formaPagamento")}>
                {(opcoes?.formasPagamento || Object.keys(NOMES_FORMA)).map((k) => (
                  <option key={k} value={k}>
                    {NOMES_FORMA[k] || k}
                  </option>
                ))}
              </Selecao>
            </Campo>
            <Campo rotulo="Recado para quem pediu" className="sm:col-span-2">
              <Entrada value={f.recado} onChange={mudar("recado")} placeholder="Opcional. Ex.: pago até sexta" />
            </Campo>
          </div>
          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium">
            <input type="checkbox" checked={f.jaPago} onChange={(e) => setF((x) => ({ ...x, jaPago: e.target.checked }))} />
            Já paguei (dar baixa agora)
          </label>
          {f.jaPago && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Saiu da conta">
                <SeletorConta value={f.contaId} onChange={mudar("contaId")} />
              </Campo>
              <Campo rotulo="Data do pagamento">
                <Entrada type="date" value={f.dataPagamento} onChange={mudar("dataPagamento")} />
              </Campo>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function ModalRecusar({ item, onFechar, onFeito }) {
  const [resposta, setResposta] = useState("");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const salvar = async () => {
    setSalvando(true);
    setErro("");
    try {
      await api.post(`/financeiro/solicitacoes/${item.origem}/${item.id}/recusar`, { resposta });
      onFeito("Solicitação recusada. Quem pediu vê o motivo.");
    } catch (e) {
      setErro(erroApi(e));
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Modal
      aberto
      largura="max-w-lg"
      titulo="Recusar solicitação"
      onFechar={onFechar}
      rodape={
        <>
          <Botao onClick={onFechar}>Voltar</Botao>
          <Botao variante="perigo" onClick={salvar} disabled={salvando || !resposta.trim()}>
            Recusar
          </Botao>
        </>
      }
    >
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      <p className="mb-2 text-sm text-slate-600">
        {TIPOS[item.tipo].icone} {item.criadoPor?.nome}: {item.descricao}
      </p>
      <Campo rotulo="Motivo (quem pediu vai ver)">
        <textarea autoFocus rows={3} value={resposta} onChange={(e) => setResposta(e.target.value)} className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15" />
      </Campo>
    </Modal>
  );
}

const situacaoDe = (s) => {
  if (s.status === "RECUSADA") return ["❌ Recusada", "bg-red-100 text-red-800"];
  if (s.status === "PENDENTE") return ["⏳ Aguardando", "bg-amber-100 text-amber-800"];
  if (s.destino === "COMPRAS") return ["🛒 Virou pedido em Compras", "bg-sky-100 text-sky-800"];
  if (s.titulo?.status === "PAGA") return ["💸 Paga", "bg-emerald-600 text-white"];
  return ["✅ Aprovada", "bg-emerald-100 text-emerald-800"];
};

export function Solicitacoes() {
  const { usuario } = useAuth();
  const navigate = useNavigate();
  const [situacao, setSituacao] = useState("PENDENTE");
  const [tipo, setTipo] = useState("");
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [aprovando, setAprovando] = useState(null);
  const [recusando, setRecusando] = useState(null);
  const [tituloAberto, setTituloAberto] = useState(null);

  const podeCompras =
    acessoATela(usuario, "/compras", ["ADMIN", "DESENVOLVEDOR", "FUNCIONARIO_ESTOQUE", "FUNCIONARIO_CADASTRO"].includes(usuario?.role)) &&
    pode(usuario, "compras.aceitarSugestao", ["ADMIN", "DESENVOLVEDOR"].includes(usuario?.role));

  const carregar = useCallback(async () => {
    try {
      const r = await api.get("/financeiro/solicitacoes", { params: { situacao } });
      setLista(r.data);
    } catch (e) {
      setErro(erroApi(e));
      setLista([]);
    }
  }, [situacao]);
  useEffect(() => {
    setLista(null);
    carregar();
  }, [carregar]);

  const feito = (msg) => {
    setAprovando(null);
    setRecusando(null);
    setOk(msg);
    avisarSolicitacoes();
    carregar();
  };

  const visiveis = useMemo(() => (lista || []).filter((s) => !tipo || s.tipo === tipo), [lista, tipo]);
  const contagem = useMemo(() => {
    const c = {};
    for (const s of lista || []) c[s.tipo] = (c[s.tipo] || 0) + 1;
    return c;
  }, [lista]);
  const totalValor = visiveis.reduce((t, s) => t + (Number(s.valor) || 0), 0);

  return (
    <div className="space-y-4">
      <Cabecalho titulo="Solicitações" subtitulo="O que os funcionários pediram pelo Mico Leão (Pedir ao Financeiro)">
        <div className="flex overflow-hidden rounded-lg border border-slate-200 bg-white text-sm shadow-sm">
          {SITUACOES.map(([v, nome]) => (
            <button key={v} type="button" onClick={() => setSituacao(v)} className={`px-3 py-1.5 font-semibold ${situacao === v ? "fin-gradiente text-white" : "text-slate-700 hover:bg-slate-50"}`}>
              {nome}
            </button>
          ))}
        </div>
      </Cabecalho>

      <Aviso tipo="ok" onFechar={() => setOk("")}>{ok}</Aviso>
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Object.entries(TIPOS).map(([k, t]) => {
          const ativo = tipo === k;
          return (
            <button
              key={k}
              type="button"
              onClick={() => setTipo(ativo ? "" : k)}
              className={`fin-painel flex items-center gap-3 p-3 text-left transition hover:-translate-y-0.5 hover:shadow-lg ${ativo ? "ring-2 ring-orange-500" : ""}`}
            >
              <span className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${t.cor} text-xl`}>{t.icone}</span>
              <span>
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">{t.nome}</span>
                <span className="text-2xl font-bold tabular-nums">{contagem[k] || 0}</span>
              </span>
            </button>
          );
        })}
      </div>

      {lista === null ? (
        <Carregando />
      ) : visiveis.length === 0 ? (
        <div className="fin-painel p-10 text-center text-sm text-slate-500">{situacao === "PENDENTE" ? "🎉 Nenhuma solicitação esperando resposta." : "Nada por aqui."}</div>
      ) : (
        <>
          <div className="text-sm text-slate-600">
            {visiveis.length} solicitação(ões){totalValor ? ` · ${reais(totalValor)} em valores informados` : ""}
          </div>
          <div className="space-y-3">
            {visiveis.map((s) => {
              const t = TIPOS[s.tipo];
              const [sitNome, sitCor] = situacaoDe(s);
              return (
                <div key={`${s.origem}-${s.id}`} className="fin-painel flex flex-col gap-3 p-4 lg:flex-row lg:items-start">
                  <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${t.cor} text-2xl shadow-sm`}>{t.icone}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900">{t.nome}</span>
                      {s.valor ? <span className="text-lg font-bold tabular-nums text-slate-900">{reais(s.valor)}</span> : null}
                      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${sitCor}`}>{sitNome}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500">
                      <b className="text-slate-700">{s.criadoPor?.nome || "—"}</b> · {dataHoraBr(s.criadoEm)}
                      {s.lojas?.length ? ` · ${s.lojas.map((l) => l.nome).join(", ")}` : ""}
                      {s.dataDespesa ? ` · pagou em ${dataBr(s.dataDespesa)}` : ""}
                      {s.vencimento ? ` · vence ${dataBr(s.vencimento)}` : ""}
                      {s.favorecidoNome ? ` · cobrança de ${s.favorecidoNome}` : ""}
                    </div>
                    {s.tipo === "COMPRA" ? (
                      <ul className="mt-2 space-y-0.5 text-sm text-slate-800">
                        {s.itens.map((i) => (
                          <li key={i.id}>
                            {ITEM[i.tipoItem] || "•"} <b>{Number(i.quantidade).toLocaleString("pt-BR")} {i.unidade || "un"}</b> {i.nomeItem}
                            {i.descricaoUso ? <span className="text-slate-500"> — {i.descricaoUso}</span> : null}
                          </li>
                        ))}
                        {s.observacao && <li className="text-slate-500">Obs.: {s.observacao}</li>}
                      </ul>
                    ) : (
                      <p className="mt-2 break-words text-sm text-slate-800">{s.descricao}</p>
                    )}
                    {s.chavePix && <div className="mt-1 text-xs text-slate-600">Pix: <span className="select-all font-semibold">{s.chavePix}</span></div>}
                    {s.codigoBarras && <div className="mt-1 break-all font-mono text-xs text-slate-600 select-all">{s.codigoBarras}</div>}
                    <Anexos anexos={s.anexos} />
                    {s.status !== "PENDENTE" && (
                      <div className="mt-2 text-xs text-slate-500">
                        {s.status === "RECUSADA" ? "Recusada" : "Respondida"} por {s.respondidoPor?.nome || "—"} em {dataHoraBr(s.respondidoEm)}
                        {s.resposta ? ` — “${s.resposta}”` : ""}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2 lg:flex-col lg:items-stretch">
                    {s.status === "PENDENTE" ? (
                      <>
                        <Botao variante="primario" onClick={() => setAprovando(s)}>
                          ✓ {s.tipo === "COMPRA" ? "Compra simples" : "Aprovar"}
                        </Botao>
                        {s.tipo === "COMPRA" && podeCompras && (
                          <Botao
                            onClick={() => navigate(`/compras?solicitacao=${s.id}`)}
                            disabled={s.itens.some((i) => i.tipoItem === "OUTRO")}
                            title={s.itens.some((i) => i.tipoItem === "OUTRO") ? "Item de limpeza/escritório não entra no estoque: use compra simples" : "Abre Compras com os itens carregados (entra no estoque)"}
                          >
                            🛒 Pedido em Compras
                          </Botao>
                        )}
                        <Botao variante="fantasma" className="text-red-700 hover:bg-red-50" onClick={() => setRecusando(s)}>
                          ✕ Recusar
                        </Botao>
                      </>
                    ) : (
                      s.titulo && (
                        <Botao onClick={() => setTituloAberto(s.titulo.id)}>
                          Ver conta {s.titulo.status === "PAGA" ? "paga" : `de ${reais(s.titulo.valor)}`}
                        </Botao>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {aprovando && <ModalAprovar item={aprovando} onFechar={() => setAprovando(null)} onFeito={feito} />}
      {recusando && <ModalRecusar item={recusando} onFechar={() => setRecusando(null)} onFeito={feito} />}
      {tituloAberto && <PainelTitulo tituloId={tituloAberto} onFechar={() => setTituloAberto(null)} onMudou={carregar} onEditar={() => navigate("/financeiro/pagar")} />}
    </div>
  );
}
