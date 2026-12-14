export const CATEGORIAS_ESCRITORIO = [
  "Aluguel e condomínio", "Honorários e serviços", "Impostos e taxas", "Marketing",
  "Materiais e equipamentos", "Pessoal", "Serviços essenciais", "Software e assinaturas", "Outros",
] as const;

export const MEIOS_PAGAMENTO = ["Pix", "Boleto", "Transferência", "Cartão", "Débito automático", "Dinheiro", "Outro"] as const;

export type DespesaEscritorio = {
  id: string; descricao: string; fornecedor: string | null; categoria: string; valorCentavos: number;
  vencimento: string; observacao: string | null; criadoPor: string; pagoEm: string | null;
  meioPagamento: string | null; baixadoPor: string | null; canceladoEm: string | null; canceladoPor: string | null;
};

export function dataEscritorio(valor: unknown): valor is string {
  if (typeof valor !== "string" || !/^20\d{2}-\d{2}-\d{2}$/.test(valor)) return false;
  const data = new Date(`${valor}T00:00:00Z`);
  return Number.isFinite(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}

export function somarDiasEscritorio(valor: string, dias: number) {
  const data = new Date(`${valor}T00:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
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

export function situacaoDespesa(item: DespesaEscritorio, hoje: string) {
  if (item.canceladoEm) return "cancelada";
  if (item.pagoEm) return "paga";
  if (item.vencimento < hoje) return "vencida";
  if (item.vencimento === hoje) return "hoje";
  return "prevista";
}
