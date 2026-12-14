import Veiculos from "./pages/Veiculos";
import Alertas from "./pages/Alertas";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { AlertasProvider } from "./contexts/AlertasContext";
import { PrivateRoute } from "./components/PrivateRoute";
import { Login } from "./pages/Login";
import { Dashboard } from "./pages/Dashboard";
import { Usuarios } from "./pages/Usuarios";
import Perfis from "./pages/Perfis";
import { UsuarioForm } from "./pages/UsuarioForm";
import { Shoppings } from "./pages/Shoppings";
import { LojaForm } from "./pages/LojaForm";
import { ProjetosLoja } from "./pages/ProjetosLoja";
import { ProjetoLojaForm } from "./pages/ProjetoLojaForm";
import { Campanhas } from "./pages/Campanhas";
import { CampanhaForm } from "./pages/CampanhaForm";
import { CampanhaDetalhe } from "./pages/CampanhaDetalhe";
import { LojaDetalhes } from "./pages/LojaDetalhes";
import { VisaoLojas } from "./pages/VisaoLojas";
import { VisaoMaquinas } from "./pages/VisaoMaquinas";
import { MaquinaForm } from "./pages/MaquinaForm";
import { MaquinaDetalhes } from "./pages/MaquinaDetalhes";
import { Produtos } from "./pages/Produtos";
import { ProdutoForm } from "./pages/ProdutoForm";
import { Estoque } from "./pages/Estoque";
import { Movimentacoes } from "./pages/Movimentacoes";
import { Agenda } from "./pages/Agenda";
import EstoqueMinhasLojas from "./pages/EstoqueMinhasLojas";
// import { AuditoriaMaquinas } from "./pages/AuditoriaMaquinas"; // desativada por enquanto
import { Treinamentos } from "./pages/Treinamentos";
import { Desenvolvimento } from "./pages/Desenvolvimento";
import { ModoSeguranca } from "./pages/ModoSeguranca";
import ManutencaoPage from "./pages/ManutencaoPage";
import FabricacaoPelucia from "./pages/FabricacaoPelucia";
import Pecas from "./pages/Pecas";
import Envios from "./pages/Envios";
import ConferenciaLacre from "./pages/ConferenciaLacre";
import Compras from "./pages/Compras";
import ContasPagar from "./pages/ContasPagar";
import ConfiguracaoMoeda from "./pages/ConfiguracaoMoeda";
import { Graficos } from "./pages/Graficos";
import { Relatorios } from "./pages/Relatorios";
import { RelatorioTransferenciasMaquinas } from "./pages/RelatorioTransferenciasMaquinas";
import { MeuPonto } from "./pages/MeuPonto";
import { BarraRolagemFixa } from "./components/BarraRolagemFixa";
import { ControlePonto } from "./pages/ControlePonto";
import { Metas } from "./pages/Metas";
import { NovaMovimentacao } from "./pages/NovaMovimentacao";
import { Tarefas } from "./pages/Tarefas";
import { Malotes } from "./pages/Malotes";
import { Blynk } from "./pages/Blynk";
import { VendingPago } from "./pages/VendingPago";
import { Calendario } from "./pages/Calendario";
import { GastosVariaveis } from "./pages/GastosVariaveis";
import { RegistroDinheiro } from "./pages/RegistroDinheiro";
import { StyleGuide } from "./pages/StyleGuide";
import { AnaliseEstoque } from "./pages/AnaliseEstoque";
import { InicioPerfilRestrito } from "./pages/InicioPerfilRestrito";
import { acessoATela, pode } from "./utils/perfis";
import { LembrarPosicao } from "./utils/lembrarTela";
import { FinanceiroApp } from "./financeiro/FinanceiroApp";
import { PedirFinanceiro } from "./pages/PedirFinanceiro";
import "./App.css";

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
        </BrowserRouter>
      </AlertasProvider>
    </AuthProvider>
  );
}

export default App;
