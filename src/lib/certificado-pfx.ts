import { execFile } from "node:child_process";
import { createCipheriv, createDecipheriv, randomBytes, X509Certificate } from "node:crypto";
import { mkdtemp, unlink, rmdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const LIMITE_CERTIFICADO = 1024 * 1024;

export function nomeSeguroCertificado(id: string, nomeOriginal: string) {
  const extensao = /\.p12$/i.test(nomeOriginal) ? "p12" : "pfx";
  return `certificado-${id.replace(/[^a-z\d-]/gi, "")}.${extensao}`;
}

export class ErroCertificado extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

function chave() {
  const valor = process.env.CERTIFICADOS_STORAGE_KEY?.trim();
  if (!valor || !/^[a-f\d]{64}$/i.test(valor)) {
    throw new ErroCertificado("O cofre de certificados ainda não foi configurado.", 503);
  }
  return Buffer.from(valor, "hex");
}

export function cifrarCertificado(bytes: Buffer, id: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", chave(), iv);
  cipher.setAAD(Buffer.from(id));
  const conteudo = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([Buffer.from([1]), iv, cipher.getAuthTag(), conteudo]);
}

export function decifrarCertificado(bytes: Uint8Array, id: string) {
  if (bytes[0] !== 1 || bytes.length <= 29) throw new ErroCertificado("O arquivo protegido está indisponível.", 500);
  const decipher = createDecipheriv("aes-256-gcm", chave(), bytes.subarray(1, 13));
  decipher.setAAD(Buffer.from(id));
  decipher.setAuthTag(bytes.subarray(13, 29));
  return Buffer.concat([decipher.update(bytes.subarray(29)), decipher.final()]);
}

type CampoDer = { tag: number; valor: Buffer };

function camposDer(bytes: Buffer): CampoDer[] {
  const campos: CampoDer[] = [];
  for (let pos = 0; pos < bytes.length;) {
    const tag = bytes[pos++];
    let tamanho = bytes[pos++];
    if (tamanho === undefined || (tag & 31) === 31) return [];
    if (tamanho >= 128) {
      const octetos = tamanho - 128;
      if (octetos < 1 || octetos > 4 || pos + octetos > bytes.length) return [];
      tamanho = bytes.readUIntBE(pos, octetos);
      pos += octetos;
    }
    if (tamanho > bytes.length - pos) return [];
    campos.push({ tag, valor: bytes.subarray(pos, pos + tamanho) });
    pos += tamanho;
  }
  return campos;
}

function documentoValido(valor: string | undefined, comprimento: 11 | 14) {
  return valor?.length === comprimento && /^\d+$/.test(valor) && !/^0+$/.test(valor) ? valor : null;
}

function extensaoTitular(x509: X509Certificate) {
  const [certificado] = camposDer(x509.raw);
  const [tbs] = certificado?.tag === 48 ? camposDer(certificado.valor) : [];
  const extensoes = tbs?.tag === 48 ? camposDer(tbs.valor).find((campo) => campo.tag === 0xa3) : undefined;
  const [sequencia] = extensoes ? camposDer(extensoes.valor) : [];
  const nomes = sequencia?.tag === 48 ? camposDer(sequencia.valor).find((extensao) => {
    const [oid] = camposDer(extensao.valor);
    return oid?.tag === 6 && oid.valor.toString("hex") === "551d11";
  }) : undefined;
  const valor = nomes ? camposDer(nomes.valor).find((campo) => campo.tag === 4) : undefined;
  const [alternativos] = valor ? camposDer(valor.valor) : [];
  const campos = alternativos?.tag === 48 ? camposDer(alternativos.valor) : [];

  const atributos = new Map<string, string>();
  for (const campo of campos) {
    if (campo.tag !== 0xa0) continue;
    const [oid, explicito] = camposDer(campo.valor);
    if (oid?.tag !== 6 || explicito?.tag !== 0xa0) continue;
    const [texto] = camposDer(explicito.valor);
    if (texto && [4, 12, 19, 22].includes(texto.tag)) {
      atributos.set(oid.valor.toString("hex"), texto.valor.toString("utf8").trim());
    }
  }
  // OIDs 2.16.76.1.3.{1,3,8} da ICP-Brasil, codificados em DER.
  const cnpj = atributos.get("604c010303");
  const pessoa = atributos.get("604c010301");
  return {
    nomeEmpresarial: atributos.get("604c010308"),
    documento: documentoValido(cnpj, 14) ?? documentoValido(pessoa?.slice(8, 19), 11),
  };
}

function openssl(caminho: string, senha: string, legado: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    const args = ["pkcs12", "-in", caminho, "-passin", "stdin", "-clcerts", "-nokeys"];
    if (legado) args.push("-legacy");
    const processo = execFile(process.env.OPENSSL_BIN || "openssl", args, {
      encoding: "utf8", maxBuffer: 256 * 1024, timeout: 8000, windowsHide: true,
    }, (erro, saida, stderr) => {
      if (!erro) return resolve(saida);
      if (erro.code === "ENOENT") return reject(new ErroCertificado("Leitura de certificados indisponível neste servidor.", 503));
      if (!legado && /unsupported|unknown cipher/i.test(stderr)) return resolve(openssl(caminho, senha, true));
      return reject(new ErroCertificado("O arquivo PKCS#12 ou a senha do certificado é inválido."));
    });
    processo.stdin?.on("error", () => {});
    processo.stdin?.end(senha + "\n", "utf8");
  });
}

export async function lerCertificadoPfx(bytes: Buffer, senha: string) {
  if (!bytes.length || bytes.length > LIMITE_CERTIFICADO) throw new ErroCertificado("Envie um certificado de até 1 MB.");
  if (!senha || Buffer.byteLength(senha) > 512 || /[\r\n\0]/.test(senha)) {
    throw new ErroCertificado("Informe uma senha válida para o certificado.");
  }
  const pasta = await mkdtemp(join(tmpdir(), "cz-certificado-"));
  const caminho = join(pasta, "certificado.pfx");
  let pem: string;
  try {
    await writeFile(caminho, bytes, { mode: 0o600, flag: "wx" });
    pem = await openssl(caminho, senha, false);
  } finally {
    await unlink(caminho).catch((erro: NodeJS.ErrnoException) => { if (erro.code !== "ENOENT") throw erro; });
    await rmdir(pasta);
  }
  const certificados = pem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/g) ?? [];
  if (certificados.length !== 1) throw new ErroCertificado("O arquivo deve conter um único certificado titular.");
  const x509 = new X509Certificate(certificados[0]);
  const atributos = extensaoTitular(x509);
  const { subject, issuer } = x509.toLegacyObject();
  const serieTitular = "serialNumber" in subject && typeof subject.serialNumber === "string" ? subject.serialNumber : undefined;
  const documento = atributos.documento ?? documentoValido(serieTitular, 14) ?? documentoValido(serieTitular, 11);
  const nome = typeof subject.CN === "string" ? subject.CN : subject.CN?.[0];
  return {
    titular: atributos.nomeEmpresarial || nome || x509.subject,
    documento,
    validoDe: new Date(x509.validFrom),
    validoAte: new Date(x509.validTo),
    emissor: (typeof issuer.CN === "string" ? issuer.CN : issuer.CN?.[0]) || x509.issuer,
    numeroSerie: x509.serialNumber,
    fingerprint: x509.fingerprint256,
  };
}
