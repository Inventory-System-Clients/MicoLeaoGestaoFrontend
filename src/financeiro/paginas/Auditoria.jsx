// Auditoria (registro imutável de tudo que foi criado, alterado ou excluído) e lixeira.
import { useCallback, useEffect, useState } from "react";
import api from "../../services/api";
import { Aviso, Botao, BotoesExportar, Cabecalho, Carregando, Entrada, Grade, ListaHistorico, Modal, Periodo, Selecao, dataBr, dataHoraBr, erroApi, hoje, somarDias } from "../ui";

const NOMES_ENTIDADE = {
  sistema_item: "Item do sistema Mico Leão",
  extrato_item: "Item do extrato importado",
  titulo: "Título",
  baixa: "Baixa (pagamento/recebimento)",
  lote: "Baixa em lote",
  movimento: "Lançamento na conta",
  transferencia: "Transferência",
  conciliacao: "Conciliação",
  importacao: "Importação de extrato",
  conta: "Conta",
  categoria: "Categoria",
  centro_custo: "Centro de custo",
  pessoa: "Fornecedor/cliente",
  empresa: "Empresa",
  config: "Configurações",
};
const NOMES_ACAO = { CREATE: "Criou", UPDATE: "Alterou", DELETE: "Excluiu", RESTORE: "Restaurou" };
const COR_ACAO = { CREATE: "text-emerald-700", UPDATE: "text-sky-700", DELETE: "text-red-700", RESTORE: "text-violet-700" };

