import { createHash } from "node:crypto";
import { Prisma } from "@prisma/client";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/api-guard";
import {
  dataEscritorio, EXTENSOES_ANEXO, LIMITE_ANEXO, MAX_ANEXOS, normalizarEscritorio,
  SITUACOES_LANCAMENTO, somarDiasEscritorio, somarMesesEscritorio, TIPOS_CADASTRO, type TipoCadastro,
} from "@/lib/financeiro-escritorio";
import prisma from "@/lib/prisma";
import { diaSP, inicioDoDiaSP } from "@/lib/sku-custo-periodo";

const pendente = { pagoEm: null, canceladoEm: null } as const;
const anexos = { select: { id: true, nome: true }, orderBy: { nome: "asc" } } as const;
const dia = (valor: string) => new Date(valor + "T00:00:00Z");
const texto = (valor: unknown) => typeof valor === "string" ? valor.trim() : "";
const tipoCustoValido = (tipo: string) => tipo === "fixo" || tipo === "variavel";
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const anexosLimite = MAX_ANEXOS * LIMITE_ANEXO;
const limiteCampos = 65_536;

function responder(dados: unknown, status = 200) {
  return NextResponse.json(dados, { status, headers: { "Cache-Control": "private, no-store" } });
}

function erro(mensagem: string, status = 400) {
  return responder({ error: mensagem }, status);
}

