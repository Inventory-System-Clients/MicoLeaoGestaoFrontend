// Urgência de tarefa e manutenção: verde (baixa), amarelo (média), vermelho (alta).
// Mesmo visual em todo lugar: agenda/rotas, calendário, tarefas e manutenção.

export const URGENCIAS = [
  { valor: "BAIXA", nome: "Baixa", bolinha: "🟢", cor: "#16a34a", fundo: "bg-green-100 text-green-800 border-green-300" },
  { valor: "MEDIA", nome: "Média", bolinha: "🟡", cor: "#eab308", fundo: "bg-yellow-100 text-yellow-800 border-yellow-300" },
  { valor: "ALTA", nome: "Alta", bolinha: "🔴", cor: "#dc2626", fundo: "bg-red-100 text-red-800 border-red-300" },
];

export const urgenciaDe = (valor) => URGENCIAS.find((u) => u.valor === valor) || URGENCIAS[0];

// Faixa colorida à esquerda do card (style)
export const bordaUrgencia = (valor) => ({ borderLeft: `6px solid ${urgenciaDe(valor).cor}` });

// Selo pequeno: "🔴 Alta"
export function SeloUrgencia({ valor, curto = false, className = "" }) {
  const u = urgenciaDe(valor);
  return (
    <span
      title={`Urgência ${u.nome.toLowerCase()}`}
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-bold ${u.fundo} ${className}`}
    >
      {u.bolinha}
      {!curto && <span>{u.nome}</span>}
    </span>
  );
}

// Três botões verde/amarelo/vermelho para escolher
export function SeletorUrgencia({ valor, aoMudar, rotulo = "Urgência", disabled = false }) {
  const atual = valor || "BAIXA";
  return (
    <div className="block text-sm font-semibold text-gray-700">
      {rotulo}
      <div className="mt-1 grid grid-cols-3 gap-2">
        {URGENCIAS.map((u) => {
          const escolhido = atual === u.valor;
          return (
            <button
              key={u.valor}
              type="button"
              disabled={disabled}
              onClick={() => aoMudar(u.valor)}
              aria-pressed={escolhido}
              className={`rounded-lg border-2 px-2 py-2 text-sm font-bold transition ${
                escolhido ? `${u.fundo} shadow` : "border-gray-200 bg-white text-gray-500"
              }`}
              style={escolhido ? { borderColor: u.cor } : undefined}
            >
              {u.bolinha} {u.nome}
            </button>
          );
        })}
      </div>
    </div>
  );
}
