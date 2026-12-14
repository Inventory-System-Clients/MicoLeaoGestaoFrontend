// Bancos e extratos: saldos das contas, extrato com saldo linha a linha,
// lançamento avulso (tarifa, rendimento...) e transferência entre contas.
import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { pode } from "../../utils/perfis";
import {
  Aviso,
  Botao,
  BotoesExportar,
  Cabecalho,
  Campo,
  Carregando,
  Entrada,
  EntradaDinheiro,
  Grade,
  Modal,
  ModalHistorico,
  NOMES_TIPO_CONTA,
  Periodo,
  Selecao,
  colunasParaExportar,
  corValor,
  dataBr,
  erroApi,
  fimMes,
  hoje,
  inicioMes,
  nomeCategoria,
  reais,
  useAtalhos,
  useOpcoes,
} from "../ui";
import { ModalTitulo, PainelTitulo, SeletorCategoria, SeletorConta, SeletorLoja } from "../formularios";

const NOMES_ORIGEM = { BAIXA: "Pagamento/recebimento", TRANSFERENCIA: "Transferência", AVULSO: "Lançamento avulso", EXTRATO: "Lançado do extrato" };

export function ModalMovimento({ movimento, contaId, onFechar, onSalvo }) {
  const aberto = Boolean(movimento);
  const novo = movimento === "novo";
  const [f, setF] = useState({});
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (!aberto) return;
    setErro("");
    setF(
      novo
        ? { contaId: contaId || "", tipo: "DEBITO", data: hoje(), valor: "", descricao: "", categoriaId: "", lojaId: "", documento: "" }
        : { contaId: movimento.contaId, tipo: movimento.tipo, data: movimento.data, valor: Number(movimento.valor), descricao: movimento.descricao || "", categoriaId: movimento.categoriaId || "", lojaId: movimento.lojaId || "", documento: movimento.documento || "" },
    );
  }, [aberto, novo, movimento, contaId]);
  const salvar = async () => {
    setSalvando(true);
    setErro("");
    try {
      if (novo) await api.post("/financeiro/movimentos", f);
      else await api.put(`/financeiro/movimentos/${movimento.id}`, f);
      onSalvo(novo ? "Lançamento registrado." : "Lançamento alterado.");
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
      titulo={novo ? "Lançamento avulso na conta" : "Editar lançamento"}
      onFechar={onFechar}
      largura="max-w-xl"
      rodape={
        <>
          <Botao onClick={onFechar}>Cancelar</Botao>
          <Botao variante="primario" onClick={salvar} disabled={salvando}>
            {salvando ? "Salvando…" : "Salvar"}
          </Botao>
        </>
      }
    >
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      <p className="mb-3 text-xs text-slate-500">Para tarifa, rendimento, IOF, depósito sem título… Conta a pagar ou a receber se lança na tela de títulos.</p>
      <div className="grid grid-cols-2 gap-3" onKeyDown={(e) => e.key === "Enter" && e.ctrlKey && salvar()}>
        <Campo rotulo="Conta">
          <SeletorConta value={f.contaId} onChange={set("contaId")} vazio="— escolha —" />
        </Campo>
        <Campo rotulo="Tipo">
          <Selecao value={f.tipo} onChange={(e) => set("tipo")(e.target.value)}>
            <option value="DEBITO">Saída (débito)</option>
            <option value="CREDITO">Entrada (crédito)</option>
          </Selecao>
        </Campo>
        <Campo rotulo="Data">
          <Entrada type="date" value={f.data || ""} onChange={(e) => set("data")(e.target.value)} />
        </Campo>
        <Campo rotulo="Valor">
          <EntradaDinheiro value={f.valor} onChange={set("valor")} autoFocus />
        </Campo>
        <Campo rotulo="Descrição" className="col-span-2">
          <Entrada value={f.descricao || ""} onChange={(e) => set("descricao")(e.target.value)} />
        </Campo>
        <Campo rotulo="Categoria" className="col-span-2">
          <SeletorCategoria value={f.categoriaId} onChange={set("categoriaId")} natureza={f.tipo === "CREDITO" ? "RECEITA" : "DESPESA"} />
        </Campo>
        <Campo rotulo="Loja">
          <SeletorLoja value={f.lojaId} onChange={set("lojaId")} />
        </Campo>
        <Campo rotulo="Documento">
          <Entrada value={f.documento || ""} onChange={(e) => set("documento")(e.target.value)} />
        </Campo>
      </div>
    </Modal>
  );
}

