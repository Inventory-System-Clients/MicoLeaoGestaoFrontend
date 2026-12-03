// Campo de dinheiro com máscara de centavos (igual ao custo de máquina/produto):
// os dígitos entram pela direita — 2 → 0,02 → 0,22 → 2,22 → 22,22.
//
// Encaixa no lugar de um <input type="number"> de valor sem mudar o formulário:
// - value: o valor como o formulário já guarda (número ou texto: 2200, "2200.5",
//   "2200,50", "1.234,56") — vazio ("", null, undefined) mostra o placeholder.
// - onChange: recebe um evento com { target: { name, value } } — funciona com o
//   handleChange genérico (e.target.name / e.target.value) das telas.
// - aoMudar (opcional): recebe direto o valor.
// - saida: "ponto" (padrão) entrega "2200.50"; "virgula" entrega "2200,50"
//   (para telas que já guardavam/enviavam o valor com vírgula).
// - permitirNegativo: digitar "-" troca o sinal (ex: correção em Metas).
// Apagar tudo deixa vazio (""); digitar 0 dá 0,00.

const paraCentavos = (valor) => {
  if (valor === null || valor === undefined || valor === "") return "";
  let texto = String(valor).trim();
  if (texto.includes(",")) texto = texto.replace(/\./g, "").replace(",", ".");
  const numero = Number(texto);
  if (Number.isNaN(numero)) return "";
  return String(Math.round(numero * 100));
};

const exibir = (centavos) => {
  if (centavos === "") return "";
  const negativo = String(centavos).startsWith("-");
  const limpo = String(centavos).replace(/\D/g, "").replace(/^0+(?=\d)/, "");
  if (limpo === "") return "";
  const preenchido = limpo.padStart(3, "0");
  const fracao = preenchido.slice(-2);
  const inteiro = preenchido.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${negativo ? "-" : ""}${inteiro},${fracao}`;
};

export function CampoDinheiro({
  value,
  onChange,
  aoMudar,
  name,
  saida = "ponto",
  permitirNegativo = false,
  placeholder = "0,00",
  className = "input-field",
  ...resto
}) {
  const textoAtual = exibir(paraCentavos(value));

  const mudar = (evento) => {
    const digitado = evento.target.value;
    // Limite de 13 dígitos (até 99.999.999.999,99) pra não estourar o número
    const digitos = digitado.replace(/\D/g, "").replace(/^0+/, "").slice(0, 13);
    const temDigito = /\d/.test(digitado);
    const negativo = permitirNegativo && (digitado.match(/-/g) || []).length % 2 === 1;

    let novo;
    if (!temDigito) {
      novo = "";
    } else if (!digitos && digitado.length < textoAtual.length && Number(paraCentavos(value)) === 0) {
      // Apagando a partir de 0,00: limpa o campo
      novo = "";
    } else {
      const numero = Number(digitos || "0") / 100;
      novo = ((negativo && numero > 0 ? -numero : numero)).toFixed(2);
      if (saida === "virgula") novo = novo.replace(".", ",");
    }

    aoMudar?.(novo);
    onChange?.({ target: { name, value: novo, type: "text" }, currentTarget: { name, value: novo } });
  };

  return (
    <input
      {...resto}
      type="text"
      inputMode={permitirNegativo ? "text" : "numeric"}
      autoComplete="off"
      name={name}
      value={textoAtual}
      onChange={mudar}
      placeholder={placeholder}
      className={className}
    />
  );
}

export default CampoDinheiro;
