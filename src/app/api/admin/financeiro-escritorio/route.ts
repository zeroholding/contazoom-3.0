import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-guard";
import { dataEscritorio, MEIOS_PAGAMENTO, somarDiasEscritorio } from "@/lib/financeiro-escritorio";
import prisma from "@/lib/prisma";
import { diaSP, inicioDoDiaSP } from "@/lib/sku-custo-periodo";

const pendente = { pagoEm: null, canceladoEm: null } as const;
const dia = (valor: string) => new Date(`${valor}T00:00:00Z`);

function responder(dados: unknown, status = 200) {
  return NextResponse.json(dados, { status, headers: { "Cache-Control": "private, no-store" } });
}

function erro(mensagem: string, status = 400) {
  return responder({ error: mensagem }, status);
}

export async function GET(req: NextRequest) {
  const sessao = await requireAdmin(req);
  if (sessao instanceof NextResponse) return sessao;
  const hoje = diaSP(new Date());
  const de = req.nextUrl.searchParams.get("de") ?? hoje.slice(0, 7) + "-01";
  const ate = req.nextUrl.searchParams.get("ate") ?? hoje;
  if (!dataEscritorio(de) || !dataEscritorio(ate) || de > ate || ate > hoje) {
    return erro("Informe um período de extrato válido até hoje.");
  }

  try {
    const [contas, historico, categorias] = await prisma.$transaction([
      prisma.escritorioDespesa.findMany({ where: pendente, orderBy: [{ vencimento: "asc" }, { id: "asc" }] }),
      prisma.escritorioDespesa.findMany({
        where: { OR: [
          { pagoEm: { gte: dia(de), lte: dia(ate) } },
          { canceladoEm: { gte: inicioDoDiaSP(de), lt: inicioDoDiaSP(somarDiasEscritorio(ate, 1)) } },
        ] },
        orderBy: { atualizadoEm: "desc" },
      }),
      prisma.escritorioDespesa.findMany({ distinct: ["categoria"], select: { categoria: true }, orderBy: { categoria: "asc" } }),
    ], { isolationLevel: "RepeatableRead" });
    return responder({ hoje, de, ate, contas, historico, categorias: categorias.map((item) => item.categoria) });
  } catch {
    return erro("Não foi possível consultar o financeiro do escritório.", 500);
  }
}

function texto(valor: unknown) {
  return typeof valor === "string" ? valor.trim() : "";
}

export async function POST(req: NextRequest) {
  const sessao = await requireAdmin(req);
  if (sessao instanceof NextResponse) return sessao;
  const corpo = await req.json().catch(() => null);
  if (typeof corpo?.id !== "string" || !/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(corpo.id)) {
    return erro("Identificador da conta inválido.");
  }
  const { id, acao } = corpo;
  try {
    if (acao === "nova" || acao === "editar") {
      const descricao = texto(corpo.descricao);
      const fornecedor = texto(corpo.fornecedor);
      const categoria = texto(corpo.categoria).replace(/\s+/g, " ");
      const observacao = texto(corpo.observacao);
      const { vencimento, valorCentavos } = corpo;
      if (!descricao || descricao.length > 160 || fornecedor.length > 120 || !categoria || categoria.length > 80 || observacao.length > 500 ||
        !dataEscritorio(vencimento) || !Number.isInteger(valorCentavos) || valorCentavos <= 0 || valorCentavos > 2_000_000_000) {
        return erro("Confira a descrição, a categoria, o valor e o vencimento.");
      }

      const grupo = await prisma.escritorioDespesa.findFirst({
        where: { categoria: { equals: categoria, mode: "insensitive" } }, select: { categoria: true },
      });
      const data = { descricao, fornecedor: fornecedor || null, categoria: grupo?.categoria ?? categoria, observacao: observacao || null,
        vencimento: dia(vencimento), valorCentavos };

      if (acao === "nova") {
        const { count } = await prisma.escritorioDespesa.createMany({
          data: { ...data, id, criadoPor: sessao.email }, skipDuplicates: true,
        });
        if (!count) {
          const anterior = await prisma.escritorioDespesa.findUnique({ where: { id } });
          if (anterior?.criadoPor !== sessao.email || anterior.descricao !== data.descricao ||
              anterior.fornecedor !== data.fornecedor || anterior.categoria !== data.categoria ||
              anterior.observacao !== data.observacao || anterior.valorCentavos !== data.valorCentavos ||
              anterior.vencimento.getTime() !== data.vencimento.getTime()) {
            return erro("Este lançamento já foi enviado com outros dados.", 409);
          }
        }
        return responder({ id }, count ? 201 : 200);
      }
      const { count } = await prisma.escritorioDespesa.updateMany({ where: { id, ...pendente }, data });
      return count ? responder({ id }) : erro("Somente contas em aberto podem ser editadas.", 409);
    }

    if (acao === "pagar") {
      const meio = texto(corpo.meioPagamento);
      if (!dataEscritorio(corpo.pagoEm) || corpo.pagoEm > diaSP(new Date()) || !MEIOS_PAGAMENTO.some((opcao) => opcao === meio)) {
        return erro("Informe uma data de pagamento até hoje e selecione o meio de pagamento.");
      }
      const pagoEm = dia(corpo.pagoEm);
      const { count } = await prisma.escritorioDespesa.updateMany({
        where: { id, ...pendente }, data: { pagoEm, meioPagamento: meio, baixadoPor: sessao.email },
      });
      if (!count) {
        const anterior = await prisma.escritorioDespesa.findUnique({ where: { id } });
        if (anterior?.pagoEm?.getTime() !== pagoEm.getTime() || anterior.meioPagamento !== meio) {
          return erro("A conta já foi baixada ou está indisponível.", 409);
        }
      }
      return responder({ id });
    }

    if (acao === "cancelar") {
      const { count } = await prisma.escritorioDespesa.updateMany({
        where: { id, ...pendente }, data: { canceladoEm: new Date(), canceladoPor: sessao.email },
      });
      if (!count && !(await prisma.escritorioDespesa.findUnique({ where: { id }, select: { canceladoEm: true } }))?.canceladoEm) {
        return erro("Somente contas em aberto podem ser canceladas.", 409);
      }
      return responder({ id });
    }
    return erro("Ação inválida.");
  } catch {
    return erro("Não foi possível salvar a conta do escritório.", 500);
  }
}
