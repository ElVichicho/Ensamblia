import type { BuildQuote, BuilderFilters } from "@/types/pc-builder";
import { relevantProducts, useCaseLabels } from "./catalog-profiles";
import { noConfigurationError } from "./budget-suggestions";
import { prepareConfigurations, products, selectCandidates, type Product } from "./quote-selection";

export function createDemoQuote(filters: BuilderFilters, catalog: Product[] = products): BuildQuote {
  const candidates = selectCandidates(filters, catalog);
  const configurations = prepareConfigurations(filters, candidates);
  const selected = configurations[0];
  if (!selected) throw noConfigurationError(filters, catalog);
  const left = filters.budgetCLP - selected.quote.actualCostCLP;
  return {
    ...selected.quote,
    generationMode: "demo",
    buildName: `Equipo para ${useCaseLabels[filters.useCase].toLowerCase()}`,
    executiveSummary: left > filters.budgetCLP * .25
      ? "Te sobra presupuesto: para este uso, gastar más no daría una mejora que se note. Puedes subir cualquier pieza si lo prefieres."
      : "El presupuesto se repartió entre rendimiento, memoria y almacenamiento según el uso que elegiste. Puedes cambiar cualquier pieza.",
    performanceSummary: "Selección calculada con los datos disponibles del catálogo.",
    upgradePath: "Compara las alternativas de cada categoría y confirma las verificaciones pendientes antes de comprar.",
    catalogSelection: {
      useCase: useCaseLabels[filters.useCase], catalogProducts: catalog.length,
      relevantProducts: relevantProducts(catalog, filters).length,
      candidateProducts: candidates.length, sentProducts: 0, configurations: configurations.length,
    },
  };
}
