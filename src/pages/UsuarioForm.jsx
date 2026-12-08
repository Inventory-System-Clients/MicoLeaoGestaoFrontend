import { useState, useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { obterPerfil, usePerfis } from "../utils/perfis";
import { useAuth } from "../contexts/AuthContext";
import { Navbar } from "../components/Navbar";
import { AcessosUsuario } from "../components/AcessosUsuario";
import api from "../services/api";
import { CamposPontoUsuario } from "../components/CamposPontoUsuario";
import { PONTO_VAZIO, pontoDoUsuario, pontoParaApi } from "../utils/pontoUsuario";
import { filtrarLojasOperacionais } from "../utils/lojas";


export function UsuarioForm() {
  const { id } = useParams();
  const navigate = useNavigate();
  const isEdit = !!id;
  const { usuario: eu } = useAuth();
  const perfis = usePerfis();

  const [formData, setFormData] = useState({
    nome: "",
    email: "",
    senha: "",
    confirmarSenha: "",
    telefone: "",
    role: "FUNCIONARIO",
    lojasPermitidas: [],
    chefeSetor: false,
  });

  // Ponto: escala, jornada, salário e diária
  const [ponto, setPonto] = useState(PONTO_VAZIO);

  // Ajustes de acesso sobre o padrão do perfil (dar/tirar ações)
  const [ajustesAcesso, setAjustesAcesso] = useState({
    adicionadas: [],
    removidas: [],
    limites: {},
  });

  const [lojas, setLojas] = useState([]);
  const [loading, setLoading] = useState(isEdit);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    carregarLojas();
    if (isEdit) {
      carregarUsuario();
    }
  }, [id]);

  const carregarLojas = async () => {
    try {
      const response = await api.get("/lojas");
      setLojas(filtrarLojasOperacionais(response.data));
    } catch (error) {
      console.error("Erro ao carregar lojas:", error);
    }
  };

  const carregarUsuario = async () => {
    try {
      const response = await api.get(`/usuarios/${id}`);
      const usuario = response.data;

      setFormData({
        nome: usuario.nome,
        email: usuario.email,
        senha: "",
        confirmarSenha: "",
        telefone: usuario.telefone || "",
        role: usuario.role,
        lojasPermitidas: usuario.permissoesLojas?.map((p) => p.lojaId) || [],
        chefeSetor: Boolean(usuario.chefeSetor),
      });
      setPonto(pontoDoUsuario(usuario));
      setAjustesAcesso({
        adicionadas: usuario.acessosPersonalizados?.adicionadas || [],
        removidas: usuario.acessosPersonalizados?.removidas || [],
        limites: usuario.acessosPersonalizados?.limites || {},
      });
    } catch (error) {
      setError("Erro ao carregar usuário");
    } finally {
      setLoading(false);
    }
  };

  // Perfil escolhido (cadastro de perfis): Admin/Dev não batem ponto nem têm
  // ajustes; quem não entra em todas as lojas escolhe as lojas aqui
  const perfilEscolhido = obterPerfil(formData.role);
  const acessoTotal = Boolean(perfilEscolhido.acessoTotal);
  const escolheLojas = !acessoTotal && !perfilEscolhido.todasAsLojas;
  // Só quem tem acesso total dá perfil de acesso total
  const euTotal = Boolean(eu?.acessos?.total) || Boolean(obterPerfil(eu?.role).acessoTotal);
  const perfisParaEscolher = perfis.filter(
    (perfil) => euTotal || !perfil.acessoTotal || perfil.valor === formData.role,
  );

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  const handleLojaChange = (lojaId) => {
    const lojasAtuais = [...formData.lojasPermitidas];
    const index = lojasAtuais.indexOf(lojaId);

    if (index > -1) {
      lojasAtuais.splice(index, 1);
    } else {
      lojasAtuais.push(lojaId);
    }

    setFormData({ ...formData, lojasPermitidas: lojasAtuais });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    // Validações
    if (!isEdit && (!formData.senha || formData.senha.length < 6)) {
      setError("A senha deve ter no mínimo 6 caracteres");
      return;
    }

    if (!isEdit && formData.senha !== formData.confirmarSenha) {
      setError("As senhas não coincidem");
      return;
    }

    if (
      isEdit &&
      formData.senha &&
      formData.senha !== formData.confirmarSenha
    ) {
      setError("As senhas não coincidem");
      return;
    }

    if (
      escolheLojas &&
      perfilEscolhido.trabalhaEmLojas &&
      formData.lojasPermitidas.length === 0
    ) {
      setError("Escolha pelo menos uma loja para este usuário");
      return;
    }

    setSubmitting(true);

    try {
      const data = {
        nome: formData.nome,
        email: formData.email,
        telefone: formData.telefone,
        role: formData.role,
        chefeSetor: formData.chefeSetor,
        // Admin e Desenvolvedor não batem ponto
        ...(acessoTotal ? {} : pontoParaApi(ponto)),
        lojasPermitidas: escolheLojas
          ? formData.lojasPermitidas
          : [],
      };

      // Só incluir senha se foi preenchida
      if (formData.senha) {
        data.senha = formData.senha;
      }

      let usuarioId = id;
      if (isEdit) {
        await api.put(`/usuarios/${id}`, data);
      } else {
        const response = await api.post("/usuarios", data);
        usuarioId = response.data?.id;
      }

      // Admin e Desenvolvedor têm acesso total: não guardam ajustes
      if (usuarioId && !acessoTotal) {
        await api.put(`/usuarios/${usuarioId}/acessos`, ajustesAcesso);
      }

      navigate("/usuarios");
    } catch (error) {
      setError(
        error.response?.data?.error ||
          `Erro ao ${isEdit ? "atualizar" : "criar"} usuário`
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background-light">
        <Navbar />
        <div className="flex items-center justify-center h-96">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background-light">
      <Navbar />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-6">
          <button
            onClick={() => navigate("/usuarios")}
            className="text-gray-600 hover:text-gray-900 flex items-center"
          >
            ← Voltar
          </button>
        </div>

        <div className="card">
          <h1 className="text-2xl font-bold text-gray-900 mb-6">
            {isEdit ? "Editar Usuário" : "Novo Usuário"}
          </h1>

          <form onSubmit={handleSubmit} className="space-y-6">
            {error && (
              <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
                {error}
              </div>
            )}

            {/* Dados Básicos */}
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-4">
                Dados Básicos
              </h2>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Nome Completo *
                  </label>
                  <input
                    type="text"
                    name="nome"
                    value={formData.nome}
                    onChange={handleChange}
                    className="input-field"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Email *
                  </label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    className="input-field"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Telefone
                  </label>
                  <input
                    type="tel"
                    name="telefone"
                    value={formData.telefone}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="(11) 99999-9999"
                  />
                </div>
              </div>
            </div>

            {/* Senha */}
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-4">
                {isEdit ? "Alterar Senha (opcional)" : "Senha"}
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Senha {!isEdit && "*"}
                  </label>
                  <input
                    type="password"
                    name="senha"
                    value={formData.senha}
                    onChange={handleChange}
                    className="input-field"
                    placeholder="Mínimo 6 caracteres"
                    required={!isEdit}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Confirmar Senha {!isEdit && "*"}
                  </label>
                  <input
                    type="password"
                    name="confirmarSenha"
                    value={formData.confirmarSenha}
                    onChange={handleChange}
                    className="input-field"
                    required={!isEdit || formData.senha}
                  />
                </div>
              </div>
            </div>

            {/* Perfil */}
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-4">
                Perfil de Acesso
              </h2>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Tipo de Usuário *
                </label>
                <select
                  name="role"
                  value={formData.role}
                  onChange={handleChange}
                  className="input-field"
                  required
                >
                  {perfisParaEscolher.map((perfil) => (
                    <option key={perfil.valor} value={perfil.valor}>
                      {perfil.nome}
                    </option>
                  ))}
                </select>
                <p className="mt-2 text-sm text-gray-500">
                  {obterPerfil(formData.role).descricao}
                </p>
                {!acessoTotal && (
                  <label className="mt-4 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <input
                      type="checkbox"
                      checked={formData.chefeSetor}
                      onChange={(e) => setFormData({ ...formData, chefeSetor: e.target.checked })}
                      className="mt-1 h-4 w-4"
                    />
                    <span>
                      <span className="block text-sm font-bold text-gray-900">👑 Chefe do setor ({obterPerfil(formData.role).nome})</span>
                      <span className="block text-xs text-gray-600">
                        Manutenção mandada para o setor: ele pode fazer ou escolher quem do setor vai fazer. Também vê o alerta de jogadas por prêmio fora do esperado.
                      </span>
                    </span>
                  </label>
                )}
              </div>
            </div>

            {!acessoTotal && (
              <div>
                <h2 className="text-lg font-semibold text-gray-900 mb-4">⏱️ Ponto e salário</h2>
                <CamposPontoUsuario valor={ponto} aoMudar={setPonto} />
              </div>
            )}

            {!acessoTotal && perfilEscolhido.todasAsLojas && (
              <div>
                <h2 className="text-lg font-semibold text-gray-900 mb-4">
                  Lojas Autorizadas
                </h2>
                <div className="border border-gray-300 rounded-lg p-4 bg-gray-50">
                  <p className="text-sm font-semibold text-gray-900">
                    Todas as lojas
                  </p>
                  <p className="mt-1 text-sm text-gray-600">
                    Este perfil recebe acesso automatico a todas as lojas.
                  </p>
                </div>
              </div>
            )}

            {/* Lojas Permitidas: perfis que não entram em todas as lojas */}
            {escolheLojas && (
              <div>
                <h2 className="text-lg font-semibold text-gray-900 mb-4">
                  Lojas Autorizadas{perfilEscolhido.trabalhaEmLojas ? " *" : ""}
                </h2>

                <div className="space-y-2 max-h-64 overflow-y-auto border border-gray-300 rounded-lg p-4">
                  {lojas.map((loja) => (
                    <label
                      key={loja.id}
                      className="flex items-center space-x-3 p-2 hover:bg-gray-50 rounded cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={formData.lojasPermitidas.includes(loja.id)}
                        onChange={() => handleLojaChange(loja.id)}
                        className="h-4 w-4 text-primary focus:ring-primary border-gray-300 rounded"
                      />
                      <span className="text-gray-900">{loja.nome}</span>
                      <span className="text-sm text-gray-500">
                        {loja.cidade && `- ${loja.cidade}`}
                      </span>
                    </label>
                  ))}
                </div>

                {formData.lojasPermitidas.length > 0 && (
                  <p className="mt-2 text-sm text-gray-600">
                    {formData.lojasPermitidas.length} loja(s) selecionada(s)
                  </p>
                )}
              </div>
            )}

            {/* Acessos (padrão do perfil + ajustes deste usuário) */}
            <div>
              <h2 className="text-lg font-semibold text-gray-900 mb-4">
                Acessos
              </h2>
              <AcessosUsuario
                role={formData.role}
                chefeSetor={formData.chefeSetor}
                ajustes={ajustesAcesso}
                onChange={setAjustesAcesso}
              />
            </div>

            {/* Botões */}
            <div className="flex justify-end space-x-4 pt-6 border-t">
              <button
                type="button"
                onClick={() => navigate("/usuarios")}
                className="btn-outline"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting
                  ? isEdit
                    ? "Salvando..."
                    : "Criando..."
                  : isEdit
                  ? "Salvar Alterações"
                  : "Criar Usuário"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
