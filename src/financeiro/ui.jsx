// Peças de tela do módulo Financeiro (grade densa, modal, campos, exportar).
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import api from "../services/api";
import { exportarExcel, exportarPdf } from "../utils/exportar";

// ---------------------------------------------------------------- formatação

export const reais = (v) =>
  v === null || v === undefined || v === ""
    ? "—"
    : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const dataBr = (d) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "—");
export const dataHoraBr = (d) => (d ? new Date(d).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");
export const mesBr = (m) => {
  if (!m || !/^\d{4}-\d{2}$/.test(m)) return m;
  const nomes = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
  return `${nomes[Number(m.slice(5)) - 1]}/${m.slice(2, 4)}`;
};
export const hoje = () => {
  const d = new Date(Date.now() - 3 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
};
export const somarDias = (dia, n) => {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const inicioMes = (dia = hoje()) => `${dia.slice(0, 7)}-01`;
export const fimMes = (dia = hoje()) => {
  const [a, m] = dia.split("-").map(Number);
  return new Date(Date.UTC(a, m, 0)).toISOString().slice(0, 10);
};
export const erroApi = (e, padrao = "Algo deu errado.") => e?.response?.data?.error || e?.message || padrao;
export const corValor = (v) => (Number(v) < 0 ? "text-red-600" : Number(v) > 0 ? "text-emerald-700" : "text-slate-500");

export const NOMES_FORMA = {
  PIX: "Pix",
  BOLETO: "Boleto",
  TED: "TED/DOC",
  DINHEIRO: "Dinheiro",
  CARTAO_DEBITO: "Cartão de débito",
  CARTAO_CREDITO: "Cartão de crédito",
  DEBITO_AUTOMATICO: "Débito automático",
  CHEQUE: "Cheque",
  OUTRO: "Outro",
};
export const NOMES_TIPO_CONTA = {
  CORRENTE: "Conta corrente",
  POUPANCA: "Poupança",
  CAIXA: "Caixa / cofre",
  APLICACAO: "Aplicação",
  ADQUIRENTE: "Maquininha / adquirente",
  CARTAO_CREDITO: "Cartão de crédito",
  OUTRA: "Outra",
};
export const NOMES_GRUPO_DRE = {
  RECEITA_BRUTA: "Receita bruta",
  DEDUCOES: "Deduções da receita",
  CUSTOS: "Custos (CMV)",
  DESPESAS_PESSOAL: "Despesas com pessoal",
  DESPESAS_OCUPACAO: "Ocupação das lojas",
  DESPESAS_OPERACIONAIS: "Despesas operacionais",
  DESPESAS_ADMINISTRATIVAS: "Despesas administrativas",
  RECEITAS_FINANCEIRAS: "Receitas financeiras",
  DESPESAS_FINANCEIRAS: "Despesas financeiras",
  IMPOSTOS_LUCRO: "IRPJ e CSLL",
  INVESTIMENTOS: "Investimentos",
  NAO_OPERACIONAL: "Não operacional",
};
export const SITUACAO = {
  PENDENTE: { nome: "Em aberto", cls: "bg-sky-100 text-sky-800" },
  PARCIAL: { nome: "Parcial", cls: "bg-amber-100 text-amber-800" },
  PAGA: { nome: "Liquidado", cls: "bg-emerald-100 text-emerald-800" },
  VENCIDA: { nome: "Vencido", cls: "bg-red-100 text-red-800" },
  VENCE_HOJE: { nome: "Vence hoje", cls: "bg-orange-100 text-orange-800" },
};

// ---------------------------------------------------------------- opções (cadastros)

const OpcoesContexto = createContext(null);

export function OpcoesProvider({ children }) {
  const [opcoes, setOpcoes] = useState(null);
  const [erro, setErro] = useState("");
  const recarregar = useCallback(
    () =>
      api
        .get("/financeiro/opcoes")
        .then((r) => {
          setOpcoes(r.data);
          setErro("");
        })
        .catch((e) => setErro(erroApi(e, "Não foi possível carregar os cadastros do financeiro."))),
    [],
  );
  useEffect(() => {
    recarregar();
  }, [recarregar]);
  const [empresaId, setEmpresaId] = useState(() => localStorage.getItem("fin_empresa") || "");
  const trocarEmpresa = (id) => {
    setEmpresaId(id);
    localStorage.setItem("fin_empresa", id);
  };
  return <OpcoesContexto.Provider value={{ opcoes, erro, recarregar, empresaId, trocarEmpresa }}>{children}</OpcoesContexto.Provider>;
}

export const useOpcoes = () => useContext(OpcoesContexto);

// Nome com código: "6.03 · Gastos variáveis das lojas"
export const nomeCategoria = (c) => (c ? `${c.codigo} · ${c.nome}` : "—");

// ---------------------------------------------------------------- UI básica

export function Botao({ variante = "secundario", className = "", children, ...props }) {
  const estilos = {
    primario: "fin-gradiente text-white shadow-sm shadow-orange-500/30 hover:brightness-110",
    secundario: "bg-white text-slate-800 border border-slate-200 shadow-sm hover:border-orange-300 hover:text-orange-700",
    perigo: "bg-red-600 text-white hover:bg-red-700",
    sucesso: "bg-emerald-600 text-white hover:bg-emerald-700",
    fantasma: "text-slate-600 hover:bg-slate-100",
  };
  return (
    <button
      type="button"
      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${estilos[variante]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Atalho({ children }) {
  return <kbd className="ml-1 rounded border border-current/30 px-1 text-[10px] font-normal opacity-70">{children}</kbd>;
}

export function Campo({ rotulo, children, className = "", dica }) {
  return (
    <label className={`block text-xs font-medium text-slate-600 ${className}`}>
      <span className="mb-1 block">{rotulo}</span>
      {children}
      {dica && <span className="mt-0.5 block text-[11px] font-normal text-slate-400">{dica}</span>}
    </label>
  );
}

export const inputCls =
  "w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 transition hover:border-slate-300 focus:border-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-500/15";

// Largura própria (w-36, w-48...) substitui o w-full padrão
const comLargura = (extra = "") => (/(^|\s)w-/.test(extra) ? `${inputCls.replace("w-full ", "")} ${extra}` : `${inputCls} ${extra}`);

export function Entrada(props) {
  return <input {...props} className={comLargura(props.className)} />;
}

export function Selecao({ children, ...props }) {
  return (
    <select {...props} className={comLargura(props.className)}>
      {children}
    </select>
  );
}

// Campo de dinheiro: aceita "1.234,56" ou "1234.56"
export function EntradaDinheiro({ value, onChange, ...props }) {
  const [texto, setTexto] = useState(value === null || value === undefined || value === "" ? "" : Number(value).toFixed(2).replace(".", ","));
  const ultimo = useRef(value);
  useEffect(() => {
    if (value !== ultimo.current) {
      ultimo.current = value;
      setTexto(value === null || value === undefined || value === "" ? "" : Number(value).toFixed(2).replace(".", ","));
    }
  }, [value]);
  const converter = (t) => {
    const limpo = String(t).replace(/[^\d,.-]/g, "");
    const n = limpo.includes(",") ? Number(limpo.replace(/\./g, "").replace(",", ".")) : Number(limpo);
    return Number.isFinite(n) ? n : "";
  };
  return (
    <input
      {...props}
      inputMode="decimal"
      value={texto}
      onChange={(e) => {
        setTexto(e.target.value);
        const n = e.target.value === "" ? "" : converter(e.target.value);
        ultimo.current = n;
        onChange(n);
      }}
      onBlur={() => texto !== "" && setTexto(Number(converter(texto) || 0).toFixed(2).replace(".", ","))}
      className={`${comLargura(props.className)} text-right tabular-nums`}
    />
  );
}

export function Modal({ aberto, titulo, onFechar, children, largura = "max-w-2xl", rodape }) {
  useEffect(() => {
    if (!aberto) return undefined;
    const tecla = (e) => e.key === "Escape" && onFechar?.();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aberto, onFechar]);
  if (!aberto) return null;
  return (
    <div data-modal-aberto className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/60 p-4 pt-10 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onFechar?.()}>
      <div className={`w-full ${largura} overflow-hidden rounded-2xl bg-white shadow-2xl`}>
        <div className="fin-gradiente h-1" />
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <h2 className="text-base font-bold text-slate-900">{titulo}</h2>
          <button type="button" onClick={onFechar} className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Fechar">
            ✕
          </button>
        </div>
        <div className="max-h-[75vh] overflow-y-auto px-5 py-4">{children}</div>
        {rodape && <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">{rodape}</div>}
      </div>
    </div>
  );
}

export function Aviso({ tipo = "erro", children, onFechar }) {
  if (!children) return null;
  const cls = {
    erro: "border-red-200 bg-red-50 text-red-800",
    ok: "border-emerald-200 bg-emerald-50 text-emerald-800",
    info: "border-sky-200 bg-sky-50 text-sky-800",
    alerta: "border-amber-200 bg-amber-50 text-amber-900",
  }[tipo];
  return (
    <div className={`mb-3 flex items-start justify-between gap-3 rounded-xl border px-3 py-2 text-sm ${cls}`}>
      <div>{children}</div>
      {onFechar && (
        <button type="button" onClick={onFechar} className="opacity-60 hover:opacity-100">
          ✕
        </button>
      )}
    </div>
  );
}

export function Cartao({ titulo, valor, detalhe, cor = "text-slate-900", onClick, icone }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className="fin-painel group relative overflow-hidden p-4 text-left transition enabled:hover:-translate-y-0.5 enabled:hover:shadow-lg disabled:cursor-default"
    >
      <span className="fin-gradiente absolute inset-x-0 top-0 h-1 opacity-80 transition group-hover:opacity-100" />
      <div className="flex items-start justify-between gap-2">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{titulo}</div>
        {icone && <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-base">{icone}</span>}
      </div>
      <div className={`mt-1 text-2xl font-bold tabular-nums tracking-tight ${cor}`}>{valor}</div>
      {detalhe && <div className="mt-0.5 text-xs text-slate-500">{detalhe}</div>}
    </button>
  );
}

export function Cabecalho({ titulo, subtitulo, children }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-extrabold tracking-tight text-slate-900">
          <span className="fin-gradiente h-6 w-1.5 rounded-full" />
          {titulo}
        </h1>
        {subtitulo && <p className="mt-0.5 pl-3.5 text-sm text-slate-500">{subtitulo}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

export function Carregando({ texto = "Carregando..." }) {
  return <div className="py-10 text-center text-sm text-slate-500">{texto}</div>;
}

// Período com atalhos (mês atual, anterior, ano...)
export function Periodo({ inicio, fim, onChange }) {
  const h = hoje();
  const mesPassado = somarDias(inicioMes(h), -1);
  const atalhos = [
    ["Hoje", h, h],
    ["Este mês", inicioMes(h), fimMes(h)],
    ["Mês passado", inicioMes(mesPassado), fimMes(mesPassado)],
    ["Próx. 30 dias", h, somarDias(h, 30)],
    ["Este ano", `${h.slice(0, 4)}-01-01`, `${h.slice(0, 4)}-12-31`],
  ];
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Entrada type="date" value={inicio} onChange={(e) => onChange(e.target.value, fim)} className="w-36" />
      <span className="text-xs text-slate-400">a</span>
      <Entrada type="date" value={fim} onChange={(e) => onChange(inicio, e.target.value)} className="w-36" />
      <Selecao
        value=""
        onChange={(e) => {
          const a = atalhos[Number(e.target.value)];
          if (a) onChange(a[1], a[2]);
        }}
        className="w-32"
      >
        <option value="">Atalhos…</option>
        {atalhos.map((a, i) => (
          <option key={a[0]} value={i}>
            {a[0]}
          </option>
        ))}
      </Selecao>
    </div>
  );
}

// ---------------------------------------------------------------- exportar

/**
 * Botões Excel / PDF. `montar()` devolve { titulo, subtitulo, filtros, colunas, linhas, totais, abas }.
 */
export function BotoesExportar({ montar, desabilitado }) {
  const [ocupado, setOcupado] = useState("");
  const rodar = async (tipo) => {
    setOcupado(tipo);
    try {
      const dados = await montar();
      if (tipo === "excel") await exportarExcel(dados);
      else await exportarPdf(dados);
    } catch (e) {
      alert(`Não foi possível exportar: ${e.message}`);
    } finally {
      setOcupado("");
    }
  };
  useEffect(() => {
    const tecla = (e) => {
      if (e.target.closest("input, textarea, select") || e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector("[data-modal-aberto]")) return;
      if (e.key === "e" || e.key === "E") rodar("excel");
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });
  return (
    <div className="flex gap-1">
      <Botao onClick={() => rodar("excel")} disabled={desabilitado || Boolean(ocupado)} title="Exportar para Excel (tecla E)">
        {ocupado === "excel" ? "Gerando…" : "⬇ Excel"}
      </Botao>
      <Botao onClick={() => rodar("pdf")} disabled={desabilitado || Boolean(ocupado)} title="Exportar para PDF">
        {ocupado === "pdf" ? "Gerando…" : "⬇ PDF"}
      </Botao>
    </div>
  );
}

// ---------------------------------------------------------------- grade

/**
 * Grade densa: ordena pelo cabeçalho, seleciona linhas (checkbox, shift),
 * mostra totais e navega com ↑/↓ + Enter.
 * colunas: [{ chave, rotulo, tipo: moeda|data|texto|numero, valor(l), render(l), largura, alinhar, total }]
 */
export function Grade({ colunas, linhas, chaveLinha = (l) => l.id, selecionaveis, selecionados, onSelecionar, onAbrir, totais, vazio = "Nada encontrado com esses filtros.", classeLinha, altura = "max-h-[calc(100vh-290px)]" }) {
  const [ordem, setOrdem] = useState(null);
  const [foco, setFoco] = useState(-1);
  const ultimoClique = useRef(null);
  const corpo = useRef(null);

  const ordenadas = useMemo(() => {
    if (!ordem) return linhas;
    const col = colunas.find((c) => c.chave === ordem.chave);
    if (!col) return linhas;
    const val = (l) => (col.valor ? col.valor(l) : l[col.chave]);
    return [...linhas].sort((a, b) => {
      const va = val(a);
      const vb = val(b);
      let r;
      if (col.tipo === "moeda" || col.tipo === "numero") r = Number(va || 0) - Number(vb || 0);
      else r = String(va ?? "").localeCompare(String(vb ?? ""), "pt-BR", { numeric: true });
      return ordem.dir === "asc" ? r : -r;
    });
  }, [linhas, ordem, colunas]);

  const sel = selecionados || new Set();
  const todosMarcados = ordenadas.length > 0 && ordenadas.every((l) => sel.has(chaveLinha(l)));

  const alternar = (l, indice, shift) => {
    const novo = new Set(sel);
    const k = chaveLinha(l);
    if (shift && ultimoClique.current !== null) {
      const [a, b] = [ultimoClique.current, indice].sort((x, y) => x - y);
      const marcar = !sel.has(k);
      for (let i = a; i <= b; i++) {
        const kk = chaveLinha(ordenadas[i]);
        if (marcar) novo.add(kk);
        else novo.delete(kk);
      }
    } else if (novo.has(k)) novo.delete(k);
    else novo.add(k);
    ultimoClique.current = indice;
    onSelecionar?.(novo);
  };

  const teclas = (e) => {
    if (!ordenadas.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFoco((f) => Math.min(ordenadas.length - 1, f + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFoco((f) => Math.max(0, f - 1));
    } else if (e.key === "Enter" && foco >= 0) {
      onAbrir?.(ordenadas[foco]);
    } else if (e.key === " " && foco >= 0 && selecionaveis) {
      e.preventDefault();
      alternar(ordenadas[foco], foco, false);
    }
  };

  useEffect(() => {
    if (foco < 0 || !corpo.current) return;
    corpo.current.querySelector(`[data-linha="${foco}"]`)?.scrollIntoView({ block: "nearest" });
  }, [foco]);

  const celula = (c, l) => {
    if (c.render) return c.render(l);
    const v = c.valor ? c.valor(l) : l[c.chave];
    if (c.tipo === "moeda") return <span className={c.colorir ? corValor(v) : ""}>{reais(v)}</span>;
    if (c.tipo === "data") return dataBr(v);
    if (c.tipo === "numero") return v === null || v === undefined ? "—" : Number(v).toLocaleString("pt-BR");
    return v ?? "—";
  };
  const alinhar = (c) => c.alinhar || (c.tipo === "moeda" || c.tipo === "numero" ? "text-right" : "text-left");

  return (
    <div className="overflow-hidden fin-painel">
      <div ref={corpo} tabIndex={0} onKeyDown={teclas} className={`overflow-auto outline-none ${altura}`}>
        <table className="w-full border-collapse text-[13px]">
          <thead className="sticky top-0 z-10 bg-slate-100 text-[11px] uppercase tracking-wide text-slate-600">
            <tr>
              {selecionaveis && (
                <th className="w-8 border-b border-slate-200 px-2 py-2">
                  <input
                    type="checkbox"
                    checked={todosMarcados}
                    onChange={() => onSelecionar?.(todosMarcados ? new Set() : new Set(ordenadas.map(chaveLinha)))}
                    aria-label="Marcar todos"
                  />
                </th>
              )}
              {colunas.map((c) => (
                <th
                  key={c.chave}
                  onClick={() => setOrdem((o) => (o?.chave === c.chave ? { chave: c.chave, dir: o.dir === "asc" ? "desc" : "asc" } : { chave: c.chave, dir: "asc" }))}
                  className={`cursor-pointer select-none whitespace-nowrap border-b border-slate-200 px-2 py-2 font-semibold hover:bg-slate-200 ${alinhar(c)}`}
                  style={c.largura ? { width: c.largura } : undefined}
                >
                  {c.rotulo}
                  {ordem?.chave === c.chave && <span className="ml-1">{ordem.dir === "asc" ? "▲" : "▼"}</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ordenadas.length === 0 && (
              <tr>
                <td colSpan={colunas.length + (selecionaveis ? 1 : 0)} className="px-3 py-10 text-center text-sm text-slate-500">
                  {vazio}
                </td>
              </tr>
            )}
            {ordenadas.map((l, i) => {
              const k = chaveLinha(l);
              const marcado = sel.has(k);
              return (
                <tr
                  key={k}
                  data-linha={i}
                  onClick={() => setFoco(i)}
                  onDoubleClick={() => onAbrir?.(l)}
                  className={`border-b border-slate-100 ${marcado ? "bg-sky-50" : i === foco ? "bg-amber-50" : "hover:bg-slate-50"} ${onAbrir ? "cursor-pointer" : ""} ${classeLinha?.(l) || ""}`}
                >
                  {selecionaveis && (
                    <td className="px-2 py-1.5" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" checked={marcado} onChange={(e) => alternar(l, i, e.nativeEvent.shiftKey)} aria-label="Marcar linha" />
                    </td>
                  )}
                  {colunas.map((c) => (
                    <td key={c.chave} className={`whitespace-nowrap px-2 py-1.5 tabular-nums ${alinhar(c)} ${c.quebrar ? "whitespace-normal" : ""}`}>
                      {celula(c, l)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
          {totais && ordenadas.length > 0 && (
            <tfoot className="sticky bottom-0 bg-slate-100 font-semibold text-slate-800">
              <tr>
                {selecionaveis && <td className="px-2 py-2" />}
                {colunas.map((c, i) => (
                  <td key={c.chave} className={`whitespace-nowrap px-2 py-2 tabular-nums ${alinhar(c)}`}>
                    {totais[c.chave] !== undefined ? (c.tipo === "moeda" ? reais(totais[c.chave]) : totais[c.chave]) : i === 0 ? `${ordenadas.length} linha(s)` : ""}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

// Colunas da grade -> colunas da exportação
export const colunasParaExportar = (colunas) =>
  colunas
    .filter((c) => !c.semExportar)
    .map((c) => ({ label: c.rotulo, key: c.chave, tipo: c.tipo === "moeda" ? "moeda" : c.tipo === "data" ? "data" : c.tipo === "numero" ? "numero" : "texto", valor: c.exportar || c.valor }));

// Teclas de atalho da tela (ignora quando está digitando)
export function useAtalhos(mapa, deps = []) {
  useEffect(() => {
    const tecla = (e) => {
      if (e.target.closest?.("input, textarea, select, [contenteditable]") && e.key !== "Escape") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (document.querySelector("[data-modal-aberto]")) return;
      const fn = mapa[e.key] || mapa[e.key.toLowerCase()];
      if (fn) {
        e.preventDefault();
        fn(e);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

// ---------------------------------------------------------------- histórico

const NOMES_ACAO = { CREATE: "Criou", UPDATE: "Alterou", DELETE: "Excluiu", RESTORE: "Restaurou" };
const NOMES_CAMPO = {
  valor: "Valor",
  vencimento: "Vencimento",
  descricao: "Descrição",
  status: "Situação",
  dataCompetencia: "Competência",
  dataEmissao: "Emissão",
  categoriaId: "Categoria",
  fornecedorId: "Fornecedor/cliente",
  lojaId: "Loja",
  valorBaixado: "Valor baixado",
  dataPagamento: "Data do pagamento",
  valorPrincipal: "Principal",
  contaId: "Conta",
  juros: "Juros",
  multa: "Multa",
  desconto: "Desconto",
  taxas: "Taxas",
  valorLiquido: "Valor líquido",
  formaPagamento: "Forma de pagamento",
  observacao: "Observação",
  numeroDocumento: "Nº documento",
  nome: "Nome",
  saldoInicial: "Saldo inicial",
  data: "Data",
};

export function ListaHistorico({ eventos }) {
  if (!eventos?.length) return <p className="text-sm text-slate-500">Sem alterações registradas.</p>;
  return (
    <ol className="space-y-2">
      {eventos.map((e) => (
        <li key={e.id} className="rounded-md border border-slate-200 p-2 text-sm">
          <div className="flex flex-wrap justify-between gap-2">
            <span className="font-medium text-slate-800">
              {NOMES_ACAO[e.acao] || e.acao} · {e.usuarioNome || "sistema"}
            </span>
            <span className="text-xs text-slate-500">
              {dataHoraBr(e.created_at)}
              {e.ip ? ` · IP ${e.ip}` : ""}
            </span>
          </div>
          {e.descricao && <div className="text-xs text-slate-600">{e.descricao}</div>}
          {e.alteracoes?.length > 0 && (
            <table className="mt-1 w-full text-xs">
              <tbody>
                {e.alteracoes.map((a) => (
                  <tr key={a.campo} className="border-t border-slate-100">
                    <td className="py-0.5 pr-2 text-slate-500">{NOMES_CAMPO[a.campo] || a.campo}</td>
                    <td className="py-0.5 pr-2 text-red-700 line-through">{String(a.antes ?? "—")}</td>
                    <td className="py-0.5 text-emerald-700">{String(a.depois ?? "—")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </li>
      ))}
    </ol>
  );
}

export function ModalHistorico({ entidade, id, titulo, onFechar }) {
  const [eventos, setEventos] = useState(null);
  useEffect(() => {
    if (!id) return;
    api.get(`/financeiro/historico/${entidade}/${id}`).then((r) => setEventos(r.data)).catch(() => setEventos([]));
  }, [entidade, id]);
  return (
    <Modal aberto={Boolean(id)} titulo={`Histórico de alterações${titulo ? ` · ${titulo}` : ""}`} onFechar={onFechar}>
      {eventos ? <ListaHistorico eventos={eventos} /> : <Carregando />}
    </Modal>
  );
}
