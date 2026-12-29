import SiteHeader from "./site-header";
import { Skeleton } from "@/components/ui/skeleton";

export default function RouteLoading({ view }: { view: "builder" | "catalogue" }) {
  return (
    <>
      <SiteHeader />
      <main className="shell py-10" aria-busy="true">
        <span role="status" className="sr-only">{view === "builder" ? "Preparando el cotizador" : "Cargando el catálogo"}</span>
        <Skeleton className="h-11 w-4/5 max-w-xl" />
        <Skeleton className="mt-4 h-5 w-3/5 max-w-md" />
        {view === "builder" ? (
          <div className="mt-10 grid gap-10 lg:grid-cols-[360px_minmax(0,1fr)]">
            <Skeleton className="h-[560px]" />
            <div className="grid content-start gap-3">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-16" />)}</div>
          </div>
        ) : (
          <div className="mt-10 grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-80" />)}</div>
        )}
      </main>
    </>
  );
}
