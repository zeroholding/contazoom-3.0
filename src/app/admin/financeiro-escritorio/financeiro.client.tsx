"use client";

import {
  Archive, CalendarClock, Check, CircleAlert, ClipboardList, Clock3, History,
  LayoutDashboard, Paperclip, Pencil, Plus, Receipt, Tag, X,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Modal } from "@/app/components/views/ui/tarefas/Modal";
import {
  normalizarEscritorio, situacaoDespesa, somarDiasEscritorio, type CadastroEscritorio, type DespesaEscritorio,
} from "@/lib/financeiro-escritorio";
import Cadastros from "./cadastros";
import {
  api, botao, Busca, campo, Campo, contagem, dataBr, dinheiro, ENDERECO, Escolha, gravar, mesBr, painel, principal, somar, Titulo,
} from "./interface";
import Lancamento from "./lancamento";
import VisaoGeral from "./visao-geral";

const local = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" });
const abas = [
  ["visao", "Visão geral", LayoutDashboard], ["contas", "Contas a pagar", ClipboardList],
  ["extrato", "Extrato histórico", History], ["cadastros", "Cadastros", Archive],
] as const;
type Aba = typeof abas[number][0];
type Dados = { hoje: string; de: string; ate: string; contas: DespesaEscritorio[]; historico: DespesaEscritorio[]; categorias: string[]; cadastros: CadastroEscritorio[] };
type Acao = { tipo: "pagar" | "cancelar"; item: DespesaEscritorio } | { tipo: "nova" } | { tipo: "editar"; item: DespesaEscritorio };
type Filtro = "todas" | "vencidas" | "proximas";
const situacoes = {
  prevista: { texto: "A vencer", classe: "bg-blue-50 text-blue-800", icone: Clock3 },
  hoje: { texto: "Vence hoje", classe: "bg-amber-50 text-amber-900", icone: CalendarClock },
  vencida: { texto: "Vencida", classe: "bg-rose-50 text-rose-800", icone: CircleAlert },
  paga: { texto: "Paga", classe: "bg-emerald-50 text-emerald-800", icone: Check },
  cancelada: { texto: "Cancelada", classe: "bg-slate-100 text-slate-700", icone: X },
} as const;

function dataExtrato(item: DespesaEscritorio) {
  return item.pagoEm ?? (item.canceladoEm ? local.format(new Date(item.canceladoEm)) : "");
}

