// Campanhas: formatação e status (telas Campanhas, CampanhaForm, CampanhaDetalhe)
export const reais = (valor) =>
  Number(valor || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
export const dataBr = (dia) => (dia ? String(dia).slice(0, 10).split("-").reverse().join("/") : "—");

export const STATUS_CAMPANHA = {
  PLANEJADA: { label: "Planejada", variant: "info" },
  EM_ANDAMENTO: { label: "Em andamento", variant: "warning" },
  CONCLUIDA: { label: "Concluída", variant: "success" },
  CANCELADA: { label: "Cancelada", variant: "danger" },
};
