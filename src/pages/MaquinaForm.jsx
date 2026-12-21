import { useState, useEffect } from "react";
import { nomeProduto } from "../utils/produtos";
import { useNavigate, useParams } from "react-router-dom";
import api from "../services/api";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { PageHeader, AlertBox } from "../components/UIComponents";
import { PageLoader } from "../components/Loading";
import { filtrarLojasOperacionais, rotuloPonto } from "../utils/lojas";
import { SelectBusca } from "../components/SelectBusca";
import { CampoDinheiro } from "../components/CampoDinheiro";

// Máscara de moeda: guarda os dígitos digitados (centavos) e formata
// exibindo sempre "0,00" com os últimos 2 dígitos como centavos.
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

// Opção da máquina antiga que ainda não tem produto ligado (só o nome)
const VALOR_NOME_ANTIGO = "__nome_antigo__";

export function MaquinaForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;


  const [formData, setFormData] = useState({
    codigo: "",
    nome: "",
    produtoId: "",
    loja_id: "",
    tipo: "",
    statusOperacao: "EM_OPERACAO",
    motivoParada: "",
    capacidadePadrao: "",
    custoAquisicao: "",
    geradoraReceita: "nao",
    categoriaGeradora: "maquina",
    telemetria: "",
    valorFicha: "",
    valorJogada: "",
    modoFichas: "indefinido",
    fichasNecessarias: "",
    jogadasBoasPorPelucia: "",
    percentualAlertaEstoque: "",
    localizacao: "",
    auditoria: "nao",
    semPremio: false,
    variosProdutos: false,
    produtosDaMaquina: [],
    ativo: true,
  });

  const [lojas, setLojas] = useState([]);
  // "Virar máquina avulsa": cria o ponto avulso no shopping ao salvar
  const [novaAvulsa, setNovaAvulsa] = useState({ ativo: false, shoppingId: "", nome: "" });
  const [shoppings, setShoppings] = useState([]);
  const nomeAvulsa = novaAvulsa.nome.trim() || `Avulsa ${formData.codigo.trim()}`.trim();
  const lojaAtualEhAvulsa = lojas.find((l) => l.id === formData.loja_id)?.tipo === "AVULSA";
  const [produtos, setProdutos] = useState([]);
  // Produto da máquina pelo cadastro; máquina antiga sem produtoId: pelo nome
  const produtoEscolhido =
    produtos.find((p) => p.id === formData.produtoId) ||
    (!formData.produtoId && formData.nome
      ? produtos.find((p) => p.nome?.trim().toLowerCase() === formData.nome.trim().toLowerCase())
      : null) ||
    null;
  const [telemetrias, setTelemetrias] = useState([]);
  const [tiposMaquina, setTiposMaquina] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingData, setLoadingData] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [gerandoCodigo, setGerandoCodigo] = useState(false);

  useEffect(() => {
    carregarLojas();
    carregarProdutos();
    carregarTelemetrias();
    carregarTiposMaquina();
    if (isEdit) {
      carregarMaquina();
    } else {
      setLoadingData(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const carregarLojas = async () => {
    try {
      const response = await api.get("/lojas");
      setLojas(filtrarLojasOperacionais(response.data.filter((l) => l.ativo)));
      api
        .get("/shoppings")
        .then(({ data }) => setShoppings((Array.isArray(data) ? data : []).filter((s) => s.ativo !== false)))
        .catch(() => setShoppings([]));
    } catch (error) {
      setError(
        "Erro ao carregar lojas: " +
          (error.response?.data?.error || error.message)
      );
    }
  };

  const carregarProdutos = async () => {
    try {
      // Só prêmio vai na máquina (limpeza etc. não)
      const response = await api.get("/produtos", { params: { tipo: "Prêmio" } });
      setProdutos(response.data || []);
    } catch (error) {
      setError(
        "Erro ao carregar produtos: " +
          (error.response?.data?.error || error.message)
      );
    }
  };

  const carregarTelemetrias = async () => {
    try {
      const response = await api.get("/maquinas?incluirInativas=true");
      const valores = (response.data || [])
        .map((m) => (m.telemetria || "").trim())
        .filter(Boolean);
      setTelemetrias([...new Set(valores)].sort());
    } catch (error) {
      // Não bloqueia o formulário se a lista de telemetrias não carregar
    }
  };

  const carregarTiposMaquina = async () => {
    try {
      const response = await api.get("/tipos-maquina");
      setTiposMaquina(response.data || []);
    } catch (error) {
      // Não bloqueia o formulário se o catálogo de tipos não carregar
    }
  };

  const carregarMaquina = async () => {
    try {
      setLoadingData(true);
      const response = await api.get(`/maquinas/${id}`);
      const lojaIdAtual = response.data.lojaId ? String(response.data.lojaId) : "";
      const statusAtual =
        response.data.statusOperacao ||
        response.data.status_operacao ||
        (response.data.ativo === false ? "PARADA" : "EM_OPERACAO");
      setFormData({
        codigo: response.data.codigo || "",
        nome: response.data.nome || "",
        produtoId: response.data.produtoId || "",
        loja_id: lojaIdAtual,
        tipo: response.data.tipo || "",
        statusOperacao:
          !lojaIdAtual && statusAtual === "EM_OPERACAO" ? "PARADA" : statusAtual,
        motivoParada: response.data.motivoParada || "",
        // ?? e não ||: capacidade 0 é válida e não pode virar campo vazio
        capacidadePadrao: response.data.capacidadePadrao ?? "",
        custoAquisicao: numeroParaCentavos(response.data.custoAquisicao),
        geradoraReceita:
          response.data.geradoraReceita === undefined || response.data.geradoraReceita
            ? "sim"
            : "nao",
        categoriaGeradora: (response.data.categoriaGeradora || "MAQUINA").toLowerCase(),
        telemetria: response.data.telemetria || "",
        valorFicha: response.data.valorFicha || "",
        valorJogada: response.data.valorJogada || "",
        modoFichas: response.data.fichasNecessarias ? "fixada" : "indefinido",
        fichasNecessarias: response.data.fichasNecessarias || "",
        // Inteiro (o banco guarda "21.00")
        jogadasBoasPorPelucia: Number(response.data.jogadasBoasPorPelucia)
          ? String(Math.round(Number(response.data.jogadasBoasPorPelucia)))
          : "",
        percentualAlertaEstoque: response.data.percentualAlertaEstoque || 20,
        localizacao: response.data.localizacao || "",
        auditoria: response.data.auditoria ? "sim" : "nao",
        semPremio: response.data.entregaPremio === false,
        variosProdutos: (response.data.produtosDaMaquina || []).length > 0,
        produtosDaMaquina: (response.data.produtosDaMaquina || []).map((item) => ({
          produtoId: item.produtoId,
          padrao: item.padrao ?? "",
        })),
        ativo: response.data.ativo !== undefined ? response.data.ativo : true,
      });
    } catch (error) {
      setError(
        "Erro ao carregar máquina: " +
          (error.response?.data?.error || error.message)
      );
    } finally {
      setLoadingData(false);
    }
  };

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    const novosDados = {
      ...formData,
      [name]: type === "checkbox" ? checked : value,
    };
    if (name === "custoAquisicao") {
      novosDados.custoAquisicao = value.replace(/\D/g, "");
    }
    if (name === "loja_id" && !value && novosDados.statusOperacao === "EM_OPERACAO") {
      novosDados.statusOperacao = "PARADA";
    }
    if (name === "statusOperacao" && value !== "PARADA") {
      novosDados.motivoParada = "";
    }
    if (name === "modoFichas" && value === "indefinido") {
      novosDados.fichasNecessarias = "";
    }
    if (name === "geradoraReceita" && value === "nao") {
      novosDados.categoriaGeradora = "maquina";
      novosDados.telemetria = "";
      novosDados.valorJogada = "";
      if (novosDados.nome === "Ficha") novosDados.nome = "";
    }
    // Não entrega prêmio: sem produto e sem jogadas por prêmio
    if (name === "semPremio" && checked) {
      novosDados.nome = "";
      novosDados.produtoId = "";
      novosDados.jogadasBoasPorPelucia = "";
      novosDados.variosProdutos = false;
      novosDados.produtosDaMaquina = [];
      // Sem prêmio: capacidade 0 (os prêmios na máquina o servidor zera ao salvar)
      novosDados.capacidadePadrao = "0";
    }
    // Mais de um produto: começa com o produto que já estava escolhido
    if (name === "variosProdutos") {
      if (checked && !novosDados.produtosDaMaquina.length) {
        const atual =
          produtos.find((p) => p.id === novosDados.produtoId) ||
          produtos.find((p) => p.nome === novosDados.nome);
        novosDados.produtosDaMaquina = [
          { produtoId: atual ? atual.id : "", padrao: "" },
          { produtoId: "", padrao: "" },
        ];
      }
      if (!checked) {
        const primeiro = produtos.find((p) => p.id === novosDados.produtosDaMaquina[0]?.produtoId);
        if (primeiro) {
          novosDados.nome = primeiro.nome;
          novosDados.produtoId = primeiro.id;
        }
        novosDados.produtosDaMaquina = [];
      }
    }
    if (name === "categoriaGeradora" && value === "trocadora") {
      novosDados.nome = "Ficha";
      novosDados.produtoId = "";
      novosDados.jogadasBoasPorPelucia = "";
      novosDados.valorJogada = "";
    }
    if (name === "categoriaGeradora" && value === "maquina") {
      if (novosDados.nome === "Ficha") novosDados.nome = "";
      novosDados.valorFicha = "";
      novosDados.modoFichas = "indefinido";
      novosDados.fichasNecessarias = "";
    }
    if (name === "tipo" && value) {
      const tipoEscolhido = tiposMaquina.find((t) => t.nome === value);
      if (tipoEscolhido) {
        novosDados.capacidadePadrao = String(tipoEscolhido.capacidadePadrao);
      }
    }
    setFormData({
      ...novosDados,
    });
  };

  // Lista de produtos (máquina com mais de um produto)
  const mudarProdutoDaMaquina = (indice, campo, valor) =>
    setFormData((atual) => ({
      ...atual,
      produtosDaMaquina: atual.produtosDaMaquina.map((item, i) =>
        i === indice ? { ...item, [campo]: valor } : item,
      ),
    }));
  const adicionarProdutoDaMaquina = () =>
    setFormData((atual) => ({
      ...atual,
      produtosDaMaquina: [...atual.produtosDaMaquina, { produtoId: "", padrao: "" }],
    }));
  const removerProdutoDaMaquina = (indice) =>
    setFormData((atual) => ({
      ...atual,
      produtosDaMaquina: atual.produtosDaMaquina.filter((_, i) => i !== indice),
    }));

  const gerarCodigoMaquina = async () => {
    setGerandoCodigo(true);
    setError("");
    try {
      const response = await api.get("/maquinas?incluirInativas=true");
      const codigosExistentes = new Set(
        response.data.map((m) => (m.codigo || "").trim().toUpperCase())
      );
      let numero = 1010;
      let novoCodigo;
      do {
        novoCodigo = String(numero).padStart(4, "0");
        numero += 1;
      } while (codigosExistentes.has(novoCodigo));
      setFormData((prev) => ({ ...prev, codigo: novoCodigo }));
    } catch (error) {
      setError(
        "Erro ao gerar código: " +
          (error.response?.data?.error || error.message)
      );
    } finally {
      setGerandoCodigo(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      // Validação adicional
      console.log("FormData completo:", formData); // Debug
      console.log(
        "loja_id:",
        formData.loja_id,
        "tipo:",
        typeof formData.loja_id
      ); // Debug

      if (novaAvulsa.ativo && !novaAvulsa.shoppingId) {
        setError("Escolha o shopping da máquina avulsa.");
        setLoading(false);
        return;
      }

      if (!formData.loja_id && !novaAvulsa.ativo && formData.statusOperacao === "EM_OPERACAO") {
        setError("Máquina no Depósito Principal não pode ficar em operação.");
        setLoading(false);
        return;
      }

      if (!formData.codigo || formData.codigo.trim() === "") {
        setError("Por favor, informe o código da máquina");
        setLoading(false);
        return;
      }

      if (
        formData.statusOperacao === "PARADA" &&
        (!formData.motivoParada || formData.motivoParada.trim() === "")
      ) {
        setError("Por favor, informe o motivo da máquina estar parada.");
        setLoading(false);
        return;
      }

      if (
        formData.modoFichas === "fixada" &&
        (!formData.fichasNecessarias || parseInt(formData.fichasNecessarias, 10) < 1)
      ) {
        setError("Informe a quantidade de fichas fixada.");
        setLoading(false);
        return;
      }

      const ehTrocadora =
        formData.geradoraReceita === "sim" && formData.categoriaGeradora === "trocadora";
      const ehMaquina =
        formData.geradoraReceita === "sim" && formData.categoriaGeradora === "maquina";
      const semPremio = formData.semPremio && !ehTrocadora;
      const usaVariosProdutos = formData.variosProdutos && !semPremio && !ehTrocadora;
      const listaProdutos = usaVariosProdutos
        ? formData.produtosDaMaquina.filter((item) => item.produtoId)
        : [];
      if (usaVariosProdutos && listaProdutos.length < 2) {
        setError('Escolha pelo menos 2 produtos (ou desmarque "Máquina tem mais de um produto").');
        setLoading(false);
        return;
      }

      if (ehTrocadora && (!formData.valorFicha || parseFloat(formData.valorFicha) <= 0)) {
        setError("Informe o valor da ficha para a trocadora.");
        setLoading(false);
        return;
      }

      if (ehMaquina && (!formData.valorJogada || parseFloat(formData.valorJogada) <= 0)) {
        setError("Informe o valor da jogada para a máquina.");
        setLoading(false);
        return;
      }

      const data = {
        codigo: formData.codigo.trim(),
        nome: formData.nome.trim(),
        produtoId: produtoEscolhido?.id || formData.produtoId || null,
        lojaId: formData.loja_id || null,
        tipo: formData.tipo?.trim() || null,
        statusOperacao: formData.statusOperacao || "EM_OPERACAO",
        motivoParada:
          formData.statusOperacao === "PARADA"
            ? formData.motivoParada?.trim() || null
            : null,
        capacidadePadrao: semPremio ? 0 : parseInt(formData.capacidadePadrao, 10) || 0,
        custoAquisicao: centavosParaNumero(formData.custoAquisicao),
        geradoraReceita: formData.geradoraReceita === "sim",
        categoriaGeradora:
          formData.geradoraReceita === "sim"
            ? formData.categoriaGeradora.toUpperCase()
            : null,
        telemetria:
          formData.geradoraReceita === "sim" && formData.categoriaGeradora === "maquina"
            ? formData.telemetria?.trim() || null
            : null,
        valorFicha: parseFloat(formData.valorFicha) || 0,
        valorJogada: ehMaquina ? parseFloat(formData.valorJogada) || null : null,
        fichasNecessarias:
          formData.modoFichas === "fixada"
            ? parseInt(formData.fichasNecessarias, 10) || null
            : null,
        jogadasBoasPorPelucia:
          !semPremio && formData.jogadasBoasPorPelucia !== ""
            ? Math.round(Number(formData.jogadasBoasPorPelucia))
            : null,
        percentualAlertaEstoque:
          parseInt(formData.percentualAlertaEstoque, 10) || 20,
        localizacao: formData.localizacao?.trim() || null,
        auditoria: formData.auditoria === "sim",
        entregaPremio: !semPremio,
        produtosDaMaquina: listaProdutos.map((item) => ({
          produtoId: item.produtoId,
          padrao: item.padrao === "" ? null : parseInt(item.padrao, 10),
        })),
        ativo: formData.ativo,
        ...(novaAvulsa.ativo
          ? { lojaId: null, novaAvulsa: { shoppingId: novaAvulsa.shoppingId, nome: nomeAvulsa } }
          : {}),
      };

      console.log("Dados enviados:", JSON.stringify(data, null, 2)); // Debug detalhado

      if (isEdit) {
        await api.put(`/maquinas/${id}`, data);
        setSuccess("Máquina atualizada com sucesso!");
      } else {
        await api.post("/maquinas", data);
        setSuccess("Máquina criada com sucesso!");
      }

      setTimeout(() => navigate("/visao-maquinas"), 1500);
    } catch (error) {
      setError(error.response?.data?.error || "Erro ao salvar máquina");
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
          title={isEdit ? "Editar Máquina" : "Nova Máquina"}
          subtitle={
            isEdit
              ? "Atualize as informações da máquina"
              : "Cadastre uma nova máquina no sistema"
          }
          icon="🎰"
        />

        {error && (
          <AlertBox type="error" message={error} onClose={() => setError("")} />
        )}
        {success && <AlertBox type="success" message={success} />}

        <div className="card-gradient">
          <form onSubmit={handleSubmit} className="space-y-6">
            {/* Informações Básicas */}
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                <svg
                  className="w-5 h-5 text-primary"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z"
                    clipRule="evenodd"
                  />
                </svg>
                Informações Básicas
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Código da Máquina *
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      name="codigo"
                      value={formData.codigo}
                      onChange={handleChange}
                      className="input-field"
                      placeholder="Ex: MAQ-001"
                      required
                    />
                    <button
                      type="button"
                      onClick={gerarCodigoMaquina}
                      className="btn-secondary whitespace-nowrap"
                      disabled={gerandoCodigo}
                      title="Gera automaticamente um código numérico de 4 dígitos (a partir de 1010) que ainda não está em uso"
                    >
                      {gerandoCodigo ? "Gerando..." : "Gerar código"}
                    </button>
                  </div>
                </div>

                {!(
                  formData.geradoraReceita === "sim" &&
                  formData.categoriaGeradora === "trocadora"
                ) && (
                  <div className={formData.variosProdutos && !formData.semPremio ? "md:col-span-2" : ""}>
                    {!formData.semPremio && (
                      <label className="mb-2 flex cursor-pointer items-center gap-2 text-sm font-semibold text-gray-700">
                        <input
                          type="checkbox"
                          name="variosProdutos"
                          checked={formData.variosProdutos}
                          onChange={handleChange}
                          className="h-4 w-4 accent-orange-600"
                        />
                        Máquina tem mais de um produto
                      </label>
                    )}
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      {formData.semPremio ? "Produto" : formData.variosProdutos ? "Produtos *" : "Produto *"}
                    </label>
                    {formData.semPremio ? (
                      <p className="input-field bg-gray-50 text-gray-500">
                        Sem prêmio
                      </p>
                    ) : formData.variosProdutos ? (
                      <div className="space-y-2">
                        {formData.produtosDaMaquina.map((item, indice) => (
                          <div key={indice} className="flex items-start gap-2">
                            <div className="flex-1">
                              <SelectBusca
                                opcoes={produtos
                                  .filter(
                                    (produto) =>
                                      produto.id === item.produtoId ||
                                      !formData.produtosDaMaquina.some((outro) => outro.produtoId === produto.id),
                                  )
                                  .map((produto) => ({
                                    valor: produto.id,
                                    rotulo: nomeProduto(produto),
                                    detalhe: produto.codigo || undefined,
                                  }))}
                                valor={item.produtoId}
                                aoMudar={(valorEscolhido) => mudarProdutoDaMaquina(indice, "produtoId", valorEscolhido)}
                                opcaoVazia="Selecione o produto"
                                placeholder="Buscar produto (nome ou SKU)"
                              />
                            </div>
                            <input
                              type="number"
                              min="0"
                              value={item.padrao}
                              onChange={(e) => mudarProdutoDaMaquina(indice, "padrao", e.target.value)}
                              className="input-field w-28"
                              placeholder="Padrão"
                              title="Padrão (opcional): quantos desse produto a máquina deve ter"
                            />
                            <button
                              type="button"
                              onClick={() => removerProdutoDaMaquina(indice)}
                              className="mt-2 rounded-lg px-2 py-1 text-sm font-bold text-red-600 hover:bg-red-50"
                              title="Remover produto"
                            >
                              ✕
                            </button>
                          </div>
                        ))}
                        <button type="button" onClick={adicionarProdutoDaMaquina} className="btn-secondary">
                          + Adicionar produto
                        </button>
                        <p className="text-xs text-gray-500">
                          Padrão é opcional: quantos de cada produto a máquina deve ter. Na movimentação, sugere quanto abastecer de cada um.
                        </p>
                      </div>
                    ) : (
                    <SelectBusca
                      opcoes={[
                        // Máquina antiga ainda sem produto ligado: mostra o nome que tem
                        ...(produtoEscolhido || !formData.nome
                          ? []
                          : [{ valor: VALOR_NOME_ANTIGO, rotulo: formData.nome, detalhe: "sem produto ligado: escolha" }]),
                        ...produtos.map((produto) => ({
                          valor: produto.id,
                          rotulo: nomeProduto(produto),
                          detalhe: produto.codigo || undefined,
                        })),
                      ]}
                      valor={produtoEscolhido ? produtoEscolhido.id : formData.nome ? VALOR_NOME_ANTIGO : ""}
                      aoMudar={(valorEscolhido) => {
                        if (valorEscolhido === VALOR_NOME_ANTIGO) return;
                        const produto = produtos.find((p) => p.id === valorEscolhido);
                        setFormData((atual) => ({
                          ...atual,
                          produtoId: produto ? produto.id : "",
                          nome: produto ? produto.nome : "",
                        }));
                      }}
                      opcaoVazia="Selecione o produto"
                      placeholder="Buscar produto (nome ou SKU)"
                      required
                    />
                    )}
                    <label className="mt-2 flex cursor-pointer items-center gap-2 text-sm font-semibold text-gray-700">
                      <input
                        type="checkbox"
                        name="semPremio"
                        checked={formData.semPremio}
                        onChange={handleChange}
                        className="h-4 w-4 accent-orange-600"
                      />
                      Máquina não entrega prêmio
                    </label>
                    {formData.semPremio && (
                      <p className="text-xs text-gray-500 mt-1">
                        Na movimentação ela não terá abastecimento nem contador OUT.
                        Capacidade e prêmios na máquina ficam em 0.
                      </p>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Geradora de Receita
                  </label>
                  <select
                    name="geradoraReceita"
                    value={formData.geradoraReceita}
                    onChange={handleChange}
                    className="select-field"
                  >
                    <option value="sim">Sim</option>
                    <option value="nao">Não</option>
                  </select>
                  <p className="text-xs text-gray-500 mt-1">
                    Se a máquina gera receita diretamente (ficha/venda)
                  </p>
                </div>

                {formData.geradoraReceita === "sim" && (
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Trocadora ou Máquina *
                    </label>
                    <select
                      name="categoriaGeradora"
                      value={formData.categoriaGeradora}
                      onChange={handleChange}
                      className="select-field"
                      required
                    >
                      <option value="maquina">Máquina</option>
                      <option value="trocadora">Trocadora</option>
                    </select>
                    <p className="text-xs text-gray-500 mt-1">
                      Trocadora só troca dinheiro por fichas; Máquina é a de
                      jogo/prêmio (não tem ficha própria, o sistema usa o
                      contador IN registrado nas coletas)
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Loja
                  </label>
                  {novaAvulsa.ativo ? (
                    <p className="rounded-lg bg-violet-50 p-2 text-sm text-violet-800">
                      🎮 Vai virar a máquina avulsa <b>{nomeAvulsa || "…"}</b> ao salvar.
                    </p>
                  ) : (
                    <SelectBusca
                      opcoes={lojas.map((loja) => ({ valor: loja.id, rotulo: rotuloPonto(loja) }))}
                      valor={formData.loja_id}
                      aoMudar={(valorEscolhido) => handleChange({ target: { value: valorEscolhido, name: "loja_id", type: "select-one" } })}
                      opcaoVazia="📦 Depósito Principal"
                      placeholder="📦 Depósito Principal"
                    />
                  )}
                  {!lojaAtualEhAvulsa && (
                    <label className="mt-2 flex items-center gap-2 text-sm font-semibold text-violet-800">
                      <input
                        type="checkbox"
                        checked={novaAvulsa.ativo}
                        onChange={(e) => setNovaAvulsa((a) => ({ ...a, ativo: e.target.checked }))}
                      />
                      🎮 Virar máquina avulsa (solta no shopping)
                    </label>
                  )}
                </div>

                {novaAvulsa.ativo && (
                  <div className="md:col-span-2 grid grid-cols-1 gap-3 rounded-xl border border-violet-200 bg-violet-50/50 p-3 md:grid-cols-2">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">Shopping *</label>
                      <SelectBusca
                        opcoes={shoppings.map((s) => ({ valor: s.id, rotulo: s.nome, detalhe: s.cidade || "" }))}
                        valor={novaAvulsa.shoppingId}
                        aoMudar={(shoppingId) => setNovaAvulsa((a) => ({ ...a, shoppingId: shoppingId || "" }))}
                        placeholder="Buscar shopping..."
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">Nome do ponto avulso</label>
                      <input
                        className="input-field"
                        maxLength={100}
                        value={novaAvulsa.nome}
                        onChange={(e) => setNovaAvulsa((a) => ({ ...a, nome: e.target.value }))}
                        placeholder={`Avulsa ${formData.codigo.trim()}`.trim()}
                      />
                    </div>
                    <p className="md:col-span-2 text-xs text-gray-600">
                      Ao salvar, o sistema cria a máquina avulsa nesse shopping (com o endereço dele) e põe esta máquina nela. Contrato, estoque emprestado e valor da ficha você ajusta depois em Lojas.
                    </p>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Status operacional *
                  </label>
                  <select
                    name="statusOperacao"
                    value={formData.statusOperacao || "EM_OPERACAO"}
                    onChange={handleChange}
                    className="select-field"
                    required
                  >
                    <option value="EM_OPERACAO" disabled={!formData.loja_id && !novaAvulsa.ativo}>
                      Em operação
                    </option>
                    <option value="EM_MANUTENCAO">Em manutenção</option>
                    <option value="PRONTA_PARA_SAIDA">Pronta para saída</option>
                    <option value="PARADA">Parada</option>
                  </select>
                </div>

                {formData.statusOperacao === "PARADA" && (
                  <div className="md:col-span-2">
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Motivo da máquina estar parada *
                    </label>
                    <textarea
                      name="motivoParada"
                      value={formData.motivoParada}
                      onChange={handleChange}
                      className="input-field"
                      rows="2"
                      placeholder="Ex: Aguardando peça de reposição, garra quebrada, sem local para instalar..."
                      required
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Esse motivo aparece junto com o status "Parada" nas telas de máquinas, para deixar claro o porquê.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Configurações */}
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                <svg
                  className="w-5 h-5 text-primary"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path d="M3 1a1 1 0 000 2h1.22l.305 1.222a.997.997 0 00.01.042l1.358 5.43-.893.892C3.74 11.846 4.632 14 6.414 14H15a1 1 0 000-2H6.414l1-1H14a1 1 0 00.894-.553l3-6A1 1 0 0017 3H6.28l-.31-1.243A1 1 0 005 1H3zM16 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM6.5 18a1.5 1.5 0 100-3 1.5 1.5 0 000 3z" />
                </svg>
                Configurações
              </h3>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Tipo de Máquina
                  </label>
                  <SelectBusca
                    opcoes={[
                      ...(formData.tipo &&
                      !tiposMaquina.some((t) => t.nome === formData.tipo)
                        ? [{ valor: formData.tipo, rotulo: formData.tipo }]
                        : []),
                      ...tiposMaquina.map((tipo) => ({ valor: tipo.nome, rotulo: tipo.nome ?? "" })),
                    ]}
                    valor={formData.tipo}
                    aoMudar={(valorEscolhido) =>
                      handleChange({ target: { name: "tipo", value: valorEscolhido, type: "text" } })
                    }
                    opcaoVazia="Selecione o tipo"
                    placeholder="Buscar tipo"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Escolher um tipo preenche a Capacidade Padrão
                    automaticamente (ainda dá pra ajustar depois).
                  </p>
                </div>

                {formData.geradoraReceita === "sim" &&
                  formData.categoriaGeradora === "maquina" && (
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Telemetria
                      </label>
                      <input
                        type="text"
                        name="telemetria"
                        value={formData.telemetria}
                        onChange={handleChange}
                        className="input-field"
                        placeholder="Digite ou selecione uma telemetria existente"
                        list="telemetrias-existentes"
                      />
                      <datalist id="telemetrias-existentes">
                        {telemetrias.map((valor) => (
                          <option key={valor} value={valor} />
                        ))}
                      </datalist>
                      <p className="text-xs text-gray-500 mt-1">
                        Identificador de telemetria da máquina. Digite um novo ou
                        clique para selecionar um já usado em outra máquina.
                      </p>
                    </div>
                  )}

                {!formData.semPremio && (
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Capacidade Padrão *
                  </label>
                  <input
                    type="number"
                    name="capacidadePadrao"
                    value={formData.capacidadePadrao}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="Ex: 100"
                    min="0"
                    required
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Capacidade máxima de produtos
                  </p>
                </div>
                )}

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Custo de aquisição (R$)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    name="custoAquisicao"
                    value={centavosParaExibicao(formData.custoAquisicao)}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="Ex: 3.500,00 (opcional)"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Quanto custou a máquina — opcional, aparece na Visão das
                    Máquinas
                  </p>
                </div>

                {!(
                  formData.geradoraReceita === "sim" &&
                  formData.categoriaGeradora === "maquina"
                ) && (
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Valor da Ficha (R$){" "}
                      {formData.geradoraReceita === "sim" &&
                        formData.categoriaGeradora === "trocadora" &&
                        "*"}
                    </label>
                    <CampoDinheiro
                      name="valorFicha"
                      value={formData.valorFicha}
                      onChange={handleChange}
                      placeholder="Ex: 2,00"
                      required={
                        formData.geradoraReceita === "sim" &&
                        formData.categoriaGeradora === "trocadora"
                      }
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Valor cobrado por ficha
                    </p>
                  </div>
                )}

                {formData.geradoraReceita === "sim" &&
                  formData.categoriaGeradora === "maquina" && (
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Valor da Jogada (R$) *
                      </label>
                      <CampoDinheiro
                        name="valorJogada"
                        value={formData.valorJogada}
                        onChange={handleChange}
                        placeholder="Ex: 2,00"
                        required
                      />
                      <p className="text-xs text-gray-500 mt-1">
                        Valor em R$ de cada jogada, usado junto com o contador
                        IN pra calcular quantas jogadas saíram no período
                      </p>
                    </div>
                  )}

                {!(
                  formData.geradoraReceita === "sim" &&
                  formData.categoriaGeradora === "maquina"
                ) && (
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      🎫 Quantidade de Fichas
                    </label>
                    <select
                      name="modoFichas"
                      value={formData.modoFichas}
                      onChange={handleChange}
                      className="select-field"
                    >
                      <option value="indefinido">Indefinido</option>
                      <option value="fixada">Fixada</option>
                    </select>
                    <p className="text-xs text-gray-500 mt-1">
                      Se a quantidade de fichas para liberar uma jogada é fixa ou ainda não definida
                    </p>
                  </div>
                )}

                {formData.modoFichas === "fixada" &&
                  !(
                    formData.geradoraReceita === "sim" &&
                    formData.categoriaGeradora === "maquina"
                  ) && (
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Fichas para Jogar *
                    </label>
                    <input
                      type="number"
                      name="fichasNecessarias"
                      value={formData.fichasNecessarias}
                      onChange={handleChange}
                      className="input-field"
                      placeholder="Ex: 1"
                      min="1"
                      required
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Quantas fichas são necessárias para liberar uma jogada
                    </p>
                  </div>
                )}

                {!formData.semPremio && !(
                  formData.geradoraReceita === "sim" &&
                  formData.categoriaGeradora === "trocadora"
                ) && (
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Jogadas por Prêmio
                    </label>
                    <input
                      type="number"
                      name="jogadasBoasPorPelucia"
                      value={formData.jogadasBoasPorPelucia}
                      onChange={handleChange}
                      className="input-field"
                      placeholder="Ex: 10"
                      min="0"
                      step="1"
                      inputMode="numeric"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Regulagem técnica: quantas jogadas, em média, geram 1 prêmio
                    </p>
                  </div>
                )}

                {!formData.semPremio && (
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Alerta de Estoque (%)
                  </label>
                  <input
                    type="number"
                    name="percentualAlertaEstoque"
                    value={formData.percentualAlertaEstoque}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="Ex: 20"
                    min="0"
                    max="100"
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Percentual mínimo para alerta (padrão: 20%)
                  </p>
                </div>
                )}

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Auditoria
                  </label>
                  <select
                    name="auditoria"
                    value={formData.auditoria}
                    onChange={handleChange}
                    className="select-field"
                  >
                    <option value="nao">Não</option>
                    <option value="sim">Sim</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Informações Adicionais */}
            <div>
              <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                <svg
                  className="w-5 h-5 text-primary"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M4 4a2 2 0 012-2h8a2 2 0 012 2v12a1 1 0 110 2h-3a1 1 0 01-1-1v-2a1 1 0 00-1-1H9a1 1 0 00-1 1v2a1 1 0 01-1 1H4a1 1 0 110-2V4zm3 1h2v2H7V5zm2 4H7v2h2V9zm2-4h2v2h-2V5zm2 4h-2v2h2V9z"
                    clipRule="evenodd"
                  />
                </svg>
                Localização
              </h3>

              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Localização na Loja
                  </label>
                  <textarea
                    name="localizacao"
                    value={formData.localizacao}
                    onChange={handleChange}
                    className="input-field"
                    rows="3"
                    placeholder="Ex: Entrada principal, lado direito próximo ao balcão..."
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    Descrição da localização da máquina na loja
                  </p>
                </div>
              </div>
            </div>

            {/* Botões */}
            <div className="flex gap-4 justify-end pt-6 border-t border-gray-200">
              <button
                type="button"
                onClick={() => navigate("/visao-maquinas")}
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
                    {isEdit ? "Atualizar Máquina" : "Criar Máquina"}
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
