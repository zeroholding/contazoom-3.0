import { NextRequest, NextResponse } from "next/server";
import { COOKIE_MASTER, sessaoMaster } from "@/lib/master-auth";
import { competenciasEntre } from "@/lib/master-competencia";
import { competenciaAtual, consultarGestaoMaster, ErroMaster, executarGestaoMaster } from "@/lib/master-gestao";

function responder(dados: unknown, status = 200) {
  return NextResponse.json(dados, { status, headers: { "Cache-Control": "private, no-store" } });
}

async function acessar(req: NextRequest) {
  return sessaoMaster(req.cookies.get("session")?.value, req.cookies.get(COOKIE_MASTER)?.value);
}

function falha(erro: unknown) {
  if (erro instanceof ErroMaster) return responder({ error: erro.message }, erro.status);
  console.error("[Gestão Master]", erro);
  return responder({ error: "Não foi possível concluir a operação." }, 500);
}

export async function GET(req: NextRequest) {
  try {
    if (!(await acessar(req))) return responder({ error: "Entre novamente na Gestão Master." }, 403);
    const params = req.nextUrl.searchParams;
    const meses = competenciasEntre(params.get("de") ?? competenciaAtual(), params.get("ate") ?? competenciaAtual());
    if (!meses.length) return responder({ error: "Selecione um período de até 36 competências." }, 400);
    return responder(await consultarGestaoMaster(meses));
  } catch (erro) {
    return falha(erro);
  }
}

export async function POST(req: NextRequest) {
  try {
    const sessao = await acessar(req);
    if (!sessao) return responder({ error: "Entre novamente na Gestão Master." }, 403);
    const corpo = await req.json().catch(() => null);
    if (!corpo || typeof corpo !== "object" || Array.isArray(corpo)) return responder({ error: "Dados inválidos." }, 400);
    return responder(await executarGestaoMaster(corpo, sessao.email));
  } catch (erro) {
    return falha(erro);
  }
}
