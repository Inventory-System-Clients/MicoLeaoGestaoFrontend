// Pedir ao Financeiro (14/12/2026, ver PLANO_SOLICITACOES.md): qualquer
// funcionário pede compra, reembolso, adiantamento/vale ou manda um boleto.
// O pedido chega no Financeiro → Solicitações, que aprova ou recusa.
import { useCallback, useEffect, useMemo, useState } from "react";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageHeader, AlertBox } from "../components/UIComponents";
import { PageLoader } from "../components/Loading";
import { CampoDinheiro } from "../components/CampoDinheiro";
import { confirmar } from "../utils/alerts";
import { dataBr, dataHoraBr, reais, mensagemDeErro } from "../utils/tarefas";
import { enviarImagemParaCloudinary, enviarPdfParaCloudinary } from "../utils/cloudinary";

const hojeBrasilia = () => new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);

const TIPOS_PEDIDO = {
  COMPRA: { nome: "Compra", icone: "🛒", texto: "Peça, prêmio, produto de limpeza, material...", gradiente: "from-orange-500 to-red-600" },
  REEMBOLSO: { nome: "Reembolso", icone: "🧾", texto: "Paguei do meu bolso e quero receber de volta", gradiente: "from-amber-500 to-orange-600" },
  ADIANTAMENTO: { nome: "Adiantamento / vale", icone: "💵", texto: "Preciso de um adiantamento do salário", gradiente: "from-emerald-500 to-emerald-700" },
  BOLETO: { nome: "Boleto / conta", icone: "📄", texto: "Chegou uma conta ou boleto para pagar", gradiente: "from-zinc-700 to-black" },
};

const TIPOS_ITEM = [
  { valor: "PECA", nome: "🔧 Peça" },
  { valor: "PRODUTO", nome: "🧸 Prêmio" },
  { valor: "INSUMO", nome: "🧵 Insumo" },
  { valor: "OUTRO", nome: "🧽 Outros (limpeza, escritório...)" },
];

const SITUACAO = {
  PENDENTE: { nome: "Aguardando o Financeiro", icone: "⏳", cor: "bg-amber-100 text-amber-800 border-amber-200" },
  APROVADA: { nome: "Aprovada", icone: "✅", cor: "bg-emerald-100 text-emerald-800 border-emerald-200" },
  PAGA: { nome: "Paga", icone: "💸", cor: "bg-emerald-600 text-white border-emerald-700" },
  RECUSADA: { nome: "Recusada", icone: "❌", cor: "bg-red-100 text-red-800 border-red-200" },
};

// Situação para quem pediu: aprovada + título pago = "Paga"
const situacaoDe = (s) => (s.status === "APROVADA" && s.titulo?.status === "PAGA" ? "PAGA" : s.status);

const itemVazio = (lojaId = "") => ({ chave: crypto.randomUUID(), tipoItem: "OUTRO", nomeItem: "", quantidade: 1, unidade: "un", lojaId, descricaoUso: "" });

const formVazio = (tipo) => ({
  tipo,
  valor: "",
  descricao: "",
  dataDespesa: hojeBrasilia(),
  vencimento: "",
  codigoBarras: "",
  favorecidoNome: "",
  chavePix: "",
  lojaId: "",
  anexos: [],
  observacao: "",
  itens: [itemVazio()],
});

