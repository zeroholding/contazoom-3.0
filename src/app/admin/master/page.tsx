import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { tryVerifySessionToken } from "@/lib/auth";
import { contaMaster, COOKIE_MASTER, sessaoMaster } from "@/lib/master-auth";
import { competenciaAtual } from "@/lib/master-gestao";
import { GestaoMaster, LoginMaster } from "./master.client";

export const metadata: Metadata = {
  title: "Gestão Master | ContaZoom",
  robots: { index: false, follow: false },
};

export default async function MasterPage() {
  const store = await cookies();
  const token = store.get("session")?.value;
  const sessao = await sessaoMaster(token, store.get(COOKIE_MASTER)?.value);
  if (sessao) return <GestaoMaster hoje={competenciaAtual()} />;
  if (!(await tryVerifySessionToken(token))) redirect("/login?redirect=%2Fadmin%2Fmaster");
  if (!(await contaMaster(token))) notFound();
  return <LoginMaster />;
}
