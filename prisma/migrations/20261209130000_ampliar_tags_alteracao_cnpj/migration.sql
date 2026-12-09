ALTER TABLE "processo_legalizacao"
  DROP CONSTRAINT "processo_legalizacao_tags_alteracao_check",
  ADD CONSTRAINT "processo_legalizacao_tags_alteracao_check"
    CHECK (
      cardinality("tags_alteracao") = 0 OR (
        "tipo" = 'ALTERACAO_CADASTRAL' AND
        "tags_alteracao" <@ ARRAY[
          'RAZAO_SOCIAL', 'NOME_FANTASIA', 'CAPITAL_SOCIAL', 'ENDERECO',
          'QUADRO_SOCIETARIO', 'CNAES', 'ABERTURA_FILIAL',
          'ENCERRAMENTO_ALTERACAO_FILIAL', 'NATUREZA_JURIDICA',
          'EXCLUSAO_SOCIO', 'DADOS_CONTATO', 'LIQUIDACAO_BAIXA',
          'REGULARIZACAO_CNPJ'
        ]::TEXT[]
      )
    );
