import type { BudgetSuggestion, BuildQuote, BuilderFilters } from "@/types/pc-builder";
import { prepareConfigurations, QuoteError, selectCandidates, type Product } from "./quote-selection";

import { BUDGET_STEP, MAX_BUDGET } from "./budget-limits";
const money = (value: number) => `$${Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;

// Cheapest complete build that satisfies the preferences, ignoring the budget.
export function cheapestBuild(filters: BuilderFilters, catalog: Product[]): BuildQuote | undefined {
  const open = { ...filters, budgetCLP: MAX_BUDGET };
  return prepareConfigurations(open, selectCandidates(open, catalog), "cost")[0]?.quote;
}
const minimumCost = (filters: BuilderFilters, catalog: Product[]) => cheapestBuild(filters, catalog)?.actualCostCLP;

const relaxations: { label: string; applies: (f: BuilderFilters) => boolean; patch: Partial<BuilderFilters> }[] = [
  { label: "bajar el almacenamiento a 500 GB", applies: f => f.storageCapacity === "1tb" || f.storageCapacity === "2tb", patch: { storageCapacity: "500gb" } },
  { label: "aceptar un SSD SATA", applies: f => f.storageType === "nvme", patch: { storageType: "any" } },
  { label: "aceptar 8 GB de RAM", applies: f => f.ramCapacity !== "any", patch: { ramCapacity: "any" } },
  { label: "aceptar cualquier marca", applies: f => f.cpuPreference !== "any" || f.gpuPreference !== "any", patch: { cpuPreference: "any", gpuPreference: "any" } },
  { label: "quitar el WiFi integrado", applies: f => f.wifiRequired, patch: { wifiRequired: false } },
  { label: "aceptar refrigeración por aire", applies: f => f.coolingPreference === "liquid", patch: { coolingPreference: "any" } },
  { label: "aceptar cualquier gabinete", applies: f => f.caseSize === "compact", patch: { caseSize: "any" } },
];
const capitalize = (text: string) => text[0].toUpperCase() + text.slice(1);

export function suggestAdjustments(filters: BuilderFilters, catalog: Product[]): BudgetSuggestion[] {
  const suggestions: BudgetSuggestion[] = [];
  const minimum = minimumCost(filters, catalog);
  if (minimum && minimum > filters.budgetCLP) {
    const budgetCLP = Math.min(MAX_BUDGET, Math.ceil(minimum / BUDGET_STEP) * BUDGET_STEP);
    suggestions.push({ label: `Subir el presupuesto a ${money(budgetCLP)}`, totalCLP: minimum, patch: { budgetCLP } });
  }
  const available = relaxations.filter(option => option.applies(filters));
  const single = available.flatMap(({ label, patch }) => {
    const totalCLP = minimumCost({ ...filters, ...patch }, catalog);
    return totalCLP && totalCLP <= filters.budgetCLP ? [{ label: capitalize(label), totalCLP, patch }] : [];
  });
  if (single.length) return [...suggestions, ...single.slice(0, 2)];
  // No single change is enough: add them in order until the build fits.
  let patch: Partial<BuilderFilters> = {}, current = minimum ?? Infinity;
  const labels: string[] = [];
  for (const option of available) {
    const totalCLP = minimumCost({ ...filters, ...patch, ...option.patch }, catalog);
    if (!totalCLP || totalCLP >= current) continue;
    patch = { ...patch, ...option.patch }; labels.push(option.label); current = totalCLP;
    if (totalCLP <= filters.budgetCLP) {
      const last = labels.pop()!;
      return [...suggestions, { label: capitalize(`${labels.join(", ")} y ${last}`), totalCLP, patch }];
    }
  }
  return suggestions;
}

export function noConfigurationError(filters: BuilderFilters, catalog: Product[]): QuoteError {
  const suggestions = suggestAdjustments(filters, catalog);
  const minimum = suggestions.find(option => option.patch.budgetCLP)?.totalCLP;
  return new QuoteError(minimum
    ? `Con estas preferencias, el equipo más económico del catálogo cuesta ${money(minimum)}.`
    : "El catálogo no tiene un equipo completo con estas preferencias.", 422, suggestions);
}
