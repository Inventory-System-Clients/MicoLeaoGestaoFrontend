import { useEffect, useRef } from "react";

// Tabelas largas: barra de rolagem lateral presa no rodapé da tela enquanto a
// tabela aparece, para rolar de lado em qualquer parte dela (sem ter que subir
// até a barra do topo). Vale para toda caixa .overflow-x-auto com tabela.
const SELETOR = ".overflow-x-auto";
const MARGEM = 40;

const caixaDaVez = () => {
  let melhor = null;
  let maiorArea = 0;
  for (const caixa of document.querySelectorAll(SELETOR)) {
    if (!caixa.querySelector(":scope > table")) continue;
    if (caixa.scrollWidth <= caixa.clientWidth + 1) continue;
    const r = caixa.getBoundingClientRect();
    const visivel = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0);
    // Só quando a parte de baixo da tabela está fora da tela (senão a barra
    // fixa ficaria por cima das últimas linhas à toa)
    if (visivel < MARGEM || r.bottom <= window.innerHeight) continue;
    if (visivel > maiorArea) {
      maiorArea = visivel;
      melhor = caixa;
    }
  }
  return melhor;
};

export function BarraRolagemFixa() {
  const barraRef = useRef(null);
  const miolosRef = useRef(null);

  useEffect(() => {
    const barra = barraRef.current;
    const miolo = miolosRef.current;
    let atual = null;
    let pedido = 0;
    let sincronizando = false;

    const atualizar = () => {
      pedido = 0;
      const caixa = caixaDaVez();
      atual = caixa;
      if (!caixa) {
        barra.style.display = "none";
        return;
      }
      const r = caixa.getBoundingClientRect();
      barra.style.display = "block";
      barra.style.left = `${Math.max(r.left, 0)}px`;
      barra.style.width = `${Math.min(r.right, window.innerWidth) - Math.max(r.left, 0)}px`;
      miolo.style.width = `${caixa.scrollWidth}px`;
      if (Math.abs(barra.scrollLeft - caixa.scrollLeft) > 1) {
        sincronizando = true;
        barra.scrollLeft = caixa.scrollLeft;
      }
    };
    const agendar = () => {
      if (!pedido) pedido = requestAnimationFrame(atualizar);
    };

    // Rolou a tabela (ou a página): acompanha
    const aoRolar = (e) => {
      if (e.target === barra) return;
      agendar();
    };
    // Arrastou a barra fixa: rola a tabela
    const aoRolarBarra = () => {
      if (sincronizando) {
        sincronizando = false;
        return;
      }
      if (atual) atual.scrollLeft = barra.scrollLeft;
    };

    document.addEventListener("scroll", aoRolar, true);
    window.addEventListener("resize", agendar);
    barra.addEventListener("scroll", aoRolarBarra);
    const observador = new MutationObserver(agendar);
    observador.observe(document.body, { childList: true, subtree: true });
    // Rede de segurança para mudanças de tamanho que não disparam evento; parada com a aba escondida
    const relogio = setInterval(() => {
      if (!document.hidden) agendar();
    }, 2000);
    agendar();
    return () => {
      document.removeEventListener("scroll", aoRolar, true);
      window.removeEventListener("resize", agendar);
      barra.removeEventListener("scroll", aoRolarBarra);
      observador.disconnect();
      clearInterval(relogio);
      if (pedido) cancelAnimationFrame(pedido);
    };
  }, []);

  return (
    <div
      ref={barraRef}
      aria-hidden="true"
      className="fixed bottom-0 z-40 overflow-x-auto overflow-y-hidden border-t border-gray-200 bg-white/90 backdrop-blur"
      style={{ display: "none", height: 18 }}
    >
      <div ref={miolosRef} style={{ height: 1 }} />
    </div>
  );
}

export default BarraRolagemFixa;
