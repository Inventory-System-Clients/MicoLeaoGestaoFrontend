import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";

// Login em duas metades (computador): painel da marca à esquerda, com fundo
// escuro, padrão de pelúcias e brilhos laranja que flutuam; formulário à
// direita. No celular o painel vira o fundo e o formulário fica por cima.
const padraoPremios = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'>
    <g fill='#FF8A3D'>
      <circle cx='30' cy='34' r='11'/><circle cx='20' cy='24' r='5'/><circle cx='40' cy='24' r='5'/>
      <circle cx='90' cy='94' r='11'/><circle cx='80' cy='84' r='5'/><circle cx='100' cy='84' r='5'/>
      <circle cx='92' cy='30' r='3'/><circle cx='28' cy='92' r='3'/><circle cx='60' cy='62' r='2'/>
    </g>
  </svg>`,
)}")`;

function FundoMarca() {
  return (
    <>
      <div
        aria-hidden="true"
        className="absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: padraoPremios, backgroundSize: "120px 120px" }}
      />
      <div aria-hidden="true" className="login-brilho absolute -left-32 -top-32 h-112 w-112 rounded-full bg-[#F4511E]/35 blur-3xl" />
      <div
        aria-hidden="true"
        className="login-brilho login-brilho-atraso absolute -bottom-40 -right-24 h-128 w-128 rounded-full bg-[#FF8A3D]/20 blur-3xl"
      />
    </>
  );
}

const DESTAQUES = [
  ["🎁", "Prêmios no depósito, nas lojas e dentro das máquinas"],
  ["🎰", "Máquinas, movimentações e manutenção de cada uma"],
  ["💰", "Dinheiro, malotes e relatórios em tempo real"],
];

export function Login() {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { login, signed, loading: carregandoSessao } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    const result = await login(email, senha);

    if (result.success) {
      navigate("/");
    } else {
      setError(result.error);
    }

    setLoading(false);
  };

  // Já logado: não mostra o login, vai para a tela inicial (que escolhe
  // entre o Dashboard e a tela de cada perfil)
  if (carregandoSessao) return null;
  if (signed) return <Navigate to="/" replace />;

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#060814] lg:grid lg:grid-cols-2">
      <style>{`
        @keyframes login-flutuar { 0%,100% { transform: translate(0,0) } 50% { transform: translate(24px,18px) } }
        .login-brilho { animation: login-flutuar 14s ease-in-out infinite; }
        .login-brilho-atraso { animation-delay: -7s; }
        @media (prefers-reduced-motion: reduce) { .login-brilho { animation: none; } }
      `}</style>

      {/* Painel da marca (computador) / fundo (celular) */}
      <section className="absolute inset-0 lg:relative lg:flex lg:flex-col lg:justify-between lg:p-12">
        <FundoMarca />

        <div className="relative hidden items-center gap-3 lg:flex">
          <img src="/LogoMicoLeao.png" alt="" className="h-10 w-10 object-contain" />
          <span className="text-lg font-bold text-white">Mico Leão</span>
        </div>

        <div className="relative hidden max-w-md lg:block">
          <img
            src="/LogoMicoLeao.png"
            alt="Mico Leão"
            className="mb-8 h-36 w-36 object-contain drop-shadow-[0_0_40px_rgba(244,81,30,0.55)]"
          />
          <h2 className="text-4xl font-extrabold leading-tight text-white">
            Máquinas, lojas e prêmios{" "}
            <span className="bg-gradient-to-r from-[#E92D22] via-[#F4511E] to-[#FF8A3D] bg-clip-text text-transparent">num lugar só.</span>
          </h2>
          <ul className="mt-8 space-y-3 text-gray-300">
            {DESTAQUES.map(([icone, texto]) => (
              <li key={texto} className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F4511E]/15">{icone}</span>
                {texto}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative hidden text-xs text-gray-500 lg:block">Made by Selfmachine</p>
      </section>

      {/* Formulário */}
      <section className="relative flex min-h-screen items-center justify-center px-4 py-10 lg:bg-[#FFF7F3]">
        <div className="w-full max-w-md rounded-3xl bg-white/95 p-8 shadow-2xl backdrop-blur sm:p-10 lg:bg-white lg:shadow-xl">
          <div className="mb-8 text-center lg:text-left">
            <img
              src="/LogoMicoLeaoEscuro.png"
              alt="Mico Leão"
              className="mx-auto mb-4 h-24 w-24 object-contain lg:hidden"
            />
            <h1 className="text-3xl font-extrabold text-gray-900">Bem-vindo de volta 👋</h1>
            <p className="mt-2 text-gray-500">Entre para gerenciar o Mico Leão</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            {error && (
              <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                <svg className="h-5 w-5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-semibold text-gray-700">
                Email
              </label>
              <div className="relative">
                <svg className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M2.003 5.884L10 9.882l7.997-3.998A2 2 0 0016 4H4a2 2 0 00-1.997 1.884z" />
                  <path d="M18 8.118l-8 4-8-4V14a2 2 0 002 2h12a2 2 0 002-2V8.118z" />
                </svg>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 py-3 pl-11 pr-4 text-gray-900 outline-none transition focus:border-[#F4511E] focus:bg-white focus:ring-4 focus:ring-[#F4511E]/15"
                  placeholder="seu@email.com"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="senha" className="mb-1.5 block text-sm font-semibold text-gray-700">
                Senha
              </label>
              <div className="relative">
                <svg className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" fill="currentColor" viewBox="0 0 20 20">
                  <path
                    fillRule="evenodd"
                    d="M5 9V7a5 5 0 0110 0v2a2 2 0 012 2v5a2 2 0 01-2 2H5a2 2 0 01-2-2v-5a2 2 0 012-2zm8-2v2H7V7a3 3 0 016 0z"
                    clipRule="evenodd"
                  />
                </svg>
                <input
                  id="senha"
                  type={mostrarSenha ? "text" : "password"}
                  autoComplete="current-password"
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 py-3 pl-11 pr-24 text-gray-900 outline-none transition focus:border-[#F4511E] focus:bg-white focus:ring-4 focus:ring-[#F4511E]/15"
                  placeholder="••••••••"
                  required
                />
                <button
                  type="button"
                  onClick={() => setMostrarSenha((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg px-3 py-1.5 text-xs font-semibold text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                  aria-label={mostrarSenha ? "Esconder senha" : "Mostrar senha"}
                >
                  {mostrarSenha ? "Esconder" : "Mostrar"}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#E92D22] via-[#F4511E] to-[#FF8A3D] py-3.5 font-bold text-white shadow-lg shadow-[#F4511E]/30 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-[#F4511E]/40 disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <div className="spinner h-5 w-5"></div>
                  Entrando...
                </>
              ) : (
                <>
                  Entrar
                  <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
                  </svg>
                </>
              )}
            </button>
          </form>

          <p className="mt-8 text-center text-sm text-gray-600">Não tem acesso? Peça ao administrador para criar seu usuário.</p>

          <p className="mt-6 text-center text-xs text-gray-400 lg:hidden">Made by Selfmachine</p>
        </div>
      </section>
    </div>
  );
}
