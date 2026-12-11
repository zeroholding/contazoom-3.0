import { tryVerifySessionToken } from "@/lib/auth";
import { PAPEL } from "@/lib/papeis";
import prisma from "@/lib/prisma";

export function emailDiretoriaMaster() {
  return (process.env.MASTER_EMAIL?.trim() || process.env.ADMIN_EMAIL?.trim())?.toLowerCase();
}

export async function sessaoMaster(token: string | undefined) {
  const sessao = await tryVerifySessionToken(token);
  const emailDiretoria = emailDiretoriaMaster();
  if (!sessao || !emailDiretoria) return null;

  const usuario = await prisma.user.findUnique({
    where: { id: sessao.sub },
    select: { id: true, email: true, role: true, acessoMaster: { select: { userId: true } } },
  });
  if (!usuario) return null;
  const email = usuario.email.trim().toLowerCase();
  if (sessao.email?.trim().toLowerCase() !== email) return null;

  const adminPrincipal = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const diretoria = email === emailDiretoria;
  const administrador = usuario.role === PAPEL.ADMIN;
  const autorizado = diretoria ? administrador || email === adminPrincipal : administrador && usuario.acessoMaster;
  return autorizado ? { id: usuario.id, email, diretoria } : null;
}
