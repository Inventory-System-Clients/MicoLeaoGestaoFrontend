// Formulários do financeiro: título (lançar/editar), baixa, baixa em lote
// e o detalhe do título (baixas, rateio e histórico).
import { useEffect, useMemo, useState } from "react";
import api from "../services/api";
import { useAuth } from "../contexts/AuthContext";
import { pode } from "../utils/perfis";
import {
  Aviso,
  Botao,
  Campo,
  Carregando,
  Entrada,
  EntradaDinheiro,
  ListaHistorico,
  Modal,
  NOMES_FORMA,
  SITUACAO,
  Selecao,
  dataBr,
  erroApi,
  hoje,
  nomeCategoria,
  reais,
  useOpcoes,
} from "./ui";

const arred = (n) => Math.round(Number(n || 0) * 100) / 100;

export function SeletorCategoria({ value, onChange, natureza, permitirVazio = true, ...props }) {
  const { opcoes } = useOpcoes();
  const lista = (opcoes?.categorias || []).filter((c) => c.ativo || c.id === value);
  const visiveis = natureza ? lista.filter((c) => c.natureza === natureza || c.natureza === "TRANSFERENCIA") : lista;
  return (
    <Selecao value={value || ""} onChange={(e) => onChange(e.target.value)} {...props}>
      {permitirVazio && <option value="">— sem categoria —</option>}
      {visiveis.map((c) => (
        <option key={c.id} value={c.id} disabled={c.tipoNivel === "SINTETICA"} style={c.tipoNivel === "SINTETICA" ? { fontWeight: 700 } : undefined}>
          {"  ".repeat(c.codigo.split(".").length - 1)}
          {nomeCategoria(c)}
        </option>
      ))}
    </Selecao>
  );
}

export function SeletorConta({ value, onChange, vazio = "— sem conta —", ...props }) {
  const { opcoes } = useOpcoes();
  return (
    <Selecao value={value || ""} onChange={(e) => onChange(e.target.value)} {...props}>
      <option value="">{vazio}</option>
      {(opcoes?.contas || [])
        .filter((c) => c.ativo || c.id === value)
        .map((c) => (
          <option key={c.id} value={c.id}>
            {c.nome}
          </option>
        ))}
    </Selecao>
  );
}

export function SeletorLoja({ value, onChange, vazio = "— nenhuma —", ...props }) {
  const { opcoes } = useOpcoes();
  return (
    <Selecao value={value || ""} onChange={(e) => onChange(e.target.value)} {...props}>
      <option value="">{vazio}</option>
      {(opcoes?.lojas || [])
        .filter((l) => l.ativo || l.id === value)
        .map((l) => (
          <option key={l.id} value={l.id}>
            {l.nome}
          </option>
        ))}
    </Selecao>
  );
}

export function SeletorPessoa({ value, onChange, tipo, ...props }) {
  const { opcoes } = useOpcoes();
  const quer = tipo === "RECEBER" ? ["CLIENTE", "AMBOS"] : ["FORNECEDOR", "AMBOS"];
  const lista = (opcoes?.pessoas || []).filter((p) => (p.ativo && quer.includes(p.tipoCadastro || "FORNECEDOR")) || p.id === value);
  return (
    <Selecao value={value || ""} onChange={(e) => onChange(e.target.value)} {...props}>
      <option value="">— {tipo === "RECEBER" ? "cliente" : "fornecedor"} —</option>
      {lista.map((p) => (
        <option key={p.id} value={p.id}>
          {p.nome}
          {p.documento ? ` · ${p.documento}` : ""}
        </option>
      ))}
    </Selecao>
  );
}

// ---------------------------------------------------------------- título

const vazio = (tipo) => ({
  tipo,
  descricao: "",
  fornecedorId: "",
  valor: "",
  vencimento: hoje(),
  dataEmissao: hoje(),
  dataCompetencia: hoje(),
  numeroDocumento: "",
  formaPagamento: "PIX",
  categoriaId: "",
  centroCustoId: "",
  lojaId: "",
  contaPrevistaId: "",
  empresaId: "",
  codigoBarras: "",
  observacao: "",
  modo: "UNICO",
  quantidade: 2,
  intervaloMeses: 1,
  rateios: [],
});

