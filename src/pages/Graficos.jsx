// Gráficos (refeito do zero em 15/12/2026): os mesmos dados e filtros dos
// Relatórios, em gráficos de evolução, ranking e composição.
import { Link, useSearchParams } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { IAgarraAssistente } from "../components/IAgarraAssistente";
import { BarraFiltros, COR, CORES, Carregando, Erro, Indicador, numero, pct, reais, reaisCurto, rotuloPeriodo, useFiltros, useOpcoes, useSecao } from "../relatorios/kit";
import { CartaoGrafico, GraficoColunas, GraficoEvolucao, GraficoRanking, GraficoRosca, fatias } from "../relatorios/graficos";

const BASE = "/graficos";

const ABAS = [
  { id: "geral", nome: "Visão geral", icone: "✨" },
  { id: "financeiro", nome: "Financeiro", icone: "💰" },
  { id: "maquinas", nome: "Máquinas e movimentações", icone: "🎰" },
  { id: "premios", nome: "Prêmios e estoque", icone: "🎁" },
  { id: "manutencao", nome: "Manutenção e compras", icone: "🔧" },
];

const vazioSe = (lista, chave) => !lista?.length || (chave && lista.every((l) => !Number(l[chave])));
const tabSerie = (colunas) => ({ colunas: [{ label: "Período", key: "periodo", valor: (l) => rotuloPeriodo(l.periodo) }, ...colunas] });
const top = (lista, n = 10) => (lista || []).slice(0, n);

// Carrega uma ou mais seções e só mostra o conteúdo quando todas chegaram
function ComDados({ secoes, filtros, children }) {
  const r = secoes.map((s) => ({ id: s, ...useSecao(BASE, s, filtros) })); // eslint-disable-line react-hooks/rules-of-hooks
  const erro = r.find((x) => x.erro);
  if (erro) return <Erro texto={erro.erro} onTentar={erro.recarregar} />;
  if (r.some((x) => !x.dados)) return <Carregando texto="Desenhando os gráficos..." />;
  const carregando = r.some((x) => x.carregando);
  return <div className={`transition-opacity ${carregando ? "opacity-50" : ""}`}>{children(Object.fromEntries(r.map((x) => [x.id, x.dados])))}</div>;
}

const Grade = ({ children }) => <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">{children}</div>;

// ---------------------------------------------------------------- abas

