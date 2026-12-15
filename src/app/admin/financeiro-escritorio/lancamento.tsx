"use client";

import { ArrowLeft, CalendarClock, CheckCircle2, CircleAlert, Clock3, FileText, Paperclip, Plus, Tag, UploadCloud, X } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  EXTENSOES_ANEXO, LIMITE_ANEXO, lerValorDespesa, MAX_ANEXOS,
  type CadastroEscritorio, type DespesaEscritorio, type SituacaoLancamento,
} from "@/lib/financeiro-escritorio";
import { EditarCadastro } from "./cadastros";
import {
  botao, BuscarFornecedor, campo, Campo, dataBr, dinheiro, ENDERECO, ErroFinanceiro, Escolha, gravar,
  painel, principal, Titulo, type Duplicada,
} from "./interface";

const situacoes = [
  { id: "futura", rotulo: "Despesa futura", dica: "Acompanhe o próximo vencimento em Contas a pagar.", icone: CalendarClock },
  { id: "antiga", rotulo: "Antiga, ainda em aberto", dica: "Registre uma pendência com sua competência original.", icone: Clock3 },
  { id: "paga", rotulo: "Já paga", dica: "Registre o pagamento diretamente no extrato.", icone: CheckCircle2 },
] as const;
const legenda = "mb-3 flex items-center gap-2 text-sm font-bold";

function Segmento<T extends string>({ nome, valor, opcoes, mudar, dica }: {
  nome: string; valor: T; opcoes: readonly (readonly [T, string])[]; mudar: (valor: T) => void; dica: string;
}) {
  return <fieldset className="grid min-w-0 content-start gap-1.5">
    <legend className="mb-1.5 text-xs font-semibold text-tinta-suave">{nome}</legend>
    <div className="grid grid-cols-2 gap-1 rounded-lg border border-hairline bg-fundo p-1">
      {opcoes.map(([opcao, rotulo]) => <label key={opcao}
        className={`!mb-0 cursor-pointer rounded-md p-1.5 text-center !text-sm !font-semibold focus-within:ring-2 focus-within:ring-marca ${valor === opcao ? "bg-superficie !text-marca-forte shadow-sm" : "text-tinta-suave"}`}>
        <input type="radio" className="sr-only" name={nome} checked={valor === opcao} onChange={() => mudar(opcao)} />{rotulo}
      </label>)}
    </div>
    <p className="text-xs text-tinta-suave">{dica}</p>
  </fieldset>;
}

