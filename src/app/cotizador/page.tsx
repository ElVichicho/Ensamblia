import { headers } from "next/headers";
import { connection } from "next/server";
import { Suspense } from "react";
import RouteLoading from "@/components/route-loading";
import { MAX_BUDGET, MIN_BUDGET } from "@/lib/budget-limits";
import { useOptions } from "@/lib/categories";
import { catalogCompanies } from "@/lib/companies";
import { getDailyCatalog } from "@/lib/daily-catalog";
import { defaultFilters } from "@/lib/default-filters";
import { quoteMode } from "@/lib/deployment-mode";
import { initialQuote } from "@/lib/initial-quote";
import { clientAddress, takeToken } from "@/lib/rate-limit";
import type { BuilderFilters } from "@/types/pc-builder";
import Builder from "./builder";

export const metadata = { title: "Cotizador | Ensamblia" };
type Props = { searchParams: Promise<{ empresa?: string; uso?: string; presupuesto?: string }> };

async function QuoteContent({ searchParams }: Props) {
  await connection();
  const [requestHeaders, { empresa, uso, presupuesto }] = await Promise.all([headers(), searchParams]);
  const { snapshot, status } = await getDailyCatalog();
  const companies = catalogCompanies(snapshot), mode = quoteMode();
  const useCase = useOptions.find(option => option.id === uso)?.id, budget = Number(presupuesto);
  const validBudget = Number.isInteger(budget) && budget >= MIN_BUDGET && budget <= MAX_BUDGET;
  const filters: BuilderFilters = {
    ...defaultFilters, ...(useCase && { useCase }), ...(validBudget && { budgetCLP: budget }),
    ...(companies.some(c => c.id === empresa) && { companyIds: [empresa!] }),
  };
  // Un enlace con uso y presupuesto llega ya cotizado; en modo IA solo completa el formulario.
  const ready = mode === "demo" && useCase && validBudget && !filters.companyIds && takeToken(`quote:${clientAddress(requestHeaders)}`, 40).allowed;
  return <Builder key={`${uso}-${presupuesto}-${empresa}`} mode={mode} companies={companies} initialFilters={filters} initial={ready ? initialQuote(filters, snapshot) : {}}
    initialCatalog={{ updatedAt: snapshot.updatedAt, count: snapshot.products.length, status }} />;
}
export default function QuotePage(props: Props) {
  return <Suspense fallback={<RouteLoading view="builder" />}><QuoteContent {...props} /></Suspense>;
}
