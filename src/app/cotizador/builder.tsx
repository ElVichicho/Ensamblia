"use client";

import { useRef, useState } from "react";
import { ArrowRightLeft, ArrowUpRight, Check, CircleAlert, Copy, LoaderCircle, Printer } from "lucide-react";
import BudgetField from "@/components/budget-field";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { parts, useOptions } from "@/lib/categories";
import type { Company } from "@/lib/companies";
import type { CatalogStatus } from "@/lib/daily-catalog";
import type { QuoteMode } from "@/lib/deployment-mode";
import type { InitialQuote } from "@/lib/initial-quote";
import { cn, money } from "@/lib/utils";
import type { BudgetSuggestion, BuildQuote, BuilderFilters, ComponentCategory } from "@/types/pc-builder";
import AlternativesSheet from "./alternatives-sheet";

type CatalogInfo = { updatedAt: string; count: number; status: CatalogStatus };
type Failure = { message: string; suggestions?: BudgetSuggestion[] };
type Props = { mode: QuoteMode; companies: Company[]; initialFilters: BuilderFilters; initial: InitialQuote; initialCatalog: CatalogInfo };

const selects: { key: "cpuPreference" | "gpuPreference" | "storageType" | "coolingPreference" | "caseSize"; label: string; options: [string, string][] }[] = [
  { key: "cpuPreference", label: "Marca del procesador", options: [["any", "Cualquiera"], ["amd", "AMD"], ["intel", "Intel"]] },
  { key: "gpuPreference", label: "Marca de la tarjeta de video", options: [["any", "Cualquiera"], ["amd", "AMD Radeon"], ["nvidia", "NVIDIA GeForce"]] },
  { key: "storageType", label: "Tipo de SSD", options: [["nvme", "M.2 NVMe"], ["sata", "SATA"], ["any", "Cualquiera"]] },
  { key: "coolingPreference", label: "Refrigeración", options: [["air", "Aire"], ["liquid", "Líquida"], ["any", "Cualquiera"]] },
  { key: "caseSize", label: "Gabinete", options: [["standard", "Estándar"], ["compact", "Compacto"], ["any", "Cualquiera"]] },
];

