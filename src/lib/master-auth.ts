import { createHash, createHmac } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { getAuthSecret, tryVerifySessionToken } from "@/lib/auth";
import prisma from "@/lib/prisma";

export const COOKIE_MASTER = "contazoom_master";
export const DURACAO_MASTER = 30 * 60;
const publico = "contazoom-gestao-master";

function configuracaoMaster() {
  const email = process.env.MASTER_EMAIL?.trim().toLowerCase();
  const hash = process.env.MASTER_PASSWORD_HASH?.trim();
  if (!email || !hash || !/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(hash)) return null;
  return { email, hash };
}

export async function contaMaster(token: string | undefined) {
  const config = configuracaoMaster();
  if (!config || !token) return null;
  const sessao = await tryVerifySessionToken(token);
  if (!sessao || sessao.email?.trim().toLowerCase() !== config.email) return null;

  const usuario = await prisma.user.findUnique({
    where: { id: sessao.sub },
    select: { id: true, email: true },
  });
  if (usuario?.email.trim().toLowerCase() !== config.email) return null;
  return { ...config, id: usuario.id, sessaoId: createHash("sha256").update(token).digest("base64url") };
}

function chaveMaster(hash: string) {
  return createHmac("sha256", getAuthSecret()).update(publico).update(hash).digest();
}

export async function emitirSessaoMaster(conta: NonNullable<Awaited<ReturnType<typeof contaMaster>>>) {
  return new SignJWT({ email: conta.email, sessaoId: conta.sessaoId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(conta.id)
    .setAudience(publico)
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + DURACAO_MASTER)
    .sign(chaveMaster(conta.hash));
}

export async function sessaoMaster(token: string | undefined, tokenMaster: string | undefined) {
  if (!tokenMaster) return null;
  const conta = await contaMaster(token);
  if (!conta) return null;
  try {
    const { payload } = await jwtVerify(tokenMaster, chaveMaster(conta.hash), {
      algorithms: ["HS256"], audience: publico, subject: conta.id,
    });
    return payload.email === conta.email && payload.sessaoId === conta.sessaoId
      ? { id: conta.id, email: conta.email }
      : null;
  } catch {
    return null;
  }
}
