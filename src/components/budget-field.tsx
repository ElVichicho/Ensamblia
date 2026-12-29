"use client";
import { useState } from "react";
import { Slider } from "@/components/ui/slider";
import { BUDGET_STEP, MAX_BUDGET, MIN_BUDGET } from "@/lib/budget-limits";
import { cn, money } from "@/lib/utils";

const clamp = (value: number) => Math.min(MAX_BUDGET, Math.max(MIN_BUDGET, value));

export default function BudgetField({ id, value, onChange, disabled, className }: { id: string; value: number; onChange: (value: number) => void; disabled?: boolean; className?: string }) {
  const [draft, setDraft] = useState<string | null>(null);
  function commit() {
    if (draft === null) return;
    const typed = Number(draft.replace(/\D/g, ""));
    if (typed) onChange(clamp(typed));
    setDraft(null);
  }
  return (
    <div className={className}>
      <input id={id} inputMode="numeric" autoComplete="off" disabled={disabled} value={draft ?? money(value)} aria-describedby={`${id}-range`}
        onChange={e => { const digits = Number(e.target.value.replace(/\D/g, "")); setDraft(digits ? money(digits) : ""); }}
        onBlur={commit} onKeyDown={e => { if (e.key === "Enter") commit(); }}
        className={cn("display w-full rounded-md bg-transparent text-4xl tabular-nums outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50")} />
      <Slider className="mt-3" aria-label="Presupuesto máximo" aria-valuetext={money(value)} min={MIN_BUDGET} max={MAX_BUDGET} step={BUDGET_STEP} value={[value]} disabled={disabled} onValueChange={([next]) => { setDraft(null); onChange(next); }} />
      <div id={`${id}-range`} className="mt-1 flex justify-between text-[13px] opacity-75"><span>{money(MIN_BUDGET)}</span><span>{money(MAX_BUDGET)}</span></div>
    </div>
  );
}