export default function Lancamento({ item, hoje, cadastros, voltar, atualizar, concluir }: {
  item?: DespesaEscritorio; hoje: string; cadastros: CadastroEscritorio[]; voltar: () => void;
  atualizar: () => void; concluir: (pagoEm: string) => void;
}) {
  const [id] = useState(() => crypto.randomUUID());
  const [situacao, setSituacao] = useState<SituacaoLancamento>("futura");
  const [fornecedor, setFornecedor] = useState(item?.fornecedorId ?? "");
  const [novoFornecedor, setNovoFornecedor] = useState<CadastroEscritorio | null>(null);
  const [cadastrar, setCadastrar] = useState(false);
  const [manterFornecedorLegado, setManterFornecedorLegado] = useState(Boolean(item?.fornecedor && !item.fornecedorId));
  const [categoria, setCategoria] = useState(item?.categoriaId ?? "");
  const [subcategoria, setSubcategoria] = useState(item?.subcategoriaId ?? "");
  const [tipo, setTipo] = useState(item?.tipoCusto ?? "");
  const [recorrente, setRecorrente] = useState(item?.recorrente ?? false);
  const [forma, setForma] = useState("");
  const [saida, setSaida] = useState("");
  const [pagoEm, setPagoEm] = useState(hoje);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [arrastando, setArrastando] = useState(false);
  const [duplicada, setDuplicada] = useState<Duplicada>();
  const [confirmacao, setConfirmacao] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const avisoDuplicado = useRef<HTMLElement>(null);
  useEffect(() => { if (duplicada) avisoDuplicado.current?.focus(); }, [duplicada]);
  const pago = !item && situacao === "paga";
  const opcoes = novoFornecedor && !cadastros.some((c) => c.id === novoFornecedor.id) ? [...cadastros, novoFornecedor] : cadastros;
  const lista = (tipoCadastro: CadastroEscritorio["tipo"], selecionado?: string) =>
    opcoes.filter((c) => c.tipo === tipoCadastro && (c.ativo || c.id === selecionado));
  const podeAnexar = arquivos.length + (item?.anexos.length ?? 0) < MAX_ANEXOS;

  function adicionarArquivos(selecionados: FileList | null) {
    if (!selecionados?.length || salvando) return;
    const novos = Array.from(selecionados).filter((f) =>
      !arquivos.some((a) => a.name === f.name && a.size === f.size && a.lastModified === f.lastModified));
    if (novos.some((f) => !f.size || f.size > LIMITE_ANEXO || !EXTENSOES_ANEXO.some((ext) => f.name.toLowerCase().endsWith(ext)))) {
      setErro("Escolha arquivos PDF, imagens ou XML de até 5 MB."); return;
    }
    if (arquivos.length + novos.length + (item?.anexos.length ?? 0) > MAX_ANEXOS) {
      setErro("Você pode anexar até 3 arquivos por conta."); return;
    }
    setErro("");
    setDuplicada(undefined);
    setArquivos([...arquivos, ...novos]);
  }

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (salvando) return;
    const campos = Object.fromEntries(new FormData(evento.currentTarget));
    const valor = lerValorDespesa(String(campos.valor ?? ""));
    if (valor === null) { setErro("Informe um valor positivo com até duas casas decimais."); return; }
    setSalvando(true);
    setErro("");
    try {
      await gravar({
        acao: item ? "editar" : "nova", id: item?.id ?? id, descricao: campos.descricao, valorCentavos: valor,
        competencia: campos.competencia, vencimento: campos.vencimento, observacao: campos.observacao, referencia: campos.referencia,
        situacao, fornecedorId: fornecedor, manterFornecedorLegado, categoriaId: categoria,
        subcategoriaId: subcategoria, tipoCusto: tipo, recorrente,
        pagoEm: pago ? pagoEm : "", formaPagamentoId: forma, contaSaidaId: saida,
        confirmarDuplicada: confirmacao ? duplicada?.id : undefined,
      }, arquivos);
      concluir(pago ? pagoEm : "");
    } catch (falha) {
      if (falha instanceof ErroFinanceiro && falha.duplicada) { setDuplicada(falha.duplicada); setConfirmacao(false); }
      else setErro((falha as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  function bloco(titulo: string, icone: ReactNode, children: ReactNode) {
    return <section className="grid gap-1 border-t border-hairline pt-5">
      <h2 className={legenda}>{icone}{titulo}</h2>{children}
    </section>;
  }

  return <>
    <Titulo titulo={item ? "Editar conta a pagar" : "Nova conta a pagar"}
      subtitulo={item ? "Atualize os dados da despesa em aberto." : "Registre uma despesa futura, antiga em aberto ou já paga."} icone={item ? FileText : Plus}>
      <button type="button" onClick={voltar} className={botao} disabled={salvando}><ArrowLeft size={16} aria-hidden /> Voltar ao financeiro</button>
    </Titulo>
    <form onSubmit={salvar} className={painel + " p-4 sm:p-6"}>
      <fieldset className="grid gap-5" disabled={salvando} onChange={() => setDuplicada(undefined)}>
        {!item && <fieldset>
          <legend className={legenda}>Situação do lançamento</legend>
          <div className="grid gap-2 md:grid-cols-3">
            {situacoes.map(({ id: opcao, rotulo, dica, icone: Icone }) => <label key={opcao}
              className={`!mb-0 !flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm focus-within:ring-2 focus-within:ring-marca sm:p-4 ${situacao === opcao ? "border-marca-forte bg-marca-suave/50" : "border-hairline-forte hover:bg-fundo"}`}>
              <input type="radio" className="sr-only" name="situacao" checked={situacao === opcao} onChange={() => setSituacao(opcao)} />
              <Icone size={19} className={situacao === opcao ? "shrink-0 text-marca-forte" : "shrink-0 text-tinta-suave"} aria-hidden />
              <span><span className={`block font-bold ${situacao === opcao ? "text-marca-forte" : "text-tinta"}`}>{rotulo}</span><span className="mt-1 block text-xs text-tinta-suave">{dica}</span></span>
            </label>)}
          </div>
        </fieldset>}
        {bloco("Identificação", <FileText size={17} className="text-marca-forte" aria-hidden />, <div className="grid gap-4 md:grid-cols-2">
          <Campo nome="Descrição *"><input name="descricao" required maxLength={160} className={campo} defaultValue={item?.descricao} placeholder="Ex. Internet do escritório" /></Campo>
          <div className="grid content-start gap-2">
            <BuscarFornecedor valor={fornecedor} mudar={setFornecedor} opcoes={lista("fornecedor", item?.fornecedorId ?? undefined)} />
            {!fornecedor && item?.fornecedor && !item.fornecedorId && <label className="!mb-0 !flex items-center gap-2 !text-xs text-tinta-suave">
              <input type="checkbox" checked={manterFornecedorLegado} onChange={(e) => setManterFornecedorLegado(e.target.checked)} /> Manter fornecedor anterior: {item.fornecedor}
            </label>}
            <button type="button" onClick={() => setCadastrar(true)} className="inline-flex w-fit items-center gap-1.5 rounded text-xs font-semibold text-marca-forte hover:underline">
              <Plus size={14} aria-hidden /> Cadastrar fornecedor
            </button>
          </div>
        </div>)}
        {bloco("Classificação", <Tag size={17} className="text-marca-forte" aria-hidden />, <div className="grid gap-4 md:grid-cols-2">
          <Escolha nome="Categoria *" valor={categoria} mudar={(novo) => {
            setCategoria(novo); setSubcategoria(""); setTipo(opcoes.find((c) => c.id === novo)?.tipoCusto ?? "");
          }} opcoes={lista("categoria", item?.categoriaId ?? undefined)}
            vazio={item && !item.categoriaId ? item.categoria + " (cadastro anterior)" : "Selecione a categoria"}
            obrigatorio={!item || Boolean(item.categoriaId)} />
          <Escolha nome="Subcategoria" valor={subcategoria} mudar={setSubcategoria} vazio="Sem subcategoria"
            disabled={!categoria} opcoes={lista("subcategoria", item?.subcategoriaId ?? undefined).filter((c) => c.categoriaId === categoria)} />
          <Segmento nome="Tipo de custo" valor={tipo} opcoes={[["fixo", "Fixo"], ["variavel", "Variável"]]} mudar={setTipo}
            dica="Sugerido pela categoria e ajustável nesta conta." />
          <Segmento nome="Recorrência" valor={recorrente ? "sim" : "nao"} opcoes={[["nao", "Avulsa"], ["sim", "Recorrente"]]}
            mudar={(valor) => setRecorrente(valor === "sim")} dica="Usada na classificação dos lançamentos." />
        </div>)}
        {bloco("Datas e valor", <CalendarClock size={17} className="text-marca-forte" aria-hidden />, <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Campo nome={item && !item.competencia ? "Competência" : "Competência *"} dica="Mês a que a despesa se refere.">
            <input name="competencia" className={campo} type="month" min="2000-01" max="2099-12" required={!item || Boolean(item.competencia)}
              defaultValue={item ? item.competencia?.slice(0, 7) ?? "" : hoje.slice(0, 7)} />
          </Campo>
          <Campo nome="Vencimento *"><input name="vencimento" type="date" required className={campo}
            min={!item && situacao === "futura" ? hoje : "2000-01-01"} max="2099-12-31" defaultValue={item?.vencimento.slice(0, 10) ?? hoje} /></Campo>
          {pago && <Campo nome="Data do pagamento *"><input type="date" required className={campo} min="2000-01-01" max={hoje}
            value={pagoEm} onChange={(e) => setPagoEm(e.target.value)} /></Campo>}
          <Campo nome="Valor (R$) *"><input name="valor" required inputMode="decimal" className={campo}
            defaultValue={item ? (item.valorCentavos / 100).toFixed(2).replace(".", ",") : ""} placeholder="0,00" /></Campo>
          {pago && <>
            <Escolha nome="Forma de pagamento" valor={forma} mudar={setForma} opcoes={lista("forma")} vazio="Não informada" />
            <Escolha nome="Conta de saída" valor={saida} mudar={setSaida} opcoes={lista("saida")} vazio="Não informada" />
          </>}
        </div>)}
        {duplicada && <aside ref={avisoDuplicado} tabIndex={-1} role="alert" className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <CircleAlert className="mt-0.5 shrink-0" size={18} aria-hidden />
          <div><p className="font-bold">Possível duplicidade</p>
            <p className="mt-1">{duplicada.descricao} · {duplicada.categoria}{duplicada.fornecedor ? " · " + duplicada.fornecedor : ""} · {dinheiro(duplicada.valorCentavos)} · venc. {dataBr(duplicada.vencimento)}
              {duplicada.pagoEm ? " · paga em " + dataBr(duplicada.pagoEm) : " · em aberto"}</p>
            <label className="!mb-0 mt-2 !flex items-center gap-2 !text-xs !font-semibold">
              <input type="checkbox" checked={confirmacao} onChange={(e) => { e.stopPropagation(); setConfirmacao(e.target.checked); }} />
              Conferi que este é outro lançamento
            </label></div>
        </aside>}
        {bloco("Referência e anexos", <Paperclip size={17} className="text-marca-forte" aria-hidden />, <div className="grid items-start gap-4 md:grid-cols-2">
          <div className="grid gap-4">
            <Campo nome="Referência (NF, boleto ou contrato)"><input name="referencia" className={campo} maxLength={120} defaultValue={item?.referencia ?? ""} /></Campo>
            <Campo nome="Observação"><textarea name="observacao" className={campo + " py-2"} rows={3} maxLength={500} defaultValue={item?.observacao ?? ""} /></Campo>
          </div>
          <div className="grid gap-2">
            {podeAnexar && <label className={`!mb-0 !grid cursor-pointer justify-items-center gap-1 rounded-xl border border-dashed p-4 text-center text-sm focus-within:ring-2 focus-within:ring-marca ${arrastando ? "border-marca bg-marca-suave" : "border-hairline-forte bg-fundo"}`}
              onDragOver={(e) => { e.preventDefault(); setArrastando(true); }} onDragLeave={() => setArrastando(false)}
              onDrop={(e) => { e.preventDefault(); setArrastando(false); adicionarArquivos(e.dataTransfer.files); }}>
              <UploadCloud size={22} className="text-marca-forte" aria-hidden /><strong>Arraste ou clique para anexar</strong>
              <span className="text-xs text-tinta-suave">PDF, imagens ou XML · até 5 MB por arquivo</span>
              <input aria-label="Anexar documentos" className="sr-only" type="file" multiple accept={EXTENSOES_ANEXO.join(",")}
                onChange={(e) => { adicionarArquivos(e.target.files); e.target.value = ""; }} />
            </label>}
            {(arquivos.length > 0 || Boolean(item?.anexos.length)) && <ul className="grid gap-1 text-xs">
              {item?.anexos.map((a) => <li key={a.id}><a className="inline-flex items-center gap-1.5 break-all font-semibold text-marca-forte hover:underline"
                href={ENDERECO + "?anexo=" + encodeURIComponent(a.id)}><Paperclip size={14} className="shrink-0" aria-hidden />{a.nome}</a></li>)}
              {arquivos.map((a, indice) => <li key={a.name + indice} className="flex items-center justify-between gap-2 rounded-lg bg-fundo px-2 py-1">
                <span className="break-all">{a.name}</span>
                <button type="button" className="shrink-0 rounded p-1" aria-label={"Remover " + a.name}
                  onClick={() => { setDuplicada(undefined); setArquivos(arquivos.filter((_, i) => i !== indice)); }}><X size={15} aria-hidden /></button>
              </li>)}
            </ul>}
          </div>
        </div>)}
        {erro && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{erro}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-4">
          <p className={`flex items-center gap-2 text-sm font-medium ${pago ? "text-emerald-800" : "text-tinta-suave"}`}>
            {pago ? <CheckCircle2 size={17} aria-hidden /> : <Clock3 size={17} aria-hidden />}
            {pago ? "Extrato histórico · pago" + (pagoEm ? " em " + dataBr(pagoEm) : "") : "Contas a pagar · em aberto"}
          </p>
          <div className="flex flex-wrap gap-2"><button type="button" className={botao} onClick={voltar}>Cancelar</button>
            <button type="submit" disabled={Boolean(duplicada && !confirmacao)} className={principal}>
              {salvando ? "Salvando…" : duplicada ? "Salvar mesmo assim" : "Salvar conta"}
            </button></div>
        </div>
      </fieldset>
    </form>
    {cadastrar && <EditarCadastro edicao={{ tipo: "fornecedor" }} fechar={() => setCadastrar(false)} concluir={(novo) => {
      setNovoFornecedor(novo); setFornecedor(novo.id); setDuplicada(undefined); setCadastrar(false); atualizar();
    }} />}
  </>;
}
