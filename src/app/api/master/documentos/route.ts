import { NextRequest, NextResponse } from "next/server";
import { COOKIE_MASTER, sessaoMaster } from "@/lib/master-auth";
import { CATEGORIAS_DOCUMENTO } from "@/lib/master-competencia";
import prisma from "@/lib/prisma";

const limite = 10 * 1024 * 1024;
const extensoes = /\.(pdf|docx?|xlsx?|txt|png|jpe?g)$/i;
const selecao = { id: true, nome: true, categoria: true, tamanho: true, autor: true, criadoEm: true } as const;

function responder(dados: unknown, status = 200) {
  return NextResponse.json(dados, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function acessar(req: NextRequest) {
  return sessaoMaster(req.cookies.get("session")?.value, req.cookies.get(COOKIE_MASTER)?.value);
}

export async function GET(req: NextRequest) {
  if (!(await acessar(req))) return responder({ error: "Acesso restrito à Gestão Master." }, 403);
  const empresaId = req.nextUrl.searchParams.get("empresaId");
  if (!empresaId) return responder({ error: "Selecione uma empresa." }, 400);
  return responder(await prisma.masterDocumento.findMany({
    where: { empresaId }, orderBy: { criadoEm: "desc" }, select: selecao,
  }));
}

export async function POST(req: NextRequest) {
  const sessao = await acessar(req);
  if (!sessao) return responder({ error: "Acesso restrito à Gestão Master." }, 403);
  if (Number(req.headers.get("content-length")) > limite + 65_536) {
    return responder({ error: "O arquivo deve ter até 10 MB." }, 413);
  }
  const dados = await req.formData().catch(() => null);
  const arquivo = dados?.get("arquivo");
  const empresaId = dados?.get("empresaId");
  const categoria = dados?.get("categoria");
  if (!(arquivo instanceof File) || !arquivo.size || arquivo.size > limite || arquivo.name.length > 200 || !extensoes.test(arquivo.name)) {
    return responder({ error: "Envie um PDF, documento Office, TXT ou imagem JPG/PNG de até 10 MB." }, 400);
  }
  if (typeof empresaId !== "string" || !empresaId || typeof categoria !== "string" ||
      !CATEGORIAS_DOCUMENTO.some((opcao) => opcao === categoria)) {
    return responder({ error: "Selecione a empresa e o tipo de documento." }, 400);
  }
  if (!(await prisma.empresa.findUnique({ where: { id: empresaId }, select: { id: true } }))) {
    return responder({ error: "Empresa não encontrada." }, 404);
  }
  const documento = await prisma.masterDocumento.create({
    data: { empresaId, categoria, nome: arquivo.name, tamanho: arquivo.size,
      conteudo: new Uint8Array(await arquivo.arrayBuffer()), autor: sessao.email },
    select: selecao,
  });
  return responder(documento, 201);
}
