"use client";

import { Archive, Ban, Check, CreditCard, Landmark, Pencil, Plus, RotateCcw, Tag, Users } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Modal } from "@/app/components/views/ui/tarefas/Modal";
import { normalizarEscritorio, type CadastroEscritorio, type TipoCadastro } from "@/lib/financeiro-escritorio";
import { botao, Busca, campo, Campo, contagem, gravar, painel, principal, Titulo } from "./interface";

const secoes = [
  { tipo: "fornecedor", rotulo: "Fornecedores", singular: "fornecedor", novo: "Novo fornecedor", icone: Users },
  { tipo: "categoria", rotulo: "Categorias e subcategorias", singular: "categoria", novo: "Nova categoria", icone: Tag },
  { tipo: "forma", rotulo: "Formas de pagamento", singular: "forma de pagamento", novo: "Nova forma de pagamento", icone: CreditCard },
  { tipo: "saida", rotulo: "Contas de saída", singular: "conta de saída", novo: "Nova conta de saída", icone: Landmark },
] as const;

type Edicao = { tipo: TipoCadastro; item?: CadastroEscritorio; pai?: CadastroEscritorio };

export function EditarCadastro({ edicao, fechar, concluir }: {
  edicao: Edicao; fechar: () => void; concluir: (item: CadastroEscritorio) => void;
}) {
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const { tipo, item, pai } = edicao;
  const secao = secoes.find((s) => s.tipo === tipo);
  const titulo = item ? "Editar " + (secao?.singular ?? "subcategoria") : secao?.novo ?? "Nova subcategoria";

  async function salvar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (salvando) return;
    const campos = new FormData(evento.currentTarget);
    setSalvando(true);
    setErro("");
    try {
      const resultado = await gravar<CadastroEscritorio>({
        acao: "cadastro", id: item?.id, tipo, categoriaId: pai?.id ?? item?.categoriaId,
        ...Object.fromEntries(campos),
      });
      concluir(resultado);
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  return <Modal aberto titulo={titulo} icone="FileText" largura="sm" onFechar={() => { if (!salvando) fechar(); }}
    rodape={<>
      <button type="button" className={botao} onClick={fechar} disabled={salvando}>Voltar</button>
      <button form="cadastro-escritorio" className={principal} disabled={salvando}>{salvando ? "Salvando…" : "Salvar cadastro"}</button>
    </>}>
    <form id="cadastro-escritorio" onSubmit={salvar}>
      <fieldset disabled={salvando} className="grid gap-4">
        {pai && <p className="text-sm text-tinta-suave">Categoria <strong className="text-tinta">{pai.nome}</strong></p>}
        <Campo nome="Nome"><input autoFocus required className={campo} name="nome" maxLength={tipo === "fornecedor" ? 120 : 80} defaultValue={item?.nome} /></Campo>
        {tipo === "fornecedor" && <Campo nome="CPF ou CNPJ (opcional)"><input className={campo} name="documento" maxLength={24} defaultValue={item?.documento ?? ""} /></Campo>}
        {tipo === "categoria" && <Campo nome="Tipo de custo padrão"><select className={campo} name="tipoCusto" defaultValue={item?.tipoCusto ?? "fixo"}>
          <option value="fixo">Fixo</option><option value="variavel">Variável</option>
        </select></Campo>}
        {erro && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{erro}</p>}
      </fieldset>
    </form>
  </Modal>;
}

function Estado({ ativo }: { ativo: boolean }) {
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${ativo ? "bg-emerald-50 text-emerald-800" : "bg-fundo text-tinta-suave"}`}>
    {ativo ? <Check size={12} aria-hidden /> : <Ban size={12} aria-hidden />}{ativo ? "Ativo" : "Inativo"}
  </span>;
}

export default function Cadastros({ dados, atualizar }: { dados: CadastroEscritorio[]; atualizar: () => void }) {
  const [tipo, setTipo] = useState<typeof secoes[number]["tipo"]>("fornecedor");
  const [termo, setTermo] = useState("");
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const [erro, setErro] = useState("");
  const [alterando, setAlterando] = useState("");
  const secao = secoes.find((s) => s.tipo === tipo)!;
  const Icone = secao.icone;
  const filtrados = dados.filter((item) => item.tipo === tipo &&
    normalizarEscritorio([item.nome, item.documento, ...dados.filter((sub) => sub.categoriaId === item.id).map((sub) => sub.nome)].join(" "))
      .includes(normalizarEscritorio(termo)));

  async function alternar(item: CadastroEscritorio) {
    if (alterando) return;
    setAlterando(item.id);
    setErro("");
    try {
      await gravar({ acao: "ativarCadastro", id: item.id, ativo: !item.ativo });
      atualizar();
    } catch (falha) {
      setErro((falha as Error).message);
    } finally {
      setAlterando("");
    }
  }

  function acoes(item: CadastroEscritorio, pai?: CadastroEscritorio) {
    return <div className="flex justify-end gap-1">
      <button type="button" className={botao + " !min-h-8 !px-2"} aria-label={"Editar " + item.nome} title={"Editar " + item.nome}
        onClick={() => setEdicao({ tipo: item.tipo, item, pai })}><Pencil size={15} aria-hidden /></button>
      <button type="button" className={botao + " !min-h-8 !px-2"} disabled={Boolean(alterando)}
        aria-label={(item.ativo ? "Inativar " : "Reativar ") + item.nome} title={(item.ativo ? "Inativar " : "Reativar ") + item.nome}
        onClick={() => void alternar(item)}>{item.ativo ? <Ban size={15} aria-hidden /> : <RotateCcw size={15} aria-hidden />}</button>
    </div>;
  }

  return <>
    <Titulo titulo="Cadastros do financeiro" subtitulo="Gerencie os cadastros usados nos lançamentos e nas baixas." icone={Archive} />
    <nav className={painel + " flex flex-wrap gap-1 p-1.5"} aria-label="Cadastros do financeiro">
      {secoes.map(({ tipo: id, rotulo, icone: Simbolo }) => <button key={id} type="button" aria-pressed={id === tipo}
        className={`inline-flex min-h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold ${id === tipo ? "bg-marca-suave text-marca-forte" : "text-tinta-suave hover:bg-fundo"}`}
        onClick={() => { setTipo(id); setTermo(""); }}>
        <Simbolo size={16} aria-hidden />{rotulo}<span className="rounded-md bg-superficie px-1.5 text-xs tabular-nums">{dados.filter((i) => i.tipo === id).length}</span>
      </button>)}
    </nav>
    <section className={painel}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline p-4 sm:p-5">
        <h2 className="flex items-center gap-2 font-bold"><Icone size={18} className="text-marca-forte" aria-hidden />{secao.rotulo}</h2>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="min-w-36 flex-1"><Busca valor={termo} mudar={setTermo} legenda={"Buscar " + secao.singular} /></div>
          <button type="button" className={principal} onClick={() => setEdicao({ tipo })}><Plus size={16} aria-hidden />{secao.novo}</button>
        </div>
      </div>
      {erro && <p role="alert" className="m-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{erro}</p>}
      {filtrados.length === 0 ? <p className="p-5 text-sm text-tinta-suave">Nenhum cadastro {termo ? "encontrado" : "nesta aba"}.</p> :
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-fundo text-xs text-tinta-suave"><tr>
              <th className="px-4 py-3">Nome</th>
              {tipo === "fornecedor" && <><th className="px-4 py-3">Documento</th><th className="px-4 py-3">Lançamentos</th></>}
              {tipo === "categoria" && <><th className="px-4 py-3">Tipo de custo</th><th className="px-4 py-3">Subcategorias</th></>}
              <th className="px-4 py-3">Status</th><th className="px-4 py-3 text-right">Ações</th>
            </tr></thead>
            <tbody className="divide-y divide-hairline">
              {filtrados.map((item) => <tr key={item.id}>
                <th scope="row" className="px-4 py-3 font-semibold">{item.nome}</th>
                {tipo === "fornecedor" && <>
                  <td className="whitespace-nowrap px-4 py-3 text-tinta-suave">{item.documento ? (item.documento.length === 11 ? "CPF ***.***.***-**" : "CNPJ **.***.***/****-**") : "—"}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-tinta-suave">{contagem(item.lancamentos)}</td>
                </>}
                {tipo === "categoria" && <>
                  <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${item.tipoCusto === "fixo" ? "bg-blue-50 text-blue-800" : "bg-marca-suave text-marca-forte"}`}>{item.tipoCusto === "fixo" ? "Fixo" : "Variável"}</span></td>
                  <td className="min-w-48 px-4 py-3"><ul className="flex flex-wrap items-center gap-1.5">
                    {dados.filter((sub) => sub.categoriaId === item.id).map((sub) => <li key={sub.id} className="flex items-center gap-1 rounded-lg bg-fundo py-1 pl-2 pr-1 text-xs">
                      <span>{sub.nome}{!sub.ativo && " (inativa)"}</span>{acoes(sub, item)}
                    </li>)}
                    <li><button type="button" className={botao + " !min-h-8 !text-xs"} onClick={() => setEdicao({ tipo: "subcategoria", pai: item })}>
                      <Plus size={14} aria-hidden /> Subcategoria</button></li>
                  </ul></td>
                </>}
                <td className="px-4 py-3"><Estado ativo={item.ativo} /></td><td className="px-4 py-3">{acoes(item)}</td>
              </tr>)}
            </tbody>
          </table>
        </div>}
    </section>
    {edicao && <EditarCadastro edicao={edicao} fechar={() => setEdicao(null)} concluir={() => { setEdicao(null); atualizar(); }} />}
  </>;
}
