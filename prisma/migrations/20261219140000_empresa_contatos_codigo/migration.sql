ALTER TABLE "empresa"
  ADD COLUMN "whatsapp" TEXT,
  ADD COLUMN "email_contato" TEXT,
  ADD COLUMN "codigo_cliente" TEXT,
  ADD CONSTRAINT "empresa_codigo_cliente_numerico"
    CHECK ("codigo_cliente" IS NULL OR "codigo_cliente" ~ '^[0-9]+$');
