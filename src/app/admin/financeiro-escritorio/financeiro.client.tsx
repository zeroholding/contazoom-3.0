"use client";

import {
  CalendarClock, Check, CircleAlert, CircleDollarSign, ClipboardList, Clock3,
  History, Pencil, Plus, Receipt, Search, Tag, Wallet, X, type LucideIcon,
} from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Modal } from "@/app/components/views/ui/tarefas/Modal";
import { CATEGORIAS_ESCRITORIO, lerValorDespesa, MEIOS_PAGAMENTO, situacaoDespesa, somarDiasEscritorio, type DespesaEscritorio } from "@/lib/financeiro-escritorio";

const ENDERECO = "/api/admin/financeiro-escritorio";
const painel = "min-w-0 rounded-xl border border-hairline bg-superficie";
const campo = "min-h-10 w-full min-w-0 rounded-lg border border-hairline-forte bg-superficie px-3 text-sm text-tinta";
const botao = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-hairline-forte bg-superficie px-3 text-sm font-semibold text-tinta hover:bg-fundo disabled:opacity-50";
const principal = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-marca-forte px-4 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-50";
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dinheiro = (valor: number) => moeda.format(valor / 100);
const local = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" });
const dataBr = (valor: string) => valor.slice(0, 10).split("-").reverse().join("/");
const somar = (contas: DespesaEscritorio[]) => contas.reduce((total, conta) => total + conta.valorCentavos, 0);
const contagem = (total: number, singular: string, plural: string) => `${total} ${total === 1 ? singular : plural}`;
const normalizar = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

type Dados = { hoje: string; de: string; ate: string; contas: DespesaEscritorio[]; historico: DespesaEscritorio[]; categorias: string[] };
type Edicao = { acao: "nova"; id: string } | { acao: "editar" | "pagar" | "cancelar"; item: DespesaEscritorio };
type Filtro = "todas" | "vencidas" | "proximas";

const situacoes = {
  prevista: { texto: "A vencer", classe: "bg-blue-50 text-blue-800", icone: Clock3 },
  hoje: { texto: "Vence hoje", classe: "bg-amber-50 text-amber-900", icone: CalendarClock },
  vencida: { texto: "Vencida", classe: "bg-rose-50 text-rose-800", icone: CircleAlert },
  paga: { texto: "Paga", classe: "bg-emerald-50 text-emerald-800", icone: Check },
  cancelada: { texto: "Cancelada", classe: "bg-slate-100 text-slate-700", icone: X },
} as const;

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const resposta = await fetch(url, { cache: "no-store", ...init });
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) throw new Error(dados?.error ?? "Não foi possível concluir a operação.");
  return dados as T;
}

function Campo({ nome, children, classe = "" }: { nome: string; children: ReactNode; classe?: string }) {
  return <label className={`grid min-w-0 gap-1.5 text-xs font-semibold text-tinta-suave ${classe}`}>{nome}{children}</label>;
}

function Indicador({ rotulo, valor, detalhe, icone: Icone, cor }: {
  rotulo: string; valor: string; detalhe: string; icone: LucideIcon; cor: string;
}) {
  return <div className={`${painel} p-4 sm:p-5`}>
    <span className={`mb-3 grid size-9 place-items-center rounded-lg ${cor}`}><Icone size={18} aria-hidden /></span>
    <p className="text-xs font-semibold text-tinta-suave">{rotulo}</p>
    <p className="mt-1 break-words text-lg font-bold tracking-tight tabular-nums sm:text-2xl">{valor}</p>
    <p className="mt-1 text-xs text-tinta-suave">{detalhe}</p>
  </div>;
}

