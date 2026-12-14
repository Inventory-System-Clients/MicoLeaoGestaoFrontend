// Exportação de qualquer tabela para Excel (.xlsx) e PDF.
//
// Uso:
//   exportarExcel({ titulo, subtitulo, filtros, colunas, linhas, totais, nomeArquivo })
//   exportarPdf({ ...mesmos campos, paisagem })
//
// colunas: [{ label, key, tipo, largura, valor }]
//   tipo: "texto" (padrão) | "moeda" | "data" | "numero" | "percentual"
//   valor(linha): função opcional que devolve o valor da célula (senão linha[key])
// linhas: objetos com os dados (ou { _grupo: "Título" } para uma linha de grupo)
// totais: objeto { key: valor } para a linha de total no fim (opcional)
// filtros: lista de textos ("Período: 01/12/2026 a 31/12/2026") que vão no cabeçalho
//
// As bibliotecas são carregadas só quando o botão é clicado (não pesam na tela).

const valorDaCelula = (coluna, linha) => {
  const bruto = typeof coluna.valor === "function" ? coluna.valor(linha) : linha?.[coluna.key];
  return bruto === undefined ? null : bruto;
};

const paraNumero = (v) => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

// "2026-12-14" ou Date -> Date (meio-dia, para não virar o dia anterior no fuso)
const paraData = (v) => {
  if (!v) return null;
  if (v instanceof Date) return v;
  const texto = String(v);
  const m = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  const d = new Date(texto);
  return Number.isNaN(d.getTime()) ? null : d;
};

