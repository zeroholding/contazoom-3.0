import { NextRequest, NextResponse } from "next/server";
import { sessaoMaster } from "@/lib/master-auth";
import prisma from "@/lib/prisma";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await sessaoMaster(req.cookies.get("session")?.value))) {
    return NextResponse.json({ error: "Acesso restrito à Gestão Master." }, { status: 403 });
  }
  const { id } = await params;
  const documento = await prisma.masterDocumento.findUnique({ where: { id } });
  if (!documento) return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
  const nome = encodeURIComponent(documento.nome).replace(/['()*]/g, (letra) => "%" + letra.charCodeAt(0).toString(16));
  return new Response(new Uint8Array(documento.conteudo), { headers: {
    "Cache-Control": "private, no-store", "Content-Type": "application/octet-stream",
    "Content-Disposition": "attachment; filename*=UTF-8''" + nome,
    "Content-Length": String(documento.tamanho), "X-Content-Type-Options": "nosniff",
  } });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await sessaoMaster(req.cookies.get("session")?.value))) {
    return NextResponse.json({ error: "Acesso restrito à Gestão Master." }, { status: 403 });
  }
  const { id } = await params;
  const removido = await prisma.masterDocumento.deleteMany({ where: { id } });
  if (!removido.count) return NextResponse.json({ error: "Documento não encontrado." }, { status: 404 });
  return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
}
