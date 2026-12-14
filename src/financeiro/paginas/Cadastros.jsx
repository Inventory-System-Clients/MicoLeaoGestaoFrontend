// Cadastros do financeiro: contas, plano de contas, centros de custo, empresas,
// fornecedores/clientes e configurações (inclui o que vem do sistema Mico Leão).
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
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
  Grade,
  Modal,
  ModalHistorico,
  NOMES_GRUPO_DRE,
  NOMES_TIPO_CONTA,
  Selecao,
  colunasParaExportar,
  erroApi,
  hoje,
  inputCls,
  useOpcoes,
} from "../ui";

const NOMES_NATUREZA = { RECEITA: "Receita", DESPESA: "Despesa", TRANSFERENCIA: "Transferência" };
const NOMES_CADASTRO = { FORNECEDOR: "Fornecedor", CLIENTE: "Cliente", AMBOS: "Fornecedor e cliente" };

function CampoForm({ c, valor, mudar }) {
  if (c.tipo === "dinheiro") return <EntradaDinheiro value={valor} onChange={mudar} />;
  if (c.tipo === "data") return <Entrada type="date" value={valor || ""} onChange={(e) => mudar(e.target.value)} />;
  if (c.tipo === "check")
    return (
      <label className="flex items-center gap-2 py-1.5 text-sm text-slate-700">
        <input type="checkbox" checked={Boolean(valor)} onChange={(e) => mudar(e.target.checked)} /> {c.texto || "Sim"}
      </label>
    );
  if (c.tipo === "cor") return <input type="color" value={valor || "#64748b"} onChange={(e) => mudar(e.target.value)} className="h-9 w-16 rounded border border-slate-300" />;
  if (c.tipo === "area") return <textarea value={valor || ""} onChange={(e) => mudar(e.target.value)} rows={2} className={inputCls} />;
  if (c.tipo === "select")
    return (
      <Selecao value={valor ?? ""} onChange={(e) => mudar(e.target.value)}>
        {c.vazio !== false && <option value="">{c.vazio || "—"}</option>}
        {c.opcoes.map(([v, n, extra]) => (
          <option key={v} value={v} {...(extra || {})}>
            {n}
          </option>
        ))}
      </Selecao>
    );
  return <Entrada value={valor ?? ""} onChange={(e) => mudar(e.target.value)} />;
}