function VisaoGeral({ d }) {
  const { resumo, lojas } = d;
  const i = resumo.indicadores;
  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Indicador rotulo="Receita" valor={reaisCurto(i.receita.atual)} variacao={i.receita.variacao} icone="💰" destaque />
        <Indicador rotulo="Lucro líquido" valor={reaisCurto(i.lucroLiquido.atual)} variacao={i.lucroLiquido.variacao} icone="📈" tom={i.lucroLiquido.atual < 0 ? "text-red-600" : "text-emerald-700"} />
        <Indicador rotulo="Fichas" valor={numero(i.fichas.atual)} variacao={i.fichas.variacao} icone="🪙" />
        <Indicador rotulo="Prêmios que saíram" valor={numero(i.premios.atual)} variacao={i.premios.variacao} icone="🎁" />
      </div>
      <div className="mb-4">
        <CartaoGrafico
          titulo="Receita, despesas e resultado"
          subtitulo="Barras por período; a linha mostra o resultado"
          legenda={[
            { nome: "Receita", cor: COR.receita },
            { nome: "Despesas", cor: COR.despesa },
            { nome: "Resultado", cor: COR.resultado, linha: true },
          ]}
          tabela={tabSerie([
            { label: "Receita", key: "receita", tipo: "moeda" },
            { label: "Despesas", key: "despesa", tipo: "moeda" },
            { label: "Resultado", key: "resultado", tipo: "moeda" },
          ])}
          vazio={vazioSe(resumo.serie, "receita") && vazioSe(resumo.serie, "despesa")}
          altura={300}
        >
          <GraficoEvolucao
            dados={resumo.serie}
            tipo="moeda"
            series={[
              { chave: "receita", nome: "Receita", cor: COR.receita, tipo: "barra" },
              { chave: "despesa", nome: "Despesas", cor: COR.despesa, tipo: "barra" },
              { chave: "resultado", nome: "Resultado", cor: COR.resultado, tipo: "linha" },
            ]}
          />
        </CartaoGrafico>
      </div>
      <Grade>
        <CartaoGrafico titulo="Fichas no período" subtitulo="Soma das fichas lidas nas movimentações" tabela={tabSerie([{ label: "Fichas", key: "fichas", tipo: "numero" }])} vazio={vazioSe(resumo.serie, "fichas")}>
          <GraficoEvolucao dados={resumo.serie} series={[{ chave: "fichas", nome: "Fichas", cor: CORES[0], tipo: "area" }]} />
        </CartaoGrafico>
        <CartaoGrafico titulo="Prêmios que saíram" subtitulo="Quantidade por período" tabela={tabSerie([{ label: "Prêmios", key: "sairam", tipo: "numero" }])} vazio={vazioSe(resumo.serie, "sairam")}>
          <GraficoEvolucao dados={resumo.serie} series={[{ chave: "sairam", nome: "Prêmios", cor: CORES[0], tipo: "barra" }]} />
        </CartaoGrafico>
        <CartaoGrafico
          titulo="Lojas que mais faturaram"
          subtitulo="Receita no período (top 10)"
          tabela={{ colunas: [{ label: "Loja", key: "loja" }, { label: "Receita", key: "receita", tipo: "moeda" }], linhas: top(lojas.lista) }}
          vazio={vazioSe(lojas.lista, "receita")}
          altura={Math.max(200, top(lojas.lista).length * 30 + 20)}
        >
          <GraficoRanking dados={top(lojas.lista)} chave="receita" nome="Receita" rotulo="loja" tipo="moeda" />
        </CartaoGrafico>
        <CartaoGrafico
          titulo="Receita por shopping"
          subtitulo="Lojas e máquinas avulsas somadas por shopping"
          tabela={{ colunas: [{ label: "Shopping", key: "shopping" }, { label: "Receita", key: "receita", tipo: "moeda" }], linhas: lojas.porShopping }}
          vazio={vazioSe(lojas.porShopping, "receita")}
          livre
        >
          <GraficoRosca dados={fatias(lojas.porShopping, "receita", "shopping")} tipo="moeda" />
        </CartaoGrafico>
      </Grade>
    </>
  );
}