function Baixa({ acao, dados, fechar, concluir }: {
  acao: Extract<Acao, { tipo: "pagar" | "cancelar" }>; dados: Dados; fechar: () => void; concluir: (pagoEm: string) => void;
}) {
  const [forma, setForma] = useState("");
  const [saida, setSaida] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const cancelar = acao.tipo === "cancelar";

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (ocupado) return;
    const pagoEm = String(new FormData(evento.currentTarget).get("pagoEm") ?? "");
    setOcupado(true);
    setErro("");
    try {
      await gravar({ acao: acao.tipo, id: acao.item.id, pagoEm, formaPagamentoId: forma, contaSaidaId: saida });
      concluir(pagoEm);
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return <Modal aberto titulo={cancelar ? "Cancelar conta" : "Registrar pagamento"} icone={cancelar ? "FileText" : "CheckCircle2"}
    largura="md" onFechar={() => { if (!ocupado) fechar(); }}
    rodape={<>
      <button type="button" className={botao} disabled={ocupado} onClick={fechar}>Voltar</button>
      <button type="submit" form="movimento-escritorio" className={principal} disabled={ocupado}>
        {ocupado ? "Salvando…" : cancelar ? "Confirmar cancelamento" : "Confirmar pagamento"}
      </button>
    </>}>
    <form id="movimento-escritorio" onSubmit={salvar}>
      <fieldset disabled={ocupado} className="grid gap-3 sm:grid-cols-2">
        <p className="rounded-lg bg-fundo p-3 text-sm font-semibold sm:col-span-2">{acao.item.descricao} · {dinheiro(acao.item.valorCentavos)}</p>
        {cancelar ? <p className="text-sm text-tinta-suave sm:col-span-2">A conta ficará no extrato histórico como cancelada.</p> : <>
          <Campo nome="Data do pagamento"><input name="pagoEm" type="date" min="2000-01-01" max={dados.hoje} required className={campo} defaultValue={dados.hoje} /></Campo>
          <Escolha nome="Forma de pagamento" valor={forma} mudar={setForma} opcoes={dados.cadastros.filter((c) => c.tipo === "forma" && c.ativo)} obrigatorio />
          <Escolha nome="Conta de saída" valor={saida} mudar={setSaida} opcoes={dados.cadastros.filter((c) => c.tipo === "saida" && c.ativo)} vazio="Não informada" />
        </>}
        {erro && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 sm:col-span-2">{erro}</p>}
      </fieldset>
    </form>
  </Modal>;
}

function Lista({ dados, extrato, carregando, periodo, mudarPeriodo, abrir }: {
  dados: Dados; extrato: boolean; carregando: boolean; periodo: { de: string; ate: string };
  mudarPeriodo: (periodo: { de: string; ate: string }) => void; abrir: (acao: Acao) => void;
}) {
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [periodoForm, setPeriodoForm] = useState(periodo);
  const fim = somarDiasEscritorio(dados.hoje, 30);
  const origem = extrato ? dados.historico : dados.contas;
  const categorias = Array.from(new Set([...dados.categorias, ...dados.cadastros.filter((c) => c.tipo === "categoria").map((c) => c.nome)]))
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  const termo = normalizarEscritorio(busca);
  const linhas = origem.filter((item) => {
    if (categoria && item.categoria !== categoria) return false;
    if (!normalizarEscritorio([item.descricao, item.fornecedor, item.categoria, item.subcategoria, item.referencia].join(" ")).includes(termo)) return false;
    const vencimento = item.vencimento.slice(0, 10);
    return extrato || filtro === "todas" || (filtro === "vencidas" ? vencimento < dados.hoje : vencimento >= dados.hoje && vencimento <= fim);
  });
  if (extrato) linhas.sort((a, b) => dataExtrato(b).localeCompare(dataExtrato(a)));
  const pagas = linhas.filter((item) => item.pagoEm);
  const totalPago = somar(pagas);
  const totais = new Map<string, number>();
  for (const item of pagas) {
    const chave = item.subcategoria ? item.categoria + " / " + item.subcategoria : item.categoria;
    totais.set(chave, (totais.get(chave) ?? 0) + item.valorCentavos);
  }
  const grupos = Array.from(totais).sort((a, b) => b[1] - a[1]);

  return <>
    <Titulo titulo={extrato ? "Extrato histórico" : "Contas a pagar"} subtitulo={extrato ? "Pagamentos por data da baixa e lançamentos cancelados." : "Acompanhe as despesas em aberto do escritório."}
      icone={extrato ? History : ClipboardList} />
    <div className={painel + " grid gap-4 p-4 sm:p-5"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold"><Receipt size={18} className="text-marca-forte" aria-hidden />{extrato ? "Movimentações do período" : "Vencimentos do escritório"}</h2>
        {carregando ? <span role="status" className="text-xs text-tinta-suave">Atualizando…</span> :
          <span className="text-xs text-tinta-suave">{contagem(linhas.length)}{!extrato && " · " + dinheiro(somar(linhas))}</span>}
      </div>
      {extrato && <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); mudarPeriodo(periodoForm); }}>
        <Campo nome="De"><input className={campo} type="date" required max={periodoForm.ate || dados.hoje} value={periodoForm.de} onChange={(e) => setPeriodoForm({ ...periodoForm, de: e.target.value })} /></Campo>
        <Campo nome="Até"><input className={campo} type="date" required min={periodoForm.de} max={dados.hoje} value={periodoForm.ate} onChange={(e) => setPeriodoForm({ ...periodoForm, ate: e.target.value })} /></Campo>
        <button type="submit" className={botao} disabled={carregando}>Aplicar período</button>
      </form>}
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-72"><Busca legenda="Buscar lançamento" placeholder="Descrição, fornecedor ou referência" valor={busca} mudar={setBusca} /></div>
        <Escolha nome="Categoria" valor={categoria} mudar={setCategoria} vazio="Todas as categorias" opcoes={categorias.map((c) => ({ id: c, nome: c }))} />
        {!extrato && <Campo nome="Vencimento"><select className={campo} value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)}>
          <option value="todas">Todos em aberto</option><option value="proximas">Próximos 30 dias</option><option value="vencidas">Vencidas</option>
        </select></Campo>}
      </div>
    </div>
    {extrato && grupos.length > 0 && <section className={painel + " grid gap-3 p-4 sm:p-5"}>
      <div className="flex flex-wrap justify-between gap-2">
        <h2 className="flex items-center gap-2 font-bold"><Tag size={17} className="text-marca-forte" aria-hidden /> Pagamentos por categoria</h2>
        <p className="text-sm font-bold tabular-nums">{dinheiro(totalPago)}</p>
      </div>
      <dl className="grid gap-x-6 gap-y-3 lg:grid-cols-2">
        {grupos.map(([nome, valor]) => <div key={nome} className="grid gap-1">
          <div className="flex items-baseline justify-between gap-2 text-xs"><dt className="font-semibold">{nome}</dt><dd className="shrink-0 tabular-nums">{dinheiro(valor)}</dd></div>
          <div className="h-1.5 overflow-hidden rounded-full bg-marca-suave" aria-hidden><div className="h-full rounded-full bg-marca" style={{ width: valor / totalPago * 100 + "%" }} /></div>
        </div>)}
      </dl>
    </section>}
    <section aria-label={extrato ? "Lista do extrato" : "Lista de contas em aberto"} className={painel + " divide-y divide-hairline"}>
      {!linhas.length && <p className="flex items-center gap-3 p-5 text-sm text-tinta-suave"><Receipt size={20} className="text-marca-forte" aria-hidden />
        {extrato ? "Nenhuma movimentação no período e filtros selecionados." : "Nenhuma conta em aberto neste recorte."}</p>}
      {linhas.map((item) => {
        const { icone: Icone, texto, classe } = situacoes[situacaoDespesa(item, dados.hoje)];
        return <article key={item.id} className="grid min-w-0 gap-3 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(110px,.8fr)_minmax(120px,.6fr)_auto] lg:items-center">
          <div className="min-w-0">
            <h3 className="break-words text-sm font-bold">{item.descricao}</h3>
            <p className="mt-1 flex flex-wrap items-center gap-1.5 break-words text-xs text-tinta-suave"><Tag size={13} aria-hidden />
              {[item.categoria, item.subcategoria, item.fornecedor].filter(Boolean).join(" · ")}</p>
            <details className="mt-1 text-xs text-tinta-suave">
              <summary className="cursor-pointer font-semibold text-marca-forte">Detalhes{item.anexos.length ? " · " + contagem(item.anexos.length, "anexo", "anexos") : ""}</summary>
              <p className="mt-1">{item.tipoCusto === "fixo" ? "Custo fixo" : item.tipoCusto === "variavel" ? "Custo variável" : "Custo sem classificação"} · {item.recorrente ? "Recorrente" : "Avulsa"}</p>
              {item.referencia && <p className="mt-1 break-words">Referência {item.referencia}</p>}
              {item.observacao && <p className="mt-1 whitespace-pre-wrap break-words">{item.observacao}</p>}
              {item.baixadoPor && <p className="mt-1 break-words">Baixa registrada por {item.baixadoPor}</p>}
              {item.canceladoPor && <p className="mt-1 break-words">Cancelada por {item.canceladoPor}</p>}
              {item.anexos.map((anexo) => <a key={anexo.id} href={ENDERECO + "?anexo=" + encodeURIComponent(anexo.id)}
                className="mt-1 flex w-fit items-center gap-1.5 break-all font-semibold text-marca-forte hover:underline"><Paperclip size={13} className="shrink-0" aria-hidden />{anexo.nome}</a>)}
            </details>
          </div>
          <div className="text-xs text-tinta-suave">
            <p>{item.competencia ? "Competência " + mesBr(item.competencia) : "Sem competência"}</p>
            <p className="mt-0.5">Vencimento <strong className="text-tinta">{dataBr(item.vencimento)}</strong></p>
            {extrato && <p className="mt-0.5">{item.pagoEm ? "Pagamento " : "Cancelamento "}<strong className="text-tinta">{dataBr(dataExtrato(item))}</strong></p>}
            {item.meioPagamento && <p className="mt-0.5">{item.meioPagamento}{item.contaSaida ? " · " + item.contaSaida : ""}</p>}
            {!item.meioPagamento && item.contaSaida && <p className="mt-0.5">{item.contaSaida}</p>}
          </div>
          <div><p className="text-sm font-bold tabular-nums">{dinheiro(item.valorCentavos)}</p>
            <span className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold ${classe}`}><Icone size={13} aria-hidden />{texto}</span></div>
          {!extrato && <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <button type="button" className={botao} onClick={() => abrir({ tipo: "pagar", item })}><Check size={15} className="text-emerald-700" aria-hidden /> Registrar pagamento</button>
            <button type="button" className={botao} aria-label={"Editar " + item.descricao} title="Editar" onClick={() => abrir({ tipo: "editar", item })}><Pencil size={15} aria-hidden /></button>
            <button type="button" className={botao} aria-label={"Cancelar " + item.descricao} title="Cancelar conta" onClick={() => abrir({ tipo: "cancelar", item })}><X size={15} aria-hidden /></button>
          </div>}
        </article>;
      })}
    </section>
  </>;
}

export default function FinanceiroEscritorio() {
  const [aba, setAba] = useState<Aba>("visao");
  const [dados, setDados] = useState<Dados | null>(null);
  const [periodo, setPeriodo] = useState({ de: "", ate: "" });
  const [acao, setAcao] = useState<Acao | null>(null);
  const [revisao, setRevisao] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const raiz = useRef<HTMLDivElement>(null);
  const tela = acao?.tipo === "nova" || acao?.tipo === "editar" ? acao.tipo : aba;

  useEffect(() => { raiz.current?.scrollIntoView({ block: "start" }); }, [tela]);

  useEffect(() => {
    const controller = new AbortController();
    const parametros = periodo.de ? "?" + new URLSearchParams(periodo) : "";
    api<Dados>(ENDERECO + parametros, { signal: controller.signal }).then((resposta) => {
      if (!controller.signal.aborted) setDados(resposta);
    }).catch((falha: Error) => {
      if (!controller.signal.aborted) setErro(falha.message);
    }).finally(() => {
      if (!controller.signal.aborted) setCarregando(false);
    });
    return () => controller.abort();
  }, [periodo, revisao]);

  function atualizar() {
    setCarregando(true);
    setErro("");
    setRevisao((n) => n + 1);
  }

  function abrir(proxima: Acao) {
    setAviso("");
    setAcao(proxima);
  }

  function concluir(pagoEm: string) {
    setAviso(pagoEm ? "Pagamento registrado no extrato." : acao?.tipo === "cancelar" ? "Conta cancelada." : "Conta salva.");
    if (pagoEm && (pagoEm < (periodo.de || dados?.de || "") || pagoEm > (periodo.ate || dados?.ate || ""))) {
      setPeriodo({ de: pagoEm.slice(0, 7) + "-01", ate: pagoEm });
    }
    setAba(pagoEm ? "extrato" : "contas");
    setAcao(null);
    atualizar();
  }

  return <div ref={raiz} className="mx-auto grid max-w-[1600px] gap-4 p-4 text-tinta sm:p-6">
    {erro && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{erro}{" "}
      <button type="button" className="font-semibold underline" onClick={atualizar}>Tentar novamente</button></p>}
    {aviso && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{aviso}</p>}
    {!dados && carregando && <p role="status" className="text-sm text-tinta-suave">Consultando as contas do escritório…</p>}
    {dados && (acao?.tipo === "nova" || acao?.tipo === "editar" ?
      <Lancamento item={acao.tipo === "editar" ? acao.item : undefined} hoje={dados.hoje} cadastros={dados.cadastros}
        voltar={() => setAcao(null)} atualizar={atualizar} concluir={concluir} /> : <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav className={painel + " flex flex-wrap gap-1 p-1.5"} aria-label="Financeiro do escritório">
          {abas.map(([id, rotulo, Icone]) => <button key={id} type="button" aria-pressed={aba === id} onClick={() => { setAba(id); setAviso(""); }}
            className={`inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm font-semibold ${aba === id ? "bg-marca-suave text-marca-forte" : "text-tinta-suave hover:bg-fundo"}`}>
            <Icone size={16} aria-hidden />{rotulo}
          </button>)}
        </nav>
        <button type="button" className={principal} onClick={() => abrir({ tipo: "nova" })}><Plus size={17} aria-hidden /> Nova conta a pagar</button>
      </div>
      {aba === "visao" && <VisaoGeral hoje={dados.hoje} cadastros={dados.cadastros} revisao={revisao} />}
      {aba === "cadastros" && <Cadastros dados={dados.cadastros} atualizar={atualizar} />}
      {(aba === "contas" || aba === "extrato") && <Lista key={aba + (aba === "extrato" ? dados.de + dados.ate : "")}
        dados={dados} extrato={aba === "extrato"} carregando={carregando} abrir={abrir}
        periodo={{ de: dados.de, ate: dados.ate }} mudarPeriodo={(novo) => { setCarregando(true); setErro(""); setPeriodo(novo); }} />}
      {acao && <Baixa acao={acao} dados={dados} fechar={() => setAcao(null)} concluir={concluir} />}
    </>)}
  </div>;
}
