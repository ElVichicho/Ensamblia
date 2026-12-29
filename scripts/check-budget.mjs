import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { loadTypescript } from "./load-typescript.mjs";
const { NextRequest } = createRequire(import.meta.url)("next/server");
const { products, benchmarkScore, QuoteError } = loadTypescript("src/lib/quote-selection.ts");
const { createDemoQuote } = loadTypescript("src/lib/demo-quote.ts");
const { limitCatalog, scopeCatalog } = loadTypescript("src/lib/companies.ts");
const { takeToken } = loadTypescript("src/lib/rate-limit.ts");
const base = { useCase: "gaming", cpuPreference: "any", gpuPreference: "any", storageCapacity: "1tb", storageType: "nvme", ramCapacity: "16gb", wifiRequired: false, coolingPreference: "air", caseSize: "standard" };
const uses = ["office", "home_study", "creative", "gaming", "dev_data"];
const product = (quote, category) => products.find(p => String(p.id) === quote.components.find(c => c.category === category)?.id);
const ramGB = quote => product(quote, "ram").specs.capacity_total_capacity_value / 1024 * quote.components.find(c => c.category === "ram").quantity;

// Benchmarks que el catálogo publica con valores imposibles
const broken = products.find(p => p.name.startsWith("Intel Core i5-12400 ["));
assert(broken.specs.passmark_score < 1000);
assert.equal(benchmarkScore(broken), 0);
assert(benchmarkScore(products.find(p => p.name.startsWith("AMD Ryzen 5 7600X ["))) > 20000);

// Los presupuestos altos llegan también a la memoria y al almacenamiento
for (const useCase of ["gaming", "creative", "dev_data"]) {
  const quote = createDemoQuote({ ...base, useCase, budgetCLP: 3000000 }, products);
  assert(ramGB(quote) >= 32, `${useCase}: ${ramGB(quote)} GB`);
  assert(product(quote, "storage").specs.capacity_value >= 2000, useCase);
}
// Oficina no gasta por gastar ni recibe una tarjeta de video sin controladores vigentes
const office = createDemoQuote({ ...base, useCase: "office", budgetCLP: 3000000 }, products);
assert(office.actualCostCLP < 1000000);
assert(!office.components.some(c => c.category === "gpu" && /210|GT ?7[13]0/.test(c.name)));

// Toda cotización respeta el presupuesto o propone cambios que sí funcionan
const offers = Object.fromEntries(products.map(p => [p.id, [{ storeId: "a", store: "Tienda A", priceCLP: p.priceCLP, storeUrl: "https://example.com/" + p.id }]]));
const limited = limitCatalog(scopeCatalog({ updatedAt: new Date().toISOString(), products, offers })).products;
const cheapest = catalog => loadTypescript("src/lib/budget-suggestions.ts").cheapestBuild({ ...base, budgetCLP: 500000 }, catalog).actualCostCLP;
assert.equal(cheapest(limited), cheapest(products), "El catálogo acotado conserva el equipo más económico");
let suggested = 0;
for (const catalog of [products, limited]) for (const useCase of uses) for (const budgetCLP of [350000, 500000, 800000, 1400000, 2200000, 3000000]) {
  const filters = { ...base, useCase, budgetCLP };
  try {
    assert(createDemoQuote(filters, catalog).actualCostCLP <= budgetCLP);
  } catch (error) {
    if (!(error instanceof QuoteError)) throw error;
    assert(error.suggestions.length > 0, `${useCase} ${budgetCLP} sin salida`);
    for (const option of error.suggestions) {
      const next = { ...filters, ...option.patch };
      assert(createDemoQuote(next, catalog).actualCostCLP <= next.budgetCLP, option.label);
      suggested++;
    }
    if (catalog === products) console.log(useCase, budgetCLP, error.message, error.suggestions.map(o => o.label));
  }
}
assert(suggested > 0);

// Límite por visitante
for (let i = 0; i < 3; i++) assert(takeToken("t", 3, 1000, 0).allowed);
assert(!takeToken("t", 3, 1000, 500).allowed);
assert(takeToken("other", 3, 1000, 500).allowed);
assert(takeToken("t", 3, 1000, 1000).allowed);
const { POST } = loadTypescript("src/app/api/quote/route.ts");
const send = (body, ip) => POST(new NextRequest("http://localhost/api/quote", { method: "POST", headers: { "x-real-ip": ip }, body }));
assert.equal((await send("x".repeat(20001), "1.1.1.1")).status, 413);
const low = await send(JSON.stringify({ filters: { ...base, budgetCLP: 350000 } }), "2.2.2.2");
assert.equal(low.status, 422);
assert((await low.json()).suggestions.length > 0);
let last;
for (let i = 0; i < 41; i++) last = await send("{}", "3.3.3.3");
assert.equal(last.status, 429);
assert(Number(last.headers.get("retry-after")) > 0);
assert.equal((await send("{}", "4.4.4.4")).status, 400, "El límite de una persona no afecta a otra");
console.log("Presupuesto: reparto en RAM y SSD, benchmarks erróneos, sugerencias verificadas y límite de solicitudes correctos.");