export default function FinanceiroEscritorio() {
  const [aba, setAba] = useState<"contas" | "extrato">("contas");
  const [dados, setDados] = useState<Dados | null>(null);
  const [periodo, setPeriodo] = useState({ de: "", ate: "" });
  const [periodoForm, setPeriodoForm] = useState({ de: "", ate: "" });
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [editor, setEditor] = useState<Edicao | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [erroForm, setErroForm] = useState("");
  const [aviso, setAviso] = useState("");
  const [revisao, setRevisao] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setCarregando(true);
    setErro("");
    const parametros = periodo.de ? "?" + new URLSearchParams(periodo) : "";
    api<Dados>(ENDERECO + parametros, { signal: controller.signal }).then((resposta) => {
      if (controller.signal.aborted) return;
      setDados(resposta);
      setPeriodoForm({ de: resposta.de, ate: resposta.ate });
    }).catch((falha: Error) => {
      if (!controller.signal.aborted) setErro(falha.message);
    }).finally(() => {
      if (!controller.signal.aborted) setCarregando(false);
    });
    return () => controller.abort();
  }, [periodo, revisao]);

  function abrir(item: Edicao) {
    setErroForm("");
    setEditor(item);
  }

  function fechar() {
    if (!ocupado) setEditor(null);
  }

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (!editor || ocupado) return;
    const form = new FormData(evento.currentTarget);
    const corpo: Record<string, unknown> = { acao: editor.acao, id: editor.acao === "nova" ? editor.id : editor.item.id };
    if (editor.acao === "nova" || editor.acao === "editar") {
      const valor = lerValorDespesa(String(form.get("valor") ?? ""));
      if (valor === null) { setErroForm("Informe um valor positivo com até duas casas decimais."); return; }
      Object.assign(corpo, {
        descricao: form.get("descricao"), fornecedor: form.get("fornecedor"), categoria: form.get("categoria"),
        vencimento: form.get("vencimento"), observacao: form.get("observacao"), valorCentavos: valor,
      });
    } else if (editor.acao === "pagar") {
      Object.assign(corpo, { pagoEm: form.get("pagoEm"), meioPagamento: form.get("meioPagamento") });
    }
    setOcupado(true);
    setErroForm("");
    setAviso("");
    try {
      await api(ENDERECO, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
      });
      setEditor(null);
      setAviso(editor.acao === "pagar" ? "Pagamento registrado no extrato." : editor.acao === "cancelar" ? "Conta cancelada." : "Conta salva.");
      setRevisao((n) => n + 1);
    } catch (falha) {
      setErroForm((falha as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const hoje = dados?.hoje ?? "";
  const contas = dados?.contas ?? [];
  const historico = dados?.historico ?? [];
  const vencidas = contas.filter((item) => item.vencimento.slice(0, 10) < hoje);
  const proximas = hoje ? contas.filter((item) => item.vencimento.slice(0, 10) >= hoje && item.vencimento.slice(0, 10) <= somarDiasEscritorio(hoje, 30)) : [];
  const categorias = Array.from(new Set([...CATEGORIAS_ESCRITORIO, ...(dados?.categorias ?? [])])).sort((a, b) => a.localeCompare(b, "pt-BR"));
  const termo = normalizar(busca.trim());
  const origem = aba === "extrato" ? historico : filtro === "vencidas" ? vencidas : filtro === "proximas" ? proximas : contas;
  const visiveis = origem.filter((item) => (!categoria || item.categoria === categoria) &&
    normalizar([item.descricao, item.fornecedor, item.categoria].join(" ")).includes(termo));
  function dataExtrato(item: DespesaEscritorio) {
    return item.pagoEm ?? (item.canceladoEm ? local.format(new Date(item.canceladoEm)) : "");
  }
  const linhas = aba === "contas" ? visiveis : [...visiveis].sort((a, b) => dataExtrato(b).localeCompare(dataExtrato(a)));
  const pagos = linhas.filter((item) => item.pagoEm);
  const totalPago = somar(pagos);
  const totais = new Map<string, number>();
  for (const item of pagos) totais.set(item.categoria, (totais.get(item.categoria) ?? 0) + item.valorCentavos);
  const grupos = Array.from(totais).sort((a, b) => b[1] - a[1]);
  const alvo = editor && editor.acao !== "nova" ? editor.item : null;
  const titulo = editor?.acao === "nova" ? "Nova conta a pagar" : editor?.acao === "editar" ? "Editar conta" : editor?.acao === "pagar" ? "Registrar pagamento" : "Cancelar conta";

  return <div className="mx-auto grid max-w-[1480px] gap-4 p-4 text-tinta sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-marca-suave text-marca-forte"><Wallet size={22} aria-hidden /></span>
        <div><h1 className="text-xl font-bold tracking-tight sm:text-2xl">Despesas do escritório</h1>
          <p className="mt-0.5 text-xs text-tinta-suave sm:text-sm">Planeje vencimentos e consulte os pagamentos realizados.</p></div>
      </div>
      <button type="button" className={principal} disabled={!dados} onClick={() => abrir({ acao: "nova", id: crypto.randomUUID() })}>
        <Plus size={17} aria-hidden /> Nova conta a pagar
      </button>
    </header>
    {erro && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{erro}
      {" "}<button type="button" className="font-semibold underline" onClick={() => setRevisao((n) => n + 1)}>Tentar novamente</button></p>}
    {aviso && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{aviso}</p>}
    {dados && <>
      <div className="grid min-w-0 grid-cols-2 gap-3 lg:grid-cols-4">
        <Indicador rotulo="Em aberto" valor={dinheiro(somar(contas))} detalhe={contagem(contas.length, "conta pendente", "contas pendentes")} icone={Wallet} cor="bg-marca-suave text-marca-forte" />
        <Indicador rotulo="Vencidas" valor={dinheiro(somar(vencidas))} detalhe={contagem(vencidas.length, "conta em atraso", "contas em atraso")} icone={CircleAlert} cor="bg-rose-50 text-rose-700" />
        <Indicador rotulo="Próximos 30 dias" valor={dinheiro(somar(proximas))} detalhe={`${contagem(proximas.length, "vencimento", "vencimentos")}, incluindo hoje`} icone={CalendarClock} cor="bg-amber-50 text-amber-800" />
        <Indicador rotulo="Pago no período do extrato" valor={dinheiro(somar(historico.filter((i) => i.pagoEm)))}
          detalhe={`${dataBr(dados.de)} a ${dataBr(dados.ate)}`} icone={CircleDollarSign} cor="bg-emerald-50 text-emerald-800" />
      </div>
      <nav className={painel + " flex flex-wrap gap-1.5 p-1.5"} aria-label="Financeiro do escritório">
        {([["contas", "Contas a pagar", ClipboardList], ["extrato", "Extrato histórico", History]] as const).map(([id, rotulo, Icone]) => (
          <button key={id} type="button" aria-pressed={aba === id} onClick={() => { setAba(id); setBusca(""); setCategoria(""); }}
            className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold ${aba === id ? "bg-marca-suave text-marca-forte" : "text-tinta-suave hover:bg-fundo"}`}>
            <Icone size={16} aria-hidden />{rotulo}
          </button>
        ))}
      </nav>
      <div className={painel + " grid gap-4 p-4 sm:p-5"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-bold"><Receipt size={18} className="text-marca-forte" aria-hidden />{aba === "contas" ? "Vencimentos do escritório" : "Movimentações do período"}</h2>
          {carregando && <span role="status" className="text-xs text-tinta-suave">Atualizando…</span>}
        </div>
        {aba === "extrato" && <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); setPeriodo(periodoForm); }}>
          <Campo nome="De"><input className={campo} type="date" required max={periodoForm.ate || hoje} value={periodoForm.de} onChange={(e) => setPeriodoForm({ ...periodoForm, de: e.target.value })} /></Campo>
          <Campo nome="Até"><input className={campo} type="date" required min={periodoForm.de} max={hoje} value={periodoForm.ate} onChange={(e) => setPeriodoForm({ ...periodoForm, ate: e.target.value })} /></Campo>
          <button type="submit" className={botao} disabled={carregando}>Aplicar período</button>
        </form>}
        <div className="flex flex-wrap items-end gap-3">
          <Campo nome="Buscar lançamento" classe="w-full sm:w-72"><span className="flex min-w-0 items-center gap-2 rounded-lg border border-hairline-forte bg-superficie px-3 focus-within:border-marca">
            <Search size={15} className="shrink-0" aria-hidden />
            <input type="search" className="min-h-10 w-full min-w-0 !border-0 !bg-transparent !px-0 text-sm !shadow-none !outline-none" placeholder="Descrição ou fornecedor" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </span></Campo>
          <Campo nome="Categoria"><select className={campo} value={categoria} onChange={(e) => setCategoria(e.target.value)}>
            <option value="">Todas as categorias</option>{categorias.map((c) => <option key={c}>{c}</option>)}
          </select></Campo>
          {aba === "contas" && <Campo nome="Vencimento"><select className={campo} value={filtro} onChange={(e) => setFiltro(e.target.value as Filtro)}>
            <option value="todas">Todos em aberto</option><option value="proximas">Próximos 30 dias</option><option value="vencidas">Vencidas</option>
          </select></Campo>}
        </div>
      </div>
      {aba === "extrato" && grupos.length > 0 && <section className={painel + " grid gap-3 p-4 sm:p-5"}>
        <div className="flex flex-wrap justify-between gap-2">
          <h2 className="flex items-center gap-2 font-bold"><Tag size={17} className="text-marca-forte" aria-hidden /> Pagamentos por categoria</h2>
          <p className="text-sm font-bold tabular-nums">{dinheiro(totalPago)}</p>
        </div>
        <dl className="grid gap-x-6 gap-y-3 lg:grid-cols-2">
          {grupos.map(([nome, valor]) => <div key={nome} className="grid gap-1">
            <div className="flex items-baseline justify-between gap-2 text-xs"><dt className="font-semibold">{nome}</dt><dd className="shrink-0 tabular-nums">{dinheiro(valor)}</dd></div>
            <div className="h-1.5 overflow-hidden rounded-full bg-marca-suave" aria-hidden><div className="h-full rounded-full bg-marca" style={{ width: `${valor / totalPago * 100}%` }} /></div>
          </div>)}
        </dl>
      </section>}
      <section aria-label={aba === "contas" ? "Lista de contas em aberto" : "Lista do extrato"} className={painel + " divide-y divide-hairline"}>
        {!linhas.length && <div className="flex items-center gap-3 p-5 text-sm text-tinta-suave"><Receipt size={20} className="text-marca-forte" aria-hidden />
          {aba === "contas" ? "Nenhuma conta em aberto neste recorte." : "Nenhuma movimentação no período e filtros selecionados."}</div>}
        {linhas.map((item) => {
          const status = situacaoDespesa(item, hoje);
          const { icone: Icone, texto, classe } = situacoes[status];
          return <article key={item.id} className="grid min-w-0 gap-3 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.65fr)_minmax(104px,.6fr)_minmax(124px,.65fr)_auto] lg:items-center">
            <div className="min-w-0">
              <h3 className="break-words text-sm font-bold">{item.descricao}</h3>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 break-words text-xs text-tinta-suave"><Tag size={13} aria-hidden />{item.categoria}{item.fornecedor && ` · ${item.fornecedor}`}</p>
              {(item.observacao || item.baixadoPor || item.canceladoPor) && <details className="mt-1 text-xs text-tinta-suave">
                <summary className="cursor-pointer font-semibold text-marca-forte">Detalhes</summary>
                {item.observacao && <p className="mt-1 whitespace-pre-wrap break-words">{item.observacao}</p>}
                {item.baixadoPor && <p className="mt-1 break-words">Baixa registrada por {item.baixadoPor}</p>}
                {item.canceladoPor && <p className="mt-1 break-words">Cancelada por {item.canceladoPor}</p>}
              </details>}
            </div>
            <div><p className="text-xs text-tinta-suave">{item.pagoEm ? "Pagamento" : item.canceladoEm ? "Cancelamento" : "Vencimento"}</p>
              <p className="text-sm font-semibold tabular-nums">{dataBr(aba === "extrato" ? dataExtrato(item) : item.vencimento)}</p>
              {item.meioPagamento && <p className="text-xs text-tinta-suave">{item.meioPagamento}</p>}</div>
            <div><p className="text-sm font-bold tabular-nums">{dinheiro(item.valorCentavos)}</p>
              <span className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-xs font-semibold ${classe}`}><Icone size={13} aria-hidden />{texto}</span></div>
            {aba === "contas" && <div className="flex flex-wrap items-center gap-2 lg:justify-end">
              <button type="button" className={botao} onClick={() => abrir({ acao: "pagar", item })}><Check size={15} className="text-emerald-700" aria-hidden /> Registrar pagamento</button>
              <button type="button" className={botao} aria-label={`Editar ${item.descricao}`} title="Editar" onClick={() => abrir({ acao: "editar", item })}><Pencil size={15} aria-hidden /></button>
              <button type="button" className={botao} aria-label={`Cancelar ${item.descricao}`} title="Cancelar conta" onClick={() => abrir({ acao: "cancelar", item })}><X size={15} aria-hidden /></button>
            </div>}
          </article>;
        })}
      </section>
    </>}
    {!dados && carregando && <p role="status" className="text-sm text-tinta-suave">Consultando as contas do escritório…</p>}
    {editor && <Modal aberto titulo={titulo} icone={editor.acao === "pagar" ? "CheckCircle2" : "FileText"} largura="md" onFechar={fechar}
      rodape={<><button type="button" className={botao} disabled={ocupado} onClick={fechar}>Voltar</button>
        <button type="submit" form="despesa-escritorio" className={principal} disabled={ocupado}>
          {ocupado ? "Salvando…" : editor.acao === "pagar" ? "Confirmar pagamento" : editor.acao === "cancelar" ? "Confirmar cancelamento" : "Salvar conta"}
        </button></>}>
      <form id="despesa-escritorio" onSubmit={(e) => void salvar(e)}>
        <fieldset disabled={ocupado} className="grid min-w-0 gap-3 sm:grid-cols-2">
          {(editor.acao === "nova" || editor.acao === "editar") && <>
            <Campo nome="Descrição"><input autoComplete="off" required name="descricao" maxLength={160} className={campo} defaultValue={alvo?.descricao} placeholder="Ex. Internet do escritório" /></Campo>
            <Campo nome="Fornecedor (opcional)"><input name="fornecedor" maxLength={120} className={campo} defaultValue={alvo?.fornecedor ?? ""} /></Campo>
            <Campo nome="Categoria"><input list="categorias-escritorio" name="categoria" required maxLength={80} className={campo} defaultValue={alvo?.categoria} placeholder="Escolha ou digite" /></Campo>
            <datalist id="categorias-escritorio">{categorias.map((nome) => <option key={nome} value={nome} />)}</datalist>
            <Campo nome="Valor (R$)"><input name="valor" required inputMode="decimal" className={campo} defaultValue={alvo ? (alvo.valorCentavos / 100).toFixed(2).replace(".", ",") : ""} placeholder="0,00" /></Campo>
            <Campo nome="Vencimento"><input name="vencimento" type="date" required className={campo} defaultValue={alvo?.vencimento.slice(0, 10) ?? hoje} /></Campo>
            <div className="sm:col-span-2"><Campo nome="Observação (opcional)"><textarea name="observacao" rows={3} maxLength={500} className={campo + " py-2"} defaultValue={alvo?.observacao ?? ""} /></Campo></div>
          </>}
          {(editor.acao === "pagar" || editor.acao === "cancelar") && <p className="rounded-lg bg-fundo p-3 text-sm font-semibold sm:col-span-2">{alvo?.descricao} · {dinheiro(alvo?.valorCentavos ?? 0)}</p>}
          {editor.acao === "pagar" && <>
            <Campo nome="Data do pagamento"><input name="pagoEm" type="date" max={hoje} required className={campo} defaultValue={hoje} /></Campo>
            <Campo nome="Meio de pagamento"><select className={campo} name="meioPagamento" defaultValue="" required><option disabled value="">Selecione</option>{MEIOS_PAGAMENTO.map((opcao) => <option key={opcao}>{opcao}</option>)}</select></Campo>
          </>}
          {editor.acao === "cancelar" && <p className="text-sm text-tinta-suave sm:col-span-2">A conta sairá dos vencimentos e ficará no histórico como cancelada.</p>}
          {erroForm && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800 sm:col-span-2" role="alert">{erroForm}</p>}
        </fieldset>
      </form>
    </Modal>}
  </div>;
}
