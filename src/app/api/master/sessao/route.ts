import { NextRequest, NextResponse } from "next/server";
import { comparePassword } from "@/lib/auth";
import { contaMaster, COOKIE_MASTER, DURACAO_MASTER, emitirSessaoMaster } from "@/lib/master-auth";
import prisma from "@/lib/prisma";

const cookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict",
  path: "/",
} as const;

export async function POST(req: NextRequest) {
  const conta = await contaMaster(req.cookies.get("session")?.value);
  if (!conta) return NextResponse.json({ error: "Acesso reservado à conta da diretoria." }, { status: 403 });

  const corpo = await req.json().catch(() => null);
  if (typeof corpo?.senha !== "string" || !corpo.senha || Buffer.byteLength(corpo.senha, "utf8") > 72) {
    return NextResponse.json({ error: "Informe a senha Master." }, { status: 400 });
  }
  const agora = new Date();
  const expira = new Date(agora.getTime() + 15 * 60_000);
  const tentativas = await prisma.$queryRaw<Array<{ total: number }>>`
    INSERT INTO master_tentativa (chave, total, expira_em) VALUES ('login', 1, ${expira})
    ON CONFLICT (chave) DO UPDATE SET
      total = CASE WHEN master_tentativa.expira_em <= ${agora} THEN 1 ELSE master_tentativa.total + 1 END,
      expira_em = CASE WHEN master_tentativa.expira_em <= ${agora} THEN ${expira} ELSE master_tentativa.expira_em END
    WHERE master_tentativa.expira_em <= ${agora} OR master_tentativa.total < 5
    RETURNING total
  `;
  if (!tentativas.length) {
    return NextResponse.json({ error: "Limite de tentativas atingido. Aguarde até 15 minutos." }, { status: 429 });
  }
  if (!(await comparePassword(corpo.senha, conta.hash))) {
    return NextResponse.json({ error: "Senha Master incorreta." }, { status: 401 });
  }

  const resposta = NextResponse.json({ ok: true });
  resposta.cookies.set(COOKIE_MASTER, await emitirSessaoMaster(conta), { ...cookie, maxAge: DURACAO_MASTER });
  return resposta;
}

export function DELETE() {
  const resposta = NextResponse.json({ ok: true });
  resposta.cookies.set(COOKIE_MASTER, "", { ...cookie, maxAge: 0 });
  return resposta;
}
