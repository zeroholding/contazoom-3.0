import {
  OPCOES_TAGS_ALTERACAO,
  TAGS_ALTERACAO,
  ehTagAnterior,
  lerTagsAlteracao,
  type TagAlteracao,
} from "@/lib/legalizacao-tags";
import Icone from "./Icone";

export function SelecionarTagsAlteracao({
  valor,
  onChange,
  desabilitado,
  filtro = false,
}: {
  valor: TagAlteracao[];
  onChange: (tags: TagAlteracao[]) => void;
  desabilitado?: boolean;
  filtro?: boolean;
}) {
  const opcoes = [...OPCOES_TAGS_ALTERACAO, ...valor.filter(ehTagAnterior)];

  return (
    <fieldset disabled={desabilitado} className="min-w-0">
      <legend className="mb-2 text-sm font-semibold text-gray-700">
        Tags da alteração
      </legend>
      <div className="flex flex-wrap gap-2">
        {opcoes.map((tag) => {
          const ativa = valor.includes(tag);
          return (
            <label key={tag} className="relative min-w-0 max-w-full">
              <input
                type="checkbox"
                checked={ativa}
                onChange={() =>
                  onChange(ativa
                    ? valor.filter((opcao) => opcao !== tag)
                    : lerTagsAlteracao([...valor, tag]) ?? valor)
                }
                className="peer sr-only"
              />
              <span className={`inline-flex min-h-9 max-w-full cursor-pointer items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-sm font-medium peer-focus-visible:ring-2 peer-focus-visible:ring-orange-500 peer-focus-visible:ring-offset-2 peer-disabled:cursor-default peer-disabled:opacity-60 ${
                ativa
                  ? "border-orange-300 bg-orange-100 text-orange-900"
                  : "border-gray-200 bg-white text-gray-700 hover:border-orange-300"
              }`}>
                <Icone nome={ativa ? "CheckCircle2" : "Tag"} aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
                {TAGS_ALTERACAO[tag]}
              </span>
            </label>
          );
        })}
      </div>
      {filtro && (
        <p className="mt-2 text-xs text-gray-500">Mostra processos com pelo menos uma das tags selecionadas.</p>
      )}
    </fieldset>
  );
}

export function SelosTagsAlteracao({ tags }: { tags: TagAlteracao[] }) {
  if (!tags.length) return null;
  return (
    <ul aria-label="Tags da alteração" className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <li key={tag} className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-xl border border-orange-200 bg-orange-50 px-2 py-0.5 text-xs font-medium text-orange-900">
          <Icone nome="Tag" aria-hidden="true" className="h-3 w-3 shrink-0" />
          {TAGS_ALTERACAO[tag]}
        </li>
      ))}
    </ul>
  );
}