function CadastroGenerico({ endpoint, entidade, titulo, colunas, campos, novo, ordenar, ajuda, nomeArquivo }) {
  const { recarregar } = useOpcoes();
  const [lista, setLista] = useState(null);
  const [editando, setEditando] = useState(null);
  const [f, setF] = useState({});
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const [historico, setHistorico] = useState(null);
  const [mostrarInativos, setMostrarInativos] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(
    () =>
      api
        .get(`/financeiro/${endpoint}`)
        .then((r) => setLista(ordenar ? [...r.data].sort(ordenar) : r.data))
        .catch((e) => setErro(erroApi(e))),
    [endpoint, ordenar],
  );
  useEffect(() => {
    carregar();
  }, [carregar]);

  const abrir = (reg) => {
    setErro("");
    setEditando(reg || "novo");
    setF(reg ? Object.fromEntries(campos.map((c) => [c.k, reg[c.k] ?? (c.tipo === "check" ? false : "")])) : { ...novo() });
  };
  const salvar = async () => {
    setSalvando(true);
    setErro("");
    try {
      if (editando === "novo") await api.post(`/financeiro/${endpoint}`, f);
      else await api.put(`/financeiro/${endpoint}/${editando.id}`, f);
      setOk("Salvo.");
      setEditando(null);
      carregar();
      recarregar();
    } catch (e) {
      setErro(erroApi(e));
    } finally {
      setSalvando(false);
    }
  };
  const excluir = async () => {
    if (!window.confirm("Excluir? Fica na auditoria e dá para restaurar pela lixeira.")) return;
    try {
      await api.delete(`/financeiro/${endpoint}/${editando.id}`);
      setOk("Excluído.");
      setEditando(null);
      carregar();
      recarregar();
    } catch (e) {
      setErro(erroApi(e));
    }
  };

  const visiveis = (lista || []).filter((r) => mostrarInativos || r.ativo !== false);
  const colunasComAcao = [
    ...colunas,
    { chave: "ativo", rotulo: "Ativo", valor: (r) => (r.ativo === false ? "não" : "sim"), render: (r) => (r.ativo === false ? <span className="text-slate-400">inativo</span> : <span className="text-emerald-600">✔</span>), alinhar: "text-center" },
    {
      chave: "_acoes",
      rotulo: "",
      semExportar: true,
      render: (r) => (
        <span className="flex justify-end gap-1">
          <button type="button" className="rounded px-1.5 text-xs text-slate-600 hover:bg-slate-100" onClick={() => abrir(r)}>
            editar
          </button>
          <button type="button" className="rounded px-1.5 text-xs text-slate-500 hover:bg-slate-100" onClick={() => setHistorico(r)} title="Histórico de alterações">
            ⏱
          </button>
        </span>
      ),
    },
  ];
  const montar = () => ({ titulo, nomeArquivo: `${nomeArquivo}-${hoje()}`, colunas: colunasParaExportar(colunasComAcao), linhas: visiveis });

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        {ajuda ? <p className="text-sm text-slate-500">{ajuda}</p> : <span />}
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-sm text-slate-600">
            <input type="checkbox" checked={mostrarInativos} onChange={(e) => setMostrarInativos(e.target.checked)} /> Mostrar inativos
          </label>
          {lista && <BotoesExportar montar={montar} />}
          <Botao variante="primario" onClick={() => abrir(null)}>
            + Novo
          </Botao>
        </div>
      </div>
      <Aviso onFechar={() => setErro("")}>{!editando && erro}</Aviso>
      <Aviso tipo="ok" onFechar={() => setOk("")}>
        {ok}
      </Aviso>
      {!lista ? <Carregando /> : <Grade colunas={colunasComAcao} linhas={visiveis} onAbrir={abrir} classeLinha={(r) => (r.ativo === false ? "text-slate-400" : "")} />}
      <Modal
        aberto={Boolean(editando)}
        titulo={editando === "novo" ? `Novo · ${titulo}` : `Editar · ${titulo}`}
        onFechar={() => setEditando(null)}
        rodape={
          <>
            {editando && editando !== "novo" && (
              <Botao variante="perigo" className="mr-auto" onClick={excluir}>
                Excluir
              </Botao>
            )}
            <Botao onClick={() => setEditando(null)}>Cancelar</Botao>
            <Botao variante="primario" onClick={salvar} disabled={salvando}>
              {salvando ? "Salvando…" : "Salvar"}
            </Botao>
          </>
        }
      >
        <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
        <div className="grid grid-cols-2 gap-3">
          {campos
            .filter((c) => !c.mostrar || c.mostrar(f))
            .map((c) => (
              <Campo key={c.k} rotulo={c.rotulo} dica={c.dica} className={c.largo ? "col-span-2" : ""}>
                <CampoForm c={c} valor={f[c.k]} mudar={(v) => setF((x) => ({ ...x, [c.k]: v }))} />
              </Campo>
            ))}
        </div>
      </Modal>
      <ModalHistorico entidade={entidade} id={historico?.id} titulo={historico?.nome || historico?.nomeFantasia} onFechar={() => setHistorico(null)} />
    </div>
  );
}

