// Vencimentos (aging): o que está em aberto por faixa de atraso/vencimento e por fornecedor/cliente.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import api from "../../services/api";
import { Aviso, BotoesExportar, Cabecalho, Carregando, Grade, Selecao, colunasParaExportar, dataBr, erroApi, reais, somarDias, useOpcoes } from "../ui";

export function Vencimentos() {
  const { empresaId } = useOpcoes();
  const navigate = useNavigate();
  const [tipo, setTipo] = useState("");
  const [d, setD] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    setD(null);
    api
      .get("/financeiro/relatorios/vencimentos", { params: { tipo: tipo || undefined, empresaId: empresaId || undefined } })
      .then((r) => setD(r.data))
      .catch((e) => setErro(erroApi(e)));
  }, [tipo, empresaId]);

  // Faixa -> período de vencimento para abrir a lista de títulos já filtrada
  const abrirFaixa = (chave, t) => {
    const h = d.hoje;
    const faixas = {
      vencido_90: ["2000-01-01", somarDias(h, -91)],
      vencido_61_90: [somarDias(h, -90), somarDias(h, -61)],
      vencido_31_60: [somarDias(h, -60), somarDias(h, -31)],
      vencido_1_30: [somarDias(h, -30), somarDias(h, -1)],
      hoje: [h, h],
      vence_1_7: [somarDias(h, 1), somarDias(h, 7)],
      vence_8_30: [somarDias(h, 8), somarDias(h, 30)],
      vence_31_60: [somarDias(h, 31), somarDias(h, 60)],
      vence_60: [somarDias(h, 61), "2100-12-31"],
    };
    const [inicio, fim] = faixas[chave];
    navigate(`/financeiro/${t === "RECEBER" ? "receber" : "pagar"}`, { state: { status: "FAIXA", inicio, fim } });
  };

  const colFaixas = [
    { chave: "nome", rotulo: "Faixa" },
    ...(tipo !== "RECEBER"
      ? [
          { chave: "quantidadePAGAR", rotulo: "Qtd. a pagar", tipo: "numero" },
          { chave: "PAGAR", rotulo: "A pagar", tipo: "moeda", render: (f) => (Number(f.PAGAR) ? <button type="button" className="text-red-700 hover:underline" onClick={() => abrirFaixa(f.chave, "PAGAR")}>{reais(f.PAGAR)}</button> : <span className="text-slate-300">—</span>) },
        ]
      : []),
    ...(tipo !== "PAGAR"
      ? [
          { chave: "quantidadeRECEBER", rotulo: "Qtd. a receber", tipo: "numero" },
          { chave: "RECEBER", rotulo: "A receber", tipo: "moeda", render: (f) => (Number(f.RECEBER) ? <button type="button" className="text-emerald-700 hover:underline" onClick={() => abrirFaixa(f.chave, "RECEBER")}>{reais(f.RECEBER)}</button> : <span className="text-slate-300">—</span>) },
        ]
      : []),
  ];
  const colPessoas = [
    { chave: "tipo", rotulo: "Tipo", valor: (p) => (p.tipo === "RECEBER" ? "A receber" : "A pagar") },
    { chave: "nome", rotulo: "Fornecedor / cliente" },
    { chave: "quantidade", rotulo: "Títulos", tipo: "numero" },
    { chave: "vencido", rotulo: "Vencido", tipo: "moeda" },
    { chave: "aberto", rotulo: "Total em aberto", tipo: "moeda" },
  ];
  const soma = (lista, k) => (lista || []).reduce((s, x) => s + Number(x[k] || 0), 0);

  const montar = () => ({
    titulo: "Vencimentos (aging)",
    nomeArquivo: `vencimentos-${d.hoje}`,
    abas: [
      { nome: "Por faixa", titulo: "Vencimentos por faixa", filtros: [`Posição em ${dataBr(d.hoje)}`], colunas: colunasParaExportar(colFaixas), linhas: d.faixas, totais: { PAGAR: soma(d.faixas, "PAGAR"), RECEBER: soma(d.faixas, "RECEBER") } },
      { nome: "Por pessoa", titulo: "Em aberto por fornecedor/cliente", filtros: [`Posição em ${dataBr(d.hoje)}`], colunas: colunasParaExportar(colPessoas), linhas: d.porPessoa, totais: { vencido: soma(d.porPessoa, "vencido"), aberto: soma(d.porPessoa, "aberto") } },
    ],
  });

  return (
    <div>
      <Cabecalho titulo="Vencimentos (aging)" subtitulo="Saldo em aberto por faixa · clique no valor para ver os títulos">
        <Selecao value={tipo} onChange={(e) => setTipo(e.target.value)} className="w-40">
          <option value="">Pagar e receber</option>
          <option value="PAGAR">Só a pagar</option>
          <option value="RECEBER">Só a receber</option>
        </Selecao>
        {d && <BotoesExportar montar={montar} />}
      </Cabecalho>
      <Aviso onFechar={() => setErro("")}>{erro}</Aviso>
      {!d ? (
        <Carregando />
      ) : (
        <div className="space-y-4">
          <Grade colunas={colFaixas} linhas={d.faixas} chaveLinha={(f) => f.chave} totais={{ PAGAR: soma(d.faixas, "PAGAR"), RECEBER: soma(d.faixas, "RECEBER") }} classeLinha={(f) => (f.chave.startsWith("vencido") ? "bg-red-50/40" : "")} altura="" />
          <div>
            <h2 className="mb-2 text-sm font-semibold text-slate-700">Por fornecedor / cliente</h2>
            <Grade colunas={colPessoas} linhas={d.porPessoa} chaveLinha={(p) => `${p.tipo}:${p.nome}`} totais={{ vencido: soma(d.porPessoa, "vencido"), aberto: soma(d.porPessoa, "aberto") }} />
          </div>
        </div>
      )}
    </div>
  );
}
