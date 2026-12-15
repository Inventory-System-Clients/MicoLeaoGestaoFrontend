import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageHeader, AlertBox } from "../components/UIComponents";
import { PageLoader } from "../components/Loading";
import { SelectBusca } from "../components/SelectBusca";
import { CampoDinheiro } from "../components/CampoDinheiro";
import { PuxarGastosCampanha } from "../components/PuxarGastosCampanha";
import { rotuloMaquina } from "../utils/maquinas";
import { STATUS_CAMPANHA, reais, dataBr } from "../utils/campanhas";

// Cadastro da campanha: dados, máquinas (os shoppings e lojas saem delas) e
// gastos (digitados ou puxados do sistema). O resto (compras, pessoas,
// veículos, tarefas) fica no detalhe.
const VAZIO = {
  nome: "",
  descricao: "",
  dataInicio: "",
  dataFim: "",
  status: "PLANEJADA",
  fimIndeterminado: false,
  responsavelIds: [],
  lojaIds: [],
  shoppingIds: [],
  observacoes: "",
};
const GASTO_VAZIO = { categoria: "", descricao: "", valor: "", data: "" };

// Lista de escolhidos com "x" para tirar + busca para adicionar
function EscolherVarios({ opcoes, valor, aoMudar, placeholder, icone }) {
  return (
    <div>
      <SelectBusca
        opcoes={opcoes.filter((o) => !valor.includes(o.id)).map((o) => ({ valor: o.id, rotulo: o.nome }))}
        valor=""
        aoMudar={(id) => id && aoMudar([...valor, id])}
        placeholder={placeholder}
      />
      <div className="mt-2 flex flex-wrap gap-2">
        {valor.map((id) => (
          <span key={id} className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-3 py-1 text-sm text-gray-800">
            {icone} {opcoes.find((o) => o.id === id)?.nome || "—"}
            <button type="button" className="ml-1 text-gray-500 hover:text-red-600" onClick={() => aoMudar(valor.filter((v) => v !== id))}>
              ✕
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}

const Secao = ({ titulo, children, acao }) => (
  <section className="card space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold text-gray-800">{titulo}</h2>
      {acao}
    </div>
    {children}
  </section>
);

export function CampanhaForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(VAZIO);
  const [opcoes, setOpcoes] = useState({ lojas: [], shoppings: [], usuarios: [], maquinas: [] });
  // Máquinas: { itemId?, maquinaId } ; gastos: { id?, categoria, descricao, valor, data, origem?, origemId? }
  const [maquinas, setMaquinas] = useState([]);
  const [maquinasOriginais, setMaquinasOriginais] = useState([]);
  const [gastos, setGastos] = useState([]);
  const [gastosOriginais, setGastosOriginais] = useState([]);
  const [novoGasto, setNovoGasto] = useState(null);
  const [puxando, setPuxando] = useState(false);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.get("/campanhas/opcoes"), id ? api.get(`/campanhas/${id}`) : Promise.resolve(null)])
      .then(([o, c]) => {
        setOpcoes(o.data);
        if (c) {
          const d = c.data;
          setForm({
            nome: d.nome || "",
            descricao: d.descricao || "",
            dataInicio: d.dataInicio || "",
            dataFim: d.dataFim || "",
            fimIndeterminado: !d.dataFim,
            status: d.status,
            responsavelIds: (d.responsaveis || []).map((r) => r.id),
            lojaIds: d.lojaIds || [],
            shoppingIds: d.shoppingIds || [],
            observacoes: d.observacoes || "",
          });
          const ms = (d.maquinas || []).map((m) => ({ itemId: m.id, maquinaId: m.maquinaId }));
          setMaquinas(ms);
          setMaquinasOriginais(ms);
          const gs = (d.custos || []).map((g) => ({ ...g, valor: String(g.valor) }));
          setGastos(gs);
          setGastosOriginais(gs);
        }
      })
      .catch((err) => setError(err.response?.data?.error || "Erro ao carregar."))
      .finally(() => setLoading(false));
  }, [id]);

  const mudar = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e?.target ? e.target.value : e }));

  const lojaPorId = useMemo(() => new Map(opcoes.lojas.map((l) => [l.id, l])), [opcoes.lojas]);
  const shoppingPorId = useMemo(() => new Map(opcoes.shoppings.map((s) => [s.id, s])), [opcoes.shoppings]);
  const maquinaPorId = useMemo(() => new Map(opcoes.maquinas.map((m) => [m.id, m])), [opcoes.maquinas]);
  const ondeDaMaquina = (maquinaId) => {
    const loja = lojaPorId.get(maquinaPorId.get(maquinaId)?.lojaId);
    return { loja, shopping: loja ? shoppingPorId.get(loja.shoppingId) : null };
  };
  // Onde a campanha acontece: sai das máquinas
  const locais = useMemo(() => {
    const lojas = new Map();
    const shoppings = new Map();
    for (const { maquinaId } of maquinas) {
      const loja = lojaPorId.get(maquinaPorId.get(maquinaId)?.lojaId);
      if (!loja) continue;
      lojas.set(loja.id, loja);
      const shopping = shoppingPorId.get(loja.shoppingId);
      if (shopping) shoppings.set(shopping.id, shopping);
    }
    return { lojas: [...lojas.values()], shoppings: [...shoppings.values()] };
  }, [maquinas, lojaPorId, shoppingPorId, maquinaPorId]);

  const totalGastos = gastos.reduce((s, g) => s + Number(g.valor || 0), 0);

  const adicionarGasto = () => {
    if (!novoGasto?.categoria?.trim()) return setError("Diga qual é o gasto (ex.: Adesivos).");
    if (!(Number(novoGasto.valor) > 0)) return setError("Informe o valor do gasto.");
    setError("");
    setGastos((g) => [...g, { ...novoGasto, categoria: novoGasto.categoria.trim() }]);
    setNovoGasto(null);
  };

  // Depois de salvar o cabeçalho: põe/tira máquinas e gastos
  const sincronizarItens = async (campanhaId) => {
    const falhas = [];
    const rodar = async (promessa, oque) => {
      try {
        await promessa;
      } catch (err) {
        falhas.push(`${oque}: ${err.response?.data?.error || "erro"}`);
      }
    };
    const base = `/campanhas/${campanhaId}`;
    for (const m of maquinasOriginais) {
      if (!maquinas.some((x) => x.itemId === m.itemId)) await rodar(api.delete(`${base}/maquinas/${m.itemId}`), "Tirar máquina");
    }
    for (const m of maquinas) {
      if (!m.itemId) await rodar(api.post(`${base}/maquinas`, { maquinaId: m.maquinaId }), rotuloMaquina(maquinaPorId.get(m.maquinaId)));
    }
    for (const g of gastosOriginais) {
      if (!gastos.some((x) => x.id === g.id)) await rodar(api.delete(`${base}/custos/${g.id}`), "Tirar gasto");
    }
    for (const g of gastos) {
      if (!g.id) await rodar(api.post(`${base}/custos`, g), `Gasto "${g.categoria}"`);
    }
    return falhas;
  };

  const salvar = async (e) => {
    e.preventDefault();
    setSalvando(true);
    try {
      const { fimIndeterminado, ...resto } = form;
      const corpo = { ...resto, dataFim: fimIndeterminado ? "" : form.dataFim };
      const r = id ? await api.put(`/campanhas/${id}`, corpo) : await api.post("/campanhas", corpo);
      const falhas = await sincronizarItens(r.data.id);
      if (falhas.length) window.alert(`A campanha foi salva, mas isto não deu certo:\n• ${falhas.join("\n• ")}`);
      navigate(`/campanhas/${r.data.id}`);
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao salvar a campanha.");
    } finally {
      setSalvando(false);
    }
  };

  if (loading) return <PageLoader />;

  const opcoesMaquinas = opcoes.maquinas
    .filter((m) => !maquinas.some((x) => x.maquinaId === m.id))
    .map((m) => {
      const { loja, shopping } = ondeDaMaquina(m.id);
      return {
        valor: m.id,
        rotulo: rotuloMaquina(m),
        detalhe: loja ? `${loja.tipo === "AVULSA" ? "🎮 avulsa · " : ""}${loja.nome}${shopping ? ` · ${shopping.nome}` : ""}` : "Depósito Principal",
      };
    });

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title={id ? "Editar campanha" : "Nova campanha"}
          subtitle="Dados, máquinas e gastos. Compras, pessoas, veículos e tarefas ficam no detalhe."
          icon="🎪"
        />
        {error && <AlertBox type="error" message={error} onClose={() => setError("")} />}

        <form onSubmit={salvar} className="space-y-5">
          <Secao titulo="🎪 Dados da campanha">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Nome *</label>
              <input className="input-field" value={form.nome} onChange={mudar("nome")} required maxLength={150} placeholder="Ex.: Pelúcias Marvel Licenciadas" />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Início *</label>
                <input type="date" className="input-field" value={form.dataInicio} onChange={mudar("dataInicio")} required />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Fim {form.fimIndeterminado ? "" : "*"}</label>
                {form.fimIndeterminado ? (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Sem data (finaliza quando quiser)</p>
                ) : (
                  <input type="date" className="input-field" value={form.dataFim} min={form.dataInicio || undefined} onChange={mudar("dataFim")} required />
                )}
                <label className="mt-1 flex items-center gap-2 text-xs text-gray-700">
                  <input type="checkbox" checked={form.fimIndeterminado} onChange={(e) => setForm((f) => ({ ...f, fimIndeterminado: e.target.checked }))} />
                  Sem data de fim
                </label>
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
                <select className="input-field" value={form.status} onChange={mudar("status")}>
                  {Object.entries(STATUS_CAMPANHA).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Responsáveis</label>
              <EscolherVarios
                opcoes={opcoes.usuarios}
                valor={form.responsavelIds}
                aoMudar={mudar("responsavelIds")}
                placeholder="Adicionar responsável (pode ser mais de um)..."
                icone="👤"
              />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Descrição</label>
              <textarea className="input-field" rows={2} value={form.descricao} onChange={mudar("descricao")} />
            </div>
          </Secao>

          <Secao titulo={`🎰 Máquinas (${maquinas.length})`}>
            <SelectBusca
              opcoes={opcoesMaquinas}
              valor=""
              aoMudar={(maquinaId) => maquinaId && setMaquinas((l) => [...l, { maquinaId }])}
              placeholder="Adicionar máquina (código ou nome)..."
            />
            {maquinas.length === 0 ? (
              <p className="text-sm text-gray-500">Nenhuma máquina ainda. Os shoppings e lojas da campanha saem das máquinas.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="text-left text-gray-500">
                      <th className="py-1 pr-3">Máquina</th>
                      <th className="py-1 pr-3">Loja</th>
                      <th className="py-1 pr-3">Shopping</th>
                      <th className="py-1" />
                    </tr>
                  </thead>
                  <tbody>
                    {maquinas.map((m) => {
                      const { loja, shopping } = ondeDaMaquina(m.maquinaId);
                      return (
                        <tr key={m.maquinaId} className="border-t">
                          <td className="py-2 pr-3 font-medium">{rotuloMaquina(maquinaPorId.get(m.maquinaId)) || "—"}</td>
                          <td className="py-2 pr-3">
                            {loja ? (
                              <>
                                {loja.tipo === "AVULSA" ? "🎮 " : "🏪 "}
                                {loja.nome}
                                {loja.tipo === "AVULSA" && <span className="ml-1 rounded bg-violet-100 px-1.5 text-xs text-violet-800">avulsa</span>}
                              </>
                            ) : (
                              "📦 Depósito Principal"
                            )}
                          </td>
                          <td className="py-2 pr-3">{shopping ? `🏬 ${shopping.nome}` : "—"}</td>
                          <td className="py-2 text-right">
                            <button type="button" className="text-sm text-red-600 hover:underline" onClick={() => setMaquinas((l) => l.filter((x) => x.maquinaId !== m.maquinaId))}>
                              Tirar
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
            {(locais.shoppings.length > 0 || locais.lojas.length > 0) && (
              <div className="rounded-lg bg-gray-50 p-3 text-sm">
                <p className="mb-1 font-semibold text-gray-700">Onde a campanha acontece:</p>
                <div className="flex flex-wrap gap-2">
                  {locais.shoppings.map((s) => (
                    <span key={s.id} className="rounded-full bg-white px-3 py-1 ring-1 ring-gray-200">🏬 {s.nome}</span>
                  ))}
                  {locais.lojas.map((l) => (
                    <span key={l.id} className="rounded-full bg-white px-3 py-1 ring-1 ring-gray-200">
                      {l.tipo === "AVULSA" ? "🎮" : "🏪"} {l.nome}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <details className="text-sm">
              <summary className="cursor-pointer text-gray-600">Outros lugares (sem máquina da campanha)</summary>
              <div className="mt-2 grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">Shoppings</label>
                  <EscolherVarios opcoes={opcoes.shoppings} valor={form.shoppingIds} aoMudar={mudar("shoppingIds")} placeholder="Adicionar shopping..." icone="🏬" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-gray-600">Lojas</label>
                  <EscolherVarios opcoes={opcoes.lojas} valor={form.lojaIds} aoMudar={mudar("lojaIds")} placeholder="Adicionar loja..." icone="🏪" />
                </div>
              </div>
            </details>
          </Secao>

          <Secao
            titulo={`🧾 Gastos (${reais(totalGastos)})`}
            acao={
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-secondary px-3 py-1 text-sm"
                  onClick={() => setPuxando(true)}
                >
                  📥 Puxar do sistema
                </button>
                <button type="button" className="btn-primary px-3 py-1 text-sm" onClick={() => setNovoGasto({ ...GASTO_VAZIO })}>
                  + Novo gasto
                </button>
              </div>
            }
          >
            <p className="text-xs text-gray-500">
              Adesivos, montagem, alimentação... Digite um novo ou puxe um gasto variável / conta a pagar que já está no sistema. Pessoas, diárias e veículos
              ficam no detalhe da campanha.
            </p>
            {novoGasto && (
              <div className="grid grid-cols-1 gap-3 rounded-lg bg-gray-50 p-3 sm:grid-cols-4">
                <input className="input-field" value={novoGasto.categoria} onChange={(e) => setNovoGasto((g) => ({ ...g, categoria: e.target.value }))} placeholder="Gasto * (ex.: Adesivos)" maxLength={100} />
                <input className="input-field" value={novoGasto.descricao} onChange={(e) => setNovoGasto((g) => ({ ...g, descricao: e.target.value }))} placeholder="Descrição" />
                <CampoDinheiro value={novoGasto.valor} aoMudar={(v) => setNovoGasto((g) => ({ ...g, valor: v }))} placeholder="Valor *" />
                <input type="date" className="input-field" value={novoGasto.data} onChange={(e) => setNovoGasto((g) => ({ ...g, data: e.target.value }))} />
                <div className="flex justify-end gap-2 sm:col-span-full">
                  <button type="button" className="btn-secondary px-3 py-1 text-sm" onClick={() => setNovoGasto(null)}>
                    Cancelar
                  </button>
                  <button type="button" className="btn-primary px-3 py-1 text-sm" onClick={adicionarGasto}>
                    Adicionar
                  </button>
                </div>
              </div>
            )}
            {gastos.length === 0 ? (
              <p className="text-sm text-gray-500">Nenhum gasto ainda.</p>
            ) : (
              <table className="min-w-full text-sm">
                <tbody>
                  {gastos.map((g, i) => (
                    <tr key={g.id || `${g.origemId || "novo"}-${i}`} className="border-t">
                      <td className="py-2 pr-3 font-medium">
                        {g.categoria}
                        {g.origemId && <span className="ml-1 rounded bg-sky-100 px-1.5 text-xs text-sky-800">do sistema</span>}
                        {!g.id && <span className="ml-1 rounded bg-amber-100 px-1.5 text-xs text-amber-800">novo</span>}
                      </td>
                      <td className="py-2 pr-3 text-gray-600">{g.descricao || ""}</td>
                      <td className="py-2 pr-3 text-gray-600">{g.data ? dataBr(g.data) : ""}</td>
                      <td className="py-2 pr-3 font-semibold">{reais(g.valor)}</td>
                      <td className="py-2 text-right">
                        <button type="button" className="text-sm text-red-600 hover:underline" onClick={() => setGastos((l) => l.filter((_, j) => j !== i))}>
                          Tirar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Secao>

          <Secao titulo="📝 Observações">
            <textarea className="input-field" rows={2} value={form.observacoes} onChange={mudar("observacoes")} />
          </Secao>

          <div className="flex justify-end gap-3">
            <Link to={id ? `/campanhas/${id}` : "/campanhas"} className="btn-secondary">
              Cancelar
            </Link>
            <button type="submit" className="btn-primary" disabled={salvando}>
              {salvando ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      </div>

      {puxando && (
        <PuxarGastosCampanha
          params={
            id
              ? { campanhaId: id }
              : {
                  // Sem início ainda: olha os últimos 60 dias
                  inicio: form.dataInicio || new Date(Date.now() - 3 * 3600 * 1000 - 60 * 86400000).toISOString().slice(0, 10),
                  fim: form.fimIndeterminado ? "" : form.dataFim,
                }
          }
          ignorarIds={gastos.map((g) => g.origemId).filter(Boolean)}
          onFechar={() => setPuxando(false)}
          onEscolher={(novos) => {
            setGastos((l) => [...l, ...novos]);
            setPuxando(false);
          }}
        />
      )}
      <Footer />
    </div>
  );
}

export default CampanhaForm;
