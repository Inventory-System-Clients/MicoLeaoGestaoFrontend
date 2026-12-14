// Estoque de todas as lojas e de todas as máquinas em 2 chamadas (antes era
// uma chamada por loja e outra por máquina: centenas a cada tela/ação).
import api from "../services/api";

// { [lojaId]: [itens do estoque] }
export const estoquePorLoja = async () => {
  const { data } = await api.get("/estoque-lojas/todas");
  const mapa = {};
  for (const item of Array.isArray(data) ? data : []) {
    (mapa[item.lojaId] ||= []).push(item);
  }
  return mapa;
};

// { [maquinaId]: { estoqueAtual, percentualEstoque, estoqueMinimo, ... } }
export const estoquePorMaquina = async (params = {}) => {
  const { data } = await api.get("/maquinas/todas/estoque", { params });
  return Object.fromEntries((Array.isArray(data) ? data : []).map((e) => [e.maquina.id, e]));
};
