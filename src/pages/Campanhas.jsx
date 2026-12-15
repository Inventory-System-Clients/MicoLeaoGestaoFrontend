import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageHeader, DataTable, AlertBox, Badge } from "../components/UIComponents";
import { PageLoader } from "../components/Loading";
import { useAuth } from "../contexts/AuthContext";
import { pode } from "../utils/perfis";

import { reais, dataBr, STATUS_CAMPANHA } from "../utils/campanhas";

export function Campanhas() {
  const { usuario, isAdmin } = useAuth();
  const [campanhas, setCampanhas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  useEffect(() => {
    let ativo = true;
    api
      .get("/campanhas", { params: status ? { status } : {} })
      .then((r) => ativo && (setCampanhas(Array.isArray(r.data) ? r.data : []), setError("")))
      .catch((err) => ativo && setError(err.response?.data?.error || "Erro ao carregar campanhas."))
      .finally(() => ativo && setLoading(false));
    return () => {
      ativo = false;
    };
  }, [status]);

  const headers = [
    {
      label: "Campanha",
      key: "nome",
      render: (c) => (
        <Link to={`/campanhas/${c.id}`} className="font-semibold text-primary hover:underline">
          {c.nome}
        </Link>
      ),
    },
    {
      label: "Período",
      key: "periodo",
      render: (c) => (c.dataFim ? `${dataBr(c.dataInicio)} a ${dataBr(c.dataFim)}` : `${dataBr(c.dataInicio)} até acabarem os produtos`),
    },
    {
      label: "Onde",
      key: "onde",
      render: (c) => {
        const locais = [...(c.shoppings || []).map((s) => `🏬 ${s.nome}`), ...(c.lojas || []).map((l) => `${l.avulsa ? "🎮" : "🏪"} ${l.nome}`)];
        return locais.length ? <span className="text-sm">{locais.join(" · ")}</span> : "—";
      },
    },
    {
      label: "Status",
      key: "status",
      render: (c) => {
        const info = STATUS_CAMPANHA[c.status] || STATUS_CAMPANHA.PLANEJADA;
        return (
          <span className="flex flex-col items-start gap-1">
            <Badge variant={info.variant}>{info.label}</Badge>
            {c.produtosAcabaram && c.status !== "CONCLUIDA" && <span className="text-xs font-semibold text-amber-700">🔔 Produtos acabaram</span>}
          </span>
        );
      },
    },
    { label: "Receita", key: "receita", render: (c) => reais(c.receita) },
    { label: "Custos", key: "custoTotal", render: (c) => reais(c.custoTotal) },
    {
      label: "Lucro",
      key: "lucro",
      render: (c) => (
        <span className={`font-semibold ${c.lucro >= 0 ? "text-green-700" : "text-red-600"}`}>{reais(c.lucro)}</span>
      ),
    },
    {
      label: "",
      key: "acoes",
      render: (c) => (
        <Link to={`/campanhas/${c.id}`} className="font-medium text-blue-600 hover:text-blue-800">
          Abrir
        </Link>
      ),
    },
  ];

  if (loading && !campanhas.length) return <PageLoader />;

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <PageHeader
          title="Campanhas"
          subtitle="Eventos com período: tudo o que foi gasto, a receita das máquinas e o lucro"
          icon="🎪"
          action={
            pode(usuario, "campanhas.criar", isAdmin()) ? (
              <Link to="/campanhas/nova" className="btn-primary">
                + Nova campanha
              </Link>
            ) : null
          }
        />

        {error && <AlertBox type="error" message={error} onClose={() => setError("")} />}

        <div className="mb-4 flex flex-wrap gap-2">
          {[["", "Todas"], ...Object.entries(STATUS_CAMPANHA).map(([k, v]) => [k, v.label])].map(([chave, nome]) => (
            <button
              key={chave || "todas"}
              type="button"
              onClick={() => (chave !== status && setLoading(true), setStatus(chave))}
              className={`rounded-full border px-3 py-1 text-sm ${status === chave ? "border-primary bg-primary text-white" : "border-gray-300 bg-white text-gray-700"}`}
            >
              {nome}
            </button>
          ))}
        </div>

        <DataTable
          headers={headers}
          data={campanhas}
          emptyMessage="Nenhuma campanha cadastrada. Clique em 'Nova campanha' para começar."
        />
      </div>
      <Footer />
    </div>
  );
}

export default Campanhas;
