import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { diaSP } from "@/lib/sku-custo-periodo";
import {
  CATEGORIAS_MASTER, TIPOS_MASTER, ehCompetencia, revisaoDaCompetencia, type LinhaMaster,
} from "./master-competencia";

export class ErroMaster extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

const empresaSelect = { id: true, razaoSocial: true, cnpj: true, regime: true } as const;
const revisoes = { orderBy: [{ competencia: "desc" }, { id: "desc" }] } as const;
type Banco = Prisma.TransactionClient;
type Corpo = Record<string, unknown>;

export function competenciaAtual() {
  return diaSP(new Date()).slice(0, 7);
}

function texto(valor: unknown, mensagem: string) {
  if (typeof valor !== "string" || !valor.trim() || valor.trim().length > 160) throw new ErroMaster(mensagem);
  return valor.trim();
}

function dinheiro(valor: unknown) {
  if (typeof valor !== "number" || !Number.isInteger(valor) || valor < 0 || valor > 2_000_000_000) {
    throw new ErroMaster("Informe valores válidos em reais, com até duas casas decimais.");
  }
  return valor;
}

function competencia(valor: unknown) {
  if (!ehCompetencia(valor)) throw new ErroMaster("Informe uma competência válida.");
  return valor;
}

async function checarCompetenciaEditavel(tx: Banco, mes: string) {
  const ultima = await tx.masterFechamento.findFirst({
    orderBy: { competencia: "desc" }, select: { competencia: true },
  });
  if (ultima && mes <= ultima.competencia) {
    throw new ErroMaster(`Escolha uma competência após ${ultima.competencia}, o último fechamento registrado.`, 409);
  }
}

export async function montarApuracoes(tx: Banco, meses: string[]) {
  const [fechamentos, contratos] = await Promise.all([
    tx.masterFechamento.findMany({ where: { competencia: { in: meses } } }),
    tx.masterContrato.findMany({
      where: { inicio: { lte: meses[meses.length - 1] } },
      include: {
        empresa: { select: { ...empresaSelect, regimeHistorico: { orderBy: { vigenciaInicio: "desc" } } } },
        revisoes: { orderBy: [...revisoes.orderBy] },
      },
    }),
  ]);
  const fechados = new Map(fechamentos.map((fechamento) => [fechamento.competencia, fechamento]));
  return meses.map((mes) => {
    const fechamento = fechados.get(mes);
    if (fechamento) {
      return { competencia: mes, fechadoEm: fechamento.fechadoEm, linhas: fechamento.linhas as unknown as LinhaMaster[] };
    }
    const [ano, numeroMes] = mes.split("-").map(Number);
    const fimMes = new Date(Date.UTC(ano, numeroMes, 0));
    const linhas = contratos.flatMap((contrato): LinhaMaster[] => {
      if (contrato.inicio > mes || (contrato.tipo === "PONTUAL" && contrato.inicio !== mes)) return [];
      const revisao = revisaoDaCompetencia(contrato.revisoes, mes);
      if (!revisao || (revisao.fim && revisao.fim < mes)) return [];
      const empresa = contrato.empresa;
      const regime = empresa.regimeHistorico.find((item) =>
        item.vigenciaInicio <= fimMes && (!item.vigenciaFim || item.vigenciaFim >= fimMes)
      )?.regime ?? empresa.regime;
      return [{
        contratoId: contrato.id, empresaId: empresa.id, empresa: empresa.razaoSocial, cnpj: empresa.cnpj,
        regime, ofertaId: contrato.ofertaId, nome: revisao.nome, categoria: revisao.categoria,
        tipo: contrato.tipo, inicio: contrato.inicio, fim: revisao.fim, venda: revisao.venda, custo: revisao.custo,
      }];
    });
    return { competencia: mes, fechadoEm: null, linhas };
  });
}

export async function consultarGestaoMaster(meses: string[]) {
  return prisma.$transaction(async (tx) => {
    const [empresas, ofertas, contratos, apuracoes] = await Promise.all([
      tx.empresa.findMany({ select: empresaSelect, orderBy: { razaoSocial: "asc" } }),
      tx.masterOferta.findMany({ orderBy: { nome: "asc" } }),
      tx.masterContrato.findMany({
        include: { empresa: { select: empresaSelect }, revisoes: { orderBy: [...revisoes.orderBy] } },
        orderBy: { inicio: "desc" },
      }),
      montarApuracoes(tx, meses),
    ]);
    return { empresas, ofertas, contratos, apuracoes };
  }, { isolationLevel: "RepeatableRead" });
}

