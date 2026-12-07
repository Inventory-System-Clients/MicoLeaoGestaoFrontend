import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";

// Lembra onde a pessoa estava em cada tela (rolagem, página da lista e filtros)
// enquanto a aba do navegador estiver aberta. Assim, ao editar uma máquina e
// salvar (ou voltar), a lista reabre no mesmo ponto em vez de voltar pro início.
// Entrar pelo menu limpa tudo da tela e ela abre do zero (ver limparTela).

const PREFIXO_ROLAGEM = "posicaoTela:";
const PREFIXO_PAGINA = "paginaTela:";
const PREFIXO_ESTADO = "estadoTela:";

function ler(chave) {
  try {
    const salvo = sessionStorage.getItem(chave);
    return salvo === null ? undefined : JSON.parse(salvo);
  } catch {
    return undefined;
  }
}

function gravar(chave, valor) {
  try {
    sessionStorage.setItem(chave, JSON.stringify(valor));
  } catch {
    // sessionStorage cheio ou bloqueado: só não lembra
  }
}

// Esquece rolagem, página e filtros guardados de uma tela (usado pelo menu)
export function limparTela(caminho) {
  const path = String(caminho || "").split("?")[0];
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const chave = sessionStorage.key(i);
      if (
        chave === PREFIXO_ROLAGEM + path ||
        chave === PREFIXO_PAGINA + path ||
        chave?.startsWith(`${PREFIXO_PAGINA}${path}:`) ||
        chave?.startsWith(`${PREFIXO_ESTADO}${path}:`)
      ) {
        sessionStorage.removeItem(chave);
      }
    }
  } catch {
    // sem sessionStorage: nada a limpar
  }
}

// Igual ao useState, mas o valor fica guardado pra quando a pessoa voltar à tela
export function useEstadoTela(nome, inicial) {
  const { pathname } = useLocation();
  const chave = `${PREFIXO_ESTADO}${pathname}:${nome}`;
  const [valor, setValor] = useState(() => {
    const salvo = ler(chave);
    if (salvo !== undefined) return salvo;
    return typeof inicial === "function" ? inicial() : inicial;
  });
  useEffect(() => {
    gravar(chave, valor);
  }, [chave, valor]);
  return [valor, setValor];
}

// Página da lista (usado pelo usePaginacao). Só volta pra página guardada se os
// filtros forem os mesmos de quando ela foi guardada.
export function lerPaginaTela(pathname, id, chaveReset) {
  const salvo = ler(`${PREFIXO_PAGINA}${pathname}${id ? `:${id}` : ""}`);
  return salvo && salvo.reset === String(chaveReset) ? salvo.pagina : 1;
}

export function gravarPaginaTela(pathname, id, chaveReset, pagina) {
  gravar(`${PREFIXO_PAGINA}${pathname}${id ? `:${id}` : ""}`, {
    pagina,
    reset: String(chaveReset),
  });
}

// Fica no App: guarda a rolagem de cada tela e, ao voltar pra ela, espera o
// conteúdo carregar e rola de volta. Se a pessoa mexer (rodinha, toque,
// teclado) durante a espera, desiste e deixa onde ela quiser.
export function LembrarPosicao() {
  const { pathname } = useLocation();

  useEffect(() => {
    if ("scrollRestoration" in window.history) {
      window.history.scrollRestoration = "manual";
    }
  }, []);

  useEffect(() => {
    // Formulário (nova/editar) sempre abre do topo
    if (/\/(editar|nova|novo)(\/|$)/.test(pathname)) {
      window.scrollTo(0, 0);
      return undefined;
    }
    const chave = PREFIXO_ROLAGEM + pathname;
    const alvo = Number(ler(chave)) || 0;
    let restaurando = alvo > 0;
    let timer = null;
    let quadro = null;

    if (!restaurando) window.scrollTo(0, 0);

    const desistir = () => {
      restaurando = false;
    };

    const salvar = () => {
      if (restaurando || quadro) return;
      quadro = window.requestAnimationFrame(() => {
        quadro = null;
        if (!restaurando) gravar(chave, Math.round(window.scrollY));
      });
    };

    const inicio = Date.now();
    let estavel = 0;
    const tentar = () => {
      if (!restaurando) return;
      const maximo = document.documentElement.scrollHeight - window.innerHeight;
      const esgotou = Date.now() - inicio > 6000;
      if (maximo >= alvo - 2 || esgotou) {
        window.scrollTo(0, alvo);
        // espera ficar parado umas vezes (cards ainda carregando mudam a altura)
        estavel = Math.abs(window.scrollY - alvo) < 3 ? estavel + 1 : 0;
        if (estavel >= 3 || esgotou) {
          restaurando = false;
          return;
        }
      }
      timer = window.setTimeout(tentar, 100);
    };
    if (restaurando) tentar();

    const opcoes = { passive: true };
    window.addEventListener("scroll", salvar, opcoes);
    window.addEventListener("wheel", desistir, opcoes);
    window.addEventListener("touchstart", desistir, opcoes);
    window.addEventListener("keydown", desistir);
    window.addEventListener("mousedown", desistir);
    return () => {
      window.clearTimeout(timer);
      if (quadro) window.cancelAnimationFrame(quadro);
      window.removeEventListener("scroll", salvar, opcoes);
      window.removeEventListener("wheel", desistir, opcoes);
      window.removeEventListener("touchstart", desistir, opcoes);
      window.removeEventListener("keydown", desistir);
      window.removeEventListener("mousedown", desistir);
    };
  }, [pathname]);

  return null;
}
