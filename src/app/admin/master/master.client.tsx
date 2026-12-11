"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { BarChart3, BriefcaseBusiness, FileLock2, ListChecks, LockKeyhole, PackageOpen } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { REGIME_LABEL } from "@/lib/tarefa-etapas";
import {
  CATEGORIAS_DOCUMENTO, CATEGORIAS_MASTER, TIPOS_MASTER, resumirLinhasMaster, type LinhaMaster,
} from "@/lib/master-competencia";

type Empresa = { id: string; razaoSocial: string; cnpj: string | null; regime: string };
type Oferta = { id: string; nome: string; categoria: string; tipo: string; ativa: boolean; venda: number; custo: number };
type Revisao = {
  id: number; competencia: string; fim: string | null; nome: string; venda: number; custo: number;
  acao: string; autor: string; criadoEm: string;
};
type Contrato = { id: string; empresa: Empresa; inicio: string; tipo: string; revisoes: Revisao[] };
type Apuracao = { competencia: string; fechadoEm: string | null; linhas: LinhaMaster[] };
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
const tipos: Record<string, string> = { RECORRENTE: "Recorrente", PONTUAL: "Pontual" };
const categorias: Record<string, string> = { PLANO: "Plano", PRODUTO: "Produto", SERVICO: "Serviço" };
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
const dinheiro = (centavos: number) => moeda.format(centavos / 100);
const valor = (centavos: number) => (centavos / 100).toFixed(2);
const competenciaBR = (mes: string) => mes.split("-").reverse().join("/");
const regimeBR = (regime: string) => REGIME_LABEL[regime] ?? regime;
const campo = "min-h-11 w-full min-w-0 rounded-lg border border-hairline-forte bg-superficie px-3 text-sm text-tinta";
const painel = "min-w-0 rounded-xl border border-hairline bg-superficie p-4 shadow-sm sm:p-5";
const botao = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-hairline-forte px-3 text-sm font-semibold text-tinta hover:bg-fundo disabled:opacity-50";
const primario = "inline-flex min-h-10 items-center justify-center rounded-lg bg-marca-forte px-4 text-sm font-semibold text-white hover:bg-marca disabled:opacity-50";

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
  return <label className="grid min-w-0 gap-1.5 text-sm font-medium text-tinta">{rotulo}{children}</label>;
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

function Tabela({ colunas, children }: { colunas: string[]; children: ReactNode }) {
  return <div className="overflow-x-auto">
    <table className="w-full text-left text-sm text-tinta">
      <thead className="bg-fundo text-tinta-suave"><tr>{colunas.map((nome) => <th scope="col" key={nome} className="whitespace-nowrap px-3 py-2">{nome}</th>)}</tr></thead>
      <tbody className="divide-y divide-hairline">{children}</tbody>
    </table>
  </div>;
}

function Celula({ children }: { children: ReactNode }) {
  return <td className="px-3 py-2.5 align-top">{children}</td>;
}

export function LoginMaster({ email, configurado }: { email: string; configurado: boolean }) {
  const router = useRouter();
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);
  async function entrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    setErro("");
    try {
      await api("/api/master/sessao", json({ senha: new FormData(event.currentTarget).get("senha") }));
      router.refresh();
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setOcupado(false);
    }
  }
  return <div className="grid place-items-center px-4 py-8 sm:py-14">
    <section aria-labelledby="master-acesso" className={`${painel} w-full max-w-md space-y-5`}>
      <div className="flex size-11 items-center justify-center rounded-xl bg-marca-suave text-marca-forte"><LockKeyhole size={22} /></div>
      <div><h2 id="master-acesso" className="text-2xl font-semibold text-tinta">Acesso da diretoria</h2>
        <p className="mt-1 break-all text-sm text-tinta-suave">{email}</p>
      </div>
      {configurado ? <form onSubmit={entrar} className="grid gap-4">
        <Campo rotulo="Senha Master"><input name="senha" className={campo} type="password" autoComplete="current-password" required maxLength={72} /></Campo>
        {erro && <p role="alert" className="text-sm text-rose-700">{erro}</p>}
        <button className={primario} disabled={ocupado}>{ocupado ? "Entrando…" : "Desbloquear Gestão Master"}</button>
      </form> : <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">A senha da diretoria ainda precisa ser configurada no ambiente do ContaZoom.</p>}
      <Link href="/admin/tarefas" className="text-sm font-medium text-marca-forte">Voltar para Tarefas</Link>
    </section>
  </div>;
}

