import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageHeader, AlertBox } from "../components/UIComponents";
import { PageLoader } from "../components/Loading";
import { SelectBusca } from "../components/SelectBusca";
import { STATUS_CAMPANHA } from "../utils/campanhas";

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

export function CampanhaForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(VAZIO);
  const [opcoes, setOpcoes] = useState({ lojas: [], shoppings: [], usuarios: [] });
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
        }
      })
      .catch((err) => setError(err.response?.data?.error || "Erro ao carregar."))
      .finally(() => setLoading(false));
  }, [id]);

  const mudar = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e?.target ? e.target.value : e }));

  // Escolher a loja já marca o shopping dela
  const mudarLojas = (lojaIds) =>
    setForm((f) => {
      const shoppingsDasLojas = lojaIds
        .map((lid) => opcoes.lojas.find((l) => l.id === lid)?.shoppingId)
        .filter(Boolean);
      return { ...f, lojaIds, shoppingIds: [...new Set([...f.shoppingIds, ...shoppingsDasLojas])] };
    });

  const salvar = async (e) => {
    e.preventDefault();
    setSalvando(true);
    try {
      const { fimIndeterminado, ...resto } = form;
      const corpo = { ...resto, dataFim: fimIndeterminado ? "" : form.dataFim };
      const r = id ? await api.put(`/campanhas/${id}`, corpo) : await api.post("/campanhas", corpo);
      navigate(`/campanhas/${r.data.id}`);
    } catch (err) {
      setError(err.response?.data?.error || "Erro ao salvar a campanha.");
    } finally {
      setSalvando(false);
    }
  };

  if (loading) return <PageLoader />;

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title={id ? "Editar campanha" : "Nova campanha"}
          subtitle="Depois de salvar, lance as compras, máquinas, pessoas, veículos e gastos no detalhe"
          icon="🎪"
        />
        {error && <AlertBox type="error" message={error} onClose={() => setError("")} />}

        <form onSubmit={salvar} className="card space-y-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Nome *</label>
            <input className="input-field" value={form.nome} onChange={mudar("nome")} required maxLength={150} placeholder="Ex.: Dia das Crianças no Shopping X" />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Início *</label>
              <input type="date" className="input-field" value={form.dataInicio} onChange={mudar("dataInicio")} required />
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-gray-700">Fim {form.fimIndeterminado ? "" : "*"}</label>
              {form.fimIndeterminado ? (
                <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Até acabarem os produtos</p>
              ) : (
                <input type="date" className="input-field" value={form.dataFim} min={form.dataInicio || undefined} onChange={mudar("dataFim")} required />
              )}
              <label className="mt-1 flex items-center gap-2 text-xs text-gray-700">
                <input
                  type="checkbox"
                  checked={form.fimIndeterminado}
                  onChange={(e) => setForm((f) => ({ ...f, fimIndeterminado: e.target.checked }))}
                />
                Sem data (até acabarem os produtos)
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
            <label className="mb-1 block text-sm font-medium text-gray-700">Shoppings onde foi</label>
            <p className="mb-1 text-xs text-gray-500">Os shoppings e lojas das máquinas da campanha entram sozinhos. Aqui é só para somar outros.</p>
            <EscolherVarios opcoes={opcoes.shoppings} valor={form.shoppingIds} aoMudar={mudar("shoppingIds")} placeholder="Adicionar shopping..." icone="🏬" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Lojas onde foi</label>
            <EscolherVarios opcoes={opcoes.lojas} valor={form.lojaIds} aoMudar={mudarLojas} placeholder="Adicionar loja..." icone="🏪" />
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
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Observações</label>
            <textarea className="input-field" rows={2} value={form.observacoes} onChange={mudar("observacoes")} />
          </div>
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
      <Footer />
    </div>
  );
}

export default CampanhaForm;
