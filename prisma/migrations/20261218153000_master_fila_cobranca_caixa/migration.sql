ALTER TABLE "master_contrato"
  ADD COLUMN "vencimento" DATE,
  ADD CONSTRAINT "master_contrato_vencimento_check" CHECK ("vencimento" IS NULL OR "tipo" = 'PONTUAL');

ALTER TABLE "master_pontual_pagamento"
  ADD COLUMN "estornado_em" TIMESTAMP(3),
  ADD COLUMN "estornado_por" TEXT,
  ADD COLUMN "motivo_estorno" TEXT,
  ADD CONSTRAINT "master_pontual_pagamento_estorno_check"
    CHECK (("estornado_em" IS NULL AND "estornado_por" IS NULL AND "motivo_estorno" IS NULL)
        OR ("estornado_em" IS NOT NULL AND "estornado_por" IS NOT NULL
            AND "motivo_estorno" IS NOT NULL AND length(btrim("motivo_estorno")) > 0));

CREATE INDEX "master_pontual_pagamento_data_idx" ON "master_pontual_pagamento" ("data");
CREATE INDEX "master_pontual_pagamento_estornado_em_idx" ON "master_pontual_pagamento" ("estornado_em");
