import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { diaSP } from "@/lib/sku-custo-periodo";
import {
  CATEGORIAS_MASTER, TIPOS_MASTER, ehCompetencia, revisaoDaCompetencia, type LinhaMaster,
} from "./master-competencia";

export class ErroMaster extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

const empresaSelect = { id: true, razaoSocial: true, cnpj: true, regime: true, grupo: true } as const;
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

function uuid(valor: unknown, mensagem: string) {
  const id = texto(valor, mensagem);
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) throw new ErroMaster(mensagem);
  return id;
}

function dataValida(valor: unknown, mensagem: string, realizada = false) {
  if (typeof valor !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(valor) ||
      !ehCompetencia(valor.slice(0, 7)) || (realizada && valor > diaSP(new Date()))) throw new ErroMaster(mensagem);
  const data = new Date(valor + "T00:00:00.000Z");
  if (!Number.isFinite(data.valueOf()) || data.toISOString().slice(0, 10) !== valor) throw new ErroMaster(mensagem);
  return data;
}

function vencimentoOpcional(valor: unknown) {
  return valor == null || valor === "" ? null : dataValida(valor, "Informe um vencimento válido.");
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
      where: { excluidoEm: null, inicio: { lte: meses[meses.length - 1] } },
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
        regime, grupo: empresa.grupo, ofertaId: contrato.ofertaId, nome: revisao.nome, categoria: revisao.categoria,
        tipo: contrato.tipo, inicio: contrato.inicio, fim: revisao.fim, venda: revisao.venda, custo: revisao.custo,
      }];
    });
    return { competencia: mes, fechadoEm: null, linhas };
  });
}

