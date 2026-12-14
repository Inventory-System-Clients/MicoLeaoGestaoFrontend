// Contas a pagar / a receber: grade com filtros, baixa (uma ou em lote), edição, exclusão e exportação.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { pode } from "../../utils/perfis";
import {
  Atalho,
  Aviso,
  Botao,
  BotoesExportar,
  Cabecalho,
  Campo,
  Carregando,
  Entrada,
  Grade,
  NOMES_FORMA,
  SITUACAO,
  Selecao,
  colunasParaExportar,
  dataBr,
  erroApi,
  hoje,
  nomeCategoria,
  reais,
  somarDias,
  useAtalhos,
  useOpcoes,
} from "../ui";
import { ModalBaixaLote, ModalTitulo, PainelTitulo, SeletorCategoria, SeletorLoja, SeletorPessoa } from "../formularios";

const STATUS = [
  ["ABERTA", "Em aberto"],
  ["VENCIDA", "Vencidos"],
  ["PAGA", "Liquidados"],
  ["", "Todos"],
];
const CAMPOS_DATA = [
  ["vencimento", "Vencimento"],
  ["competencia", "Competência"],
  ["pagamento", "Data do pagamento"],
  ["emissao", "Emissão"],
];

// Filtros vindos do painel ("vence hoje", "próximos 7 dias"...)
const filtrosIniciais = (state) => {
  const base = { status: "ABERTA", campoData: "vencimento", inicio: "", fim: "", fornecedorId: "", categoriaId: "", lojaId: "", busca: "" };
  if (!state?.status) return base;
  const h = hoje();
  if (state.status === "HOJE") return { ...base, inicio: h, fim: h };
  if (state.status === "7") return { ...base, inicio: somarDias(h, 1), fim: somarDias(h, 7) };
  if (state.status === "30") return { ...base, inicio: somarDias(h, 8), fim: somarDias(h, 30) };
  if (state.status === "FAIXA") return { ...base, inicio: state.inicio, fim: state.fim };
  return { ...base, status: state.status };
};

