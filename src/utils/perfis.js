import { useSyncExternalStore } from "react";
import api from "../services/api";

// Fonte única dos perfis de usuário na tela: nome, nome curto, cor do selo e
// descrição. O valor (FUNCIONARIO_ESTOQUE etc.) é o que fica gravado; aqui só
// muda como aparece.
export const PERFIS = [
  {
    valor: "FUNCIONARIO",
    todasAsLojas: false,
    trabalhaEmLojas: true,
    nome: "Funcionário",
    curto: "Funcionário",
    cor: "bg-blue-100 text-blue-800",
    descricao: "Funcionários têm acesso limitado às lojas autorizadas",
  },
  {
    valor: "FUNCIONARIO_ESTOQUE",
    todasAsLojas: true,
    trabalhaEmLojas: true,
    nome: "Chefe de Expedição",
    curto: "Chefe Exped.",
    cor: "bg-orange-100 text-orange-800",
    descricao:
      "Além do acesso de funcionário, também vê estoque, monta envios/carrinhos, vê a lista de compras, cuida da Fabricação de Prêmios (insumos, receitas, pedidos) e acessa todas as lojas — sem acesso a financeiro ou edição de usuários/lojas",
  },
  {
    valor: "FUNCIONARIO_CADASTRO",
    todasAsLojas: false,
    trabalhaEmLojas: true,
    nome: "Funcionário de Cadastro",
    curto: "Func. Cadastro",
    cor: "bg-teal-100 text-teal-800",
    descricao:
      "Acesso quase total ao sistema (lojas, máquinas, produtos, estoque, agenda do dia, manutenção etc) — sem acesso a financeiro, gráficos, relatórios ou gestão de usuários",
  },
  {
    valor: "CONSULTOR_VENDAS",
    todasAsLojas: false,
    trabalhaEmLojas: true,
    restrito: true,
    nome: "Consultor de Vendas",
    curto: "Consultor",
    cor: "bg-pink-100 text-pink-800",
    descricao:
      "Trabalha nas lojas marcadas abaixo: ao entrar bate o ponto e faz a movimentação em passos (foto do relógio, abastecimento, limpeza, conferência). Outros acessos: libere em Acessos.",
  },
  {
    valor: "MOTORISTA",
    todasAsLojas: false,
    trabalhaEmLojas: false,
    restrito: true,
    nome: "Motorista",
    curto: "Motorista",
    cor: "bg-yellow-100 text-yellow-800",
    descricao:
      "Segue a agenda do dia dele: ao entrar bate o ponto, pega o carro, faz as visitas (cheguei, feito, saí) e devolve o carro. Outros acessos: libere em Acessos.",
  },
  {
    valor: "GERENTE_VENDAS",
    todasAsLojas: true,
    trabalhaEmLojas: true,
    restrito: true,
    nome: "Gerente de Vendas",
    curto: "Gerente",
    cor: "bg-indigo-100 text-indigo-800",
    descricao:
      "Monta e acompanha a agenda do dia de todos, vê os envios e acompanha as Metas por Loja. Outros acessos: libere em Acessos.",
  },
  {
    valor: "ABASTECEDOR",
    todasAsLojas: false,
    trabalhaEmLojas: true,
    restrito: true,
    nome: "Abastecedor",
    curto: "Abastecedor",
    cor: "bg-green-100 text-green-800",
    descricao:
      "Como o Consultor, mas sem metas: trabalha nas lojas marcadas abaixo, bate o ponto ao entrar e faz a movimentação em passos. Outros acessos: libere em Acessos.",
  },
  {
    valor: "FINANCEIRO",
    todasAsLojas: false,
    trabalhaEmLojas: false,
    restrito: true,
    nome: "Financeiro",
    curto: "Financeiro",
    cor: "bg-emerald-100 text-emerald-800",
    descricao:
      "Começa com Metas por Loja (lança o dinheiro que entrou e cadastra metas e comissões). Outros acessos: libere em Acessos, logo abaixo.",
  },
  {
    valor: "ADMIN",
    todasAsLojas: true,
    trabalhaEmLojas: false,
    acessoTotal: true,
    nome: "Administrador",
    curto: "Admin",
    cor: "bg-primary/20 text-primary",
    descricao: "Administradores têm acesso total ao sistema",
  },
  {
    valor: "DESENVOLVEDOR",
    todasAsLojas: true,
    trabalhaEmLojas: false,
    acessoTotal: true,
    nome: "Desenvolvedor",
    curto: "Dev",
    cor: "bg-purple-100 text-purple-800",
    descricao:
      "Desenvolvedores têm acesso de admin e controle do desenvolvimento",
  },
];

// Perfis do cadastro de perfis (GET /api/perfis). Até carregar, vale a lista
// fixa acima (os 10 perfis de antes). Perfil novo que ainda não chegou
// aparece com a chave e selo cinza.
let perfisDoServidor = null;
const ouvintes = new Set();

