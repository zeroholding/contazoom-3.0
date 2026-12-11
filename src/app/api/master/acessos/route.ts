import { NextRequest, NextResponse } from "next/server";
import { emailDiretoriaMaster, sessaoMaster } from "@/lib/master-auth";
import { PAPEL } from "@/lib/papeis";
import prisma from "@/lib/prisma";

const responder = (dados: unknown, status = 200) => NextResponse.json(dados, {
  status, headers: { "Cache-Control": "private, no-store" },
});

export async function GET(req: NextRequest) {
  const sessao = await sessaoMaster(req.cookies.get("session")?.value);
  if (!sessao?.diretoria) return responder({ error: "Somente a diretoria pode gerenciar acessos Master." }, 403);
  const acessos = await prisma.masterAcesso.findMany({
    where: { usuario: { role: PAPEL.ADMIN } }, orderBy: { concedidoEm: "desc" },
    select: { userId: true, concedidoEm: true, usuario: { select: { name: true, email: true } } },
  });
  return responder({ acessos: acessos.filter((acesso) => acesso.userId !== sessao.id) });
}

export async function PATCH(req: NextRequest) {
  const sessao = await sessaoMaster(req.cookies.get("session")?.value);
  if (!sessao?.diretoria) return responder({ error: "Somente a diretoria pode gerenciar acessos Master." }, 403);
  const corpo = await req.json().catch(() => null);
  if (typeof corpo?.userId !== "string" || !corpo.userId || corpo.userId.length > 100 || typeof corpo.ativo !== "boolean") {
    return responder({ error: "Selecione um administrador e uma ação válida." }, 400);
  }
  const { userId, ativo } = corpo as { userId: string; ativo: boolean };
  if (userId === sessao.id) return responder({ error: "A conta principal já tem acesso à Gestão Master." }, 409);

  return prisma.$transaction(async (tx) => {
    const [usuario] = await tx.$queryRaw<Array<{ email: string; role: string }>>`
      SELECT email, role FROM usuario WHERE id = ${userId} FOR UPDATE
    `;
    if (!usuario) return responder({ error: "Usuário não encontrado." }, 404);
    if (usuario.email.trim().toLowerCase() === emailDiretoriaMaster()) {
      return responder({ error: "A conta principal já tem acesso à Gestão Master." }, 409);
    }
    if (ativo) {
      if (usuario.role !== PAPEL.ADMIN) return responder({ error: "Selecione uma conta com perfil Administrador." }, 409);
      await tx.masterAcesso.upsert({
        where: { userId }, update: {}, create: { userId, concedidoPor: sessao.email },
      });
    } else {
      await tx.masterAcesso.deleteMany({ where: { userId } });
    }
    return responder({ ok: true });
  });
}
