import type { Metadata } from "next";
import ProtectedRoute from "@/components/ProtectedRoute";
import RoleGuard from "@/components/RoleGuard";
import AdminLayoutWrapper from "../AdminLayoutWrapper";
import { PAPEL } from "@/lib/papeis";
import CertificadosView from "./certificados.client";

export const metadata: Metadata = { title: "Certificados Digitais | ContaZoom", robots: { index: false } };

export default function CertificadosPage() {
  return <ProtectedRoute>
    <AdminLayoutWrapper>
      <RoleGuard papeis={[PAPEL.ADMIN, PAPEL.CONTABIL]} area="a gestão de certificados digitais">
        <CertificadosView />
      </RoleGuard>
    </AdminLayoutWrapper>
  </ProtectedRoute>;
}