const doServidor = (p) => ({
  valor: p.chave,
  nome: p.nome,
  curto: p.nomeCurto || p.nome,
  cor: p.cor || "bg-gray-200 text-gray-800",
  descricao: p.descricao || "",
  acessoTotal: Boolean(p.acessoTotal),
  fixo: Boolean(p.fixo),
  todasAsLojas: Boolean(p.todasAsLojas),
  trabalhaEmLojas: Boolean(p.trabalhaEmLojas),
  acoes: p.acoes,
  limites: p.limites,
  usuarios: p.usuarios,
});

export const definirPerfis = (lista) => {
  perfisDoServidor = Array.isArray(lista) ? lista.map(doServidor) : null;
  ouvintes.forEach((avisar) => avisar());
};

export const carregarPerfis = () =>
  api
    .get("/perfis")
    .then(({ data }) => definirPerfis(data))
    .catch(() => {});

export const listaDePerfis = () => perfisDoServidor || PERFIS;

// Lista dos perfis que re-renderiza a tela quando os perfis chegam/mudam
export const usePerfis = () =>
  useSyncExternalStore(
    (avisar) => {
      ouvintes.add(avisar);
      return () => ouvintes.delete(avisar);
    },
    listaDePerfis,
  );

export const obterPerfil = (valor) =>
  listaDePerfis().find((perfil) => perfil.valor === valor) ||
  PERFIS.find((perfil) => perfil.valor === valor) || {
    valor,
    nome: valor || "—",
    curto: valor || "—",
    cor: "bg-gray-200 text-gray-800",
    descricao: "",
  };

export const ehPerfilAcessoTotal = (valor) => Boolean(obterPerfil(valor).acessoTotal);

// Acesso às telas. O backend manda em `usuario.acessos` (login e /auth/perfil)
// o que os ajustes do usuário mudaram: telasLiberadas e telasBloqueadas.
// Sem ajuste, vale a regra de perfil de sempre (roles/adminOnly da rota ou do
// item de menu), passada aqui como `regraDoPerfil`. Perfis restritos
// (Consultor, Motorista, Abastecedor) só veem o que foi liberado.
const casaTela = (padrao, caminho) =>
  new RegExp(
    `^${padrao
      .split("/")
      .map((parte) => (parte.startsWith(":") ? "[^/]+" : parte))
      .join("/")}$`,
  ).test(caminho);

const algumaTelaCasa = (lista, caminho) =>
  (lista || []).some((padrao) => casaTela(padrao, caminho));

export const ehAcessoRestrito = (usuario) =>
  usuario?.acessos
    ? Boolean(usuario.acessos.restrito)
    : Boolean(obterPerfil(usuario?.role).restrito);

export const acessoATela = (usuario, caminho, regraDoPerfil) => {
  const acessos = usuario?.acessos;
  if (acessos?.total) return regraDoPerfil;
  if (algumaTelaCasa(acessos?.telasBloqueadas, caminho)) return false;
  if (algumaTelaCasa(acessos?.telasLiberadas, caminho)) return true;
  if (ehAcessoRestrito(usuario)) return false;
  return regraDoPerfil;
};

// Botões e partes de tela ligados a uma ação do catálogo de acessos
// (backend/src/permissoes/catalogo.js). Mesma lógica das telas:
// Admin/Desenvolvedor podem tudo; ação tirada do usuário esconde; ação dada a
// mais mostra; perfis restritos só veem o que está liberado; sem ajuste vale
// `regraDoPerfil` (a regra de perfil que a tela já usava).
export const pode = (usuario, chave, regraDoPerfil = false) => {
  const acessos = usuario?.acessos;
  if (acessos?.total) return true;
  if (acessos?.removidas?.includes(chave)) return false;
  if (acessos?.adicionadas?.includes(chave)) return true;
  if (ehAcessoRestrito(usuario)) return Boolean(acessos?.liberadas?.includes(chave));
  return regraDoPerfil;
};

// Cores para escolher no cadastro de perfis (fundo claro + texto escuro)
export const CORES_PERFIL = [
  "bg-blue-100 text-blue-800",
  "bg-sky-100 text-sky-800",
  "bg-cyan-100 text-cyan-800",
  "bg-teal-100 text-teal-800",
  "bg-emerald-100 text-emerald-800",
  "bg-green-100 text-green-800",
  "bg-lime-100 text-lime-800",
  "bg-yellow-100 text-yellow-800",
  "bg-amber-100 text-amber-800",
  "bg-orange-100 text-orange-800",
  "bg-red-100 text-red-800",
  "bg-rose-100 text-rose-800",
  "bg-pink-100 text-pink-800",
  "bg-fuchsia-100 text-fuchsia-800",
  "bg-purple-100 text-purple-800",
  "bg-violet-100 text-violet-800",
  "bg-indigo-100 text-indigo-800",
  "bg-gray-200 text-gray-800",
];
