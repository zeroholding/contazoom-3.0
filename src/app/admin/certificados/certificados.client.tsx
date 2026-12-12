"use client";

import { CalendarClock, CheckCircle2, CircleAlert, Clock3, Download, FileKey2, Plus, Search, ShieldCheck, Upload } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";

type Responsavel = { id: string; name: string | null; email: string };
type Empresa = { id: string; razaoSocial: string; cnpj: string | null };
type Certificado = {
  id: string; empresa: Pick<Empresa, "id" | "razaoSocial">; responsavel: Responsavel | null;
  titular: string; documento: string | null; emissor: string; numeroSerie: string;
  validoDe: string; validoAte: string; nomeArquivo: string;
};
type Dados = {
  itens: Certificado[]; empresas: Empresa[]; responsaveis: Responsavel[];
  cofreConfigurado: boolean; agora: string;
};

const estados = {
  valido: { nome: "Válido", icone: CheckCircle2, classe: "bg-emerald-50 text-emerald-800" },
  proximo: { nome: "Vence em até 30 dias", icone: CalendarClock, classe: "bg-amber-50 text-amber-900" },
  vencido: { nome: "Vencido", icone: CircleAlert, classe: "bg-rose-50 text-rose-800" },
  futuro: { nome: "Ainda não válido", icone: Clock3, classe: "bg-slate-100 text-slate-700" },
} as const;
type Estado = keyof typeof estados;
const painel = "rounded-2xl border border-hairline bg-superficie p-4 shadow-sm sm:p-5";
const campo = "min-h-11 w-full min-w-0 rounded-xl border border-hairline-forte bg-superficie px-3 text-sm";
const acao = "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-hairline-forte px-3 text-sm font-semibold hover:bg-fundo disabled:opacity-50";
const principal = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-marca-forte px-4 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-50";
const dataBr = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" });
const nomeResponsavel = (r: Responsavel) => r.name || r.email;

function situacao(item: Certificado, agora: number): { estado: Estado; prazo: string } {
  const fim = new Date(item.validoAte).getTime();
  if (fim <= agora) return { estado: "vencido", prazo: "Validade encerrada" };
  if (new Date(item.validoDe).getTime() > agora) return { estado: "futuro", prazo: "Validade ainda não iniciada" };
  const dias = Math.ceil((fim - agora) / 86_400_000);
  return { estado: dias <= 30 ? "proximo" : "valido", prazo: dias === 1 ? "1 dia restante" : `${dias} dias restantes` };
}

async function api<T>(init?: RequestInit): Promise<T> {
  const resposta = await fetch("/api/certificados", { cache: "no-store", ...init });
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) throw new Error(dados?.error ?? "Não foi possível consultar os certificados.");
  return dados as T;
}

function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5 text-sm font-semibold">{rotulo}{children}</label>;
}

function Responsaveis({ lista, inicial }: { lista: Responsavel[]; inicial?: string }) {
  return <select required name="responsavelId" className={campo} defaultValue={inicial ?? ""}>
    <option value="" disabled>Selecione o responsável</option>
    {lista.map((item) => <option key={item.id} value={item.id}>{nomeResponsavel(item)}</option>)}
  </select>;
}