export function Titulos({ tipo }) {
  const receber = tipo === "RECEBER";
  const { usuario } = useAuth();
  const { opcoes, empresaId } = useOpcoes();
  const location = useLocation();
  const [f, setF] = useState(() => filtrosIniciais(location.state));
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [sel, setSel] = useState(new Set());
  const [aberto, setAberto] = useState(null);
  const [editando, setEditando] = useState(null); // null | "novo" | id
  const [lote, setLote] = useState(null);
  const busca = useRef(null);

  useEffect(() => {
    setF(filtrosIniciais(location.state));
    setSel(new Set());
  }, [tipo, location.state]);

  const params = useMemo(() => {
    const p = { tipo, empresaId: empresaId || undefined, status: f.status || undefined, busca: f.busca || undefined };
    for (const k of ["fornecedorId", "categoriaId", "lojaId"]) if (f[k]) p[k] = f[k];
    if (f.inicio) p[`${f.campoData}De`] = f.inicio;
    if (f.fim) p[`${f.campoData}Ate`] = f.fim;
    return p;
  }, [tipo, empresaId, f]);

  const carregar = useCallback(() => {
    setErro("");
    return api
      .get("/financeiro/titulos", { params })
      .then((r) => setDados(r.data))
      .catch((e) => setErro(erroApi(e)));
  }, [params]);

  useEffect(() => {
    const t = setTimeout(carregar, f.busca ? 300 : 0);
    return () => clearTimeout(t);
  }, [carregar, f.busca]);

  const podeLancar = pode(usuario, "financeiro.lancar");
  const podeBaixar = pode(usuario, "financeiro.baixar");
  const podeExcluir = pode(usuario, "financeiro.excluir");
  const selecionados = (dados?.titulos || []).filter((t) => sel.has(t.id));
  const baixaveis = selecionados.filter((t) => t.status !== "PAGA");

  useAtalhos(
    {
      n: () => podeLancar && setEditando("novo"),
      b: () => podeBaixar && baixaveis.length && setLote(baixaveis),
      "/": () => busca.current?.focus(),
    },
    [podeLancar, podeBaixar, baixaveis.length],
  );

  const excluirSelecionados = async () => {
    const comBaixa = selecionados.filter((t) => Number(t.valorBaixado) > 0).length;
    const aviso = comBaixa ? `\n\n${comBaixa} deles têm baixas: serão estornadas e o saldo das contas volta.` : "";
    if (!window.confirm(`Excluir ${selecionados.length} título(s)?${aviso}\n\nFica na auditoria e dá para restaurar pela lixeira.`)) return;
    try {
      await api.post("/financeiro/titulos/excluir", { ids: selecionados.map((t) => t.id) });
      setOk(`${selecionados.length} título(s) excluído(s).`);
      setSel(new Set());
      carregar();
    } catch (e) {
      setErro(erroApi(e));
    }
  };

  const colunas = [
    { chave: "vencimento", rotulo: "Vencimento", tipo: "data", largura: 92 },
    {
      chave: "situacao",
      rotulo: "Situação",
      valor: (t) => SITUACAO[t.situacao]?.nome || t.situacao,
      render: (t) => <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${SITUACAO[t.situacao]?.cls || ""}`}>{SITUACAO[t.situacao]?.nome || t.situacao}</span>,
    },
    {
      chave: "descricao",
      rotulo: "Descrição",
      quebrar: true,
      valor: (t) => `${t.descricao}${t.totalParcelas > 1 ? ` (${t.numeroParcela}/${t.totalParcelas})` : ""}`,
      render: (t) => (
        <span className="block min-w-[200px]">
          {t.descricao}
          {t.totalParcelas > 1 && <span className="ml-1 text-xs text-slate-500">({t.numeroParcela}/{t.totalParcelas})</span>}
          {t.origemSistema && <span className="ml-1 rounded bg-violet-100 px-1 text-[10px] text-violet-700">sistema</span>}
          {t.compra && <span className="ml-1 rounded bg-indigo-100 px-1 text-[10px] text-indigo-700">compra</span>}
        </span>
      ),
    },
    { chave: "pessoa", rotulo: receber ? "Cliente" : "Fornecedor", valor: (t) => t.fornecedor?.nome || "" },
    { chave: "categoria", rotulo: "Categoria", valor: (t) => (t.categoria ? nomeCategoria(t.categoria) : "") },
    { chave: "loja", rotulo: "Loja", valor: (t) => t.loja?.nome || "" },
    { chave: "numeroDocumento", rotulo: "Documento" },
    { chave: "forma", rotulo: "Forma", valor: (t) => NOMES_FORMA[t.formaPagamento] || t.formaPagamento || "" },
    { chave: "dataCompetencia", rotulo: "Competência", tipo: "data" },
    { chave: "valorReal", rotulo: "Valor", tipo: "moeda" },
    { chave: "valorBaixado", rotulo: receber ? "Recebido" : "Pago", tipo: "moeda" },
    { chave: "saldo", rotulo: "Em aberto", tipo: "moeda" },
    { chave: "ultimaBaixa", rotulo: receber ? "Últ. recebimento" : "Últ. pagamento", tipo: "data" },
  ];

  const nomeStatus = STATUS.find((s) => s[0] === f.status)?.[1] || "Todos";
  const montar = () => ({
    titulo: receber ? "Contas a receber" : "Contas a pagar",
    nomeArquivo: `${receber ? "contas-a-receber" : "contas-a-pagar"}-${hoje()}`,
    paisagem: true,
    filtros: [
      `Situação: ${nomeStatus}`,
      f.inicio || f.fim ? `${CAMPOS_DATA.find((c) => c[0] === f.campoData)[1]}: ${dataBr(f.inicio) || "…"} a ${dataBr(f.fim) || "…"}` : null,
      f.busca ? `Busca: ${f.busca}` : null,
      sel.size ? `Somente os ${sel.size} selecionados` : null,
    ].filter(Boolean),
    colunas: colunasParaExportar(colunas),
    linhas: sel.size ? selecionados : dados.titulos,
    totais: sel.size
      ? {
          valorReal: selecionados.reduce((s, t) => s + Number(t.valorReal), 0),
          valorBaixado: selecionados.reduce((s, t) => s + Number(t.valorBaixado), 0),
          saldo: selecionados.reduce((s, t) => s + Number(t.saldo), 0),
        }
      : { valorReal: dados.totais.valor, valorBaixado: dados.totais.baixado, saldo: dados.totais.saldo },
  });

  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const temFiltro = f.inicio || f.fim || f.fornecedorId || f.categoriaId || f.lojaId || f.busca;

  return (
    <div>
      <Cabecalho titulo={receber ? "Contas a receber" : "Contas a pagar"} subtitulo="Duplo clique ou Enter abre o título · espaço marca · shift+clique marca um intervalo">
        {podeLancar && (
          <Botao variante="primario" onClick={() => setEditando("novo")}>
            + Novo <Atalho>N</Atalho>
          </Botao>
        )}
        {dados && <BotoesExportar montar={montar} />}
      </Cabecalho>

      <div className="mb-3 rounded-lg border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap items-end gap-2">
          <div className="flex overflow-hidden rounded-md border border-slate-300">
            {STATUS.map(([v, nome]) => (
              <button
                key={v || "todos"}
                type="button"
                onClick={() => setF((x) => ({ ...x, status: v }))}
                className={`px-3 py-1.5 text-sm ${f.status === v ? "bg-slate-900 text-white" : "bg-white text-slate-700 hover:bg-slate-50"}`}
              >
                {nome}
              </button>
            ))}
          </div>
          <Campo rotulo="Filtrar data por">
            <Selecao value={f.campoData} onChange={(e) => set("campoData")(e.target.value)} className="w-40">
              {CAMPOS_DATA.map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo rotulo="De">
            <Entrada type="date" value={f.inicio} onChange={(e) => set("inicio")(e.target.value)} className="w-36" />
          </Campo>
          <Campo rotulo="Até">
            <Entrada type="date" value={f.fim} onChange={(e) => set("fim")(e.target.value)} className="w-36" />
          </Campo>
          <Campo rotulo={receber ? "Cliente" : "Fornecedor"}>
            <SeletorPessoa value={f.fornecedorId} onChange={set("fornecedorId")} tipo={tipo} className="w-48" />
          </Campo>
          <Campo rotulo="Categoria">
            <SeletorCategoria value={f.categoriaId} onChange={set("categoriaId")} natureza={receber ? "RECEITA" : "DESPESA"} className="w-56" />
          </Campo>
          <Campo rotulo="Loja">
            <SeletorLoja value={f.lojaId} onChange={set("lojaId")} vazio="Todas" className="w-40" />
          </Campo>
          <Campo rotulo="Buscar" className="min-w-[180px] flex-1">
            <Entrada ref={busca} value={f.busca} onChange={(e) => set("busca")(e.target.value)} placeholder="Descrição, documento, nome…  ( / )" />
          </Campo>
          {temFiltro && (
            <Botao variante="fantasma" onClick={() => setF((x) => ({ ...filtrosIniciais(null), status: x.status }))}>
              Limpar filtros
            </Botao>
          )}
        </div>
      </div>

      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      <Aviso tipo="ok" onFechar={() => setOk("")}>
        {ok}
      </Aviso>

      {dados && (
        <div className="mb-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
          <span className="text-slate-500">
            {dados.totais.quantidade} título(s) · total <b className="text-slate-800">{reais(dados.totais.valor)}</b>
          </span>
          <span className="text-slate-500">
            em aberto <b className="text-slate-800">{reais(dados.totais.saldo)}</b>
          </span>
          {Number(dados.totais.vencido) > 0 && (
            <span className="text-red-700">
              vencido <b>{reais(dados.totais.vencido)}</b>
            </span>
          )}
          {sel.size > 0 && (
            <span className="ml-auto flex items-center gap-2 rounded-md bg-sky-50 px-2 py-1 text-sky-900">
              {sel.size} selecionado(s) · em aberto <b>{reais(selecionados.reduce((s, t) => s + Number(t.saldo), 0))}</b>
              {podeBaixar && baixaveis.length > 0 && (
                <Botao variante="sucesso" className="py-1" onClick={() => setLote(baixaveis)}>
                  {receber ? "Receber" : "Pagar"} selecionados <Atalho>B</Atalho>
                </Botao>
              )}
              {podeExcluir && (
                <Botao variante="perigo" className="py-1" onClick={excluirSelecionados}>
                  Excluir
                </Botao>
              )}
              <Botao variante="fantasma" className="py-1" onClick={() => setSel(new Set())}>
                Desmarcar
              </Botao>
            </span>
          )}
        </div>
      )}

      {!dados ? (
        <Carregando />
      ) : (
        <Grade
          colunas={colunas}
          linhas={dados.titulos}
          selecionaveis
          selecionados={sel}
          onSelecionar={setSel}
          onAbrir={(t) => setAberto(t.id)}
          totais={{ valorReal: dados.totais.valor, valorBaixado: dados.totais.baixado, saldo: dados.totais.saldo }}
          classeLinha={(t) => (t.situacao === "VENCIDA" ? "text-red-800" : "")}
          vazio={opcoes && !temFiltro && f.status === "ABERTA" ? `Nenhuma conta ${receber ? "a receber" : "a pagar"} em aberto.` : undefined}
        />
      )}

      <PainelTitulo tituloId={aberto} onFechar={() => setAberto(null)} onMudou={carregar} onEditar={(id) => {
          setAberto(null);
          setEditando(id);
        }} />
      <ModalTitulo
        aberto={Boolean(editando)}
        tipo={tipo}
        tituloId={editando === "novo" ? null : editando}
        onFechar={() => setEditando(null)}
        onSalvo={(msg) => {
          setEditando(null);
          setOk(typeof msg === "string" ? msg : "Salvo.");
          carregar();
        }}
      />
      <ModalBaixaLote
        titulos={lote}
        onFechar={() => setLote(null)}
        onSalvo={(msg) => {
          setLote(null);
          setSel(new Set());
          setOk(typeof msg === "string" ? msg : "Baixa registrada.");
          carregar();
        }}
      />
    </div>
  );
}
