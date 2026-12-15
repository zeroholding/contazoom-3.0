"use client";

import { Check, Search, X, type LucideIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { normalizarEscritorio, type CadastroEscritorio, type DespesaEscritorio } from "@/lib/financeiro-escritorio";

export const ENDERECO = "/api/admin/financeiro-escritorio";
export const painel = "min-w-0 rounded-xl border border-hairline bg-superficie";
export const campo = "min-h-10 w-full min-w-0 rounded-lg border border-hairline-forte bg-superficie px-3 text-sm text-tinta";
export const botao = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-hairline-forte bg-superficie px-3 text-sm font-semibold text-tinta hover:bg-fundo disabled:opacity-50";
export const principal = "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-marca-forte px-4 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-50";

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
export const dinheiro = (valor: number) => moeda.format(valor / 100);
export const dataBr = (valor: string) => valor.slice(0, 10).split("-").reverse().join("/");
export const mesBr = (valor: string) => valor.slice(0, 7).split("-").reverse().join("/");
export const somar = (contas: { valorCentavos: number }[]) => contas.reduce((total, conta) => total + conta.valorCentavos, 0);
export const contagem = (total: number, singular = "lançamento", plural = "lançamentos") => total + " " + (total === 1 ? singular : plural);
export type Duplicada = Pick<DespesaEscritorio, "id" | "descricao" | "fornecedor" | "categoria" | "valorCentavos" | "vencimento" | "pagoEm">;

export class ErroFinanceiro extends Error {
  constructor(mensagem: string, public duplicada?: Duplicada) { super(mensagem); }
}

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const resposta = await fetch(url, { cache: "no-store", ...init });
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) throw new ErroFinanceiro(dados?.error ?? "Não foi possível concluir a operação.", dados?.duplicada);
  return dados as T;
}

export function gravar<T = unknown>(dados: Record<string, unknown>, arquivos: File[] = []) {
  if (arquivos.length) {
    const form = new FormData();
    form.set("dados", JSON.stringify(dados));
    for (const arquivo of arquivos) form.append("anexos", arquivo);
    return api<T>(ENDERECO, { method: "POST", body: form });
  }
  return api<T>(ENDERECO, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(dados) });
}

export function Campo({ nome, children, classe = "", dica }: { nome: string; children: ReactNode; classe?: string; dica?: string }) {
  return <label className={`!mb-0 !grid min-w-0 content-start gap-1.5 !text-xs !font-semibold text-tinta-suave ${classe}`}>
    {nome}{children}{dica && <span className="font-normal">{dica}</span>}
  </label>;
}

export function Busca({ valor, mudar, legenda, placeholder }: { valor: string; mudar: (texto: string) => void; legenda: string; placeholder?: string }) {
  return <label className="!mb-0 !flex min-w-0 items-center gap-2 rounded-lg border border-hairline-forte bg-superficie px-3 focus-within:border-marca">
    <span className="sr-only">{legenda}</span><Search size={16} className="shrink-0 text-tinta-suave" aria-hidden />
    <input type="search" className="min-h-10 w-full min-w-0 !border-0 !bg-transparent !px-0 text-sm !shadow-none !outline-none"
      placeholder={placeholder ?? legenda} value={valor} onChange={(e) => mudar(e.target.value)} />
  </label>;
}

export function Escolha({ nome, valor, mudar, opcoes, vazio = "Selecione", obrigatorio = false, disabled = false }: {
  nome: string; valor: string; mudar: (id: string) => void; opcoes: { id: string; nome: string; ativo?: boolean }[];
  vazio?: string; obrigatorio?: boolean; disabled?: boolean;
}) {
  return <Campo nome={nome}><select className={campo} value={valor} onChange={(e) => mudar(e.target.value)}
    required={obrigatorio} disabled={disabled}>
    <option value="">{vazio}</option>
    {opcoes.map((opcao) => <option key={opcao.id} value={opcao.id}>{opcao.nome}{opcao.ativo === false ? " (inativo)" : ""}</option>)}
  </select></Campo>;
}