function Financeiro({ d }) {
  const { financeiro: f } = d;
  const grupos = f.dre.filter((l) => l.tipo === "grupo" && !["RECEITA_BRUTA", "RECEITAS_FINANCEIRAS", "NAO_OPERACIONAL"].includes(l.chave));
  const lojas = f.porLoja.filter((l) => l.lojaId);
  // Resultado acumulado ao longo do período
  const serieAcumulada = f.serie.reduce((lista, s) => [...lista, { periodo: s.periodo, acumulado: (lista.at(-1)?.acumulado || 0) + s.resultado }], []);
  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Indicador rotulo="Receita bruta" valor={reaisCurto(f.totais.receitaBruta)} icone="💰" destaque />
        <Indicador rotulo="Despesas e custos" valor={reaisCurto(f.totais.despesas)} icone="💸" />
        <Indicador rotulo="Lucro líquido" valor={reaisCurto(f.totais.lucroLiquido)} icone="📈" tom={f.totais.lucroLiquido < 0 ? "text-red-600" : "text-emerald-700"} />
        <Indicador rotulo="Margem" valor={pct(f.totais.margem)} icone="🎯" />
      </div>
      <Grade>
        <CartaoGrafico titulo="Para onde vai o dinheiro" subtitulo="Custos e despesas por grupo da DRE" tabela={{ colunas: [{ label: "Grupo", key: "nome" }, { label: "Valor", key: "total", tipo: "moeda" }], linhas: grupos }} vazio={vazioSe(grupos, "total")} livre>
          <GraficoRosca dados={fatias(grupos.map((g) => ({ ...g, nome: g.nome.replace(/^\([^)]*\)\s*/, "") })), "total", "nome")} tipo="moeda" />
        </CartaoGrafico>
        <CartaoGrafico titulo="Como a receita entrou" subtitulo="Dinheiro, cartão/Pix e outras receitas" tabela={{ colunas: [{ label: "Forma", key: "forma" }, { label: "Valor", key: "valor", tipo: "moeda" }], linhas: f.formasRecebimento }} vazio={vazioSe(f.formasRecebimento, "valor")} livre>
          <GraficoRosca dados={fatias(f.formasRecebimento, "valor", "forma")} tipo="moeda" />
        </CartaoGrafico>
        <CartaoGrafico
          titulo="Resultado por loja"
          subtitulo="Laranja = lucro · azul = prejuízo"
          tabela={{ colunas: [{ label: "Loja", key: "loja" }, { label: "Resultado", key: "resultado", tipo: "moeda" }], linhas: lojas }}
          vazio={vazioSe(lojas, "resultado")}
          altura={Math.max(200, top([...lojas].sort((a, b) => b.resultado - a.resultado), 15).length * 30 + 20)}
        >
          <GraficoRanking dados={top([...lojas].sort((a, b) => b.resultado - a.resultado), 15)} chave="resultado" nome="Resultado" rotulo="loja" tipo="moeda" />
        </CartaoGrafico>
        <CartaoGrafico titulo="Resultado acumulado" subtitulo="Somando período a período" tabela={tabSerie([{ label: "Acumulado", key: "acumulado", tipo: "moeda" }])} vazio={vazioSe(serieAcumulada, "acumulado")}>
          <GraficoEvolucao dados={serieAcumulada} tipo="moeda" series={[{ chave: "acumulado", nome: "Acumulado", cor: COR.resultado, tipo: "area" }]} />
        </CartaoGrafico>
        <CartaoGrafico
          titulo="Maiores categorias de despesa"
          subtitulo="Top 10 no período"
          tabela={{ colunas: [{ label: "Categoria", key: "nome" }, { label: "Valor", key: "valor", tipo: "moeda" }], linhas: top(f.porCategoria.filter((c) => c.tipo === "Despesa")) }}
          vazio={!f.porCategoria.some((c) => c.tipo === "Despesa")}
          altura={Math.max(200, top(f.porCategoria.filter((c) => c.tipo === "Despesa")).length * 30 + 20)}
        >
          <GraficoRanking dados={top(f.porCategoria.filter((c) => c.tipo === "Despesa"))} chave="valor" nome="Despesa" rotulo="nome" tipo="moeda" cor={COR.despesa} />
        </CartaoGrafico>
        <CartaoGrafico
          titulo="Receita × despesas por shopping"
          tabela={{ colunas: [{ label: "Shopping", key: "shopping" }, { label: "Receita", key: "receita", tipo: "moeda" }, { label: "Despesas", key: "despesas", tipo: "moeda" }], linhas: f.porShopping }}
          legenda={[
            { nome: "Receita", cor: COR.receita },
            { nome: "Despesas", cor: COR.despesa },
          ]}
          vazio={vazioSe(f.porShopping, "receita")}
        >
          <GraficoColunas
            dados={f.porShopping}
            rotulo="shopping"
            tipo="moeda"
            series={[
              { chave: "receita", nome: "Receita", cor: COR.receita },
              { chave: "despesas", nome: "Despesas", cor: COR.despesa },
            ]}
          />
        </CartaoGrafico>
      </Grade>
    </>
  );
}

