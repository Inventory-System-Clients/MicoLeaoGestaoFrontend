import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { AlertasProvider } from "./contexts/AlertasContext";
import { PrivateRoute } from "./components/PrivateRoute";
import { Login } from "./pages/Login";
// import { AuditoriaMaquinas } from "./pages/AuditoriaMaquinas"; // desativada por enquanto
import { BarraRolagemFixa } from "./components/BarraRolagemFixa";
import { acessoATela, pode } from "./utils/perfis";
import { LembrarPosicao } from "./utils/lembrarTela";
import "./App.css";
import { lazy, Suspense } from "react";

// Cada tela é baixada só quando abre (antes o app inteiro, ~2,3 MB, vinha no
// login, inclusive gráficos, mapa e financeiro)
const Veiculos = lazy(() => import("./pages/Veiculos"));
const Alertas = lazy(() => import("./pages/Alertas"));
const Dashboard = lazy(() => import("./pages/Dashboard").then((m) => ({ default: m.Dashboard })));
const Usuarios = lazy(() => import("./pages/Usuarios").then((m) => ({ default: m.Usuarios })));
const Perfis = lazy(() => import("./pages/Perfis"));
const UsuarioForm = lazy(() => import("./pages/UsuarioForm").then((m) => ({ default: m.UsuarioForm })));
const Shoppings = lazy(() => import("./pages/Shoppings").then((m) => ({ default: m.Shoppings })));
const LojaForm = lazy(() => import("./pages/LojaForm").then((m) => ({ default: m.LojaForm })));
const ProjetosLoja = lazy(() => import("./pages/ProjetosLoja").then((m) => ({ default: m.ProjetosLoja })));
const ProjetoLojaForm = lazy(() => import("./pages/ProjetoLojaForm").then((m) => ({ default: m.ProjetoLojaForm })));
const Campanhas = lazy(() => import("./pages/Campanhas").then((m) => ({ default: m.Campanhas })));
const CampanhaForm = lazy(() => import("./pages/CampanhaForm").then((m) => ({ default: m.CampanhaForm })));
const CampanhaDetalhe = lazy(() => import("./pages/CampanhaDetalhe").then((m) => ({ default: m.CampanhaDetalhe })));
const CampanhaRelatorio = lazy(() => import("./pages/CampanhaRelatorio").then((m) => ({ default: m.CampanhaRelatorio })));
const LojaDetalhes = lazy(() => import("./pages/LojaDetalhes").then((m) => ({ default: m.LojaDetalhes })));
const VisaoLojas = lazy(() => import("./pages/VisaoLojas").then((m) => ({ default: m.VisaoLojas })));
const VisaoMaquinas = lazy(() => import("./pages/VisaoMaquinas").then((m) => ({ default: m.VisaoMaquinas })));
const MaquinaForm = lazy(() => import("./pages/MaquinaForm").then((m) => ({ default: m.MaquinaForm })));
const MaquinaDetalhes = lazy(() => import("./pages/MaquinaDetalhes").then((m) => ({ default: m.MaquinaDetalhes })));
const Produtos = lazy(() => import("./pages/Produtos").then((m) => ({ default: m.Produtos })));
const ProdutoForm = lazy(() => import("./pages/ProdutoForm").then((m) => ({ default: m.ProdutoForm })));
const Estoque = lazy(() => import("./pages/Estoque").then((m) => ({ default: m.Estoque })));
const Movimentacoes = lazy(() => import("./pages/Movimentacoes").then((m) => ({ default: m.Movimentacoes })));
const Agenda = lazy(() => import("./pages/Agenda").then((m) => ({ default: m.Agenda })));
const EstoqueMinhasLojas = lazy(() => import("./pages/EstoqueMinhasLojas"));
const Treinamentos = lazy(() => import("./pages/Treinamentos").then((m) => ({ default: m.Treinamentos })));
const Desenvolvimento = lazy(() => import("./pages/Desenvolvimento").then((m) => ({ default: m.Desenvolvimento })));
const ModoSeguranca = lazy(() => import("./pages/ModoSeguranca").then((m) => ({ default: m.ModoSeguranca })));
const ManutencaoPage = lazy(() => import("./pages/ManutencaoPage"));
const FabricacaoPelucia = lazy(() => import("./pages/FabricacaoPelucia"));
const Pecas = lazy(() => import("./pages/Pecas"));
const Envios = lazy(() => import("./pages/Envios"));
const DepositoPrincipal = lazy(() => import("./pages/DepositoPrincipal"));
const ConferenciaLacre = lazy(() => import("./pages/ConferenciaLacre"));
const Compras = lazy(() => import("./pages/Compras"));
const ContasPagar = lazy(() => import("./pages/ContasPagar"));
const ConfiguracaoMoeda = lazy(() => import("./pages/ConfiguracaoMoeda"));
const Graficos = lazy(() => import("./pages/Graficos").then((m) => ({ default: m.Graficos })));
const Relatorios = lazy(() => import("./pages/Relatorios").then((m) => ({ default: m.Relatorios })));
const RelatorioTransferenciasMaquinas = lazy(() => import("./pages/RelatorioTransferenciasMaquinas").then((m) => ({ default: m.RelatorioTransferenciasMaquinas })));
const MeuPonto = lazy(() => import("./pages/MeuPonto").then((m) => ({ default: m.MeuPonto })));
const ControlePonto = lazy(() => import("./pages/ControlePonto").then((m) => ({ default: m.ControlePonto })));
const Metas = lazy(() => import("./pages/Metas").then((m) => ({ default: m.Metas })));
const NovaMovimentacao = lazy(() => import("./pages/NovaMovimentacao").then((m) => ({ default: m.NovaMovimentacao })));
const Tarefas = lazy(() => import("./pages/Tarefas").then((m) => ({ default: m.Tarefas })));
const Malotes = lazy(() => import("./pages/Malotes").then((m) => ({ default: m.Malotes })));
const Blynk = lazy(() => import("./pages/Blynk").then((m) => ({ default: m.Blynk })));
const VendingPago = lazy(() => import("./pages/VendingPago").then((m) => ({ default: m.VendingPago })));
const Calendario = lazy(() => import("./pages/Calendario").then((m) => ({ default: m.Calendario })));
const GastosVariaveis = lazy(() => import("./pages/GastosVariaveis").then((m) => ({ default: m.GastosVariaveis })));
const RegistroDinheiro = lazy(() => import("./pages/RegistroDinheiro").then((m) => ({ default: m.RegistroDinheiro })));
const StyleGuide = lazy(() => import("./pages/StyleGuide").then((m) => ({ default: m.StyleGuide })));
const AnaliseEstoque = lazy(() => import("./pages/AnaliseEstoque").then((m) => ({ default: m.AnaliseEstoque })));
const InicioPerfilRestrito = lazy(() => import("./pages/InicioPerfilRestrito").then((m) => ({ default: m.InicioPerfilRestrito })));
const FinanceiroApp = lazy(() => import("./financeiro/FinanceiroApp").then((m) => ({ default: m.FinanceiroApp })));
const PedirFinanceiro = lazy(() => import("./pages/PedirFinanceiro").then((m) => ({ default: m.PedirFinanceiro })));

