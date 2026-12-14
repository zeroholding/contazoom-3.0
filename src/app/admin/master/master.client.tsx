"use client";

import Link from "next/link";
import {
  ArrowDownToLine, BarChart3, BriefcaseBusiness, CalendarDays, CheckCircle2, ChevronDown, ChevronRight,
  CircleDollarSign, FileCode2, FileLock2, FileText, History, ListChecks, LockKeyhole, PackageOpen,
  Pencil, Plus, Receipt, Search, SlidersHorizontal, Trash2, Upload, Users, Wallet, X,
} from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { REGIME_LABEL } from "@/lib/tarefa-etapas";
import {
  CATEGORIAS_DOCUMENTO, CATEGORIAS_MASTER, TIPOS_MASTER, resumirLinhasMaster, type LinhaMaster,
} from "@/lib/master-competencia";
import {
  Celula, competenciaBR, dinheiro, EstadoVazio, Indicadores, painel, percentual, Tabela, TituloSecao,
  type Apuracao,
} from "./master.dashboard";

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
  painel: { titulo: "Gestão Master", descricao: "Acompanhe faturamento recorrente e pontual, custos, rentabilidade e evolução histórica da carteira." },
  catalogo: { titulo: "Catálogo de Planos e Serviços", descricao: "Cadastre planos, produtos e serviços com valores padrão de venda e custo." },
  contratos: { titulo: "Clientes e Contratos", descricao: "Vincule serviços recorrentes e pontuais às empresas, acompanhe vigências, reajustes e histórico." },
  apuracao: { titulo: "Apuração Mensal e Asaas", descricao: "Consolide as cobranças da competência, confira valores por cliente e prepare a integração com o Asaas." },
  documentos: { titulo: "Documentação Interna", descricao: "Repositório restrito ao Login Master para contratos, propostas comerciais, aditivos e termos." },
};

const tipos: Record<string, string> = { RECORRENTE: "Recorrente", PONTUAL: "Pontual" };
const categorias: Record<string, string> = { PLANO: "Plano", PRODUTO: "Produto", SERVICO: "Serviço" };
const valor = (centavos: number) => (centavos / 100).toFixed(2);
const regimeBR = (regime: string) => REGIME_LABEL[regime] ?? regime;

const campo = "min-h-10 w-full min-w-0 rounded-[var(--cz-raio)] border border-hairline-forte bg-superficie px-3 text-sm text-tinta transition-colors placeholder:text-tinta-fraca focus-visible:border-marca focus-visible:outline-2 focus-visible:outline-marca/25";
const botao = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[var(--cz-raio)] border border-hairline-forte bg-superficie px-3 text-xs font-semibold text-tinta transition-colors hover:border-marca-borda hover:bg-marca-suave/50 hover:text-marca-forte disabled:opacity-50";
const botaoPerigo = "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-[var(--cz-raio)] border border-rose-200 bg-superficie px-3 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-50";
const primario = "inline-flex min-h-10 items-center justify-center gap-2 rounded-[var(--cz-raio)] bg-marca px-4 text-xs font-bold text-white transition-colors hover:bg-marca-forte disabled:opacity-50";

