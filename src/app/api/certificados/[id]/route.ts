import { NextRequest, NextResponse } from "next/server";
import { PAPEL, requirePapel } from "@/lib/api-guard";
import { decifrarCertificado, ErroCertificado } from "@/lib/certificado-pfx";
import prisma from "@/lib/prisma";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const sessao = await requirePapel(req, [PAPEL.ADMIN, PAPEL.CONTABIL]);
  if (sessao instanceof NextResponse) return sessao;
  const { id } = await params;
  try {
    const item = await prisma.certificadoDigital.findUnique({
      where: { id }, select: { nomeArquivo: true, arquivoCifrado: true },
    });
    if (!item) return NextResponse.json({ error: "Certificado não encontrado." }, { status: 404 });
    const bytes = decifrarCertificado(item.arquivoCifrado, id);
    const nome = encodeURIComponent(item.nomeArquivo).replace(/['()*]/g, (letra) => "%" + letra.charCodeAt(0).toString(16));
    return new Response(new Uint8Array(bytes), { headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": "attachment; filename*=UTF-8''" + nome,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch (erro) {
    if (erro instanceof ErroCertificado) return NextResponse.json({ error: erro.message }, { status: erro.status });
    return NextResponse.json({ error: "Não foi possível baixar o certificado." }, { status: 500 });
  }
}
