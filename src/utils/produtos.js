// Nome do prêmio/produto para mostrar: "Urso Panda · Pelúcia grande".
// A subcategoria só entra quando existe e ainda não está no nome.
// Só para exibir: para buscar, comparar ou salvar, use o `nome` puro.
export const comSubcategoria = (nome, subcategoria) => {
  const n = String(nome ?? "").trim();
  const s = String(subcategoria ?? "").trim();
  if (!s) return n;
  if (!n) return s;
  if (n.toLowerCase().includes(s.toLowerCase())) return n;
  return `${n} · ${s}`;
};

export const nomeProduto = (produto) => comSubcategoria(produto?.nome, produto?.subcategoria);
