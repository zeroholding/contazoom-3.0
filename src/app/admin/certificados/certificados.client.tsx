"use client";

import { Building2, CalendarClock, Check, CheckCircle2, CircleAlert, Clock3, Download, FileKey2, Landmark, Pencil, Plus, Search, Upload, UserRound, type LucideIcon } from "lucide-react";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Modal } from "@/app/components/views/ui/tarefas/Modal";
import { formatarCnpj } from "@/app/components/views/ui/tarefas/formato";

type Responsavel = { id: string; name: string | null; email: string };
type Empresa = { id: string; razaoSocial: string; cnpj: string | null };
type Certificado = {
  id: string; empresa: Pick<Empresa, "id" | "razaoSocial">; responsavel: Responsavel | null;
  titular: string; documento: string | null; emissor: string; numeroSerie: string;
  validoDe: string; validoAte: string;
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
const painel = "min-w-0 rounded-xl border border-hairline bg-superficie";
const campo = "min-h-10 w-full min-w-0 rounded-lg border border-hairline-forte bg-superficie px-3 text-sm";
const acao = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-hairline-forte px-3 text-sm font-semibold hover:bg-fundo disabled:opacity-50";
const principal = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-marca-forte px-4 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-50";
const dataBr = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" });
const nomeResponsavel = (r: Responsavel) => r.name || r.email;
const normalizar = (valor: string) => valor.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("pt-BR").trim();

function corresponde(busca: string, textos: (string | null | undefined)[]) {
  const termo = normalizar(busca);
  const digitos = /^[\d. /-]+$/.test(termo) ? termo.replace(/\D/g, "") : "";
  return textos.some((valor) => valor && (
    normalizar(valor).includes(termo) || (digitos && /^[\d. /-]+$/.test(valor) && valor.replace(/\D/g, "").includes(digitos))
  ));
}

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

function Busca({ valor, alterar, placeholder }: { valor: string; alterar: (v: string) => void; placeholder: string }) {
  return <span className="flex min-w-0 items-center gap-2 rounded-lg border border-hairline-forte bg-superficie px-3 focus-within:border-marca">
    <Search size={16} className="pointer-events-none shrink-0 text-tinta-suave" aria-hidden />
    <input type="search" className="min-h-10 min-w-0 flex-1 !border-0 !bg-transparent !px-0 text-sm !shadow-none !outline-none" placeholder={placeholder} value={valor}
      onChange={(e) => alterar(e.target.value)} />
  </span>;
}

function Info({ icone: Icone, rotulo, children }: { icone: LucideIcon; rotulo: string; children: ReactNode }) {
  return <div className="flex min-w-0 items-start gap-2.5">
    <Icone size={16} className="mt-0.5 shrink-0 text-tinta-suave" aria-hidden />
    <div className="min-w-0"><dt className="text-xs text-tinta-suave">{rotulo}</dt>{children}</div>
  </div>;
}

function titularLimpo(item: Certificado) {
  const partes = item.titular.match(/^(.*?):\s*([\d.\/-]+)$/);
  return partes && item.documento && partes[2].replace(/\D/g, "") === item.documento ? partes[1].trim() : item.titular;
}

function formatarDocumento(documento: string) {
  return documento.length === 14 ? formatarCnpj(documento)
    : documento.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
}

function EmpresaVinculada({ empresas, empresaId, selecionar }: {
  empresas: Empresa[]; empresaId: string; selecionar: (id: string) => void;
}) {
  const [busca, setBusca] = useState("");
  const atual = empresas.find((empresa) => empresa.id === empresaId);
  const filtradas = empresas.filter((empresa) => corresponde(busca, [empresa.razaoSocial, empresa.cnpj]));
  return <div className="space-y-2">
    {atual ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-marca-borda bg-marca-suave/60 p-3">
      <div className="flex min-w-0 items-start gap-2.5">
        <Check size={16} className="mt-0.5 shrink-0 text-marca-forte" aria-hidden />
        <div className="min-w-0"><p className="text-xs text-tinta-suave">Empresa vinculada</p>
          <p className="break-words text-sm font-semibold">{atual.razaoSocial}</p>
          {atual.cnpj && <p className="text-xs text-tinta-suave">{formatarCnpj(atual.cnpj)}</p>}
        </div>
      </div>
      <button type="button" className={acao + " bg-superficie"} onClick={() => { setBusca(""); selecionar(""); }}>Trocar</button>
    </div> : <>
      <Campo rotulo="Buscar empresa por nome ou CNPJ"><Busca valor={busca} alterar={setBusca} placeholder="Digite o nome ou CNPJ" /></Campo>
      {filtradas.length ? <ul className="max-h-44 divide-y divide-hairline overflow-y-auto rounded-lg border border-hairline">
        {filtradas.map((empresa) => <li key={empresa.id}>
          <button type="button" onClick={() => selecionar(empresa.id)} className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-marca-suave focus-visible:bg-marca-suave">
            <Building2 size={16} className="shrink-0 text-tinta-suave" aria-hidden />
            <span className="min-w-0"><span className="block break-words text-sm font-semibold">{empresa.razaoSocial}</span>
              {empresa.cnpj && <span className="block text-xs text-tinta-suave">{formatarCnpj(empresa.cnpj)}</span>}
            </span>
          </button>
        </li>)}
      </ul> : <p className="px-1 py-2 text-sm text-tinta-suave" role="status">Nenhuma empresa encontrada.</p>}
    </>}
    <input type="hidden" name="empresaId" value={empresaId} />
  </div>;
}

export default function CertificadosView() {
  const [dados, setDados] = useState<Dados>();
  const [editor, setEditor] = useState<"novo" | string | null>(null);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Estado | "todos">("todos");
  const [empresaId, setEmpresaId] = useState("");
  const [arquivoSelecionado, setArquivoSelecionado] = useState(false);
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
    if (!id && !empresaId) return;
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
  const cnpjs = new Map(dados?.empresas.map(({ id, cnpj }) => [id, cnpj]));
  const visiveis = itens.filter(({ item, estado }) =>
    (filtro === "todos" || estado === filtro) &&
    corresponde(busca, [item.empresa.razaoSocial, cnpjs.get(item.empresa.id), item.titular, item.documento, item.emissor, item.responsavel?.name, item.responsavel?.email])
  );
  const abrirCadastro = () => { setEmpresaId(""); setArquivoSelecionado(false); setEditor("novo"); setErro(""); setAviso(""); };
  const fecharCadastro = () => {
    if (ocupado) return;
    setEditor(null);
    setErro("");
  };

  return <div className="mx-auto grid max-w-[1480px] gap-3 p-4 text-tinta sm:p-6">
    <h1 className="sr-only">Certificados Digitais</h1>
    {erro && editor !== "novo" && <div className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800" role="alert">{erro}
      {!dados && <button className="ml-2 font-bold underline" onClick={() => { setErro(""); setRecarregar((n) => n + 1); }}>Tentar novamente</button>}
    </div>}
    {aviso && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{aviso}</p>}
    {!dados && !erro && <p role="status" className="text-sm text-tinta-suave">Carregando certificados…</p>}
    {dados && !dados.cofreConfigurado && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">O cofre precisa ser configurado para receber e baixar arquivos.</p>}
    {dados && editor === "novo" && <Modal aberto titulo="Novo certificado" icone="FileText" largura="md" onFechar={fecharCadastro}
      rodape={<>
        <button type="button" className={acao} disabled={ocupado} onClick={fecharCadastro}>Cancelar</button>
        <button type="submit" form="cadastro-certificado" className={principal} disabled={ocupado || !empresaId}>
          {ocupado ? "Lendo certificado…" : "Ler e cadastrar"}
        </button>
      </>}>
      <form id="cadastro-certificado" onSubmit={(e) => void salvar(e)}>
      <fieldset disabled={ocupado} className="min-w-0 space-y-4">
        <EmpresaVinculada empresas={dados.empresas} empresaId={empresaId} selecionar={setEmpresaId} />
        <Campo rotulo="Responsável pelo acompanhamento"><Responsaveis lista={dados.responsaveis} /></Campo>
        <label className="relative flex min-h-16 cursor-pointer items-center gap-3 rounded-lg border border-dashed border-hairline-forte bg-fundo px-3 py-2 focus-within:ring-2 focus-within:ring-marca">
          <Upload size={18} className="shrink-0 text-marca-forte" aria-hidden />
          <span className="min-w-0"><span className="block text-sm font-semibold">{arquivoSelecionado ? "Arquivo selecionado · clique para trocar" : "Escolher arquivo do certificado"}</span>
            <span className="block text-xs text-tinta-suave">.pfx ou .p12 · até 1 MB</span>
          </span>
          <input type="file" name="arquivo" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" accept=".pfx,.p12" required
            aria-label="Arquivo do certificado" onChange={(e) => setArquivoSelecionado(Boolean(e.target.files?.length))} />
        </label>
        <Campo rotulo="Senha do certificado"><input type="password" name="senha" className={campo} autoComplete="new-password" maxLength={512} required /></Campo>
        <p className="text-xs text-tinta-suave">A senha é usada apenas para ler o certificado.</p>
        {erro && <p className="rounded-lg bg-rose-50 p-2.5 text-sm text-rose-800" role="alert">{erro}</p>}
      </fieldset>
      </form>
    </Modal>}
    {dados && <>
      <section className={painel + " grid gap-3 p-4 sm:p-5"}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 flex-1 basis-60 sm:max-w-xl">
            <Campo rotulo="Buscar certificado"><Busca valor={busca} alterar={setBusca} placeholder="Empresa, titular ou CPF/CNPJ" /></Campo>
          </div>
          <button type="button" className={principal} disabled={!dados.cofreConfigurado || ocupado} onClick={abrirCadastro}>
            <Plus size={17} aria-hidden /> Cadastrar certificado
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2" aria-label="Filtrar por validade">
          <button type="button" aria-pressed={filtro === "todos"} onClick={() => setFiltro("todos")}
            className={`inline-flex min-h-8 items-center gap-2 rounded-lg border px-2.5 text-xs font-semibold ${filtro === "todos" ? "border-marca-borda bg-marca-suave text-marca-forte" : "border-hairline text-tinta-suave hover:bg-fundo"}`}>
            Todos <span className="tabular-nums">{itens.length}</span>
          </button>
        {(Object.keys(estados) as Estado[]).map((estado) => {
          const { nome, icone: Icone, classe } = estados[estado];
          return <button key={estado} type="button" aria-pressed={filtro === estado} onClick={() => setFiltro(filtro === estado ? "todos" : estado)}
            className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold ${filtro === estado ? classe + " border-current" : "border-hairline text-tinta-suave hover:bg-fundo"}`}>
            <Icone size={14} aria-hidden />{nome}<span className="ml-0.5 tabular-nums">{itens.filter((i) => i.estado === estado).length}</span>
          </button>;
        })}
          {(busca || filtro !== "todos") && <button type="button" className="px-2 text-xs font-semibold text-marca-forte underline-offset-2 hover:underline" onClick={() => { setBusca(""); setFiltro("todos"); }}>Limpar filtros</button>}
        </div>
      </section>
      <section className={painel + " divide-y divide-hairline"}>
        {!visiveis.length && <div className="flex items-center gap-3 p-5 text-sm font-medium text-tinta-suave">
          <FileKey2 size={19} className="shrink-0 text-marca-forte" aria-hidden />
          {itens.length ? "Nenhum certificado com essa busca ou filtro." : "Nenhum certificado cadastrado."}
        </div>}
        {visiveis.map(({ item, estado, prazo }) => {
          const { nome, icone: Icone, classe } = estados[estado];
          const titular = titularLimpo(item);
          const mostrarTitular = normalizar(titular) !== normalizar(item.empresa.razaoSocial);
          return <article key={item.id} className="grid gap-3 p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-marca-suave text-marca-forte"><FileKey2 size={17} aria-hidden /></span>
                <div className="min-w-0">
                  <h2 className="break-words font-bold">{item.empresa.razaoSocial}</h2>
                  {(mostrarTitular || item.documento) && <p className="mt-1 break-words text-xs text-tinta-suave">
                    {mostrarTitular && titular}{mostrarTitular && item.documento && " · "}{item.documento && formatarDocumento(item.documento)}
                  </p>}
                </div>
              </div>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${classe}`}><Icone size={14} aria-hidden />{nome}</span>
            </div>
            <dl className="grid gap-4 rounded-lg border border-hairline bg-fundo px-3 py-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
              <Info icone={CalendarClock} rotulo="Vencimento">
                <dd className="font-semibold tabular-nums">{dataBr.format(new Date(item.validoAte))}</dd><dd className="text-xs text-tinta-suave">{prazo}</dd>
              </Info>
              <Info icone={UserRound} rotulo="Responsável"><dd className="break-words">{item.responsavel ? nomeResponsavel(item.responsavel) : "Sem responsável"}</dd></Info>
              <Info icone={Landmark} rotulo="Emissor"><dd className="break-words">{item.emissor}</dd></Info>
            </dl>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <details className="min-w-0 text-xs text-tinta-suave"><summary className="cursor-pointer font-semibold text-marca-forte">Detalhes do certificado</summary>
                <p className="mt-2">Válido desde {dataBr.format(new Date(item.validoDe))}</p>
                <p className="break-all">Série {item.numeroSerie}</p>
              </details>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={acao} disabled={ocupado} onClick={() => { setEditor(editor === item.id ? null : item.id); setErro(""); setAviso(""); }}><Pencil size={15} aria-hidden /> Alterar responsável</button>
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
