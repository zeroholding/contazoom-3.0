ALTER TABLE "processo_legalizacao"
  ADD COLUMN "tags_alteracao" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD CONSTRAINT "processo_legalizacao_tags_alteracao_check"
    CHECK (
      cardinality("tags_alteracao") = 0 OR (
        "tipo" = 'ALTERACAO_CADASTRAL' AND
        "tags_alteracao" <@ ARRAY[
          'RAZAO_SOCIAL', 'ENDERECO', 'QUADRO_SOCIETARIO',
          'CAPITAL_SOCIAL', 'CNAES', 'DADOS_CONTATO'
        ]::TEXT[]
      )
    );

CREATE INDEX "processo_legalizacao_tags_alteracao_idx"
  ON "processo_legalizacao" USING GIN ("tags_alteracao");
