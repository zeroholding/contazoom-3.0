export const TAGS_ALTERACAO = {
  RAZAO_SOCIAL: "Nome",
  NOME_FANTASIA: "Nome fantasia",
  CAPITAL_SOCIAL: "Capital social (aumento ou redução)",
  ENDERECO: "Endereço (mesma UF ou outra UF)",
  QUADRO_SOCIETARIO: "Sócios (ingresso, retirada, cessão de quotas, falecimento)",
  CNAES: "Atividades (objeto social, CNAE)",
  ABERTURA_FILIAL: "Abertura de filial",
  ENCERRAMENTO_ALTERACAO_FILIAL: "Encerramento / alteração de filial",
  NATUREZA_JURIDICA: "Natureza jurídica (transformação EI → LTDA, MEI → LTDA)",
  EXCLUSAO_SOCIO: "Exclusão de sócio",
  DADOS_CONTATO: "Telefone / e-mail",
  LIQUIDACAO_BAIXA: "Liquidação / baixa",
  REGULARIZACAO_CNPJ: "Regularização de CNPJ (eCAC / inscrição estadual)",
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
