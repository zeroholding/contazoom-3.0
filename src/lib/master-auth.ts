import { createHash, createHmac } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";
import { getAuthSecret, tryVerifySessionToken } from "@/lib/auth";
import prisma from "@/lib/prisma";

export const COOKIE_MASTER = "contazoom_master";
export const DURACAO_MASTER = 30 * 60;
const publico = "contazoom-gestao-master";

export function emailDiretoriaMaster() {
  return (process.env.MASTER_EMAIL?.trim() || process.env.ADMIN_EMAIL?.trim())?.toLowerCase();
}

export function senhaMasterConfigurada() {
  const hash = process.env.MASTER_PASSWORD_HASH?.trim();
  return hash && /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/.test(hash) ? hash : null;
}

export async function identidadeDiretoria(token: string | undefined) {
  const email = emailDiretoriaMaster();
  if (!email || !token) return null;
  const sessao = await tryVerifySessionToken(token);
  if (!sessao || sessao.email?.trim().toLowerCase() !== email) return null;

  const usuario = await prisma.user.findUnique({
    where: { id: sessao.sub },
    select: { id: true, email: true },
  });
  if (usuario?.email.trim().toLowerCase() !== email) return null;
  return { email, id: usuario.id, sessaoId: createHash("sha256").update(token).digest("base64url") };
}

export async function contaMaster(token: string | undefined) {
  const hash = senhaMasterConfigurada();
  if (!hash) return null;
  const identidade = await identidadeDiretoria(token);
  return identidade ? { ...identidade, hash } : null;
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