export async function executarGestaoMaster(corpo: Corpo, autor: string) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('contazoom-master-gestao'))::text`;

    switch (corpo.acao) {
      case "oferta": {
        const nome = texto(corpo.nome, "Informe o nome da oferta.");
        const categoria = texto(corpo.categoria, "Informe a categoria.");
        const tipo = texto(corpo.tipo, "Informe o tipo.");
        if (!CATEGORIAS_MASTER.some((opcao) => opcao === categoria) || !TIPOS_MASTER.some((opcao) => opcao === tipo) ||
            typeof corpo.ativa !== "boolean") throw new ErroMaster("Categoria, tipo ou situação inválidos.");
        const data = { nome, categoria, tipo, ativa: corpo.ativa, venda: dinheiro(corpo.venda), custo: dinheiro(corpo.custo) };
        if (!corpo.id) return tx.masterOferta.create({ data });
        const id = texto(corpo.id, "Oferta inválida.");
        const item = await tx.masterOferta.findUnique({ where: { id } });
        if (!item) throw new ErroMaster("Oferta não encontrada.", 404);
        return tx.masterOferta.update({ where: { id }, data });
      }
      case "contratar": {
        const id = texto(corpo.id, "Identificador da contratação inválido.");
        if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
          throw new ErroMaster("Identificador da contratação inválido.");
        }
        const empresaId = texto(corpo.empresaId, "Selecione a empresa.");
        const ofertaId = texto(corpo.ofertaId, "Selecione uma oferta.");
        const inicio = competencia(corpo.inicio);
        const existente = await tx.masterContrato.findUnique({
          where: { id }, include: { revisoes: { orderBy: { id: "asc" }, take: 1 } },
        });
        if (existente) {
          const inicial = existente.revisoes[0];
          const fim = existente.tipo === "PONTUAL" ? inicio : corpo.fim || null;
          if (inicial && existente.empresaId === empresaId && existente.ofertaId === ofertaId &&
              existente.inicio === inicio && inicial.fim === fim &&
              (corpo.venda === undefined || inicial.venda === corpo.venda) &&
              (corpo.custo === undefined || inicial.custo === corpo.custo)) return existente;
          throw new ErroMaster("Esta contratação já foi enviada com outros dados.", 409);
        }
        await checarCompetenciaEditavel(tx, inicio);
        const [empresa, oferta] = await Promise.all([
          tx.empresa.findUnique({ where: { id: empresaId }, select: { id: true } }),
          tx.masterOferta.findUnique({ where: { id: ofertaId } }),
        ]);
        if (!empresa || !oferta?.ativa) throw new ErroMaster("Selecione uma empresa e uma oferta ativa.");
        const fim = oferta.tipo === "PONTUAL" ? inicio : corpo.fim ? competencia(corpo.fim) : null;
        if (fim && fim < inicio) throw new ErroMaster("A competência final deve ser igual ou posterior à inicial.");
        return tx.masterContrato.create({ data: {
          id, empresaId, ofertaId, inicio, tipo: oferta.tipo,
          revisoes: { create: {
            competencia: inicio, fim, nome: oferta.nome, categoria: oferta.categoria, autor, acao: "Contratação",
            venda: corpo.venda === undefined ? oferta.venda : dinheiro(corpo.venda),
            custo: corpo.custo === undefined ? oferta.custo : dinheiro(corpo.custo),
          } },
        } });
      }
      case "reajustar":
      case "encerrar": {
        const id = texto(corpo.id, "Informe o contrato.");
        const mes = competencia(corpo.competencia);
        await checarCompetenciaEditavel(tx, mes);
        const contrato = await tx.masterContrato.findUnique({
          where: { id }, include: { revisoes: { orderBy: [...revisoes.orderBy], take: 1 } },
        });
        const anterior = contrato?.revisoes[0];
        if (!contrato || !anterior) throw new ErroMaster("Contrato não encontrado.", 404);
        if (mes < anterior.competencia || (anterior.fim && mes > anterior.fim)) {
          throw new ErroMaster("Escolha uma competência entre a última alteração e o fim do contrato.");
        }
        if (corpo.acao === "encerrar" && contrato.tipo !== "RECORRENTE") throw new ErroMaster("O serviço pontual tem duração de uma competência.");
        const encerramento = corpo.acao === "encerrar";
        const fim = encerramento ? mes
          : contrato.tipo === "PONTUAL" ? contrato.inicio
          : corpo.fim ? competencia(corpo.fim) : null;
        if (fim && fim < mes) throw new ErroMaster("A competência final deve ser igual ou posterior à da alteração.");
        const venda = encerramento ? anterior.venda : dinheiro(corpo.venda);
        const custo = encerramento ? anterior.custo : dinheiro(corpo.custo);
        if (fim === anterior.fim && venda === anterior.venda && custo === anterior.custo) {
          throw new ErroMaster("Nenhuma alteração foi informada.");
        }
        return tx.masterContratoRevisao.create({ data: {
          contratoId: contrato.id, competencia: mes, fim, nome: anterior.nome, categoria: anterior.categoria,
          autor, acao: encerramento ? "Encerramento" : venda !== anterior.venda || custo !== anterior.custo ? "Reajuste" : "Alteração de vigência",
          venda, custo,
        } });
      }
      case "fechar": {
        const mes = competencia(corpo.competencia);
        if (mes > competenciaAtual()) throw new ErroMaster("A competência ainda não começou.");
        const existente = await tx.masterFechamento.findUnique({ where: { competencia: mes } });
        if (existente) return { competencia: mes };
        const [apuracao] = await montarApuracoes(tx, [mes]);
        await tx.masterFechamento.create({ data: {
          competencia: mes, autor, linhas: apuracao.linhas,
        } });
        return { competencia: mes };
      }
      default:
        throw new ErroMaster("Ação inválida.");
    }
  }, { timeout: 30_000 });
}