function Configuracoes() {
  const { opcoes, recarregar } = useOpcoes();
  const [c, setC] = useState(() => ({ diaVencimentoFixos: 10, diaPagamentoSalario: 5, incluirSistemaNaDre: true, fontes: {}, contaPadraoPagamento: "", contaPadraoRecebimento: "", ...(opcoes?.config || {}) }));
  const [erro, setErro] = useState("");
  const [ok, setOk] = useState("");
  const salvar = async () => {
    setErro("");
    try {
      await api.put("/financeiro/config", c);
      setOk("Configurações salvas.");
      recarregar();
    } catch (e) {
      setErro(erroApi(e));
    }
  };
  const contas = (opcoes?.contas || []).filter((x) => x.ativo);
  return (
    <div className="max-w-3xl space-y-4">
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      <Aviso tipo="ok" onFechar={() => setOk("")}>
        {ok}
      </Aviso>
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-800">Contas padrão</h3>
        <div className="grid grid-cols-2 gap-3">
          <Campo rotulo="Pagamentos saem de" dica="Usada quando alguém marca uma conta como paga fora do financeiro (tela antiga, agenda do dia).">
            <Selecao value={c.contaPadraoPagamento || ""} onChange={(e) => setC({ ...c, contaPadraoPagamento: e.target.value })}>
              <option value="">— nenhuma (baixa sem conta) —</option>
              {contas.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nome}
                </option>
              ))}
            </Selecao>
          </Campo>
          <Campo rotulo="Recebimentos entram em">
            <Selecao value={c.contaPadraoRecebimento || ""} onChange={(e) => setC({ ...c, contaPadraoRecebimento: e.target.value })}>
              <option value="">— nenhuma —</option>
              {contas.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nome}
                </option>
              ))}
            </Selecao>
          </Campo>
        </div>
      </section>
      <section className="rounded-lg border border-slate-200 bg-white p-4">
        <h3 className="mb-1 text-sm font-semibold text-slate-800">O que vem do sistema Mico Leão</h3>
        <p className="mb-3 text-xs text-slate-500">Ligado = entra na DRE e no fluxo de caixa automaticamente. Desligue o que vocês preferirem lançar à mão no financeiro (para não contar duas vezes).</p>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {Object.entries(opcoes?.fontes || {}).map(([k, v]) => (
            <label key={k} className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={c.fontes?.[k] !== false} onChange={(e) => setC({ ...c, fontes: { ...(c.fontes || {}), [k]: e.target.checked } })} />
              {v.nome}
            </label>
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-3 text-sm text-slate-700">
          <input type="checkbox" checked={c.incluirSistemaNaDre !== false} onChange={(e) => setC({ ...c, incluirSistemaNaDre: e.target.checked })} />
          A DRE já abre incluindo o que vem do sistema
        </label>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Campo rotulo="Dia de vencimento dos gastos fixos (aluguel…)" dica="Para prever no fluxo de caixa.">
            <Entrada type="number" min={1} max={31} value={c.diaVencimentoFixos ?? 10} onChange={(e) => setC({ ...c, diaVencimentoFixos: Number(e.target.value) })} />
          </Campo>
          <Campo rotulo="Dia do pagamento do salário (mês seguinte)">
            <Entrada type="number" min={1} max={31} value={c.diaPagamentoSalario ?? 5} onChange={(e) => setC({ ...c, diaPagamentoSalario: Number(e.target.value) })} />
          </Campo>
        </div>
      </section>
      <Botao variante="primario" onClick={salvar}>
        Salvar configurações
      </Botao>
    </div>
  );
}

const ABAS = [
  ["contas", "Contas e caixas"],
  ["categorias", "Plano de contas"],
  ["centros", "Centros de custo"],
  ["pessoas", "Fornecedores e clientes"],
  ["empresas", "Empresas (CNPJ)"],
  ["config", "Configurações"],
];

export function Cadastros() {
  const location = useLocation();
  const { opcoes } = useOpcoes();
  const [aba, setAba] = useState(location.state?.aba || "contas");
  const empresas = (opcoes?.empresas || []).map((e) => [e.id, e.nomeFantasia]);
  const lojas = (opcoes?.lojas || []).filter((l) => l.ativo).map((l) => [l.id, l.nome]);
  const nomeEmpresa = useMemo(() => new Map(empresas), [empresas]);
  const cats = opcoes?.categorias || [];
  const porCodigo = (a, b) => String(a.codigo).localeCompare(String(b.codigo), "pt-BR", { numeric: true });
  const ordemNome = (a, b) => String(a.nome).localeCompare(String(b.nome), "pt-BR");

  return (
    <div>
      <Cabecalho titulo="Cadastros" />
      <div className="mb-3 flex flex-wrap gap-1 border-b border-slate-200">
        {ABAS.map(([k, n]) => (
          <button key={k} type="button" onClick={() => setAba(k)} className={`-mb-px border-b-2 px-3 py-2 text-sm ${aba === k ? "border-slate-900 font-semibold text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            {n}
          </button>
        ))}
      </div>

      {aba === "contas" && (
        <CadastroGenerico
          key="contas"
          endpoint="contas"
          entidade="conta"
          titulo="Contas e caixas"
          nomeArquivo="contas"
          ajuda="Bancos, caixa/cofre, maquininhas e cartões. O saldo parte do saldo inicial na data informada."
          ordenar={ordemNome}
          novo={() => ({ empresaId: empresas[0]?.[0] || "", nome: "", tipo: "CORRENTE", saldoInicial: 0, dataSaldoInicial: hoje(), ativo: true, cor: "#0f766e" })}
          colunas={[
            { chave: "nome", rotulo: "Nome", render: (r) => <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: r.cor || "#64748b" }} />{r.nome}</span>, exportar: (r) => r.nome },
            { chave: "tipo", rotulo: "Tipo", valor: (r) => NOMES_TIPO_CONTA[r.tipo] || r.tipo },
            { chave: "banco", rotulo: "Banco", valor: (r) => [r.bancoCodigo, r.bancoNome].filter(Boolean).join(" ") },
            { chave: "agcc", rotulo: "Agência / conta", valor: (r) => [r.agencia, r.conta].filter(Boolean).join(" / ") },
            { chave: "empresa", rotulo: "Empresa", valor: (r) => nomeEmpresa.get(r.empresaId) || "" },
            { chave: "saldoInicial", rotulo: "Saldo inicial", tipo: "moeda" },
            { chave: "dataSaldoInicial", rotulo: "Em", tipo: "data" },
            { chave: "saldo", rotulo: "Saldo hoje", tipo: "moeda", colorir: true },
          ]}
          campos={[
            { k: "nome", rotulo: "Nome", largo: true },
            { k: "tipo", rotulo: "Tipo", tipo: "select", vazio: false, opcoes: Object.entries(NOMES_TIPO_CONTA) },
            { k: "empresaId", rotulo: "Empresa", tipo: "select", opcoes: empresas },
            { k: "bancoCodigo", rotulo: "Código do banco", dica: "Ex.: 341 (Itaú), 001 (BB), 260 (Nubank)" },
            { k: "bancoNome", rotulo: "Nome do banco" },
            { k: "agencia", rotulo: "Agência" },
            { k: "conta", rotulo: "Conta" },
            { k: "saldoInicial", rotulo: "Saldo inicial", tipo: "dinheiro" },
            { k: "dataSaldoInicial", rotulo: "Data do saldo inicial", tipo: "data" },
            { k: "limite", rotulo: "Limite (cheque especial / cartão)", tipo: "dinheiro" },
            { k: "lojaId", rotulo: "Loja (se for o caixa de uma loja)", tipo: "select", opcoes: lojas },
            { k: "cor", rotulo: "Cor", tipo: "cor" },
            { k: "ativo", rotulo: "Situação", tipo: "check", texto: "Ativa" },
            { k: "observacao", rotulo: "Observação", tipo: "area", largo: true },
          ]}
        />
      )}

      {aba === "categorias" && (
        <CadastroGenerico
          key="categorias"
          endpoint="categorias"
          entidade="categoria"
          titulo="Plano de contas"
          nomeArquivo="plano-de-contas"
          ajuda="Grupo (sintética) só agrupa; lançamento vai nas analíticas. O grupo da DRE define em que linha a categoria aparece."
          ordenar={porCodigo}
          novo={() => ({ codigo: "", nome: "", natureza: "DESPESA", tipoNivel: "ANALITICA", parentId: "", grupoDre: "", ativo: true })}
          colunas={[
            { chave: "codigo", rotulo: "Código", largura: 80 },
            {
              chave: "nome",
              rotulo: "Nome",
              render: (r) => (
                <span style={{ paddingLeft: (String(r.codigo).split(".").length - 1) * 16 }} className={r.tipoNivel === "SINTETICA" ? "font-semibold" : ""}>
                  {r.nome}
                  {r.chaveSistema && <span className="ml-1 rounded bg-violet-100 px-1 text-[10px] text-violet-700">usada pelo sistema</span>}
                </span>
              ),
              exportar: (r) => r.nome,
            },
            { chave: "natureza", rotulo: "Natureza", valor: (r) => NOMES_NATUREZA[r.natureza] || r.natureza },
            { chave: "tipoNivel", rotulo: "Tipo", valor: (r) => (r.tipoNivel === "SINTETICA" ? "Grupo" : "Lançável") },
            { chave: "grupoDre", rotulo: "Linha da DRE", valor: (r) => NOMES_GRUPO_DRE[r.grupoDre] || "" },
          ]}
          campos={[
            { k: "codigo", rotulo: "Código", dica: "Ex.: 6.10" },
            { k: "nome", rotulo: "Nome" },
            { k: "parentId", rotulo: "Dentro do grupo", tipo: "select", vazio: "— nível principal —", opcoes: cats.filter((c) => c.tipoNivel === "SINTETICA").map((c) => [c.id, `${c.codigo} · ${c.nome}`]), largo: true },
            { k: "natureza", rotulo: "Natureza", tipo: "select", vazio: false, opcoes: Object.entries(NOMES_NATUREZA) },
            { k: "tipoNivel", rotulo: "Tipo", tipo: "select", vazio: false, opcoes: [["ANALITICA", "Lançável (analítica)"], ["SINTETICA", "Grupo (sintética)"]] },
            { k: "grupoDre", rotulo: "Linha da DRE", tipo: "select", vazio: "— fora da DRE (só caixa) —", opcoes: Object.entries(NOMES_GRUPO_DRE), largo: true },
            { k: "ativo", rotulo: "Situação", tipo: "check", texto: "Ativa" },
          ]}
        />
      )}

      {aba === "centros" && (
        <CadastroGenerico
          key="centros"
          endpoint="centros-custo"
          entidade="centro_custo"
          titulo="Centros de custo"
          nomeArquivo="centros-de-custo"
          ajuda="Opcional: para separar custos por área (ex.: Operação, Administrativo, Expansão). Lojas já são separadas pelo campo Loja."
          ordenar={ordemNome}
          novo={() => ({ codigo: "", nome: "", empresaId: "", ativo: true })}
          colunas={[
            { chave: "codigo", rotulo: "Código" },
            { chave: "nome", rotulo: "Nome" },
            { chave: "empresa", rotulo: "Empresa", valor: (r) => nomeEmpresa.get(r.empresaId) || "Todas" },
          ]}
          campos={[
            { k: "codigo", rotulo: "Código" },
            { k: "nome", rotulo: "Nome" },
            { k: "empresaId", rotulo: "Empresa", tipo: "select", vazio: "Todas", opcoes: empresas },
            { k: "ativo", rotulo: "Situação", tipo: "check", texto: "Ativo" },
          ]}
        />
      )}

      {aba === "pessoas" && (
        <CadastroGenerico
          key="pessoas"
          endpoint="pessoas"
          entidade="pessoa"
          titulo="Fornecedores e clientes"
          nomeArquivo="fornecedores-e-clientes"
          ajuda="Mesmo cadastro de fornecedores do Mico Leão (compras), agora com documento, Pix e dados bancários."
          ordenar={ordemNome}
          novo={() => ({ nome: "", tipoCadastro: "FORNECEDOR", ativo: true })}
          colunas={[
            { chave: "nome", rotulo: "Nome" },
            { chave: "tipoCadastro", rotulo: "Tipo", valor: (r) => NOMES_CADASTRO[r.tipoCadastro || "FORNECEDOR"] },
            { chave: "documento", rotulo: "CPF / CNPJ" },
            { chave: "chavePix", rotulo: "Chave Pix" },
            { chave: "contato", rotulo: "Contato" },
            { chave: "telefoneWhatsapp", rotulo: "WhatsApp" },
            { chave: "cidade", rotulo: "Cidade" },
          ]}
          campos={[
            { k: "nome", rotulo: "Nome / razão social", largo: true },
            { k: "tipoCadastro", rotulo: "Tipo", tipo: "select", vazio: false, opcoes: Object.entries(NOMES_CADASTRO) },
            { k: "documento", rotulo: "CPF / CNPJ" },
            { k: "email", rotulo: "E-mail" },
            { k: "chavePix", rotulo: "Chave Pix" },
            { k: "dadosBancarios", rotulo: "Dados bancários", tipo: "area", largo: true },
            { k: "contato", rotulo: "Contato" },
            { k: "telefoneWhatsapp", rotulo: "WhatsApp" },
            { k: "cidade", rotulo: "Cidade" },
            { k: "ativo", rotulo: "Situação", tipo: "check", texto: "Ativo" },
            { k: "observacoes", rotulo: "Observações", tipo: "area", largo: true },
          ]}
        />
      )}

      {aba === "empresas" && (
        <CadastroGenerico
          key="empresas"
          endpoint="empresas"
          entidade="empresa"
          titulo="Empresas"
          nomeArquivo="empresas"
          ajuda="Com mais de uma empresa, aparece no topo a escolha entre uma empresa ou o consolidado."
          ordenar={(a, b) => String(a.nomeFantasia).localeCompare(String(b.nomeFantasia), "pt-BR")}
          novo={() => ({ nomeFantasia: "", razaoSocial: "", cnpj: "", ativo: true })}
          colunas={[
            { chave: "nomeFantasia", rotulo: "Nome fantasia" },
            { chave: "razaoSocial", rotulo: "Razão social" },
            { chave: "cnpj", rotulo: "CNPJ" },
          ]}
          campos={[
            { k: "nomeFantasia", rotulo: "Nome fantasia", largo: true },
            { k: "razaoSocial", rotulo: "Razão social", largo: true },
            { k: "cnpj", rotulo: "CNPJ" },
            { k: "ativo", rotulo: "Situação", tipo: "check", texto: "Ativa" },
          ]}
        />
      )}

      {aba === "config" && <Configuracoes />}
    </div>
  );
}
