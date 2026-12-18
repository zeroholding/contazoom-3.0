export const TIPOS_MASTER = ["RECORRENTE", "PONTUAL"] as const;
export const CATEGORIAS_MASTER = ["PLANO", "PRODUTO", "SERVICO"] as const;
export const CATEGORIAS_DOCUMENTO = ["Contrato", "Proposta comercial", "Aditivo", "Termo de encerramento", "Outro"] as const;

export type LinhaMaster = {
  contratoId: string;
  empresaId: string;
  empresa: string;
  cnpj: string | null;
  regime: string;
  grupo?: string | null;
  ofertaId: string;
  nome: string;
  categoria: string;
  tipo: string;
  inicio: string;
  fim: string | null;
  venda: number;
  custo: number;
};

export type PagamentoPontual = {
  id: string; data: string; valor: number; autor: string;
  estornadoEm: string | null; estornadoPor: string | null; motivoEstorno: string | null;
};

const calendarioSP = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" });
export const diaEstorno = (instante: string) => calendarioSP.format(new Date(instante));

export function resumirPagamentosPontuais(venda: number, pagamentos: PagamentoPontual[], de?: string, ate?: string) {
  let pago = 0;
  let recebidoNoPeriodo = 0;
  for (const pagamento of pagamentos) {
    const mes = pagamento.data.slice(0, 7);
    if (ate && mes > ate) continue;
    pago += pagamento.valor;
    if (!de || mes >= de) recebidoNoPeriodo += pagamento.valor;
    if (pagamento.estornadoEm) {
      const mesEstorno = diaEstorno(pagamento.estornadoEm).slice(0, 7);
      if (!ate || mesEstorno <= ate) {
        pago -= pagamento.valor;
        if (!de || mesEstorno >= de) recebidoNoPeriodo -= pagamento.valor;
      }
    }
  }
  return { pago, recebidoNoPeriodo, pendente: venda - pago };
}

export function situacaoVencimento(pendente: number, vencimento: string | null, hoje: string): "quitado" | "semVencimento" | "vencido" | "aVencer" {
  if (pendente <= 0) return "quitado";
  if (!vencimento) return "semVencimento";
  return vencimento.slice(0, 10) < hoje ? "vencido" : "aVencer";
}

export function ehCompetencia(valor: unknown): valor is string {
  return typeof valor === "string" && /^(?:19\d{2}|20\d{2}|21\d{2})-(0[1-9]|1[0-2])$/.test(valor);
}

export function competenciasEntre(de: string, ate: string): string[] {
  if (!ehCompetencia(de) || !ehCompetencia(ate) || de > ate) return [];
  const [ano, mes] = de.split("-").map(Number);
  const inicio = new Date(Date.UTC(ano, mes - 1, 1));
  const meses: string[] = [];
  while (meses.length <= 36) {
    const competencia = inicio.toISOString().slice(0, 7);
    if (competencia > ate) return meses;
    meses.push(competencia);
    inicio.setUTCMonth(inicio.getUTCMonth() + 1);
  }
  return [];
}

export function revisaoDaCompetencia<T extends { competencia: string; fim: string | null }>(
  revisoesOrdenadas: T[],
  mes: string,
): T | undefined {
  return revisoesOrdenadas.find((revisao) => revisao.competencia <= mes);
}

export function resumirLinhasMaster(linhas: LinhaMaster[]) {
  let recorrente = 0;
  let pontual = 0;
  let custo = 0;
  for (const linha of linhas) {
    if (linha.tipo === "RECORRENTE") recorrente += linha.venda;
    else pontual += linha.venda;
    custo += linha.custo;
  }
  const faturamento = recorrente + pontual;
  const resultado = faturamento - custo;
  const clientes = new Set(linhas.map((linha) => linha.empresaId)).size;
  return { recorrente, pontual, faturamento, custo, resultado, clientes,
    margem: faturamento ? resultado / faturamento : 0,
    ticket: clientes ? faturamento / clientes : 0 };
}
