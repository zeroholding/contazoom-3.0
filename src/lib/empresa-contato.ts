import { somenteDigitos, telefoneValido } from "./documento";

export type ContatoEmpresa = {
  whatsapp: string;
  emailContato: string;
  codigoCliente: string;
};

type ResultadoContato =
  | { ok: true; dados: Omit<ContatoEmpresa, "codigoCliente"> & { codigoCliente: string | null } }
  | { ok: false; campo: keyof ContatoEmpresa; erro: string };

export function validarContatoEmpresa(entrada: Record<keyof ContatoEmpresa, unknown>): ResultadoContato {
  const telefone = typeof entrada.whatsapp === "string" ? entrada.whatsapp.trim() : "";
  let whatsapp = somenteDigitos(telefone);
  const temCodigoPais = /^55\d{10,11}$/.test(whatsapp);
  if (temCodigoPais) whatsapp = whatsapp.slice(2);
  if (!/^\+?[\d().\s-]+$/.test(telefone) || (telefone.startsWith("+") && !temCodigoPais) || !telefoneValido(whatsapp)) {
    return { ok: false, campo: "whatsapp", erro: "Informe um WhatsApp válido com DDD." };
  }

  const emailContato = typeof entrada.emailContato === "string" ? entrada.emailContato.trim() : "";
  if (emailContato.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailContato)) {
    return { ok: false, campo: "emailContato", erro: "Informe um e-mail válido." };
  }

  const codigo = entrada.codigoCliente;
  if (codigo != null && (typeof codigo !== "string" || !/^\d*$/.test(codigo.trim()))) {
    return { ok: false, campo: "codigoCliente", erro: "Informe o código apenas com números, sem o prefixo CC." };
  }

  return { ok: true, dados: { whatsapp, emailContato, codigoCliente: codigo?.trim() || null } };
}
