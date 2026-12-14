// Razão de movimentos: tudo o que entrou e saiu das contas no período, com filtros.
import { useEffect, useMemo, useState } from "react";
import api from "../../services/api";
import { Aviso, BotoesExportar, Cabecalho, Carregando, Entrada, Grade, Periodo, Selecao, colunasParaExportar, dataBr, erroApi, fimMes, inicioMes, nomeCategoria, reais } from "../ui";
import { PainelTitulo, SeletorConta } from "../formularios";

const NOMES_ORIGEM = { BAIXA: "Pagamento/recebimento", TRANSFERENCIA: "Transferência", AVULSO: "Lançamento avulso", EXTRATO: "Lançado do extrato" };

export function Movimentos() {
  const [f, setF] = useState({ inicio: inicioMes(), fim: fimMes(), contaId: "", tipo: "", conciliado: "", busca: "", origem: "" });
  const [d, setD] = useState(null);
  const [erro, setErro] = useState("");
  const [tituloAberto, setTituloAberto] = useState(null);
  const [recarga, setRecarga] = useState(0);

  useEffect(() => {
    setD(null);
    const p = { inicio: f.inicio, fim: f.fim, contaId: f.contaId, tipo: f.tipo, conciliado: f.conciliado };
    api
      .get("/financeiro/relatorios/movimentos", { params: Object.fromEntries(Object.entries(p).filter(([, v]) => v)) })
      .then((r) => setD(r.data))
      .catch((e) => setErro(erroApi(e)));
    // busca e origem filtram na tela
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.inicio, f.fim, f.contaId, f.tipo, f.conciliado, recarga]);

  const linhas = useMemo(() => {
    const b = f.busca.trim().toLowerCase();
    return (d?.movimentos || []).filter((m) => (!f.origem || m.origem === f.origem) && (!b || `${m.descricao || ""} ${m.documento || ""} ${m.categoria?.nome || ""}`.toLowerCase().includes(b)));
  }, [d, f.busca, f.origem]);

  const colunas = [
    { chave: "data", rotulo: "Data", tipo: "data" },
    { chave: "conta", rotulo: "Conta", valor: (m) => m.conta?.nome || "" },
    { chave: "descricao", rotulo: "Descrição", quebrar: true },
    { chave: "origem", rotulo: "Origem", valor: (m) => NOMES_ORIGEM[m.origem] || m.origem },
    { chave: "categoria", rotulo: "Categoria", valor: (m) => (m.categoria ? nomeCategoria(m.categoria) : "") },
    { chave: "loja", rotulo: "Loja", valor: (m) => m.loja?.nome || "" },
    { chave: "entrada", rotulo: "Entrada", tipo: "moeda", valor: (m) => (m.tipo === "CREDITO" ? Number(m.valor) : null), render: (m) => (m.tipo === "CREDITO" ? <span className="text-emerald-700">{reais(m.valor)}</span> : "") },
    { chave: "saida", rotulo: "Saída", tipo: "moeda", valor: (m) => (m.tipo === "DEBITO" ? Number(m.valor) : null), render: (m) => (m.tipo === "DEBITO" ? <span className="text-red-700">{reais(m.valor)}</span> : "") },
    { chave: "conciliado", rotulo: "Conciliado", valor: (m) => (m.conciliado ? "sim" : "não") },
    { chave: "usuario", rotulo: "Lançado por", valor: (m) => m.usuario?.nome || "" },
  ];
  const entradas = linhas.filter((m) => m.tipo === "CREDITO").reduce((s, m) => s + Number(m.valor), 0);
  const saidas = linhas.filter((m) => m.tipo === "DEBITO").reduce((s, m) => s + Number(m.valor), 0);
  const montar = () => ({
    titulo: "Razão de movimentos",
    nomeArquivo: `razao-${f.inicio}-a-${f.fim}`,
    paisagem: true,
    filtros: [`Período: ${dataBr(f.inicio)} a ${dataBr(f.fim)}`, `Entradas ${reais(entradas)} · saídas ${reais(saidas)} · líquido ${reais(entradas - saidas)}`],
    colunas: colunasParaExportar(colunas),
    linhas,
    totais: { entrada: entradas, saida: saidas },
  });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));

  return (
    <div>
      <Cabecalho titulo="Razão de movimentos" subtitulo="Tudo que passou pelas contas · duplo clique num pagamento abre o título">
        {d && <BotoesExportar montar={montar} />}
      </Cabecalho>
      <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-3">
        <Periodo inicio={f.inicio} fim={f.fim} onChange={(inicio, fim) => setF((x) => ({ ...x, inicio, fim }))} />
        <SeletorConta value={f.contaId} onChange={set("contaId")} vazio="Todas as contas" className="w-44" />
        <Selecao value={f.tipo} onChange={(e) => set("tipo")(e.target.value)} className="w-32">
          <option value="">Entradas e saídas</option>
          <option value="CREDITO">Só entradas</option>
          <option value="DEBITO">Só saídas</option>
        </Selecao>
        <Selecao value={f.origem} onChange={(e) => set("origem")(e.target.value)} className="w-44">
          <option value="">Todas as origens</option>
          {Object.entries(NOMES_ORIGEM).map(([k, n]) => (
            <option key={k} value={k}>
              {n}
            </option>
          ))}
        </Selecao>
        <Selecao value={f.conciliado} onChange={(e) => set("conciliado")(e.target.value)} className="w-36">
          <option value="">Conciliados ou não</option>
          <option value="1">Conciliados</option>
          <option value="0">Não conciliados</option>
        </Selecao>
        <Entrada value={f.busca} onChange={(e) => set("busca")(e.target.value)} placeholder="Buscar…" className="w-48" />
      </div>
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      {!d ? (
        <Carregando />
      ) : (
        <>
          <div className="mb-2 flex gap-5 text-sm text-slate-600">
            <span>
              Entradas <b className="text-emerald-700">{reais(entradas)}</b>
            </span>
            <span>
              Saídas <b className="text-red-700">{reais(saidas)}</b>
            </span>
            <span>
              Líquido <b>{reais(entradas - saidas)}</b>
            </span>
          </div>
          <Grade colunas={colunas} linhas={linhas} onAbrir={(m) => m.baixa && setTituloAberto(m.baixa.contaPagarId)} totais={{ entrada: entradas, saida: saidas }} />
        </>
      )}
      <PainelTitulo tituloId={tituloAberto} onFechar={() => setTituloAberto(null)} onMudou={() => setRecarga((n) => n + 1)} onEditar={() => setTituloAberto(null)} />
    </div>
  );
}
