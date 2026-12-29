"use client";
import Link from "next/link";
import { useState } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Company } from "@/lib/companies";

export default function CompanyCarousel({ companies }: { companies: Company[] }) {
  const [paused, setPaused] = useState(false);
  if (!companies.length) return null;
  // La franja se repite para ser continua; solo la primera vuelta es navegable.
  const loop = Array.from({ length: Math.max(2, Math.ceil(8 / companies.length)) }, () => companies).flat();
  return (
    <div className="flex items-center gap-3">
      <div className="marquee min-w-0 flex-1 overflow-hidden" data-paused={paused}>
        <div className="marquee-track">
          {[...loop, ...loop].map((company, i) => {
            const copy = i >= companies.length;
            return (
              <Link key={i} href={`/catalogo?tienda=${encodeURIComponent(company.id)}`} data-copy={copy || undefined} aria-hidden={copy || undefined} tabIndex={copy ? -1 : undefined}
                className="flex shrink-0 items-baseline gap-3 px-7 py-3 outline-none hover:text-link focus-visible:text-link">
                <b className="display text-2xl sm:text-3xl">{company.name}</b>
                <span className="text-sm text-muted-foreground">{company.products} productos</span>
              </Link>
            );
          })}
        </div>
      </div>
      <Button variant="ghost" size="icon" className="motion-reduce:hidden" onClick={() => setPaused(!paused)} aria-label={paused ? "Reanudar movimiento de tiendas" : "Pausar movimiento de tiendas"}>
        {paused ? <Play /> : <Pause />}
      </Button>
    </div>
  );
}