export function ModalTransferencia({ transferencia, contaId, onFechar, onSalvo }) {
  const aberto = Boolean(transferencia);
  const novo = transferencia === "novo";
  const [f, setF] = useState({});
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (!aberto) return;
    setErro("");
    setF(
      novo
        ? { contaOrigemId: contaId || "", contaDestinoId: "", valor: "", data: hoje(), descricao: "" }
        : { valor: Number(transferencia.valor), data: transferencia.data, descricao: "" },
    );
  }, [aberto, novo, transferencia, contaId]);
  const salvar = async () => {
    setSalvando(true);
    setErro("");
    try {
      if (novo) await api.post("/financeiro/transferencias", f);
      else await api.put(`/financeiro/transferencias/${transferencia.transferenciaId}`, { ...f, descricao: f.descricao || undefined });
      onSalvo(novo ? "Transferência registrada." : "Transferência alterada (as duas contas).");
    } catch (e) {
      setErro(erroApi(e));
    } finally {
      setSalvando(false);
    }
  };
  const excluir = async () => {
    if (!window.confirm("Excluir a transferência? Sai das duas contas. Fica na auditoria e dá para restaurar.")) return;
    try {
      await api.delete(`/financeiro/transferencias/${transferencia.transferenciaId}`);
      onSalvo("Transferência excluída.");
    } catch (e) {
      setErro(erroApi(e));
    }
  };
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <Modal
      aberto={aberto}
      titulo={novo ? "Transferência entre contas" : "Editar transferência"}
      onFechar={onFechar}
      largura="max-w-lg"
      rodape={
        <>
          {!novo && (
            <Botao variante="perigo" className="mr-auto" onClick={excluir}>
              Excluir
            </Botao>
          )}
          <Botao onClick={onFechar}>Cancelar</Botao>
          <Botao variante="primario" onClick={salvar} disabled={salvando}>
            {salvando ? "Salvando…" : "Salvar"}
          </Botao>
        </>
      }
    >
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      <p className="mb-3 text-xs text-slate-500">Sai de uma conta e entra na outra no mesmo dia. Não conta como receita nem despesa.</p>
      <div className="grid grid-cols-2 gap-3">
        {novo && (
          <>
            <Campo rotulo="Sai de">
              <SeletorConta value={f.contaOrigemId} onChange={set("contaOrigemId")} vazio="— escolha —" />
            </Campo>
            <Campo rotulo="Entra em">
              <SeletorConta value={f.contaDestinoId} onChange={set("contaDestinoId")} vazio="— escolha —" />
            </Campo>
          </>
        )}
        <Campo rotulo="Data">
          <Entrada type="date" value={f.data || ""} onChange={(e) => set("data")(e.target.value)} />
        </Campo>
        <Campo rotulo="Valor">
          <EntradaDinheiro value={f.valor} onChange={set("valor")} />
        </Campo>
        <Campo rotulo="Descrição (opcional)" className="col-span-2">
          <Entrada value={f.descricao || ""} onChange={(e) => set("descricao")(e.target.value)} placeholder={novo ? "Transferência para …" : "Mantém a atual se ficar em branco"} />
        </Campo>
      </div>
    </Modal>
  );
}

