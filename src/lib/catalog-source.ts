import { refreshSnapshot, type Snapshot } from "./catalog-snapshot";

// Where products and offers come from. Everything after this point (publication,
// quotes, catalogue and AI) only knows `Snapshot`, so replacing SoloTodo with the
// APIs of the integrated companies means writing another source and choosing it here.
export type CatalogSource = { id: string; fetchSnapshot: () => Promise<Snapshot> };

const solotodo: CatalogSource = { id: "solotodo", fetchSnapshot: refreshSnapshot };

export const catalogSource: CatalogSource = solotodo;