export async function consultarGestaoMaster(meses: string[]) {
  return prisma.$transaction(async (tx) => {
    const [empresas, ofertas, contratos, pontuais, apuracoes] = await Promise.all([
      tx.empresa.findMany({ select: empresaSelect, orderBy: { razaoSocial: "asc" } }),
      tx.masterOferta.findMany({ orderBy: { nome: "asc" } }),
      tx.masterContrato.findMany({
        where: { tipo: "RECORRENTE", excluidoEm: null },
        include: { empresa: { select: empresaSelect }, revisoes: { orderBy: [...revisoes.orderBy] } },
        orderBy: { inicio: "desc" },
      }),
      tx.masterContrato.findMany({
        where: { tipo: "PONTUAL", OR: [{ excluidoEm: null }, { inicio: { in: meses } }, { pagamentos: { some: {} } }] },
        include: {
          empresa: { select: empresaSelect }, revisoes: { orderBy: [...revisoes.orderBy], take: 1 },
          pagamentos: { orderBy: [{ data: "desc" }, { id: "desc" }], select: { id: true, data: true, valor: true, autor: true, estornadoEm: true, estornadoPor: true, motivoEstorno: true } },
        },
        orderBy: [{ inicio: "desc" }, { dataServico: { sort: "desc", nulls: "last" } }, { id: "asc" }],
      }),
      montarApuracoes(tx, meses),
    ]);
    return { empresas, ofertas, contratos, pontuais, apuracoes };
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
      case "contratar":
      case "lancarPontual": {
        const id = uuid(corpo.id, "Identificador do lançamento inválido.");
        const pontual = corpo.acao === "lancarPontual";
        const tipo = pontual ? "PONTUAL" : "RECORRENTE";
        const dataServico = pontual ? dataValida(corpo.dataServico, "Informe uma data válida para o serviço, até hoje.", true) : null;
        const empresaId = texto(corpo.empresaId, "Selecione a empresa.");
        const ofertaId = texto(corpo.ofertaId, "Selecione uma oferta.");
        const vencimento = pontual ? vencimentoOpcional(corpo.vencimento) : null;
        const inicio = dataServico ? dataServico.toISOString().slice(0, 7) : competencia(corpo.inicio);
        const fim = pontual ? inicio : corpo.fim ? competencia(corpo.fim) : null;
        if (fim && fim < inicio) throw new ErroMaster("A competência final deve ser igual ou posterior à inicial.");
        const existente = await tx.masterContrato.findUnique({
          where: { id }, include: { revisoes: { orderBy: { id: "asc" }, take: 1 } },
        });
        if (existente) {
          const inicial = existente.revisoes[0];
          if (!existente.excluidoEm && inicial && existente.tipo === tipo &&
              (existente.dataServico?.getTime() ?? null) === (dataServico?.getTime() ?? null) && existente.empresaId === empresaId && existente.ofertaId === ofertaId &&
              (existente.vencimento?.getTime() ?? null) === (vencimento?.getTime() ?? null) && existente.inicio === inicio && inicial.fim === fim &&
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
        if (oferta.tipo !== tipo) throw new ErroMaster(pontual ? "Selecione uma oferta pontual do catálogo." : "Selecione uma oferta recorrente do catálogo.");
        return tx.masterContrato.create({ data: {
          id, empresaId, ofertaId, inicio, tipo, dataServico, vencimento,
          revisoes: { create: {
            competencia: inicio, fim, nome: oferta.nome, categoria: oferta.categoria, autor, acao: pontual ? "Lançamento pontual" : "Contratação",
            venda: corpo.venda === undefined ? oferta.venda : dinheiro(corpo.venda),
            custo: corpo.custo === undefined ? oferta.custo : dinheiro(corpo.custo),
          } },
        } });
      }
      case "vencimentoPontual": {
        const id = texto(corpo.id, "Informe o serviço pontual.");
        const vencimento = vencimentoOpcional(corpo.vencimento);
        const { count } = await tx.masterContrato.updateMany({ where: { id, tipo: "PONTUAL", excluidoEm: null }, data: { vencimento } });
        if (!count) throw new ErroMaster("Serviço pontual não encontrado.", 404);
        return { id };
      }
      case "estornarPontual": {
        const id = texto(corpo.id, "Informe o pagamento a estornar.");
        const motivoEstorno = texto(corpo.motivo, "Informe o motivo do estorno em até 160 caracteres.");
        const pagamento = await tx.masterPontualPagamento.findUnique({ where: { id } });
        if (!pagamento) throw new ErroMaster("Pagamento não encontrado.", 404);
        if (pagamento.estornadoEm) {
          if (pagamento.motivoEstorno === motivoEstorno && pagamento.estornadoPor === autor) return { id };
          throw new ErroMaster("Este pagamento já foi estornado.", 409);
        }
        await tx.masterPontualPagamento.update({ where: { id }, data: { estornadoEm: new Date(), estornadoPor: autor, motivoEstorno } });
        return { id };
      }
      case "pagarPontual": {
        const id = uuid(corpo.id, "Identificador do pagamento inválido.");
        const contratoId = texto(corpo.contratoId, "Informe o serviço pontual.");
        const data = dataValida(corpo.data, "Informe uma data válida para o pagamento, até hoje.", true);
        const valor = dinheiro(corpo.valor);
        if (!valor) throw new ErroMaster("Informe um valor de pagamento maior que zero.");
        const pontual = await tx.masterContrato.findFirst({
          where: { id: contratoId, tipo: "PONTUAL", excluidoEm: null },
          include: { revisoes: { orderBy: [...revisoes.orderBy], take: 1 }, pagamentos: true },
        });
        if (!pontual?.revisoes[0]) throw new ErroMaster("Serviço pontual não encontrado.", 404);
        const existente = await tx.masterPontualPagamento.findUnique({ where: { id } });
        if (existente) {
          if (existente.contratoId === contratoId && existente.valor === valor && existente.data.getTime() === data.getTime()) return existente;
          throw new ErroMaster("Este pagamento já foi enviado com outros dados.", 409);
        }
        const pago = pontual.pagamentos.reduce((total, pagamento) => total + (pagamento.estornadoEm ? 0 : pagamento.valor), 0);
        if (pago + valor > pontual.revisoes[0].venda) throw new ErroMaster("O pagamento excede o saldo pendente.", 409);
        return tx.masterPontualPagamento.create({ data: { id, contratoId, data, valor, autor } });
      }
      case "excluirContrato":
      case "excluirPontual": {
        const id = texto(corpo.id, "Informe o lançamento a excluir.");
        const tipo = corpo.acao === "excluirContrato" ? "RECORRENTE" : "PONTUAL";
        const item = await tx.masterContrato.findFirst({ where: { id, tipo }, select: { excluidoEm: true } });
        if (!item) throw new ErroMaster("Lançamento não encontrado.", 404);
        if (!item.excluidoEm) await tx.masterContrato.update({ where: { id }, data: { excluidoEm: new Date(), excluidoPor: autor } });
        return { id };
      }
      case "reajustar":
      case "encerrar": {
        const id = texto(corpo.id, "Informe o contrato.");
        const mes = competencia(corpo.competencia);
        await checarCompetenciaEditavel(tx, mes);
        const contrato = await tx.masterContrato.findFirst({
          where: { id, tipo: "RECORRENTE", excluidoEm: null }, include: { revisoes: { orderBy: [...revisoes.orderBy], take: 1 } },
        });
        const anterior = contrato?.revisoes[0];
        if (!contrato || !anterior) throw new ErroMaster("Contrato não encontrado.", 404);
        if (mes < anterior.competencia || (anterior.fim && mes > anterior.fim)) {
          throw new ErroMaster("Escolha uma competência entre a última alteração e o fim do contrato.");
        }
        const encerramento = corpo.acao === "encerrar";
        const fim = encerramento ? mes : corpo.fim ? competencia(corpo.fim) : null;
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
