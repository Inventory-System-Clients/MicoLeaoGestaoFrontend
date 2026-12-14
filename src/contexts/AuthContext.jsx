import {
  createContext,
  useCallback,
  useContext,
  useState,
  useEffect,
} from "react";
import api from "../services/api";
import { acessoATela, carregarPerfis, pode } from "../utils/perfis";
import { contarParaFazer, pecasChegaramParaMim } from "../utils/manutencao";

export const AuthContext = createContext({});

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [loading, setLoading] = useState(true);
  const [alertasManutencaoCount, setAlertasManutencaoCount] = useState(0);
  const [minhasManutencoesPendentesCount, setMinhasManutencoesPendentesCount] =
    useState(0);
  // Manutenções minhas em que a peça pedida chegou (aviso no topo)
  const [avisosPecaChegou, setAvisosPecaChegou] = useState([]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    const usuarioSalvo = localStorage.getItem("usuario");

    if (token && usuarioSalvo) {
      setUsuario(JSON.parse(usuarioSalvo));
      api.defaults.headers.common["Authorization"] = `Bearer ${token}`;

      // Atualiza o perfil (inclusive os acessos) toda vez que o app abre,
      // pra valer o que o admin mudou desde o último login
      api
        .get("/auth/perfil")
        .then(({ data }) => {
          const atualizado = {
            id: data.id,
            nome: data.nome,
            email: data.email,
            role: data.role,
            telefone: data.telefone,
            chefeSetor: Boolean(data.chefeSetor),
            semPonto: Boolean(data.semPonto),
            acessos: data.acessos,
          };
          localStorage.setItem("usuario", JSON.stringify(atualizado));
          setUsuario(atualizado);
        })
        .catch(() => {
          // Sem rede ou token vencido: o interceptor da API cuida do 401
        });
    }

    setLoading(false);
  }, []);

  // Quem vê os alertas de movimentação (permissão "alertas.ver") vê o total
  // deles no topo; os outros veem as manutenções deles
  const veAlertas = Boolean(usuario) && pode(usuario, "alertas.ver");

  // Nomes e cores dos perfis (cadastro de perfis) assim que alguém entra
  const usuarioId = usuario?.id;
  useEffect(() => {
    if (usuarioId) carregarPerfis();
  }, [usuarioId]);

  const atualizarAlertasManutencaoCount = useCallback(async () => {
    if (!veAlertas) return;
    try {
      const response = await api.get("/alertas-movimentacao");
      const dados = response.data;
      setAlertasManutencaoCount(Array.isArray(dados) ? dados.length : 0);
    } catch {
      // Silencioso: não bloqueia a navegação por falha ao buscar alertas.
    }
  }, [veAlertas]);

  useEffect(() => {
    if (!veAlertas) return;

    const buscar = async () => {
      try {
        const response = await api.get("/alertas-movimentacao");
        const dados = response.data;
        setAlertasManutencaoCount(Array.isArray(dados) ? dados.length : 0);
      } catch {
        // Silencioso: não bloqueia a navegação por falha ao buscar alertas.
      }
    };

    buscar();
    const intervalId = setInterval(buscar, 30000);

    return () => clearInterval(intervalId);
  }, [veAlertas]);

  // Manutenções pendentes atribuídas ao próprio funcionário (responsável ou
  // na lista de quem pode visualizar/resolver) — o backend já filtra
  // /manutencoes assim para quem não é ADMIN/DESENVOLVEDOR.
  const atualizarMinhasManutencoesPendentesCount = useCallback(async () => {
    if (
      !usuario ||
      veAlertas ||
      !acessoATela(usuario, "/manutencao", true)
    )
      return;
    try {
      const response = await api.get("/manutencoes");
      const dados = response.data;
      setMinhasManutencoesPendentesCount(contarParaFazer(dados, usuario));
      setAvisosPecaChegou(pecasChegaramParaMim(dados, usuario));
    } catch {
      // Silencioso: não bloqueia a navegação por falha ao buscar manutenções.
    }
  }, [usuario, veAlertas]);

  useEffect(() => {
    if (
      !usuario ||
      veAlertas ||
      !acessoATela(usuario, "/manutencao", true)
    )
      return;

    const buscar = async () => {
      try {
        const response = await api.get("/manutencoes");
        const dados = response.data;
        setMinhasManutencoesPendentesCount(contarParaFazer(dados, usuario));
        setAvisosPecaChegou(pecasChegaramParaMim(dados, usuario));
      } catch {
        // Silencioso: não bloqueia a navegação por falha ao buscar manutenções.
      }
    };

    buscar();
    const intervalId = setInterval(buscar, 30000);

    return () => clearInterval(intervalId);
  }, [usuario, veAlertas]);

  const login = async (email, senha) => {
    try {
      const response = await api.post("/auth/login", { email, senha });
      const { token, usuario: usuarioData } = response.data;

      localStorage.setItem("token", token);
      localStorage.setItem("usuario", JSON.stringify(usuarioData));
      api.defaults.headers.common["Authorization"] = `Bearer ${token}`;

      setUsuario(usuarioData);
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error.response?.data?.error || "Erro ao fazer login",
      };
    }
  };

  const registrar = async (nome, email, senha, telefone) => {
    try {
      const response = await api.post("/auth/registrar", {
        nome,
        email,
        senha,
        telefone,
      });
      const { token, usuario: usuarioData } = response.data;

      localStorage.setItem("token", token);
      localStorage.setItem("usuario", JSON.stringify(usuarioData));
      api.defaults.headers.common["Authorization"] = `Bearer ${token}`;

      setUsuario(usuarioData);
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error.response?.data?.error || "Erro ao registrar",
      };
    }
  };

  const logout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("usuario");
    sessionStorage.removeItem("ficarNoMicoLeao");
    delete api.defaults.headers.common["Authorization"];
    setUsuario(null);
  };

  // Estritamente ADMIN/DESENVOLVEDOR: usado nas rotas `adminOnly` que o
  // Funcionário de Cadastro NÃO deve acessar (usuários, gráficos,
  // relatórios). Onde o Cadastro deve entrar, as rotas usam `roles={[...]}`
  // explicitamente em vez de `adminOnly`.
  const isAdmin = () => ["ADMIN", "DESENVOLVEDOR"].includes(usuario?.role);

  const hasRole = (...roles) => roles.includes(usuario?.role);

  return (
    <AuthContext.Provider
      value={{
        usuario,
        loading,
        login,
        registrar,
        logout,
        isAdmin,
        hasRole,
        signed: !!usuario,
        alertasManutencaoCount: veAlertas ? alertasManutencaoCount : 0,
        atualizarAlertasManutencaoCount,
        minhasManutencoesPendentesCount: !veAlertas ? minhasManutencoesPendentesCount : 0,
        atualizarMinhasManutencoesPendentesCount,
        avisosPecaChegou: usuario ? avisosPecaChegou : [],
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth deve ser usado dentro de um AuthProvider");
  }
  return context;
}
