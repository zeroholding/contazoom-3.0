import type { ContatoEmpresa } from "@/lib/empresa-contato";
import { Entrada } from "./Campos";

export function CamposContatoEmpresa({
  valores,
  editar,
  erroDoCampo,
}: {
  valores: ContatoEmpresa;
  editar: (parcial: Partial<ContatoEmpresa>) => void;
  erroDoCampo: (campo: keyof ContatoEmpresa) => string | null | undefined;
}) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <Entrada
        rotulo="WhatsApp"
        type="tel"
        required
        placeholder="(11) 99999-9999"
        value={valores.whatsapp}
        erro={erroDoCampo("whatsapp")}
        onChange={(evento) => editar({ whatsapp: evento.target.value })}
      />
      <Entrada
        rotulo="E-mail"
        type="email"
        required
        maxLength={254}
        placeholder="contato@empresa.com.br"
        value={valores.emailContato}
        erro={erroDoCampo("emailContato")}
        onChange={(evento) => editar({ emailContato: evento.target.value })}
      />
      <Entrada
        rotulo="Código numérico do cliente"
        inputMode="numeric"
        pattern="[0-9]*"
        ajuda="Somente números, sem o prefixo CC."
        value={valores.codigoCliente}
        erro={erroDoCampo("codigoCliente")}
        onChange={(evento) => editar({ codigoCliente: evento.target.value })}
      />
    </div>
  );
}