export function GestaoMaster({ hoje }: { hoje: string }) {
  const router = useRouter();
  const [aba, setAba] = useState<(typeof abas)[number]["id"]>("painel");
  const [dados, setDados] = useState<Dados | null>(null);
  const [filtro, setFiltro] = useState({ de: hoje, ate: hoje, empresa: "", regime: "", plano: "", servico: "" });
  const [mesApuracao, setMesApuracao] = useState(hoje);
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

  async function bloquear() {
    setErro("");
    try {
      await api("/api/master/sessao", { method: "DELETE" });
      router.refresh();
    } catch (falha) {
      setErro((falha as Error).message);
    }
  }

  const apuracoes = dados?.apuracoes ?? [];
  const regimes = [...new Set([...(dados?.empresas ?? []).map((e) => e.regime), ...apuracoes.flatMap((a) => a.linhas.map((l) => l.regime))])].sort();
  const cotas = apuracoes.map((mes) => ({ ...mes, linhas: mes.linhas.filter((l) =>
    (!filtro.empresa || l.empresaId === filtro.empresa) &&
    (!filtro.regime || l.regime === filtro.regime) &&
    ((!filtro.plano && !filtro.servico) || (l.categoria === "PLANO" ? l.ofertaId === filtro.plano : l.ofertaId === filtro.servico))
  ) }));
  const apuracao = apuracoes.find((item) => item.competencia === mesApuracao);

  return <div className="mx-auto grid w-full max-w-[1500px] min-w-0 gap-5 p-4 md:p-6">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="cz-titulo text-[22px] leading-7 md:text-2xl md:leading-8">Visão da diretoria</h1>
          <p className="mt-1 text-sm text-tinta-suave">Carteira, contratos e rentabilidade.</p>
        </div>
        <button type="button" className={`${botao} size-11 shrink-0 md:w-auto`} onClick={bloquear} title="Bloquear acesso">
          <LockKeyhole size={16} aria-hidden /><span className="sr-only md:not-sr-only">Bloquear acesso</span>
        </button>
      </header>
      <nav aria-label="Seções da Gestão Master" className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        {abas.map(({ id, nome, icone: Icone }) => <button key={id} type="button" aria-pressed={aba === id}
          className={`${aba === id ? primario : botao} gap-2 px-2 text-center ${id === "documentos" ? "col-span-2" : ""}`}
          onClick={() => { setAba(id); setErro(""); setAviso(""); }}><Icone size={17} className="shrink-0" aria-hidden />{nome}</button>)}
      </nav>
      {erro && <p role="alert" className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-800">{erro}</p>}
      {aviso && <p role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{aviso}</p>}
      {aba === "painel" && <section className={`${painel} grid gap-3 sm:grid-cols-2 lg:grid-cols-3`}>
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
      </section>}
      {aba === "apuracao" && <section className={`${painel} max-w-sm`}>
        <Campo rotulo="Competência"><input className={campo} type="month" value={mesApuracao} onChange={(e) => setMesApuracao(e.target.value)} /></Campo>
      </section>}
      {carregando && <p role="status" className="text-sm text-tinta-suave">Consultando a carteira…</p>}
      {aba === "painel" && dados && !carregando && <Indicadores apuracoes={cotas} />}
      {aba === "catalogo" && dados && <Catalogo ofertas={dados.ofertas} salvar={salvar} ocupado={ocupado} />}
      {aba === "contratos" && dados && <Contratos dados={dados} hoje={hoje} salvar={salvar} ocupado={ocupado} />}
      {aba === "apuracao" && apuracao && !carregando && <ApuracaoMensal key={apuracao.competencia} apuracao={apuracao} hoje={hoje} salvar={salvar} ocupado={ocupado} />}
      {aba === "documentos" && dados && <Documentos empresas={dados.empresas} />}
  </div>;
}

function Indicadores({ apuracoes }: { apuracoes: Apuracao[] }) {
  const linhas = apuracoes.flatMap((mes) => mes.linhas);
  const totais = resumirLinhasMaster(linhas);
  const fim = apuracoes.at(-1);
  const ativos = fim?.linhas.filter((l) => l.tipo === "RECORRENTE") ?? [];
  const novos = apuracoes.reduce((total, mes) => total + mes.linhas.filter((l) => l.inicio === mes.competencia).length, 0);
  const encerrados = apuracoes.reduce((total, mes) => total + mes.linhas.filter((l) => l.tipo === "RECORRENTE" && l.fim === mes.competencia).length, 0);
  const cards: [string, string | number][] = [
    ["Clientes ativos no último mês", new Set(ativos.map((l) => l.empresaId)).size],
    ["Contratos recorrentes ativos no último mês", ativos.length],
    ["Novas contratações", novos], ["Encerramentos recorrentes", encerrados],
    ["Faturamento recorrente", dinheiro(totais.recorrente)], ["Faturamento pontual", dinheiro(totais.pontual)],
    ["Faturamento total", dinheiro(totais.faturamento)], ["Custos", dinheiro(totais.custo)],
    ["Resultado", dinheiro(totais.resultado)], ["Margem", percent.format(totais.margem)], ["Ticket médio por cliente", dinheiro(totais.ticket)],
  ];
  return <>
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-6">
      {cards.map(([nome, total]) => <section key={nome} className={painel}>
        <p className="text-xs font-medium text-tinta-suave">{nome}</p><p className="mt-2 text-lg font-semibold tabular-nums text-tinta">{total}</p>
      </section>)}
    </div>
    <section className={`${painel} grid gap-3`}>
      <h2 className="font-semibold text-tinta">Evolução por competência</h2>
      <Tabela colunas={["Competência", "Clientes atendidos", "Recorrente", "Pontual", "Faturamento", "Custo", "Resultado", "Margem", "Situação"]}>
        {apuracoes.map((mes) => {
          const r = resumirLinhasMaster(mes.linhas);
          return <tr key={mes.competencia}>
            {[competenciaBR(mes.competencia), r.clientes, dinheiro(r.recorrente), dinheiro(r.pontual), dinheiro(r.faturamento),
              dinheiro(r.custo), dinheiro(r.resultado), percent.format(r.margem), mes.fechadoEm ? "Fechada" : "Em apuração"
            ].map((valor, i) => <Celula key={i}>{valor}</Celula>)}
          </tr>;
        })}
      </Tabela>
    </section>
    <div className="grid gap-4 xl:grid-cols-2">
      <Demonstrativo titulo="Por regime tributário" linhas={linhas} agrupar={(l) => regimeBR(l.regime)} />
      <Demonstrativo titulo="Por plano" linhas={linhas.filter((l) => l.categoria === "PLANO")} agrupar={(l) => l.nome} />
      <Demonstrativo titulo="Por serviço ou produto" linhas={linhas.filter((l) => l.categoria !== "PLANO")} agrupar={(l) => l.nome} />
    </div>
  </>;
}

function Demonstrativo({ titulo, linhas, agrupar }: { titulo: string; linhas: LinhaMaster[]; agrupar: (l: LinhaMaster) => string }) {
  const grupos = new Map<string, LinhaMaster[]>();
  for (const linha of linhas) {
    const chave = agrupar(linha);
    const grupo = grupos.get(chave);
    if (grupo) grupo.push(linha);
    else grupos.set(chave, [linha]);
  }
  return <section className={`${painel} grid gap-3`}>
    <h2 className="font-semibold text-tinta">{titulo}</h2>
    {!grupos.size ? <p className="text-sm text-tinta-suave">Nenhum lançamento neste recorte.</p> :
      <Tabela colunas={["Grupo", "Faturamento", "Custo", "Resultado", "Margem"]}>
        {Array.from(grupos, ([nome, itens]) => {
          const r = resumirLinhasMaster(itens);
          return <tr key={nome}><Celula>{nome}</Celula><Celula>{dinheiro(r.faturamento)}</Celula>
            <Celula>{dinheiro(r.custo)}</Celula><Celula>{dinheiro(r.resultado)}</Celula><Celula>{percent.format(r.margem)}</Celula></tr>;
        })}
      </Tabela>}
  </section>;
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
      <h2 className="font-semibold text-tinta">Planos, produtos e serviços</h2>
      <button type="button" className={primario} onClick={() => setForm("nova")}>Nova oferta</button>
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
        <Celula>{item.nome}</Celula><Celula>{categorias[item.categoria]}</Celula><Celula>{tipos[item.tipo]}</Celula>
        <Celula>{dinheiro(item.venda)}</Celula><Celula>{dinheiro(item.custo)}</Celula>
        <Celula>{item.ativa ? "Ativa" : "Inativa"}</Celula><Celula><button className={botao} type="button" onClick={() => setForm(item)}>Editar</button></Celula>
      </tr>)}
    </Tabela> : <p className="text-sm text-tinta-suave">Cadastre a primeira oferta para começar a vincular contratos às empresas.</p>}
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
    <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold text-tinta">Carteira de contratos</h2>
      <button type="button" className={primario} onClick={() => { setNovo(crypto.randomUUID()); setAcao(null); }}
        disabled={!dados.ofertas.some((item) => item.ativa) || !dados.empresas.length}>Nova contratação</button>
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
    <Tabela colunas={["Empresa", "Contratado", "Venda", "Custo", "Vigência", "Situação", "Ações"]}>
      {dados.contratos.filter((item) => !empresa || item.empresa.id === empresa).map((item) => {
        const atual = item.revisoes.find((r) => r.competencia <= hoje) ?? item.revisoes.at(-1);
        if (!atual) return null;
        const situacao = item.inicio > hoje ? "Agendado" : atual.fim && atual.fim < hoje ? "Encerrado" : item.tipo === "PONTUAL" ? "Lançado" : "Vigente";
        return <tr key={item.id}>
          <Celula>{item.empresa.razaoSocial}<br /><span className="text-xs text-tinta-suave">{item.empresa.cnpj ?? "Sem CNPJ"} · {regimeBR(item.empresa.regime)}</span></Celula>
          <Celula>{atual.nome}<br /><span className="text-xs text-tinta-suave">{tipos[item.tipo]}</span></Celula>
          <Celula>{dinheiro(atual.venda)}</Celula><Celula>{dinheiro(atual.custo)}</Celula>
          <Celula>{competenciaBR(item.inicio)} · {atual.fim ? competenciaBR(atual.fim) : "Indeterminada"}</Celula>
          <Celula>{situacao}</Celula>
          <Celula><div className="flex flex-wrap gap-2">
            <button type="button" className={botao} onClick={() => { setAcao({ id: item.id, tipo: "reajustar" }); setNovo(null); }}>Revisar</button>
            {item.tipo === "RECORRENTE" && situacao !== "Encerrado" && <button type="button" className={botao} onClick={() => { setAcao({ id: item.id, tipo: "encerrar" }); setNovo(null); }}>Encerrar</button>}
            <button type="button" className={botao} onClick={() => setHistorico(historico === item.id ? null : item.id)} aria-expanded={historico === item.id}>Histórico</button>
          </div></Celula>
        </tr>;
      })}
    </Tabela>
    {registro && <section className="space-y-2 rounded-lg border border-hairline p-3">
      <h3 className="font-semibold text-tinta">Histórico · {registro.empresa.razaoSocial}</h3>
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
      <div><h2 className="font-semibold text-tinta">Conferência de cobranças</h2>
        <p className="mt-1 text-sm text-tinta-suave">{competenciaBR(apuracao.competencia)} · {apuracao.fechadoEm ? "Competência fechada" : "Em apuração"}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={botao} onClick={() => exportarApuracao(apuracao)} disabled={!apuracao.linhas.length}>Exportar cobranças CSV</button>
        {!apuracao.fechadoEm && apuracao.competencia <= hoje && <button type="button" className={primario} disabled={ocupado} onClick={() => setConfirmar(true)}>Fechar competência</button>}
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
    <p className="text-sm text-tinta-suave">{empresas.size} empresas · {apuracao.linhas.length} serviços · <strong className="text-tinta">{dinheiro(total.faturamento)} a cobrar</strong></p>
    {empresas.size ? <Tabela colunas={["Cliente", "Serviços da competência", "Total a cobrar"]}>
      {Array.from(empresas.entries()).sort(([, a], [, b]) => a[0].empresa.localeCompare(b[0].empresa, "pt-BR")).map(([id, linhas]) =>
        <tr key={id}>
          <Celula>{linhas[0].empresa}<br /><span className="text-xs text-tinta-suave">{linhas[0].cnpj ?? "Sem CNPJ"}</span></Celula>
          <Celula><ul className="space-y-1">{linhas.map((l) => <li key={l.contratoId}>{l.nome} · {tipos[l.tipo]} · {dinheiro(l.venda)}</li>)}</ul></Celula>
          <Celula><strong>{dinheiro(resumirLinhasMaster(linhas).faturamento)}</strong></Celula>
        </tr>
      )}
    </Tabela> : <p className="text-sm text-tinta-suave">Nenhum serviço a cobrar nesta competência.</p>}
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
    <div><h2 className="font-semibold text-tinta">Documentos internos por empresa</h2>
      <p className="mt-1 text-sm text-tinta-suave">Arquivos disponíveis apenas na Gestão Master.</p></div>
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
          <div><button className={primario}>{ocupado ? "Anexando…" : "Anexar documento"}</button></div>
        </fieldset>
      </form>
      {carregando ? <p role="status" className="text-sm text-tinta-suave">Consultando documentos…</p> :
        registros.length ? <Tabela colunas={["Documento", "Categoria", "Anexado por", "Ações"]}>
          {registros.map((doc) => <tr key={doc.id}>
            <Celula>{doc.nome}<br /><span className="text-xs text-tinta-suave">{Math.max(1, Math.round(doc.tamanho / 1024))} KB</span></Celula>
            <Celula>{doc.categoria}</Celula>
            <Celula>{doc.autor} · {new Date(doc.criadoEm).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</Celula>
            <Celula><a className={botao} href={`/api/master/documentos/${encodeURIComponent(doc.id)}`}>Baixar</a></Celula>
          </tr>)}
        </Tabela> : <p className="text-sm text-tinta-suave">Nenhum documento interno para esta empresa.</p>}
    </>}
  </section>;
}
