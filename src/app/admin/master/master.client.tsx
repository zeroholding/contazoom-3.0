"use client";

import Link from "next/link";
import {
  ArrowDownToLine, BarChart3, BriefcaseBusiness, CalendarDays, ChevronDown, ChevronRight, FileLock2, FileText,
  History, ListChecks, LockKeyhole, PackageOpen, Plus, Receipt, SlidersHorizontal, Upload, Users,
} from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { REGIME_LABEL } from "@/lib/tarefa-etapas";
import {
  CATEGORIAS_DOCUMENTO, CATEGORIAS_MASTER, TIPOS_MASTER, resumirLinhasMaster, type LinhaMaster,
} from "@/lib/master-competencia";
import { Celula, competenciaBR, dinheiro, EstadoVazio, Indicadores, painel, Tabela, TituloSecao, type Apuracao } from "./master.dashboard";
import styles from "./master.module.css";

type Empresa = { id: string; razaoSocial: string; cnpj: string | null; regime: string };
type Oferta = { id: string; nome: string; categoria: string; tipo: string; ativa: boolean; venda: number; custo: number };
type Revisao = {
  id: number; competencia: string; fim: string | null; nome: string; venda: number; custo: number;
  acao: string; autor: string; criadoEm: string;
};
type Contrato = { id: string; empresa: Empresa; inicio: string; tipo: string; revisoes: Revisao[] };
type Dados = { empresas: Empresa[]; ofertas: Oferta[]; contratos: Contrato[]; apuracoes: Apuracao[] };
type Documento = { id: string; nome: string; categoria: string; tamanho: number; autor: string; criadoEm: string };
type Salvar = (dados: object, sucesso: string) => Promise<boolean>;

const abas = [
  { id: "painel", nome: "Indicadores", icone: BarChart3 },
  { id: "catalogo", nome: "Catálogo", icone: PackageOpen },
  { id: "contratos", nome: "Contratos", icone: BriefcaseBusiness },
  { id: "apuracao", nome: "Apuração mensal", icone: ListChecks },
  { id: "documentos", nome: "Documentos internos", icone: FileLock2 },
] as const;
type Aba = (typeof abas)[number]["id"];
const apresentacao: Record<Aba, { titulo: string; descricao: string }> = {
  painel: { titulo: "Visão da diretoria", descricao: "Acompanhe faturamento, rentabilidade e movimento da carteira." },
  catalogo: { titulo: "Catálogo comercial", descricao: "Gerencie os planos, produtos e serviços oferecidos aos clientes." },
  contratos: { titulo: "Gestão de contratos", descricao: "Consulte serviços contratados, valores e vigências por empresa." },
  apuracao: { titulo: "Apuração mensal", descricao: "Confira os serviços da competência e o valor a cobrar por cliente." },
  documentos: { titulo: "Documentos internos", descricao: "Consulte contratos, propostas e aditivos por empresa." },
};
const tipos: Record<string, string> = { RECORRENTE: "Recorrente", PONTUAL: "Pontual" };
const categorias: Record<string, string> = { PLANO: "Plano", PRODUTO: "Produto", SERVICO: "Serviço" };
const valor = (centavos: number) => (centavos / 100).toFixed(2);
const regimeBR = (regime: string) => REGIME_LABEL[regime] ?? regime;
const campo = "min-h-10 w-full min-w-0 rounded-xl border border-[#e3e6ee] bg-[#fafbfc] px-3 text-sm text-tinta focus-visible:outline-2 focus-visible:outline-marca";
const botao = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-hairline-forte bg-superficie px-3 text-xs font-bold text-tinta transition-colors hover:border-marca-borda hover:text-marca-forte disabled:opacity-50";
const primario = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-marca-forte px-4 text-xs font-bold text-white transition-colors hover:bg-[#ba430d] disabled:opacity-50";

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const resposta = await fetch(url, { cache: "no-store", ...init });
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) throw new Error(dados?.error ?? "Não foi possível concluir a operação.");
  return dados as T;
}

function json(dados: object): RequestInit {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dados) };
}

function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5 text-xs font-semibold text-tinta-suave">{rotulo}{children}</label>;
}

function EmpresaSelect({ empresas, value, onChange, todas = false }: {
  empresas: Empresa[]; value: string; onChange: (id: string) => void; todas?: boolean;
}) {
  return <select className={campo} value={value} onChange={(e) => onChange(e.target.value)} required={!todas}>
    <option value="">{todas ? "Todas as empresas" : "Selecione a empresa"}</option>
    {empresas.map((empresa) => (
      <option key={empresa.id} value={empresa.id}>{empresa.razaoSocial}{empresa.cnpj ? ` · ${empresa.cnpj}` : ""}</option>
    ))}
  </select>;
}

