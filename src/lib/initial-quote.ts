import type { BudgetSuggestion, BuildQuote, BuilderFilters } from "@/types/pc-builder";
import type { Snapshot } from "./catalog-snapshot";
import { withAlternatives } from "./component-alternatives";
import { createDemoQuote } from "./demo-quote";
import { QuoteError } from "./quote-selection";
import { attachStoreOffers } from "./store-offers";

export function completeQuote(quote: BuildQuote, filters: BuilderFilters, snapshot: Snapshot): BuildQuote {
  return withAlternatives(attachStoreOffers(quote, filters.consolidateStores ?? false, snapshot.offers), filters, snapshot.products, snapshot.offers);
}

export type InitialQuote = { quote?: BuildQuote; error?: string; suggestions?: BudgetSuggestion[] };
// Rules only: opening a link never spends AI quota.
export function initialQuote(filters: BuilderFilters, snapshot: Snapshot): InitialQuote {
  try {
    return { quote: { ...completeQuote(createDemoQuote(filters, snapshot.products), filters, snapshot), generationMode: "demo" } };
  } catch (error) {
    if (!(error instanceof QuoteError)) throw error;
    return { error: error.message, suggestions: error.suggestions };
  }
}
