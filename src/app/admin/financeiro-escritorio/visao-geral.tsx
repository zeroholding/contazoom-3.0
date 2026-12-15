"use client";

import {
  BarChart3, CalendarClock, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, Clock3,
  Download, LayoutDashboard, Wallet,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  Bar, CartesianGrid, Cell, ComposedChart, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import {
  normalizarEscritorio, situacaoDespesa, somarDiasEscritorio, somarMesesEscritorio,
  type CadastroEscritorio, type MovimentoEscritorio,
} from "@/lib/financeiro-escritorio";
import { api, botao, campo, Campo, contagem, dataBr, dinheiro, ENDERECO, Indicador, mesBr, painel, somar, Titulo } from "./interface";

const cores = ["#d74708", "#f07622", "#fb9a4d", "#ffc17e", "#955035", "#a56619", "#73566d"];
const meses = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
const mesCurto = new Intl.DateTimeFormat("pt-BR", { month: "short", year: "2-digit", timeZone: "UTC" });
const inteiro = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const semana = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
const faixas = ["Semana", "Mês", "Trimestre"] as const;
type Faixa = typeof faixas[number];
const estados = {
  aberta: { nome: "A vencer", ponto: "bg-orange-500", texto: "text-tinta" },
  vencida: { nome: "Vencida", ponto: "bg-rose-600", texto: "text-rose-800" },
  paga: { nome: "Paga", ponto: "bg-emerald-600", texto: "text-emerald-800" },
} as const;
type Estado = keyof typeof estados;
const chavesEstado = Object.keys(estados) as Estado[];
const dataUtc = (data: string) => new Date(data + "T00:00:00Z");
const vencimento = (item: MovimentoEscritorio) => item.vencimento.slice(0, 10);
const chaveCategoria = (item: MovimentoEscritorio) => item.categoriaId ?? "texto:" + normalizarEscritorio(item.categoria);

function estado(item: MovimentoEscritorio, hoje: string): Estado {
  const situacao = situacaoDespesa(item, hoje);
  return situacao === "paga" || situacao === "vencida" ? situacao : "aberta";
}

function exportarCSV(itens: MovimentoEscritorio[], mes: string) {
  const celula = (v: string) => '"' + (/^[\s\u0000-\u001f]*[=+\-@]/.test(v) ? "'" : "") + v.replaceAll('"', '""') + '"';
  const linhas = [["Descrição", "Categoria", "Tipo de custo", "Competência", "Vencimento", "Pagamento", "Valor (R$)"],
    ...itens.map((i) => [i.descricao, i.categoria, i.tipoCusto === "fixo" ? "Fixo" : i.tipoCusto === "variavel" ? "Variável" : "",
      i.competencia ? mesBr(i.competencia) : "", dataBr(i.vencimento), i.pagoEm ? dataBr(i.pagoEm) : "",
      (i.valorCentavos / 100).toFixed(2).replace(".", ",")])];
  const url = URL.createObjectURL(new Blob(["\ufeff" + linhas.map((l) => l.map(celula).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "despesas-competencia-" + mes + ".csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function porData(itens: MovimentoEscritorio[]) {
  const dias = new Map<string, MovimentoEscritorio[]>();
  for (const item of itens) {
    const dia = vencimento(item);
    const lista = dias.get(dia) ?? [];
    lista.push(item);
    dias.set(dia, lista);
  }
  return dias;
}

function intervalo(faixa: Faixa, mes: string, selecionado: string) {
  const inicio = mes + "-01";
  if (faixa === "Semana") {
    const base = selecionado || inicio;
    const domingo = somarDiasEscritorio(base, -dataUtc(base).getUTCDay());
    return [domingo, somarDiasEscritorio(domingo, 7)];
  }
  if (faixa === "Trimestre") {
    const primeiro = (Number(mes.slice(5)) - 1) % 3;
    return [somarMesesEscritorio(mes, -primeiro) + "-01", somarMesesEscritorio(mes, 3 - primeiro) + "-01"];
  }
  return [inicio, somarMesesEscritorio(mes, 1) + "-01"];
}

function Calendario({ mes, hoje, dias, selecionado, selecionar, mudarMes }: {
  mes: string; hoje: string; dias: Map<string, MovimentoEscritorio[]>; selecionado: string;
  selecionar: (dia: string) => void; mudarMes: (mes: string) => void;
}) {
  const primeiro = mes + "-01";
  const proximo = somarMesesEscritorio(mes, 1) + "-01";
  const deslocamento = dataUtc(primeiro).getUTCDay();
  const numeroDias = dataUtc(somarDiasEscritorio(proximo, -1)).getUTCDate();
  const tamanho = Math.ceil((deslocamento + numeroDias) / 7) * 7;
  const contasDia = [...(dias.get(selecionado) ?? [])].sort((a, b) => a.descricao.localeCompare(b.descricao, "pt-BR"));
  const totais = chavesEstado.map((status) => Array.from(dias).filter(([dia]) => dia >= primeiro && dia < proximo)
    .flatMap(([, itens]) => itens).filter((item) => estado(item, hoje) === status).length);
  return <section className={painel + " p-4 sm:p-5"}>
    <h2 className="font-bold">Calendário de vencimentos</h2>
    <div className="my-3 flex items-center justify-between gap-2">
      <button type="button" aria-label="Mês anterior" className={botao + " !min-h-8 !px-2"} onClick={() => mudarMes(somarMesesEscritorio(mes, -1))}
        disabled={mes <= "2000-01"}><ChevronLeft size={16} aria-hidden /></button>
      <p className="text-center text-sm font-bold capitalize">{meses.format(dataUtc(primeiro))}</p>
      <button type="button" aria-label="Próximo mês" className={botao + " !min-h-8 !px-2"} onClick={() => mudarMes(somarMesesEscritorio(mes, 1))}
        disabled={mes >= "2099-12"}><ChevronRight size={16} aria-hidden /></button>
    </div>
    <div className="grid grid-cols-7 gap-1 text-center">
      {semana.map((nome) => <span key={nome} className="py-1 text-[11px] font-semibold text-tinta-suave">{nome}</span>)}
      {Array.from({ length: tamanho }, (_, indice) => {
        const dia = somarDiasEscritorio(primeiro, indice - deslocamento);
        const contas = dias.get(dia) ?? [];
        const marcadores = chavesEstado.filter((status) => contas.some((item) => estado(item, hoje) === status));
        if (!dia.startsWith(mes)) return <span key={dia} aria-hidden className="py-1.5 text-xs text-tinta-suave/50">{Number(dia.slice(-2))}</span>;
        return <button type="button" key={dia} onClick={() => selecionar(dia)} aria-pressed={selecionado === dia}
          aria-current={dia === hoje ? "date" : undefined} aria-label={dataBr(dia) + " · " + contagem(contas.length)}
          className={`grid min-h-9 justify-items-center rounded-lg pt-1 text-xs font-semibold ${selecionado === dia ? "bg-marca-suave text-marca-forte ring-1 ring-marca" : dia === hoje ? "bg-fundo ring-1 ring-hairline-forte" : "hover:bg-fundo"}`}>
          {Number(dia.slice(-2))}
          <span className="flex min-h-2 gap-0.5" aria-hidden>{marcadores.map((status) => <span key={status} className={"size-1.5 rounded-full " + estados[status].ponto} />)}</span>
        </button>;
      })}
    </div>
    <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-tinta-suave">
      {chavesEstado.map((status, i) => <span key={status} className="inline-flex items-center gap-1">
        <span className={"size-2 rounded-full " + estados[status].ponto} aria-hidden />{estados[status].nome} ({totais[i]})
      </span>)}
    </div>
    {selecionado && <div className="mt-3 border-t border-hairline pt-3 text-xs">
      <p className="font-semibold">{dataBr(selecionado)}</p>
      {!contasDia.length ? <p className="mt-1 text-tinta-suave">Sem vencimentos neste dia.</p> : <ul className="mt-1 grid gap-1">
        {contasDia.map((item) => <li key={item.id} className="flex justify-between gap-2">
          <span className="min-w-0 break-words">{item.descricao} <span className={estados[estado(item, hoje)].texto}>· {estados[estado(item, hoje)].nome}</span></span>
          <strong className="shrink-0">{dinheiro(item.valorCentavos)}</strong></li>)}
      </ul>}
    </div>}
  </section>;
}

function Matriz({ itens, hoje, mes, selecionado, faixa, mudar, nomeCategoria }: {
  itens: MovimentoEscritorio[]; hoje: string; mes: string; selecionado: string; faixa: Faixa; mudar: (faixa: Faixa) => void;
  nomeCategoria: (item: MovimentoEscritorio) => string;
}) {
  const [inicio, fim] = intervalo(faixa, mes, selecionado);
  const recorte = itens.filter((item) => vencimento(item) >= inicio && vencimento(item) < fim);
  const dias = porData(recorte);
  const datas = Array.from(dias.keys()).sort();
  const grupos = new Map<string, { nome: string; itens: MovimentoEscritorio[] }>();
  for (const item of recorte) {
    const chave = chaveCategoria(item);
    const grupo = grupos.get(chave) ?? { nome: nomeCategoria(item), itens: [] };
    grupo.itens.push(item);
    grupos.set(chave, grupo);
  }
  return <section className={painel + " grid content-start gap-3 p-4 sm:p-5"}>
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div><h2 className="font-bold">Vencimentos por categoria</h2>
        <p className="mt-0.5 text-xs text-tinta-suave">{dataBr(inicio)} a {dataBr(somarDiasEscritorio(fim, -1))}</p></div>
      <div className="flex rounded-lg bg-fundo p-1" aria-label="Período dos vencimentos">
        {faixas.map((opcao) => <button type="button" key={opcao} aria-pressed={faixa === opcao}
          className={`rounded-md px-2 py-1.5 text-xs font-semibold ${faixa === opcao ? "bg-superficie text-marca-forte shadow-sm" : "text-tinta-suave"}`}
          onClick={() => mudar(opcao)}>{opcao}</button>)}
      </div>
    </header>
    {!datas.length ? <p className="rounded-lg bg-fundo p-4 text-sm text-tinta-suave">Sem vencimentos neste período.</p> :
      <div className="overflow-x-auto rounded-lg border border-hairline">
        <table className="w-full text-left text-xs tabular-nums">
          <thead className="bg-fundo text-tinta-suave"><tr>
            <th className="sticky left-0 z-10 bg-fundo p-3">Categoria</th>
            {datas.map((dia) => <th key={dia} className="whitespace-nowrap px-3 py-2 text-right">
              {dataBr(dia).slice(0, 5)}<span className="block font-normal">{semana[dataUtc(dia).getUTCDay()]}</span></th>)}
            <th className="px-3 py-2 text-right">Total</th>
          </tr></thead>
          <tbody className="divide-y divide-hairline">
            {Array.from(grupos).sort((a, b) => a[1].nome.localeCompare(b[1].nome, "pt-BR")).map(([id, grupo]) => {
              const grupoDias = porData(grupo.itens);
              return <tr key={id}>
                <th scope="row" className="sticky left-0 z-10 min-w-32 bg-superficie p-3 font-semibold">{grupo.nome}</th>
                {datas.map((dia) => <td key={dia} className="whitespace-nowrap p-3 text-right">
                  {chavesEstado.map((status) => {
                    const valor = somar((grupoDias.get(dia) ?? []).filter((item) => estado(item, hoje) === status));
                    return valor > 0 && <div key={status} className={"flex items-center justify-end gap-1 " + estados[status].texto}>
                      <span aria-hidden className={"size-1.5 rounded-full " + estados[status].ponto} /><span className="sr-only">{estados[status].nome} </span>{dinheiro(valor)}</div>;
                  })}
                </td>)}
                <td className="whitespace-nowrap p-3 text-right font-bold">{dinheiro(somar(grupo.itens))}</td>
              </tr>;
            })}
          </tbody>
          <tfoot className="bg-marca-suave/60 font-bold"><tr><th scope="row" className="sticky left-0 z-10 bg-superficie p-3">Total por dia</th>
            {datas.map((dia) => <td key={dia} className="whitespace-nowrap p-3 text-right">{dinheiro(somar(dias.get(dia) ?? []))}</td>)}
            <td className="whitespace-nowrap bg-marca-forte p-3 text-right text-white">{dinheiro(somar(recorte))}</td>
          </tr></tfoot>
        </table>
      </div>}
  </section>;
}

export default function VisaoGeral({ hoje, cadastros, revisao }: { hoje: string; cadastros: CadastroEscritorio[]; revisao: number }) {
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const [categoria, setCategoria] = useState("");
  const [tipo, setTipo] = useState("");
  const [faixa, setFaixa] = useState<Faixa>("Mês");
  const [selecionado, setSelecionado] = useState(hoje);
  const [resultado, setResultado] = useState<{ mes: string; revisao: number; movimentos: MovimentoEscritorio[] }>();
  const [erro, setErro] = useState("");
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api<{ movimentos: MovimentoEscritorio[] }>(ENDERECO + "?" + new URLSearchParams({ mes }), { signal: controller.signal })
      .then(({ movimentos }) => { if (!controller.signal.aborted) setResultado({ mes, revisao, movimentos }); })
      .catch((falha) => { if (!controller.signal.aborted) setErro((falha as Error).message); });
    return () => controller.abort();
  }, [mes, revisao, tentativa]);

  const pronto = resultado?.mes === mes && resultado.revisao === revisao;
  const movimentos = pronto ? resultado.movimentos : [];
  const categorias = new Map(cadastros.filter((i) => i.tipo === "categoria").map((i) => [i.id, i.nome]));
  for (const item of movimentos) if (!categorias.has(chaveCategoria(item))) categorias.set(chaveCategoria(item), item.categoria);
  if (categoria && !categorias.has(categoria)) categorias.set(categoria, "Categoria selecionada");
  const nomeCategoria = (item: MovimentoEscritorio) => categorias.get(chaveCategoria(item)) ?? item.categoria;
  const itens = movimentos.filter((i) => (!categoria || chaveCategoria(i) === categoria) &&
    (!tipo || (i.tipoCusto ?? "sem") === tipo));
  const doMes = itens.filter((i) => i.competencia?.startsWith(mes));
  const aberto = doMes.filter((i) => !i.pagoEm);
  const pagas = doMes.filter((i) => i.pagoEm);
  const proximas = itens.filter((i) => !i.pagoEm && vencimento(i) >= hoje && vencimento(i) <= somarDiasEscritorio(hoje, 7));
  const vencidas = itens.filter((i) => !i.pagoEm && vencimento(i) < hoje);
  const somaMes = somar(doMes);
  const serie = Array.from({ length: 6 }, (_, indice) => {
    const periodo = somarMesesEscritorio(mes, indice - 5);
    return { mes: mesCurto.format(dataUtc(periodo + "-01")), valor: somar(itens.filter((item) => item.competencia?.startsWith(periodo))), atual: periodo === mes };
  });
  const anterior = serie[serie.length - 2].valor;
  const variacao = anterior ? new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1, signDisplay: "exceptZero" }).format((somaMes - anterior) / anterior) : "—";
  const totais = new Map<string, number>();
  for (const item of doMes) totais.set(chaveCategoria(item), (totais.get(chaveCategoria(item)) ?? 0) + item.valorCentavos);
  const fatias = Array.from(totais, ([id, valor]) => ({ id, nome: categorias.get(id) ?? id, valor })).sort((a, b) => b.valor - a.valor);
  const fatiasVisiveis = fatias.length > 7
    ? [...fatias.slice(0, 6), { id: "demais", nome: "Demais categorias", valor: fatias.slice(6).reduce((total, grupo) => total + grupo.valor, 0) }]
    : fatias;
  const classificacoes = [
    { nome: "Fixo", valor: somar(doMes.filter((i) => i.tipoCusto === "fixo")), cor: "bg-marca" },
    { nome: "Variável", valor: somar(doMes.filter((i) => i.tipoCusto === "variavel")), cor: "bg-orange-300" },
    { nome: "Sem classificação", valor: somar(doMes.filter((i) => !i.tipoCusto)), cor: "bg-slate-400" },
  ];
  const percentual = (valor: number) => somaMes ? Math.round(valor * 100 / somaMes) : 0;

  function mudarMes(proximo: string) {
    if (!/^20\d{2}-(0[1-9]|1[0-2])$/.test(proximo)) return;
    setErro("");
    setMes(proximo);
    setSelecionado(proximo === hoje.slice(0, 7) ? hoje : proximo + "-01");
  }

  return <>
    <Titulo titulo="Contas a pagar — Visão geral" icone={LayoutDashboard}>
      <button type="button" className={botao} disabled={!pronto || !doMes.length} onClick={() => exportarCSV(doMes, mes)}>
        <Download size={16} className="text-marca-forte" aria-hidden /> Exportar CSV da competência
      </button>
    </Titulo>
    <div className={painel + " grid gap-3 p-3 sm:grid-cols-3 sm:p-4"}>
      <Campo nome="Competência"><input className={campo} type="month" min="2000-01" max="2099-12" value={mes}
        onChange={(e) => mudarMes(e.target.value)} /></Campo>
      <Campo nome="Categoria"><select className={campo} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
        <option value="">Todas as categorias</option>{Array.from(categorias).sort((a, b) => a[1].localeCompare(b[1], "pt-BR")).map(([id, nome]) => <option key={id} value={id}>{nome}</option>)}
      </select></Campo>
      <Campo nome="Tipo de custo"><select className={campo} value={tipo} onChange={(e) => setTipo(e.target.value)}>
        <option value="">Todos os tipos</option><option value="fixo">Fixo</option><option value="variavel">Variável</option><option value="sem">Sem classificação</option>
      </select></Campo>
    </div>
    {erro && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{erro} <button type="button" className="font-semibold underline"
      onClick={() => { setErro(""); setTentativa((n) => n + 1); }}>Tentar novamente</button></p>}
    {!pronto && !erro && <p role="status" className="rounded-lg bg-fundo p-4 text-sm text-tinta-suave">Carregando visão geral…</p>}
    {pronto && <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Indicador rotulo="Total de despesas do mês" valor={dinheiro(somaMes)} detalhe={contagem(doMes.length) + " por competência"} icone={Wallet} cor="bg-marca-suave text-marca-forte" />
        <Indicador rotulo="Em aberto no mês" valor={dinheiro(somar(aberto))} detalhe={contagem(aberto.length)} icone={Clock3} cor="bg-marca-suave text-marca-forte" />
        <Indicador rotulo="Pagas da competência" valor={dinheiro(somar(pagas))} detalhe={contagem(pagas.length)} icone={CircleCheck} cor="bg-emerald-50 text-emerald-800" />
        <Indicador rotulo="Vencem em até 7 dias" valor={dinheiro(somar(proximas))} detalhe={contagem(proximas.length) + " a partir de hoje"} icone={CalendarClock} cor="bg-amber-50 text-amber-800" />
        <Indicador rotulo="Vencidas" valor={dinheiro(somar(vencidas))} detalhe={contagem(vencidas.length) + " de todos os meses"} icone={CircleAlert} cor="bg-rose-50 text-rose-800" />
        <Indicador rotulo="Evolução das despesas" valor={variacao} detalhe={anterior ? "vs. competência anterior" : "Sem base no mês anterior"} icone={BarChart3} cor="bg-marca-suave text-marca-forte" />
      </div>
      <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <section className={painel + " p-4 sm:p-5 lg:col-span-2 xl:col-span-1"}>
          <h2 className="font-bold">Evolução das despesas</h2><p className="mt-0.5 text-xs text-tinta-suave">Total por competência · últimos seis meses</p>
          {serie.some((p) => p.valor > 0) ? <div className="mt-3 h-56 min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <ComposedChart data={serie} margin={{ top: 8, right: 5, left: -12, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#e5e7eb" /><XAxis dataKey="mes" tickLine={false} axisLine={false} fontSize={11} />
                <YAxis tickFormatter={(v) => inteiro.format(v / 100)} tickLine={false} axisLine={false} fontSize={11} />
                <Tooltip formatter={(v) => [dinheiro(Number(v)), "Total"]} />
                <Bar dataKey="valor" radius={[5, 5, 0, 0]} maxBarSize={48} isAnimationActive={false}>
                  {serie.map((p) => <Cell key={p.mes} fill={p.atual ? "#d74708" : "#ffd8b9"} />)}
                </Bar><Line type="linear" dataKey="valor" stroke="#d74708" strokeWidth={2} dot={{ r: 3 }} legendType="none" tooltipType="none" isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div> : <p className="mt-3 rounded-lg bg-fundo p-4 text-sm text-tinta-suave">Sem despesas com competência neste intervalo.</p>}
        </section>
        <section className={painel + " p-4 sm:p-5"}>
          <h2 className="font-bold">Despesas por categoria</h2><p className="mt-0.5 text-xs text-tinta-suave">{mesBr(mes)} · inclui pagas</p>
          {fatias.length ? <div className="mt-3 flex flex-wrap items-center gap-3">
            <div className="relative mx-auto h-32 w-32 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart><Pie data={fatiasVisiveis} dataKey="valor" nameKey="nome" innerRadius={43} outerRadius={62} isAnimationActive={false}>
                  {fatiasVisiveis.map((f, i) => <Cell key={f.id} fill={cores[i % cores.length]} />)}
                </Pie><Tooltip formatter={(v) => dinheiro(Number(v))} /></PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 grid place-items-center text-[11px] font-bold">{dinheiro(somaMes)}</div>
            </div>
            <ul className="grid min-w-32 flex-1 gap-1.5">
              {fatiasVisiveis.map((f, i) => <li key={f.id} className="flex items-start justify-between gap-1 text-xs" title={dinheiro(f.valor)}>
                <span className="flex min-w-0 items-baseline gap-1.5"><span className="size-2 shrink-0 rounded-sm" style={{ backgroundColor: cores[i % cores.length] }} />{f.nome}</span>
                <span className="text-tinta-suave">{percentual(f.valor)}%</span></li>)}
            </ul>
          </div> : <p className="mt-3 rounded-lg bg-fundo p-4 text-sm text-tinta-suave">Sem despesas nesta competência.</p>}
        </section>
        <section className={painel + " p-4 sm:p-5"}>
          <h2 className="font-bold">Classificação de custos</h2><p className="mt-0.5 text-xs text-tinta-suave">{mesBr(mes)} · fixos e variáveis</p>
          <dl className="mt-4 grid gap-3">
            {classificacoes.filter((c) => c.nome !== "Sem classificação" || c.valor > 0).map((c) => <div key={c.nome} className="grid gap-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-1 text-xs"><dt className="font-semibold">{c.nome}</dt>
                <dd>{dinheiro(c.valor)} <span className="ml-1 text-tinta-suave">{percentual(c.valor)}%</span></dd></div>
              <div className="h-1.5 rounded-full bg-fundo" aria-hidden><div className={"h-full rounded-full " + c.cor} style={{ width: percentual(c.valor) + "%" }} /></div>
            </div>)}
          </dl>
        </section>
      </div>
      <div className="grid items-start gap-3 xl:grid-cols-[minmax(280px,0.75fr)_minmax(0,2fr)]">
        <Calendario mes={mes} hoje={hoje} dias={porData(itens)} selecionado={selecionado} selecionar={setSelecionado} mudarMes={mudarMes} />
        <Matriz mes={mes} hoje={hoje} itens={itens} selecionado={selecionado} faixa={faixa} mudar={setFaixa} nomeCategoria={nomeCategoria} />
      </div>
    </>}
  </>;
}
