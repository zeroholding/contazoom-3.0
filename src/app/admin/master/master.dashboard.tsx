"use client";

import {
  ArrowRight, Banknote, BriefcaseBusiness, Building2, ChartNoAxesCombined, CircleDollarSign,
  FileMinus2, FilePlus2, Landmark, PackageOpen, Percent, Receipt, Repeat2, Ticket, Wallet,
  Zap, type LucideIcon,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { Modal } from "@/app/components/views/ui/tarefas/Modal";
import { resumirLinhasMaster, type LinhaMaster } from "@/lib/master-competencia";
import { REGIME_LABEL } from "@/lib/tarefa-etapas";
import styles from "./master.module.css";

type LinhaDetalhada = LinhaMaster & { competencia: string };

export type Apuracao = { competencia: string; fechadoEm: string | null; linhas: LinhaMaster[] };
export const painel = "min-w-0 rounded-[var(--cz-raio-cartao)] border border-hairline bg-superficie p-4 shadow-cz-1 sm:p-5";
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
export const dinheiro = (centavos: number) => moeda.format(centavos / 100);
export const percentual = (valor: number) => percent.format(valor);
export const competenciaBR = (mes: string) => mes.split("-").reverse().join("/");

export function TituloSecao({ titulo, icone: Icone, descricao }: { titulo: string; icone: LucideIcon; descricao?: ReactNode }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-[var(--cz-raio)] border border-marca-borda bg-marca-suave text-marca-forte">
        <Icone size={18} strokeWidth={1.85} aria-hidden />
      </span>
      <div className="min-w-0">
        <h2 className="text-[15px] font-bold tracking-tight text-tinta">{titulo}</h2>
        {descricao && <p className="mt-0.5 text-xs leading-relaxed text-tinta-suave">{descricao}</p>}
      </div>
    </div>
  );
}