export default function CertificadosView() {
  const [dados, setDados] = useState<Dados>();
  const [editor, setEditor] = useState<"novo" | string | null>(null);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Estado | "todos">("todos");
  const [empresaId, setEmpresaId] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [recarregar, setRecarregar] = useState(0);

  useEffect(() => {
    const controle = new AbortController();
    api<Dados>({ signal: controle.signal }).then(setDados).catch((falha: Error) => {
      if (!controle.signal.aborted) setErro(falha.message);
    });
    return () => controle.abort();
  }, [recarregar]);

  async function salvar(evento: FormEvent<HTMLFormElement>, id?: string) {
    evento.preventDefault();
    if (ocupado) return;
    const form = new FormData(evento.currentTarget);
    setOcupado(true);
    setErro("");
    setAviso("");
    try {
      const salvo = await api<Certificado>(id ? {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, responsavelId: form.get("responsavelId") }),
      } : { method: "POST", body: form });
      setDados((atual) => atual ? { ...atual, itens: [...atual.itens.filter((i) => i.id !== salvo.id), salvo]
        .sort((a, b) => a.validoAte.localeCompare(b.validoAte)) } : atual);
      setEditor(null);
      const empresa = dados?.empresas.find((e) => e.id === salvo.empresa.id);
      setAviso(id ? "Responsável atualizado." : empresa?.cnpj && salvo.documento?.length === 14 && empresa.cnpj !== salvo.documento
        ? "Certificado cadastrado. Confira o vínculo: o CNPJ do titular difere do CNPJ da empresa selecionada."
        : "Certificado cadastrado. Os dados de validade foram lidos do arquivo.");
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const agora = dados ? new Date(dados.agora).getTime() : 0;
  const itens = (dados?.itens ?? []).map((item) => ({ item, ...situacao(item, agora) }));
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const visiveis = itens.filter(({ item, estado }) =>
    (filtro === "todos" || estado === filtro) && (!empresaId || empresaId === item.empresa.id) &&
    [item.empresa.razaoSocial, item.titular, item.documento, item.emissor, item.responsavel?.name].some((v) => v?.toLocaleLowerCase("pt-BR").includes(termo))
  );

  return <div className="mx-auto grid max-w-[1480px] gap-4 p-4 text-tinta sm:p-6">
    <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#2b2936] bg-[linear-gradient(112deg,#1d1c2b_35%,#51352d)] px-5 py-6 text-white sm:px-7">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-white/25 bg-white/10 text-[#ffc8a2]"><FileKey2 size={22} aria-hidden /></span>
        <div><h1 className="text-xl font-bold tracking-tight sm:text-2xl">Controle de certificados</h1>
          <p className="mt-1 text-xs text-white/80 sm:text-sm">Titulares, responsáveis e prazos de renovação.</p></div>
      </div>
      <button type="button" className={principal} disabled={!dados?.cofreConfigurado || ocupado} onClick={() => { setEditor(editor === "novo" ? null : "novo"); setErro(""); setAviso(""); }}>
        <Plus size={17} aria-hidden /> Cadastrar certificado
      </button>
    </header>
    {erro && <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800" role="alert">{erro}
      {!dados && <button className="ml-2 font-bold underline" onClick={() => { setErro(""); setRecarregar((n) => n + 1); }}>Tentar novamente</button>}
    </div>}
    {aviso && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{aviso}</p>}
    {!dados && !erro && <p role="status" className="text-sm text-tinta-suave">Carregando certificados…</p>}
    {dados && !dados.cofreConfigurado && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">O cofre precisa ser configurado para receber e baixar arquivos.</p>}
    {dados && editor === "novo" && <form className={painel} onSubmit={(e) => void salvar(e)}>
      <fieldset disabled={ocupado} className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-4 flex items-center gap-2 font-bold"><Upload size={18} className="text-marca-forte" aria-hidden /> Novo certificado</legend>
        <Campo rotulo="Empresa vinculada"><select required name="empresaId" className={campo} defaultValue={empresaId}>
          <option value="" disabled>Selecione a empresa</option>
          {dados.empresas.map((e) => <option key={e.id} value={e.id}>{e.razaoSocial}{e.cnpj ? ` · ${e.cnpj}` : ""}</option>)}
        </select></Campo>
        <Campo rotulo="Responsável pelo acompanhamento"><Responsaveis lista={dados.responsaveis} /></Campo>
        <Campo rotulo="Arquivo .pfx ou .p12"><input type="file" name="arquivo" className={campo + " py-2"} accept=".pfx,.p12" required /></Campo>
        <Campo rotulo="Senha do certificado"><input type="password" name="senha" className={campo} autoComplete="off" maxLength={512} required /></Campo>
        <p className="flex items-center gap-2 text-xs text-tinta-suave sm:col-span-2"><ShieldCheck size={16} className="shrink-0 text-marca-forte" aria-hidden />A senha é usada para ler os dados do certificado. O arquivo de até 1 MB é armazenado criptografado.</p>
        <div className="flex flex-wrap gap-2 sm:col-span-2">
          <button className={principal}>{ocupado ? "Lendo certificado…" : "Ler e cadastrar"}</button>
          <button type="button" className={acao} onClick={() => { setEditor(null); setErro(""); }}>Cancelar</button>
        </div>
      </fieldset>
    </form>}
    {dados && <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {(Object.keys(estados) as Estado[]).map((estado) => {
          const { nome, icone: Icone, classe } = estados[estado];
          return <button key={estado} type="button" aria-pressed={filtro === estado} onClick={() => setFiltro(filtro === estado ? "todos" : estado)}
            className={`${painel} flex min-w-0 items-start gap-2 text-left hover:border-marca-borda sm:gap-3 ${filtro === estado ? "ring-2 ring-marca" : ""}`}>
            <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${classe}`}><Icone size={16} aria-hidden /></span>
            <span className="min-w-0 text-xs font-semibold text-tinta-suave">{nome}<strong className="mt-0.5 block text-xl text-tinta">{itens.filter((i) => i.estado === estado).length}</strong></span>
          </button>;
        })}
      </div>
      <section className={painel + " grid gap-4"}>
        <div className="grid gap-3 sm:grid-cols-[1.25fr_1fr_auto] sm:items-end">
          <Campo rotulo="Buscar certificado"><span className="relative">
            <Search size={16} className="pointer-events-none absolute top-3.5 left-3 text-tinta-suave" aria-hidden />
            <input className={campo + " pl-9"} type="search" placeholder="Empresa, titular ou CPF/CNPJ" value={busca} onChange={(e) => setBusca(e.target.value)} />
          </span></Campo>
          <Campo rotulo="Empresa"><select className={campo} value={empresaId} onChange={(e) => setEmpresaId(e.target.value)}>
            <option value="">Todas as empresas</option>{dados.empresas.map((e) => <option key={e.id} value={e.id}>{e.razaoSocial}</option>)}
          </select></Campo>
          {(busca || empresaId || filtro !== "todos") && <button type="button" className={acao} onClick={() => { setBusca(""); setEmpresaId(""); setFiltro("todos"); }}>Limpar filtros</button>}
        </div>
        {!visiveis.length && <div className="grid justify-items-center gap-2 rounded-xl border border-dashed border-hairline bg-fundo p-6 text-center">
          <FileKey2 size={24} className="text-marca-forte" aria-hidden />
          <p className="font-semibold">{itens.length ? "Nenhum certificado neste filtro" : "Nenhum certificado cadastrado"}</p>
          <p className="text-sm text-tinta-suave">{itens.length ? "Altere os filtros para ampliar a busca." : "Cadastre o primeiro arquivo para começar a acompanhar a validade."}</p>
        </div>}
        {visiveis.map(({ item, estado, prazo }) => {
          const { nome, icone: Icone, classe } = estados[estado];
          return <article key={item.id} className="grid gap-3 rounded-xl border border-hairline bg-superficie p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="break-words font-bold">{item.empresa.razaoSocial}</h2>
                <p className="mt-1 break-words text-sm text-tinta-suave">{item.titular}{item.documento && ` · ${item.documento}`}</p>
              </div>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${classe}`}><Icone size={14} aria-hidden />{nome}</span>
            </div>
            <dl className="grid gap-3 rounded-xl bg-fundo px-3 py-2.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <div><dt className="text-xs text-tinta-suave">Validade</dt><dd className="font-semibold">{dataBr.format(new Date(item.validoDe))} a {dataBr.format(new Date(item.validoAte))}</dd><dd className="text-xs text-tinta-suave">{prazo}</dd></div>
              <div><dt className="text-xs text-tinta-suave">Responsável</dt><dd className="break-all">{item.responsavel ? nomeResponsavel(item.responsavel) : "Sem responsável"}</dd></div>
              <div><dt className="text-xs text-tinta-suave">Emissor</dt><dd className="break-words">{item.emissor}</dd></div>
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <details className="min-w-0 text-xs text-tinta-suave"><summary className="cursor-pointer font-semibold text-marca-forte">Detalhes do certificado</summary>
                <p className="mt-2 break-all">Série {item.numeroSerie}</p><p className="break-all">Arquivo {item.nomeArquivo}</p>
              </details>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={acao} disabled={ocupado} onClick={() => { setEditor(editor === item.id ? null : item.id); setErro(""); setAviso(""); }}>Alterar responsável</button>
                {dados.cofreConfigurado && <a href={`/api/certificados/${encodeURIComponent(item.id)}`} className={acao}><Download size={15} aria-hidden /> Baixar</a>}
              </div>
            </div>
            {editor === item.id && <form onSubmit={(e) => void salvar(e, item.id)}>
              <fieldset disabled={ocupado} className="flex flex-wrap items-end gap-2 rounded-xl bg-fundo p-3">
                <Campo rotulo="Novo responsável"><Responsaveis lista={dados.responsaveis} inicial={item.responsavel?.id} /></Campo>
                <button className={principal}>Salvar responsável</button>
                <button type="button" className={acao} onClick={() => setEditor(null)}>Cancelar</button>
              </fieldset>
            </form>}
          </article>;
        })}
      </section>
    </>}
  </div>;
}
