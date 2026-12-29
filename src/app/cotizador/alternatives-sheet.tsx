"use client";
import { ArrowUpRight, LoaderCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { parts } from "@/lib/categories";
import { cn, money } from "@/lib/utils";
import type { BuildQuote, ComponentCategory } from "@/types/pc-builder";

type Props = { category: ComponentCategory | null; quote: BuildQuote | null; busy: boolean; error?: string; onClose: () => void; onChoose: (category: ComponentCategory, id: string) => void };

export default function AlternativesSheet({ category, quote, busy, error, onClose, onChoose }: Props) {
  const options = category ? quote?.alternatives?.[category] ?? [] : [];
  const best = Math.max(1, ...options.map(option => option.benchmark?.score ?? 0));
  return (
    <Sheet open={category !== null} onOpenChange={open => { if (!open && !busy) onClose(); }}>
      <SheetContent>
        <div className="border-b p-6 pr-16">
          <SheetTitle>{parts.find(part => part.id === category)?.label}</SheetTitle>
          <SheetDescription className="mt-1">Opciones que caben en tu presupuesto y son compatibles con el resto del equipo.</SheetDescription>
        </div>
        {error && <p role="alert" className="border-b px-6 py-4 text-sm font-medium text-destructive">{error}</p>}
        <ul className="px-6">
          {options.map(option => {
            const selected = quote?.components.some(item => item.id === option.component.id) ?? false;
            const difference = option.priceDifferenceCLP;
            return (
              <li key={option.component.id} className="border-b py-6 last:border-0">
                <div className="flex items-start justify-between gap-4">
                  <h3 className="min-w-0 font-semibold [overflow-wrap:anywhere]">{(option.component.quantity ?? 1) > 1 && `${option.component.quantity} × `}{option.component.name}</h3>
                  <strong className="shrink-0 text-lg tabular-nums">{money(option.component.priceCLP)}</strong>
                </div>
                <p className="mt-1.5 text-sm text-muted-foreground">{option.explanation}</p>
                {option.benchmark && (
                  <div className="mt-3 text-sm">
                    <div className="flex justify-between gap-3">
                      <span className="text-muted-foreground">{option.benchmark.name}: {option.benchmark.score.toLocaleString("es-CL")} puntos</span>
                      {!selected && <b className={cn(option.benchmark.percent > 0 && "text-success")}>{option.benchmark.percent > 0 ? "+" : ""}{option.benchmark.percent.toLocaleString("es-CL")}%</b>}
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true"><div className={cn("h-full rounded-full", selected ? "bg-primary" : "bg-foreground/45")} style={{ width: `${option.benchmark.score / best * 100}%` }} /></div>
                  </div>
                )}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-sm">{option.component.storeUrl
                    ? <a href={option.component.storeUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-medium text-link hover:underline">Ver en {option.component.store}<ArrowUpRight className="size-3.5" /></a>
                    : <span className="text-muted-foreground">Precio de referencia</span>}</span>
                  {selected ? <Badge>En tu equipo</Badge> : (
                    <Button size="sm" disabled={busy} onClick={() => category && onChoose(category, option.component.id)}>
                      {busy && <LoaderCircle className="animate-spin" />}Elegir ({difference > 0 ? "+" : difference < 0 ? "−" : ""}{money(Math.abs(difference))})
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-auto border-t p-6 text-[13px] text-muted-foreground">Los porcentajes comparan puntuaciones de benchmarks del catálogo. El rendimiento real depende de cada tarea.</p>
      </SheetContent>
    </Sheet>
  );
}
