CREATE TABLE "escritorio_cadastro" (
  "id" TEXT PRIMARY KEY,
  "tipo" TEXT NOT NULL CHECK ("tipo" IN ('fornecedor', 'categoria', 'subcategoria', 'forma', 'saida')),
  "nome" TEXT NOT NULL,
  "chave" TEXT NOT NULL,
  "documento" TEXT,
  "tipo_custo" TEXT CHECK ("tipo_custo" IN ('fixo', 'variavel')),
  "ativo" BOOLEAN NOT NULL DEFAULT true,
  "categoria_id" TEXT REFERENCES "escritorio_cadastro" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CHECK (("tipo" = 'subcategoria') = ("categoria_id" IS NOT NULL)),
  CHECK (("tipo" = 'categoria') = ("tipo_custo" IS NOT NULL))
);

CREATE UNIQUE INDEX "escritorio_cadastro_tipo_chave_key" ON "escritorio_cadastro" ("tipo", "chave");

INSERT INTO "escritorio_cadastro" ("id", "tipo", "nome", "chave", "tipo_custo") VALUES
  ('categoria-aluguel', 'categoria', 'Aluguel e condomínio', 'aluguel e condominio', 'fixo'),
  ('categoria-honorarios', 'categoria', 'Honorários e serviços', 'honorarios e servicos', 'variavel'),
  ('categoria-impostos', 'categoria', 'Impostos e taxas', 'impostos e taxas', 'variavel'),
  ('categoria-marketing', 'categoria', 'Marketing', 'marketing', 'variavel'),
  ('categoria-materiais', 'categoria', 'Materiais e equipamentos', 'materiais e equipamentos', 'variavel'),
  ('categoria-pessoal', 'categoria', 'Pessoal', 'pessoal', 'fixo'),
  ('categoria-servicos', 'categoria', 'Serviços essenciais', 'servicos essenciais', 'fixo'),
  ('categoria-software', 'categoria', 'Software e assinaturas', 'software e assinaturas', 'fixo'),
  ('categoria-outros', 'categoria', 'Outros', 'outros', 'variavel');

INSERT INTO "escritorio_cadastro" ("id", "tipo", "nome", "chave") VALUES
  ('forma-pix', 'forma', 'Pix', 'pix'),
  ('forma-boleto', 'forma', 'Boleto', 'boleto'),
  ('forma-transferencia', 'forma', 'Transferência', 'transferencia'),
  ('forma-cartao', 'forma', 'Cartão', 'cartao'),
  ('forma-debito', 'forma', 'Débito automático', 'debito automatico'),
  ('forma-dinheiro', 'forma', 'Dinheiro', 'dinheiro'),
  ('forma-outro', 'forma', 'Outro', 'outro');

ALTER TABLE "escritorio_despesa"
  ADD COLUMN "competencia" DATE CHECK (EXTRACT(DAY FROM "competencia") = 1),
  ADD COLUMN "fornecedor_id" TEXT REFERENCES "escritorio_cadastro" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "categoria_id" TEXT REFERENCES "escritorio_cadastro" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "subcategoria_id" TEXT REFERENCES "escritorio_cadastro" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "subcategoria" TEXT,
  ADD COLUMN "tipo_custo" TEXT CHECK ("tipo_custo" IN ('fixo', 'variavel')),
  ADD COLUMN "recorrente" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "forma_pagamento_id" TEXT REFERENCES "escritorio_cadastro" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "conta_saida_id" TEXT REFERENCES "escritorio_cadastro" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD COLUMN "conta_saida" TEXT,
  ADD COLUMN "referencia" TEXT,
  ADD COLUMN "chave_envio" TEXT;

UPDATE "escritorio_despesa" AS d SET "categoria_id" = c."id"
FROM "escritorio_cadastro" AS c WHERE c."tipo" = 'categoria' AND LOWER(d."categoria") = LOWER(c."nome");

CREATE INDEX "escritorio_despesa_competencia_idx" ON "escritorio_despesa" ("competencia");
CREATE INDEX "escritorio_despesa_vencimento_valor_centavos_idx" ON "escritorio_despesa" ("vencimento", "valor_centavos");
CREATE INDEX "escritorio_despesa_fornecedor_id_idx" ON "escritorio_despesa" ("fornecedor_id");

CREATE TABLE "escritorio_anexo" (
  "id" TEXT PRIMARY KEY,
  "despesa_id" TEXT NOT NULL REFERENCES "escritorio_despesa" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "nome" TEXT NOT NULL,
  "conteudo" BYTEA NOT NULL
);

CREATE INDEX "escritorio_anexo_despesa_id_idx" ON "escritorio_anexo" ("despesa_id");
