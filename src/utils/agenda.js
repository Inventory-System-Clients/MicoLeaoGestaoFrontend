// Agenda do dia: datas e nomes usados na tela (pages/Agenda.jsx)
import { dataBr, hojeBrasilia } from "./tarefas";

export const STATUS_AGENDA = {
  PENDENTE: { nome: "Esperando aceite", classe: "bg-amber-100 text-amber-800", borda: "border-l-amber-400", ponto: "bg-amber-400" },
  ACEITA: { nome: "A fazer", classe: "bg-sky-100 text-sky-800", borda: "border-l-sky-500", ponto: "bg-sky-500" },
  EXECUTANDO: { nome: "Fazendo...", classe: "bg-sky-100 text-sky-800", borda: "border-l-sky-500", ponto: "bg-sky-500" },
  FEITA: { nome: "Feita", classe: "bg-emerald-100 text-emerald-800", borda: "border-l-emerald-500", ponto: "bg-emerald-500" },
  RECUSADA: { nome: "Recusada", classe: "bg-rose-100 text-rose-800", borda: "border-l-rose-500", ponto: "bg-rose-500" },
  CANCELADA: { nome: "Cancelada", classe: "bg-gray-200 text-gray-600", borda: "border-l-gray-300", ponto: "bg-gray-400" },
};

export const DIAS_CURTOS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export const somarDias = (data, dias) => {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};
export const diaDaSemana = (data) => new Date(`${data}T12:00:00Z`).getUTCDay();
export const inicioDaSemana = (data) => somarDias(data, -((diaDaSemana(data) + 6) % 7)); // segunda
export const rotuloDia = (data, hoje = hojeBrasilia()) => {
  if (data === hoje) return "Hoje";
  if (data === somarDias(hoje, 1)) return "Amanhã";
  if (data === somarDias(hoje, -1)) return "Ontem";
  return `${DIAS_CURTOS[diaDaSemana(data)]} ${dataBr(data).slice(0, 5)}`;
};
export const diaCompleto = (data) => `${DIAS_CURTOS[diaDaSemana(data)]}, ${dataBr(data)}`;
export const horaBr = (valor) =>
  valor
    ? new Date(valor).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })
    : "";
export const ABERTAS = ["PENDENTE", "ACEITA", "RECUSADA"];
export const tarefaNoDia = (tarefa, dia) => tarefa.data <= dia && (tarefa.dataFim || tarefa.data) >= dia;