const moedaBr = (n) =>
  Number(n || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const dataBr = (d) => (d ? d.toLocaleDateString("pt-BR") : "");

const textoDaCelula = (coluna, linha) => {
  const v = valorDaCelula(coluna, linha);
  if (v === null) return "";
  switch (coluna.tipo) {
    case "moeda": {
      const n = paraNumero(v);
      return n === null ? "" : moedaBr(n);
    }
    case "numero": {
      const n = paraNumero(v);
      return n === null ? "" : n.toLocaleString("pt-BR");
    }
    case "percentual": {
      const n = paraNumero(v);
      return n === null ? "" : `${n.toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
    }
    case "data":
      return dataBr(paraData(v));
    default:
      return String(v);
  }
};

const nomeSeguro = (texto) =>
  String(texto || "relatorio")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9-_ ]/g, "")
    .trim()
    .replace(/\s+/g, "_")
    .slice(0, 80) || "relatorio";

const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const baixar = (blob, nome) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

const emitidoEm = () =>
  `Emitido em ${new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}`;

export async function exportarExcel({
  titulo,
  subtitulo,
  filtros = [],
  colunas,
  linhas,
  totais,
  nomeArquivo,
  abas,
}) {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Mico Leão — Financeiro";
  wb.created = new Date();

  // Várias abas: abas = [{ nome, titulo, colunas, linhas, totais }]
  const lista = abas?.length ? abas : [{ nome: titulo, titulo, subtitulo, filtros, colunas, linhas, totais }];

  for (const aba of lista) {
    const ws = wb.addWorksheet(nomeSeguro(aba.nome || aba.titulo).slice(0, 31) || "Planilha", {
      views: [{ state: "frozen", ySplit: 0 }],
    });
    const cols = aba.colunas;
    const n = cols.length;

    ws.columns = cols.map((c) => ({
      key: c.key,
      width: c.largura || (c.tipo === "moeda" ? 16 : c.tipo === "data" ? 12 : Math.min(48, Math.max(12, c.label.length + 4))),
    }));

    let linhaAtual = 1;
    const cabecalho = (texto, opcoes = {}) => {
      const r = ws.getRow(linhaAtual);
      r.getCell(1).value = texto;
      r.getCell(1).font = { bold: Boolean(opcoes.negrito), size: opcoes.tamanho || 10, color: { argb: opcoes.cor || "FF111827" } };
      if (n > 1) ws.mergeCells(linhaAtual, 1, linhaAtual, n);
      linhaAtual += 1;
    };
    cabecalho(aba.titulo || titulo, { negrito: true, tamanho: 14 });
    if (aba.subtitulo || subtitulo) cabecalho(aba.subtitulo || subtitulo, { cor: "FF4B5563" });
    for (const f of aba.filtros || filtros || []) cabecalho(f, { cor: "FF4B5563" });
    cabecalho(emitidoEm(), { cor: "FF6B7280" });
    linhaAtual += 1;

    const linhaTitulos = linhaAtual;
    const rTitulos = ws.getRow(linhaTitulos);
    cols.forEach((c, i) => {
      const cell = rTitulos.getCell(i + 1);
      cell.value = c.label;
      cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F2937" } };
      cell.alignment = { vertical: "middle", horizontal: ["moeda", "numero", "percentual"].includes(c.tipo) ? "right" : "left" };
    });
    linhaAtual += 1;
    ws.views = [{ state: "frozen", ySplit: linhaTitulos }];

    for (const linha of aba.linhas || []) {
      const r = ws.getRow(linhaAtual);
      if (linha?._grupo) {
        r.getCell(1).value = linha._grupo;
        r.getCell(1).font = { bold: true };
        for (let i = 1; i <= n; i++) {
          r.getCell(i).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF3F4F6" } };
        }
        linhaAtual += 1;
        continue;
      }
      cols.forEach((c, i) => {
        const cell = r.getCell(i + 1);
        const v = valorDaCelula(c, linha);
        if (c.tipo === "moeda") {
          cell.value = paraNumero(v);
          cell.numFmt = '"R$" #,##0.00;[Red]-"R$" #,##0.00';
        } else if (c.tipo === "numero") {
          cell.value = paraNumero(v);
          cell.numFmt = "#,##0.##";
        } else if (c.tipo === "percentual") {
          const num = paraNumero(v);
          cell.value = num === null ? null : num / 100;
          cell.numFmt = "0.00%";
        } else if (c.tipo === "data") {
          cell.value = paraData(v);
          cell.numFmt = "dd/mm/yyyy";
        } else {
          cell.value = v === null ? "" : String(v);
        }
        if (linha?._negrito) cell.font = { bold: true };
      });
      linhaAtual += 1;
    }

    const tot = aba.totais;
    if (tot) {
      const r = ws.getRow(linhaAtual);
      cols.forEach((c, i) => {
        const cell = r.getCell(i + 1);
        cell.font = { bold: true };
        cell.border = { top: { style: "thin" } };
        if (i === 0 && tot[c.key] === undefined) cell.value = "TOTAL";
        else if (tot[c.key] !== undefined) {
          if (c.tipo === "moeda") {
            cell.value = paraNumero(tot[c.key]);
            cell.numFmt = '"R$" #,##0.00;[Red]-"R$" #,##0.00';
          } else cell.value = tot[c.key];
        }
      });
      linhaAtual += 1;
    }

    if ((aba.linhas || []).length) {
      ws.autoFilter = { from: { row: linhaTitulos, column: 1 }, to: { row: linhaTitulos, column: n } };
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  baixar(
    new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    `${nomeSeguro(nomeArquivo || titulo)}_${hoje()}.xlsx`,
  );
}

export async function exportarPdf({
  titulo,
  subtitulo,
  filtros = [],
  colunas,
  linhas,
  totais,
  nomeArquivo,
  paisagem,
  abas,
}) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;

  const lista = abas?.length ? abas : [{ titulo, subtitulo, filtros, colunas, linhas, totais }];
  const largo = paisagem ?? lista.some((a) => a.colunas.length > 6);
  const doc = new jsPDF({ orientation: largo ? "landscape" : "portrait", unit: "pt", format: "a4" });
  const larguraPagina = doc.internal.pageSize.getWidth();

  lista.forEach((aba, indice) => {
    if (indice > 0) doc.addPage();
    let y = 36;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(aba.titulo || titulo || "Relatório", 36, y);
    y += 16;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(90);
    for (const linha of [aba.subtitulo || subtitulo, ...(aba.filtros || filtros || [])].filter(Boolean)) {
      doc.text(String(linha), 36, y);
      y += 12;
    }
    doc.text(emitidoEm(), larguraPagina - 36, 36, { align: "right" });
    doc.setTextColor(0);

    const cols = aba.colunas;
    const corpo = (aba.linhas || []).map((linha) => {
      if (linha?._grupo) {
        return [{ content: linha._grupo, colSpan: cols.length, styles: { fontStyle: "bold", fillColor: [243, 244, 246] } }];
      }
      return cols.map((c) => ({
        content: textoDaCelula(c, linha),
        styles: linha?._negrito ? { fontStyle: "bold" } : undefined,
      }));
    });
    const rodape = aba.totais
      ? [
          cols.map((c, i) => {
            if (aba.totais[c.key] !== undefined) return textoDaCelula(c, aba.totais);
            return i === 0 ? "TOTAL" : "";
          }),
        ]
      : undefined;

    autoTable(doc, {
      startY: y + 4,
      head: [cols.map((c) => c.label)],
      body: corpo,
      foot: rodape,
      theme: "striped",
      styles: { fontSize: cols.length > 9 ? 7 : 8, cellPadding: 3, overflow: "linebreak" },
      headStyles: { fillColor: [31, 41, 55], textColor: 255 },
      footStyles: { fillColor: [229, 231, 235], textColor: 20, fontStyle: "bold" },
      columnStyles: Object.fromEntries(
        cols.map((c, i) => [i, ["moeda", "numero", "percentual"].includes(c.tipo) ? { halign: "right" } : {}]),
      ),
      margin: { left: 36, right: 36 },
      didDrawPage: () => {
        const total = doc.internal.getNumberOfPages();
        doc.setFontSize(8);
        doc.setTextColor(120);
        doc.text(
          `Mico Leão — Financeiro · página ${doc.internal.getCurrentPageInfo().pageNumber} de ${total}`,
          larguraPagina / 2,
          doc.internal.pageSize.getHeight() - 16,
          { align: "center" },
        );
        doc.setTextColor(0);
      },
    });
  });

  // Corrige o "de N" das páginas (o total só é conhecido no fim)
  const total = doc.internal.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    doc.setFillColor(255, 255, 255);
    doc.rect(larguraPagina / 2 - 120, doc.internal.pageSize.getHeight() - 26, 240, 14, "F");
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(`Mico Leão — Financeiro · página ${p} de ${total}`, larguraPagina / 2, doc.internal.pageSize.getHeight() - 16, {
      align: "center",
    });
  }

  doc.save(`${nomeSeguro(nomeArquivo || titulo)}_${hoje()}.pdf`);
}
