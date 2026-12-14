// Tudo que os outros módulos do Mico Leão geram de dinheiro (receita das máquinas, gastos,
// salários, aluguéis, compras, campanhas...). Já entra sozinho na DRE e no fluxo; "trazer"
// transforma em título para controlar pagamento e conciliação (sem contar duas vezes).
import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { pode } from "../../utils/perfis";
import { Aviso, Botao, BotoesExportar, Cabecalho, Campo, Carregando, Grade, Modal, Periodo, colunasParaExportar, dataBr, erroApi, fimMes, inicioMes, nomeCategoria, reais, useOpcoes } from "../ui";
import { SeletorConta, SeletorLoja } from "../formularios";

export function Sistema() {
  const { usuario } = useAuth();
  const { opcoes, empresaId } = useOpcoes();
  const [f, setF] = useState({ inicio: inicioMes(), fim: fimMes(), lojaId: "", fonte: "", mostrarTrazidos: false });
  const [d, setD] = useState(null);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [sel, setSel] = useState(new Set());
  const [trazendo, setTrazendo] = useState(false);
  const [baixar, setBaixar] = useState(true);
  const [contaId, setContaId] = useState("");
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(() => {
    setD(null);
    return api
      .get("/financeiro/sistema", { params: { inicio: f.inicio, fim: f.fim, lojaId: f.lojaId || undefined } })
      .then((r) => setD(r.data))
      .catch((e) => setErro(erroApi(e)));
  }, [f.inicio, f.fim, f.lojaId]);
  useEffect(() => {
    carregar();
    setSel(new Set());
  }, [carregar]);

  const lojas = useMemo(() => new Map((opcoes?.lojas || []).map((l) => [l.id, l.nome])), [opcoes]);
  const linhas = useMemo(() => (d?.itens || []).filter((i) => (!f.fonte || i.fonte === f.fonte) && (f.mostrarTrazidos || !i.noFinanceiro)), [d, f.fonte, f.mostrarTrazidos]);
  const selecionados = linhas.filter((i) => sel.has(i.chave) && !i.noFinanceiro);

  const colunas = [
    { chave: "data", rotulo: "Data", tipo: "data" },
    { chave: "competencia", rotulo: "Competência", tipo: "data" },
    { chave: "fonte", rotulo: "De onde vem", valor: (i) => d.porFonte.find((p) => p.fonte === i.fonte)?.nome || i.fonte },
    {
      chave: "descricao",
      rotulo: "Descrição",
      quebrar: true,
      render: (i) => (
        <span>
          {i.descricao}
          {i.pendencia && <span className="ml-1 rounded bg-amber-100 px-1 text-[10px] text-amber-800">{i.pendencia}</span>}
          {i.noFinanceiro && <span className="ml-1 rounded bg-emerald-100 px-1 text-[10px] text-emerald-800">já no financeiro</span>}
          {!i.fonteAtiva && <span className="ml-1 rounded bg-slate-200 px-1 text-[10px] text-slate-600">fonte desligada</span>}
        </span>
      ),
      exportar: (i) => i.descricao,
    },
    { chave: "categoria", rotulo: "Categoria", valor: (i) => (i.categoria ? nomeCategoria(i.categoria) : "") },
    { chave: "loja", rotulo: "Loja", valor: (i) => lojas.get(i.lojaId) || "" },
    { chave: "situacao", rotulo: "Situação", valor: (i) => (i.soCompetencia ? "Só competência" : i.realizado ? "Realizado" : "Previsto") },
    { chave: "valor", rotulo: "Valor", tipo: "moeda", valor: (i) => (i.natureza === "RECEITA" ? Number(i.valor) : -Number(i.valor)), colorir: true },
  ];

  const total = (lista) => lista.reduce((s, i) => s + (i.natureza === "RECEITA" ? 1 : -1) * Number(i.valor), 0);
  const montar = () => ({
    titulo: "Lançamentos do sistema Mico Leão",
    nomeArquivo: `sistema-mico-leao-${f.inicio}-a-${f.fim}`,
    paisagem: true,
    abas: [
      {
        nome: "Por origem",
        titulo: "Resumo por origem",
        filtros: [`Período: ${dataBr(f.inicio)} a ${dataBr(f.fim)}`],
        colunas: [
          { label: "Origem", key: "nome" },
          { label: "Lançamentos", key: "quantidade", tipo: "numero" },
          { label: "Já no financeiro", key: "noFinanceiro", tipo: "numero" },
          { label: "Receitas", key: "receitas", tipo: "moeda" },
          { label: "Despesas", key: "despesas", tipo: "moeda" },
        ],
        linhas: d.porFonte,
      },
      { nome: "Lançamentos", titulo: "Lançamentos", filtros: [`Período: ${dataBr(f.inicio)} a ${dataBr(f.fim)}`], colunas: colunasParaExportar(colunas), linhas, totais: { valor: total(linhas) } },
    ],
  });

  const trazer = async () => {
    setSalvando(true);
    setErro("");
    try {
      const r = await api.post("/financeiro/sistema/trazer", { chaves: selecionados.map((i) => i.chave), inicio: f.inicio, fim: f.fim, baixar, contaId: contaId || null, empresaId: empresaId || null });
      setOk(`${r.data.criados} lançamento(s) trazido(s) para o financeiro.`);
      setTrazendo(false);
      carregar();
    } catch (e) {
      setErro(erroApi(e));
    } finally {
      setSalvando(false);
    }
  };

  const excluir = async () => {
    const lista = selecionados;
    if (!window.confirm(`Excluir ${lista.length} lançamento(s) do financeiro (${reais(total(lista))})?\n\nEles deixam de contar na DRE, no fluxo de caixa e nesta lista. O registro de origem (compra, gasto...) continua no Mico Leão.\n\nFica na auditoria e dá para restaurar pela lixeira.`)) return;
    setErro("");
    try {
      const r = await api.post("/financeiro/sistema/excluir", { chaves: lista.map((i) => i.chave), inicio: f.inicio, fim: f.fim });
      setOk(`${r.data.excluidos} lançamento(s) excluído(s) do financeiro. Para desfazer: Auditoria e lixeira → Lixeira.`);
      setSel(new Set());
      carregar();
    } catch (e) {
      setErro(erroApi(e));
    }
  };

  return (
    <div>
      <Cabecalho titulo="Do sistema Mico Leão" subtitulo="O que os outros módulos geram de receita e despesa. Já entra sozinho na DRE e no fluxo de caixa.">
        {selecionados.length > 0 && pode(usuario, "financeiro.lancar") && (
          <Botao variante="primario" onClick={() => setTrazendo(true)}>
            Trazer {selecionados.length} para o financeiro
          </Botao>
        )}
        {selecionados.length > 0 && pode(usuario, "financeiro.excluir") && (
          <Botao variante="perigo" onClick={excluir}>
            Excluir {selecionados.length}
          </Botao>
        )}
        {d && <BotoesExportar montar={montar} />}
      </Cabecalho>
      <div className="mb-3 flex flex-wrap items-center gap-2 fin-painel p-3">
        <Periodo inicio={f.inicio} fim={f.fim} onChange={(inicio, fim) => setF((x) => ({ ...x, inicio, fim }))} />
        <SeletorLoja value={f.lojaId} onChange={(v) => setF((x) => ({ ...x, lojaId: v }))} vazio="Todas as lojas" className="w-44" />
        <label className="flex items-center gap-1.5 text-sm text-slate-700">
          <input type="checkbox" checked={f.mostrarTrazidos} onChange={(e) => setF((x) => ({ ...x, mostrarTrazidos: e.target.checked }))} />
          Mostrar os já trazidos
        </label>
      </div>
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      <Aviso tipo="ok" onFechar={() => setOk("")}>
        {ok}
      </Aviso>
      {!d ? (
        <Carregando texto="Lendo o sistema…" />
      ) : (
        <>
          <div className="mb-3 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-5">
            {d.porFonte.map((p) => (
              <button
                key={p.fonte}
                type="button"
                onClick={() => setF((x) => ({ ...x, fonte: x.fonte === p.fonte ? "" : p.fonte }))}
                className={`rounded-lg border p-2 text-left text-xs transition ${f.fonte === p.fonte ? "border-slate-900 bg-white ring-1 ring-slate-900" : "border-slate-200 bg-white hover:border-slate-400"}`}
              >
                <div className="font-semibold text-slate-700">{p.nome}</div>
                {Number(p.receitas) > 0 && <div className="text-sm font-semibold tabular-nums text-emerald-700">+{reais(p.receitas)}</div>}
                {Number(p.despesas) > 0 && <div className="text-sm font-semibold tabular-nums text-red-700">−{reais(p.despesas)}</div>}
                <div className="text-slate-500">
                  {p.quantidade} lançamento(s){p.noFinanceiro ? ` · ${p.noFinanceiro} já no financeiro` : ""}
                </div>
              </button>
            ))}
            {d.porFonte.length === 0 && <p className="col-span-full text-sm text-slate-500">Nada gerado pelo sistema nesse período.</p>}
          </div>
          <Grade colunas={colunas} linhas={linhas} chaveLinha={(i) => i.chave} selecionaveis selecionados={sel} onSelecionar={setSel} totais={{ valor: total(linhas) }} classeLinha={(i) => (i.noFinanceiro ? "text-slate-400" : "")} />
        </>
      )}
      <Modal
        aberto={trazendo}
        titulo={`Trazer ${selecionados.length} lançamento(s) para o financeiro`}
        onFechar={() => setTrazendo(false)}
        largura="max-w-lg"
        rodape={
          <>
            <Botao onClick={() => setTrazendo(false)}>Cancelar</Botao>
            <Botao variante="primario" onClick={trazer} disabled={salvando}>
              {salvando ? "Trazendo…" : "Trazer"}
            </Botao>
          </>
        }
      >
        <p className="mb-3 text-sm text-slate-600">
          Cada um vira um título a pagar ou a receber, ligado à origem: continua contando uma vez só na DRE e no fluxo. Total: <b>{reais(total(selecionados))}</b>
        </p>
        <label className="mb-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={baixar} onChange={(e) => setBaixar(e.target.checked)} />
          Os que já aconteceram (dinheiro que entrou, gasto feito) já vêm baixados
        </label>
        {baixar && (
          <Campo rotulo="Em qual conta?" dica="Sem conta: fica baixado, mas não mexe no saldo de nenhuma conta.">
            <SeletorConta value={contaId} onChange={setContaId} />
          </Campo>
        )}
      </Modal>
    </div>
  );
}
