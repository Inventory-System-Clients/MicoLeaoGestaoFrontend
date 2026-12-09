// Nome da máquina para mostrar: o tipo/modelo (ex.: "Grua Black").
// O campo `nome` da máquina guarda o produto dela, então só entra se não
// houver tipo.
export const nomeMaquina = (maquina) =>
  String(maquina?.tipo || maquina?.maquinaTipo || maquina?.nome || maquina?.maquinaNome || "").trim();

// "1047 — Grua Black"
export const rotuloMaquina = (maquina, separador = " — ") => {
  const codigo = String(maquina?.codigo || maquina?.maquinaCodigo || maquina?.codigoMaquina || "").trim();
  const nome = nomeMaquina(maquina);
  if (codigo && nome && codigo !== nome) return `${codigo}${separador}${nome}`;
  return codigo || nome || "Máquina";
};
