"use client";

import {
  ArrowRight, Banknote, BriefcaseBusiness, Building2, ChartNoAxesCombined, CircleDollarSign,
  FileMinus2, FilePlus2, Landmark, PackageOpen, Percent, Receipt, Repeat2, Ticket, Wallet,
  Zap, type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { resumirLinhasMaster, type LinhaMaster } from "@/lib/master-competencia";
import { REGIME_LABEL } from "@/lib/tarefa-etapas";
import styles from "./master.module.css";

export type Apuracao = { competencia: string; fechadoEm: string | null; linhas: LinhaMaster[] };
export const painel = "min-w-0 rounded-2xl border border-[#e5e7ed] bg-superficie p-4 shadow-[0_2px_6px_#17203a06] sm:p-5";
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
export const dinheiro = (centavos: number) => moeda.format(centavos / 100);
export const competenciaBR = (mes: string) => mes.split("-").reverse().join("/");

export function TituloSecao({ titulo, icone: Icone, descricao }: { titulo: string; icone: LucideIcon; descricao?: ReactNode }) {
  return <div className="flex min-w-0 items-center gap-3">
    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-marca-suave text-marca-forte">
      <Icone size={19} strokeWidth={1.8} aria-hidden />
    </span>
    <div className="min-w-0">
      <h2 className="text-base font-bold tracking-tight text-tinta">{titulo}</h2>
      {descricao && <p className="mt-0.5 text-xs leading-relaxed text-tinta-suave">{descricao}</p>}
    </div>
  </div>;
}

export function Tabela({ colunas, children }: { colunas: string[]; children: ReactNode }) {
  return <div className="min-w-0 overflow-x-auto rounded-xl border border-[#edf0f4]">
    <table className="w-full text-left text-[13px] text-tinta">
      <thead className="bg-[#f6f7fa] text-tinta-suave">
        <tr>{colunas.map((nome) => <th scope="col" key={nome} className="whitespace-nowrap px-3.5 py-3 text-xs font-semibold">{nome}</th>)}</tr>
      </thead>
      <tbody className="divide-y divide-[#edf0f4] [&>tr:hover]:bg-[#fffaf6]">{children}</tbody>
    </table>
  </div>;
}

export function Celula({ children }: { children: ReactNode }) {
  return <td className="px-3.5 py-3 align-top">{children}</td>;
}

export function EstadoVazio({ icone: Icone, titulo, descricao, children }: {
  icone: LucideIcon; titulo: string; descricao: string; children?: ReactNode;
}) {
  return <div className={`${styles.vazio} grid justify-items-center gap-2 rounded-2xl border border-dashed border-[#e7d9d0] px-5 py-8 text-center`}>
    <span className="mb-1 grid size-12 place-items-center rounded-2xl border border-[#f3e0d4] bg-white text-marca-forte shadow-sm">
      <Icone size={23} strokeWidth={1.7} aria-hidden />
    </span>
    <p className="text-sm font-bold text-tinta">{titulo}</p>
    <p className="max-w-sm text-xs leading-relaxed text-tinta-suave">{descricao}</p>
    {children}
  </div>;
}

type Metrica = { nome: string; valor: string | number; icone: LucideIcon; cor: string; nota?: string };
const cores: Record<string, string> = {
  laranja: "bg-[#fff0e5] text-[#b94110]",
  azul: "bg-[#edf0fa] text-[#4a5a8a]",
  verde: "bg-[#e5f5ee] text-[#146749]",
  vermelho: "bg-[#fdebec] text-[#a92d40]",
};

function IconeMetrica({ icone: Icone, cor }: Pick<Metrica, "icone" | "cor">) {
  return <span className={`grid size-9 shrink-0 place-items-center rounded-xl ${cores[cor]}`}>
    <Icone size={18} strokeWidth={1.8} aria-hidden />
  </span>;
}

export function Indicadores({ apuracoes, temCatalogo, temContratos, onCatalogo, onContratos }: {
  apuracoes: Apuracao[]; temCatalogo: boolean; temContratos: boolean; onCatalogo: () => void; onContratos: () => void;
}) {
  const linhas = apuracoes.flatMap((mes) => mes.linhas);
  const totais = resumirLinhasMaster(linhas);
  const historico = apuracoes.map((mes) => ({ ...mes, totais: resumirLinhasMaster(mes.linhas) }));
  const ultimo = apuracoes.at(-1);
  const ativos = ultimo?.linhas.filter((l) => l.tipo === "RECORRENTE") ?? [];
  const novos = apuracoes.reduce((total, mes) => total + mes.linhas.filter((l) => l.inicio === mes.competencia).length, 0);
  const encerrados = apuracoes.reduce((total, mes) => total + mes.linhas.filter((l) => l.tipo === "RECORRENTE" && l.fim === mes.competencia).length, 0);
  const resultadoCor = totais.resultado < 0 ? "vermelho" : "verde";
  const financeiro: Metrica[] = [
    { nome: "Faturamento total", valor: dinheiro(totais.faturamento), icone: CircleDollarSign, cor: "laranja", nota: "Recorrente e pontual" },
    { nome: "Custos dos serviços", valor: dinheiro(totais.custo), icone: Wallet, cor: "azul", nota: "Custo total do período" },
    { nome: "Resultado", valor: dinheiro(totais.resultado), icone: ChartNoAxesCombined, cor: resultadoCor, nota: "Faturamento menos custos" },
    { nome: "Margem", valor: percent.format(totais.margem), icone: Percent, cor: resultadoCor, nota: "Resultado sobre faturamento" },
  ];
  const carteira: Metrica[] = [
    { nome: "Clientes ativos", valor: new Set(ativos.map((l) => l.empresaId)).size, icone: Building2, cor: "laranja" },
    { nome: "Contratos recorrentes ativos", valor: ativos.length, icone: BriefcaseBusiness, cor: "azul" },
    { nome: "Novas contratações", valor: novos, icone: FilePlus2, cor: "verde" },
    { nome: "Encerramentos recorrentes", valor: encerrados, icone: FileMinus2, cor: "vermelho" },
    { nome: "Ticket médio por cliente", valor: dinheiro(totais.ticket), icone: Ticket, cor: "azul" },
  ];
  const maiorValor = Math.max(1, ...historico.flatMap(({ totais }) => [totais.faturamento, totais.custo]));
  const porcentagemRecorrente = totais.faturamento > 0 ? totais.recorrente / totais.faturamento * 100 : 0;

  return <>
    <section aria-label="Indicadores financeiros" className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
      {financeiro.map((item, index) => (
        <article key={item.nome} className={`${styles.metrica} ${index === 0 ? styles.metricaPrincipal : ""}`}>
          <IconeMetrica {...item} />
          <p className="mt-3 text-xs font-semibold text-tinta-suave">{item.nome}</p>
          <p className="mt-1 break-words text-lg font-bold leading-tight tracking-[-0.045em] tabular-nums text-tinta sm:text-[1.7rem]">{item.valor}</p>
          <p className="mt-1.5 text-[11px] leading-snug text-tinta-suave">{item.nota}</p>
        </article>
      ))}
    </section>
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <section className={`${painel} grid content-start gap-4`}>
        <TituloSecao icone={ChartNoAxesCombined} titulo="Evolução por competência" />
        {linhas.length > 0 ? <>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-tinta-suave">
            <span className={`${styles.legenda} ${styles.recorrente}`}>Faturamento recorrente</span>
            <span className={`${styles.legenda} ${styles.pontual}`}>Faturamento pontual</span>
            <span className={`${styles.legenda} ${styles.custo}`}>Custos</span>
            <span className="sm:ml-auto">Escala até {dinheiro(maiorValor)}</span>
          </div>
          <div className="min-w-0 overflow-x-auto">
            <ul className={styles.grafico} aria-label="Comparação mensal de faturamento e custos">
              {historico.map(({ competencia, totais: valores }) => {
                const recorrente = valores.recorrente / maiorValor * 96;
                const pontual = valores.pontual / maiorValor * 96;
                const custo = valores.custo / maiorValor * 96;
                const descricao = `${competenciaBR(competencia)}. Recorrente ${dinheiro(valores.recorrente)}, pontual ${dinheiro(valores.pontual)}, custos ${dinheiro(valores.custo)}`;
                return <li key={competencia} className={styles.graficoMes}>
                  <svg viewBox="0 0 58 104" role="img" aria-label={descricao}>
                    <title>{descricao}</title>
                    <rect x="7" y={101 - recorrente} width="20" height={recorrente} rx="2" fill="#d65016" />
                    <rect x="7" y={101 - recorrente - pontual} width="20" height={pontual} rx="2" fill="#f8b98d" />
                    <rect x="32" y={101 - custo} width="18" height={custo} rx="2" fill="#5c6f9c" />
                  </svg>
                  <span className="text-[11px] font-semibold tabular-nums text-tinta-suave">{competenciaBR(competencia)}</span>
                </li>;
              })}
            </ul>
          </div>
        </> : <EstadoVazio icone={Receipt}
          titulo={temContratos ? "Sem lançamentos neste período" : "A carteira está pronta para começar"}
          descricao={temContratos ? "Altere o período ou os filtros para consultar outras competências." : "Cadastre seus serviços e vincule o primeiro contrato a uma empresa para acompanhar os resultados."}>
          {!temContratos && <button type="button" onClick={temCatalogo ? onContratos : onCatalogo} className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-xl bg-marca-forte px-3.5 text-xs font-bold text-white hover:bg-[#b6400a]">
            {temCatalogo ? "Abrir carteira de contratos" : "Ir para o catálogo"} <ArrowRight size={15} aria-hidden />
          </button>}
        </EstadoVazio>}
          <details className="min-w-0 border-t border-hairline pt-3">
            <summary className="cursor-pointer text-sm font-semibold text-marca-forte">Ver valores por competência</summary>
            <div className="mt-3">
              <Tabela colunas={["Competência", "Clientes atendidos", "Recorrente", "Pontual", "Faturamento", "Custo", "Resultado", "Margem", "Situação"]}>
                {historico.map(({ competencia, fechadoEm, totais: r }) => <tr key={competencia}>
                  {[competenciaBR(competencia), r.clientes, dinheiro(r.recorrente), dinheiro(r.pontual), dinheiro(r.faturamento),
                    dinheiro(r.custo), dinheiro(r.resultado), percent.format(r.margem), fechadoEm ? "Fechada" : "Em apuração"
                  ].map((valor, i) => <Celula key={i}>{valor}</Celula>)}
                </tr>)}
              </Tabela>
            </div>
          </details>
        <div className="grid grid-cols-2 gap-2 border-t border-hairline pt-3">
          <ComposicaoItem icone={Repeat2} rotulo="Receita recorrente" valor={totais.recorrente} />
          <ComposicaoItem icone={Zap} rotulo="Receita pontual" valor={totais.pontual} />
          {totais.faturamento > 0 && <div className="col-span-2 flex h-1.5 overflow-hidden rounded-full bg-[#f8b98d]" aria-hidden>
            <div className="bg-[#d65016]" style={{ width: `${porcentagemRecorrente}%` }} />
          </div>}
        </div>
      </section>
      <section className={`${painel} grid content-start gap-3`}>
        <TituloSecao icone={BriefcaseBusiness} titulo="Carteira de clientes"
          descricao={ultimo && `Ativos em ${competenciaBR(ultimo.competencia)} · movimentos no período`} />
        <dl className="divide-y divide-[#edf0f4]">
          {carteira.map((item) => <div key={item.nome} className="flex min-w-0 items-center justify-between gap-3 py-2.5">
            <dt className="flex min-w-0 items-center gap-2 text-xs font-semibold text-tinta-suave"><IconeMetrica {...item} />{item.nome}</dt>
            <dd className="shrink-0 text-sm font-bold tabular-nums text-tinta">{item.valor}</dd>
          </div>)}
        </dl>
      </section>
    </div>
    <div className="grid min-w-0 gap-4 xl:grid-cols-3">
      <Demonstrativo titulo="Por regime tributário" icone={Landmark} linhas={linhas} agrupar={(l) => REGIME_LABEL[l.regime] ?? l.regime} />
      <Demonstrativo titulo="Por plano" icone={Banknote} linhas={linhas.filter((l) => l.categoria === "PLANO")} agrupar={(l) => l.nome} />
      <Demonstrativo titulo="Por serviço ou produto" icone={PackageOpen} linhas={linhas.filter((l) => l.categoria !== "PLANO")} agrupar={(l) => l.nome} />
    </div>
  </>;
}

function ComposicaoItem({ icone: Icone, rotulo, valor }: { icone: LucideIcon; rotulo: string; valor: number }) {
  return <div className="min-w-0 rounded-xl bg-[#f7f8fa] p-3">
    <p className="flex items-center gap-1.5 text-[11px] font-semibold leading-tight text-tinta-suave"><Icone size={14} className="shrink-0 text-marca-forte" aria-hidden />{rotulo}</p>
    <p className="mt-1 break-words text-sm font-bold tabular-nums text-tinta">{dinheiro(valor)}</p>
  </div>;
}

function Demonstrativo({ titulo, icone, linhas, agrupar }: { titulo: string; icone: LucideIcon; linhas: LinhaMaster[]; agrupar: (l: LinhaMaster) => string }) {
  const grupos = new Map<string, LinhaMaster[]>();
  for (const linha of linhas) {
    const chave = agrupar(linha);
    const grupo = grupos.get(chave);
    if (grupo) grupo.push(linha);
    else grupos.set(chave, [linha]);
  }
  return <section className={`${painel} grid content-start gap-3`}>
    <TituloSecao icone={icone} titulo={titulo} />
    {!grupos.size ? <p className="py-1 text-xs text-tinta-suave">Nenhum lançamento neste recorte.</p> :
      <Tabela colunas={["Grupo", "Faturamento", "Custo", "Resultado", "Margem"]}>
        {Array.from(grupos, ([nome, itens]) => {
          const r = resumirLinhasMaster(itens);
          return <tr key={nome}><Celula>{nome}</Celula><Celula>{dinheiro(r.faturamento)}</Celula>
            <Celula>{dinheiro(r.custo)}</Celula><Celula>{dinheiro(r.resultado)}</Celula><Celula>{percent.format(r.margem)}</Celula></tr>;
        })}
      </Tabela>}
  </section>;
}
