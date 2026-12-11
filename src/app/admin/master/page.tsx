import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { tryVerifySessionToken } from "@/lib/auth";
import { sessaoMaster } from "@/lib/master-auth";
import { competenciaAtual } from "@/lib/master-gestao";
import { GestaoMaster } from "./master.client";
import AdminLayoutWrapper from "../AdminLayoutWrapper";

export const metadata: Metadata = {
  title: "Gestão Master | ContaZoom",
  robots: { index: false, follow: false },
};

export default async function MasterPage() {
  const store = await cookies();
  const token = store.get("session")?.value;
  if (!(await tryVerifySessionToken(token))) redirect("/login?redirect=%2Fadmin%2Fmaster");
  const sessao = await sessaoMaster(token);
  if (!sessao) notFound();
  return <AdminLayoutWrapper><GestaoMaster hoje={competenciaAtual()} diretoria={sessao.diretoria} /></AdminLayoutWrapper>;
}
