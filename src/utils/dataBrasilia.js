// Datas no horário de Brasília (America/Sao_Paulo, -03:00, sem horário de verão).
// `new Date().toISOString().slice(0, 10)` dá o dia em UTC: depois das 21h já
// mostra "amanhã". Use estas funções para "hoje" e para o dia de um momento.

export const FUSO_BRASILIA = "-03:00";
const TRES_HORAS = 3 * 60 * 60 * 1000;
const DIA_VALIDO = /^\d{4}-\d{2}-\d{2}$/;

// "AAAA-MM-DD" do momento informado (padrão: agora), no horário de Brasília
export const diaBrasilia = (momento = new Date()) => {
  const data = new Date(momento);
  if (Number.isNaN(data.getTime())) return "";
  return new Date(data.getTime() - TRES_HORAS).toISOString().slice(0, 10);
};

// "AAAA-MM-DD" de hoje em Brasília
export const hojeBrasilia = () => diaBrasilia(new Date());

// Soma (ou subtrai) dias a um "AAAA-MM-DD", sem depender do fuso do aparelho
export const somarDiasBrasilia = (dia, quantidade) => {
  const data = new Date(`${dia}T12:00:00.000Z`);
  data.setUTCDate(data.getUTCDate() + quantidade);
  return data.toISOString().slice(0, 10);
};

const normalizarDia = (dia) => {
  const texto = String(dia ?? "").trim();
  return DIA_VALIDO.test(texto) ? texto : diaBrasilia(dia);
};

// Meia-noite do dia em Brasília, como Date
export const inicioDoDiaBrasilia = (dia = hojeBrasilia()) => {
  const d = normalizarDia(dia);
  return d ? new Date(`${d}T00:00:00.000${FUSO_BRASILIA}`) : null;
};

// 23:59:59.999 do dia em Brasília, como Date
export const fimDoDiaBrasilia = (dia = hojeBrasilia()) => {
  const d = normalizarDia(dia);
  return d ? new Date(`${d}T23:59:59.999${FUSO_BRASILIA}`) : null;
};
