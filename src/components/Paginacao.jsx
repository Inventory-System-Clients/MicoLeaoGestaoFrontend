import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { gravarPaginaTela, lerPaginaTela } from "../utils/lembrarTela";

// Mostra a lista em páginas (padrão: 6 por página). Os filtros rodam na lista
// inteira antes; quando algum filtro muda (chaveReset), volta pra página 1.
// A página fica guardada: ao voltar pra tela (ex: depois de editar um item),
// reabre na mesma página. "id" separa duas listas paginadas na mesma tela.
export function usePaginacao(lista, { porPagina = 6, chaveReset = "", id = "" } = {}) {
  const { pathname } = useLocation();
  const [pagina, setPagina] = useState(() => lerPaginaTela(pathname, id, chaveReset));
  const totalPaginas = Math.max(1, Math.ceil(lista.length / porPagina));

  // Só volta pra página 1 quando o filtro muda de verdade (não ao abrir a tela)
  const chaveAnterior = useRef(chaveReset);
  useEffect(() => {
    if (chaveAnterior.current === chaveReset) return;
    chaveAnterior.current = chaveReset;
    setPagina(1);
  }, [chaveReset]);

  useEffect(() => {
    gravarPaginaTela(pathname, id, chaveReset, pagina);
  }, [pathname, id, chaveReset, pagina]);

  // Se a lista encolheu (ex: desativou um item da última página), não fica em página vazia
  const paginaAtual = Math.min(pagina, totalPaginas);
  const itensPagina = lista.slice((paginaAtual - 1) * porPagina, paginaAtual * porPagina);

  return { itensPagina, pagina: paginaAtual, totalPaginas, setPagina, total: lista.length, porPagina };
}

// rolarParaTopo=false: não sobe a tela (ex: lista no meio do Dashboard).
// carregando: trava as setas enquanto a página nova vem do servidor.
export function Paginacao({
  pagina,
  totalPaginas,
  setPagina,
  total,
  porPagina,
  rotulo = "itens",
  rolarParaTopo = true,
  carregando = false,
}) {
  if (totalPaginas <= 1) return null;

  const irPara = (nova) => {
    setPagina(Math.min(totalPaginas, Math.max(1, nova)));
    if (rolarParaTopo) window.scrollTo({ top: 0, behavior: "smooth" });
  };
  const inicio = (pagina - 1) * porPagina + 1;
  const fim = Math.min(pagina * porPagina, total);
  const botao =
    "flex h-11 w-11 items-center justify-center rounded-full border-2 border-orange-300 bg-white text-2xl font-black text-orange-600 shadow-sm transition hover:bg-orange-50 disabled:cursor-not-allowed disabled:opacity-30";

  return (
    <div className="mt-6 flex items-center justify-center gap-4">
      <button
        type="button"
        onClick={() => irPara(pagina - 1)}
        disabled={pagina === 1 || carregando}
        className={botao}
        aria-label="Página anterior"
        title="Anterior"
      >
        ‹
      </button>
      <div className="text-center text-sm text-gray-600">
        <p className="font-bold text-gray-800">
          {carregando ? "Carregando..." : `Página ${pagina} de ${totalPaginas}`}
        </p>
        <p className="text-xs">
          {inicio}–{fim} de {total} {rotulo}
        </p>
      </div>
      <button
        type="button"
        onClick={() => irPara(pagina + 1)}
        disabled={pagina === totalPaginas || carregando}
        className={botao}
        aria-label="Próxima página"
        title="Próxima"
      >
        ›
      </button>
    </div>
  );
}
