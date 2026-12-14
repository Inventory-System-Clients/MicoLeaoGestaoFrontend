// Painel do financeiro: saldos, o que vence, resultado do mês e caixa dos próximos 30 dias.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api from "../../services/api";
import { Aviso, BotoesExportar, Cabecalho, Carregando, Cartao, NOMES_TIPO_CONTA, corValor, dataBr, erroApi, mesBr, reais, useOpcoes } from "../ui";

export function Painel() {
  const { empresaId } = useOpcoes();
  const navigate = useNavigate();
  const [d, setD] = useState(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    setD(null);
    api
      .get("/financeiro/painel", { params: { empresaId: empresaId || undefined } })
      .then((r) => setD(r.data))
      .catch((e) => setErro(erroApi(e)));
  }, [empresaId]);

  if (erro) return <Aviso>{erro}</Aviso>;
  if (!d) return <Carregando />;

  const montar = () => ({
    titulo: "Painel financeiro",
    subtitulo: `Posição em ${dataBr(d.hoje)}`,
    nomeArquivo: `painel-financeiro-${d.hoje}`,
    abas: [
      {
        nome: "Resumo",
        titulo: "Painel financeiro",
        filtros: [`Posição em ${dataBr(d.hoje)}`],
        colunas: [
          { label: "Indicador", key: "nome" },
          { label: "Valor", key: "valor", tipo: "moeda" },
        ],
        linhas: [
          { _grupo: "Caixa" },
          { nome: "Saldo total das contas", valor: d.saldoTotal },
          { nome: "Saldo projetado em 30 dias", valor: d.saldoProjetado30 },
          { _grupo: "A pagar" },
          { nome: "Vencido", valor: d.pagar.vencido },
          { nome: "Vence hoje", valor: d.pagar.hoje },
          { nome: "Próximos 7 dias", valor: d.pagar.proximos7 },
          { nome: "8 a 30 dias", valor: d.pagar.proximos30 },
          { _grupo: "A receber" },
          { nome: "Vencido", valor: d.receber.vencido },
          { nome: "Vence hoje", valor: d.receber.hoje },
          { nome: "Próximos 7 dias", valor: d.receber.proximos7 },
          { nome: "8 a 30 dias", valor: d.receber.proximos30 },
          { _grupo: `Resultado do mês (${mesBr(d.mes.inicio.slice(0, 7))})` },
          { nome: "Receita bruta", valor: d.mes.receitaBruta },
          { nome: "Receita líquida", valor: d.mes.receitaLiquida },
          { nome: "Resultado operacional", valor: d.mes.resultadoOperacional },
          { nome: "Lucro líquido", valor: d.mes.lucroLiquido, _negrito: true },
        ],
      },
      {
        nome: "Contas",
        titulo: "Saldos das contas",
        colunas: [
          { label: "Conta", key: "nome" },
          { label: "Tipo", key: "tipo", valor: (c) => NOMES_TIPO_CONTA[c.tipo] || c.tipo },
          { label: "Saldo", key: "saldo", tipo: "moeda" },
          { label: "Não conciliados", key: "naoConciliados", tipo: "numero" },
        ],
        linhas: d.contas,
        totais: { saldo: d.saldoTotal },
      },
      {
        nome: "Caixa 30 dias",
        titulo: "Caixa dos próximos 30 dias",
        colunas: [
          { label: "Dia", key: "dia", tipo: "data" },
          { label: "Entradas", key: "entradas", tipo: "moeda" },
          { label: "Saídas", key: "saidas", tipo: "moeda" },
          { label: "Saldo", key: "saldo", tipo: "moeda" },
        ],
        linhas: d.fluxo30,
      },
    ],
  });

  const irPara = (tipo, status, extra = {}) => navigate(`/financeiro/${tipo}`, { state: { status, ...extra } });
  const maiorDespesa = Math.max(1, ...d.mes.despesasPorGrupo.map((g) => Math.abs(g.total)));

  return (
    <div className="space-y-4">
      <Cabecalho titulo="Painel" subtitulo={`Posição em ${dataBr(d.hoje)}`}>
        <BotoesExportar montar={montar} />
      </Cabecalho>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cartao titulo="Saldo total das contas" valor={reais(d.saldoTotal)} cor={corValor(d.saldoTotal)} icone="🏦" detalhe={`${d.contas.length} conta(s)`} onClick={() => navigate("/financeiro/contas")} />
        <Cartao titulo="Saldo projetado em 30 dias" valor={reais(d.saldoProjetado30)} cor={corValor(d.saldoProjetado30)} icone="🔮" detalhe="Com o que vence e o que entra" onClick={() => navigate("/financeiro/fluxo")} />
        <Cartao titulo={`Receita do mês (${mesBr(d.mes.inicio.slice(0, 7))})`} valor={reais(d.mes.receitaBruta)} icone="💰" detalhe={`Líquida ${reais(d.mes.receitaLiquida)}`} onClick={() => navigate("/financeiro/dre")} />
        <Cartao titulo="Lucro líquido do mês" valor={reais(d.mes.lucroLiquido)} cor={corValor(d.mes.lucroLiquido)} icone="📈" detalhe={`Operacional ${reais(d.mes.resultadoOperacional)}`} onClick={() => navigate("/financeiro/dre")} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {[
          ["pagar", "A pagar", d.pagar, "text-red-700"],
          ["receber", "A receber", d.receber, "text-emerald-700"],
        ].map(([tipo, nome, v, cor]) => (
          <div key={tipo} className="fin-painel p-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">{nome}</h2>
              <button type="button" className="text-xs text-slate-500 hover:underline" onClick={() => irPara(tipo, "ABERTA")}>
                ver tudo em aberto →
              </button>
            </div>
            <div className="grid grid-cols-4 gap-2">
              {[
                ["Vencido", v.vencido, "VENCIDA", "text-red-700"],
                ["Hoje", v.hoje, "HOJE", "text-orange-700"],
                ["7 dias", v.proximos7, "7", cor],
                ["8–30 dias", v.proximos30, "30", "text-slate-800"],
              ].map(([rot, val, st, c]) => (
                <button key={rot} type="button" onClick={() => irPara(tipo, st)} className="rounded-xl border border-slate-100 bg-slate-50 p-2.5 text-left transition hover:-translate-y-0.5 hover:border-orange-300 hover:bg-white">
                  <div className="text-[11px] uppercase text-slate-500">{rot}</div>
                  <div className={`text-sm font-semibold tabular-nums ${Number(val) ? c : "text-slate-400"}`}>{reais(val)}</div>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="fin-painel p-4 lg:col-span-2">
          <h2 className="mb-2 text-sm font-bold text-slate-900">Caixa dos próximos 30 dias (saldo acumulado)</h2>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={d.fluxo30} margin={{ left: 8, right: 8, top: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="finSaldo" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#f4511e" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#f4511e" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#ece1d9" vertical={false} />
                <XAxis dataKey="dia" tickFormatter={(v) => dataBr(v).slice(0, 5)} fontSize={11} />
                <YAxis fontSize={11} width={70} tickFormatter={(v) => Number(v).toLocaleString("pt-BR", { notation: "compact" })} />
                <Tooltip formatter={(v) => reais(v)} labelFormatter={(v) => dataBr(v)} />
                <Area isAnimationActive={false} type="monotone" dataKey="saldo" name="Saldo" stroke="#f4511e" strokeWidth={2.5} fill="url(#finSaldo)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="fin-painel p-4">
          <h2 className="mb-2 text-sm font-bold text-slate-900">Despesas do mês por grupo</h2>
          {d.mes.despesasPorGrupo.length === 0 && <p className="text-sm text-slate-500">Nenhuma despesa no mês.</p>}
          <ul className="space-y-2">
            {d.mes.despesasPorGrupo.map((g) => (
              <li key={g.nome} className="text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-700">{g.nome}</span>
                  <span className="tabular-nums text-slate-900">{reais(Math.abs(g.total))}</span>
                </div>
                <div className="mt-0.5 h-1.5 rounded bg-slate-100">
                  <div className="fin-gradiente h-1.5 rounded" style={{ width: `${(Math.abs(g.total) / maiorDespesa) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="fin-painel p-4">
        <h2 className="mb-2 text-sm font-bold text-slate-900">Contas</h2>
        {d.contas.length === 0 && (
          <p className="text-sm text-slate-500">
            Nenhuma conta cadastrada ainda. Cadastre os bancos e o caixa em <button type="button" className="underline" onClick={() => navigate("/financeiro/cadastros")}>Cadastros</button>.
          </p>
        )}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {d.contas.map((c) => (
            <button key={c.id} type="button" onClick={() => navigate("/financeiro/contas", { state: { contaId: c.id } })} className="rounded-md border border-slate-200 p-2 text-left hover:border-slate-400">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.cor || "#806e62" }} />
                {c.nome}
              </div>
              <div className={`text-lg font-semibold tabular-nums ${corValor(c.saldo)}`}>{reais(c.saldo)}</div>
              <div className="text-xs text-slate-500">
                {NOMES_TIPO_CONTA[c.tipo] || c.tipo}
                {c.naoConciliados > 0 && <span className="ml-1 text-amber-700">· {c.naoConciliados} sem conciliar</span>}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
