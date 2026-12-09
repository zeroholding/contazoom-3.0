export const TAGS_ALTERACAO = {
  RAZAO_SOCIAL: "Razão social",
  ENDERECO: "Endereço",
  QUADRO_SOCIETARIO: "Quadro societário",
  CAPITAL_SOCIAL: "Capital social",
  CNAES: "CNAEs",
  DADOS_CONTATO: "Dados de contato",
} as const;

export type TagAlteracao = keyof typeof TAGS_ALTERACAO;

export const OPCOES_TAGS_ALTERACAO = Object.keys(TAGS_ALTERACAO) as TagAlteracao[];

export function lerTagsAlteracao(valor: unknown): TagAlteracao[] | null {
  if (
    !Array.isArray(valor) ||
    valor.some((tag) => typeof tag !== "string" || !Object.hasOwn(TAGS_ALTERACAO, tag))
  ) {
    return null;
  }

  return OPCOES_TAGS_ALTERACAO.filter((tag) => valor.includes(tag));
}

export function rotulosTagsAlteracao(tags: TagAlteracao[]): string {
  return tags.map((tag) => TAGS_ALTERACAO[tag]).join(", ");
}