function Maquinas({ d }) {
  const { maquinas: m, movimentacoes: mv } = d;
  const status = m.porStatus.map((s) => ({ ...s }));
  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Indicador rotulo="Máquinas operando" valor={`${numero(m.totais.emOperacao)} / ${numero(m.totais.maquinas)}`} icone="🎰" destaque />
        <Indicador rotulo="Sem coleta há +7 dias" valor={numero(m.totais.semColeta7)} icone="⚠️" tom={m.totais.semColeta7 ? "text-amber-600" : undefined} />
        <Indicador rotulo="Movimentações" valor={numero(mv.totais.movimentacoes)} icone="📝" />
        <Indicador rotulo="Fichas por prêmio" valor={numero(mv.totais.fichasPorPremio, 1)} icone="⚖️" />
      </div>
      <Grade>
        <CartaoGrafico
          titulo="Máquinas com mais fichas"
          subtitulo="Top 15 no período"
          tabela={{ colunas: [{ label: "Máquina", key: "codigo" }, { label: "Loja", key: "loja" }, { label: "Fichas", key: "fichas", tipo: "numero" }], linhas: top(m.lista, 15) }}
          vazio={vazioSe(m.lista, "fichas")}
          altura={Math.max(200, top(m.lista.filter((x) => x.fichas), 15).length * 30 + 20)}
        >
          <GraficoRanking dados={top(m.lista.filter((x) => x.fichas), 15).map((x) => ({ ...x, rotulo: `${x.codigo} · ${x.loja}` }))} chave="fichas" nome="Fichas" rotulo="rotulo" />
        </CartaoGrafico>
        <CartaoGrafico titulo="Situação das máquinas" subtitulo="Agora" tabela={{ colunas: [{ label: "Situação", key: "status" }, { label: "Máquinas", key: "quantidade", tipo: "numero" }], linhas: status }} vazio={vazioSe(status, "quantidade")} livre>
          <GraficoRosca dados={fatias(status, "quantidade", "status")} />
        </CartaoGrafico>
        <CartaoGrafico
          titulo="Movimentações e prêmios no tempo"
          legenda={[
            { nome: "Prêmios saíram", cor: CORES[0] },
            { nome: "Abastecidos", cor: CORES[1] },
          ]}
          tabela={tabSerie([
            { label: "Saíram", key: "sairam", tipo: "numero" },
            { label: "Abastecidos", key: "abastecidas", tipo: "numero" },
          ])}
          vazio={vazioSe(mv.serie, "sairam") && vazioSe(mv.serie, "abastecidas")}
        >
          <GraficoEvolucao
            dados={mv.serie}
            series={[
              { chave: "sairam", nome: "Prêmios saíram", cor: CORES[0], tipo: "barra" },
              { chave: "abastecidas", nome: "Abastecidos", cor: CORES[1], tipo: "barra" },
            ]}
          />
        </CartaoGrafico>
        <CartaoGrafico titulo="Fichas por dia da semana" subtitulo="Em que dias as máquinas mais jogam" tabela={{ colunas: [{ label: "Dia", key: "dia" }, { label: "Fichas", key: "fichas", tipo: "numero" }], linhas: mv.porDiaSemana }} vazio={vazioSe(mv.porDiaSemana, "fichas")}>
          <GraficoColunas dados={mv.porDiaSemana.map((x) => ({ ...x, dia: x.dia.slice(0, 3) }))} rotulo="dia" series={[{ chave: "fichas", nome: "Fichas", cor: CORES[0] }]} />
        </CartaoGrafico>
        <CartaoGrafico
          titulo="Quem mais fez movimentações"
          tabela={{ colunas: [{ label: "Pessoa", key: "usuario" }, { label: "Movimentações", key: "quantidade", tipo: "numero" }], linhas: mv.porUsuario }}
          vazio={vazioSe(mv.porUsuario, "quantidade")}
          altura={Math.max(200, top(mv.porUsuario).length * 30 + 20)}
        >
          <GraficoRanking dados={top(mv.porUsuario)} chave="quantidade" nome="Movimentações" rotulo="usuario" />
        </CartaoGrafico>
        <CartaoGrafico
          titulo="Fichas por tipo de máquina"
          tabela={{ colunas: [{ label: "Tipo", key: "tipo" }, { label: "Fichas", key: "fichas", tipo: "numero" }], linhas: m.porTipo }}
          vazio={vazioSe(m.porTipo, "fichas")}
          livre
        >
          <GraficoRosca dados={fatias(m.porTipo, "fichas", "tipo")} />
        </CartaoGrafico>
      </Grade>
    </>
  );
}

