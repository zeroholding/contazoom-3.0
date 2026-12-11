CREATE TABLE "master_oferta" (
  "id" TEXT PRIMARY KEY,
  "nome" TEXT NOT NULL,
  "categoria" TEXT NOT NULL CHECK ("categoria" IN ('PLANO', 'PRODUTO', 'SERVICO')),
  "tipo" TEXT NOT NULL CHECK ("tipo" IN ('RECORRENTE', 'PONTUAL')),
  "venda" INTEGER NOT NULL CHECK ("venda" >= 0),
  "custo" INTEGER NOT NULL CHECK ("custo" >= 0),
  "ativa" BOOLEAN NOT NULL DEFAULT true
);

CREATE TABLE "master_contrato" (
  "id" TEXT PRIMARY KEY,
  "empresa_id" TEXT NOT NULL REFERENCES "empresa" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "oferta_id" TEXT NOT NULL REFERENCES "master_oferta" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "inicio" VARCHAR(7) NOT NULL,
  "tipo" TEXT NOT NULL CHECK ("tipo" IN ('RECORRENTE', 'PONTUAL'))
);
CREATE INDEX "master_contrato_empresa_id_idx" ON "master_contrato" ("empresa_id");
CREATE INDEX "master_contrato_oferta_id_idx" ON "master_contrato" ("oferta_id");
CREATE INDEX "master_contrato_inicio_idx" ON "master_contrato" ("inicio");

CREATE TABLE "master_contrato_revisao" (
  "id" SERIAL PRIMARY KEY,
  "contrato_id" TEXT NOT NULL REFERENCES "master_contrato" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "competencia" VARCHAR(7) NOT NULL,
  "fim" VARCHAR(7) CHECK ("fim" >= "competencia"),
  "nome" TEXT NOT NULL,
  "categoria" TEXT NOT NULL,
  "venda" INTEGER NOT NULL CHECK ("venda" >= 0),
  "custo" INTEGER NOT NULL CHECK ("custo" >= 0),
  "acao" TEXT NOT NULL,
  "autor" TEXT NOT NULL,
  "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "master_contrato_revisao_contrato_id_competencia_id_idx"
  ON "master_contrato_revisao" ("contrato_id", "competencia", "id");

CREATE TABLE "master_fechamento" (
  "competencia" VARCHAR(7) PRIMARY KEY,
  "linhas" JSONB NOT NULL,
  "autor" TEXT NOT NULL,
  "fechado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "master_documento" (
  "id" TEXT PRIMARY KEY,
  "empresa_id" TEXT NOT NULL REFERENCES "empresa" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "categoria" TEXT NOT NULL,
  "nome" TEXT NOT NULL,
  "tamanho" INTEGER NOT NULL,
  "conteudo" BYTEA NOT NULL,
  "autor" TEXT NOT NULL,
  "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "master_documento_empresa_id_criado_em_idx" ON "master_documento" ("empresa_id", "criado_em");

CREATE TABLE "master_tentativa" (
  "chave" TEXT PRIMARY KEY,
  "total" INTEGER NOT NULL,
  "expira_em" TIMESTAMP(3) NOT NULL
);