function Anexos({ anexos, onChange, obrigatorio, texto }) {
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const enviar = async (arquivos) => {
    setErro("");
    setEnviando(true);
    try {
      const novos = [];
      for (const arquivo of arquivos) {
        const ehPdf = arquivo.type === "application/pdf" || /\.pdf$/i.test(arquivo.name);
        const url = ehPdf ? await enviarPdfParaCloudinary(arquivo) : await enviarImagemParaCloudinary(arquivo);
        novos.push({ url, nome: arquivo.name });
      }
      onChange([...anexos, ...novos].slice(0, 10));
    } catch (e) {
      setErro(e.message || "Não foi possível enviar o arquivo.");
    } finally {
      setEnviando(false);
    }
  };
  return (
    <div>
      <span className="mb-1 block text-sm font-bold text-gray-700">
        📸 {texto} {obrigatorio ? <span className="text-red-600">*</span> : <span className="font-normal text-gray-400">(opcional)</span>}
      </span>
      <div className="flex flex-wrap items-center gap-2">
        {anexos.map((a, i) => (
          <div key={a.url} className="relative">
            {/\.pdf$/i.test(a.url) ? (
              <a href={a.url} target="_blank" rel="noreferrer" className="flex h-16 w-16 items-center justify-center rounded-lg border border-gray-300 bg-white text-2xl">
                📄
              </a>
            ) : (
              <a href={a.url} target="_blank" rel="noreferrer">
                <img src={a.url} alt={a.nome || "Anexo"} className="h-16 w-16 rounded-lg border border-gray-300 object-cover" />
              </a>
            )}
            <button
              type="button"
              onClick={() => onChange(anexos.filter((_, j) => j !== i))}
              className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-xs text-white"
              aria-label="Tirar anexo"
            >
              ✕
            </button>
          </div>
        ))}
        <label className={`flex h-16 cursor-pointer items-center gap-2 rounded-lg border-2 border-dashed border-orange-300 bg-orange-50 px-4 text-sm font-semibold text-orange-700 hover:bg-orange-100 ${enviando ? "opacity-60" : ""}`}>
          {enviando ? "Enviando…" : "➕ Foto ou PDF"}
          <input
            type="file"
            accept="image/*,application/pdf"
            capture="environment"
            multiple
            className="hidden"
            disabled={enviando}
            onChange={(e) => {
              const arquivos = [...(e.target.files || [])];
              e.target.value = "";
              if (arquivos.length) enviar(arquivos);
            }}
          />
        </label>
      </div>
      {erro && <p className="mt-1 text-xs text-red-600">{erro}</p>}
    </div>
  );
}

const Campo = ({ rotulo, obrigatorio, children, dica, className = "" }) => (
  <label className={`block ${className}`}>
    <span className="mb-1 block text-sm font-bold text-gray-700">
      {rotulo} {obrigatorio && <span className="text-red-600">*</span>}
    </span>
    {children}
    {dica && <span className="mt-1 block text-xs text-gray-500">{dica}</span>}
  </label>
);