function Premios({ d }) {
  const { premios: p, estoque: e } = d;
  const locais = [
    { nome: "Depósito", valor: e.totais.valorDeposito },
    { nome: "Lojas", valor: e.totais.valorLojas },
    { nome: "Dentro das máquinas", valor: e.totais.valorMaquinas },
  ];
  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Indicador rotulo="Prêmios que saíram" valor={numero(p.totais.sairam)} icone="🎁" destaque />
        <Indicador rotulo="Custo dos prêmios" valor={reaisCurto(p.totais.custo)} detalhe={`média ${reais(p.totais.custoMedio)}`} icone="💸" />
        <Indicador rotulo="Valor em estoque" valor={reaisCurto(e.totais.valorTotal)} icone="📦" />
        <Indicador rotulo="Abaixo do mínimo" valor={numero(e.totais.abaixoMinimo)} detalhe={`${e.totais.zerados} zerados`} icone="📉" tom={e.totais.abaixoMinimo ? "text-amber-600" : undefined} />
      </div>
      <Grade>
        <CartaoGrafico
          titulo="Prêmios que mais saíram"
          subtitulo="Top 12 no período"
          tabela={{ colunas: [{ label: "Prêmio", key: "premio" }, { label: "Saíram", key: "sairam", tipo: "numero" }], linhas: top(p.lista, 12) }}
          vazio={vazioSe(p.lista, "sairam")}
          altura={Math.max(200, top(p.lista.filter((x) => x.sairam), 12).length * 30 + 20)}
        >
          <GraficoRanking dados={top(p.lista.filter((x) => x.sairam), 12).map((x) => ({ ...x, rotulo: `${x.emoji} ${x.premio}` }))} chave="sairam" nome="Saíram" rotulo="rotulo" />
        </CartaoGrafico>
        <CartaoGrafico titulo="Saída por categoria de prêmio" tabela={{ colunas: [{ label: "Categoria", key: "categoria" }, { label: "Saíram", key: "sairam", tipo: "numero" }], linhas: p.porCategoria }} vazio={vazioSe(p.porCategoria, "sairam")} livre>
          <GraficoRosca dados={fatias(p.porCategoria, "sairam", "categoria")} />
        </CartaoGrafico>
        <CartaoGrafico titulo="Custo dos prêmios no tempo" subtitulo="Custo na data em que o prêmio saiu" tabela={tabSerie([{ label: "Custo", key: "custo", tipo: "moeda" }])} vazio={vazioSe(p.serie, "custo")}>
          <GraficoEvolucao dados={p.serie} tipo="moeda" series={[{ chave: "custo", nome: "Custo", cor: CORES[0], tipo: "area" }]} />
        </CartaoGrafico>
        <CartaoGrafico titulo="Onde está o estoque (R$)" subtitulo="Agora, pelo custo atual" tabela={{ colunas: [{ label: "Local", key: "nome" }, { label: "Valor", key: "valor", tipo: "moeda" }], linhas: locais }} vazio={vazioSe(locais, "valor")} livre>
          <GraficoRosca dados={fatias(locais, "valor", "nome")} tipo="moeda" />
        </CartaoGrafico>
        <CartaoGrafico
          titulo="Prêmios com mais estoque"
          subtitulo="Depósito + lojas (unidades)"
          tabela={{ colunas: [{ label: "Prêmio", key: "premio" }, { label: "Depósito", key: "deposito", tipo: "numero" }, { label: "Lojas", key: "lojas", tipo: "numero" }], linhas: top(e.porPremio, 12) }}
          legenda={[
            { nome: "Depósito", cor: CORES[0] },
            { nome: "Lojas", cor: CORES[1] },
          ]}
          vazio={vazioSe(e.porPremio, "quantidade")}
        >
          <GraficoColunas
            dados={top(e.porPremio, 12)}
            rotulo="premio"
            series={[
              { chave: "deposito", nome: "Depósito", cor: CORES[0] },
              { chave: "lojas", nome: "Lojas", cor: CORES[1] },
            ]}
          />
        </CartaoGrafico>
        <CartaoGrafico
          titulo="Estoque por local (R$)"
          tabela={{ colunas: [{ label: "Local", key: "local" }, { label: "Valor", key: "valor", tipo: "moeda" }], linhas: e.porLocal }}
          vazio={vazioSe(e.porLocal, "valor")}
          altura={Math.max(200, top(e.porLocal, 12).length * 30 + 20)}
        >
          <GraficoRanking dados={top(e.porLocal, 12)} chave="valor" nome="Valor" rotulo="local" tipo="moeda" />
        </CartaoGrafico>
      </Grade>
    </>
  );
}

