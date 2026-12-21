import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageHeader, AlertBox } from "../components/UIComponents";
import { PageLoader } from "../components/Loading";

const EMOJIS_PELUCIA = [
  "🎁",
  "🐻",
  "🐼",
  "🐨",
  "🐰",
  "🐱",
  "🐶",
  "🐷",
  "🐯",
  "🦁",
  "🐮",
  "🐵",
  "🐣",
  "🐥",
  "🦆",
  "🐧",
  "🦉",
  "🦄",
  "🐘",
  "🦒",
];

// Máscara de moeda (mesma do MaquinaForm): guarda os dígitos digitados
// (centavos) e formata exibindo sempre "0,00".
const numeroParaCentavos = (valor) => {
  if (valor === null || valor === undefined || valor === "") return "";
  const numero = Number(valor);
  if (Number.isNaN(numero)) return "";
  return String(Math.round(numero * 100));
};

const centavosParaExibicao = (digitos) => {
  if (!digitos) return "";
  const limpo = digitos.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (limpo === "") return "";
  const preenchido = limpo.padStart(3, "0");
  const centavos = preenchido.slice(-2);
  const inteiro = preenchido.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${inteiro},${centavos}`;
};

const centavosParaNumero = (digitos) => {
  if (!digitos) return null;
  return Number(digitos) / 100;
};

const formatarMoeda = (valor) =>
  Number(valor || 0).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });

export function ProdutoForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;

  const [formData, setFormData] = useState({
    codigo: "",
    nome: "",
    tipo: "Prêmio",
    categoria: "",
    subcategoria: "",
    descricao: "",
    emoji: "🎁",
    ativo: true,
    custoUnitario: "",
  });
  const [historicoCustos, setHistoricoCustos] = useState([]);
  const [categoriasCadastradas, setCategoriasCadastradas] = useState([]);
  const [subcategoriasCadastradas, setSubcategoriasCadastradas] = useState([]);
  const [tiposCadastrados, setTiposCadastrados] = useState(["Prêmio"]);

  useEffect(() => {
    api
      .get("/produtos/tipos")
      .then(({ data }) => Array.isArray(data) && data.length && setTiposCadastrados(data))
      .catch(() => {});
    api
      .get("/produtos/categorias")
      .then(({ data }) => setCategoriasCadastradas(Array.isArray(data) ? data : []))
      .catch(() => setCategoriasCadastradas([]));
    api
      .get("/produtos/subcategorias")
      .then(({ data }) => setSubcategoriasCadastradas(Array.isArray(data) ? data : []))
      .catch(() => setSubcategoriasCadastradas([]));
  }, []);

  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(isEdit);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (isEdit) {
      carregarProduto();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const carregarProduto = async () => {
    try {
      setLoadingData(true);
      const response = await api.get(`/produtos/${id}`);
      setFormData({
        codigo: response.data.codigo || "",
        nome: response.data.nome || "",
        tipo: response.data.tipo || "Prêmio",
        categoria: response.data.categoria || "",
        subcategoria: response.data.subcategoria || "",
        descricao: response.data.descricao || "",
        emoji: response.data.emoji || "🎁",
        ativo: response.data.ativo !== undefined ? response.data.ativo : true,
        custoUnitario: numeroParaCentavos(response.data.custoUnitario),
      });
      setHistoricoCustos(response.data.historicoCustos || []);
    } catch (error) {
      setError(
        "Erro ao carregar produto: " +
          (error.response?.data?.error || error.message)
      );
    } finally {
      setLoadingData(false);
    }
  };

  // Subcategorias da categoria digitada (sem diferenciar maiúscula)
  const subcategoriasDaCategoria = subcategoriasCadastradas.filter(
    (s) => String(s.categoria || "").trim().toLowerCase() === formData.categoria.trim().toLowerCase(),
  );

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    // Trocou a categoria: a subcategoria que não é da nova sai
    if (name === "categoria") {
      const nova = value.trim().toLowerCase();
      const continua = subcategoriasCadastradas.some(
        (s) => String(s.categoria || "").trim().toLowerCase() === nova && s.nome === formData.subcategoria,
      );
      setFormData({ ...formData, categoria: value, subcategoria: continua ? formData.subcategoria : "" });
      return;
    }
    if (name === "custoUnitario") {
      setFormData({ ...formData, custoUnitario: value.replace(/\D/g, "") });
      return;
    }
    setFormData({
      ...formData,
      [name]: type === "checkbox" ? checked : value,
    });
  };


  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      // Validação (o SKU é gerado pelo sistema ao salvar)
      if (!formData.nome || formData.nome.trim() === "") {
        setError("Por favor, informe o nome do produto");
        setLoading(false);
        return;
      }

      const data = {
        nome: formData.nome.trim().toLocaleUpperCase("pt-BR"),
        tipo: formData.tipo || "Prêmio",
        categoria: formData.categoria.trim(),
        subcategoria: formData.subcategoria || null,
        emoji: formData.emoji,
        descricao: formData.descricao?.trim() || null,
        ativo: formData.ativo,
        custoUnitario: centavosParaNumero(formData.custoUnitario),
      };

      if (isEdit) {
        await api.put(`/produtos/${id}`, data);
        setSuccess("Produto atualizado com sucesso!");
      } else {
        await api.post("/produtos", data);
        setSuccess("Produto criado com sucesso!");
      }

      setTimeout(() => navigate("/produtos"), 1500);
    } catch (error) {
      setError(error.response?.data?.error || "Erro ao salvar produto");
    } finally {
      setLoading(false);
    }
  };

  if (loadingData) return <PageLoader />;

  return (
    <div className="min-h-screen bg-background-light bg-pattern teddy-pattern">
      <Navbar />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <PageHeader
          title={isEdit ? "Editar Produto" : "Novo Produto"}
          subtitle={
            isEdit
              ? "Atualize as informações do produto"
              : "Cadastre um novo produto no sistema"
          }
          icon="🎁"
        />

        {error && (
          <AlertBox type="error" message={error} onClose={() => setError("")} />
        )}
        {success && <AlertBox type="success" message={success} />}

        <div className="card-gradient">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Visual e Identificação */}
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                <svg
                  className="w-5 h-5 text-primary"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M4 3a2 2 0 00-2 2v10a2 2 0 002 2h12a2 2 0 002-2V5a2 2 0 00-2-2H4zm12 12H4l4-8 3 6 2-4 3 6z"
                    clipRule="evenodd"
                  />
                </svg>
                Visual e Identificação
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Emoji do Produto
                  </label>
                  <div className="flex items-center gap-4 mb-2">
                    <div className="w-20 h-20 rounded-xl bg-gradient-to-br from-primary/20 to-secondary/20 flex items-center justify-center text-5xl">
                      {formData.emoji}
                    </div>
                    <div className="flex-1">
                      <div className="grid grid-cols-10 gap-2">
                        {EMOJIS_PELUCIA.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => setFormData({ ...formData, emoji })}
                            className={`w-10 h-10 rounded-lg text-2xl hover:scale-110 transition-transform ${
                              formData.emoji === emoji
                                ? "bg-primary/20 ring-2 ring-primary"
                                : "bg-gray-100 hover:bg-gray-200"
                            }`}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    SKU
                  </label>
                  {/* SKU é gerado pelo sistema (001, 002...) e não muda */}
                  <p className="input-field bg-gray-50 font-semibold text-gray-700">
                    {formData.codigo || "Gerado automaticamente ao salvar"}
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Nome do Produto *
                  </label>
                  <input
                    type="text"
                    name="nome"
                    value={formData.nome}
                    onChange={handleChange}
                    className="input-field uppercase"
                    placeholder="Ex: Urso Grande"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Tipo *
                  </label>
                  <select name="tipo" value={formData.tipo} onChange={handleChange} className="select-field w-full" required>
                    {tiposCadastrados.map((nome) => (
                      <option key={nome} value={nome}>
                        {nome}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-gray-500">
                    Só <b>Prêmio</b> aparece nas máquinas. Limpeza e os outros tipos ficam no estoque e vão nos envios.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Categoria *
                  </label>
                  <input
                    type="text"
                    name="categoria"
                    value={formData.categoria}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="Ex: Ursos, Coelhos, Unicórnios..."
                    list="categorias"
                    required
                  />
                  {/* Categorias cadastradas (botão "Categorias" na tela de Produtos) */}
                  <datalist id="categorias">
                    {categoriasCadastradas.map((nome) => (
                      <option key={nome} value={nome} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Subcategoria
                  </label>
                  <select
                    name="subcategoria"
                    value={formData.subcategoria}
                    onChange={handleChange}
                    className="select-field w-full"
                    disabled={!subcategoriasDaCategoria.length && !formData.subcategoria}
                  >
                    <option value="">Sem subcategoria</option>
                    {formData.subcategoria &&
                      !subcategoriasDaCategoria.some((s) => s.nome === formData.subcategoria) && (
                        <option value={formData.subcategoria}>{formData.subcategoria} (não é dessa categoria)</option>
                      )}
                    {subcategoriasDaCategoria.map((s) => (
                      <option key={s.id} value={s.nome}>
                        {s.nome}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-xs text-gray-500">
                    {subcategoriasDaCategoria.length
                      ? "Opcional."
                      : "Essa categoria não tem subcategorias (cadastre no botão 🗂️ Subcategorias da tela de Produtos)."}
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Custo prêmio (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    name="custoUnitario"
                    value={centavosParaExibicao(formData.custoUnitario)}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="Ex: 12,50"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Ao trocar o valor, o novo custo vale a partir de agora — saídas
                    anteriores continuam com o custo da época.
                  </p>
                </div>

                <div className="flex items-center">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      name="ativo"
                      checked={formData.ativo}
                      onChange={handleChange}
                      className="w-5 h-5 text-primary rounded focus:ring-2 focus:ring-primary"
                    />
                    <span className="text-sm font-semibold text-gray-700">
                      Produto Ativo
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {isEdit && historicoCustos.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-gray-700 mb-2">
                  Histórico do custo prêmio
                </h4>
                <div className="overflow-x-auto rounded-lg border border-gray-200">
                  <table className="min-w-full text-sm">
                    <thead className="bg-gray-50 text-gray-600">
                      <tr>
                        <th className="px-3 py-2 text-left">Vale desde</th>
                        <th className="px-3 py-2 text-left">Custo</th>
                        <th className="px-3 py-2 text-left">Alterado por</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historicoCustos.map((item, indice) => (
                        <tr key={item.id} className="border-t border-gray-100">
                          <td className="px-3 py-2">
                            {new Date(item.vigenteDesde).toLocaleString("pt-BR")}
                            {indice === 0 && (
                              <span className="ml-2 text-xs font-semibold text-primary">
                                atual
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2">{formatarMoeda(item.custo)}</td>
                          <td className="px-3 py-2">{item.usuario?.nome || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {false && (
              <>
            {/* Estoque */}
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                <svg
                  className="w-5 h-5 text-primary"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path d="M3 1a1 1 0 000 2h1.22l.305 1.222a.997.997 0 00.01.042l1.358 5.43-.893.892C3.74 11.846 4.632 14 6.414 14H15a1 1 0 000-2H6.414l1-1H14a1 1 0 00.894-.553l3-6A1 1 0 0017 3H6.28l-.31-1.243A1 1 0 005 1H3zM16 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM6.5 18a1.5 1.5 0 100-3 1.5 1.5 0 000 3z" />
                </svg>
                Controle de Estoque
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Estoque Atual
                  </label>
                  <input
                    type="number"
                    name="estoque_atual"
                    value={formData.estoque_atual}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="0"
                    min="0"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Quantidade total disponível em todas as máquinas
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Estoque Mínimo
                  </label>
                  <input
                    type="number"
                    name="estoque_minimo"
                    value={formData.estoque_minimo}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="0"
                    min="0"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Alerta quando o estoque atingir este valor
                  </p>
                </div>
              </div>
            </div>

              </>
            )}

            {/* Descrição */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Descrição
              </label>
              <textarea
                name="descricao"
                value={formData.descricao}
                onChange={handleChange}
                className="input-field"
                rows="3"
                placeholder="Informações adicionais sobre o produto..."
              />
            </div>

            {/* Botões */}
            <div className="flex gap-4 justify-end pt-6 border-t border-gray-200">
              <button
                type="button"
                onClick={() => navigate("/produtos")}
                className="btn-secondary"
                disabled={loading}
              >
                Cancelar
              </button>
              <button type="submit" className="btn-primary" disabled={loading}>
                {loading ? (
                  <span className="flex items-center gap-2">
                    <svg
                      className="animate-spin h-5 w-5"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      />
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      />
                    </svg>
                    Salvando...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <svg
                      className="w-5 h-5"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M5 13l4 4L19 7"
                      />
                    </svg>
                    {isEdit ? "Atualizar Produto" : "Criar Produto"}
                  </span>
                )}
              </button>
            </div>
          </form>
        </div>
      </div>

      <Footer />
    </div>
  );
}
