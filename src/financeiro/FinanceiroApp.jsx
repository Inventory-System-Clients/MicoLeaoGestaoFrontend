// Financeiro: "site" à parte dentro do sistema (layout e menu próprios).
// No Mico Leão o botão "Financeiro" traz para cá; o botão "Mico Leão" volta.
import { NavLink, Navigate, Route, Routes, useNavigate } from "react-router-dom";
import { useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { acessoATela, obterPerfil, pode } from "../utils/perfis";
import { OpcoesProvider, Selecao, useOpcoes } from "./ui";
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

const MENU = [
  { grupo: "Visão geral" },
  { to: "/financeiro", fim: true, rotulo: "Painel", icone: "◧", tecla: "1" },
  { grupo: "Operação" },
  { to: "/financeiro/pagar", rotulo: "Contas a pagar", icone: "↑", tecla: "2" },
  { to: "/financeiro/receber", rotulo: "Contas a receber", icone: "↓", tecla: "3" },
  { to: "/financeiro/contas", rotulo: "Bancos e extratos", icone: "▤", tecla: "4" },
  { to: "/financeiro/conciliacao", rotulo: "Conciliação bancária", icone: "⇄", tecla: "5", acao: "financeiro.conciliar" },
  { to: "/financeiro/sistema", rotulo: "Do sistema Mico Leão", icone: "⟲", tecla: "6" },
  { grupo: "Relatórios" },
  { to: "/financeiro/fluxo", rotulo: "Fluxo de caixa", icone: "≋", tecla: "7", acao: "financeiro.relatorios" },
  { to: "/financeiro/dre", rotulo: "DRE gerencial", icone: "∑", tecla: "8", acao: "financeiro.relatorios" },
  { to: "/financeiro/vencimentos", rotulo: "Vencimentos (aging)", icone: "⌛", tecla: "9", acao: "financeiro.relatorios" },
  { to: "/financeiro/movimentos", rotulo: "Razão de movimentos", icone: "☰", acao: "financeiro.relatorios" },
  { grupo: "Controle" },
  { to: "/financeiro/cadastros", rotulo: "Cadastros", icone: "⚙", acao: "financeiro.cadastros" },
  { to: "/financeiro/auditoria", rotulo: "Auditoria e lixeira", icone: "⛨", acao: "financeiro.auditoria" },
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
    <Selecao value={empresaId} onChange={(e) => trocarEmpresa(e.target.value)} className="w-56 border-slate-600 bg-slate-800 text-white">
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

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 shrink-0 transform bg-slate-900 text-slate-200 transition lg:static lg:translate-x-0 ${menuAberto ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="flex h-14 items-center gap-2 border-b border-slate-800 px-4">
          <span className="flex h-8 w-8 items-center justify-center rounded bg-emerald-500 font-bold text-slate-900">F</span>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-white">Financeiro</div>
            <div className="text-[11px] text-slate-400">Mico Leão</div>
          </div>
        </div>
        <nav className="overflow-y-auto px-2 py-3 text-sm" style={{ maxHeight: "calc(100vh - 56px)" }}>
          {itens.map((m, i) =>
            m.grupo ? (
              <div key={`g${i}`} className="mt-3 px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 first:mt-0">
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
                  `flex items-center justify-between rounded-md px-2 py-1.5 ${isActive ? "bg-slate-700 text-white" : "text-slate-300 hover:bg-slate-800 hover:text-white"}`
                }
              >
                <span className="flex items-center gap-2">
                  <span className="w-4 text-center text-slate-400">{m.icone}</span>
                  {m.rotulo}
                </span>
                {m.tecla && <span className="text-[10px] text-slate-500">Alt+{m.tecla}</span>}
              </NavLink>
            ),
          )}
        </nav>
      </aside>
      {menuAberto && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setMenuAberto(false)} />}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-slate-800 bg-slate-900 px-4 text-white">
          <div className="flex items-center gap-2">
            <button type="button" className="rounded p-1.5 hover:bg-slate-800 lg:hidden" onClick={() => setMenuAberto(true)} aria-label="Menu">
              ☰
            </button>
            {(
              <button
                type="button"
                onClick={() => {
                  sessionStorage.setItem("ficarNoMicoLeao", "1");
                  navigate("/");
                }}
                className="flex items-center gap-2 rounded-md border border-orange-400/60 bg-orange-500/10 px-3 py-1.5 text-sm font-semibold text-orange-200 hover:bg-orange-500/20"
                title="Voltar para o sistema Mico Leão"
              >
                <img src="/LogoMicoLeao.png" alt="" className="h-6 w-6 object-contain" onError={(e) => (e.currentTarget.style.display = "none")} />
                Mico Leão
              </button>
            )}
          </div>
          <div className="flex items-center gap-3">
            <SeletorEmpresa />
            <div className="hidden text-right text-xs leading-tight sm:block">
              <div className="font-semibold">{usuario?.nome}</div>
              <div className="text-slate-400">{obterPerfil(usuario?.role).nome}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem("ficarNoMicoLeao");
                logout();
                navigate("/login");
              }}
              className="rounded-md px-2 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              Sair
            </button>
          </div>
        </header>
        <main className="min-w-0 flex-1 p-4 lg:p-5">{children}</main>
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