export function Auditoria() {
  const [aba, setAba] = useState("registro");
  const [f, setF] = useState({ de: somarDias(hoje(), -30), ate: hoje(), entidade: "", acao: "", busca: "" });
  const [eventos, setEventos] = useState(null);
  const [lixeira, setLixeira] = useState(null);
  const [aberto, setAberto] = useState(null);
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");

  const carregar = useCallback(() => {
    setErro("");
    if (aba === "registro") {
      setEventos(null);
      return api
        .get("/financeiro/auditoria", { params: Object.fromEntries(Object.entries(f).filter(([, v]) => v)) })
        .then((r) => setEventos(r.data))
        .catch((e) => setErro(erroApi(e)));
    }
    setLixeira(null);
    return api
      .get("/financeiro/lixeira")
      .then((r) => setLixeira(r.data))
      .catch((e) => setErro(erroApi(e)));
  }, [aba, f]);
  useEffect(() => {
    const t = setTimeout(carregar, f.busca ? 300 : 0);
    return () => clearTimeout(t);
  }, [carregar, f.busca]);

  const restaurar = async (e) => {
    if (!window.confirm(`Restaurar "${e.descricao}"?${e.entidade === "titulo" ? "\n\nVolta com as baixas e os lançamentos nas contas (a conciliação precisa ser refeita)." : ""}`)) return;
    try {
      await api.post(`/financeiro/lixeira/${e.id}/restaurar`);
      setOk("Restaurado.");
      carregar();
    } catch (err) {
      setErro(erroApi(err));
    }
  };

  const colunas = [
    { chave: "created_at", rotulo: "Quando", valor: (e) => e.created_at, render: (e) => dataHoraBr(e.created_at), exportar: (e) => dataHoraBr(e.created_at) },
    { chave: "usuarioNome", rotulo: "Quem", valor: (e) => e.usuarioNome || "sistema" },
    { chave: "acao", rotulo: "Ação", valor: (e) => NOMES_ACAO[e.acao] || e.acao, render: (e) => <span className={`font-medium ${COR_ACAO[e.acao] || ""}`}>{NOMES_ACAO[e.acao] || e.acao}</span> },
    { chave: "entidade", rotulo: "O quê", valor: (e) => NOMES_ENTIDADE[e.entidade] || e.entidade },
    { chave: "descricao", rotulo: "Descrição", quebrar: true },
    { chave: "campos", rotulo: "Campos alterados", valor: (e) => (e.alteracoes || []).map((a) => a.campo).join(", "), quebrar: true },
    { chave: "ip", rotulo: "IP" },
  ];
  const colLixeira = [
    { chave: "created_at", rotulo: "Excluído em", valor: (e) => e.created_at, render: (e) => dataHoraBr(e.created_at), exportar: (e) => dataHoraBr(e.created_at) },
    { chave: "usuarioNome", rotulo: "Por", valor: (e) => e.usuarioNome || "sistema" },
    { chave: "entidade", rotulo: "O quê", valor: (e) => NOMES_ENTIDADE[e.entidade] || e.entidade },
    { chave: "descricao", rotulo: "Descrição", quebrar: true },
    {
      chave: "_acao",
      rotulo: "",
      semExportar: true,
      render: (e) => (
        <Botao className="py-0.5 text-xs" onClick={() => restaurar(e)}>
          ↺ Restaurar
        </Botao>
      ),
    },
  ];

  const montar = () =>
    aba === "registro"
      ? { titulo: "Auditoria do financeiro", nomeArquivo: `auditoria-${f.de}-a-${f.ate}`, paisagem: true, filtros: [`Período: ${dataBr(f.de)} a ${dataBr(f.ate)}`], colunas: colunas.map((c) => ({ label: c.rotulo, key: c.chave, valor: c.exportar || c.valor })), linhas: eventos }
      : { titulo: "Lixeira do financeiro", nomeArquivo: `lixeira-${hoje()}`, colunas: colLixeira.filter((c) => !c.semExportar).map((c) => ({ label: c.rotulo, key: c.chave, valor: c.exportar || c.valor })), linhas: lixeira };

  return (
    <div>
      <Cabecalho titulo="Auditoria e lixeira" subtitulo="Registro que não pode ser apagado nem alterado: quem fez, quando, de onde (IP) e o antes/depois.">
        {(aba === "registro" ? eventos : lixeira) && <BotoesExportar montar={montar} />}
      </Cabecalho>
      <div className="mb-3 flex gap-1 border-b border-slate-200">
        {[
          ["registro", "Registro de alterações"],
          ["lixeira", "Lixeira"],
        ].map(([k, n]) => (
          <button key={k} type="button" onClick={() => setAba(k)} className={`-mb-px border-b-2 px-3 py-2 text-sm ${aba === k ? "border-slate-900 font-semibold" : "border-transparent text-slate-500"}`}>
            {n}
          </button>
        ))}
      </div>
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      <Aviso tipo="ok" onFechar={() => setOk("")}>
        {ok}
      </Aviso>
      {aba === "registro" ? (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2 fin-painel p-3">
            <Periodo inicio={f.de} fim={f.ate} onChange={(de, ate) => setF((x) => ({ ...x, de, ate }))} />
            <Selecao value={f.entidade} onChange={(e) => setF((x) => ({ ...x, entidade: e.target.value }))} className="w-48">
              <option value="">Tudo</option>
              {Object.entries(NOMES_ENTIDADE).map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </Selecao>
            <Selecao value={f.acao} onChange={(e) => setF((x) => ({ ...x, acao: e.target.value }))} className="w-36">
              <option value="">Todas as ações</option>
              {Object.entries(NOMES_ACAO).map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </Selecao>
            <Entrada value={f.busca} onChange={(e) => setF((x) => ({ ...x, busca: e.target.value }))} placeholder="Buscar na descrição…" className="w-56" />
          </div>
          {!eventos ? <Carregando /> : <Grade colunas={colunas} linhas={eventos} onAbrir={setAberto} />}
        </>
      ) : !lixeira ? (
        <Carregando />
      ) : (
        <>
          <p className="mb-2 text-sm text-slate-500">Tudo que foi excluído e ainda não voltou. Título restaurado volta com as baixas e os lançamentos nas contas.</p>
          <Grade colunas={colLixeira} linhas={lixeira} onAbrir={setAberto} vazio="Lixeira vazia." />
        </>
      )}
      <Modal aberto={Boolean(aberto)} titulo="Detalhe do registro" onFechar={() => setAberto(null)} largura="max-w-3xl">
        {aberto && (
          <div className="space-y-3">
            <ListaHistorico eventos={[aberto]} />
            <details>
              <summary className="cursor-pointer text-xs text-slate-500">Ver registro completo (antes / depois)</summary>
              <div className="mt-2 grid gap-2 md:grid-cols-2">
                {["antes", "depois"].map((k) => (
                  <div key={k}>
                    <div className="mb-1 text-xs font-semibold uppercase text-slate-500">{k}</div>
                    <pre className="max-h-80 overflow-auto rounded bg-slate-900 p-2 text-[11px] text-slate-100">{aberto[k] ? JSON.stringify(aberto[k], null, 2) : "—"}</pre>
                  </div>
                ))}
              </div>
            </details>
          </div>
        )}
      </Modal>
    </div>
  );
}