export default function Builder({ mode, companies, initialFilters, initial, initialCatalog }: Props) {
  const [catalog, setCatalog] = useState(initialCatalog);
  const [filters, setFilters] = useState(initialFilters);
  const [quote, setQuote] = useState<BuildQuote | null>(initial.quote ?? null);
  const [submitted, setSubmitted] = useState<BuilderFilters | null>(initial.quote ? initialFilters : null);
  const [busy, setBusy] = useState<"quote" | "swap" | null>(null);
  const [failure, setFailure] = useState<Failure | null>(initial.error ? { message: initial.error, suggestions: initial.suggestions } : null);
  const [copied, setCopied] = useState(false);
  const [comparing, setComparing] = useState<ComponentCategory | null>(null);
  const results = useRef<HTMLElement>(null);

  function update<K extends keyof BuilderFilters>(key: K, value: BuilderFilters[K]) {
    setFilters(current => ({ ...current, [key]: value }));
  }
  async function request(body: object, kind: "quote" | "swap", used: BuilderFilters) {
    setBusy(kind); setFailure(null); setCopied(false);
    try {
      const response = await fetch("/api/quote", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.quote) {
        setFailure({ message: data.error || "El servidor no pudo completar la solicitud. Intenta nuevamente.", suggestions: data.suggestions });
        return;
      }
      setQuote(previous => kind === "swap" ? { ...data.quote, catalogSelection: previous?.catalogSelection } : data.quote);
      setCatalog(data.catalog); setSubmitted(used); setComparing(null);
    } catch {
      setFailure({ message: "No se pudo conectar con el servicio. Revisa tu conexión e intenta nuevamente." });
    } finally { setBusy(null); }
  }
  async function generate(next = filters) {
    if (busy) return;
    setFilters(next);
    await request({ filters: next }, "quote", next);
    // Muestra el resultado o el aviso si quedó fuera de la pantalla.
    const top = results.current?.getBoundingClientRect().top ?? 0;
    if (top < 0 || top > window.innerHeight * .6) results.current?.scrollIntoView({ block: "start" });
  }
  function choose(category: ComponentCategory, id: string) {
    const option = quote?.alternatives?.[category]?.find(item => item.component.id === id);
    if (!quote || !submitted || busy || !option) return;
    const selection = quote.components.map(item => item.category === category ? option.component : item).map(({ id, category, quantity }) => ({ id, category, quantity }));
    void request({ filters: submitted, selection, catalogUpdatedAt: catalog.updatedAt }, "swap", submitted);
  }
  async function copy() {
    if (!quote) return;
    try {
      await navigator.clipboard.writeText(`${quote.buildName}\n${quote.components.map(p => `${p.quantity || 1} × ${p.name}: ${money(p.priceCLP)} · ${p.store}${p.storeUrl ? ` · ${p.storeUrl}` : ""}`).join("\n")}\nTotal: ${money(quote.actualCostCLP)}\nConfirma precio, stock y compatibilidad antes de comprar.`);
      setCopied(true);
    } catch { setFailure({ message: "El navegador no permitió copiar. Puedes imprimir la cotización." }); }
  }

  const changed = Boolean(submitted && JSON.stringify(filters) !== JSON.stringify(submitted));
  const stores = new Set(quote?.components.filter(item => item.storeUrl).map(item => item.store));
  const missingOffers = quote?.components.filter(item => !item.storeUrl).length ?? 0;
  const companyIds = filters.companyIds ?? companies.map(c => c.id);

  return (
    <>
      <SiteHeader />
      <main className="shell py-10">
        <div data-print="hide">
          <h1 className="display text-4xl sm:text-5xl">Arma tu PC</h1>
          <p className="mt-3 max-w-2xl text-muted-foreground">
            {mode === "ai" ? "Entorno de pruebas: la IA elige entre armados ya validados por el servidor." : "Demo sin IA: las piezas se eligen con reglas de presupuesto, rendimiento y compatibilidad."}{" "}
            {catalog.count.toLocaleString("es-CL")} productos, {catalog.status === "current" ? "actualizados" : "última copia"} el {new Date(catalog.updatedAt).toLocaleDateString("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "long" })}.
          </p>
        </div>
        <div className="mt-9 grid gap-10 lg:grid-cols-[360px_minmax(0,1fr)] lg:gap-14">
          <form data-print="hide" aria-label="Preferencias" onSubmit={e => { e.preventDefault(); void generate(); }}
            className="self-start lg:sticky lg:top-22 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:pr-3">
            <fieldset disabled={Boolean(busy)} className="grid gap-7">
              <div>
                <Label htmlFor="budget">Presupuesto máximo</Label>
                <BudgetField id="budget" value={filters.budgetCLP} onChange={value => update("budgetCLP", value)} disabled={Boolean(busy)} className="mt-1" />
              </div>
              <div>
                <Label id="use-label">Uso principal</Label>
                <ToggleGroup type="single" aria-labelledby="use-label" className="mt-2.5" value={filters.useCase} onValueChange={value => value && update("useCase", value as BuilderFilters["useCase"])}>
                  {useOptions.map(option => <ToggleGroupItem key={option.id} value={option.id}>{option.label}</ToggleGroupItem>)}
                </ToggleGroup>
              </div>
              <Choice label="RAM mínima" value={filters.ramCapacity} onChange={value => update("ramCapacity", value as BuilderFilters["ramCapacity"])} options={[["any", "8 GB"], ["16gb", "16 GB"], ["32gb", "32 GB"], ["64gb", "64 GB"]]} />
              <Choice label="Almacenamiento mínimo" value={filters.storageCapacity} onChange={value => update("storageCapacity", value as BuilderFilters["storageCapacity"])} options={[["any", "240 GB"], ["500gb", "500 GB"], ["1tb", "1 TB"], ["2tb", "2 TB"]]} />
              <Accordion type="multiple" className="border-b">
                {companies.length > 0 && (
                  <AccordionItem value="stores">
                    <AccordionTrigger><span>Tiendas <span className="ml-1 font-normal text-muted-foreground">{filters.companyIds === undefined ? "todas" : `${companyIds.length} de ${companies.length}`}</span></span></AccordionTrigger>
                    <AccordionContent className="grid gap-4">
                      {companies.map(company => (
                        <Label key={company.id} className="cursor-pointer gap-3 font-medium">
                          <Checkbox checked={companyIds.includes(company.id)} onCheckedChange={checked => {
                            const next = checked ? [...companyIds, company.id] : companyIds.filter(id => id !== company.id);
                            update("companyIds", next.length === companies.length ? undefined : next);
                          }} />
                          <span>{company.name}<span className="block text-[13px] font-normal text-muted-foreground">{company.products} productos en {company.categories.length} categorías</span></span>
                        </Label>
                      ))}
                      <Label className="cursor-pointer gap-3 border-t pt-4 font-medium">
                        <Checkbox checked={filters.consolidateStores ?? false} onCheckedChange={checked => update("consolidateStores", checked === true)} />
                        <span>Comprar en menos tiendas<span className="block text-[13px] font-normal text-muted-foreground">Aunque alguna pieza cueste un poco más</span></span>
                      </Label>
                    </AccordionContent>
                  </AccordionItem>
                )}
                <AccordionItem value="more">
                  <AccordionTrigger>Más preferencias</AccordionTrigger>
                  <AccordionContent className="grid gap-4">
                    {selects.map(({ key, label, options }) => (
                      <div key={key} className="grid gap-1.5">
                        <Label htmlFor={key}>{label}</Label>
                        <Select value={filters[key]} onValueChange={value => update(key, value as never)} disabled={Boolean(busy)}>
                          <SelectTrigger id={key}><SelectValue /></SelectTrigger>
                          <SelectContent>{options.map(([value, text]) => <SelectItem key={value} value={value}>{text}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    ))}
                    <Label className="mt-1 cursor-pointer gap-3 font-medium"><Checkbox checked={filters.wifiRequired} onCheckedChange={checked => update("wifiRequired", checked === true)} />WiFi integrado en la placa</Label>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
              {mode === "ai" && (
                <div className="grid gap-2"><Label htmlFor="instructions">Necesidades adicionales</Label>
                  <Textarea id="instructions" maxLength={1000} value={filters.customInstructions} onChange={e => update("customInstructions", e.target.value)} /></div>
              )}
              <Button type="submit" size="lg" disabled={filters.companyIds?.length === 0} className="w-full lg:sticky lg:bottom-0">
                {busy === "quote" ? <><LoaderCircle className="animate-spin" />Buscando piezas…</> : quote ? "Volver a cotizar" : "Cotizar equipo"}
              </Button>
              {filters.companyIds?.length === 0 && <p className="-mt-4 text-sm text-warning">Elige al menos una tienda.</p>}
            </fieldset>
          </form>

          <section ref={results} aria-label="Cotización" aria-busy={Boolean(busy)} className="min-w-0 scroll-mt-20">
            <div aria-live="polite" className="sr-only">{busy === "quote" ? "Preparando la cotización" : busy === "swap" ? "Aplicando la pieza" : quote ? `Cotización lista: ${money(quote.actualCostCLP)}` : ""}</div>
            {failure && !comparing && (
              <Alert variant="destructive" className="mb-8">
                <CircleAlert /><AlertTitle>{failure.message}</AlertTitle>
                {failure.suggestions && failure.suggestions.length > 0 && (
                  <AlertDescription>
                    <p>Puedes ajustar la cotización así:</p>
                    <div className="mt-3 flex flex-col items-start gap-2">
                      {failure.suggestions.map(option => (
                        <Button key={option.label} variant="outline" className="h-auto min-h-10 py-2 text-left whitespace-normal text-foreground" onClick={() => void generate({ ...filters, ...option.patch })}>
                          {option.label}<span className="font-normal text-muted-foreground">desde {money(option.totalCLP)}</span>
                        </Button>
                      ))}
                    </div>
                  </AlertDescription>
                )}
              </Alert>
            )}
            {changed && !busy && !failure && <p className="mb-5 text-sm font-medium text-warning" data-print="hide">Cambiaste las preferencias. Vuelve a cotizar para actualizar las piezas.</p>}
            <div className={cn("transition-opacity", busy === "quote" && "opacity-45")}>
              {quote ? <Summary quote={quote} /> : (
                <div className="border-b pb-7">
                  <h2 className="display text-2xl sm:text-3xl">Aquí verás tu equipo</h2>
                  <p className="mt-2 max-w-xl text-muted-foreground">Elige un presupuesto y un uso, y cotiza. Después puedes cambiar cualquier pieza sin perder la compatibilidad.</p>
                </div>
              )}
              <ul>
                {parts.map(({ id, label, icon: Icon }) => {
                  const item = quote?.components.find(p => p.category === id);
                  const options = quote?.alternatives?.[id]?.length ?? 0;
                  return (
                    <li key={id} className={cn("grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-3 border-b py-5 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:gap-x-5", !item && "text-muted-foreground")}>
                      <Icon className={cn("mt-0.5 size-7", item && "text-primary")} strokeWidth={1.4} />
                      <div className="min-w-0">
                        <p className="text-sm text-muted-foreground">{label}</p>
                        {item ? <>
                          <p className="mt-0.5 font-semibold [overflow-wrap:anywhere]">{item.quantity && item.quantity > 1 ? `${item.quantity} × ` : ""}{item.name}</p>
                          <p className="mt-1 text-sm text-muted-foreground">{item.aiReason}</p>
                          <p className="mt-1.5 text-sm">{item.storeUrl
                            ? <a href={item.storeUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-link hover:underline">Ver en {item.store}<ArrowUpRight className="size-3.5" /></a>
                            : <span className="text-muted-foreground">Precio de referencia, sin oferta verificada</span>}</p>
                        </> : <p className="mt-0.5">{!quote ? "Por elegir" : id === "gpu" ? "No hace falta: el procesador trae gráficos integrados" : "No hace falta: el procesador incluye disipador"}</p>}
                      </div>
                      {item && (
                        <div className="col-start-2 flex items-center justify-between gap-3 sm:col-start-3 sm:flex-col sm:items-end sm:justify-start">
                          <strong className="text-lg tabular-nums">{money(item.priceCLP)}</strong>
                          {options > 1 && <Button data-print="hide" variant="outline" size="sm" disabled={Boolean(busy) || changed} onClick={() => { setFailure(null); setComparing(id); }}><ArrowRightLeft />Cambiar</Button>}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {quote && (
                <div className="mt-6 grid gap-8">
                  <div className="flex flex-wrap items-center gap-3" data-print="hide">
                    <Button variant="outline" onClick={() => void copy()}>{copied ? <Check /> : <Copy />}{copied ? "Copiada" : "Copiar cotización"}</Button>
                    <Button variant="outline" onClick={() => window.print()}><Printer />Imprimir</Button>
                    <span className="text-sm text-muted-foreground">{stores.size > 0 && `Compras en ${stores.size} ${stores.size === 1 ? "tienda" : "tiendas"}. `}{missingOffers > 0 && `${missingOffers} ${missingOffers === 1 ? "pieza" : "piezas"} con precio de referencia. `}No incluye despacho.</span>
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold">Compatibilidad</h3>
                    <dl className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                      {quote.compatibilityChecks.map(check => (
                        <div key={check.title} className="grid grid-cols-[auto_1fr] gap-x-3 text-sm">
                          {check.status === "valid" ? <Check className="mt-0.5 size-4 text-success" /> : <CircleAlert className="mt-0.5 size-4 text-warning" />}
                          <dt className="font-semibold">{check.title}</dt><dd className="col-start-2 text-muted-foreground">{check.detail}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                  {quote.generationMode === "ai" && <div><h3 className="text-lg font-semibold">Para más adelante</h3><p className="mt-2 text-sm text-muted-foreground">{quote.upgradePath}</p></div>}
                  {quote.catalogSelection && <p className="text-[13px] text-muted-foreground">
                    De {quote.catalogSelection.catalogProducts.toLocaleString("es-CL")} productos, {quote.catalogSelection.candidateProducts.toLocaleString("es-CL")} cumplen tus preferencias. {quote.generationMode === "ai" ? `La IA eligió entre ${quote.catalogSelection.configurations} armados.` : "El armado mostrado obtuvo la mejor relación entre rendimiento y costo para este uso."}
                  </p>}
                </div>
              )}
            </div>
          </section>
        </div>
      </main>
      <SiteFooter />
      <AlternativesSheet category={comparing} quote={quote} busy={busy === "swap"} error={comparing ? failure?.message : undefined} onClose={() => setComparing(null)} onChoose={choose} />
    </>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  return (
    <div>
      <p className="text-sm font-semibold">{label}</p>
      <ToggleGroup type="single" aria-label={label} value={value} onValueChange={next => next && onChange(next)} className="mt-2.5 grid grid-cols-4 gap-0">
        {options.map(([id, text]) => <ToggleGroupItem key={id} value={id} className="-ml-px rounded-none px-1 first:ml-0 first:rounded-l-md last:rounded-r-md focus-visible:z-10 data-[state=on]:z-10">{text}</ToggleGroupItem>)}
      </ToggleGroup>
    </div>
  );
}

const shades = ["bg-primary", "bg-foreground/75", "bg-foreground/60", "bg-foreground/45", "bg-foreground/35", "bg-foreground/28", "bg-foreground/20", "bg-foreground/15"];
function Summary({ quote }: { quote: BuildQuote }) {
  const spent = [...quote.components].sort((a, b) => b.priceCLP - a.priceCLP);
  const left = quote.totalBudgetCLP - quote.actualCostCLP, whole = Math.max(quote.totalBudgetCLP, quote.actualCostCLP);
  const label = (category: ComponentCategory) => parts.find(p => p.id === category)!.label;
  return (
    <div className="border-b pb-7">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div className="min-w-0">
          <h2 className="font-semibold text-muted-foreground">{quote.buildName}</h2>
          <p className="display mt-1 text-5xl tabular-nums sm:text-6xl">{money(quote.actualCostCLP)}</p>
        </div>
        <Badge variant={left >= 0 ? "success" : "warning"}>{left >= 0 ? `${money(left)} bajo tu máximo` : `${money(-left)} sobre tu máximo`}</Badge>
      </div>
      <div className="mt-6 flex h-3.5 gap-0.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`Reparto del presupuesto: ${spent.map(item => `${label(item.category)} ${money(item.priceCLP)}`).join(", ")}`}>
        {spent.map((item, i) => <span key={item.category} className={shades[i]} style={{ width: `${item.priceCLP / whole * 100}%` }} />)}
      </div>
      <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
        {spent.slice(0, 3).map((item, i) => <span key={item.category} className="inline-flex items-center gap-2"><span className={cn("size-2.5 rounded-full", shades[i])} />{label(item.category)} {Math.round(item.priceCLP / quote.actualCostCLP * 100)}%</span>)}
      </p>
      <p className="mt-4 max-w-[68ch] text-muted-foreground">{quote.executiveSummary}</p>
    </div>
  );
}