export function ModalTitulo({ aberto, tipo, tituloId, onFechar, onSalvo }) {
  const { opcoes, empresaId } = useOpcoes();
  const [f, setF] = useState(vazio(tipo));
  const [carregando, setCarregando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [baixarAgora, setBaixarAgora] = useState(false);
  const [baixa, setBaixa] = useState({ contaId: "", dataPagamento: hoje() });
  const [ratear, setRatear] = useState(false);
  const [aplicarNasProximas, setAplicarNasProximas] = useState(false);
  const [original, setOriginal] = useState(null);

  useEffect(() => {
    if (!aberto) return;
    setErro("");
    setBaixarAgora(false);
    setAplicarNasProximas(false);
    if (!tituloId) {
      const novo = vazio(tipo);
      novo.empresaId = empresaId || opcoes?.empresas?.[0]?.id || "";
      setF(novo);
      setRatear(false);
      setOriginal(null);
      setBaixa({ contaId: (tipo === "RECEBER" ? opcoes?.config?.contaPadraoRecebimento : opcoes?.config?.contaPadraoPagamento) || "", dataPagamento: hoje() });
      return;
    }
    setCarregando(true);
    api
      .get(`/financeiro/titulos/${tituloId}`)
      .then(({ data }) => {
        setOriginal(data);
        setF({
          ...vazio(data.tipo),
          ...Object.fromEntries(Object.keys(vazio(data.tipo)).map((k) => [k, data[k] ?? vazio(data.tipo)[k]])),
          valor: data.valorReal,
          rateios: (data.rateios || []).map((r) => ({ categoriaId: r.categoriaId || "", lojaId: r.lojaId || "", centroCustoId: r.centroCustoId || "", valor: Number(r.valor), percentual: Number(r.percentual) })),
        });
        setRatear((data.rateios || []).length > 0);
      })
      .catch((e) => setErro(erroApi(e)))
      .finally(() => setCarregando(false));
  }, [aberto, tituloId, tipo, empresaId, opcoes]);

  const mudar = (campo) => (v) => setF((x) => ({ ...x, [campo]: v?.target ? v.target.value : v }));
  const somaRateio = arred(f.rateios.reduce((s, r) => s + Number(r.valor || 0), 0));
  const natureza = f.tipo === "RECEBER" ? "RECEITA" : "DESPESA";

  const salvar = async () => {
    setErro("");
    if (ratear && f.rateios.length && Math.abs(somaRateio - Number(f.valor)) > 0.01) {
      setErro(`O rateio soma ${reais(somaRateio)} e o título vale ${reais(f.valor)}.`);
      return;
    }
    setSalvando(true);
    try {
      const corpo = { ...f, rateios: ratear ? f.rateios : [] };
      if (tituloId) {
        await api.put(`/financeiro/titulos/${tituloId}`, { ...corpo, aplicarNasProximas });
      } else {
        await api.post("/financeiro/titulos", { ...corpo, baixarAgora: baixarAgora ? { ...baixa, contaId: baixa.contaId || null } : undefined });
      }
      onSalvo?.();
      onFechar();
    } catch (e) {
      setErro(erroApi(e));
    } finally {
      setSalvando(false);
    }
  };

  // Ctrl+Enter salva
  useEffect(() => {
    if (!aberto) return undefined;
    const tecla = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") salvar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  const parcelasPreview = useMemo(() => {
    if (f.modo === "UNICO" || !f.valor) return null;
    const n = Math.max(1, Number(f.quantidade) || 1);
    const v = f.modo === "PARCELADO" ? Number(f.valor) / n : Number(f.valor);
    return `${n}× de ${reais(v)} (total ${reais(f.modo === "PARCELADO" ? f.valor : v * n)})`;
  }, [f.modo, f.quantidade, f.valor]);

  const titulo = tituloId ? `Editar ${f.tipo === "RECEBER" ? "conta a receber" : "conta a pagar"}` : `Nova ${tipo === "RECEBER" ? "conta a receber" : "conta a pagar"}`;
  return (
    <Modal
      aberto={aberto}
      titulo={titulo}
      onFechar={onFechar}
      largura="max-w-4xl"
      rodape={
        <>
          <span className="mr-auto self-center text-xs text-slate-400">Ctrl+Enter salva · Esc fecha</span>
          <Botao onClick={onFechar}>Cancelar</Botao>
          <Botao variante="primario" onClick={salvar} disabled={salvando || carregando}>
            {salvando ? "Salvando…" : "Salvar"}
          </Botao>
        </>
      }
    >
      {carregando ? (
        <Carregando />
      ) : (
        <div className="space-y-4">
          <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
          {original?.status === "PAGA" && (
            <Aviso tipo="alerta">
              Este título já está liquidado. Se mudar o valor, a situação é recalculada (pode virar parcial). Para mudar data, conta ou valor pago, edite a baixa.
            </Aviso>
          )}
          {original?.origemSistema && <Aviso tipo="info">Veio do sistema Mico Leão ({original.observacao?.replace("Trazido do sistema ", "")}).</Aviso>}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            <Campo rotulo="Tipo">
              <Selecao value={f.tipo} onChange={mudar("tipo")} disabled={Boolean(original?.baixas?.length)}>
                <option value="PAGAR">A pagar (saída)</option>
                <option value="RECEBER">A receber (entrada)</option>
              </Selecao>
            </Campo>
            <Campo rotulo="Descrição *" className="md:col-span-3">
              <Entrada value={f.descricao} onChange={mudar("descricao")} autoFocus placeholder="Ex.: Aluguel Shopping Centro dez/26" />
            </Campo>
            <Campo rotulo={f.tipo === "RECEBER" ? "Cliente" : "Fornecedor"} className="md:col-span-2">
              <SeletorPessoa value={f.fornecedorId} onChange={mudar("fornecedorId")} tipo={f.tipo} />
            </Campo>
            <Campo rotulo="Valor (R$) *">
              <EntradaDinheiro value={f.valor} onChange={mudar("valor")} />
            </Campo>
            <Campo rotulo="Nº documento / NF">
              <Entrada value={f.numeroDocumento || ""} onChange={mudar("numeroDocumento")} />
            </Campo>
            <Campo rotulo="Emissão">
              <Entrada type="date" value={f.dataEmissao || ""} onChange={mudar("dataEmissao")} />
            </Campo>
            <Campo rotulo="Competência" dica="Mês em que entra na DRE">
              <Entrada type="date" value={f.dataCompetencia || ""} onChange={mudar("dataCompetencia")} />
            </Campo>
            <Campo rotulo="Vencimento *">
              <Entrada type="date" value={f.vencimento || ""} onChange={mudar("vencimento")} />
            </Campo>
            <Campo rotulo="Forma de pagamento">
              <Selecao value={f.formaPagamento || ""} onChange={mudar("formaPagamento")}>
                {(opcoes?.formasPagamento || []).map((fp) => (
                  <option key={fp} value={fp}>
                    {NOMES_FORMA[fp] || fp}
                  </option>
                ))}
              </Selecao>
            </Campo>
            {!ratear && (
              <>
                <Campo rotulo="Categoria (plano de contas)" className="md:col-span-2">
                  <SeletorCategoria value={f.categoriaId} onChange={mudar("categoriaId")} natureza={natureza} />
                </Campo>
                <Campo rotulo="Loja">
                  <SeletorLoja value={f.lojaId} onChange={mudar("lojaId")} />
                </Campo>
                <Campo rotulo="Centro de custo">
                  <Selecao value={f.centroCustoId || ""} onChange={mudar("centroCustoId")}>
                    <option value="">— nenhum —</option>
                    {(opcoes?.centros || []).filter((c) => c.ativo || c.id === f.centroCustoId).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.codigo ? `${c.codigo} · ` : ""}
                        {c.nome}
                      </option>
                    ))}
                  </Selecao>
                </Campo>
              </>
            )}
            <Campo rotulo="Conta prevista">
              <SeletorConta value={f.contaPrevistaId} onChange={mudar("contaPrevistaId")} vazio="— qualquer —" />
            </Campo>
            {(opcoes?.empresas || []).length > 1 && (
              <Campo rotulo="Empresa">
                <Selecao value={f.empresaId || ""} onChange={mudar("empresaId")}>
                  <option value="">—</option>
                  {opcoes.empresas.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nomeFantasia}
                    </option>
                  ))}
                </Selecao>
              </Campo>
            )}
            <Campo rotulo="Código de barras / linha digitável" className="md:col-span-2">
              <Entrada value={f.codigoBarras || ""} onChange={mudar("codigoBarras")} />
            </Campo>
            <Campo rotulo="Observação" className="md:col-span-4">
              <textarea value={f.observacao || ""} onChange={mudar("observacao")} rows={2} className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" />
            </Campo>
          </div>

          <div className="rounded-md border border-slate-200 p-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={ratear} onChange={(e) => {
                setRatear(e.target.checked);
                if (e.target.checked && !f.rateios.length) setF((x) => ({ ...x, rateios: [{ categoriaId: x.categoriaId, lojaId: x.lojaId, centroCustoId: x.centroCustoId, valor: x.valor, percentual: 100 }] }));
              }} />
              Ratear entre categorias, lojas ou centros de custo
            </label>
            {ratear && (
              <div className="mt-2 space-y-2">
                {f.rateios.map((r, i) => (
                  <div key={i} className="grid grid-cols-12 items-end gap-2">
                    <Campo rotulo="Categoria" className="col-span-4">
                      <SeletorCategoria value={r.categoriaId} natureza={natureza} onChange={(v) => setF((x) => ({ ...x, rateios: x.rateios.map((y, j) => (j === i ? { ...y, categoriaId: v } : y)) }))} />
                    </Campo>
                    <Campo rotulo="Loja" className="col-span-3">
                      <SeletorLoja value={r.lojaId} onChange={(v) => setF((x) => ({ ...x, rateios: x.rateios.map((y, j) => (j === i ? { ...y, lojaId: v } : y)) }))} />
                    </Campo>
                    <Campo rotulo="%" className="col-span-2">
                      <Entrada
                        type="number"
                        step="0.01"
                        value={r.percentual ?? ""}
                        onChange={(e) => {
                          const p = e.target.value;
                          setF((x) => ({ ...x, rateios: x.rateios.map((y, j) => (j === i ? { ...y, percentual: p, valor: arred((Number(x.valor) * Number(p)) / 100) } : y)) }));
                        }}
                      />
                    </Campo>
                    <Campo rotulo="Valor" className="col-span-2">
                      <EntradaDinheiro
                        value={r.valor}
                        onChange={(v) => setF((x) => ({ ...x, rateios: x.rateios.map((y, j) => (j === i ? { ...y, valor: v, percentual: x.valor ? arred((Number(v) / Number(x.valor)) * 100) : 0 } : y)) }))}
                      />
                    </Campo>
                    <Botao variante="fantasma" className="col-span-1" onClick={() => setF((x) => ({ ...x, rateios: x.rateios.filter((_, j) => j !== i) }))}>
                      ✕
                    </Botao>
                  </div>
                ))}
                <div className="flex items-center justify-between">
                  <Botao onClick={() => setF((x) => ({ ...x, rateios: [...x.rateios, { categoriaId: "", lojaId: "", centroCustoId: "", valor: arred(Number(x.valor) - somaRateio), percentual: x.valor ? arred(((Number(x.valor) - somaRateio) / Number(x.valor)) * 100) : 0 }] }))}>
                    + Linha
                  </Botao>
                  <span className={`text-sm tabular-nums ${Math.abs(somaRateio - Number(f.valor || 0)) > 0.01 ? "text-red-600" : "text-emerald-700"}`}>
                    Rateado {reais(somaRateio)} de {reais(f.valor || 0)}
                  </span>
                </div>
              </div>
            )}
          </div>

          {!tituloId && (
            <div className="grid grid-cols-1 gap-3 rounded-md border border-slate-200 p-3 md:grid-cols-4">
              <Campo rotulo="Repetição">
                <Selecao value={f.modo} onChange={mudar("modo")}>
                  <option value="UNICO">Uma vez</option>
                  <option value="PARCELADO">Parcelado (divide o valor)</option>
                  <option value="RECORRENTE">Recorrente (repete o valor)</option>
                </Selecao>
              </Campo>
              {f.modo !== "UNICO" && (
                <>
                  <Campo rotulo="Quantidade">
                    <Entrada type="number" min={1} max={120} value={f.quantidade} onChange={mudar("quantidade")} />
                  </Campo>
                  <Campo rotulo="A cada (meses)">
                    <Entrada type="number" min={1} max={12} value={f.intervaloMeses} onChange={mudar("intervaloMeses")} />
                  </Campo>
                  <div className="self-end pb-2 text-sm text-slate-600">{parcelasPreview}</div>
                </>
              )}
              {f.modo === "UNICO" && (
                <div className="md:col-span-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={baixarAgora} onChange={(e) => setBaixarAgora(e.target.checked)} />
                    Já {f.tipo === "RECEBER" ? "recebido" : "pago"} (lançar com baixa)
                  </label>
                  {baixarAgora && (
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <Campo rotulo="Conta">
                        <SeletorConta value={baixa.contaId} onChange={(v) => setBaixa((b) => ({ ...b, contaId: v }))} />
                      </Campo>
                      <Campo rotulo="Data">
                        <Entrada type="date" value={baixa.dataPagamento} onChange={(e) => setBaixa((b) => ({ ...b, dataPagamento: e.target.value }))} />
                      </Campo>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {tituloId && original?.recorrenciaId && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={aplicarNasProximas} onChange={(e) => setAplicarNasProximas(e.target.checked)} />
              Aplicar fornecedor, categoria, loja e forma de pagamento nas próximas parcelas em aberto
            </label>
          )}
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- baixa

export function ModalBaixa({ titulo, baixaExistente, onFechar, onSalvo }) {
  const { opcoes } = useOpcoes();
  const aberto = Boolean(titulo);
  const receber = titulo?.tipo === "RECEBER";
  const [f, setF] = useState({});
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!titulo) return;
    setErro("");
    if (baixaExistente) {
      setF({
        dataPagamento: baixaExistente.dataPagamento,
        contaId: baixaExistente.contaId || "",
        valorPrincipal: Number(baixaExistente.valorPrincipal),
        juros: Number(baixaExistente.juros),
        multa: Number(baixaExistente.multa),
        desconto: Number(baixaExistente.desconto),
        taxas: Number(baixaExistente.taxas),
        formaPagamento: baixaExistente.formaPagamento || titulo.formaPagamento,
        observacao: baixaExistente.observacao || "",
      });
    } else {
      setF({
        dataPagamento: hoje(),
        contaId: titulo.contaPrevistaId || (receber ? opcoes?.config?.contaPadraoRecebimento : opcoes?.config?.contaPadraoPagamento) || "",
        valorPrincipal: Number(titulo.saldo),
        juros: 0,
        multa: 0,
        desconto: 0,
        taxas: 0,
        formaPagamento: titulo.formaPagamento,
        observacao: "",
      });
    }
  }, [titulo, baixaExistente, opcoes, receber]);

  const liquido = arred(Number(f.valorPrincipal || 0) + Number(f.juros || 0) + Number(f.multa || 0) - Number(f.desconto || 0) + (receber ? -1 : 1) * Number(f.taxas || 0));
  const mudar = (campo) => (v) => setF((x) => ({ ...x, [campo]: v?.target ? v.target.value : v }));
  const salvar = async () => {
    setSalvando(true);
    setErro("");
    try {
      const corpo = { ...f, contaId: f.contaId || null };
      if (baixaExistente) await api.put(`/financeiro/baixas/${baixaExistente.id}`, corpo);
      else await api.post(`/financeiro/titulos/${titulo.id}/baixas`, corpo);
      onSalvo?.();
      onFechar();
    } catch (e) {
      setErro(erroApi(e));
    } finally {
      setSalvando(false);
    }
  };
  useEffect(() => {
    if (!aberto) return undefined;
    const tecla = (e) => (e.ctrlKey || e.metaKey) && e.key === "Enter" && salvar();
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  return (
    <Modal
      aberto={aberto}
      titulo={`${baixaExistente ? "Editar baixa" : receber ? "Receber" : "Pagar"} · ${titulo?.descricao || ""}`}
      onFechar={onFechar}
      rodape={
        <>
          <span className="mr-auto self-center text-xs text-slate-400">Ctrl+Enter confirma</span>
          <Botao onClick={onFechar}>Cancelar</Botao>
          <Botao variante="sucesso" onClick={salvar} disabled={salvando}>
            {salvando ? "Gravando…" : `Confirmar ${reais(liquido)}`}
          </Botao>
        </>
      }
    >
      {titulo && (
        <div className="space-y-3">
          <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
          <div className="grid grid-cols-3 gap-2 rounded-md bg-slate-50 p-2 text-sm">
            <div>
              <div className="text-xs text-slate-500">Valor do título</div>
              <div className="font-semibold tabular-nums">{reais(titulo.valorReal)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Já baixado</div>
              <div className="font-semibold tabular-nums">{reais(titulo.valorBaixado)}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Em aberto · vence {dataBr(titulo.vencimento)}</div>
              <div className="font-semibold tabular-nums">{reais(titulo.saldo)}</div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <Campo rotulo="Data do pagamento">
              <Entrada type="date" value={f.dataPagamento || ""} onChange={mudar("dataPagamento")} autoFocus />
            </Campo>
            <Campo rotulo="Conta">
              <SeletorConta value={f.contaId} onChange={mudar("contaId")} />
            </Campo>
            <Campo rotulo="Forma">
              <Selecao value={f.formaPagamento || ""} onChange={mudar("formaPagamento")}>
                {(opcoes?.formasPagamento || []).map((fp) => (
                  <option key={fp} value={fp}>
                    {NOMES_FORMA[fp]}
                  </option>
                ))}
              </Selecao>
            </Campo>
            <Campo rotulo="Principal (abate do título)">
              <EntradaDinheiro value={f.valorPrincipal} onChange={mudar("valorPrincipal")} />
            </Campo>
            <Campo rotulo="Juros">
              <EntradaDinheiro value={f.juros} onChange={mudar("juros")} />
            </Campo>
            <Campo rotulo="Multa">
              <EntradaDinheiro value={f.multa} onChange={mudar("multa")} />
            </Campo>
            <Campo rotulo="Desconto">
              <EntradaDinheiro value={f.desconto} onChange={mudar("desconto")} />
            </Campo>
            <Campo rotulo={receber ? "Taxas descontadas (MDR, tarifa)" : "Tarifas bancárias"}>
              <EntradaDinheiro value={f.taxas} onChange={mudar("taxas")} />
            </Campo>
            <div className="flex flex-col justify-end rounded-md bg-emerald-50 p-2">
              <span className="text-xs text-emerald-700">{receber ? "Entra na conta" : "Sai da conta"}</span>
              <span className="text-lg font-semibold tabular-nums text-emerald-800">{reais(liquido)}</span>
            </div>
          </div>
          {!f.contaId && <Aviso tipo="alerta">Sem conta, a baixa não mexe no saldo de nenhum banco.</Aviso>}
          {Number(f.valorPrincipal) < Number(titulo.saldo) - 0.005 && !baixaExistente && (
            <Aviso tipo="info">Baixa parcial: ficam {reais(Number(titulo.saldo) - Number(f.valorPrincipal || 0))} em aberto.</Aviso>
          )}
          <Campo rotulo="Observação">
            <Entrada value={f.observacao || ""} onChange={mudar("observacao")} />
          </Campo>
        </div>
      )}
    </Modal>
  );
}

export function ModalBaixaLote({ titulos, onFechar, onSalvo }) {
  const { opcoes } = useOpcoes();
  const aberto = Boolean(titulos?.length);
  const receber = titulos?.[0]?.tipo === "RECEBER";
  const [contaId, setContaId] = useState("");
  const [data, setData] = useState(hoje());
  const [forma, setForma] = useState("");
  const [itens, setItens] = useState([]);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  useEffect(() => {
    if (!aberto) return;
    setErro("");
    setData(hoje());
    setForma("");
    setContaId((receber ? opcoes?.config?.contaPadraoRecebimento : opcoes?.config?.contaPadraoPagamento) || "");
    setItens(titulos.map((t) => ({ id: t.id, descricao: t.descricao, vencimento: t.vencimento, saldo: Number(t.saldo), valorPrincipal: Number(t.saldo), juros: 0, desconto: 0 })));
  }, [aberto, titulos, opcoes, receber]);
  const total = arred(itens.reduce((s, i) => s + Number(i.valorPrincipal || 0) + Number(i.juros || 0) - Number(i.desconto || 0), 0));
  const salvar = async () => {
    setSalvando(true);
    setErro("");
    try {
      await api.post("/financeiro/baixas/lote", { itens, contaId: contaId || null, dataPagamento: data, formaPagamento: forma || undefined });
      onSalvo?.();
      onFechar();
    } catch (e) {
      setErro(erroApi(e));
    } finally {
      setSalvando(false);
    }
  };
  return (
    <Modal
      aberto={aberto}
      titulo={`${receber ? "Receber" : "Pagar"} em lote · ${titulos?.length || 0} título(s)`}
      onFechar={onFechar}
      largura="max-w-4xl"
      rodape={
        <>
          <Botao onClick={onFechar}>Cancelar</Botao>
          <Botao variante="sucesso" onClick={salvar} disabled={salvando}>
            {salvando ? "Gravando…" : `Confirmar ${reais(total)}`}
          </Botao>
        </>
      }
    >
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      <div className="mb-3 grid grid-cols-3 gap-3">
        <Campo rotulo="Conta">
          <SeletorConta value={contaId} onChange={setContaId} />
        </Campo>
        <Campo rotulo="Data">
          <Entrada type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </Campo>
        <Campo rotulo="Forma (vazio = a de cada título)">
          <Selecao value={forma} onChange={(e) => setForma(e.target.value)}>
            <option value="">—</option>
            {(opcoes?.formasPagamento || []).map((fp) => (
              <option key={fp} value={fp}>
                {NOMES_FORMA[fp]}
              </option>
            ))}
          </Selecao>
        </Campo>
      </div>
      <table className="w-full text-sm">
        <thead className="bg-slate-100 text-xs text-slate-600">
          <tr>
            <th className="px-2 py-1 text-left">Título</th>
            <th className="px-2 py-1 text-left">Venc.</th>
            <th className="px-2 py-1 text-right">Em aberto</th>
            <th className="px-2 py-1 text-right">Principal</th>
            <th className="px-2 py-1 text-right">Juros/multa</th>
            <th className="px-2 py-1 text-right">Desconto</th>
          </tr>
        </thead>
        <tbody>
          {itens.map((i, k) => (
            <tr key={i.id} className="border-b border-slate-100">
              <td className="px-2 py-1">{i.descricao}</td>
              <td className="px-2 py-1">{dataBr(i.vencimento)}</td>
              <td className="px-2 py-1 text-right tabular-nums">{reais(i.saldo)}</td>
              {["valorPrincipal", "juros", "desconto"].map((c) => (
                <td key={c} className="w-32 px-1 py-1">
                  <EntradaDinheiro value={i[c]} onChange={(v) => setItens((xs) => xs.map((x, j) => (j === k ? { ...x, [c]: v } : x)))} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-slate-500">Cada título ganha a sua baixa, ligadas num lote: dá para conciliar pelo total no extrato e ainda editar ou estornar um item só.</p>
    </Modal>
  );
}

// ---------------------------------------------------------------- detalhe

export function PainelTitulo({ tituloId, onFechar, onMudou, onEditar }) {
  const { usuario } = useAuth();
  const [t, setT] = useState(null);
  const [erro, setErro] = useState("");
  const [baixaEditando, setBaixaEditando] = useState(null);
  const [baixando, setBaixando] = useState(false);
  const carregar = () =>
    api
      .get(`/financeiro/titulos/${tituloId}`)
      .then((r) => setT(r.data))
      .catch((e) => setErro(erroApi(e)));
  useEffect(() => {
    if (tituloId) {
      setT(null);
      carregar();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tituloId]);
  const mudou = () => {
    carregar();
    onMudou?.();
  };
  const estornar = async (b) => {
    if (!window.confirm(`Estornar a baixa de ${reais(b.valorLiquido)} de ${dataBr(b.dataPagamento)}? O valor volta para a conta e o título volta a ficar em aberto.`)) return;
    try {
      await api.delete(`/financeiro/baixas/${b.id}`);
      mudou();
    } catch (e) {
      setErro(erroApi(e));
    }
  };
  const excluir = async () => {
    const extra = t.baixas.length ? `\n\nEle tem ${t.baixas.length} baixa(s): serão estornadas e o saldo das contas volta.` : "";
    if (!window.confirm(`Excluir "${t.descricao}"?${extra}\n\nFica registrado na auditoria e dá para restaurar pela lixeira.`)) return;
    try {
      await api.delete(`/financeiro/titulos/${t.id}`);
      onMudou?.();
      onFechar();
    } catch (e) {
      setErro(erroApi(e));
    }
  };
  if (!tituloId) return null;
  const sit = t ? SITUACAO[t.situacao] || SITUACAO.PENDENTE : null;
  return (
    <>
      <Modal aberto titulo={t ? t.descricao : "Título"} onFechar={onFechar} largura="max-w-4xl">
        <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
        {!t ? (
          <Carregando />
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded px-2 py-0.5 text-xs font-semibold ${sit.cls}`}>{sit.nome}</span>
              <span className="text-sm text-slate-500">{t.tipo === "RECEBER" ? "A receber" : "A pagar"}</span>
              {t.totalParcelas > 1 && <span className="text-sm text-slate-500">Parcela {t.numeroParcela}/{t.totalParcelas}</span>}
              <div className="ml-auto flex gap-2">
                {t.status !== "PAGA" && pode(usuario, "financeiro.baixar") && (
                  <Botao variante="sucesso" onClick={() => setBaixando(true)}>
                    {t.tipo === "RECEBER" ? "Receber" : "Pagar"}
                  </Botao>
                )}
                {pode(usuario, "financeiro.lancar") && <Botao onClick={() => onEditar(t.id)}>Editar</Botao>}
                {pode(usuario, "financeiro.excluir") && (
                  <Botao variante="perigo" onClick={excluir}>
                    Excluir
                  </Botao>
                )}
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm md:grid-cols-4">
              {[
                ["Valor", reais(t.valorReal)],
                ["Baixado", reais(t.valorBaixado)],
                ["Em aberto", reais(t.saldo)],
                ["Vencimento", dataBr(t.vencimento)],
                ["Emissão", dataBr(t.dataEmissao)],
                ["Competência", dataBr(t.dataCompetencia)],
                [t.tipo === "RECEBER" ? "Cliente" : "Fornecedor", t.fornecedor?.nome || (t.favorecido ? `${t.favorecido.nome} (funcionário)` : "—")],
                ["Documento", t.numeroDocumento || "—"],
                ["Categoria", t.categoria ? nomeCategoria(t.categoria) : t.rateios?.length ? "Rateado" : "—"],
                ["Loja", t.loja?.nome || "—"],
                ["Forma", NOMES_FORMA[t.formaPagamento] || t.formaPagamento || "—"],
                ["Conta prevista", t.contaPrevista?.nome || "—"],
                ["Origem", t.compra ? `Compra ${t.compra.numeroPedido ? `#${t.compra.numeroPedido}` : ""}` : t.origemSistema ? `Sistema (${t.origemSistema})` : "Lançado no financeiro"],
                ["Lançado por", t.criadoPor?.nome || "—"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-slate-500">{k}</dt>
                  <dd className="font-medium text-slate-800">{v}</dd>
                </div>
              ))}
            </dl>
            {t.moeda === "USD" && (
              <Aviso tipo="info">
                Título em dólar: US$ {Number(t.valor).toFixed(2)} × {Number(t.cotacaoDolar || 0).toFixed(4)} = {reais(t.valorReal)}
              </Aviso>
            )}
            {t.observacao && <p className="rounded bg-slate-50 p-2 text-sm text-slate-700">{t.observacao}</p>}
            {t.codigoBarras && (
              <p className="flex items-center gap-2 text-sm">
                <span className="font-mono">{t.codigoBarras}</span>
                <Botao variante="fantasma" onClick={() => navigator.clipboard?.writeText(t.codigoBarras)}>
                  Copiar
                </Botao>
              </p>
            )}
            {t.rateios?.length > 0 && (
              <div>
                <h3 className="mb-1 text-sm font-semibold">Rateio</h3>
                <table className="w-full text-sm">
                  <tbody>
                    {t.rateios.map((r) => (
                      <tr key={r.id} className="border-b border-slate-100">
                        <td className="py-1">{r.categoria ? nomeCategoria(r.categoria) : "—"}</td>
                        <td className="py-1">{r.loja?.nome || ""}</td>
                        <td className="py-1">{r.centroCusto?.nome || ""}</td>
                        <td className="py-1 text-right tabular-nums">{Number(r.percentual).toFixed(2)}%</td>
                        <td className="py-1 text-right tabular-nums">{reais(r.valor)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <div>
              <h3 className="mb-1 text-sm font-semibold">Baixas</h3>
              {t.baixas.length === 0 ? (
                <p className="text-sm text-slate-500">Nenhuma baixa.</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="text-xs text-slate-500">
                    <tr>
                      <th className="text-left">Data</th>
                      <th className="text-left">Conta</th>
                      <th className="text-right">Principal</th>
                      <th className="text-right">Juros+multa</th>
                      <th className="text-right">Desc.</th>
                      <th className="text-right">Taxas</th>
                      <th className="text-right">Líquido</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {t.baixas.map((b) => (
                      <tr key={b.id} className="border-b border-slate-100">
                        <td className="py-1">{dataBr(b.dataPagamento)}</td>
                        <td className="py-1">
                          {b.conta?.nome || <span className="text-slate-400">sem conta</span>}
                          {b.conciliado && <span className="ml-1 text-xs text-emerald-700">✓ conciliado</span>}
                          {b.lote && <span className="ml-1 text-xs text-slate-500">lote</span>}
                        </td>
                        <td className="py-1 text-right tabular-nums">{reais(b.valorPrincipal)}</td>
                        <td className="py-1 text-right tabular-nums">{reais(Number(b.juros) + Number(b.multa))}</td>
                        <td className="py-1 text-right tabular-nums">{reais(b.desconto)}</td>
                        <td className="py-1 text-right tabular-nums">{reais(b.taxas)}</td>
                        <td className="py-1 text-right font-semibold tabular-nums">{reais(b.valorLiquido)}</td>
                        <td className="py-1 text-right">
                          {pode(usuario, "financeiro.baixar") && (
                            <>
                              <Botao variante="fantasma" onClick={() => setBaixaEditando(b)}>
                                Editar
                              </Botao>
                              <Botao variante="fantasma" className="text-red-600" onClick={() => estornar(b)}>
                                Estornar
                              </Botao>
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
            <div>
              <h3 className="mb-1 text-sm font-semibold">Histórico de alterações</h3>
              <ListaHistorico eventos={t.historico} />
            </div>
          </div>
        )}
      </Modal>
      <ModalBaixa titulo={baixando || baixaEditando ? t : null} baixaExistente={baixaEditando} onFechar={() => { setBaixando(false); setBaixaEditando(null); }} onSalvo={mudou} />
    </>
  );
}
