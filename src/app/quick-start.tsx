"use client";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import BudgetField from "@/components/budget-field";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useOptions } from "@/lib/categories";

export default function QuickStart() {
  const [use, setUse] = useState("gaming");
  const [budget, setBudget] = useState(1400000);
  return (
    <div className="mt-9 max-w-xl">
      <p id="quick-use" className="text-sm font-semibold">Lo quiero para</p>
      <ToggleGroup type="single" value={use} onValueChange={value => value && setUse(value)} aria-labelledby="quick-use" className="mt-2.5">
        {useOptions.map(option => (
          <ToggleGroupItem key={option.id} value={option.id} className="border-stage-muted/40 bg-transparent hover:bg-stage-soft data-[state=on]:border-stage-foreground data-[state=on]:bg-stage-foreground data-[state=on]:text-[#17323f]">{option.label}</ToggleGroupItem>
        ))}
      </ToggleGroup>
      <label htmlFor="quick-budget" className="mt-7 block text-sm font-semibold">Mi presupuesto máximo</label>
      <BudgetField id="quick-budget" value={budget} onChange={setBudget} className="mt-1 [&_[data-slot=slider]>span:first-child]:bg-white/25" />
      <Button asChild size="lg" className="mt-7 w-full sm:w-auto">
        <Link prefetch={false} href={`/cotizador?uso=${use}&presupuesto=${budget}`}>Armar mi PC <ArrowRight /></Link>
      </Button>
    </div>
  );
}
