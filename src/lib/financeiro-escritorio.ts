export const TIPOS_CADASTRO = ["fornecedor", "categoria", "subcategoria", "forma", "saida"] as const;
export type TipoCadastro = typeof TIPOS_CADASTRO[number];
export type TipoCusto = "fixo" | "variavel";
export type CadastroEscritorio = {
  id: string;
  tipo: TipoCadastro;
  nome: string;
  documento: string | null;
  ativo: boolean;
  tipoCusto: TipoCusto | null;
  categoriaId: string | null;
  lancamentos: number;
};

export const SITUACOES_LANCAMENTO = ["futura", "antiga", "paga"] as const;
export type SituacaoLancamento = typeof SITUACOES_LANCAMENTO[number];
export const EXTENSOES_ANEXO = [".pdf", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".xml"];
export const LIMITE_ANEXO = 5 * 1024 * 1024;
export const MAX_ANEXOS = 3;

export type DespesaEscritorio = {
  id: string; descricao: string; fornecedor: string | null; categoria: string; valorCentavos: number;
  vencimento: string; observacao: string | null; criadoPor: string; pagoEm: string | null;
  meioPagamento: string | null; baixadoPor: string | null; canceladoEm: string | null; canceladoPor: string | null;
  competencia: string | null; tipoCusto: TipoCusto | null; recorrente: boolean; referencia: string | null;
  fornecedorId: string | null; categoriaId: string | null; subcategoriaId: string | null; subcategoria: string | null;
  formaPagamentoId: string | null; contaSaidaId: string | null; contaSaida: string | null;
  anexos: { id: string; nome: string }[];
};

export type MovimentoEscritorio = Pick<DespesaEscritorio, "id" | "descricao" | "valorCentavos" | "vencimento" |
  "competencia" | "pagoEm" | "canceladoEm" | "categoria" | "categoriaId" | "tipoCusto">;

export function normalizarEscritorio(texto: string) {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");
}

export function dataEscritorio(valor: unknown): valor is string {
  if (typeof valor !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(valor)) return false;
  const data = new Date(valor + "T00:00:00Z");
  return Number.isFinite(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}

export function somarDiasEscritorio(valor: string, dias: number) {
  const data = new Date(valor + "T00:00:00Z");
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

export function somarMesesEscritorio(mes: string, acrescimo: number) {
  const data = new Date(mes + "-01T00:00:00Z");
  data.setUTCMonth(data.getUTCMonth() + acrescimo);
  return data.toISOString().slice(0, 7);
}

export function lerValorDespesa(valor: string): number | null {
  const limpo = valor.trim();
  const formatoBrasileiro = /^\d+,\d{1,2}$/.test(limpo) || /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(limpo);
  const padrao = formatoBrasileiro ? limpo.replaceAll(".", "").replace(",", ".") : limpo;
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(padrao)) return null;
  const [reais, centavos = ""] = padrao.split(".");
  const total = Number(reais) * 100 + Number(centavos.padEnd(2, "0"));
  return total > 0 && total <= 2_000_000_000 ? total : null;
}

export function situacaoDespesa(item: MovimentoEscritorio, hoje: string) {
  if (item.canceladoEm) return "cancelada";
  if (item.pagoEm) return "paga";
  const vencimento = item.vencimento.slice(0, 10);
  if (vencimento < hoje) return "vencida";
  if (vencimento === hoje) return "hoje";
  return "prevista";
}
