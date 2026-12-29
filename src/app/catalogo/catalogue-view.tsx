"use client";
import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Search } from "lucide-react";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { categoryLabels, filterCatalogue, type CatalogueFilters, type CatalogueProduct } from "@/lib/catalogue-filters";
import { parts } from "@/lib/categories";
import type { Company } from "@/lib/companies";
import { money } from "@/lib/utils";

const PAGE_SIZE = 24, MAX_OFFERS = 3;

function ProductImage({ product, eager }: { product: CatalogueProduct; eager: boolean }) {
  const [failed, setFailed] = useState(false);
  const Icon = parts.find(part => part.id === product.category)!.icon;
  // Las fotos de las tiendas vienen con fondo blanco: se conserva en ambos temas.
  return product.imageUrl && !failed
    ? <div className="grid h-48 place-items-center rounded-lg bg-white p-4"><Image src={product.imageUrl} alt="" width={210} height={160} unoptimized loading={eager ? "eager" : "lazy"} onError={() => setFailed(true)} className="max-h-40 w-auto object-contain" /></div>
    : <div className="grid h-48 place-items-center rounded-lg bg-muted"><Icon className="size-14 text-muted-foreground/60" strokeWidth={1} /></div>;
}

type Props = { products: CatalogueProduct[]; companies: Company[]; updatedLabel: string; status: string; initial: { tienda?: string; categoria?: string; q?: string } };
export default function CatalogueView({ products, companies, updatedLabel, status, initial }: Props) {
  const [filters, setFilters] = useState<CatalogueFilters>({
    query: initial.q ?? "", category: initial.categoria && initial.categoria in categoryLabels ? initial.categoria : "",
    companyIds: companies.some(c => c.id === initial.tienda) ? [initial.tienda!] : [], sort: "price-asc",
  });
  const [page, setPage] = useState(1);
  const results = useMemo(() => filterCatalogue(products, filters), [products, filters]);
  const pages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const visible = results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  function update(patch: Partial<CatalogueFilters>) { setFilters(previous => ({ ...previous, ...patch })); setPage(1); }
  function goTo(next: number) { setPage(next); document.getElementById("resultados")?.scrollIntoView({ block: "start" }); }
  const filtered = Boolean(filters.query || filters.category || filters.companyIds.length);
  const reset = () => update({ query: "", category: "", companyIds: [] });
  return (
    <>
      <SiteHeader />
      <main className="shell py-10">
        <h1 className="display text-4xl sm:text-5xl">Catálogo de componentes</h1>
        <p className="mt-3 max-w-2xl text-muted-foreground">
          {status === "current" ? `Precios actualizados el ${updatedLabel}.` : status === "stale" ? `Última actualización guardada: ${updatedLabel}.` : "Las ofertas de hoy no están disponibles; ves precios de referencia."} ¿Prefieres el equipo completo? <Link href="/cotizador" className="font-medium text-link underline underline-offset-4">Usa el cotizador</Link>.
        </p>
        <div className="mt-8 grid gap-5 border-b pb-7">
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="relative flex-1"><span className="sr-only">Buscar productos</span>
              <Search className="pointer-events-none absolute top-3.5 left-3.5 size-4 text-muted-foreground" />
              <Input type="search" className="pl-10" value={filters.query} onChange={e => update({ query: e.target.value })} placeholder="Nombre, marca o característica" />
            </label>
            <Select value={filters.sort} onValueChange={value => update({ sort: value as CatalogueFilters["sort"] })}>
              <SelectTrigger aria-label="Ordenar por" className="sm:w-48"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="price-asc">Menor precio</SelectItem><SelectItem value="price-desc">Mayor precio</SelectItem><SelectItem value="name">Nombre</SelectItem></SelectContent>
            </Select>
          </div>
          <ToggleGroup type="single" aria-label="Categoría" value={filters.category || "all"} onValueChange={value => update({ category: value === "all" ? "" : value })}>
            <ToggleGroupItem value="all">Todo</ToggleGroupItem>
            {parts.map(({ id, icon: Icon }) => <ToggleGroupItem key={id} value={id}><Icon />{categoryLabels[id]}</ToggleGroupItem>)}
          </ToggleGroup>
          {companies.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span id="stores-label" className="text-sm font-semibold">Tiendas</span>
              <ToggleGroup type="multiple" aria-labelledby="stores-label" value={filters.companyIds} onValueChange={companyIds => update({ companyIds })}>
                {companies.map(company => <ToggleGroupItem key={company.id} value={company.id}>{company.name}<span className="opacity-65">{company.products}</span></ToggleGroupItem>)}
              </ToggleGroup>
            </div>
          )}
        </div>
        <div id="resultados" className="flex min-h-16 scroll-mt-16 items-center justify-between gap-4">
          <p role="status" className="text-sm"><strong>{results.length.toLocaleString("es-CL")}</strong> {results.length === 1 ? "producto" : "productos"}</p>
          {filtered && <Button variant="link" size="inline" onClick={reset}>Limpiar filtros</Button>}
        </div>
        {visible.length ? (
          <ul className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
            {visible.map((product, index) => (
              <li key={product.id} className="flex min-w-0 flex-col">
                <ProductImage product={product} eager={index < 4} />
                <p className="mt-4 text-[13px] text-muted-foreground">{product.features.join(" · ") || product.categoryLabel}</p>
                <h2 className="mt-1 leading-snug font-semibold [overflow-wrap:anywhere]">{product.name}</h2>
                <p className="mt-2 text-2xl font-bold tracking-tight tabular-nums">{money(product.displayPrice)}</p>
                {product.visibleOffers.length ? (
                  <ul className="mt-2 border-t">
                    {product.visibleOffers.slice(0, MAX_OFFERS).map(offer => (
                      <li key={offer.companyId} className="border-b">
                        <a href={offer.url} target="_blank" rel="noreferrer" className="flex min-h-11 items-center gap-2 text-sm hover:text-link">
                          <span className="min-w-0 flex-1 truncate">{offer.companyName}</span><b className="tabular-nums">{money(offer.priceCLP)}</b><ArrowUpRight className="size-3.5" />
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : <p className="mt-1 text-sm text-muted-foreground">Precio de referencia</p>}
              </li>
            ))}
          </ul>
        ) : (
          <div className="py-16"><h2 className="text-xl font-semibold">No hay componentes con esos filtros</h2><p className="mt-2 text-muted-foreground">Prueba otra búsqueda o incluye más tiendas.</p><Button className="mt-5" variant="outline" onClick={reset}>Ver todo el catálogo</Button></div>
        )}
        {pages > 1 && (
          <nav aria-label="Páginas del catálogo" className="mt-12 flex items-center justify-center gap-4">
            <Button variant="outline" disabled={page === 1} onClick={() => goTo(page - 1)}><ChevronLeft />Anterior</Button>
            <span aria-current="page" className="text-sm">{page} de {pages}</span>
            <Button variant="outline" disabled={page === pages} onClick={() => goTo(page + 1)}>Siguiente<ChevronRight /></Button>
          </nav>
        )}
        <p className="mt-10 text-[13px] text-muted-foreground">Tiendas disponibles a través de SoloTodo; no implica una alianza comercial. Confirma precio, stock y despacho antes de comprar.</p>
      </main>
      <SiteFooter />
    </>
  );
}
