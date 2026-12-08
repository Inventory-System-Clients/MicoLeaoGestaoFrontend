import { useEffect, useSyncExternalStore } from "react";
import api from "../services/api";

// Configurações do sistema (Desenvolvimento → Configurações). As telas que
// repetem uma conta do servidor (ex.: Visão das Lojas) usam os mesmos
// valores. Até carregar, vale o padrão passado.
let lista = null;
let carregando = null;
const ouvintes = new Set();

export const definirConfiguracoes = (dados) => {
  lista = Array.isArray(dados) ? dados : null;
  ouvintes.forEach((avisar) => avisar());
};

export const carregarConfiguracoes = () => {
  if (!carregando) {
    carregando = api
      .get("/configuracoes")
      .then(({ data }) => definirConfiguracoes(data))
      .catch(() => {})
      .finally(() => {
        carregando = null;
      });
  }
  return carregando;
};

export const valorConfig = (chave, padrao) => {
  const item = (lista || []).find((c) => c.chave === chave);
  return item ? item.valor : padrao;
};

// Lista (ou null até carregar); carrega na primeira vez
export const useConfiguracoes = () => {
  const atual = useSyncExternalStore(
    (avisar) => {
      ouvintes.add(avisar);
      return () => ouvintes.delete(avisar);
    },
    () => lista,
  );
  useEffect(() => {
    if (!lista) carregarConfiguracoes();
  }, []);
  return atual;
};
