// Busca de produto usada nas telas de Produtos e Estoque:
// ignora maiúscula/minúscula e acento, procura no nome, no código e na subcategoria.
export const normalizarTexto = (texto) =>
  String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

// termo já normalizado (normalizarTexto(busca.trim())); termo vazio = tudo bate
export const produtoBate = (produto, termo) =>
  !termo ||
  normalizarTexto(produto?.nome).includes(termo) ||
  normalizarTexto(produto?.codigo).includes(termo) ||
  normalizarTexto(produto?.subcategoria).includes(termo);