function ManutencaoCompras({ d }) {
  const { manutencao: m, compras: c } = d;
  return (
    <>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Indicador rotulo="Chamados no período" valor={numero(m.totais.total)} detalhe={`${m.totais.abertas} ainda abertos`} icone="🔧" destaque />
        <Indicador rotulo="Tempo médio" valor={m.totais.tempoMedioDias === null ? "—" : `${numero(m.totais.tempoMedioDias, 1)} dias`} icone="⏱️" />
        <Indicador rotulo="Valor comprado" valor={reaisCurto(c.totais.valorReais)} detalhe={`${c.totais.compras} pedidos`} icone="🛒" />
        <Indicador rotulo="Compras a caminho" valor={numero(c.totais.aCaminho)} icone="🚚" />
      </div>
      <Grade>
        <CartaoGrafico
          titulo="Chamados abertos × resolvidos"
          legenda={[
            { nome: "Abertos", cor: CORES[0] },
            { nome: "Resolvidos", cor: CORES[1] },
          ]}
          tabela={tabSerie([
            { label: "Abertos", key: "abertas", tipo: "numero" },
            { label: "Resolvidos", key: "fechadas", tipo: "numero" },
          ])}
          vazio={vazioSe(m.serie, "abertas") && vazioSe(m.serie, "fechadas")}
        >
          <GraficoEvolucao
            dados={m.serie}
            series={[
              { chave: "abertas", nome: "Abertos", cor: CORES[0], tipo: "barra" },
              { chave: "fechadas", nome: "Resolvidos", cor: CORES[1], tipo: "barra" },
            ]}
          />
        </CartaoGrafico>
        <CartaoGrafico titulo="Chamados por tipo de problema" tabela={{ colunas: [{ label: "Tipo", key: "tipo" }, { label: "Chamados", key: "quantidade", tipo: "numero" }], linhas: m.porTipo }} vazio={vazioSe(m.porTipo, "quantidade")} livre>
          <GraficoRosca dados={fatias(m.porTipo, "quantidade", "tipo")} />
        </CartaoGrafico>
        <CartaoGrafico
          titulo="Máquinas com mais chamados"
          tabela={{ colunas: [{ label: "Máquina", key: "maquina" }, { label: "Chamados", key: "quantidade", tipo: "numero" }], linhas: m.porMaquina }}
          vazio={vazioSe(m.porMaquina, "quantidade")}
          altura={Math.max(200, top(m.porMaquina).length * 30 + 20)}
        >
          <GraficoRanking dados={top(m.porMaquina)} chave="quantidade" nome="Chamados" rotulo="maquina" />
        </CartaoGrafico>
        <CartaoGrafico titulo="Compras no tempo (R$)" tabela={tabSerie([{ label: "Valor", key: "valorReais", tipo: "moeda" }])} vazio={vazioSe(c.serie, "valorReais")}>
          <GraficoEvolucao dados={c.serie} tipo="moeda" series={[{ chave: "valorReais", nome: "Valor comprado", cor: CORES[0], tipo: "barra" }]} />
        </CartaoGrafico>
        <CartaoGrafico
          titulo="Fornecedores"
          subtitulo="Quanto foi comprado de cada um"
          tabela={{ colunas: [{ label: "Fornecedor", key: "fornecedor" }, { label: "Valor", key: "valorReais", tipo: "moeda" }], linhas: c.porFornecedor }}
          vazio={vazioSe(c.porFornecedor, "valorReais")}
          altura={Math.max(200, top(c.porFornecedor).length * 30 + 20)}
        >
          <GraficoRanking dados={top(c.porFornecedor)} chave="valorReais" nome="Valor" rotulo="fornecedor" tipo="moeda" />
        </CartaoGrafico>
        <CartaoGrafico titulo="O que foi comprado" subtitulo="Prêmios, insumos e peças (R$)" tabela={{ colunas: [{ label: "Tipo", key: "tipo" }, { label: "Valor", key: "valorReais", tipo: "moeda" }], linhas: c.porTipo }} vazio={vazioSe(c.porTipo, "valorReais")} livre>
          <GraficoRosca dados={fatias(c.porTipo, "valorReais", "tipo")} tipo="moeda" />
        </CartaoGrafico>
      </Grade>
    </>
  );
}