function deslocarMes(competencia: string, delta: number): string {
  const [ano, mes] = competencia.split("-").map(Number);
  const d = new Date(Date.UTC(ano, mes - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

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
  return (
    <select className={campo} value={value} onChange={(e) => onChange(e.target.value)} required={!todas}>
      <option value="">{todas ? "Todas as empresas" : "Selecione a empresa"}</option>
      {empresas.map((empresa) => (
        <option key={empresa.id} value={empresa.id}>
          {empresa.razaoSocial}{empresa.cnpj ? ` · ${empresa.cnpj}` : ""}
        </option>
      ))}
    </select>
  );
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

  const de = aba === "apuracao" ? mesApuracao : filtro.de;
  const ate = aba === "apuracao" ? mesApuracao : filtro.ate;

  useEffect(() => {
    const controller = new AbortController();
    if (!de || !ate || de > ate) {
      setCarregando(false);
      return;
    }
    setCarregando(true);
    setErro("");
    api<Dados>(`/api/master?${new URLSearchParams({ de, ate })}`, { signal: controller.signal })
      .then((resposta) => { if (!controller.signal.aborted) setDados(resposta); })
      .catch((falha: Error) => { if (!controller.signal.aborted) setErro(falha.message); })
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
  const cotas = apuracoes.map((mes) => ({
    ...mes,
    linhas: mes.linhas.filter((l) =>
      (!filtro.empresa || l.empresaId === filtro.empresa) &&
      (!filtro.regime || l.regime === filtro.regime) &&
      ((!filtro.plano && !filtro.servico) || (l.categoria === "PLANO" ? l.ofertaId === filtro.plano : l.ofertaId === filtro.servico))
    ),
  }));
  const apuracao = apuracoes.find((item) => item.competencia === mesApuracao);
  const temFiltro = filtro.de !== hoje || filtro.ate !== hoje || Boolean(filtro.empresa || filtro.regime || filtro.plano || filtro.servico);
  const periodo = filtro.de && filtro.ate
    ? filtro.de === filtro.ate ? competenciaBR(filtro.de) : `${competenciaBR(filtro.de)} a ${competenciaBR(filtro.ate)}`
    : "Selecione o período";
  const abrir = (destino: Aba) => { setAba(destino); setErro(""); setAviso(""); };

  const atualizarDe = (novoDe: string) => {
    setFiltro((f) => ({ ...f, de: novoDe, ate: novoDe && f.ate && novoDe > f.ate ? novoDe : f.ate }));
  };
  const atualizarAte = (novoAte: string) => {
    setFiltro((f) => ({ ...f, ate: novoAte, de: novoAte && f.de && novoAte < f.de ? novoAte : f.de }));
  };

  const atalhosPeriodo = [
    { label: "Mês atual", de: hoje, ate: hoje },
    { label: "Últimos 3 meses", de: deslocarMes(hoje, -2), ate: hoje },
    { label: "Últimos 6 meses", de: deslocarMes(hoje, -5), ate: hoje },
    { label: "Este ano", de: `${hoje.slice(0, 4)}-01`, ate: hoje },
  ];

  const contratosAtivosCount = (dados?.contratos ?? []).filter((c) => {
    const atual = c.revisoes.find((r) => r.competencia <= hoje) ?? c.revisoes.at(-1);
    return atual && c.inicio <= hoje && (!atual.fim || atual.fim >= hoje);
  }).length;

  return (
    <div className="mx-auto grid w-full max-w-[1680px] min-w-0 gap-4 p-3.5 sm:p-5 lg:px-7 lg:py-6">
      {/* Cabeçalho nativo ContaZoom (superfície clara, borda hairline e destaque laranja) */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--cz-raio-cartao)] border border-hairline bg-superficie px-5 py-4 shadow-cz-1 sm:px-6 sm:py-5">
        <div className="min-w-0">
          <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-marca-borda bg-marca-suave px-2.5 py-0.5 text-[11px] font-bold text-marca-forte">
            <LockKeyhole size={12} aria-hidden />
            Acesso exclusivo · Login Master
          </div>
          <h1 className="text-xl font-bold leading-tight tracking-tight text-tinta sm:text-2xl">
            {apresentacao[aba].titulo}
          </h1>
          <p className="mt-1 max-w-[64ch] text-xs leading-relaxed text-tinta-suave sm:text-[13px]">
            {apresentacao[aba].descricao}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/financeiro-escritorio" className={botao}>
            <Wallet size={15} className="text-marca-forte" aria-hidden />
            Financeiro do Escritório
            <ChevronRight size={14} aria-hidden />
          </Link>
          {carregando && dados && (
            <span role="status" className="inline-flex items-center gap-1.5 rounded-full border border-hairline bg-fundo px-3 py-1.5 text-xs font-semibold text-tinta-suave">
              Atualizando…
            </span>
          )}
          {diretoria && (
            <Link
              href="/admin#acessos-master"
              className={botao}
            >
              <Users size={15} className="text-marca-forte" aria-hidden />
              Gerenciar acessos
              <ChevronRight size={14} aria-hidden />
            </Link>
          )}
        </div>
      </header>

      {/* Navegação por abas */}
      <nav
        aria-label="Seções da Gestão Master"
        className="grid min-w-0 grid-cols-2 gap-1.5 rounded-[var(--cz-raio-cartao)] border border-hairline bg-superficie p-1.5 shadow-cz-1 sm:flex sm:flex-wrap"
      >
        {abas.map(({ id, nome, icone: Icone }) => {
          const ativa = aba === id;
          const badge =
            id === "catalogo" && dados ? dados.ofertas.filter((o) => o.ativa).length :
            id === "contratos" && dados ? contratosAtivosCount :
            null;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={ativa}
              onClick={() => abrir(id)}
              className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-[var(--cz-raio)] px-3 text-xs font-bold transition-colors sm:px-4 ${
                id === "documentos" ? "col-span-2 sm:col-span-1" : ""
              } ${
                ativa
                  ? "bg-marca text-white shadow-cz-1"
                  : "text-tinta-suave hover:bg-fundo hover:text-tinta"
              }`}
            >
              <Icone size={16} className="shrink-0" strokeWidth={1.9} aria-hidden />
              <span>{nome}</span>
              {badge !== null && badge > 0 && (
                <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  ativa ? "bg-white/20 text-white" : "bg-fundo text-tinta-suave"
                }`}>
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {erro && (
        <div role="alert" className="flex items-center justify-between gap-2 rounded-[var(--cz-raio)] border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          <span>{erro}</span>
          <button type="button" onClick={() => setErro("")} aria-label="Fechar erro" className="rounded p-1 hover:bg-rose-100">
            <X size={15} />
          </button>
        </div>
      )}
      {aviso && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-[var(--cz-raio)] border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <span className="inline-flex items-center gap-2"><CheckCircle2 size={16} aria-hidden />{aviso}</span>
          <button type="button" onClick={() => setAviso("")} aria-label="Fechar aviso" className="rounded p-1 hover:bg-emerald-100">
            <X size={15} />
          </button>
        </div>
      )}

      {aba === "painel" && (
        <section className={`${painel} grid gap-3.5`} aria-label="Recorte dos indicadores">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="hidden items-center gap-2 text-sm font-bold text-tinta sm:flex">
                <SlidersHorizontal size={15} className="text-marca-forte" aria-hidden />
                Filtros do painel
              </h2>
              <button
                type="button"
                aria-expanded={filtrosAbertos}
                aria-controls="master-filtros"
                onClick={() => setFiltrosAbertos(!filtrosAbertos)}
                className="inline-flex min-h-8 items-center gap-2 text-sm font-bold text-tinta sm:hidden"
              >
                <SlidersHorizontal size={15} className="text-marca-forte" aria-hidden /> Filtros
                <span className="text-[11px] font-semibold text-tinta-suave">{periodo}</span>
                <ChevronDown size={15} className={filtrosAbertos ? "rotate-180" : ""} aria-hidden />
              </button>
              <div className="hidden flex-wrap items-center gap-1.5 sm:flex">
                {atalhosPeriodo.map((p) => {
                  const ativo = filtro.de === p.de && filtro.ate === p.ate;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setFiltro((f) => ({ ...f, de: p.de, ate: p.ate }))}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        ativo
                          ? "border border-marca-borda bg-marca-suave text-marca-forte"
                          : "border border-hairline bg-fundo text-tinta-suave hover:text-tinta"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>
            </div>
            {temFiltro && (
              <button
                type="button"
                className="text-xs font-bold text-marca-forte hover:underline"
                onClick={() => setFiltro({ de: hoje, ate: hoje, empresa: "", regime: "", plano: "", servico: "" })}
              >
                Limpar filtros
              </button>
            )}
          </div>

          <div id="master-filtros" className={`min-w-0 gap-2.5 sm:grid sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 ${filtrosAbertos ? "grid" : "hidden"}`}>
            <Campo rotulo="Competência inicial">
              <input className={campo} type="month" value={filtro.de} onChange={(e) => atualizarDe(e.target.value)} />
            </Campo>
            <Campo rotulo="Competência final">
              <input className={campo} type="month" value={filtro.ate} onChange={(e) => atualizarAte(e.target.value)} />
            </Campo>
            <Campo rotulo="Cliente">
              <EmpresaSelect empresas={dados?.empresas ?? []} todas value={filtro.empresa} onChange={(empresa) => setFiltro({ ...filtro, empresa })} />
            </Campo>
            <Campo rotulo="Regime tributário">
              <select className={campo} value={filtro.regime} onChange={(e) => setFiltro({ ...filtro, regime: e.target.value })}>
                <option value="">Todos os regimes</option>
                {regimes.map((r) => <option key={r} value={r}>{regimeBR(r)}</option>)}
              </select>
            </Campo>
            {(["plano", "servico"] as const).map((chave) => (
              <Campo key={chave} rotulo={chave === "plano" ? "Plano" : "Serviço ou produto"}>
                <select
                  className={campo}
                  value={filtro[chave]}
                  onChange={(e) => setFiltro({ ...filtro, [chave]: e.target.value, [chave === "plano" ? "servico" : "plano"]: "" })}
                >
                  <option value="">Todos</option>
                  {(dados?.ofertas ?? []).filter((o) => (o.categoria === "PLANO") === (chave === "plano") || apuracoes.some((a) =>
                    a.linhas.some((l) => l.ofertaId === o.id && (l.categoria === "PLANO") === (chave === "plano"))
                  )).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
                </select>
              </Campo>
            ))}
          </div>
        </section>
      )}

      {aba === "apuracao" && (
        <section className={`${painel} flex flex-wrap items-end justify-between gap-4`}>
          <TituloSecao
            icone={CalendarDays}
            titulo="Competência da apuração"
            descricao="Selecione o mês para consolidar serviços recorrentes vigentes e pontuais lançados."
          />
          <div className="w-full sm:w-52">
            <Campo rotulo="Competência">
              <input className={campo} type="month" value={mesApuracao} onChange={(e) => setMesApuracao(e.target.value)} />
            </Campo>
          </div>
        </section>
      )}

      {carregando && !dados && (
        <div role="status" className={`${painel} py-10 text-center text-sm text-tinta-suave`}>
          Carregando dados da Gestão Master…
        </div>
      )}

      {aba === "painel" && dados && (
        <Indicadores
          apuracoes={cotas}
          temCatalogo={dados.ofertas.some((oferta) => oferta.ativa)}
          temContratos={dados.contratos.length > 0}
          onCatalogo={() => abrir("catalogo")}
          onContratos={() => abrir("contratos")}
        />
      )}
      {aba === "catalogo" && dados && <Catalogo ofertas={dados.ofertas} salvar={salvar} ocupado={ocupado} />}
      {aba === "contratos" && dados && <Contratos dados={dados} hoje={hoje} salvar={salvar} ocupado={ocupado} />}
      {aba === "apuracao" && apuracao && <ApuracaoMensal key={apuracao.competencia} apuracao={apuracao} hoje={hoje} salvar={salvar} ocupado={ocupado} />}
      {aba === "documentos" && dados && <Documentos empresas={dados.empresas} />}
    </div>
  );
}

function Valores({ venda = 0, custo = 0 }: { venda?: number; custo?: number }) {
  const [vStr, setVStr] = useState(valor(venda));
  const [cStr, setCStr] = useState(valor(custo));
  const vNum = Number(vStr);
  const cNum = Number(cStr);
  const valido = Number.isFinite(vNum) && Number.isFinite(cNum) && vNum >= 0 && cNum >= 0;
  const lucro = valido ? Math.round((vNum - cNum) * 100) : 0;
  const margem = valido && vNum > 0 ? (vNum - cNum) / vNum : 0;

  return (
    <>
      <Campo rotulo="Valor de venda (R$)">
        <input
          className={campo}
          type="number"
          name="venda"
          min="0"
          max="20000000"
          step="0.01"
          value={vStr}
          onChange={(e) => setVStr(e.target.value)}
          required
        />
      </Campo>
      <Campo rotulo="Valor de custo (R$)">
        <input
          className={campo}
          type="number"
          name="custo"
          min="0"
          max="20000000"
          step="0.01"
          value={cStr}
          onChange={(e) => setCStr(e.target.value)}
          required
        />
      </Campo>
      {valido && (
        <div className="flex items-end">
          <div className="flex min-h-10 w-full items-center justify-between gap-2 rounded-[var(--cz-raio)] border border-hairline bg-superficie px-3 text-xs">
            <span className="font-semibold text-tinta-suave">Margem prevista</span>
            <span className={`font-bold tabular-nums ${lucro < 0 ? "text-rose-700" : "text-emerald-700"}`}>
              {dinheiro(lucro)} ({percentual(margem)})
            </span>
          </div>
        </div>
      )}
    </>
  );
}

function valoresDoFormulario(form: FormData) {
  const venda = Math.round(Number(form.get("venda")) * 100);
  const custo = Math.round(Number(form.get("custo")) * 100);
  return {
    venda: Number.isFinite(venda) && venda >= 0 ? venda : 0,
    custo: Number.isFinite(custo) && custo >= 0 ? custo : 0,
  };
}

function Situacao({ children, tom }: { children: string; tom: "verde" | "laranja" | "neutro" }) {
  const fundo = {
    verde: "border border-emerald-200 bg-emerald-50 text-emerald-700",
    laranja: "border border-marca-borda bg-marca-suave text-marca-forte",
    neutro: "border border-hairline bg-fundo text-tinta-suave",
  };
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${fundo[tom]}`}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {children}
    </span>
  );
}

function Catalogo({ ofertas, salvar, ocupado }: { ofertas: Oferta[]; salvar: Salvar; ocupado: boolean }) {
  const [form, setForm] = useState<Oferta | "nova" | null>(null);
  const [busca, setBusca] = useState("");
  const [tipoFiltro, setTipoFiltro] = useState("");
  const [statusFiltro, setStatusFiltro] = useState<"todos" | "ativas" | "inativas">("todos");
  const oferta = form && form !== "nova" ? form : null;

  const ofertasFiltradas = ofertas.filter((item) => {
    if (busca.trim() && !item.nome.toLowerCase().includes(busca.trim().toLowerCase())) return false;
    if (tipoFiltro && item.tipo !== tipoFiltro) return false;
    if (statusFiltro === "ativas" && !item.ativa) return false;
    if (statusFiltro === "inativas" && item.ativa) return false;
    return true;
  });

  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const dados = new FormData(event.currentTarget);
    if (await salvar({
      acao: "oferta", id: oferta?.id, nome: dados.get("nome"), categoria: dados.get("categoria"), tipo: dados.get("tipo"),
      ativa: dados.get("situacao") === "ativa", ...valoresDoFormulario(dados),
    }, oferta ? "Oferta atualizada." : "Oferta cadastrada.")) {
      setForm(null);
    }
  }

  return (
    <section className={`${painel} grid gap-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TituloSecao titulo="Planos, produtos e serviços" icone={PackageOpen} descricao="Valores padrão carregados automaticamente nas contratações, com personalização por cliente." />
        <button type="button" className={primario} onClick={() => setForm("nova")}>
          <Plus size={16} aria-hidden /> Nova oferta
        </button>
      </div>

      {form && (
        <form key={oferta?.id ?? "nova"} onSubmit={enviar} className="rounded-[var(--cz-raio-cartao)] border border-marca-borda bg-fundo p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-tinta">
              {oferta ? `Editar oferta · ${oferta.nome}` : "Cadastrar plano, produto ou serviço"}
            </h3>
            <button type="button" onClick={() => setForm(null)} aria-label="Fechar formulário" className="rounded p-1 text-tinta-suave hover:bg-superficie hover:text-tinta">
              <X size={16} />
            </button>
          </div>
          <fieldset disabled={ocupado} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Campo rotulo="Nomenclatura"><input className={campo} name="nome" placeholder="Ex.: Plano Contábil Simples Nacional" defaultValue={oferta?.nome} maxLength={160} required /></Campo>
            <Campo rotulo="Categoria">
              <select className={campo} name="categoria" defaultValue={oferta?.categoria ?? "SERVICO"}>
                {CATEGORIAS_MASTER.map((item) => <option key={item} value={item}>{categorias[item]}</option>)}
              </select>
            </Campo>
            <Campo rotulo="Tipo de cobrança">
              <select className={campo} name="tipo" defaultValue={oferta?.tipo ?? "RECORRENTE"}>
                {TIPOS_MASTER.map((item) => <option key={item} value={item}>{tipos[item]}</option>)}
              </select>
            </Campo>
            <Valores key={`${oferta?.id ?? "nova"}-${oferta?.venda ?? 0}-${oferta?.custo ?? 0}`} venda={oferta?.venda} custo={oferta?.custo} />
            <Campo rotulo="Situação">
              <select className={campo} name="situacao" defaultValue={oferta?.ativa === false ? "inativa" : "ativa"}>
                <option value="ativa">Ativa</option>
                <option value="inativa">Inativa</option>
              </select>
            </Campo>
            <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-2">
              <button className={primario}>{ocupado ? "Salvando…" : "Salvar oferta"}</button>
              <button className={botao} type="button" onClick={() => setForm(null)}>Cancelar</button>
            </div>
          </fieldset>
        </form>
      )}

      {ofertas.length > 0 && (
        <div className="grid gap-2.5 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tinta-fraca" aria-hidden />
            <input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar plano, produto ou serviço..."
              className={`${campo} pl-9`}
            />
          </div>
          <select className={campo} value={tipoFiltro} onChange={(e) => setTipoFiltro(e.target.value)} aria-label="Filtrar por tipo">
            <option value="">Todos os tipos</option>
            {TIPOS_MASTER.map((t) => <option key={t} value={t}>{tipos[t]}</option>)}
          </select>
          <select className={campo} value={statusFiltro} onChange={(e) => setStatusFiltro(e.target.value as "todos" | "ativas" | "inativas")} aria-label="Filtrar por situação">
            <option value="todos">Todas as situações</option>
            <option value="ativas">Somente ativas</option>
            <option value="inativas">Somente inativas</option>
          </select>
        </div>
      )}

      {ofertasFiltradas.length ? (
        <Tabela colunas={["Nomenclatura", "Categoria", "Tipo", "Venda padrão", "Custo padrão", "Margem padrão", "Situação", "Ações"]}>
          {ofertasFiltradas.map((item) => {
            const lucro = item.venda - item.custo;
            const margem = item.venda > 0 ? lucro / item.venda : 0;
            return (
              <tr key={item.id}>
                <Celula><strong className="font-bold text-tinta">{item.nome}</strong></Celula>
                <Celula>{categorias[item.categoria]}</Celula>
                <Celula>{tipos[item.tipo]}</Celula>
                <Celula className="font-semibold tabular-nums">{dinheiro(item.venda)}</Celula>
                <Celula className="tabular-nums text-tinta-suave">{dinheiro(item.custo)}</Celula>
                <Celula className={`font-semibold tabular-nums ${lucro < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                  {dinheiro(lucro)} <span className="text-[11px] font-medium opacity-80">({percentual(margem)})</span>
                </Celula>
                <Celula><Situacao tom={item.ativa ? "verde" : "neutro"}>{item.ativa ? "Ativa" : "Inativa"}</Situacao></Celula>
                <Celula>
                  <button className={botao} type="button" onClick={() => setForm(item)}>
                    <Pencil size={13} aria-hidden /> Editar
                  </button>
                </Celula>
              </tr>
            );
          })}
        </Tabela>
      ) : !form && (
        <EstadoVazio
          icone={PackageOpen}
          titulo={ofertas.length ? "Nenhuma oferta encontrada com esses filtros" : "Nenhuma oferta cadastrada"}
          descricao={ofertas.length ? "Ajuste a busca ou os filtros acima." : "Crie um plano, produto ou serviço para começar a vincular contratos às empresas."}
        />
      )}
    </section>
  );
}

function Contratos({ dados, hoje, salvar, ocupado }: { dados: Dados; hoje: string; salvar: Salvar; ocupado: boolean }) {
  const [empresa, setEmpresa] = useState("");
  const [busca, setBusca] = useState("");
  const [statusFiltro, setStatusFiltro] = useState<"todos" | "Vigente" | "Agendado" | "Encerrado" | "Lançado">("todos");
  const [novaEmpresa, setNovaEmpresa] = useState("");
  const [ofertaId, setOfertaId] = useState("");
  const [novo, setNovo] = useState<string | null>(null);
  const [acao, setAcao] = useState<{ id: string; tipo: "reajustar" | "encerrar" } | null>(null);
  const [historico, setHistorico] = useState<string | null>(null);

  const oferta = dados.ofertas.find((item) => item.id === ofertaId && item.ativa);
  const contrato = dados.contratos.find((item) => item.id === acao?.id);
  const revisao = contrato?.revisoes[0];
  const registro = dados.contratos.find((item) => item.id === historico);

  const contratosPreparados = dados.contratos.flatMap((item) => {
    const atual = item.revisoes.find((r) => r.competencia <= hoje) ?? item.revisoes.at(-1);
    if (!atual) return [];
    const situacao: "Vigente" | "Agendado" | "Encerrado" | "Lançado" =
      item.inicio > hoje ? "Agendado" :
      item.tipo === "PONTUAL" ? "Lançado" :
      atual.fim && atual.fim < hoje ? "Encerrado" :
      "Vigente";
    return [{ item, atual, situacao }];
  });

  const contratosVisiveis = contratosPreparados.filter(({ item, atual, situacao }) => {
    if (empresa && item.empresa.id !== empresa) return false;
    if (statusFiltro !== "todos" && situacao !== statusFiltro) return false;
    if (busca.trim()) {
      const q = busca.trim().toLowerCase();
      const bate =
        item.empresa.razaoSocial.toLowerCase().includes(q) ||
        (item.empresa.cnpj ?? "").toLowerCase().includes(q) ||
        atual.nome.toLowerCase().includes(q);
      if (!bate) return false;
    }
    return true;
  });

  async function contratar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (await salvar({
      acao: "contratar", id: novo, empresaId: novaEmpresa, ofertaId, inicio: form.get("inicio"), fim: form.get("fim"),
      ...valoresDoFormulario(form),
    }, "Contratação registrada.")) {
      setNovo(null); setOfertaId(""); setNovaEmpresa("");
    }
  }

  async function editar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!acao) return;
    const form = new FormData(event.currentTarget);
    if (await salvar({
      acao: acao.tipo, id: acao.id, competencia: form.get("competencia"), fim: form.get("fim"),
      ...valoresDoFormulario(form),
    }, acao.tipo === "encerrar" ? "Encerramento registrado." : "Revisão registrada.")) {
      setAcao(null);
    }
  }

  return (
    <section className={`${painel} grid gap-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TituloSecao titulo="Carteira de contratos" icone={BriefcaseBusiness} descricao="Múltiplos serviços recorrentes e pontuais vinculados às empresas do painel ADM." />
        <button
          type="button"
          className={primario}
          onClick={() => { setNovo(crypto.randomUUID()); setAcao(null); }}
          disabled={!dados.ofertas.some((item) => item.ativa) || !dados.empresas.length}
        >
          <Plus size={16} aria-hidden /> Nova contratação
        </button>
      </div>

      {novo && (
        <form onSubmit={contratar} className="rounded-[var(--cz-raio-cartao)] border border-marca-borda bg-fundo p-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-tinta">Registrar nova contratação</h3>
            <button type="button" onClick={() => setNovo(null)} aria-label="Fechar" className="rounded p-1 text-tinta-suave hover:bg-superficie hover:text-tinta">
              <X size={16} />
            </button>
          </div>
          <fieldset disabled={ocupado} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Campo rotulo="Empresa"><EmpresaSelect empresas={dados.empresas} value={novaEmpresa} onChange={setNovaEmpresa} /></Campo>
            <Campo rotulo="Plano, serviço ou produto">
              <select required className={campo} value={ofertaId} onChange={(e) => setOfertaId(e.target.value)}>
                <option value="">Selecione uma oferta ativa</option>
                {dados.ofertas.filter((item) => item.ativa).map((item) => (
                  <option key={item.id} value={item.id}>{item.nome} · {tipos[item.tipo]}</option>
                ))}
              </select>
            </Campo>
            <Campo rotulo="Competência inicial"><input className={campo} type="month" name="inicio" defaultValue={hoje} required /></Campo>
            {oferta?.tipo === "RECORRENTE" && (
              <Campo rotulo="Competência final (opcional — vazio = indeterminado)">
                <input className={campo} type="month" name="fim" />
              </Campo>
            )}
            {oferta && <Valores key={oferta.id} venda={oferta.venda} custo={oferta.custo} />}
            <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-3">
              <button className={primario} disabled={!oferta}>{ocupado ? "Salvando…" : "Registrar contratação"}</button>
              <button className={botao} type="button" onClick={() => setNovo(null)}>Cancelar</button>
            </div>
          </fieldset>
        </form>
      )}

      {acao && contrato && revisao && (
        <form key={`${acao.id}-${acao.tipo}`} className="rounded-[var(--cz-raio-cartao)] border border-marca-borda bg-fundo p-4" onSubmit={editar}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-tinta">
              {acao.tipo === "encerrar" ? "Encerrar contrato" : "Revisar / Reajustar contrato"} · {contrato.empresa.razaoSocial} ({revisao.nome})
            </h3>
            <button type="button" onClick={() => setAcao(null)} aria-label="Fechar" className="rounded p-1 text-tinta-suave hover:bg-superficie hover:text-tinta">
              <X size={16} />
            </button>
          </div>
          <fieldset disabled={ocupado} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Campo rotulo={acao.tipo === "encerrar" ? "Última competência cobrada" : "Competência de vigência da alteração"}>
              <input
                className={campo}
                type="month"
                name="competencia"
                min={revisao.competencia}
                max={revisao.fim ?? undefined}
                defaultValue={hoje < revisao.competencia || (revisao.fim && hoje > revisao.fim) ? revisao.competencia : hoje}
                required
              />
            </Campo>
            {acao.tipo === "reajustar" && (
              <>
                {contrato.tipo === "RECORRENTE" && (
                  <Campo rotulo="Competência final (opcional)">
                    <input className={campo} type="month" name="fim" defaultValue={revisao.fim ?? ""} />
                  </Campo>
                )}
                <Valores key={`${contrato.id}-${revisao.id}`} venda={revisao.venda} custo={revisao.custo} />
              </>
            )}
            <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-3">
              <button className={primario}>{acao.tipo === "encerrar" ? "Confirmar encerramento" : "Salvar revisão"}</button>
              <button className={botao} type="button" onClick={() => setAcao(null)}>Cancelar</button>
            </div>
          </fieldset>
        </form>
      )}

      <div className="grid gap-2.5 sm:grid-cols-3">
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tinta-fraca" aria-hidden />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar empresa, CNPJ ou serviço..."
            className={`${campo} pl-9`}
          />
        </div>
        <EmpresaSelect empresas={dados.empresas} value={empresa} onChange={setEmpresa} todas />
        <select
          className={campo}
          value={statusFiltro}
          onChange={(e) => setStatusFiltro(e.target.value as typeof statusFiltro)}
          aria-label="Filtrar por situação"
        >
          <option value="todos">Todas as situações</option>
          <option value="Vigente">Vigentes</option>
          <option value="Agendado">Agendados</option>
          <option value="Lançado">Pontuais lançados</option>
          <option value="Encerrado">Encerrados</option>
        </select>
      </div>

      {contratosVisiveis.length ? (
        <Tabela colunas={["Empresa", "Contratado", "Venda", "Custo", "Margem", "Vigência", "Situação", "Ações"]}>
          {contratosVisiveis.map(({ item, atual, situacao }) => {
            const lucro = atual.venda - atual.custo;
            const margem = atual.venda > 0 ? lucro / atual.venda : 0;
            return (
              <tr key={item.id}>
                <Celula>
                  <strong className="font-bold text-tinta">{item.empresa.razaoSocial}</strong>
                  <span className="mt-0.5 block text-xs text-tinta-suave">{item.empresa.cnpj ?? "Sem CNPJ"} · {regimeBR(item.empresa.regime)}</span>
                </Celula>
                <Celula>
                  <strong className="font-bold text-tinta">{atual.nome}</strong>
                  <span className="mt-0.5 block text-xs text-tinta-suave">{tipos[item.tipo]}</span>
                </Celula>
                <Celula className="font-semibold tabular-nums">{dinheiro(atual.venda)}</Celula>
                <Celula className="tabular-nums text-tinta-suave">{dinheiro(atual.custo)}</Celula>
                <Celula className={`font-semibold tabular-nums ${lucro < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                  {percentual(margem)}
                </Celula>
                <Celula className="whitespace-nowrap tabular-nums">
                  {competenciaBR(item.inicio)} → {atual.fim ? competenciaBR(atual.fim) : "Indeterminada"}
                </Celula>
                <Celula>
                  <Situacao tom={situacao === "Encerrado" ? "neutro" : situacao === "Agendado" ? "laranja" : "verde"}>
                    {situacao}
                  </Situacao>
                </Celula>
                <Celula>
                  <div className="flex flex-wrap gap-1.5">
                    <button type="button" className={botao} onClick={() => { setAcao({ id: item.id, tipo: "reajustar" }); setNovo(null); }}>Revisar</button>
                    {item.tipo === "RECORRENTE" && situacao !== "Encerrado" && (
                      <button type="button" className={botaoPerigo} onClick={() => { setAcao({ id: item.id, tipo: "encerrar" }); setNovo(null); }}>Encerrar</button>
                    )}
                    <button type="button" className={botao} onClick={() => setHistorico(historico === item.id ? null : item.id)} aria-expanded={historico === item.id}>
                      <History size={14} aria-hidden /> Histórico
                    </button>
                  </div>
                </Celula>
              </tr>
            );
          })}
        </Tabela>
      ) : !novo && (
        <EstadoVazio
          icone={BriefcaseBusiness}
          titulo="Nenhum contrato encontrado"
          descricao={empresa || busca || statusFiltro !== "todos" ? "Ajuste os filtros acima para visualizar outros contratos." : "Cadastre uma oferta ativa e vincule-a a uma empresa para registrar a primeira contratação."}
        />
      )}

      {registro && (
        <section className="space-y-3 rounded-[var(--cz-raio-cartao)] border border-hairline bg-fundo p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-tinta">
              <History size={16} className="text-marca-forte" aria-hidden />
              Histórico de alterações · {registro.empresa.razaoSocial}
            </h3>
            <button type="button" onClick={() => setHistorico(null)} aria-label="Fechar histórico" className="rounded p-1 text-tinta-suave hover:bg-superficie hover:text-tinta">
              <X size={15} />
            </button>
          </div>
          <Tabela colunas={["Ação", "Vigência da revisão", "Competência final", "Venda", "Custo", "Autor e data"]}>
            {registro.revisoes.map((r) => (
              <tr key={r.id}>
                <Celula className="font-semibold">{r.acao}</Celula>
                <Celula className="tabular-nums">{competenciaBR(r.competencia)}</Celula>
                <Celula className="tabular-nums">{r.fim ? competenciaBR(r.fim) : "Indeterminada"}</Celula>
                <Celula className="font-semibold tabular-nums">{dinheiro(r.venda)}</Celula>
                <Celula className="tabular-nums text-tinta-suave">{dinheiro(r.custo)}</Celula>
                <Celula className="text-xs text-tinta-suave">{r.autor} · {new Date(r.criadoEm).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" })}</Celula>
              </tr>
            ))}
          </Tabela>
        </section>
      )}
    </section>
  );
}

function exportarApuracaoCsv(apuracao: Apuracao) {
  function celulaCsv(texto: string) {
    const seguro = /^[\x00-\x20]*[=+\-@]|^[\t\r\n]/.test(texto) ? "'" + texto : texto;
    return '"' + seguro.replaceAll('"', '""') + '"';
  }
  const linhas = [
    ["Competência", "Cliente", "CNPJ", "Serviço", "Tipo", "Valor a cobrar", "Custo"],
    ...apuracao.linhas.map((item) => [
      apuracao.competencia, item.empresa, item.cnpj ?? "", item.nome, tipos[item.tipo],
      valor(item.venda).replace(".", ","), valor(item.custo).replace(".", ","),
    ]),
  ].map((linha) => linha.map(celulaCsv).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", linhas], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `apuracao-asaas-${apuracao.competencia}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportarApuracaoAsaasJson(apuracao: Apuracao) {
  const porEmpresa = new Map<string, LinhaMaster[]>();
  for (const l of apuracao.linhas) {
    const g = porEmpresa.get(l.empresaId);
    if (g) g.push(l);
    else porEmpresa.set(l.empresaId, [l]);
  }
  const cobrancas = Array.from(porEmpresa.values()).map((itens) => {
    const resumo = resumirLinhasMaster(itens);
    return {
      competencia: apuracao.competencia,
      empresaId: itens[0].empresaId,
      cliente: itens[0].empresa,
      cpfCnpj: (itens[0].cnpj ?? "").replace(/\D/g, ""),
      valorReais: Number((resumo.faturamento / 100).toFixed(2)),
      descricao: `Serviços ContaZoom (${competenciaBR(apuracao.competencia)}): ${itens.map((i) => i.nome).join(", ")}`,
      itens: itens.map((i) => ({
        contratoId: i.contratoId,
        servico: i.nome,
        tipo: i.tipo,
        valorReais: Number((i.venda / 100).toFixed(2)),
      })),
    };
  });
  const payload = {
    competencia: apuracao.competencia,
    fechada: Boolean(apuracao.fechadoEm),
    geradoEm: new Date().toISOString(),
    totalClientes: cobrancas.length,
    totalReais: Number((resumirLinhasMaster(apuracao.linhas).faturamento / 100).toFixed(2)),
    cobrancas,
  };
  const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `lote-asaas-${apuracao.competencia}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ApuracaoMensal({ apuracao, hoje, salvar, ocupado }: {
  apuracao: Apuracao; hoje: string; salvar: Salvar; ocupado: boolean;
}) {
  const [confirmar, setConfirmar] = useState(false);
  const [busca, setBusca] = useState("");
  const empresas = new Map<string, LinhaMaster[]>();
  for (const linha of apuracao.linhas) {
    const grupo = empresas.get(linha.empresaId);
    if (grupo) grupo.push(linha);
    else empresas.set(linha.empresaId, [linha]);
  }
  const empresasOrdenadas = Array.from(empresas.entries())
    .sort(([, a], [, b]) => a[0].empresa.localeCompare(b[0].empresa, "pt-BR"))
    .filter(([, linhas]) => {
      if (!busca.trim()) return true;
      const q = busca.trim().toLowerCase();
      return (
        linhas[0].empresa.toLowerCase().includes(q) ||
        (linhas[0].cnpj ?? "").toLowerCase().includes(q) ||
        linhas.some((l) => l.nome.toLowerCase().includes(q))
      );
    });
  const total = resumirLinhasMaster(apuracao.linhas);

  return (
    <section className={`${painel} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TituloSecao
          titulo="Conferência de cobranças"
          icone={Receipt}
          descricao={
            <span className="inline-flex flex-wrap items-center gap-2">
              Competência {competenciaBR(apuracao.competencia)}
              <Situacao tom={apuracao.fechadoEm ? "verde" : "laranja"}>
                {apuracao.fechadoEm ? "Competência fechada" : "Em apuração"}
              </Situacao>
            </span>
          }
        />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={botao} onClick={() => exportarApuracaoCsv(apuracao)} disabled={!apuracao.linhas.length}>
            <ArrowDownToLine size={15} aria-hidden /> Exportar CSV
          </button>
          <button type="button" className={botao} onClick={() => exportarApuracaoAsaasJson(apuracao)} disabled={!apuracao.linhas.length}>
            <FileCode2 size={15} className="text-marca-forte" aria-hidden /> Lote Asaas (JSON)
          </button>
          {!apuracao.fechadoEm && apuracao.competencia <= hoje && (
            <button type="button" className={primario} disabled={ocupado} onClick={() => setConfirmar(true)}>
              <LockKeyhole size={15} aria-hidden /> Fechar competência
            </button>
          )}
        </div>
      </div>

      {confirmar && !apuracao.fechadoEm && (
        <div className="space-y-3 rounded-[var(--cz-raio)] border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <p>O fechamento preserva os serviços, valores e custos desta competência. Alterações contratuais futuras só valerão para competências posteriores.</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={primario}
              disabled={ocupado}
              onClick={async () => {
                if (await salvar({ acao: "fechar", competencia: apuracao.competencia }, "Competência fechada com sucesso.")) setConfirmar(false);
              }}
            >
              Confirmar fechamento
            </button>
            <button type="button" className={botao} disabled={ocupado} onClick={() => setConfirmar(false)}>Cancelar</button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-[var(--cz-raio)] border border-marca-borda bg-marca-suave/45 p-3.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-tinta-suave">
            <CircleDollarSign size={14} className="text-marca-forte" aria-hidden /> Total a cobrar
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-tinta">{dinheiro(total.faturamento)}</p>
        </div>
        <div className="rounded-[var(--cz-raio)] border border-hairline bg-fundo p-3.5">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-tinta-suave">
            <Wallet size={14} className="text-tinta-suave" aria-hidden /> Custos da competência
          </p>
          <p className="mt-1 text-xl font-bold tabular-nums text-tinta">{dinheiro(total.custo)}</p>
        </div>
        <div className="rounded-[var(--cz-raio)] border border-hairline bg-fundo p-3.5">
          <p className="text-xs font-semibold text-tinta-suave">Resultado líquido</p>
          <p className={`mt-1 text-xl font-bold tabular-nums ${total.resultado < 0 ? "text-rose-700" : "text-emerald-700"}`}>
            {dinheiro(total.resultado)} <span className="text-xs font-semibold">({percentual(total.margem)})</span>
          </p>
        </div>
        <div className="rounded-[var(--cz-raio)] border border-hairline bg-fundo p-3.5">
          <p className="text-xs font-semibold text-tinta-suave">Resumo para cobrança</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-tinta">{empresas.size} clientes</p>
          <p className="text-[11px] font-medium text-tinta-suave">{apuracao.linhas.length} serviços consolidados</p>
        </div>
      </div>

      {empresas.size > 0 && (
        <div className="relative max-w-md">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-tinta-fraca" aria-hidden />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Filtrar cliente, CNPJ ou serviço..."
            className={`${campo} pl-9`}
          />
        </div>
      )}

      {empresasOrdenadas.length ? (
        <Tabela colunas={["Cliente", "Serviços da competência", "Total a cobrar", "Integração Asaas"]}>
          {empresasOrdenadas.map(([id, linhas]) => {
            const semCnpj = !linhas[0].cnpj;
            return (
              <tr key={id}>
                <Celula>
                  <strong className="font-bold text-tinta">{linhas[0].empresa}</strong>
                  <span className="mt-0.5 block text-xs text-tinta-suave">{linhas[0].cnpj ?? "Sem CNPJ cadastrado"}</span>
                </Celula>
                <Celula>
                  <ul className="space-y-1">
                    {linhas.map((l) => (
                      <li key={l.contratoId} className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-semibold text-tinta">{l.nome}</span>
                        <span className="rounded bg-fundo px-1.5 py-0.5 text-[10px] font-semibold text-tinta-suave">{tipos[l.tipo]}</span>
                        <span className="tabular-nums text-tinta-suave">· {dinheiro(l.venda)}</span>
                      </li>
                    ))}
                  </ul>
                </Celula>
                <Celula className="font-bold tabular-nums text-tinta">{dinheiro(resumirLinhasMaster(linhas).faturamento)}</Celula>
                <Celula>
                  <Situacao tom={semCnpj ? "laranja" : "verde"}>
                    {semCnpj ? "Falta CNPJ p/ Asaas" : "Pronto p/ Asaas"}
                  </Situacao>
                </Celula>
              </tr>
            );
          })}
        </Tabela>
      ) : (
        <EstadoVazio
          icone={Receipt}
          titulo={empresas.size ? "Nenhum cliente encontrado neste filtro" : "Nenhum serviço a cobrar"}
          descricao={empresas.size ? "Altere o termo de busca acima." : "As cobranças desta competência aparecem quando houver serviços lançados ou contratos recorrentes vigentes."}
        />
      )}
    </section>
  );
}

function Documentos({ empresas }: { empresas: Empresa[] }) {
  const [empresaId, setEmpresaId] = useState("");
  const [registros, setRegistros] = useState<Documento[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null);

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
      setAviso("Documento interno arquivado com sucesso.");
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function excluir(id: string) {
    if (ocupado) return;
    setOcupado(true);
    setErro("");
    setAviso("");
    try {
      await api(`/api/master/documentos/${encodeURIComponent(id)}`, { method: "DELETE" });
      setRegistros((lista) => lista.filter((d) => d.id !== id));
      setConfirmandoId(null);
      setAviso("Documento interno removido.");
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <section className={`${painel} grid gap-4`}>
      <TituloSecao
        titulo="Documentos internos por empresa"
        icone={FileLock2}
        descricao="Ambiente independente dos documentos contábeis dos clientes, com acesso exclusivo ao Login Master."
      />
      <fieldset disabled={ocupado} className="max-w-md">
        <Campo rotulo="Empresa">
          <EmpresaSelect
            empresas={empresas}
            value={empresaId}
            onChange={(id) => { setEmpresaId(id); setRegistros([]); setErro(""); setAviso(""); setConfirmandoId(null); }}
          />
        </Campo>
      </fieldset>
      {erro && <p role="alert" className="rounded-[var(--cz-raio)] border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">{erro}</p>}
      {aviso && <p role="status" className="rounded-[var(--cz-raio)] border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-800">{aviso}</p>}
      {empresaId && (
        <>
          <form key={empresaId} onSubmit={anexar} className="rounded-[var(--cz-raio-cartao)] border border-hairline bg-fundo p-4">
            <fieldset disabled={ocupado || carregando} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto] lg:items-end">
              <Campo rotulo="Tipo de documento">
                <select name="categoria" className={campo} required>
                  {CATEGORIAS_DOCUMENTO.map((tipo) => <option key={tipo}>{tipo}</option>)}
                </select>
              </Campo>
              <Campo rotulo="Arquivo (PDF, Office, TXT ou imagem até 10 MB)">
                <input className={`${campo} py-2`} type="file" name="arquivo" accept=".pdf,.doc,.docx,.xls,.xlsx,.txt,.png,.jpg,.jpeg" required />
              </Campo>
              <button className={primario}>
                <Upload size={15} aria-hidden />
                {ocupado ? "Anexando…" : "Anexar documento"}
              </button>
            </fieldset>
          </form>

          {carregando ? (
            <p role="status" className="text-sm text-tinta-suave">Consultando documentos…</p>
          ) : registros.length ? (
            <Tabela colunas={["Documento", "Categoria", "Anexado por", "Ações"]}>
              {registros.map((doc) => (
                <tr key={doc.id}>
                  <Celula>
                    <span className="flex items-center gap-2 font-bold text-tinta">
                      <FileText size={15} className="shrink-0 text-marca-forte" aria-hidden />
                      {doc.nome}
                    </span>
                    <span className="text-xs text-tinta-suave">{Math.max(1, Math.round(doc.tamanho / 1024))} KB</span>
                  </Celula>
                  <Celula>{doc.categoria}</Celula>
                  <Celula className="text-xs text-tinta-suave">
                    {doc.autor} · {new Date(doc.criadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}
                  </Celula>
                  <Celula>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a className={botao} href={`/api/master/documentos/${encodeURIComponent(doc.id)}`}>
                        <ArrowDownToLine size={14} aria-hidden /> Baixar
                      </a>
                      {confirmandoId === doc.id ? (
                        <>
                          <button type="button" disabled={ocupado} onClick={() => void excluir(doc.id)} className="inline-flex min-h-9 items-center gap-1 rounded-[var(--cz-raio)] bg-rose-600 px-3 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50">
                            Confirmar
                          </button>
                          <button type="button" disabled={ocupado} onClick={() => setConfirmandoId(null)} className={botao}>
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <button type="button" disabled={ocupado} onClick={() => setConfirmandoId(doc.id)} className={botaoPerigo} aria-label={`Excluir ${doc.nome}`}>
                          <Trash2 size={14} aria-hidden /> Excluir
                        </button>
                      )}
                    </div>
                  </Celula>
                </tr>
              ))}
            </Tabela>
          ) : (
            <EstadoVazio
              icone={FileLock2}
              titulo="Nenhum documento interno nesta empresa"
              descricao="Use o formulário acima para arquivar contratos, propostas comerciais, aditivos ou termos de encerramento."
            />
          )}
        </>
      )}
    </section>
  );
}
