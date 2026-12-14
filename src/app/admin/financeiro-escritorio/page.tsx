import type { Metadata } from "next";
import ProtectedRoute from "@/components/ProtectedRoute";
import RoleGuard from "@/components/RoleGuard";
import AdminLayoutWrapper from "../AdminLayoutWrapper";
import { PAPEL } from "@/lib/papeis";
import FinanceiroEscritorio from "./financeiro.client";

export const metadata: Metadata = { title: "Financeiro do Escritório | ContaZoom", robots: { index: false } };

export default function FinanceiroEscritorioPage() {
  return <ProtectedRoute>
    <AdminLayoutWrapper>
      <RoleGuard papeis={[PAPEL.ADMIN]} area="o financeiro do escritório">
        <FinanceiroEscritorio />
      </RoleGuard>
    </AdminLayoutWrapper>
  </ProtectedRoute>;
}
