// Financeiro: "site" à parte dentro do sistema (layout e menu próprios).
// No Mico Leão o botão "Financeiro" traz para cá; o botão "Mico Leão" volta.
import { NavLink, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { acessoATela, obterPerfil, pode } from "../utils/perfis";
import { OpcoesProvider, Selecao, useOpcoes } from "./ui";
import "./tema.css";
import { Painel } from "./paginas/Painel";
import { Titulos } from "./paginas/Titulos";
import { Contas } from "./paginas/Contas";
import { Conciliacao } from "./paginas/Conciliacao";
import { Fluxo } from "./paginas/Fluxo";
import { Dre } from "./paginas/Dre";
import { Vencimentos } from "./paginas/Vencimentos";
import { Sistema } from "./paginas/Sistema";
import { Movimentos } from "./paginas/Movimentos";
import { Cadastros } from "./paginas/Cadastros";
import { Auditoria } from "./paginas/Auditoria";
import { Solicitacoes } from "./paginas/Solicitacoes";
import api from "../services/api";

const MENU = [
  { grupo: "Visão geral" },
  { to: "/financeiro", fim: true, rotulo: "Painel", icone: "📊", tecla: "1" },
  { grupo: "Operação" },
  { to: "/financeiro/solicitacoes", rotulo: "Solicitações", icone: "📨", tecla: "0", acao: "financeiro.solicitacoes", contador: true },
  { to: "/financeiro/pagar", rotulo: "Contas a pagar", icone: "💸", tecla: "2" },
  { to: "/financeiro/receber", rotulo: "Contas a receber", icone: "💰", tecla: "3" },
  { to: "/financeiro/contas", rotulo: "Bancos e extratos", icone: "🏦", tecla: "4" },
  { to: "/financeiro/conciliacao", rotulo: "Conciliação bancária", icone: "🔄", tecla: "5", acao: "financeiro.conciliar" },
  { to: "/financeiro/sistema", rotulo: "Do sistema Mico Leão", icone: "📥", tecla: "6" },
  { grupo: "Relatórios" },
  { to: "/financeiro/fluxo", rotulo: "Fluxo de caixa", icone: "📈", tecla: "7", acao: "financeiro.relatorios" },
  { to: "/financeiro/dre", rotulo: "DRE gerencial", icone: "🧮", tecla: "8", acao: "financeiro.relatorios" },
  { to: "/financeiro/vencimentos", rotulo: "Vencimentos (aging)", icone: "⏳", tecla: "9", acao: "financeiro.relatorios" },
  { to: "/financeiro/movimentos", rotulo: "Razão de movimentos", icone: "📒", acao: "financeiro.relatorios" },
  { grupo: "Controle" },
  { to: "/financeiro/cadastros", rotulo: "Cadastros", icone: "⚙️", acao: "financeiro.cadastros" },
  { to: "/financeiro/auditoria", rotulo: "Auditoria e lixeira", icone: "🛡️", acao: "financeiro.auditoria" },
  // Telas do menu Financeiro do Mico Leão (abrem no sistema; mesmas regras de
  // acesso do Navbar: roles = regra do perfil, ajustável em Acessos)
  { grupo: "No Mico Leão" },
  { to: "/malotes", rotulo: "Malotes", icone: "👜", externo: true },
  { to: "/metas", rotulo: "Metas por Loja", icone: "🎯", externo: true, roles: ["ADMIN", "DESENVOLVEDOR"] },
  { to: "/registrar-dinheiro", rotulo: "Registrar Dinheiro", icone: "💵", externo: true, roles: ["ADMIN", "DESENVOLVEDOR"] },
  { to: "/gastos-variaveis", rotulo: "Gasto Variável", icone: "🧾", externo: true, roles: ["ADMIN", "DESENVOLVEDOR"] },
  { to: "/configuracao-moeda", rotulo: "Configuração de Moeda", icone: "💱", externo: true, roles: ["ADMIN", "DESENVOLVEDOR"] },
];

const itemVisivel = (usuario, m) =>
  m.externo
    ? acessoATela(usuario, m.to, !m.roles || m.roles.includes(usuario?.role))
    : !m.acao || pode(usuario, m.acao);

// Tira títulos de grupo que ficaram sem nenhum item
const menuDoUsuario = (usuario) => {
  const visiveis = MENU.filter((m) => m.grupo || itemVisivel(usuario, m));
  return visiveis.filter((m, i) => !m.grupo || (visiveis[i + 1] && !visiveis[i + 1].grupo));
};

function SeletorEmpresa() {
  const { opcoes, empresaId, trocarEmpresa } = useOpcoes();
  const empresas = (opcoes?.empresas || []).filter((e) => e.ativo);
  if (empresas.length < 2) return null;
  return (
    <Selecao value={empresaId} onChange={(e) => trocarEmpresa(e.target.value)} className="w-56">
      <option value="">Todas as empresas (consolidado)</option>
      {empresas.map((e) => (
        <option key={e.id} value={e.id}>
          {e.nomeFantasia}
        </option>
      ))}
    </Selecao>
  );
}

function Layout({ children }) {
  const { usuario, logout } = useAuth();
  const navigate = useNavigate();
  const [menuAberto, setMenuAberto] = useState(false);
  const itens = menuDoUsuario(usuario);

  // Solicitações esperando resposta (número no menu)
  const [pendentes, setPendentes] = useState(0);
  const podeSolicitacoes = pode(usuario, "financeiro.solicitacoes");
  useEffect(() => {
    if (!podeSolicitacoes) return undefined;
    const contar = () =>
      api
        .get("/financeiro/solicitacoes/contagem")
        .then((r) => setPendentes(r.data.pendentes || 0))
        .catch(() => {});
    contar();
    const timer = setInterval(contar, 60000);
    window.addEventListener("fin:solicitacoes", contar);
    return () => {
      clearInterval(timer);
      window.removeEventListener("fin:solicitacoes", contar);
    };
  }, [podeSolicitacoes]);

  // Alt+número troca de tela
  useEffect(() => {
    const tecla = (e) => {
      if (!e.altKey) return;
      const item = MENU.find((m) => m.tecla === e.key && (!m.acao || pode(usuario, m.acao)));
      if (item) {
        e.preventDefault();
        navigate(item.to);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [navigate, usuario]);

  const inicial = (usuario?.nome || "?").trim().charAt(0).toUpperCase();

  return (
    <div className="fin-tema flex min-h-screen text-slate-900">
      <aside
        className={`fin-menu fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 transform flex-col text-white shadow-2xl transition lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${menuAberto ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex items-center gap-3 px-4 pb-4 pt-5">
          <img src="/LogoMicoLeao.png" alt="Mico Leão" className="h-12 w-12 shrink-0 object-contain drop-shadow" onError={(e) => (e.currentTarget.style.display = "none")} />
          <div className="leading-tight">
            <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-orange-300/80">Mico Leão</div>
            <div className="text-lg font-extrabold tracking-tight">Financeiro</div>
          </div>
        </div>
        <div className="fin-gradiente mx-4 h-0.5 rounded-full opacity-70" />
        <nav className="flex-1 overflow-y-auto px-3 py-3 text-sm">
          {itens.map((m, i) =>
            m.grupo ? (
              <div key={`g${i}`} className="mt-4 px-2 pb-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-orange-200/50 first:mt-1">
                {m.grupo}
              </div>
            ) : (
              <NavLink
                key={m.to}
                to={m.to}
                end={m.fim}
                onClick={() => {
                  setMenuAberto(false);
                  // Tela do Mico Leão: não voltar sozinho para o financeiro
                  if (m.externo) sessionStorage.setItem("ficarNoMicoLeao", "1");
                }}
                className={({ isActive }) =>
                  `group mb-0.5 flex items-center justify-between rounded-xl px-2.5 py-2 font-medium transition ${isActive ? "fin-ativo text-white" : "text-white/75 hover:bg-white/10 hover:text-white"}`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="flex items-center gap-2.5">
                      <span className={`flex h-7 w-7 items-center justify-center rounded-lg text-[15px] ${isActive ? "bg-white/20" : "bg-white/5 group-hover:bg-white/10"}`}>{m.icone}</span>
                      {m.rotulo}
                      {m.externo && <span className="text-[10px] text-white/40">↗</span>}
                    </span>
                    {m.contador && pendentes > 0 ? (
                      <span className={`min-w-5 rounded-full px-1.5 text-center text-[11px] font-bold ${isActive ? "bg-white text-orange-700" : "fin-gradiente text-white"}`}>{pendentes}</span>
                    ) : (
                      m.tecla && <span className={`text-[10px] ${isActive ? "text-white/80" : "text-white/30"}`}>Alt+{m.tecla}</span>
                    )}
                  </>
                )}
              </NavLink>
            ),
          )}
        </nav>
        <div className="border-t border-white/10 px-4 py-3 text-[11px] text-white/40">Alt + número troca de tela</div>
      </aside>
      {menuAberto && <div className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm lg:hidden" onClick={() => setMenuAberto(false)} />}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-orange-100 bg-white/80 px-4 backdrop-blur-md lg:px-6">
          <div className="flex items-center gap-2">
            <button type="button" className="rounded-lg p-2 text-slate-700 hover:bg-orange-50 lg:hidden" onClick={() => setMenuAberto(true)} aria-label="Menu">
              ☰
            </button>
            <button
              type="button"
              onClick={() => {
                sessionStorage.setItem("ficarNoMicoLeao", "1");
                navigate("/");
              }}
              className="flex items-center gap-2 rounded-xl border border-orange-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:-translate-y-0.5 hover:border-orange-400 hover:shadow-md"
              title="Voltar para o sistema Mico Leão"
            >
              <span className="text-orange-600">←</span>
              <img src="/LogoMicoLeao.png" alt="" className="h-6 w-6 object-contain" onError={(e) => (e.currentTarget.style.display = "none")} />
              Voltar ao Mico Leão
            </button>
          </div>
          <div className="flex items-center gap-3">
            <SeletorEmpresa />
            <div className="hidden items-center gap-2 sm:flex">
              <span className="fin-gradiente flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-white shadow-md shadow-orange-500/30">{inicial}</span>
              <div className="text-xs leading-tight">
                <div className="font-semibold text-slate-900">{usuario?.nome}</div>
                <div className="text-slate-500">{obterPerfil(usuario?.role).nome}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem("ficarNoMicoLeao");
                logout();
                navigate("/login");
              }}
              className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-red-50 hover:text-red-700"
            >
              Sair
            </button>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}

function Bloqueio() {
  const { opcoes, erro } = useOpcoes();
  if (erro) return <div className="m-6 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-800">{erro}</div>;
  if (!opcoes) return <div className="py-16 text-center text-sm text-slate-500">Abrindo o financeiro…</div>;
  return null;
}

function Conteudo() {
  const { opcoes } = useOpcoes();
  const { usuario } = useAuth();
  if (!opcoes) return <Bloqueio />;
  const pr = (acao, el) => (pode(usuario, acao) ? el : <Navigate to="/financeiro" replace />);
  return (
    <Routes>
      <Route index element={<Painel />} />
      <Route path="solicitacoes" element={pr("financeiro.solicitacoes", <Solicitacoes />)} />
      <Route path="pagar" element={<Titulos tipo="PAGAR" />} />
      <Route path="receber" element={<Titulos tipo="RECEBER" />} />
      <Route path="contas" element={<Contas />} />
      <Route path="conciliacao" element={pr("financeiro.conciliar", <Conciliacao />)} />
      <Route path="sistema" element={<Sistema />} />
      <Route path="fluxo" element={pr("financeiro.relatorios", <Fluxo />)} />
      <Route path="dre" element={pr("financeiro.relatorios", <Dre />)} />
      <Route path="vencimentos" element={pr("financeiro.relatorios", <Vencimentos />)} />
      <Route path="movimentos" element={pr("financeiro.relatorios", <Movimentos />)} />
      <Route path="cadastros" element={pr("financeiro.cadastros", <Cadastros />)} />
      <Route path="auditoria" element={pr("financeiro.auditoria", <Auditoria />)} />
      <Route path="*" element={<Navigate to="/financeiro" replace />} />
    </Routes>
  );
}

export function FinanceiroApp() {
  return (
    <OpcoesProvider>
      <Layout>
        <Conteudo />
      </Layout>
    </OpcoesProvider>
  );
}
