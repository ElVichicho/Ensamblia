import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowRight } from "lucide-react";
import CompanyCarousel from "@/components/company-carousel";
import PcIllustration from "@/components/pc-illustration";
import SiteFooter from "@/components/site-footer";
import SiteHeader from "@/components/site-header";
import { Skeleton } from "@/components/ui/skeleton";
import { categoryLabels } from "@/lib/catalogue-filters";
import { parts } from "@/lib/categories";
import { catalogCompanies } from "@/lib/companies";
import { getDailyCatalog } from "@/lib/daily-catalog";
import { money } from "@/lib/utils";
import QuickStart from "./quick-start";

async function Stores() {
  await connection();
  const companies = catalogCompanies((await getDailyCatalog()).snapshot);
  if (!companies.length) return <p className="text-muted-foreground">Las ofertas de tiendas no están disponibles ahora. Puedes cotizar con precios de referencia.</p>;
  return <CompanyCarousel companies={companies} />;
}

async function Components() {
  await connection();
  const { products } = (await getDailyCatalog()).snapshot;
  return parts.map(({ id, icon: Icon }) => {
    const prices = products.filter(p => p.category === id && p.priceCLP > 0).map(p => p.priceCLP);
    return (
      <li key={id}>
        <Link href={`/catalogo?categoria=${id}`} className="group flex h-full items-center gap-4 border-b py-5 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">
          <Icon className="size-8 shrink-0 text-primary" strokeWidth={1.4} />
          <span className="min-w-0">
            <b className="block font-semibold group-hover:underline">{categoryLabels[id]}</b>
            <span className="text-sm text-muted-foreground">{prices.length} productos, desde {money(Math.min(...prices))}</span>
          </span>
        </Link>
      </li>
    );
  });
}

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main>
        <section className="overflow-hidden bg-stage text-stage-foreground">
          <div className="shell grid items-center gap-10 py-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-6 lg:py-16">
            <div>
              <h1 className="display text-[clamp(2.75rem,6vw,5rem)]">Tu próximo PC.<br />Todo encaja.</h1>
              <p className="mt-5 max-w-lg text-lg text-stage-muted">Dinos para qué lo quieres y cuánto puedes gastar. Ensamblia elige piezas compatibles y te muestra en qué tienda comprarlas.</p>
              <QuickStart />
            </div>
            <PcIllustration className="mx-auto w-full max-w-[380px] lg:max-w-none lg:scale-[1.12]" />
          </div>
        </section>
        <section className="border-b py-10" aria-labelledby="tiendas">
          <div className="shell">
            <h2 id="tiendas" className="text-lg font-semibold">Tiendas en el catálogo de hoy</h2>
            <div className="mt-4"><Suspense fallback={<Skeleton className="h-14" />}><Stores /></Suspense></div>
            <p className="mt-4 text-[13px] text-muted-foreground">Sus catálogos llegan a través de SoloTodo; no implica una alianza comercial.</p>
          </div>
        </section>
        <section className="py-16" aria-labelledby="piezas">
          <div className="shell">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <h2 id="piezas" className="display text-3xl sm:text-4xl">¿Buscas solo una pieza?</h2>
              <Link href="/catalogo" className="flex items-center gap-2 font-semibold text-link hover:underline">Ver todo el catálogo <ArrowRight className="size-4" /></Link>
            </div>
            <ul className="mt-6 grid gap-x-8 border-t sm:grid-cols-2 lg:grid-cols-4">
              <Suspense fallback={parts.map(part => <li key={part.id} className="border-b py-5"><Skeleton className="h-12" /></li>)}><Components /></Suspense>
            </ul>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