export function PedirFinanceiro() {
  const [opcoes, setOpcoes] = useState(null);
  const [minhas, setMinhas] = useState([]);
  const [form, setForm] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");

  const carregar = useCallback(async () => {
    try {
      const [o, m] = await Promise.all([api.get("/solicitacoes/opcoes"), api.get("/solicitacoes/minhas")]);
      setOpcoes(o.data);
      setMinhas(m.data);
    } catch (e) {
      setErro(mensagemDeErro(e, "Não foi possível carregar."));
      setOpcoes((atual) => atual || { lojas: [], pecas: [], produtos: [], insumos: [] });
    }
  }, []);
  useEffect(() => {
    carregar();
  }, [carregar]);

  // Nomes do catálogo por tipo (para escolher um que já existe)
  const catalogo = useMemo(
    () => ({
      PECA: opcoes?.pecas || [],
      PRODUTO: opcoes?.produtos || [],
      INSUMO: opcoes?.insumos || [],
      OUTRO: [],
    }),
    [opcoes],
  );

  const mudar = (campo) => (valor) => setForm((f) => ({ ...f, [campo]: valor }));
  const mudarItem = (chave, campo, valor) =>
    setForm((f) => ({ ...f, itens: f.itens.map((i) => (i.chave === chave ? { ...i, [campo]: valor } : i)) }));

  const enviar = async (e) => {
    e.preventDefault();
    setErro("");
    setEnviando(true);
    try {
      if (form.tipo === "COMPRA") {
        const itens = form.itens
          .filter((i) => i.nomeItem.trim())
          .map((i) => {
            const nome = i.nomeItem.trim().toLowerCase();
            const achado = catalogo[i.tipoItem].find((c) => c.nome.trim().toLowerCase() === nome);
            const id = achado?.id || null;
            return {
              tipoItem: i.tipoItem,
              nomeItem: i.nomeItem.trim(),
              quantidade: Number(String(i.quantidade).replace(",", ".")),
              unidade: i.unidade || null,
              lojaId: i.lojaId || null,
              descricaoUso: i.descricaoUso || null,
              produtoId: i.tipoItem === "PRODUTO" ? id : null,
              pecaId: i.tipoItem === "PECA" ? id : null,
              insumoId: i.tipoItem === "INSUMO" ? id : null,
              itemNovo: !id,
            };
          });
        if (!itens.length) throw new Error("Escreva o que precisa comprar.");
        await api.post("/solicitacoes/compra", { observacao: form.observacao || null, itens });
      } else {
        await api.post("/solicitacoes", {
          tipo: form.tipo,
          valor: form.valor,
          descricao: form.descricao,
          dataDespesa: form.dataDespesa,
          vencimento: form.vencimento,
          codigoBarras: form.codigoBarras,
          favorecidoNome: form.favorecidoNome,
          chavePix: form.chavePix,
          lojaId: form.lojaId || null,
          anexos: form.anexos,
        });
      }
      setSucesso(`${TIPOS_PEDIDO[form.tipo].icone} Pedido enviado! O Financeiro vai responder aqui em "Minhas solicitações".`);
      setForm(null);
      window.scrollTo({ top: 0, behavior: "smooth" });
      await carregar();
    } catch (e2) {
      setErro(mensagemDeErro(e2, e2.message || "Não foi possível enviar."));
    } finally {
      setEnviando(false);
    }
  };

  const cancelar = async (s) => {
    if (!(await confirmar({ title: "Cancelar este pedido?", text: s.descricao.slice(0, 120), confirmButtonText: "Sim, cancelar", cancelButtonText: "Voltar" }))) return;
    try {
      await api.delete(`/solicitacoes/minhas/${s.origem}/${s.id}`);
      setSucesso("Pedido cancelado.");
      await carregar();
    } catch (e) {
      setErro(mensagemDeErro(e, "Não foi possível cancelar."));
    }
  };

  if (!opcoes) return <PageLoader />;
  const lojas = opcoes.lojas || [];
  const inputCls = "input-field";

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader title="Pedir ao Financeiro" subtitle="Peça uma compra, um reembolso, um adiantamento ou mande um boleto. O Financeiro responde aqui." icon="📨" />

        {erro && <AlertBox type="error" message={erro} onClose={() => setErro("")} />}
        {sucesso && <AlertBox type="success" message={sucesso} onClose={() => setSucesso("")} />}

        <section className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Object.entries(TIPOS_PEDIDO).map(([tipo, t]) => {
            const ativo = form?.tipo === tipo;
            return (
              <button
                key={tipo}
                type="button"
                onClick={() => {
                  setErro("");
                  setForm(ativo ? null : formVazio(tipo));
                }}
                className={`rounded-2xl bg-gradient-to-br ${t.gradiente} p-4 text-left text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg ${ativo ? "ring-4 ring-orange-300 ring-offset-2" : ""}`}
              >
                <div className="text-3xl">{t.icone}</div>
                <div className="mt-2 text-lg font-extrabold leading-tight">{t.nome}</div>
                <div className="mt-1 text-xs text-white/85">{t.texto}</div>
              </button>
            );
          })}
        </section>

        {form && (
          <form onSubmit={enviar} className="card mb-8 space-y-4">
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-gray-900">
              <span>{TIPOS_PEDIDO[form.tipo].icone}</span> {TIPOS_PEDIDO[form.tipo].nome}
            </h2>

            {form.tipo === "COMPRA" && (
              <>
                <div className="space-y-3">
                  {form.itens.map((i, n) => (
                    <div key={i.chave} className="rounded-xl border border-orange-100 bg-orange-50/40 p-3">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-sm font-bold text-gray-700">Item {n + 1}</span>
                        {form.itens.length > 1 && (
                          <button type="button" className="text-sm font-semibold text-red-600" onClick={() => setForm((f) => ({ ...f, itens: f.itens.filter((x) => x.chave !== i.chave) }))}>
                            Tirar
                          </button>
                        )}
                      </div>
                      <div className="grid gap-3 sm:grid-cols-6">
                        <Campo rotulo="Tipo" className="sm:col-span-2">
                          <select className={inputCls} value={i.tipoItem} onChange={(e) => mudarItem(i.chave, "tipoItem", e.target.value)}>
                            {TIPOS_ITEM.map((t) => (
                              <option key={t.valor} value={t.valor}>
                                {t.nome}
                              </option>
                            ))}
                          </select>
                        </Campo>
                        <Campo rotulo="O que precisa" obrigatorio className="sm:col-span-4">
                          <input
                            className={inputCls}
                            value={i.nomeItem}
                            list={`catalogo-${i.chave}`}
                            placeholder={i.tipoItem === "OUTRO" ? "Ex.: desinfetante 5 L, papel toalha" : "Digite para buscar no cadastro"}
                            onChange={(e) => mudarItem(i.chave, "nomeItem", e.target.value)}
                          />
                          <datalist id={`catalogo-${i.chave}`}>
                            {catalogo[i.tipoItem].map((c) => (
                              <option key={c.id} value={c.nome} />
                            ))}
                          </datalist>
                        </Campo>
                        <Campo rotulo="Quantidade" obrigatorio className="sm:col-span-1">
                          <input className={inputCls} inputMode="decimal" value={i.quantidade} onChange={(e) => mudarItem(i.chave, "quantidade", e.target.value)} />
                        </Campo>
                        <Campo rotulo="Unidade" className="sm:col-span-1">
                          <input className={inputCls} value={i.unidade} placeholder="un, cx, L" onChange={(e) => mudarItem(i.chave, "unidade", e.target.value)} />
                        </Campo>
                        <Campo rotulo="Para qual loja" className="sm:col-span-2">
                          <select className={inputCls} value={i.lojaId} onChange={(e) => mudarItem(i.chave, "lojaId", e.target.value)}>
                            <option value="">—</option>
                            {lojas.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.nome}
                              </option>
                            ))}
                          </select>
                        </Campo>
                        <Campo rotulo="Para quê" className="sm:col-span-2">
                          <input className={inputCls} value={i.descricaoUso} placeholder="Ex.: máquina M02 parada" onChange={(e) => mudarItem(i.chave, "descricaoUso", e.target.value)} />
                        </Campo>
                      </div>
                    </div>
                  ))}
                </div>
                <button type="button" className="btn-secondary" onClick={() => setForm((f) => ({ ...f, itens: [...f.itens, itemVazio(f.itens.at(-1)?.lojaId || "")] }))}>
                  ➕ Mais um item
                </button>
                <Campo rotulo="Observação">
                  <textarea className={inputCls} rows={2} value={form.observacao} placeholder="Urgência, onde comprar, marca..." onChange={(e) => mudar("observacao")(e.target.value)} />
                </Campo>
              </>
            )}

            {form.tipo !== "COMPRA" && (
              <div className="grid gap-4 sm:grid-cols-2">
                {form.tipo === "BOLETO" && (
                  <Campo rotulo="Quem está cobrando" obrigatorio>
                    <input className={inputCls} value={form.favorecidoNome} placeholder="Ex.: Enel, contador, fornecedor" onChange={(e) => mudar("favorecidoNome")(e.target.value)} />
                  </Campo>
                )}
                <Campo rotulo="Valor" obrigatorio>
                  <CampoDinheiro value={form.valor} aoMudar={mudar("valor")} className={inputCls} placeholder="0,00" />
                </Campo>
                {form.tipo === "REEMBOLSO" && (
                  <Campo rotulo="Dia em que você pagou" obrigatorio>
                    <input type="date" className={inputCls} value={form.dataDespesa} max={hojeBrasilia()} onChange={(e) => mudar("dataDespesa")(e.target.value)} />
                  </Campo>
                )}
                {form.tipo === "BOLETO" && (
                  <Campo rotulo="Vencimento" obrigatorio>
                    <input type="date" className={inputCls} value={form.vencimento} onChange={(e) => mudar("vencimento")(e.target.value)} />
                  </Campo>
                )}
                <Campo rotulo={form.tipo === "ADIANTAMENTO" ? "Motivo" : "O que é"} obrigatorio className="sm:col-span-2">
                  <textarea
                    className={inputCls}
                    rows={2}
                    value={form.descricao}
                    placeholder={
                      form.tipo === "REEMBOLSO" ? "Ex.: estacionamento no shopping, peça comprada na rua" : form.tipo === "ADIANTAMENTO" ? "Conte para que precisa" : "Ex.: conta de luz da loja de dezembro"
                    }
                    onChange={(e) => mudar("descricao")(e.target.value)}
                  />
                </Campo>
                {form.tipo !== "ADIANTAMENTO" && (
                  <Campo rotulo="Loja">
                    <select className={inputCls} value={form.lojaId} onChange={(e) => mudar("lojaId")(e.target.value)}>
                      <option value="">—</option>
                      {lojas.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.nome}
                        </option>
                      ))}
                    </select>
                  </Campo>
                )}
                {form.tipo !== "BOLETO" && (
                  <Campo rotulo="Sua chave Pix" dica="Onde o Financeiro vai te pagar">
                    <input className={inputCls} value={form.chavePix} placeholder="CPF, celular, e-mail..." onChange={(e) => mudar("chavePix")(e.target.value)} />
                  </Campo>
                )}
                {form.tipo === "BOLETO" && (
                  <Campo rotulo="Código de barras" dica="Se não tiver a foto do boleto">
                    <input className={inputCls} value={form.codigoBarras} inputMode="numeric" onChange={(e) => mudar("codigoBarras")(e.target.value)} />
                  </Campo>
                )}
                {form.tipo !== "ADIANTAMENTO" && (
                  <div className="sm:col-span-2">
                    <Anexos
                      anexos={form.anexos}
                      onChange={mudar("anexos")}
                      obrigatorio={form.tipo === "REEMBOLSO"}
                      texto={form.tipo === "REEMBOLSO" ? "Foto da nota ou do recibo" : "Foto ou PDF do boleto"}
                    />
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 pt-4">
              <button type="button" className="btn-secondary" onClick={() => setForm(null)}>
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={enviando}>
                {enviando ? "Enviando…" : "📨 Enviar para o Financeiro"}
              </button>
            </div>
          </form>
        )}

        <section>
          <h2 className="mb-3 text-xl font-extrabold text-gray-900">Minhas solicitações</h2>
          {minhas.length === 0 && <div className="card text-center text-gray-500">Você ainda não pediu nada ao Financeiro.</div>}
          <div className="space-y-3">
            {minhas.map((s) => {
              const t = TIPOS_PEDIDO[s.tipo];
              const sit = SITUACAO[situacaoDe(s)] || SITUACAO.PENDENTE;
              return (
                <div key={`${s.origem}-${s.id}`} className="card flex flex-col gap-3 !p-4 sm:flex-row sm:items-start">
                  <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${t.gradiente} text-2xl`}>{t.icone}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-gray-900">{t.nome}</span>
                      {s.valor ? <span className="font-bold text-gray-900">· {reais(s.valor)}</span> : null}
                      <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${sit.cor}`}>
                        {sit.icone} {sit.nome}
                      </span>
                    </div>
                    <p className="mt-1 break-words text-sm text-gray-700">{s.descricao}</p>
                    <p className="mt-1 text-xs text-gray-500">
                      Pedido em {dataHoraBr(s.criadoEm)}
                      {s.loja ? ` · ${s.loja.nome}` : ""}
                      {s.vencimento ? ` · vence ${dataBr(s.vencimento)}` : ""}
                    </p>
                    {s.status !== "PENDENTE" && (
                      <p className={`mt-2 rounded-lg px-3 py-2 text-sm ${s.status === "RECUSADA" ? "bg-red-50 text-red-800" : "bg-emerald-50 text-emerald-800"}`}>
                        <b>{s.respondidoPor?.nome || "Financeiro"}</b> em {dataHoraBr(s.respondidoEm)}
                        {s.destino === "COMPRAS" && " · virou pedido em Compras"}
                        {s.titulo && ` · ${reais(s.titulo.valor)} ${s.titulo.status === "PAGA" ? "pago" : `para ${dataBr(s.titulo.vencimento)}`}`}
                        {s.resposta && <span className="block">“{s.resposta}”</span>}
                      </p>
                    )}
                  </div>
                  {s.status === "PENDENTE" && (
                    <button type="button" onClick={() => cancelar(s)} className="self-start rounded-lg px-3 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50">
                      Cancelar
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