async function baixarAnexo(id: string) {
  if (!uuid.test(id)) return erro("Anexo inválido.");
  const anexo = await prisma.escritorioAnexo.findUnique({ where: { id } });
  if (!anexo) return erro("Anexo não encontrado.", 404);
  const nome = encodeURIComponent(anexo.nome).replace(/['()*]/g, (s) => "%" + s.charCodeAt(0).toString(16));
  return new NextResponse(new Uint8Array(anexo.conteudo), { headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": "attachment; filename*=UTF-8''" + nome,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  } });
}

async function consultarPainel(mes: string, hoje: string) {
  if (!dataEscritorio(mes + "-01")) return erro("Informe uma competência válida.");
  const janela = { gte: dia(somarMesesEscritorio(mes, -5) + "-01"), lt: dia(somarMesesEscritorio(mes, 3) + "-01") };
  const movimentos = await prisma.escritorioDespesa.findMany({
    where: { canceladoEm: null, OR: [
      { competencia: janela },
      { vencimento: janela },
      { pagoEm: null, vencimento: { lte: dia(somarDiasEscritorio(hoje, 7)) } },
    ] },
    select: {
      id: true, descricao: true, valorCentavos: true, vencimento: true, competencia: true,
      pagoEm: true, canceladoEm: true, categoria: true, categoriaId: true, tipoCusto: true,
    },
  });
  return responder({ movimentos });
}

export async function GET(req: NextRequest) {
  const sessao = await requireAdmin(req);
  if (sessao instanceof NextResponse) return sessao;
  const hoje = diaSP(new Date());
  const params = req.nextUrl.searchParams;
  const de = params.get("de") ?? hoje.slice(0, 7) + "-01";
  const ate = params.get("ate") ?? hoje;
  try {
    const anexo = params.get("anexo");
    if (anexo !== null) return await baixarAnexo(anexo);
    const mes = params.get("mes");
    if (mes !== null) return await consultarPainel(mes, hoje);

    if (!dataEscritorio(de) || !dataEscritorio(ate) || de > ate || ate > hoje) {
      return erro("Informe um período de extrato válido até hoje.");
    }

    const [contas, historico, cadastros, categorias] = await prisma.$transaction([
      prisma.escritorioDespesa.findMany({ where: pendente, include: { anexos }, orderBy: [{ vencimento: "asc" }, { id: "asc" }] }),
      prisma.escritorioDespesa.findMany({
        where: { OR: [
          { pagoEm: { gte: dia(de), lte: dia(ate) } },
          { canceladoEm: { gte: inicioDoDiaSP(de), lt: inicioDoDiaSP(somarDiasEscritorio(ate, 1)) } },
        ] },
        include: { anexos }, orderBy: { atualizadoEm: "desc" },
      }),
      prisma.escritorioCadastro.findMany({ orderBy: { nome: "asc" }, select: {
        id: true, tipo: true, nome: true, documento: true, tipoCusto: true, ativo: true, categoriaId: true,
        _count: { select: { fornecedores: true } },
      } }),
      prisma.escritorioDespesa.findMany({ distinct: ["categoria"], select: { categoria: true }, orderBy: { categoria: "asc" } }),
    ], { isolationLevel: "RepeatableRead" });
    return responder({
      hoje, de, ate, contas, historico, categorias: categorias.map((item) => item.categoria),
      cadastros: cadastros.map(({ _count, ...item }) => ({ ...item, lancamentos: _count.fornecedores })),
    });
  } catch {
    return erro("Não foi possível consultar o financeiro do escritório.", 500);
  }
}

type Corpo = Record<string, unknown>;

async function salvarCadastro(corpo: Corpo) {
  const id = texto(corpo.id);
  const tipo = texto(corpo.tipo) as TipoCadastro;
  const nome = texto(corpo.nome).replace(/\s+/g, " ");
  const documento = texto(corpo.documento).replace(/[.\s/-]/g, "");
  const tipoCusto = texto(corpo.tipoCusto);
  const categoriaId = tipo === "subcategoria" ? texto(corpo.categoriaId) : null;

  if (!TIPOS_CADASTRO.includes(tipo) || !nome || nome.length > (tipo === "fornecedor" ? 120 : 80) ||
      (tipo === "fornecedor" && documento && !/^(?:\d{11}|[A-Z0-9]{12}\d{2})$/i.test(documento)) ||
      (tipo === "categoria" && !tipoCustoValido(tipoCusto)) ||
      (tipo === "subcategoria" && !categoriaId)) {
    return erro("Confira os campos do cadastro.");
  }

  if (categoriaId && !await prisma.escritorioCadastro.findFirst({ where: { id: categoriaId, tipo: "categoria" }, select: { id: true } })) {
    return erro("Selecione uma categoria válida.");
  }
  const chave = (categoriaId ? categoriaId + ":" : "") + normalizarEscritorio(nome);
  const data = {
    tipo, nome, chave, categoriaId, documento: tipo === "fornecedor" ? documento.toUpperCase() || null : null,
    tipoCusto: tipo === "categoria" ? tipoCusto : null,
  };
  if (id) {
    const { count } = await prisma.escritorioCadastro.updateMany({ where: { id, tipo, categoriaId }, data });
    if (!count) return erro("Cadastro não encontrado.", 404);
    return responder({ id });
  }
  const criado = await prisma.escritorioCadastro.create({ data, select: { id: true, nome: true, tipo: true, documento: true, ativo: true, tipoCusto: true, categoriaId: true } });
  return responder({ ...criado, lancamentos: 0 }, 201);
}

async function lerAnexos(arquivos: File[]) {
  if (arquivos.length > MAX_ANEXOS) return null;
  const entradas = [];
  for (const arquivo of arquivos) {
    const nome = arquivo.name.split(/[/\\]/).pop()?.replace(/[\u0000-\u001f\u007f]/g, "").trim() ?? "";
    if (!nome || nome.length > 200 || !EXTENSOES_ANEXO.some((ext) => nome.toLowerCase().endsWith(ext)) ||
        !arquivo.size || arquivo.size > LIMITE_ANEXO) return null;
    entradas.push({ nome, conteudo: new Uint8Array(await arquivo.arrayBuffer()) });
  }
  return entradas;
}

async function salvarDespesa(tx: Prisma.TransactionClient, corpo: Corpo, arquivos: File[], email: string, hoje: string) {
  const id = texto(corpo.id);
  const nova = corpo.acao === "nova";
  const descricao = texto(corpo.descricao);
  const observacao = texto(corpo.observacao);
  const referencia = texto(corpo.referencia);
  const competencia = texto(corpo.competencia);
  const tipoCusto = texto(corpo.tipoCusto);
  const { vencimento, valorCentavos } = corpo;
  const situacao = texto(corpo.situacao);
  const pagoEm = nova && situacao === "paga" ? texto(corpo.pagoEm) : "";
  if (!descricao || descricao.length > 160 || observacao.length > 500 || referencia.length > 120 ||
      ((nova || competencia) && !dataEscritorio(competencia + "-01")) ||
      ((nova || tipoCusto) && !tipoCustoValido(tipoCusto)) ||
      !dataEscritorio(vencimento) || typeof valorCentavos !== "number" || !Number.isInteger(valorCentavos) ||
      valorCentavos <= 0 || valorCentavos > 2_000_000_000 ||
      (nova && (!SITUACOES_LANCAMENTO.some((opcao) => opcao === situacao) ||
        (situacao === "futura" && vencimento < hoje) ||
        (situacao === "paga" && (!dataEscritorio(pagoEm) || pagoEm > hoje))))) {
    return erro("Confira a classificação, o valor e as datas do lançamento.");
  }

  const entradas = await lerAnexos(arquivos);
  if (!entradas) return erro("Anexe até 3 arquivos PDF, imagens ou XML, de até 5 MB cada.");
  const hash = createHash("sha256").update(JSON.stringify({
    descricao, observacao, referencia, competencia, tipoCusto, vencimento, valorCentavos, situacao, pagoEm,
    fornecedorId: texto(corpo.fornecedorId), categoriaId: texto(corpo.categoriaId), subcategoriaId: texto(corpo.subcategoriaId),
    formaPagamentoId: texto(corpo.formaPagamentoId), contaSaidaId: texto(corpo.contaSaidaId), recorrente: corpo.recorrente === true,
    anexos: entradas.map(({ nome, conteudo }) => [nome, createHash("sha256").update(conteudo).digest("hex")]),
  })).digest("hex");
  const anterior = await tx.escritorioDespesa.findUnique({ where: { id }, include: { _count: { select: { anexos: true } } } });
  if (nova && anterior) {
    return anterior.criadoPor === email && anterior.chaveEnvio === hash
      ? responder({ id }) : erro("Este lançamento já foi enviado com outros dados.", 409);
  }
  if (!nova && (!anterior || anterior.pagoEm || anterior.canceladoEm)) return erro("Somente contas em aberto podem ser editadas.", 409);
  if (!nova && entradas.length + (anterior?._count.anexos ?? 0) > MAX_ANEXOS) return erro("A conta pode ter até 3 anexos.");

  const ids = {
    fornecedor: texto(corpo.fornecedorId), categoria: texto(corpo.categoriaId), subcategoria: texto(corpo.subcategoriaId),
    forma: pagoEm ? texto(corpo.formaPagamentoId) : "", saida: pagoEm ? texto(corpo.contaSaidaId) : "",
  };
  const cadastrados = await tx.escritorioCadastro.findMany({ where: { id: { in: Object.values(ids).filter(Boolean) } } });
  const obter = (tipo: keyof typeof ids, anteriorId?: string | null) => cadastrados.find((c) =>
    c.id === ids[tipo] && c.tipo === tipo && (c.ativo || c.id === anteriorId));
  const fornecedor = obter("fornecedor", anterior?.fornecedorId);
  const categoria = obter("categoria", anterior?.categoriaId);
  const subcategoria = obter("subcategoria", anterior?.subcategoriaId);
  const forma = obter("forma");
  const saida = obter("saida");
  if ((ids.fornecedor && !fornecedor) || ((nova || ids.categoria) && !categoria) ||
      (ids.subcategoria && (!subcategoria || subcategoria.categoriaId !== categoria?.id)) ||
      (ids.forma && !forma) || (ids.saida && !saida)) {
    return erro("Confira se os cadastros selecionados estão disponíveis.");
  }

  const data = {
    descricao, valorCentavos, vencimento: dia(vencimento), observacao: observacao || null, referencia: referencia || null,
    competencia: competencia ? dia(competencia + "-01") : null, tipoCusto: tipoCusto || null, recorrente: corpo.recorrente === true,
    fornecedorId: fornecedor?.id ?? null, fornecedor: fornecedor
      ? (anterior?.fornecedorId === fornecedor.id ? anterior.fornecedor : fornecedor.nome)
      : (!anterior?.fornecedorId && corpo.manterFornecedorLegado === true ? anterior?.fornecedor ?? null : null),
    categoriaId: categoria?.id ?? null, categoria: categoria && anterior?.categoriaId !== categoria.id
      ? categoria.nome : anterior?.categoria ?? categoria?.nome ?? "",
    subcategoriaId: subcategoria?.id ?? null, subcategoria: subcategoria
      ? (anterior?.subcategoriaId === subcategoria.id ? anterior.subcategoria : subcategoria.nome) : null,
  };

  const candidatos = await tx.escritorioDespesa.findMany({
    where: { id: { not: id }, canceladoEm: null, vencimento: data.vencimento, valorCentavos },
    select: { id: true, descricao: true, fornecedor: true, fornecedorId: true, categoria: true, categoriaId: true,
      valorCentavos: true, vencimento: true, pagoEm: true, referencia: true },
    orderBy: { id: "asc" },
  });
  const duplicada = candidatos.find((item) => {
    const mesmaCategoria = (item.categoriaId && item.categoriaId === data.categoriaId) ||
      normalizarEscritorio(item.categoria) === normalizarEscritorio(data.categoria);
    const mesmoFornecedor = (item.fornecedorId && item.fornecedorId === data.fornecedorId) ||
      (item.fornecedor && data.fornecedor && normalizarEscritorio(item.fornecedor) === normalizarEscritorio(data.fornecedor));
    const mesmaDescricao = normalizarEscritorio(item.descricao) === normalizarEscritorio(data.descricao);
    return mesmaCategoria && (mesmoFornecedor || mesmaDescricao);
  });
  if (duplicada && corpo.confirmarDuplicada !== duplicada.id) {
    return responder({ error: "Possível duplicidade.", duplicada }, 409);
  }

  if (nova) {
    await tx.escritorioDespesa.create({ data: {
      ...data, id, chaveEnvio: hash, criadoPor: email, pagoEm: pagoEm ? dia(pagoEm) : null,
      baixadoPor: pagoEm ? email : null, formaPagamentoId: forma?.id, meioPagamento: forma?.nome,
      contaSaidaId: saida?.id, contaSaida: saida?.nome, anexos: { create: entradas },
    } });
    return responder({ id, paga: Boolean(pagoEm) }, 201);
  }
  await tx.escritorioDespesa.update({ where: { id }, data: { ...data, anexos: { create: entradas } } });
  return responder({ id });
}

async function registrarPagamento(corpo: Corpo, id: string, email: string, hoje: string) {
  const { pagoEm } = corpo;
  const formaId = texto(corpo.formaPagamentoId);
  const saidaId = texto(corpo.contaSaidaId);
  if (!dataEscritorio(pagoEm) || pagoEm > hoje || !formaId) {
    return erro("Informe uma data de pagamento até hoje e selecione a forma de pagamento.");
  }
  const data = dia(pagoEm);
  return prisma.$transaction(async (tx) => {
    const anterior = await tx.escritorioDespesa.findUnique({ where: { id } });
    if (anterior?.pagoEm?.getTime() === data.getTime() &&
        anterior.formaPagamentoId === formaId && anterior.contaSaidaId === (saidaId || null)) return responder({ id });
    const registros = await tx.escritorioCadastro.findMany({ where: { id: { in: [formaId, saidaId] }, ativo: true } });
    const forma = registros.find((item) => item.tipo === "forma" && item.id === formaId);
    const saida = registros.find((item) => item.tipo === "saida" && item.id === saidaId);
    if (!forma || (saidaId && !saida)) return erro("Selecione uma forma e uma conta de saída válidas.");
    const { count } = await tx.escritorioDespesa.updateMany({
      where: { id, ...pendente },
      data: { pagoEm: data, formaPagamentoId: forma.id, meioPagamento: forma.nome, contaSaidaId: saida?.id, contaSaida: saida?.nome, baixadoPor: email },
    });
    return count ? responder({ id }) : erro("A conta já foi baixada ou está indisponível.", 409);
  });
}

async function lerEnvio(req: NextRequest) {
  const contentType = req.headers.get("content-type") ?? "";
  const multipart = contentType.startsWith("multipart/form-data");
  const limite = limiteCampos + (multipart ? anexosLimite : 0);
  let tamanho = 0;
  let excedeu = Number(req.headers.get("content-length")) > limite;
  if (excedeu) return { corpo: null, arquivos: [], excedeu };
  const stream = req.body?.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(parte, controller) {
      tamanho += parte.byteLength;
      if (tamanho > limite) {
        excedeu = true;
        controller.error(new Error("Envio acima do limite."));
        return;
      }
      controller.enqueue(parte);
    },
  }));
  const envio = new Response(stream ?? null, { headers: { "Content-Type": contentType } });
  try {
    if (!multipart) return { corpo: await envio.json(), arquivos: [], excedeu };
    const form = await envio.formData();
    const corpo = JSON.parse(texto(form.get("dados")));
    const arquivos = form.getAll("anexos").filter((arquivo): arquivo is File => typeof arquivo !== "string");
    return { corpo, arquivos, excedeu };
  } catch {
    return { corpo: null, arquivos: [], excedeu };
  }
}

export async function POST(req: NextRequest) {
  const sessao = await requireAdmin(req);
  if (sessao instanceof NextResponse) return sessao;
  const { corpo, arquivos, excedeu } = await lerEnvio(req);
  if (excedeu) return erro("O lançamento excede o limite de envio.", 413);
  if (!corpo || typeof corpo !== "object") return erro("Envio inválido.");
  const id = texto(corpo.id);
  const hoje = diaSP(new Date());
  try {
    if (corpo.acao === "cadastro") return await salvarCadastro(corpo);
    if (corpo.acao === "ativarCadastro") {
      if (!id || typeof corpo.ativo !== "boolean") return erro("Cadastro inválido.");
      const { count } = await prisma.escritorioCadastro.updateMany({ where: { id }, data: { ativo: corpo.ativo } });
      return count ? responder({ id }) : erro("Cadastro não encontrado.", 404);
    }
    if (!uuid.test(id)) return erro("Identificador da conta inválido.");
    if (corpo.acao === "nova" || corpo.acao === "editar") {
      for (let tentativa = 0; ; tentativa++) {
        try {
          return await prisma.$transaction((tx) => salvarDespesa(tx, corpo, arquivos, sessao.email, hoje), { isolationLevel: "Serializable" });
        } catch (falha) {
          if (tentativa >= 2 || !(falha instanceof Prisma.PrismaClientKnownRequestError) || !["P2034", "P2002"].includes(falha.code)) throw falha;
        }
      }
    }
    if (corpo.acao === "pagar") return await registrarPagamento(corpo, id, sessao.email, hoje);
    if (corpo.acao === "cancelar") {
      const { count } = await prisma.escritorioDespesa.updateMany({
        where: { id, ...pendente }, data: { canceladoEm: new Date(), canceladoPor: sessao.email },
      });
      if (!count && !(await prisma.escritorioDespesa.findUnique({ where: { id }, select: { canceladoEm: true } }))?.canceladoEm) {
        return erro("Somente contas em aberto podem ser canceladas.", 409);
      }
      return responder({ id });
    }
    return erro("Ação inválida.");
  } catch (falha) {
    if (falha instanceof Prisma.PrismaClientKnownRequestError && falha.code === "P2002") {
      return erro("Já existe um cadastro com esse nome.", 409);
    }
    return erro("Não foi possível salvar no financeiro do escritório.", 500);
  }
}