export function Contas() {
  const { usuario } = useAuth();
  const { empresaId, recarregar } = useOpcoes();
  const location = useLocation();
  const navigate = useNavigate();
  const [contas, setContas] = useState(null);
  const [contaId, setContaId] = useState(location.state?.contaId || "");
  const [periodo, setPeriodo] = useState({ inicio: inicioMes(), fim: fimMes() });
  const [extrato, setExtrato] = useState(null);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [movimento, setMovimento] = useState(null);
  const [transferencia, setTransferencia] = useState(null);
  const [tituloAberto, setTituloAberto] = useState(null);
  const [historico, setHistorico] = useState(null);
  const [editandoTitulo, setEditandoTitulo] = useState(null);
  const podeLancar = pode(usuario, "financeiro.lancar");

  const carregarContas = useCallback(
    () =>
      api
        .get("/financeiro/contas", { params: { empresaId: empresaId || undefined } })
        .then((r) => {
          const lista = r.data.filter((c) => c.ativo);
          setContas(lista);
          setContaId((atual) => atual || lista[0]?.id || "");
        })
        .catch((e) => setErro(erroApi(e))),
    [empresaId],
  );
  const carregarExtrato = useCallback(() => {
    if (!contaId) return setExtrato(null);
    return api
      .get(`/financeiro/contas/${contaId}/extrato`, { params: periodo })
      .then((r) => setExtrato(r.data))
      .catch((e) => setErro(erroApi(e)));
  }, [contaId, periodo]);

  useEffect(() => {
    carregarContas();
  }, [carregarContas]);
  useEffect(() => {
    carregarExtrato();
  }, [carregarExtrato]);

  const mudou = (msg) => {
    setMovimento(null);
    setTransferencia(null);
    if (msg) setOk(msg);
    carregarContas();
    carregarExtrato();
    recarregar();
  };

  useAtalhos({ n: () => podeLancar && setMovimento("novo"), t: () => podeLancar && setTransferencia("novo") }, [podeLancar]);

  const abrir = (m) => {
    if (m.baixa) setTituloAberto(m.baixa.contaPagarId);
    else if (m.transferenciaId) setTransferencia(m);
    else setMovimento(m);
  };
  const excluir = async (m) => {
    if (!window.confirm(`Excluir "${m.descricao || "lançamento"}" de ${reais(m.valor)}?`)) return;
    try {
      await api.delete(`/financeiro/movimentos/${m.id}`);
      mudou("Lançamento excluído.");
    } catch (e) {
      setErro(erroApi(e));
    }
  };

  const colunas = [
    { chave: "data", rotulo: "Data", tipo: "data", largura: 90 },
    { chave: "descricao", rotulo: "Descrição", quebrar: true },
    { chave: "origem", rotulo: "Origem", valor: (m) => NOMES_ORIGEM[m.origem] || m.origem },
    { chave: "categoria", rotulo: "Categoria", valor: (m) => (m.categoria ? nomeCategoria(m.categoria) : "") },
    { chave: "loja", rotulo: "Loja", valor: (m) => m.loja?.nome || "" },
    { chave: "entrada", rotulo: "Entrada", tipo: "moeda", valor: (m) => (m.tipo === "CREDITO" ? Number(m.valor) : null), render: (m) => (m.tipo === "CREDITO" ? <span className="text-emerald-700">{reais(m.valor)}</span> : "") },
    { chave: "saida", rotulo: "Saída", tipo: "moeda", valor: (m) => (m.tipo === "DEBITO" ? Number(m.valor) : null), render: (m) => (m.tipo === "DEBITO" ? <span className="text-red-700">{reais(m.valor)}</span> : "") },
    { chave: "saldo", rotulo: "Saldo", tipo: "moeda", colorir: true },
    { chave: "conciliado", rotulo: "Conc.", alinhar: "text-center", valor: (m) => (m.conciliado ? "sim" : "não"), render: (m) => (m.conciliado ? <span title="Conciliado com o extrato do banco" className="text-emerald-600">✔</span> : <span className="text-slate-300">—</span>) },
    {
      chave: "acoes",
      rotulo: "",
      semExportar: true,
      render: (m) => (
        <span className="flex justify-end gap-1" onDoubleClick={(e) => e.stopPropagation()}>
          <button type="button" className="rounded px-1 text-xs text-slate-500 hover:bg-slate-100" onClick={() => setHistorico(m)} title="Histórico">
            ⏱
          </button>
          {podeLancar && pode(usuario, "financeiro.excluir") && !m.baixa && (
            <button type="button" className="rounded px-1 text-xs text-red-600 hover:bg-red-50" onClick={() => excluir(m)} title="Excluir">
              ✕
            </button>
          )}
        </span>
      ),
    },
  ];

  const conta = contas?.find((c) => c.id === contaId);
  const montar = () => ({
    titulo: `Extrato · ${extrato.conta.nome}`,
    nomeArquivo: `extrato-${extrato.conta.nome}-${extrato.inicio}-a-${extrato.fim}`.replace(/\s+/g, "-"),
    paisagem: true,
    filtros: [`Período: ${dataBr(extrato.inicio)} a ${dataBr(extrato.fim)}`, `Saldo anterior: ${reais(extrato.saldoAnterior)}`, `Saldo final: ${reais(extrato.saldoFinal)}`],
    colunas: colunasParaExportar(colunas),
    linhas: [{ data: extrato.inicio, descricao: "Saldo anterior", saldo: extrato.saldoAnterior, _negrito: true }, ...extrato.linhas],
    totais: { entrada: extrato.entradas, saida: extrato.saidas, saldo: extrato.saldoFinal },
  });

  if (!contas) return <Carregando />;

  return (
    <div>
      <Cabecalho titulo="Bancos e extratos" subtitulo="Clique numa conta para ver o extrato · duplo clique num lançamento abre o detalhe">
        {podeLancar && (
          <>
            <Botao onClick={() => setTransferencia("novo")}>⇄ Transferência <span className="text-[10px] opacity-60">T</span></Botao>
            <Botao variante="primario" onClick={() => setMovimento("novo")}>
              + Lançamento avulso <span className="text-[10px] opacity-60">N</span>
            </Botao>
          </>
        )}
        {pode(usuario, "financeiro.cadastros") && <Botao onClick={() => navigate("/financeiro/cadastros", { state: { aba: "contas" } })}>Cadastrar conta</Botao>}
      </Cabecalho>
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      <Aviso tipo="ok" onFechar={() => setOk("")}>
        {ok}
      </Aviso>

      {contas.length === 0 ? (
        <Aviso tipo="info">Nenhuma conta cadastrada. Cadastre os bancos, o caixa e as maquininhas em Cadastros → Contas.</Aviso>
      ) : (
        <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
          {contas.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setContaId(c.id)}
              className={`rounded-lg border p-2.5 text-left transition ${c.id === contaId ? "border-slate-900 bg-white ring-1 ring-slate-900" : "border-slate-200 bg-white hover:border-slate-400"}`}
            >
              <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.cor || "#64748b" }} />
                <span className="truncate">{c.nome}</span>
              </div>
              <div className={`text-lg font-semibold tabular-nums ${corValor(c.saldo)}`}>{c.saldo === null ? "—" : reais(c.saldo)}</div>
              <div className="text-[11px] text-slate-500">
                {NOMES_TIPO_CONTA[c.tipo]}
                {c.naoConciliados > 0 && <span className="text-amber-700"> · {c.naoConciliados} sem conciliar</span>}
              </div>
            </button>
          ))}
          <div className="rounded-lg border border-dashed border-slate-300 p-2.5 text-sm">
            <div className="text-[11px] uppercase text-slate-500">Total</div>
            <div className={`text-lg font-semibold tabular-nums ${corValor(contas.reduce((s, c) => s + Number(c.saldo || 0), 0))}`}>{reais(contas.reduce((s, c) => s + Number(c.saldo || 0), 0))}</div>
          </div>
        </div>
      )}

      {conta && (
        <>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold text-slate-800">{conta.nome}</h2>
              <span className="text-xs text-slate-500">
                {[conta.bancoNome, conta.agencia && `ag. ${conta.agencia}`, conta.conta && `cc ${conta.conta}`].filter(Boolean).join(" · ")}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Periodo inicio={periodo.inicio} fim={periodo.fim} onChange={(inicio, fim) => setPeriodo({ inicio, fim })} />
              {extrato && <BotoesExportar montar={montar} />}
            </div>
          </div>
          {!extrato ? (
            <Carregando />
          ) : (
            <>
              <div className="mb-2 grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
                {[
                  ["Saldo anterior", extrato.saldoAnterior, corValor(extrato.saldoAnterior)],
                  ["Entradas", extrato.entradas, "text-emerald-700"],
                  ["Saídas", extrato.saidas, "text-red-700"],
                  ["Saldo final", extrato.saldoFinal, corValor(extrato.saldoFinal)],
                ].map(([n, v, c]) => (
                  <div key={n} className="rounded-md border border-slate-200 bg-white px-3 py-2">
                    <div className="text-[11px] uppercase text-slate-500">{n}</div>
                    <div className={`font-semibold tabular-nums ${c}`}>{reais(v)}</div>
                  </div>
                ))}
              </div>
              <Grade colunas={colunas} linhas={extrato.linhas} onAbrir={abrir} totais={{ entrada: extrato.entradas, saida: extrato.saidas, saldo: extrato.saldoFinal }} vazio="Nenhum movimento nesse período." />
            </>
          )}
        </>
      )}

      <ModalMovimento movimento={movimento} contaId={contaId} onFechar={() => setMovimento(null)} onSalvo={mudou} />
      <ModalTransferencia transferencia={transferencia} contaId={contaId} onFechar={() => setTransferencia(null)} onSalvo={mudou} />
      <PainelTitulo tituloId={tituloAberto} onFechar={() => setTituloAberto(null)} onMudou={() => mudou()} onEditar={(id) => {
          setTituloAberto(null);
          setEditandoTitulo(id);
        }}
      />
      <ModalTitulo aberto={Boolean(editandoTitulo)} tipo="PAGAR" tituloId={editandoTitulo} onFechar={() => setEditandoTitulo(null)} onSalvo={() => mudou("Título alterado.")} />
      <ModalHistorico entidade={historico?.transferenciaId ? "transferencia" : historico?.baixaId ? "baixa" : "movimento"} id={historico ? historico.transferenciaId || historico.baixaId || historico.id : null} titulo={historico?.descricao} onFechar={() => setHistorico(null)} />
    </div>
  );
}