export function Tabela({ colunas, children }: { colunas: string[]; children: ReactNode }) {
  return (
    <div className="min-w-0 overflow-x-auto rounded-[var(--cz-raio)] border border-hairline">
      <table className="w-full text-left text-[13px] text-tinta">
        <thead className="border-b border-hairline bg-fundo text-tinta-suave">
          <tr>
            {colunas.map((nome) => (
              <th scope="col" key={nome} className="whitespace-nowrap px-3.5 py-2.5 text-[11px] font-semibold uppercase tracking-wide">
                {nome}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-hairline bg-superficie [&>tr:hover]:bg-marca-suave/40">{children}</tbody>
      </table>
    </div>
  );
}

export function Celula({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <td className={`px-3.5 py-3 align-top ${className}`}>{children}</td>;
}

export function EstadoVazio({ icone: Icone, titulo, descricao, children }: {
  icone: LucideIcon; titulo: string; descricao: string; children?: ReactNode;
}) {
  return (
    <div className="grid justify-items-center gap-2 rounded-[var(--cz-raio-cartao)] border border-dashed border-hairline-forte bg-fundo px-5 py-8 text-center">
      <span className="mb-1 grid size-11 place-items-center rounded-[var(--cz-raio)] border border-marca-borda bg-marca-suave text-marca-forte">
        <Icone size={21} strokeWidth={1.75} aria-hidden />
      </span>
      <p className="text-sm font-bold text-tinta">{titulo}</p>
      <p className="max-w-sm text-xs leading-relaxed text-tinta-suave">{descricao}</p>
      {children}
    </div>
  );
}

type Metrica = { nome: string; valor: string | number; icone: LucideIcon; cor: "laranja" | "neutro" | "verde" | "vermelho"; nota?: string; destaque?: boolean };
const cores: Record<Metrica["cor"], string> = {
  laranja: "border border-marca-borda bg-marca-suave text-marca-forte",
  neutro: "border border-hairline bg-fundo text-tinta-suave",
  verde: "border border-emerald-200 bg-emerald-50 text-emerald-700",
  vermelho: "border border-rose-200 bg-rose-50 text-rose-700",
};

function IconeMetrica({ icone: Icone, cor }: Pick<Metrica, "icone" | "cor">) {
  return (
    <span className={`grid size-9 shrink-0 place-items-center rounded-[var(--cz-raio)] ${cores[cor]}`}>
      <Icone size={17} strokeWidth={1.85} aria-hidden />
    </span>
  );
}

export function Indicadores({ apuracoes, pagamentosPontuais, saldosPontuais, onCaixa, temCatalogo, temContratos, onCatalogo, onContratos }: {
  pagamentosPontuais: { recebidoNoPeriodo: number; pendente: number };
  saldosPontuais: Map<string, number>;
  onCaixa: () => void;
  apuracoes: Apuracao[]; temCatalogo: boolean; temContratos: boolean; onCatalogo: () => void; onContratos: () => void;
}) {
  const [detalhe, setDetalhe] = useState<{ titulo: string; itens: LinhaDetalhada[]; mostrarSaldo?: boolean } | null>(null);
  const linhas = apuracoes.flatMap((mes) => mes.linhas.map((linha) => ({ ...linha, competencia: mes.competencia })));
  const pendentes = linhas.filter((linha) => linha.tipo === "PONTUAL" && (saldosPontuais.get(linha.contratoId) ?? 0) > 0);
  const abrirDetalhe = (titulo: string, itens: LinhaDetalhada[]) => setDetalhe({ titulo, itens });
  const totais = resumirLinhasMaster(linhas);
  const historico = apuracoes.map((mes) => ({ ...mes, totais: resumirLinhasMaster(mes.linhas) }));
  const ultimo = apuracoes.at(-1);
  const ativos = ultimo?.linhas.filter((l) => l.tipo === "RECORRENTE") ?? [];
  const novos = apuracoes.reduce((total, mes) => total + mes.linhas.filter((l) => l.tipo === "RECORRENTE" && l.inicio === mes.competencia).length, 0);
  const encerrados = apuracoes.reduce((total, mes) => total + mes.linhas.filter((l) => l.tipo === "RECORRENTE" && l.fim === mes.competencia).length, 0);
  const resultadoCor: Metrica["cor"] = totais.resultado < 0 ? "vermelho" : "verde";
  const financeiro: Metrica[] = [
    { nome: "Faturamento total", valor: dinheiro(totais.faturamento), icone: CircleDollarSign, cor: "laranja", nota: "Recorrente + pontual no recorte", destaque: true },
    { nome: "Custos dos serviços", valor: dinheiro(totais.custo), icone: Wallet, cor: "neutro", nota: "Custo da prestação de serviços" },
    { nome: "Resultado líquido", valor: dinheiro(totais.resultado), icone: ChartNoAxesCombined, cor: resultadoCor, nota: "Faturamento menos custos" },
    { nome: "Margem de rentabilidade", valor: percent.format(totais.margem), icone: Percent, cor: resultadoCor, nota: "Resultado sobre faturamento" },
  ];
  const carteira: Metrica[] = [
    { nome: "Clientes ativos (recorrentes)", valor: new Set(ativos.map((l) => l.empresaId)).size, icone: Building2, cor: "laranja" },
    { nome: "Contratos recorrentes ativos", valor: ativos.length, icone: BriefcaseBusiness, cor: "neutro" },
    { nome: "Novas contratações", valor: novos, icone: FilePlus2, cor: "verde" },
    { nome: "Encerramentos recorrentes", valor: encerrados, icone: FileMinus2, cor: "vermelho" },
    { nome: "Ticket médio por cliente", valor: dinheiro(totais.ticket), icone: Ticket, cor: "neutro" },
  ];
  const maiorValor = Math.max(1, ...historico.flatMap(({ totais: t }) => [t.faturamento, t.custo]));
  const porcentagemRecorrente = totais.faturamento > 0 ? (totais.recorrente / totais.faturamento) * 100 : 0;

  return (
    <>
      <section aria-label="Indicadores financeiros" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {financeiro.map((item) => (
          <article
            key={item.nome}
            className={`min-w-0 rounded-[var(--cz-raio-cartao)] border p-4 shadow-cz-1 sm:p-5 ${
              item.destaque
                ? "border-marca-borda bg-marca-suave/45"
                : "border-hairline bg-superficie"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-tinta-suave">{item.nome}</p>
              <IconeMetrica {...item} />
            </div>
            <p
              className={`mt-2.5 break-words text-xl font-bold leading-tight tracking-tight tabular-nums sm:text-2xl ${
                item.cor === "vermelho"
                  ? "text-rose-700"
                  : item.cor === "verde"
                    ? "text-emerald-700"
                    : "text-tinta"
              }`}
            >
              {item.valor}
            </p>
            {item.nota && <p className="mt-1 text-[11px] leading-snug text-tinta-suave">{item.nota}</p>}
          </article>
        ))}
      </section>

      <section className={painel + " grid gap-3"} aria-label="Cobrança dos serviços pontuais">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <TituloSecao icone={Receipt} titulo="Cobrança dos serviços pontuais" descricao="Serviços do recorte. O saldo considera pagamentos e estornos até a competência final." />
          <button type="button" onClick={onCaixa} className="inline-flex items-center gap-1 text-xs font-bold text-marca-forte hover:underline">Abrir caixa pontual <ArrowRight size={14} aria-hidden /></button>
        </div>
        <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {([["Valor acordado", totais.pontual], ["Recebido líquido no período", pagamentosPontuais.recebidoNoPeriodo], ["Saldo no fim do período", pagamentosPontuais.pendente]] as const).map(([rotulo, valor]) => (
            <div key={rotulo} className={"min-w-0 rounded-[var(--cz-raio)] border p-3 " + (rotulo === "Saldo no fim do período" ? "border-marca-borda bg-marca-suave" : "border-hairline bg-fundo")}>
              <dt className="text-xs font-semibold text-tinta-suave">{rotulo}</dt><dd className="mt-1 break-words text-sm font-bold tabular-nums text-tinta">
                {rotulo === "Saldo no fim do período" && pendentes.length ? (
                  <button type="button" aria-label={"Ver lançamentos com saldo pendente de " + dinheiro(valor)} className="inline-flex items-center gap-1 text-marca-forte hover:underline"
                    onClick={() => setDetalhe({ titulo: "Serviços com saldo pendente", itens: pendentes, mostrarSaldo: true })}>
                    {dinheiro(valor)} <ArrowRight size={14} aria-hidden />
                  </button>
                ) : dinheiro(valor)}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <section className={`${painel} grid content-start gap-4`}>
          <TituloSecao
            icone={ChartNoAxesCombined}
            titulo="Evolução por competência"
            descricao="Comparativo mensal entre receita recorrente, receita pontual e custos."
          />
          {linhas.length > 0 ? (
            <>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-tinta-suave">
                <span className={`${styles.legenda} ${styles.recorrente}`}>Faturamento recorrente</span>
                <span className={`${styles.legenda} ${styles.pontual}`}>Faturamento pontual</span>
                <span className={`${styles.legenda} ${styles.custo}`}>Custos</span>
                <span className="tabular-nums sm:ml-auto">Topo da escala: {dinheiro(maiorValor)}</span>
              </div>
              <div className="min-w-0 overflow-x-auto">
                <ul className={styles.grafico} aria-label="Comparação mensal de faturamento e custos">
                  {historico.map(({ competencia, totais: valores }) => {
                    const recorrente = (valores.recorrente / maiorValor) * 102;
                    const pontual = (valores.pontual / maiorValor) * 102;
                    const custo = (valores.custo / maiorValor) * 102;
                    const descricao = `${competenciaBR(competencia)}. Recorrente ${dinheiro(valores.recorrente)}, pontual ${dinheiro(valores.pontual)}, custos ${dinheiro(valores.custo)}, resultado ${dinheiro(valores.resultado)}`;
                    return (
                      <li key={competencia} className={styles.graficoMes}>
                        <svg viewBox="0 0 60 112" role="img" aria-label={descricao}>
                          <title>{descricao}</title>
                          <rect x="7" y={108 - recorrente} width="21" height={recorrente} rx="3" fill="#F26212" />
                          <rect x="7" y={108 - recorrente - pontual} width="21" height={pontual} rx="3" fill="#FDBA8C" />
                          <rect x="33" y={108 - custo} width="19" height={custo} rx="3" fill="#64748B" />
                        </svg>
                        <span className="text-[11px] font-semibold tabular-nums text-tinta-suave">{competenciaBR(competencia)}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </>
          ) : (
            <EstadoVazio
              icone={Receipt}
              titulo={temContratos ? "Sem lançamentos neste período" : "A carteira está pronta para começar"}
              descricao={temContratos ? "Altere o período ou os filtros para consultar outras competências." : "Cadastre seus serviços e vincule o primeiro contrato a uma empresa para acompanhar os resultados."}
            >
              {!temContratos && (
                <button
                  type="button"
                  onClick={temCatalogo ? onContratos : onCatalogo}
                  className="mt-2 inline-flex min-h-10 items-center gap-2 rounded-[var(--cz-raio)] bg-marca px-4 text-xs font-bold text-white transition-colors hover:bg-marca-forte"
                >
                  {temCatalogo ? "Abrir carteira de contratos" : "Ir para o catálogo"} <ArrowRight size={15} aria-hidden />
                </button>
              )}
            </EstadoVazio>
          )}

          <details className="min-w-0 border-t border-hairline pt-3">
            <summary className="cursor-pointer text-xs font-bold text-marca-forte hover:underline">
              Ver tabela detalhada por competência ({historico.length})
            </summary>
            <div className="mt-3">
              <Tabela colunas={["Competência", "Clientes", "Recorrente", "Pontual", "Faturamento", "Custo", "Resultado", "Margem", "Situação"]}>
                {historico.map(({ competencia, fechadoEm, totais: r }) => (
                  <tr key={competencia}>
                    <Celula className="font-semibold tabular-nums">{competenciaBR(competencia)}</Celula>
                    <Celula className="tabular-nums">{r.clientes}</Celula>
                    <Celula className="tabular-nums">{dinheiro(r.recorrente)}</Celula>
                    <Celula className="tabular-nums">{dinheiro(r.pontual)}</Celula>
                    <Celula className="font-semibold tabular-nums">{dinheiro(r.faturamento)}</Celula>
                    <Celula className="tabular-nums text-tinta-suave">{dinheiro(r.custo)}</Celula>
                    <Celula className={`font-semibold tabular-nums ${r.resultado < 0 ? "text-rose-700" : "text-emerald-700"}`}>
                      {dinheiro(r.resultado)}
                    </Celula>
                    <Celula className="tabular-nums">{percent.format(r.margem)}</Celula>
                    <Celula>
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        fechadoEm ? "bg-emerald-50 text-emerald-700" : "bg-marca-suave text-marca-forte"
                      }`}>
                        {fechadoEm ? "Fechada" : "Em apuração"}
                      </span>
                    </Celula>
                  </tr>
                ))}
              </Tabela>
            </div>
          </details>

          <div className="grid grid-cols-2 gap-2.5 border-t border-hairline pt-3">
            <ComposicaoItem icone={Repeat2} rotulo="Receita recorrente" valor={totais.recorrente} participacao={totais.faturamento > 0 ? porcentagemRecorrente : null} />
            <ComposicaoItem icone={Zap} rotulo="Receita pontual" valor={totais.pontual} participacao={totais.faturamento > 0 ? 100 - porcentagemRecorrente : null} />
            {totais.faturamento > 0 && (
              <div className="col-span-2 flex h-2 overflow-hidden rounded-full bg-[#FDBA8C]" aria-hidden>
                <div className="bg-marca" style={{ width: `${porcentagemRecorrente}%` }} />
              </div>
            )}
          </div>
        </section>

        <section className={`${painel} grid content-start gap-3`}>
          <TituloSecao
            icone={BriefcaseBusiness}
            titulo="Carteira de clientes"
            descricao={ultimo && `Posição de ${competenciaBR(ultimo.competencia)} · movimentação no período`}
          />
          <dl className="divide-y divide-hairline">
            {carteira.map((item) => (
              <div key={item.nome} className="flex min-w-0 items-center justify-between gap-3 py-2.5">
                <dt className="flex min-w-0 items-center gap-2.5 text-xs font-semibold text-tinta-suave">
                  <IconeMetrica {...item} />
                  <span className="truncate">{item.nome}</span>
                </dt>
                <dd className="shrink-0 text-sm font-bold tabular-nums text-tinta">{item.valor}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section className="grid min-w-0 gap-3" aria-label="Detalhamento de resultados">
        <div><h2 className="text-sm font-bold text-tinta">Detalhamento de resultados</h2>
          <p className="mt-1 text-xs text-tinta-suave">Faturamento, custos e margem para cada grupo do recorte.</p></div>
        <div className="grid min-w-0 gap-3 lg:grid-cols-2 2xl:grid-cols-4">
          <Demonstrativo titulo="Por grupo" icone={Building2} linhas={linhas} agrupar={(l) => l.grupo || "Sem grupo"} onDetalhar={abrirDetalhe} />
          <Demonstrativo titulo="Por regime tributário" icone={Landmark} linhas={linhas} agrupar={(l) => REGIME_LABEL[l.regime] ?? l.regime} onDetalhar={abrirDetalhe} />
          <Demonstrativo titulo="Por plano" icone={Banknote} linhas={linhas.filter((l) => l.categoria === "PLANO")} agrupar={(l) => l.nome} onDetalhar={abrirDetalhe} />
          <Demonstrativo titulo="Por serviço ou produto" icone={PackageOpen} linhas={linhas.filter((l) => l.categoria !== "PLANO")} agrupar={(l) => l.nome} onDetalhar={abrirDetalhe} />
        </div>
      </section>
      {detalhe && <Modal aberto titulo={detalhe.titulo} largura="2xl" onFechar={() => setDetalhe(null)}>
        <Tabela colunas={["Competência", "Empresa", "Lançamento", "Valor", detalhe.mostrarSaldo ? "Saldo" : "Custo"]}>
          {detalhe.itens.map((item) => <tr key={item.competencia + item.contratoId}>
            <Celula>{competenciaBR(item.competencia)}</Celula><Celula>{item.empresa}</Celula><Celula>{item.nome}</Celula>
            <Celula className="whitespace-nowrap">{dinheiro(item.venda)}</Celula>
            <Celula className="whitespace-nowrap font-semibold">{dinheiro(detalhe.mostrarSaldo ? saldosPontuais.get(item.contratoId) ?? 0 : item.custo)}</Celula>
          </tr>)}
        </Tabela>
      </Modal>}
    </>
  );
}

function ComposicaoItem({ icone: Icone, rotulo, valor, participacao }: {
  icone: LucideIcon; rotulo: string; valor: number; participacao: number | null;
}) {
  return (
    <div className="min-w-0 rounded-[var(--cz-raio)] border border-hairline bg-fundo p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold leading-tight text-tinta-suave">
          <Icone size={14} className="shrink-0 text-marca-forte" aria-hidden />
          {rotulo}
        </p>
        {participacao !== null && (
          <span className="text-[11px] font-bold tabular-nums text-tinta-suave">{participacao.toFixed(0)}%</span>
        )}
      </div>
      <p className="mt-1 break-words text-sm font-bold tabular-nums text-tinta">{dinheiro(valor)}</p>
    </div>
  );
}

function Demonstrativo({ titulo, icone, linhas, agrupar, onDetalhar }: {
  titulo: string; icone: LucideIcon; linhas: LinhaDetalhada[]; agrupar: (l: LinhaMaster) => string;
  onDetalhar: (titulo: string, itens: LinhaDetalhada[]) => void;
}) {
  const grupos = new Map<string, LinhaDetalhada[]>();
  for (const linha of linhas) {
    const chave = agrupar(linha);
    const grupo = grupos.get(chave);
    if (grupo) grupo.push(linha);
    else grupos.set(chave, [linha]);
  }
  const ordenados = Array.from(grupos.entries()).sort(([, a], [, b]) =>
    resumirLinhasMaster(b).faturamento - resumirLinhasMaster(a).faturamento
  );
  return (
    <section className={`${painel} grid content-start gap-3`}>
      <TituloSecao icone={icone} titulo={titulo} />
      {!ordenados.length ? (
        <p className="py-2 text-xs text-tinta-suave">Nenhum lançamento neste recorte.</p>
      ) : (
        <ul className="divide-y divide-hairline rounded-[var(--cz-raio)] border border-hairline">
          {ordenados.map(([nome, itens]) => {
            const r = resumirLinhasMaster(itens);
            return (
              <li key={nome} className="grid gap-2 p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                  <h3 className="min-w-0 break-words text-sm font-semibold">
                    <button type="button" className="inline-flex items-center gap-1 text-left text-marca-forte hover:underline" onClick={() => onDetalhar(nome, itens)}>
                      {nome}<ArrowRight size={13} className="shrink-0" aria-hidden />
                    </button>
                  </h3>
                  <span className="text-sm font-bold tabular-nums text-tinta">{dinheiro(r.faturamento)}</span>
                </div>
                <dl className="grid grid-cols-3 gap-1.5 border-t border-hairline pt-2 text-[11px] tabular-nums">
                  <div><dt className="text-tinta-suave">Custo</dt><dd className="break-words">{dinheiro(r.custo)}</dd></div>
                  <div><dt className="text-tinta-suave">Resultado</dt><dd className={"break-words font-semibold " + (r.resultado < 0 ? "text-rose-700" : "text-emerald-700")}>{dinheiro(r.resultado)}</dd></div>
                  <div><dt className="text-tinta-suave">Margem</dt><dd className="font-semibold">{percent.format(r.margem)}</dd></div>
                </dl>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