export function BuscarFornecedor({ valor, mudar, opcoes }: { valor: string; mudar: (id: string) => void; opcoes: CadastroEscritorio[] }) {
  const id = useId();
  const [termo, setTermo] = useState("");
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(-1);
  const selecionado = opcoes.find((item) => item.id === valor);
  const consulta = normalizarEscritorio(termo);
  const documento = consulta.replace(/[.\s/-]/g, "");
  const filtrados = opcoes.filter((item) => normalizarEscritorio(item.nome).includes(consulta) ||
    (documento && item.documento?.toLowerCase().includes(documento)));
  const resultados = filtrados.slice(0, 50);

  function escolher(novo: string) {
    mudar(novo);
    setTermo("");
    setAberto(false);
    setAtivo(-1);
  }

  return <div className="relative grid min-w-0 gap-1.5" onBlur={(e) => {
    if (!e.currentTarget.contains(e.relatedTarget)) { setAberto(false); setTermo(""); setAtivo(-1); }
  }}>
    <label htmlFor={id} className="!mb-0 !text-xs !font-semibold text-tinta-suave">Fornecedor</label>
    <div className="flex min-w-0 items-center gap-2 rounded-lg border border-hairline-forte bg-superficie px-3 focus-within:border-marca">
      <Search size={16} className="shrink-0 text-tinta-suave" aria-hidden />
      <input id={id} role="combobox" aria-autocomplete="list" aria-expanded={aberto} aria-controls={id + "-opcoes"}
        aria-activedescendant={aberto && resultados[ativo] ? id + "-opcao-" + ativo : undefined}
        value={aberto ? termo : selecionado?.nome ?? ""} placeholder="Buscar por nome ou CPF/CNPJ" autoComplete="off"
        className="min-h-10 w-full min-w-0 !border-0 !bg-transparent !px-0 text-sm !shadow-none !outline-none"
        onFocus={() => setAberto(true)} onClick={() => setAberto(true)} onChange={(e) => {
          setTermo(e.target.value); setAberto(true); setAtivo(-1);
        }} onKeyDown={(e) => {
          if (e.key === "Escape" && aberto) { e.preventDefault(); setAberto(false); setTermo(""); setAtivo(-1); }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault(); setAberto(true);
            const proximo = e.key === "ArrowDown" ? Math.min(ativo + 1, resultados.length - 1) : Math.max(ativo - 1, 0);
            setAtivo(proximo);
            document.getElementById(id + "-opcao-" + proximo)?.scrollIntoView({ block: "nearest" });
          }
          if (e.key === "Enter" && aberto) {
            e.preventDefault();
            if (resultados[ativo]) escolher(resultados[ativo].id);
          }
        }} />
      {selecionado && <button type="button" className="shrink-0 rounded p-1 text-tinta-suave hover:bg-fundo" aria-label="Remover fornecedor"
        onClick={() => escolher("")}><X size={15} aria-hidden /></button>}
    </div>
    <div hidden={!aberto} className="absolute inset-x-0 top-full z-20 mt-1 rounded-lg border border-hairline-forte bg-superficie shadow-md">
      <ul id={id + "-opcoes"} role="listbox" aria-label="Fornecedores" className="max-h-52 overflow-y-auto p-1">
        {resultados.map((item, indice) => <li id={id + "-opcao-" + indice} key={item.id} role="option" aria-selected={item.id === valor}
          className={`flex cursor-pointer items-center justify-between gap-2 rounded-md px-3 py-2 text-sm ${ativo === indice ? "bg-marca-suave text-marca-forte" : "hover:bg-fundo"}`}
          onMouseDown={(e) => e.preventDefault()} onClick={() => escolher(item.id)}>
          <span className="min-w-0 break-words">{item.nome}{!item.ativo && " (inativo)"}</span>
          {item.id === valor && <Check size={15} className="shrink-0 text-marca-forte" aria-hidden />}
        </li>)}
      </ul>
      {!resultados.length && <p role="status" className="px-3 pb-2 text-xs text-tinta-suave">Nenhum fornecedor encontrado.</p>}
      {filtrados.length > resultados.length && <p className="border-t border-hairline px-3 py-2 text-xs text-tinta-suave">Digite para refinar a busca.</p>}
    </div>
  </div>;
}

export function Indicador({ rotulo, valor, detalhe, icone: Icone, cor }: {
  rotulo: string; valor: string; detalhe: string; icone: LucideIcon; cor: string;
}) {
  return <div className={painel + " grid content-start gap-2 p-3 sm:p-4"}>
    <span className={`grid size-9 place-items-center rounded-lg ${cor}`}><Icone size={18} aria-hidden /></span>
    <p className="text-xs font-semibold text-tinta-suave">{rotulo}</p>
    <p className="break-words text-lg font-bold tracking-tight tabular-nums sm:text-xl">{valor}</p>
    <p className="text-xs text-tinta-suave">{detalhe}</p>
  </div>;
}

export function Titulo({ titulo, subtitulo, icone: Icone, children }: {
  titulo: string; subtitulo?: string; icone: LucideIcon; children?: ReactNode;
}) {
  return <header className="flex flex-wrap items-center justify-between gap-3">
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-marca-suave text-marca-forte"><Icone size={21} aria-hidden /></span>
      <div><h1 className="text-xl font-bold tracking-tight sm:text-2xl">{titulo}</h1>
        {subtitulo && <p className="mt-0.5 text-sm text-tinta-suave">{subtitulo}</p>}</div>
    </div>{children}
  </header>;
}