const CONTEUDO = {
  geral: { secoes: ["resumo", "lojas"], Componente: VisaoGeral },
  financeiro: { secoes: ["financeiro"], Componente: Financeiro },
  maquinas: { secoes: ["maquinas", "movimentacoes"], Componente: Maquinas },
  premios: { secoes: ["premios", "estoque"], Componente: Premios },
  manutencao: { secoes: ["manutencao", "compras"], Componente: ManutencaoCompras },
};

// ---------------------------------------------------------------- página

export function Graficos() {
  const [filtros, mudar] = useFiltros();
  const [params, setParams] = useSearchParams();
  const opcoes = useOpcoes(BASE);
  const abaId = ABAS.some((a) => a.id === params.get("aba")) ? params.get("aba") : "geral";
  const { secoes, Componente } = CONTEUDO[abaId];

  const irPara = (id) => {
    const p = new URLSearchParams(params);
    p.set("aba", id);
    setParams(p, { replace: true });
  };
  const linkRelatorio = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v));

  return (
    <div className="fin-tema min-h-screen">
      <Navbar />
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="flex items-center gap-3 text-4xl font-extrabold">
              <span className="text-5xl">📈</span>
              <span className="text-gradient">Gráficos</span>
            </h1>
            <p className="mt-1 text-slate-600">Evolução, rankings e composição de tudo — passe o mouse para ver os valores.</p>
          </div>
          <Link to={`/relatorios?${linkRelatorio}`} className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 shadow-sm hover:border-orange-300 hover:text-orange-700 md:self-auto">
            📊 Ver relatório detalhado
          </Link>
        </div>
        <IAgarraAssistente />

        <BarraFiltros filtros={filtros} mudar={mudar} opcoes={opcoes} />

        <nav className="mb-6 -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Grupos de gráficos">
          {ABAS.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => irPara(a.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-bold transition ${
                a.id === abaId ? "fin-gradiente text-white shadow-md shadow-orange-500/30" : "bg-white text-slate-700 ring-1 ring-slate-200 hover:text-orange-700 hover:ring-orange-300"
              }`}
              aria-current={a.id === abaId ? "page" : undefined}
            >
              <span>{a.icone}</span>
              {a.nome}
            </button>
          ))}
        </nav>

        <ComDados key={abaId} secoes={secoes} filtros={filtros}>
          {(d) => <Componente d={d} />}
        </ComDados>
      </div>
      <Footer />
    </div>
  );
}