export function GestaoMaster({ hoje, diretoria }: { hoje: string; diretoria: boolean }) {
  const [aba, setAba] = useState<Aba>("painel");
  const [dados, setDados] = useState<Dados | null>(null);
  const [filtro, setFiltro] = useState({ de: hoje, ate: hoje, empresa: "", regime: "", plano: "", servico: "" });
  const [mesApuracao, setMesApuracao] = useState(hoje);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [recarregar, setRecarregar] = useState(0);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [carregando, setCarregando] = useState(true);
  const de = aba === "apuracao" ? mesApuracao : aba === "painel" ? filtro.de : hoje;
  const ate = aba === "apuracao" ? mesApuracao : aba === "painel" ? filtro.ate : hoje;

  useEffect(() => {
    const controller = new AbortController();
    if (!de || !ate) { setDados(null); setCarregando(false); return; }
    setCarregando(true);
    setErro("");
    api<Dados>(`/api/master?${new URLSearchParams({ de, ate })}`, { signal: controller.signal })
      .then((resposta) => { if (!controller.signal.aborted) setDados(resposta); })
      .catch((falha: Error) => { if (!controller.signal.aborted) { setErro(falha.message); setDados(null); } })
      .finally(() => { if (!controller.signal.aborted) setCarregando(false); });
    return () => controller.abort();
  }, [de, ate, recarregar]);

  const salvar: Salvar = async (corpo, mensagem) => {
    if (ocupado) return false;
    setOcupado(true);
    setErro("");
    setAviso("");
    try {
      await api("/api/master", json(corpo));
      setAviso(mensagem);
      setRecarregar((atual) => atual + 1);
      return true;
    } catch (falha) {
      setErro((falha as Error).message);
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const apuracoes = dados?.apuracoes ?? [];
  const regimes = [...new Set([...(dados?.empresas ?? []).map((e) => e.regime), ...apuracoes.flatMap((a) => a.linhas.map((l) => l.regime))])].sort();
  const cotas = apuracoes.map((mes) => ({ ...mes, linhas: mes.linhas.filter((l) =>
    (!filtro.empresa || l.empresaId === filtro.empresa) &&
    (!filtro.regime || l.regime === filtro.regime) &&
    ((!filtro.plano && !filtro.servico) || (l.categoria === "PLANO" ? l.ofertaId === filtro.plano : l.ofertaId === filtro.servico))
  ) }));
  const apuracao = apuracoes.find((item) => item.competencia === mesApuracao);
  const temFiltro = filtro.de !== hoje || filtro.ate !== hoje || Boolean(filtro.empresa || filtro.regime || filtro.plano || filtro.servico);
  const periodo = filtro.de && filtro.ate
    ? filtro.de === filtro.ate ? competenciaBR(filtro.de) : `${competenciaBR(filtro.de)} a ${competenciaBR(filtro.ate)}`
    : "Selecione o período";
  const abrir = (destino: Aba) => { setAba(destino); setErro(""); setAviso(""); };

  return <div className="mx-auto grid w-full max-w-[1680px] min-w-0 gap-4 p-3.5 sm:p-5 lg:px-7 lg:py-5">
      <header className={`${styles.capa} flex flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-7 sm:py-6`}>
        <Grafismo />
        <div className="min-w-0">
          <div className="mb-2.5 flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-lg border border-[#ffb48255] bg-[#ffd7b51c] text-[#ffb58a]"><LockKeyhole size={14} aria-hidden /></span>
            <span className="text-[11px] font-bold text-[#ffcab0]">Acesso da diretoria</span>
          </div>
          <h1 className="text-2xl font-bold leading-tight tracking-[-0.04em] sm:text-[2rem]">{apresentacao[aba].titulo}</h1>
          <p className="mt-1.5 max-w-[54ch] text-xs leading-relaxed text-[#e1dce6] sm:text-sm">{apresentacao[aba].descricao}</p>
        </div>
        {diretoria && <Link href="/admin#acessos-master" className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-xl border border-white/35 bg-[#201b2caa] px-3.5 text-xs font-bold text-white transition-colors hover:bg-[#3d2c41]">
          <Users size={16} aria-hidden /> Gerenciar acessos <ChevronRight size={14} aria-hidden />
        </Link>}
      </header>
      <nav aria-label="Seções da Gestão Master" className="grid min-w-0 grid-cols-2 gap-1 rounded-2xl border border-[#e5e7ed] bg-superficie p-1.5 sm:flex sm:flex-wrap">
        {abas.map(({ id, nome, icone: Icone }) => <button key={id} type="button" aria-pressed={aba === id}
          className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-2.5 text-xs font-bold transition-colors sm:px-4 ${id === "documentos" ? "col-span-2" : ""} ${aba === id ? "bg-[#fff0e5] text-[#ae3d10]" : "text-tinta-suave hover:bg-[#f5f6f9] hover:text-tinta"}`}
          onClick={() => abrir(id)}><Icone size={17} className="shrink-0" strokeWidth={1.8} aria-hidden />{nome}</button>)}
      </nav>
      {erro && <p role="alert" className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-800">{erro}</p>}
      {aviso && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{aviso}</p>}
      {aba === "painel" && <section className={`${painel} grid gap-3`} aria-label="Recorte dos indicadores">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="hidden items-center gap-2 text-sm font-bold text-tinta sm:flex"><SlidersHorizontal size={16} className="text-marca-forte" aria-hidden /> Filtros</h2>
          <button type="button" aria-expanded={filtrosAbertos} aria-controls="master-filtros" onClick={() => setFiltrosAbertos(!filtrosAbertos)}
            className="inline-flex min-h-8 items-center gap-2 text-sm font-bold text-tinta sm:hidden">
            <SlidersHorizontal size={16} className="text-marca-forte" aria-hidden /> Filtros
            <span className="text-[11px] font-semibold text-tinta-suave">{periodo}</span>
            <ChevronDown size={15} className={filtrosAbertos ? "rotate-180" : ""} aria-hidden />
          </button>
          {temFiltro && <button type="button" className="text-xs font-bold text-marca-forte hover:underline" onClick={() => setFiltro({ de: hoje, ate: hoje, empresa: "", regime: "", plano: "", servico: "" })}>Limpar filtros</button>}
        </div>
        <div id="master-filtros" className={`min-w-0 gap-2.5 sm:grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 ${filtrosAbertos ? "grid" : "hidden"}`}>
        <Campo rotulo="De"><input className={campo} type="month" value={filtro.de} onChange={(e) => setFiltro({ ...filtro, de: e.target.value })} /></Campo>
        <Campo rotulo="Até"><input className={campo} type="month" value={filtro.ate} onChange={(e) => setFiltro({ ...filtro, ate: e.target.value })} /></Campo>
        <Campo rotulo="Cliente"><EmpresaSelect empresas={dados?.empresas ?? []} todas value={filtro.empresa} onChange={(empresa) => setFiltro({ ...filtro, empresa })} /></Campo>
        <Campo rotulo="Regime tributário"><select className={campo} value={filtro.regime} onChange={(e) => setFiltro({ ...filtro, regime: e.target.value })}>
          <option value="">Todos os regimes</option>{regimes.map((r) => <option key={r} value={r}>{regimeBR(r)}</option>)}
        </select></Campo>
        {(["plano", "servico"] as const).map((chave) => <Campo key={chave} rotulo={chave === "plano" ? "Plano" : "Serviço ou produto"}>
          <select className={campo} value={filtro[chave]} onChange={(e) => setFiltro({ ...filtro, [chave]: e.target.value, [chave === "plano" ? "servico" : "plano"]: "" })}>
            <option value="">Todos</option>
            {(dados?.ofertas ?? []).filter((o) => (o.categoria === "PLANO") === (chave === "plano") || apuracoes.some((a) =>
              a.linhas.some((l) => l.ofertaId === o.id && (l.categoria === "PLANO") === (chave === "plano"))
            )).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
          </select>
        </Campo>)}
        </div>
      </section>}
      {aba === "apuracao" && <section className={`${painel} max-w-sm`}>
        <div className="mb-3"><TituloSecao icone={CalendarDays} titulo="Período da apuração" /></div>
        <Campo rotulo="Competência"><input className={campo} type="month" value={mesApuracao} onChange={(e) => setMesApuracao(e.target.value)} /></Campo>
      </section>}
      {carregando && <p role="status" className="text-sm text-tinta-suave">Consultando a carteira…</p>}
      {aba === "painel" && dados && !carregando && <Indicadores apuracoes={cotas} temCatalogo={dados.ofertas.some((oferta) => oferta.ativa)}
        temContratos={dados.contratos.length > 0} onCatalogo={() => abrir("catalogo")} onContratos={() => abrir("contratos")} />}
      {aba === "catalogo" && dados && <Catalogo ofertas={dados.ofertas} salvar={salvar} ocupado={ocupado} />}
      {aba === "contratos" && dados && <Contratos dados={dados} hoje={hoje} salvar={salvar} ocupado={ocupado} />}
      {aba === "apuracao" && apuracao && !carregando && <ApuracaoMensal key={apuracao.competencia} apuracao={apuracao} hoje={hoje} salvar={salvar} ocupado={ocupado} />}
      {aba === "documentos" && dados && <Documentos empresas={dados.empresas} />}
  </div>;
}

function Grafismo() {
  return <svg className={styles.grafismo} viewBox="0 0 610 160" preserveAspectRatio="xMaxYMid slice" fill="none" aria-hidden="true">
    <g stroke="#f3ae82" strokeOpacity=".24">
      <path d="M248 0v160m49-160v160m49-160v160m49-160v160m49-160v160m49-160v160m49-160v160m49-160v160M205 30h405M205 63h405M205 96h405M205 129h405" />
      <circle cx="543" cy="70" r="103" /><circle cx="543" cy="70" r="79" /><circle cx="543" cy="70" r="55" />
    </g>
    <path d="M251 124l77-22 67 9 68-49 54 11 79-45" stroke="#ffb382" strokeOpacity=".65" strokeWidth="2" />
    <path d="M251 124l77-22 67 9 68-49 54 11 79-45v132H251z" fill="#ee7b3d" fillOpacity=".1" />
    <g fill="#ffd1ae"><circle cx="328" cy="102" r="3" /><circle cx="395" cy="111" r="3" /><circle cx="463" cy="62" r="3" /><circle cx="517" cy="73" r="3" /></g>
  </svg>;
}

function Valores({ venda = 0, custo = 0 }: { venda?: number; custo?: number }) {
  return <>
    <Campo rotulo="Valor de venda (R$)"><input className={campo} type="number" name="venda" min="0" max="20000000" step="0.01" defaultValue={valor(venda)} required /></Campo>
    <Campo rotulo="Valor de custo (R$)"><input className={campo} type="number" name="custo" min="0" max="20000000" step="0.01" defaultValue={valor(custo)} required /></Campo>
  </>;
}

function valoresDoFormulario(form: FormData) {
  return { venda: Math.round(Number(form.get("venda")) * 100), custo: Math.round(Number(form.get("custo")) * 100) };
}

function Situacao({ children, tom }: { children: string; tom: "verde" | "laranja" | "neutro" }) {
  const fundo = { verde: "bg-[#e7f6ee] text-[#166345]", laranja: "bg-[#fff1e6] text-[#9e380b]", neutro: "bg-[#eef0f5] text-[#515d72]" };
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold ${fundo[tom]}`}>
    <span className="size-1.5 rounded-full bg-current" aria-hidden />{children}
  </span>;
}

function Catalogo({ ofertas, salvar, ocupado }: { ofertas: Oferta[]; salvar: Salvar; ocupado: boolean }) {
  const [form, setForm] = useState<Oferta | "nova" | null>(null);
  const oferta = form && form !== "nova" ? form : null;
  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dados = new FormData(event.currentTarget);
    if (await salvar({
      acao: "oferta", id: oferta?.id, nome: dados.get("nome"), categoria: dados.get("categoria"), tipo: dados.get("tipo"),
      ativa: dados.get("situacao") === "ativa", ...valoresDoFormulario(dados),
    }, "Oferta salva.")) setForm(null);
  }
  return <section className={`${painel} grid gap-4`}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <TituloSecao titulo="Planos, produtos e serviços" icone={PackageOpen} descricao="Valores padrão de venda e custo para novas contratações." />
      <button type="button" className={primario} onClick={() => setForm("nova")}><Plus size={16} aria-hidden />Nova oferta</button>
    </div>
    {form && <form key={oferta?.id ?? "nova"} onSubmit={enviar} className="rounded-xl border border-hairline bg-fundo p-4">
      <fieldset disabled={ocupado} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Campo rotulo="Nome"><input className={campo} name="nome" defaultValue={oferta?.nome} maxLength={160} required /></Campo>
        <Campo rotulo="Categoria"><select className={campo} name="categoria" defaultValue={oferta?.categoria ?? "SERVICO"}>
          {CATEGORIAS_MASTER.map((item) => <option key={item} value={item}>{categorias[item]}</option>)}
        </select></Campo>
        <Campo rotulo="Tipo"><select className={campo} name="tipo" defaultValue={oferta?.tipo}>
          {TIPOS_MASTER.map((item) => <option key={item} value={item}>{tipos[item]}</option>)}
        </select></Campo>
        <Valores venda={oferta?.venda} custo={oferta?.custo} />
        <Campo rotulo="Situação"><select className={campo} name="situacao" defaultValue={oferta?.ativa === false ? "inativa" : "ativa"}>
          <option value="ativa">Ativa</option><option value="inativa">Inativa</option>
        </select></Campo>
        <div className="flex flex-wrap gap-2">
          <button className={primario}>Salvar oferta</button>
          <button className={botao} type="button" onClick={() => setForm(null)}>Cancelar</button>
        </div>
      </fieldset>
    </form>}
    {ofertas.length ? <Tabela colunas={["Nome", "Categoria", "Tipo", "Venda padrão", "Custo padrão", "Situação", "Ações"]}>
      {ofertas.map((item) => <tr key={item.id}>
        <Celula><strong className="font-bold">{item.nome}</strong></Celula><Celula>{categorias[item.categoria]}</Celula><Celula>{tipos[item.tipo]}</Celula>
        <Celula>{dinheiro(item.venda)}</Celula><Celula>{dinheiro(item.custo)}</Celula>
        <Celula><Situacao tom={item.ativa ? "verde" : "neutro"}>{item.ativa ? "Ativa" : "Inativa"}</Situacao></Celula>
        <Celula><button className={botao} type="button" onClick={() => setForm(item)}>Editar</button></Celula>
      </tr>)}
    </Tabela> : !form && <EstadoVazio icone={PackageOpen} titulo="Nenhuma oferta cadastrada" descricao="Crie um plano, produto ou serviço para começar a vincular contratos às empresas." />}
  </section>;
}

function Contratos({ dados, hoje, salvar, ocupado }: { dados: Dados; hoje: string; salvar: Salvar; ocupado: boolean }) {
  const [empresa, setEmpresa] = useState("");
  const [novaEmpresa, setNovaEmpresa] = useState("");
  const [ofertaId, setOfertaId] = useState("");
  const [novo, setNovo] = useState<string | null>(null);
  const [acao, setAcao] = useState<{ id: string; tipo: "reajustar" | "encerrar" } | null>(null);
  const [historico, setHistorico] = useState<string | null>(null);
  const oferta = dados.ofertas.find((item) => item.id === ofertaId && item.ativa);
  const contrato = dados.contratos.find((item) => item.id === acao?.id);
  const revisao = contrato?.revisoes[0];
  const registro = dados.contratos.find((item) => item.id === historico);
  const contratosVisiveis = dados.contratos.filter((item) => !empresa || item.empresa.id === empresa);
  async function contratar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (await salvar({ acao: "contratar", id: novo, empresaId: novaEmpresa, ofertaId, inicio: form.get("inicio"), fim: form.get("fim"), ...valoresDoFormulario(form) }, "Contratação registrada.")) {
      setNovo(null); setOfertaId(""); setNovaEmpresa("");
    }
  }
  async function editar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!acao) return;
    const form = new FormData(event.currentTarget);
    if (await salvar({ acao: acao.tipo, id: acao.id, competencia: form.get("competencia"), fim: form.get("fim"), ...valoresDoFormulario(form) },
      acao.tipo === "encerrar" ? "Encerramento registrado." : "Revisão registrada.")) setAcao(null);
  }
  return <section className={`${painel} grid gap-4`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <TituloSecao titulo="Carteira de contratos" icone={BriefcaseBusiness} descricao="Contratações recorrentes e pontuais vinculadas às empresas." />
      <button type="button" className={primario} onClick={() => { setNovo(crypto.randomUUID()); setAcao(null); }}
        disabled={!dados.ofertas.some((item) => item.ativa) || !dados.empresas.length}><Plus size={16} aria-hidden />Nova contratação</button>
    </div>
    {novo && <form onSubmit={contratar} className="rounded-xl border border-hairline bg-fundo p-4">
      <fieldset disabled={ocupado} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Campo rotulo="Empresa"><EmpresaSelect empresas={dados.empresas} value={novaEmpresa} onChange={setNovaEmpresa} /></Campo>
        <Campo rotulo="Plano, serviço ou produto"><select required className={campo} value={ofertaId} onChange={(e) => setOfertaId(e.target.value)}>
          <option value="">Selecione uma oferta ativa</option>
          {dados.ofertas.filter((item) => item.ativa).map((item) => <option key={item.id} value={item.id}>{item.nome} · {tipos[item.tipo]}</option>)}
        </select></Campo>
        <Campo rotulo="Competência inicial"><input className={campo} type="month" name="inicio" defaultValue={hoje} required /></Campo>
        {oferta?.tipo === "RECORRENTE" && <Campo rotulo="Competência final (opcional)"><input className={campo} type="month" name="fim" /></Campo>}
        {oferta && <Valores key={oferta.id} venda={oferta.venda} custo={oferta.custo} />}
        <div className="flex flex-wrap items-end gap-2">
          <button className={primario} disabled={!oferta}>Registrar contratação</button>
          <button className={botao} type="button" onClick={() => setNovo(null)}>Cancelar</button>
        </div>
      </fieldset>
    </form>}
    {acao && contrato && revisao && <form key={`${acao.id}-${acao.tipo}`} className="rounded-xl border border-hairline bg-fundo p-4" onSubmit={editar}>
      <fieldset disabled={ocupado} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <legend className="mb-2 font-semibold text-tinta">{acao.tipo === "encerrar" ? "Encerrar" : "Revisar"} · {revisao.nome}</legend>
        <Campo rotulo={acao.tipo === "encerrar" ? "Última competência cobrada" : "Competência de vigência da alteração"}>
          <input className={campo} type="month" name="competencia" min={revisao.competencia} max={revisao.fim ?? undefined}
            defaultValue={hoje < revisao.competencia || (revisao.fim && hoje > revisao.fim) ? revisao.competencia : hoje} required />
        </Campo>
        {acao.tipo === "reajustar" && <>
          {contrato.tipo === "RECORRENTE" && <Campo rotulo="Competência final (opcional)"><input className={campo} type="month" name="fim" defaultValue={revisao.fim ?? ""} /></Campo>}
          <Valores venda={revisao.venda} custo={revisao.custo} />
        </>}
        <div className="flex flex-wrap items-end gap-2">
          <button className={primario}>{acao.tipo === "encerrar" ? "Confirmar encerramento" : "Salvar revisão"}</button>
          <button className={botao} type="button" onClick={() => setAcao(null)}>Cancelar</button>
        </div>
      </fieldset>
    </form>}
    <div className="max-w-md"><Campo rotulo="Empresa"><EmpresaSelect empresas={dados.empresas} value={empresa} onChange={setEmpresa} todas /></Campo></div>
    {contratosVisiveis.length ? <Tabela colunas={["Empresa", "Contratado", "Venda", "Custo", "Vigência", "Situação", "Ações"]}>
      {contratosVisiveis.map((item) => {
        const atual = item.revisoes.find((r) => r.competencia <= hoje) ?? item.revisoes.at(-1);
        if (!atual) return null;
        const situacao = item.inicio > hoje ? "Agendado" : atual.fim && atual.fim < hoje ? "Encerrado" : item.tipo === "PONTUAL" ? "Lançado" : "Vigente";
        return <tr key={item.id}>
          <Celula><strong className="font-bold">{item.empresa.razaoSocial}</strong><br /><span className="text-xs text-tinta-suave">{item.empresa.cnpj ?? "Sem CNPJ"} · {regimeBR(item.empresa.regime)}</span></Celula>
          <Celula><strong className="font-bold">{atual.nome}</strong><br /><span className="text-xs text-tinta-suave">{tipos[item.tipo]}</span></Celula>
          <Celula>{dinheiro(atual.venda)}</Celula><Celula>{dinheiro(atual.custo)}</Celula>
          <Celula>{competenciaBR(item.inicio)} · {atual.fim ? competenciaBR(atual.fim) : "Indeterminada"}</Celula>
          <Celula><Situacao tom={situacao === "Encerrado" ? "neutro" : situacao === "Agendado" ? "laranja" : "verde"}>{situacao}</Situacao></Celula>
          <Celula><div className="flex flex-wrap gap-2">
            <button type="button" className={botao} onClick={() => { setAcao({ id: item.id, tipo: "reajustar" }); setNovo(null); }}>Revisar</button>
            {item.tipo === "RECORRENTE" && situacao !== "Encerrado" && <button type="button" className={botao} onClick={() => { setAcao({ id: item.id, tipo: "encerrar" }); setNovo(null); }}>Encerrar</button>}
            <button type="button" className={botao} onClick={() => setHistorico(historico === item.id ? null : item.id)} aria-expanded={historico === item.id}><History size={14} aria-hidden />Histórico</button>
          </div></Celula>
        </tr>;
      })}
    </Tabela> : !novo && <EstadoVazio icone={BriefcaseBusiness} titulo="Nenhum contrato encontrado"
      descricao={empresa ? "A empresa selecionada ainda não tem contratos." : "Cadastre uma oferta ativa e vincule-a a uma empresa para registrar a primeira contratação."} />}
    {registro && <section className="space-y-2 rounded-lg border border-hairline p-3">
      <h3 className="flex items-center gap-2 font-semibold text-tinta"><History size={16} className="text-marca-forte" aria-hidden />Histórico · {registro.empresa.razaoSocial}</h3>
      <Tabela colunas={["Ação", "Vigência da revisão", "Competência final", "Venda", "Custo", "Autor e data"]}>
        {registro.revisoes.map((r) => <tr key={r.id}><Celula>{r.acao}</Celula><Celula>{competenciaBR(r.competencia)}</Celula>
          <Celula>{r.fim ? competenciaBR(r.fim) : "Indeterminada"}</Celula><Celula>{dinheiro(r.venda)}</Celula><Celula>{dinheiro(r.custo)}</Celula>
          <Celula>{r.autor} · {new Date(r.criadoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</Celula></tr>)}
      </Tabela>
    </section>}
  </section>;
}

function exportarApuracao(apuracao: Apuracao) {
  function celulaCsv(campo: string) {
    const seguro = /^[\x00-\x20]*[=+\-@]|^[\t\r\n]/.test(campo) ? "'" + campo : campo;
    return '"' + seguro.replaceAll('"', '""') + '"';
  }
  const linhas = [
    ["Competência", "Cliente", "CNPJ", "Serviço", "Tipo", "Valor a cobrar"],
    ...apuracao.linhas.map((item) => [
      apuracao.competencia, item.empresa, item.cnpj ?? "", item.nome, tipos[item.tipo], valor(item.venda).replace(".", ","),
    ]),
  ].map((linha) => linha.map(celulaCsv).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", linhas], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `apuracao-${apuracao.competencia}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ApuracaoMensal({ apuracao, hoje, salvar, ocupado }: {
  apuracao: Apuracao; hoje: string; salvar: Salvar; ocupado: boolean;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const empresas = new Map<string, LinhaMaster[]>();
  for (const linha of apuracao.linhas) {
    const grupo = empresas.get(linha.empresaId);
    if (grupo) grupo.push(linha);
    else empresas.set(linha.empresaId, [linha]);
  }
  const total = resumirLinhasMaster(apuracao.linhas);
  return <section className={`${painel} space-y-4`}>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <TituloSecao titulo="Conferência de cobranças" icone={Receipt} descricao={
        <span className="inline-flex flex-wrap items-center gap-2">{competenciaBR(apuracao.competencia)}
          <Situacao tom={apuracao.fechadoEm ? "verde" : "laranja"}>{apuracao.fechadoEm ? "Competência fechada" : "Em apuração"}</Situacao>
        </span>
      } />
      <div className="flex flex-wrap gap-2">
        <button type="button" className={botao} onClick={() => exportarApuracao(apuracao)} disabled={!apuracao.linhas.length}><ArrowDownToLine size={15} aria-hidden />Exportar cobranças CSV</button>
        {!apuracao.fechadoEm && apuracao.competencia <= hoje && <button type="button" className={primario} disabled={ocupado} onClick={() => setConfirmar(true)}><LockKeyhole size={15} aria-hidden />Fechar competência</button>}
      </div>
    </div>
    {confirmar && !apuracao.fechadoEm && <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      <p>O fechamento preserva os serviços, valores e custos desta competência. Alterações contratuais só poderão valer para competências posteriores. Confirme depois de conferir as cobranças.</p>
      <div className="flex gap-2">
        <button type="button" className={primario} disabled={ocupado} onClick={async () => {
          if (await salvar({ acao: "fechar", competencia: apuracao.competencia }, "Competência fechada.")) setConfirmar(false);
        }}>Confirmar fechamento</button>
        <button type="button" className={botao} disabled={ocupado} onClick={() => setConfirmar(false)}>Cancelar</button>
      </div>
    </div>}
    <div className="flex flex-wrap items-end justify-between gap-3 rounded-xl border border-[#f5dfd0] bg-[#fff7f0] px-4 py-3">
      <div><p className="text-xs font-semibold text-tinta-suave">Total a cobrar</p><p className="mt-1 text-xl font-bold tracking-tight tabular-nums text-tinta">{dinheiro(total.faturamento)}</p></div>
      <p className="text-xs font-semibold text-tinta-suave">{empresas.size} empresas · {apuracao.linhas.length} serviços</p>
    </div>
    {empresas.size ? <Tabela colunas={["Cliente", "Serviços da competência", "Total a cobrar"]}>
      {Array.from(empresas.entries()).sort(([, a], [, b]) => a[0].empresa.localeCompare(b[0].empresa, "pt-BR")).map(([id, linhas]) =>
        <tr key={id}>
          <Celula>{linhas[0].empresa}<br /><span className="text-xs text-tinta-suave">{linhas[0].cnpj ?? "Sem CNPJ"}</span></Celula>
          <Celula><ul className="space-y-1">{linhas.map((l) => <li key={l.contratoId}>{l.nome} · {tipos[l.tipo]} · {dinheiro(l.venda)}</li>)}</ul></Celula>
          <Celula><strong>{dinheiro(resumirLinhasMaster(linhas).faturamento)}</strong></Celula>
        </tr>
      )}
    </Tabela> : <EstadoVazio icone={Receipt} titulo="Nenhum serviço a cobrar" descricao="As cobranças desta competência aparecem quando houver serviços lançados ou contratos vigentes." />}
  </section>;
}

function Documentos({ empresas }: { empresas: Empresa[] }) {
  const [empresaId, setEmpresaId] = useState("");
  const [registros, setRegistros] = useState<Documento[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    if (!empresaId) return;
    const controller = new AbortController();
    setCarregando(true);
    api<Documento[]>(`/api/master/documentos?${new URLSearchParams({ empresaId })}`, { signal: controller.signal })
      .then((lista) => { if (!controller.signal.aborted) setRegistros(lista); })
      .catch((falha: Error) => { if (!controller.signal.aborted) setErro(falha.message); })
      .finally(() => { if (!controller.signal.aborted) setCarregando(false); });
    return () => controller.abort();
  }, [empresaId]);

  async function anexar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ocupado || !empresaId) return;
    const form = event.currentTarget;
    const body = new FormData(form);
    body.set("empresaId", empresaId);
    setOcupado(true);
    setErro("");
    setAviso("");
    try {
      const doc = await api<Documento>("/api/master/documentos", { method: "POST", body });
      setRegistros((lista) => [doc, ...lista]);
      form.reset();
      setAviso("Documento arquivado.");
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return <section className={`${painel} grid gap-4`}>
    <TituloSecao titulo="Documentos internos por empresa" icone={FileLock2} descricao="Arquivos disponíveis apenas na Gestão Master." />
    <fieldset disabled={ocupado} className="max-w-md">
      <Campo rotulo="Empresa"><EmpresaSelect empresas={empresas} value={empresaId} onChange={(id) => {
        setEmpresaId(id); setRegistros([]); setErro(""); setAviso("");
      }} /></Campo>
    </fieldset>
    {erro && <p role="alert" className="text-sm text-rose-700">{erro}</p>}
    {aviso && <p role="status" className="text-sm text-emerald-800">{aviso}</p>}
    {empresaId && <>
      <form key={empresaId} onSubmit={anexar} className="rounded-xl bg-fundo p-4">
        <fieldset disabled={ocupado || carregando} className="grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Tipo de documento"><select name="categoria" className={campo} required>
            {CATEGORIAS_DOCUMENTO.map((tipo) => <option key={tipo}>{tipo}</option>)}
          </select></Campo>
          <Campo rotulo="Arquivo (até 10 MB)"><input className={campo + " py-2"} type="file" name="arquivo" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.png,.jpg,.jpeg" required /></Campo>
          <div><button className={primario}><Upload size={15} aria-hidden />{ocupado ? "Anexando…" : "Anexar documento"}</button></div>
        </fieldset>
      </form>
      {carregando ? <p role="status" className="text-sm text-tinta-suave">Consultando documentos…</p> :
        registros.length ? <Tabela colunas={["Documento", "Categoria", "Anexado por", "Ações"]}>
          {registros.map((doc) => <tr key={doc.id}>
            <Celula><span className="flex items-center gap-2 font-bold"><FileText size={15} className="shrink-0 text-marca-forte" aria-hidden />{doc.nome}</span>
              <span className="text-xs text-tinta-suave">{Math.max(1, Math.round(doc.tamanho / 1024))} KB</span></Celula>
            <Celula>{doc.categoria}</Celula>
            <Celula>{doc.autor} · {new Date(doc.criadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</Celula>
            <Celula><a className={botao} href={`/api/master/documentos/${encodeURIComponent(doc.id)}`}><ArrowDownToLine size={15} aria-hidden />Baixar</a></Celula>
          </tr>)}
        </Tabela> : <EstadoVazio icone={FileLock2} titulo="Nenhum documento nesta empresa" descricao="Use o formulário acima para arquivar um documento interno." />}
    </>}
  </section>;
}
