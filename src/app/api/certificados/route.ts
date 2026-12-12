import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { requirePapel, PAPEL, PAPEIS_INTERNOS } from "@/lib/api-guard";
import { cifrarCertificado, ErroCertificado, lerCertificadoPfx, LIMITE_CERTIFICADO } from "@/lib/certificado-pfx";
import prisma from "@/lib/prisma";

const papeis = [PAPEL.ADMIN, PAPEL.CONTABIL];
const campos = {
  id: true, titular: true, documento: true, emissor: true, numeroSerie: true,
  validoDe: true, validoAte: true, nomeArquivo: true, cadastradoEm: true,
  empresa: { select: { id: true, razaoSocial: true } },
  responsavel: { select: { id: true, name: true, email: true } },
} as const;

function responder(dados: unknown, status = 200) {
  return NextResponse.json(dados, { status, headers: { "Cache-Control": "private, no-store" } });
}

function erro(falha: unknown) {
  if (falha instanceof ErroCertificado) return responder({ error: falha.message }, falha.status);
  if (falha instanceof Prisma.PrismaClientKnownRequestError) {
    if (falha.code === "P2002") return responder({ error: "Este certificado já está cadastrado para a empresa." }, 409);
    if (falha.code === "P2025" || falha.code === "P2003") return responder({ error: "O cadastro vinculado está indisponível." }, 404);
  }
  return responder({ error: "Não foi possível concluir a operação com o certificado." }, 500);
}

async function verificarResponsavel(id: string) {
  const usuario = await prisma.user.findFirst({
    where: { id, role: { in: PAPEIS_INTERNOS } }, select: { id: true },
  });
  if (!usuario) throw new ErroCertificado("Selecione um responsável da equipe interna.");
}

async function lerUpload(req: NextRequest) {
  const contentType = req.headers.get("content-type");
  if (!contentType?.startsWith("multipart/form-data;") || !req.body) throw new ErroCertificado("Envie um arquivo de certificado.");
  const reader = req.body.getReader();
  const partes: Buffer[] = [];
  let tamanho = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      tamanho += value.byteLength;
      if (tamanho > LIMITE_CERTIFICADO + 16_384) {
        await reader.cancel();
        throw new ErroCertificado("O certificado deve ter até 1 MB.", 413);
      }
      partes.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }
  return new Response(new Uint8Array(Buffer.concat(partes)), { headers: { "Content-Type": contentType } })
    .formData().catch(() => { throw new ErroCertificado("Não foi possível receber o arquivo."); });
}

export async function GET(req: NextRequest) {
  const sessao = await requirePapel(req, papeis);
  if (sessao instanceof NextResponse) return sessao;
  try {
    const [itens, empresas, responsaveis] = await Promise.all([
      prisma.certificadoDigital.findMany({ select: campos, orderBy: [{ validoAte: "asc" }, { id: "asc" }] }),
      prisma.empresa.findMany({ orderBy: { razaoSocial: "asc" }, select: { id: true, razaoSocial: true, cnpj: true } }),
      prisma.user.findMany({ where: { role: { in: PAPEIS_INTERNOS } }, orderBy: { name: "asc" }, select: { id: true, name: true, email: true } }),
    ]);
    const cofreConfigurado = /^[a-f\d]{64}$/i.test(process.env.CERTIFICADOS_STORAGE_KEY?.trim() ?? "");
    return responder({ itens, empresas, responsaveis, cofreConfigurado, agora: new Date().toISOString() });
  } catch (falha) {
    return erro(falha);
  }
}

export async function POST(req: NextRequest) {
  const sessao = await requirePapel(req, papeis);
  if (sessao instanceof NextResponse) return sessao;
  try {
    const form = await lerUpload(req);
    const arquivo = form.get("arquivo");
    const senha = form.get("senha");
    const empresaId = form.get("empresaId");
    const responsavelId = form.get("responsavelId");
    if (!(arquivo instanceof File) || !/\.(pfx|p12)$/i.test(arquivo.name) || arquivo.name.length > 180 ||
        !arquivo.size || arquivo.size > LIMITE_CERTIFICADO) throw new ErroCertificado("Envie um arquivo .pfx ou .p12 de até 1 MB.");
    if (typeof senha !== "string" || typeof empresaId !== "string" || !empresaId || typeof responsavelId !== "string" || !responsavelId) {
      throw new ErroCertificado("Informe a senha, a empresa e o responsável.");
    }
    await verificarResponsavel(responsavelId);
    if (!(await prisma.empresa.findUnique({ where: { id: empresaId }, select: { id: true } }))) {
      throw new ErroCertificado("Empresa não encontrada.", 404);
    }
    const bytes = Buffer.from(await arquivo.arrayBuffer());
    const id = randomUUID();
    const arquivoCifrado = cifrarCertificado(bytes, id);
    const dados = await lerCertificadoPfx(bytes, senha);
    const certificado = await prisma.certificadoDigital.create({
      data: { ...dados, id, empresaId, responsavelId, cadastradoPor: sessao.email,
        nomeArquivo: arquivo.name.replace(/[/\\\x00-\x1f\x7f]/g, "_"), arquivoCifrado: new Uint8Array(arquivoCifrado) },
      select: campos,
    });
    return responder(certificado, 201);
  } catch (falha) {
    return erro(falha);
  }
}

export async function PATCH(req: NextRequest) {
  const sessao = await requirePapel(req, papeis);
  if (sessao instanceof NextResponse) return sessao;
  try {
    const corpo = await req.json().catch(() => null);
    if (typeof corpo?.id !== "string" || !corpo.id || typeof corpo.responsavelId !== "string" || !corpo.responsavelId) {
      throw new ErroCertificado("Informe o certificado e o novo responsável.");
    }
    await verificarResponsavel(corpo.responsavelId);
    return responder(await prisma.certificadoDigital.update({
      where: { id: corpo.id }, data: { responsavelId: corpo.responsavelId }, select: campos,
    }));
  } catch (falha) {
    return erro(falha);
  }
}
