import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useEffect,
} from "react";

// Contadores do topo: a cada 60 s, e só com a aba visível
const INTERVALO_CONTADORES_MS = 60000;
const repetirComAbaVisivel = (buscar) => {
  buscar();
  let ultima = Date.now();
  const rodar = () => {
    ultima = Date.now();
    buscar();
  };
  const id = setInterval(() => {
    if (!document.hidden) rodar();
  }, INTERVALO_CONTADORES_MS);
  const aoVoltar = () => {
    if (!document.hidden && Date.now() - ultima >= INTERVALO_CONTADORES_MS) rodar();
  };
  document.addEventListener("visibilitychange", aoVoltar);
  return () => {
    clearInterval(id);
    document.removeEventListener("visibilitychange", aoVoltar);
  };
};
// Mesma lista de avisos (pelos ids): não troca o estado (evita redesenhar o app)
const mesmaLista = (a, b) => a.length === b.length && a.every((x, i) => x?.id === b[i]?.id && x?.situacaoPecas === b[i]?.situacaoPecas);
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

    return repetirComAbaVisivel(buscar);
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
      const response = await api.get("/manutencoes", { params: { abertas: 1 } });
      const dados = response.data;
      setMinhasManutencoesPendentesCount(contarParaFazer(dados, usuario));
      const avisos = pecasChegaramParaMim(dados, usuario);
      setAvisosPecaChegou((atual) => (mesmaLista(atual, avisos) ? atual : avisos));
    } catch {
      // Silencioso: não bloqueia a navegação por falha ao buscar manutenções.
    }
  }, [usuario, veAlertas]);

  const usuarioRef = useRef(usuario);
  useEffect(() => {
    usuarioRef.current = usuario;
  }, [usuario]);
  const podeManutencao = Boolean(usuario) && acessoATela(usuario, "/manutencao", true);
  useEffect(() => {
    if (!usuarioId || veAlertas || !podeManutencao) return;

    const buscar = async () => {
      try {
        const response = await api.get("/manutencoes", { params: { abertas: 1 } });
        const dados = response.data;
        const atualUsuario = usuarioRef.current;
        setMinhasManutencoesPendentesCount(contarParaFazer(dados, atualUsuario));
        const avisos = pecasChegaramParaMim(dados, atualUsuario);
        setAvisosPecaChegou((atual) => (mesmaLista(atual, avisos) ? atual : avisos));
      } catch {
        // Silencioso: não bloqueia a navegação por falha ao buscar manutenções.
      }
    };

    return repetirComAbaVisivel(buscar);
    // Depende do id (o usuário é gravado duas vezes ao abrir o app)
  }, [usuarioId, podeManutencao, veAlertas]);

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
  const papel = usuario?.role;
  const isAdmin = useCallback(() => ["ADMIN", "DESENVOLVEDOR"].includes(papel), [papel]);

  const hasRole = useCallback((...roles) => roles.includes(papel), [papel]);

  // Mesmo objeto enquanto nada muda: quem usa useAuth não redesenha à toa
  const valor = useMemo(
    () => ({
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
    }),
    // login/registrar/logout só usam setters estáveis
    [usuario, loading, isAdmin, hasRole, veAlertas, alertasManutencaoCount, atualizarAlertasManutencaoCount, minhasManutencoesPendentesCount, atualizarMinhasManutencoesPendentesCount, avisosPecaChegou],
  );

  return (
    <AuthContext.Provider value={valor}>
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
