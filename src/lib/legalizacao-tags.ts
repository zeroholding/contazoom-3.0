const TAGS_ATUAIS = {
  RAZAO_SOCIAL: "Nome",
  NOME_FANTASIA: "Nome fantasia",
  CAPITAL_SOCIAL_AUMENTO: "Capital social (aumento)",
  CAPITAL_SOCIAL_REDUCAO: "Capital social (redução)",
  ENDERECO_MESMA_UF: "Endereço (mesma UF)",
  ENDERECO_OUTRA_UF: "Endereço (outra UF)",
  SOCIOS_INGRESSO: "Sócios (ingresso)",
  SOCIOS_RETIRADA: "Sócios (retirada)",
  SOCIOS_CESSAO_QUOTAS: "Sócios (cessão de quotas)",
  SOCIOS_FALECIMENTO: "Sócios (falecimento)",
  ATIVIDADES_OBJETO_SOCIAL: "Atividades (objeto social)",
  ATIVIDADES_CNAE: "Atividades (CNAE)",
  ABERTURA_FILIAL: "Abertura de filial",
  ENCERRAMENTO_ALTERACAO_FILIAL: "Encerramento / alteração de filial",
  NATUREZA_JURIDICA_EI_LTDA: "Natureza jurídica (EI → LTDA)",
  NATUREZA_JURIDICA_MEI_LTDA: "Natureza jurídica (MEI → LTDA)",
  EXCLUSAO_SOCIO: "Exclusão de sócio",
  DADOS_CONTATO: "Telefone / e-mail",
  LIQUIDACAO_BAIXA: "Liquidação / baixa",
  REGULARIZACAO_CNPJ_ECAC: "Regularização de CNPJ (eCAC)",
  REGULARIZACAO_CNPJ_INSCRICAO_ESTADUAL: "Regularização de CNPJ (inscrição estadual)",
} as const;

// Conserva o registro original até o usuário indicar o subtipo correto.
const TAGS_ANTERIORES = {
  CAPITAL_SOCIAL: "Capital social (sem subtipo)",
  ENDERECO: "Endereço (sem subtipo)",
  QUADRO_SOCIETARIO: "Sócios (sem subtipo)",
  CNAES: "Atividades (sem subtipo)",
  NATUREZA_JURIDICA: "Natureza jurídica (sem subtipo)",
  REGULARIZACAO_CNPJ: "Regularização de CNPJ (sem subtipo)",
} as const;

export const TAGS_ALTERACAO = { ...TAGS_ATUAIS, ...TAGS_ANTERIORES };

export type TagAlteracao = keyof typeof TAGS_ALTERACAO;

export const OPCOES_TAGS_ALTERACAO = Object.keys(TAGS_ATUAIS) as TagAlteracao[];

export function ehTagAnterior(tag: TagAlteracao): boolean {
  return Object.hasOwn(TAGS_ANTERIORES, tag);
}

export function lerTagsAlteracao(valor: unknown): TagAlteracao[] | null {
  if (
    !Array.isArray(valor) ||
    valor.some((tag) => typeof tag !== "string" || !Object.hasOwn(TAGS_ALTERACAO, tag))
  ) {
    return null;
  }

  return (Object.keys(TAGS_ALTERACAO) as TagAlteracao[]).filter((tag) => valor.includes(tag));
}

export function rotulosTagsAlteracao(tags: TagAlteracao[]): string {
  return tags.map((tag) => TAGS_ALTERACAO[tag]).join(", ");
}