function CarregandoTela() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div className="spinner" aria-label="Carregando" />
    </div>
  );
}

// Financeiro é um "site" à parte: todas as telas /financeiro/* valem pela
// permissão da tela /financeiro (ação financeiro.ver).
function FinanceiroRoute() {
  const { signed, loading, isAdmin, usuario } = useAuth();
  if (loading) return null;
  if (!signed) return <Navigate to="/login" />;
  if (!acessoATela(usuario, "/financeiro", isAdmin())) return <Navigate to="/" />;
  return <FinanceiroApp />;
}

function HomeRoute() {
  const { usuario } = useAuth();
  // Quem não tem o Dashboard e tem o Financeiro (ex.: perfil Financeiro) entra
  // direto no financeiro. Depois de clicar em "Mico Leão" lá dentro, fica aqui.
  if (
    !acessoATela(usuario, "/", true) &&
    acessoATela(usuario, "/financeiro", false) &&
    !sessionStorage.getItem("ficarNoMicoLeao")
  ) {
    return <Navigate to="/financeiro" replace />;
  }
  // Quem não tem o Dashboard e trabalha na rua sem gerenciar (não vê a agenda
  // de todos nem gerencia metas) cai direto no trabalho do dia, com o ponto
  // no topo: quem registra visita na movimentação (ex.: Consultor,
  // Abastecedor); senão, quem executa a agenda vai para ela (ex.: Motorista).
  // Os outros (ex.: Gerente, Financeiro) entram na tela inicial deles.
  const semDashboard = !acessoATela(usuario, "/", true);
  const gerencia = pode(usuario, "roteiros.verTodos") || pode(usuario, "metas.gerenciar");
  if (semDashboard && !gerencia) {
    if (acessoATela(usuario, "/nova-movimentacao", false)) {
      return <Navigate to="/nova-movimentacao" replace />;
    }
    if (pode(usuario, "roteiros.executar") && acessoATela(usuario, "/roteiros", false)) {
      return <Navigate to="/roteiros" replace />;
    }
  }
  // Quem não tem o Dashboard (perfis restritos ou acesso tirado) vê só o
  // que foi liberado
  if (!acessoATela(usuario, "/", true)) {
    return <InicioPerfilRestrito />;
  }
  return <Dashboard />;
}

