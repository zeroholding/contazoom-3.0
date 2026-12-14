CREATE TABLE "escritorio_despesa" (
  "id" TEXT PRIMARY KEY,
  "descricao" TEXT NOT NULL,
  "fornecedor" TEXT,
  "categoria" TEXT NOT NULL,
  "valor_centavos" INTEGER NOT NULL CHECK ("valor_centavos" > 0),
  "vencimento" DATE NOT NULL,
  "observacao" TEXT,
  "criado_por" TEXT NOT NULL,
  "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizado_em" TIMESTAMP(3) NOT NULL,
  "pago_em" DATE,
  "meio_pagamento" TEXT,
  "baixado_por" TEXT,
  "cancelado_em" TIMESTAMP(3),
  "cancelado_por" TEXT,
  CHECK ("pago_em" IS NULL OR "cancelado_em" IS NULL)
);

CREATE INDEX "escritorio_despesa_pago_em_cancelado_em_vencimento_idx"
  ON "escritorio_despesa" ("pago_em", "cancelado_em", "vencimento");
CREATE INDEX "escritorio_despesa_cancelado_em_idx" ON "escritorio_despesa" ("cancelado_em");
