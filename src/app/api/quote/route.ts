import { NextRequest, NextResponse } from "next/server";
import { BuilderFilters } from "@/types/pc-builder";
import { getDailyCatalog } from "@/lib/daily-catalog";
import { quoteMode } from "@/lib/deployment-mode";
import { getFreeOpenRouterModel, requestBuildFromOpenRouter } from "@/lib/openrouter";
import { createProfileIndex } from "@/lib/catalog-profiles";
import { QuoteError } from "@/lib/quote-selection";
import { completeQuote } from "@/lib/initial-quote";
import { rebuildSelection } from "@/lib/component-alternatives";
import { createDemoQuote } from "@/lib/demo-quote";
import { MAX_BUDGET, MIN_BUDGET } from "@/lib/budget-limits";
import { clientAddress, takeToken } from "@/lib/rate-limit";
import { catalogCompanies, scopeCatalog } from "@/lib/companies";

export const maxDuration = 180;
const QUOTES_PER_MINUTE = 40, AI_QUOTES_PER_MINUTE = 6, MAX_BODY = 20_000;
const tooMany = (retryAfter: number) => NextResponse.json(
  {error:`Hiciste muchas cotizaciones seguidas. Espera ${retryAfter} segundos y vuelve a intentar.`},
  {status:429,headers:{"Retry-After":String(retryAfter)}});
export async function POST(req: NextRequest) {
  const mode = quoteMode();
  const address = clientAddress(req.headers);
  const { allowed, retryAfter } = takeToken(`quote:${address}`, QUOTES_PER_MINUTE);
  if (!allowed) return tooMany(retryAfter);
  let body;
  try {
    const text=await req.text();
    if (text.length>MAX_BODY) return NextResponse.json({error:"La solicitud es demasiado grande."},{status:413});
    body=JSON.parse(text);
  }
  catch { return NextResponse.json({error:"La solicitud debe contener JSON válido."},{status:400}); }
  const filters: BuilderFilters=body?.filters;
  const options: Record<string, string[]> = {
    useCase:["office","home_study","creative","gaming","dev_data"], cpuPreference:["any","amd","intel"],
    gpuPreference:["any","nvidia","amd"], storageCapacity:["500gb","1tb","2tb","any"],
    storageType:["nvme","sata","any"], ramCapacity:["16gb","32gb","64gb","any"],
    coolingPreference:["air","liquid","any"], caseSize:["compact","standard","any"],
  };
  if (!filters || !Number.isFinite(filters.budgetCLP) || filters.budgetCLP<MIN_BUDGET || filters.budgetCLP>MAX_BUDGET ||
      Object.entries(options).some(([key,values])=>!values.includes(filters[key as keyof BuilderFilters] as string)) ||
      typeof filters.wifiRequired!=="boolean" ||
      (filters.consolidateStores!==undefined && typeof filters.consolidateStores!=="boolean") ||
      (filters.companyIds!==undefined && (!Array.isArray(filters.companyIds)||filters.companyIds.length>10||filters.companyIds.some(id=>typeof id!=="string"||id.length>200))) ||
      (filters.customInstructions!==undefined && (typeof filters.customInstructions!=="string"||filters.customInstructions.length>1000))) {
    return NextResponse.json({error:"Revisa el presupuesto y las preferencias de la cotización."},{status:400});
  }
  try {
    if (mode === "ai" && !process.env.OPENROUTER_API_KEY?.trim()) {
      return NextResponse.json({error:"Configura OPENROUTER_API_KEY en Preview para probar IA."},{status:503});
    }
    if (mode === "ai" && body.selection === undefined) {
      const ai = takeToken(`ai:${address}`, AI_QUOTES_PER_MINUTE);
      if (!ai.allowed) return tooMany(ai.retryAfter);
    }
    let stored = await getDailyCatalog();
    // Another instance may have served a newer catalog than this copy.
    if (typeof body.catalogUpdatedAt === "string" && Date.parse(body.catalogUpdatedAt) > Date.parse(stored.snapshot.updatedAt)) stored = await getDailyCatalog({fresh:true});
    const { status } = stored;
    const snapshot = scopeCatalog(stored.snapshot, filters.companyIds);
    const catalog = { updatedAt: snapshot.updatedAt, count: snapshot.products.length, status,
      companies: catalogCompanies(stored.snapshot),
      profiles: Object.fromEntries(Object.entries(createProfileIndex(snapshot.products)).map(([useCase,ids])=>[useCase,ids.length])),
    };
    if (body.selection !== undefined) {
      if (body.catalogUpdatedAt !== snapshot.updatedAt) return NextResponse.json({error:"El catálogo cambió. Cotiza nuevamente antes de cambiar piezas."},{status:409});
      const rebuilt=rebuildSelection(body.selection,filters,snapshot.products);
      return NextResponse.json({mode,catalog,quote:{...completeQuote(rebuilt,filters,snapshot),generationMode:mode}});
    }
    const generated = mode === "ai"
      ? (await requestBuildFromOpenRouter(filters, process.env.OPENROUTER_API_KEY, getFreeOpenRouterModel(), snapshot.products)).quote
      : createDemoQuote(filters,snapshot.products);
    return NextResponse.json({mode,catalog,quote:{...completeQuote(generated,filters,snapshot),generationMode:mode}});
  } catch (error) {
    console.error("Cotización:",error instanceof QuoteError?error.status:"internal_error");
    return NextResponse.json({error:error instanceof QuoteError?error.message:"Ocurrió un error al preparar la cotización.",
      ...(error instanceof QuoteError&&error.suggestions?.length?{suggestions:error.suggestions}:{})},
      {status:error instanceof QuoteError?error.status:500});
  }
}