function App() {
  return (
    <AuthProvider>
      <AlertasProvider>
        <BrowserRouter>
          <LembrarPosicao />
          <BarraRolagemFixa />
          <Suspense fallback={<CarregandoTela />}>
          <Routes>
          <Route
            path="/veiculos"
            element={
              <PrivateRoute
                roles={[
                  "ADMIN",
                  "DESENVOLVEDOR",
                  "FUNCIONARIO",
                  "FUNCIONARIO_CADASTRO",
                ]}
              >
                <Veiculos />
              </PrivateRoute>
            }
          />
          <Route path="/login" element={<Login />} />
          <Route path="/modo-seguranca" element={<ModoSeguranca />} />
          <Route
            path="/alertas"
            element={
              <PrivateRoute
                roles={["ADMIN", "DESENVOLVEDOR", "FUNCIONARIO_CADASTRO"]}
              >
                <Alertas />
              </PrivateRoute>
            }
          />
          ;
          {/* Cadastro público desativado: usuários são criados pelo Admin */}
          <Route path="/registrar" element={<Navigate to="/login" replace />} />
          <Route path="/style-guide" element={<StyleGuide />} />
          <Route
            path="/"
            element={
              <PrivateRoute>
                <HomeRoute />
              </PrivateRoute>
            }
          />
          <Route
            path="/perfis"
            element={
              <PrivateRoute adminOnly>
                <Perfis />
              </PrivateRoute>
            }
          />
          <Route
            path="/usuarios"
            element={
              <PrivateRoute adminOnly>
                <Usuarios />
              </PrivateRoute>
            }
          />
          <Route
            path="/usuarios/novo"
            element={
              <PrivateRoute adminOnly>
                <UsuarioForm />
              </PrivateRoute>
            }
          />
          <Route
            path="/usuarios/:id/editar"
            element={
              <PrivateRoute adminOnly>
                <UsuarioForm />
              </PrivateRoute>
            }
          />
          <Route
            path="/lojas"
            element={
              // A antiga lista de lojas foi substituída pela Visão das Lojas
              <Navigate to="/visao-lojas" replace />
            }
          />
          <Route
            path="/shoppings"
            element={
              <PrivateRoute>
                <Shoppings />
              </PrivateRoute>
            }
          />
          <Route
            path="/visao-lojas"
            element={
              <PrivateRoute
                roles={["ADMIN", "DESENVOLVEDOR", "FUNCIONARIO_CADASTRO"]}
              >
                <VisaoLojas />
              </PrivateRoute>
            }
          />
          <Route
            path="/visao-maquinas"
            element={
              <PrivateRoute
                roles={["ADMIN", "DESENVOLVEDOR", "FUNCIONARIO_CADASTRO"]}
              >
                <VisaoMaquinas />
              </PrivateRoute>
            }
          />
          <Route
            path="/lojas/:id"
            element={
              <PrivateRoute>
                <LojaDetalhes />
              </PrivateRoute>
            }
          />
          <Route
            path="/lojas/nova"
            element={
              <PrivateRoute>
                <LojaForm />
              </PrivateRoute>
            }
          />
          <Route
            path="/lojas/:id/editar"
            element={
              <PrivateRoute>
                <LojaForm />
              </PrivateRoute>
            }
          />
          <Route
            path="/projetos-loja"
            element={
              <PrivateRoute adminOnly>
                <ProjetosLoja />
              </PrivateRoute>
            }
          />
          <Route
            path="/projetos-loja/novo"
            element={
              <PrivateRoute adminOnly>
                <ProjetoLojaForm />
              </PrivateRoute>
            }
          />
          <Route
            path="/projetos-loja/:id/editar"
            element={
              <PrivateRoute adminOnly>
                <ProjetoLojaForm />
              </PrivateRoute>
            }
          />
          <Route
            path="/campanhas"
            element={
              <PrivateRoute adminOnly>
                <Campanhas />
              </PrivateRoute>
            }
          />
          <Route
            path="/campanhas/nova"
            element={
              <PrivateRoute adminOnly>
                <CampanhaForm />
              </PrivateRoute>
            }
          />
          <Route
            path="/campanhas/:id/editar"
            element={
              <PrivateRoute adminOnly>
                <CampanhaForm />
              </PrivateRoute>
            }
          />
          <Route
            path="/campanhas/:id/relatorio"
            element={
              <PrivateRoute adminOnly>
                <CampanhaRelatorio />
              </PrivateRoute>
            }
          />
          <Route
            path="/campanhas/:id"
            element={
              <PrivateRoute adminOnly>
                <CampanhaDetalhe />
              </PrivateRoute>
            }
          />
          <Route
            path="/maquinas"
            element={
              // A antiga lista de máquinas foi substituída pela Visão das Máquinas
              <Navigate to="/visao-maquinas" replace />
            }
          />
          <Route
            path="/maquinas/nova"
            element={
              <PrivateRoute>
                <MaquinaForm />
              </PrivateRoute>
            }
          />
          <Route
            path="/maquinas/:id/editar"
            element={
              <PrivateRoute>
                <MaquinaForm />
              </PrivateRoute>
            }
          />
          <Route
            path="/maquinas/:id"
            element={
              <PrivateRoute>
                <MaquinaDetalhes />
              </PrivateRoute>
            }
          />
          <Route
            path="/produtos"
            element={
              <PrivateRoute>
                <Produtos />
              </PrivateRoute>
            }
          />
          <Route
            path="/compras"
            element={
              <PrivateRoute
                roles={[
                  "ADMIN",
                  "DESENVOLVEDOR",
                  "FUNCIONARIO_ESTOQUE",
                  "FUNCIONARIO_CADASTRO",
                ]}
              >
                <Compras />
              </PrivateRoute>
            }
          />
          <Route
            path="/configuracao-moeda"
            element={
              <PrivateRoute roles={["ADMIN", "DESENVOLVEDOR"]}>
                <ConfiguracaoMoeda />
              </PrivateRoute>
            }
          />
          <Route path="/financeiro/*" element={<FinanceiroRoute />} />
          {/* Qualquer funcionário pede ao Financeiro (compra, reembolso, adiantamento, boleto) */}
          <Route
            path="/solicitacoes"
            element={
              <PrivateRoute>
                <PedirFinanceiro />
              </PrivateRoute>
            }
          />
          <Route
            path="/contas-a-pagar"
            element={
              <PrivateRoute roles={["ADMIN", "DESENVOLVEDOR"]}>
                <ContasPagar />
              </PrivateRoute>
            }
          />
          {/* Estoque das lojas do usuário (só consulta): perfis que trabalham nas lojas */}
          <Route
            path="/estoque-minhas-lojas"
            element={
              <PrivateRoute roles={["FUNCIONARIO"]}>
                <EstoqueMinhasLojas />
              </PrivateRoute>
            }
          />
          <Route
            path="/estoque"
            element={
              <PrivateRoute
                roles={[
                  "ADMIN",
                  "DESENVOLVEDOR",
                  "FUNCIONARIO_ESTOQUE",
                  "FUNCIONARIO_CADASTRO",
                ]}
              >
                <Estoque />
              </PrivateRoute>
            }
          />
          <Route
            path="/fabricacao-pelucia"
            element={
              <PrivateRoute
                roles={[
                  "ADMIN",
                  "DESENVOLVEDOR",
                  "FUNCIONARIO_CADASTRO",
                  "FUNCIONARIO_ESTOQUE",
                ]}
              >
                <FabricacaoPelucia />
              </PrivateRoute>
            }
          />
          <Route
            path="/deposito-principal"
            element={
              <PrivateRoute
                roles={[
                  "ADMIN",
                  "DESENVOLVEDOR",
                  "FUNCIONARIO_CADASTRO",
                  "FUNCIONARIO_ESTOQUE",
                ]}
              >
                <DepositoPrincipal />
              </PrivateRoute>
            }
          />
          <Route
            path="/pecas"
            element={
              <PrivateRoute
                roles={[
                  "ADMIN",
                  "DESENVOLVEDOR",
                  "FUNCIONARIO",
                  "FUNCIONARIO_CADASTRO",
                ]}
              >
                <Pecas />
              </PrivateRoute>
            }
          />
          <Route
            path="/envios"
            element={
              <PrivateRoute
                roles={[
                  "ADMIN",
                  "DESENVOLVEDOR",
                  "FUNCIONARIO_ESTOQUE",
                  "FUNCIONARIO_CADASTRO",
                ]}
              >
                <Envios />
              </PrivateRoute>
            }
          />
          <Route
            path="/conferencia-lacre"
            element={
              <PrivateRoute>
                <ConferenciaLacre />
              </PrivateRoute>
            }
          />
          <Route
            path="/produtos/novo"
            element={
              <PrivateRoute>
                <ProdutoForm />
              </PrivateRoute>
            }
          />
          <Route
            path="/produtos/:id/editar"
            element={
              <PrivateRoute>
                <ProdutoForm />
              </PrivateRoute>
            }
          />
          <Route
            path="/movimentacoes"
            element={
              <PrivateRoute
                roles={["ADMIN", "DESENVOLVEDOR", "FUNCIONARIO_CADASTRO"]}
              >
                <Movimentacoes />
              </PrivateRoute>
            }
          />
          {/* Rotas = Agenda do dia (desde 07/12/2026): tarefas de cada pessoa
              por dia. As rotas antigas ficam em "Rotas antigas" na tela. */}
          <Route
            path="/roteiros"
            element={
              <PrivateRoute roles={["ADMIN", "DESENVOLVEDOR", "FUNCIONARIO_ESTOQUE", "FUNCIONARIO_CADASTRO"]}>
                <Agenda />
              </PrivateRoute>
            }
          />
          {/* Auditoria de Máquinas: desativada por enquanto (página em pages/AuditoriaMaquinas.jsx)
          <Route
            path="/auditoria-maquinas"
            element={
              <PrivateRoute
                roles={["ADMIN", "DESENVOLVEDOR", "FUNCIONARIO_CADASTRO"]}
              >
                <AuditoriaMaquinas />
              </PrivateRoute>
            }
          />
          */}
          <Route path="/roteiros/:id/executar" element={<Navigate to="/roteiros" replace />} />
          <Route
            path="/treinamentos"
            element={
              <PrivateRoute>
                <Treinamentos />
              </PrivateRoute>
            }
          />
          <Route
            path="/desenvolvimento"
            element={
              <PrivateRoute
                roles={["ADMIN", "DESENVOLVEDOR", "FUNCIONARIO_CADASTRO"]}
              >
                <Desenvolvimento />
              </PrivateRoute>
            }
          />
          <Route
            path="/analise-estoque"
            element={
              <PrivateRoute
                roles={["ADMIN", "DESENVOLVEDOR", "FUNCIONARIO_CADASTRO"]}
              >
                <AnaliseEstoque />
              </PrivateRoute>
            }
          />
          <Route
            path="/manutencao"
            element={
              <PrivateRoute>
                <ManutencaoPage />
              </PrivateRoute>
            }
          />
          <Route
            path="/graficos"
            element={
              <PrivateRoute adminOnly>
                <Graficos />
              </PrivateRoute>
            }
          />
          <Route
            path="/relatorios"
            element={
              <PrivateRoute adminOnly>
                <Relatorios />
              </PrivateRoute>
            }
          />
          <Route
            path="/relatorios/transferencias-maquinas"
            element={
              <PrivateRoute
                roles={["ADMIN", "DESENVOLVEDOR", "FUNCIONARIO_CADASTRO"]}
              >
                <RelatorioTransferenciasMaquinas />
              </PrivateRoute>
            }
          />
          <Route
            path="/ponto"
            element={
              <PrivateRoute roles={["FUNCIONARIO", "FUNCIONARIO_ESTOQUE", "FUNCIONARIO_CADASTRO"]}>
                <MeuPonto />
              </PrivateRoute>
            }
          />
          <Route
            path="/tarefas"
            element={
              <PrivateRoute>
                <Tarefas />
              </PrivateRoute>
            }
          />
          <Route
            path="/blynk"
            element={
              <PrivateRoute adminOnly>
                <Blynk />
              </PrivateRoute>
            }
          />
          <Route
            path="/vending-pago"
            element={
              <PrivateRoute adminOnly>
                <VendingPago />
              </PrivateRoute>
            }
          />
          <Route
            path="/malotes"
            element={
              <PrivateRoute>
                <Malotes />
              </PrivateRoute>
            }
          />
          <Route
            path="/calendario"
            element={
              <PrivateRoute adminOnly>
                <Calendario />
              </PrivateRoute>
            }
          />
          <Route
            path="/nova-movimentacao"
            element={
              <PrivateRoute>
                <NovaMovimentacao />
              </PrivateRoute>
            }
          />
          <Route
            path="/metas"
            element={
              <PrivateRoute adminOnly>
                <Metas />
              </PrivateRoute>
            }
          />
          <Route
            path="/controle-ponto"
            element={
              <PrivateRoute adminOnly>
                <ControlePonto />
              </PrivateRoute>
            }
          />
          {/* Sangria saiu do sistema (08/12/2026): link antigo vai para o início */}
          <Route path="/sangrias" element={<Navigate to="/" replace />} />
          <Route
            path="/gastos-variaveis"
            element={
              <PrivateRoute adminOnly>
                <GastosVariaveis />
              </PrivateRoute>
            }
          />
          <Route
            path="/registrar-dinheiro"
            element={
              <PrivateRoute roles={["ADMIN", "DESENVOLVEDOR"]}>
                <RegistroDinheiro />
              </PrivateRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" />} />
          </Routes>
          </Suspense>
        </BrowserRouter>
      </AlertasProvider>
    </AuthProvider>
  );
}

export default App;
