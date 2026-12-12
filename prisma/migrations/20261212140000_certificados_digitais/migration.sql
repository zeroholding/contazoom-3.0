CREATE TABLE "certificado_digital" (
  "id" TEXT PRIMARY KEY,
  "empresa_id" TEXT NOT NULL REFERENCES "empresa" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "responsavel_id" TEXT REFERENCES "usuario" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
  "titular" TEXT NOT NULL,
  "documento" TEXT,
  "emissor" TEXT NOT NULL,
  "numero_serie" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "valido_de" TIMESTAMP(3) NOT NULL,
  "valido_ate" TIMESTAMP(3) NOT NULL,
  "nome_arquivo" TEXT NOT NULL,
  "arquivo_cifrado" BYTEA NOT NULL,
  "cadastrado_por" TEXT NOT NULL,
  "cadastrado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "certificado_digital_empresa_id_fingerprint_key" ON "certificado_digital" ("empresa_id", "fingerprint");
CREATE INDEX "certificado_digital_valido_ate_idx" ON "certificado_digital" ("valido_ate");
