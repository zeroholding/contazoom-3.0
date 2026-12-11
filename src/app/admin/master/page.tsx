import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { tryVerifySessionToken } from "@/lib/auth";
import { COOKIE_MASTER, identidadeDiretoria, senhaMasterConfigurada, sessaoMaster } from "@/lib/master-auth";
import { competenciaAtual } from "@/lib/master-gestao";
import { GestaoMaster, LoginMaster } from "./master.client";
import AdminLayoutWrapper from "../AdminLayoutWrapper";

export const metadata: Metadata = {
  title: "Gestão Master | ContaZoom",
  robots: { index: false, follow: false },
};

export default async function MasterPage() {
  const store = await cookies();
  const token = store.get("session")?.value;
  const sessao = await sessaoMaster(token, store.get(COOKIE_MASTER)?.value);
  if (sessao) return <AdminLayoutWrapper><GestaoMaster hoje={competenciaAtual()} /></AdminLayoutWrapper>;
  if (!(await tryVerifySessionToken(token))) redirect("/login?redirect=%2Fadmin%2Fmaster");
  const diretoria = await identidadeDiretoria(token);
  if (!diretoria) notFound();
  return <AdminLayoutWrapper><LoginMaster email={diretoria.email} configurado={Boolean(senhaMasterConfigurada())} /></AdminLayoutWrapper>;
}
