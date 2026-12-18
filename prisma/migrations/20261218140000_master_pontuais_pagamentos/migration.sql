ALTER TABLE "master_contrato"
  ADD COLUMN "data_servico" DATE,
  ADD COLUMN "excluido_em" TIMESTAMP(3),
  ADD COLUMN "excluido_por" TEXT,
  ADD CONSTRAINT "master_contrato_data_servico_check"
    CHECK ("data_servico" IS NULL OR ("tipo" = 'PONTUAL' AND to_char("data_servico", 'YYYY-MM') = "inicio"));

CREATE TABLE "master_pontual_pagamento" (
  "id" TEXT PRIMARY KEY,
  "contrato_id" TEXT NOT NULL REFERENCES "master_contrato" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "data" DATE NOT NULL,
  "valor" INTEGER NOT NULL CHECK ("valor" > 0),
  "autor" TEXT NOT NULL,
  "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "master_pontual_pagamento_contrato_id_data_idx"
  ON "master_pontual_pagamento" ("contrato_id", "data");
