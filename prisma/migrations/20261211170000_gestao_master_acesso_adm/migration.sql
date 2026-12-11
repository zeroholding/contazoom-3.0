CREATE TABLE "master_acesso" (
  "user_id" TEXT PRIMARY KEY REFERENCES "usuario" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "concedido_por" TEXT NOT NULL,
  "concedido_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

DROP TABLE "master_tentativa";
