// Tela de Veículos (refeita em 07/12/2026): textos, cores e contas que as
// partes da tela usam. Os valores gravados no banco seguem os de sempre
// ("5 palzinhos" ... "Vazio", "está limpo"/"precisa limpar", "Bom"/"Ruim").

export const TIPOS_VEICULO = [
  { valor: "moto", rotulo: "Moto", plural: "Motos", emoji: "🏍️", emojis: ["🏍️", "🛵"] },
  { valor: "carro", rotulo: "Carro", plural: "Carros", emoji: "🚗", emojis: ["🚗", "🚙", "🚐", "🛻"] },
  { valor: "caminhao", rotulo: "Caminhão", plural: "Caminhões", emoji: "🚚", emojis: ["🚚", "🚛"] },
];

export const tipoDoVeiculo = (tipo) => TIPOS_VEICULO.find((t) => t.valor === tipo) || TIPOS_VEICULO[1];
export const emojiDoVeiculo = (v) => v?.emoji || tipoDoVeiculo(v?.tipo).emoji;

// [valor do formulário, como fica gravado]
export const COMBUSTIVEL = [
  ["5", "5 palzinhos"],
  ["4", "4 palzinhos"],
  ["3", "3 palzinhos"],
  ["2", "2 palzinhos"],
  ["1", "1 palzinho"],
  ["0", "Vazio"],
];
export const ROTULO_COMBUSTIVEL = Object.fromEntries(COMBUSTIVEL);

// "3 palzinhos" -> 3 ; "Vazio" -> 0 ; desconhecido -> null
export const palzinhos = (rotulo) => {
  const texto = String(rotulo || "").toLowerCase();
  if (!texto) return null;
  if (texto.includes("vazio")) return 0;
  const n = parseInt(texto, 10);
  return Number.isFinite(n) ? Math.max(0, Math.min(5, n)) : null;
};

export const precisaLimpar = (limpeza) => String(limpeza || "").toLowerCase().includes("precisa");
export const comAvaria = (estado) => String(estado || "").toLowerCase() === "ruim";

export const textoLimpeza = (limpeza) => (precisaLimpar(limpeza) ? "🧽 Precisa limpar" : "✨ Limpo");
export const textoEstado = (estado) => (comAvaria(estado) ? "🔧 Com avaria" : "👍 Sem avaria");

export const kmBr = (km) => `${Number(km || 0).toLocaleString("pt-BR")} km`;

// 135 -> "2h15" ; 40 -> "40 min"
export const duracao = (minutos) => {
  if (minutos === null || minutos === undefined) return "";
  const m = Math.max(0, Math.round(minutos));
  if (m < 60) return `${m} min`;
  const dias = Math.floor(m / 1440);
  const horas = Math.floor((m % 1440) / 60);
  const resto = m % 60;
  if (dias) return `${dias}d ${horas}h`;
  return `${horas}h${resto ? String(resto).padStart(2, "0") : ""}`;
};

export const minutosDesde = (data, agora = Date.now()) => (data ? (agora - new Date(data).getTime()) / 60000 : null);

// "07/12 08:15" (horário de Brasília)
export const diaHora = (valor) =>
  valor
    ? new Date(valor).toLocaleString("pt-BR", {
        timeZone: "America/Sao_Paulo",
        day: "2-digit",
        month: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

export const SITUACOES = {
  livre: { rotulo: "Livre", icone: "✅", pill: "bg-emerald-100 text-emerald-800", borda: "border-emerald-200" },
  emUso: { rotulo: "Em uso", icone: "🔑", pill: "bg-blue-100 text-blue-800", borda: "border-blue-200" },
  atencao: { rotulo: "Precisa de atenção", icone: "⚠️", pill: "bg-amber-100 text-amber-800", borda: "border-amber-200" },
  parado: { rotulo: "Parado", icone: "⛔", pill: "bg-gray-200 text-gray-700", borda: "border-gray-200" },
};

// O que precisa de cuidado no veículo (vazio = nada)
export const avisosDoVeiculo = (v) => {
  const avisos = [];
  if (!v) return avisos;
  if (comAvaria(v.estado)) avisos.push({ chave: "avaria", texto: "Com avaria — ver antes de sair", cor: "text-red-700 bg-red-50" });
  const nivel = palzinhos(v.nivelCombustivel);
  if (nivel !== null && nivel <= 1) avisos.push({ chave: "combustivel", texto: nivel === 0 ? "Tanque vazio" : "Pouco combustível", cor: "text-orange-700 bg-orange-50" });
  if (precisaLimpar(v.nivelLimpeza)) avisos.push({ chave: "limpeza", texto: "Precisa limpar", cor: "text-amber-700 bg-amber-50" });
  if (v.modo === "emprestado") avisos.push({ chave: "emprestado", texto: "Está emprestado", cor: "text-purple-700 bg-purple-50" });
  return avisos;
};

export const situacaoDoVeiculo = (v) => {
  if (v?.parada) return "parado";
  if (v?.emUso) return "emUso";
  if (avisosDoVeiculo(v).some((a) => a.chave !== "emprestado")) return "atencao";
  return "livre";
};

export const SITUACAO_VIAGEM = {
  fechada: { rotulo: "Concluída", pill: "bg-emerald-100 text-emerald-800" },
  em_andamento: { rotulo: "Na rua agora", pill: "bg-blue-100 text-blue-800" },
  sem_volta: { rotulo: "Sem devolução registrada", pill: "bg-red-100 text-red-700" },
  sem_saida: { rotulo: "Sem saída registrada", pill: "bg-gray-200 text-gray-700" },
};

// "Abastecimento: R$ 150.00 - posto" -> "R$ 150,00"
export const valorDoAbastecimento = (obs) => {
  const achou = String(obs || "").match(/R\$\s*([\d.,]+)/);
  if (!achou) return "";
  const numero = Number(achou[1].replace(/,/g, "."));
  return Number.isFinite(numero) ? numero.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : `R$ ${achou[1]}`;
};
