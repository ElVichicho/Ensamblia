import { BudgetSuggestion, BuildQuote, BuilderFilters, ComponentCategory, ComponentItem, CompatibilityCheck } from "@/types/pc-builder";
import rawCatalog from "@/data/solotodo-catalog.json";
import { relevantProducts } from "./catalog-profiles";

export interface Product {
  id: number; name: string; category: ComponentCategory; brand: string | null;
  priceCLP: number; solotodoUrl: string; socket: string | null; tdp: number | null;
  format: string | null; store: string; specs: Record<string, unknown>;
  useCases?: BuilderFilters["useCase"][];
  imageUrl?: string;
}
export const products = Object.values(rawCatalog.categories).flat() as unknown as Product[];
export const categories: ComponentCategory[] = ["cpu", "motherboard", "ram", "gpu", "storage", "psu", "case", "cooler"];
const labels: Record<ComponentCategory, string> = {
  cpu: "Procesador", motherboard: "Placa madre", ram: "Memoria", gpu: "Tarjeta de video",
  storage: "Almacenamiento", psu: "Fuente de poder", case: "Gabinete", cooler: "Refrigeración",
};
export class QuoteError extends Error {
  constructor(message: string, public status = 422, public suggestions?: BudgetSuggestion[]) { super(message); }
}
const MIN_GPU_SCORE = 1000, MIN_GAMING_GPU_SCORE = 3000;
function num(p: Product, key: string) { return Number(p.specs[key]) || 0; }
function str(p: Product, key: string) { return String(p.specs[key] ?? ""); }
function capacity(value: string | undefined) {
  if (!value || value === "any") return 0;
  return parseInt(value) * (value.endsWith("tb") ? 1000 : 1);
}
function normalize(value: string) { return value.toUpperCase().replace(/[^A-Z0-9]/g, ""); }
function ramGB(p: Product) { return num(p, "capacity_total_capacity_value") / 1024; }
function memoryType(p: Product) {
  return str(p, p.category === "ram" ? "bus_bus_bus_type_name" : "memory_slots_mtype_itype_type_name");
}
function wifi(p: Product) { return /wi.?fi|802\.11/i.test(p.name + JSON.stringify(p.specs.ports)); }

// The source publishes some impossible scores (an i5-12400 with 236 points).
// Treat them as missing instead of ranking or comparing with them.
export function benchmarkScore(p: Product): number {
  if (p.category === "gpu") return num(p, "gpu_tdmark_time_spy_score");
  if (p.category !== "cpu") return 0;
  const score = num(p, "passmark_score"), cores = num(p, "total_core_count");
  const minimumPerCore = /^(AM5|LGA(1700|1851))$/.test(normalize(p.socket ?? "")) ? 1400 : 500;
  return cores && score < cores * minimumPerCore ? 0 : score;
}

export function specifications(p: Product) {
  switch (p.category) {
    case "cpu": return { socket: p.socket, cores: num(p,"total_core_count"), threads: num(p,"thread_count_value"),
      passmark: benchmarkScore(p), cinebenchSingle: num(p,"cinebench_r20_single_score"),
      tdpW: p.tdp, integratedGraphics: str(p,"graphics_name"), includedCooler: str(p,"cooler_name") };
    case "motherboard": return { socket: p.socket, memoryType: memoryType(p), ramSlots: num(p,"memory_slots_quantity"), format: p.format, wifi: wifi(p) };
    case "ram": return { capacityGB: ramGB(p), kitModules: num(p,"capacity_dimm_quantity_value"),
      memoryType: memoryType(p), format: str(p,"bus_bus_bus_format_name"), speedMHz: num(p,"bus_frequency_value") };
    case "gpu": return { vramGB: num(p,"memory_quantity_value") / 1024, timeSpy: num(p,"gpu_tdmark_time_spy_score"),
      tdpW: num(p,"gpu_tdp"), lengthMM: num(p,"length") };
    case "storage": return { capacityGB: num(p,"capacity_value"), interface: str(p,"ssd_type_bus_bus_with_version_bus_name"),
      connector: str(p,"ssd_type_connector_name"), readMBs: num(p,"sequential_read_speed") };
    case "psu": return { watts: num(p,"power_value"), certification: str(p,"certification_name") };
    case "case": return { motherboardFormat: str(p,"largest_motherboard_format_format_name"),
      maxGpuMM: num(p,"max_video_card_length"), maxCoolerMM: num(p,"max_cpu_cooler_height") };
    case "cooler": return { type: str(p,"type_name"), heightMM: num(p,"height"),
      sockets: [...new Set([...JSON.stringify(p.specs.grouped_sockets ?? []).matchAll(/"socket_name":"([^"]+)"/g)].map(m=>m[1]))] };
  }
}

export function matches(p: Product, f: BuilderFilters) {
  if (p.category === "cpu" && f.cpuPreference !== "any" && p.brand?.toLowerCase() !== f.cpuPreference) return false;
  if (p.category === "psu" && num(p,"certification_value") < 2) return false;
  if (p.category === "gpu" && f.gpuPreference !== "any") {
    if (f.gpuPreference === "nvidia" && !/geforce|nvidia/i.test(p.name)) return false;
    if (f.gpuPreference === "amd" && !/radeon|amd/i.test(p.name)) return false;
  }
  // Leave out cards without current drivers (GeForce 210, GT 710) and, for games, basic display adapters.
  if (p.category === "gpu" && benchmarkScore(p) > 0 && benchmarkScore(p) < (f.useCase === "gaming" ? MIN_GAMING_GPU_SCORE : MIN_GPU_SCORE)) return false;
  if (p.category === "ram" && (str(p,"bus_bus_bus_format_name") !== "DIMM" || p.specs.is_ecc === true || p.specs.is_fully_buffered === true || ramGB(p) * 4 < capacity(f.ramCapacity))) return false;
  if (p.category === "storage") {
    if (num(p,"capacity_value") < capacity(f.storageCapacity)) return false;
    const sata = /sata/i.test(str(p,"ssd_type_bus_bus_with_version_bus_name"));
    if (f.storageType === "sata" && !sata || f.storageType === "nvme" && sata) return false;
  }
  if (p.category === "motherboard" && f.wifiRequired && !wifi(p)) return false;
  if (p.category === "cooler" && f.coolingPreference !== "any") {
    const liquid = /líquida|liquida/i.test(str(p,"type_name"));
    if (liquid !== (f.coolingPreference === "liquid")) return false;
  }
  if (p.category === "case" && f.caseSize === "compact" && /^(ATX|E-ATX)$/i.test(str(p,"largest_motherboard_format_format_name"))) return false;
  return true;
}

// Keeps every CPU/GPU that nothing cheaper outperforms, plus the cheapest ones.
function bestValue(pool: Product[], limit: number): Product[] {
  const sorted = [...pool].sort((a, b) => a.priceCLP - b.priceCLP || benchmarkScore(b) - benchmarkScore(a));
  const front: Product[] = [];
  let best = -1;
  for (const p of sorted) if (benchmarkScore(p) > best) { front.push(p); best = benchmarkScore(p); }
  return [...new Set([...sorted.slice(0, 2), ...front.slice(-limit)])];
}
function groupBy<T>(items: T[], key: (item: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return [...groups.values()];
}

export function selectCandidates(f: BuilderFilters, catalog: Product[] = products): Product[] {
  const pool = relevantProducts(catalog, f).filter(p => p.priceCLP > 0 && p.priceCLP < f.budgetCLP * .7 && matches(p, f));
  const of = (category: ComponentCategory) => pool.filter(p => p.category === category);
  return [
    // A platform decides the board and memory price, so compare CPUs within each one.
    ...groupBy(of("cpu"), p => `${normalize(p.socket ?? "")}:${/no posee/i.test(str(p, "graphics_name"))}`).flatMap(group => bestValue(group, 8)),
    ...bestValue(of("gpu"), 14),
    ...groupBy(of("motherboard"), p => `${normalize(p.socket ?? "")}:${memoryType(p)}`)
      .flatMap(group => group.sort((a, b) => a.priceCLP - b.priceCLP).slice(0, 12)),
    ...(["ram", "storage", "psu", "case", "cooler"] as ComponentCategory[]).flatMap(of),
  ];
}

export function createQuote(content: string, f: BuilderFilters, candidates: Product[]): BuildQuote {
  const match = content.match(/\{[\s\S]*\}/);
  if (!match) throw new QuoteError("La respuesta del modelo no contiene una selección válida.");
  return assembleQuote(JSON.parse(match[0]), f, candidates);
}

type Choice = { id: unknown; reason: unknown; quantity?: unknown };
type Draft = { buildName?: unknown; summary?: unknown; upgradePath?: unknown; components?: Choice[] | Record<string, Choice | null> };
export function assembleQuote(result: Draft, f: BuilderFilters, candidates: Product[]): BuildQuote {
  if (typeof result.buildName !== "string" || typeof result.summary !== "string" || typeof result.upgradePath !== "string") {
    throw new QuoteError("La respuesta del modelo está incompleta.");
  }
  // Keyed selections prevent duplicate categories. Accept older array-shaped replies too.
  const selections: Record<string, Choice | null> = {};
  if (Array.isArray(result.components)) {
    for (const choice of result.components) {
      const p = candidates.find(p=>String(p.id)===String(choice?.id));
      if (!p) throw new QuoteError("El modelo eligió un producto fuera de los candidatos.");
      if (selections[p.category] && String(selections[p.category]?.id) !== String(p.id)) {
        throw new QuoteError(`Devuelve un único ID en el campo ${p.category}. Usa quantity para módulos de RAM.`);
      }
      selections[p.category] = choice;
    }
  } else if (result.components && typeof result.components === "object") {
    Object.assign(selections, result.components);
  } else throw new QuoteError("Falta la selección de componentes.");
  const chosen = new Map<ComponentCategory, {p: Product; quantity: number}>();
  const components: ComponentItem[] = [];
  for (const [category, choice] of Object.entries(selections)) {
    if (choice === null) continue;
    const source = candidates.find(p=>String(p.id)===String(choice?.id) && p.category===category);
    const quantity = Number(choice.quantity ?? 1);
    if (!source || typeof choice.reason !== "string") throw new QuoteError(`ID o motivo inválido en ${category}.`);
    if (!matches(source, f)) throw new QuoteError(`La pieza de ${labels[source.category]} no cumple las preferencias.`);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > (category === "ram" ? 4 : 1)) {
      throw new QuoteError("La cantidad de módulos de RAM debe ser un entero entre 1 y 4.");
    }
    chosen.set(source.category, {p:source,quantity});
    components.push({
      id: String(source.id), category: source.category, categoryLabel: labels[source.category], name: source.name,
      brand: source.brand || "", specs: Object.entries(specifications(source)).filter(([,v])=>v!==null && v!=="" && v!==0)
        .map(([k,v])=>`${k}: ${Array.isArray(v)?v.join(", "):v}`).join(" · "),
      priceCLP: source.priceCLP * quantity, quantity, store: source.store, affiliateUrl:source.solotodoUrl,
      aiReason: choice.reason, compatibilityNote:"Revisar soporte y versión de BIOS con el fabricante.",
    });
  }
  for (const category of ["cpu","motherboard","ram","storage","psu","case"] as ComponentCategory[]) {
    if (!chosen.has(category)) throw new QuoteError(`Falta el componente ${category}.`);
  }
  const cpu=chosen.get("cpu")!.p, board=chosen.get("motherboard")!.p, ram=chosen.get("ram")!, storage=chosen.get("storage")!.p;
  const gpu=chosen.get("gpu")?.p, psu=chosen.get("psu")!.p, chasis=chosen.get("case")!.p, cooler=chosen.get("cooler")?.p;
  if ((f.useCase === "gaming" || f.gpuPreference !== "any" || /no posee/i.test(str(cpu,"graphics_name"))) && !gpu) throw new QuoteError("Este equipo requiere una tarjeta de video.");
  if (/no posee/i.test(str(cpu,"cooler_name")) && !cooler) throw new QuoteError("Este procesador requiere un cooler adicional.");
  if (f.coolingPreference === "liquid" && !cooler) throw new QuoteError("Se requiere refrigeración líquida.");
  if (cpu.socket && board.socket && normalize(cpu.socket)!==normalize(board.socket)) throw new QuoteError("CPU y placa madre deben compartir socket.");
  const ramType=memoryType(ram.p), boardType=memoryType(board);
  if (ramType && boardType && ramType!==boardType) throw new QuoteError("RAM y placa madre deben compartir DDR4 o DDR5.");
  if (ramGB(ram.p)*ram.quantity < capacity(f.ramCapacity)) throw new QuoteError("La cantidad total de RAM es menor a la solicitada.");
  if (num(ram.p,"capacity_dimm_quantity_value")*ram.quantity > num(board,"memory_slots_quantity")) throw new QuoteError("Los módulos exceden las ranuras de RAM.");
  if (num(storage,"capacity_value") < capacity(f.storageCapacity)) throw new QuoteError("El almacenamiento es menor al solicitado.");
  const boardHeight=num(board,"format_format_height"), boardWidth=num(board,"format_format_width");
  const caseHeight=num(chasis,"largest_motherboard_format_format_height"), caseWidth=num(chasis,"largest_motherboard_format_format_width");
  if ((boardHeight && caseHeight && boardHeight>caseHeight) || (boardWidth && caseWidth && boardWidth>caseWidth)) throw new QuoteError("La placa madre no cabe en el gabinete.");
  if (cooler) {
    const sockets=(specifications(cooler) as {sockets:string[]}).sockets;
    if (sockets.length && cpu.socket && !sockets.some(socket=>normalize(socket)===normalize(cpu.socket!))) throw new QuoteError("El cooler no admite el socket del procesador.");
  }
  const checks: CompatibilityCheck[] = [
    {title:"Socket",status:cpu.socket&&board.socket?"valid":"warning",detail:cpu.socket&&board.socket?`${cpu.socket} en CPU y placa madre.`:"Socket pendiente de verificar."},
    {title:"Memoria",status:ramType&&boardType?"valid":"warning",detail:`${ramGB(ram.p)*ram.quantity} GB ${ramType}. ${ram.quantity} unidad(es) del producto seleccionado.`},
  ];
  const cpuTdp=num(cpu,"tdp"), gpuTdp=gpu?num(gpu,"gpu_tdp"):0;
  const totalTdpWatts=cpuTdp && (!gpu||gpuTdp) ? cpuTdp+gpuTdp+75 : 0;
  const recommendedPsuWatts=totalTdpWatts?Math.ceil(totalTdpWatts*1.35/50)*50:0;
  if (recommendedPsuWatts && num(psu,"power_value") < recommendedPsuWatts) throw new QuoteError(`Elige fuente de al menos ${recommendedPsuWatts}W.`);
  if (gpu && num(gpu,"length") && num(chasis,"max_video_card_length") && num(gpu,"length") > num(chasis,"max_video_card_length")) throw new QuoteError("La GPU supera el largo admitido por el gabinete.");
  if (cooler && !/líquida/i.test(str(cooler,"type_name")) && num(cooler,"height") && num(chasis,"max_cpu_cooler_height") && num(cooler,"height")>num(chasis,"max_cpu_cooler_height")) throw new QuoteError("El cooler supera la altura admitida por el gabinete.");
  checks.push({title:"Alimentación",status:recommendedPsuWatts?"valid":"warning",detail:recommendedPsuWatts?`Estimación con 75W auxiliares y margen de 35%. Fuente mínima sugerida: ${recommendedPsuWatts}W.`:"Falta información para estimar el consumo."},
    {title:"Comprobaciones pendientes",status:"warning",detail:"Verificar BIOS, conectores eléctricos, montaje de refrigeración e interfaces con las fichas del fabricante."});
  const actualCostCLP=components.reduce((sum,item)=>sum+item.priceCLP,0);
  if (actualCostCLP>f.budgetCLP) throw new QuoteError(`Total ${actualCostCLP} excede ${f.budgetCLP}. Reduce el costo manteniendo los requisitos.`);
  return {buildName:result.buildName,targetUse:f.useCase,totalBudgetCLP:f.budgetCLP,actualCostCLP,
    performanceSummary:result.summary,executiveSummary:result.summary,totalTdpWatts,recommendedPsuWatts,
    compatibilityScore:0,pros:[],upgradePath:result.upgradePath,components,compatibilityChecks:checks};
}


export interface Configuration {
  option: number;
  quote: BuildQuote;
  score: number;
}

// Score at which more CPU/GPU stops being noticeable for each use, and how much
// each part matters. Past the reference the money goes to memory, storage or
// stays in the buyer's pocket.
const goals: Record<BuilderFilters["useCase"], {
  cpu: number; gpu: number; weights: { cpu: number; gpu: number; ram: number; storage: number }; thrift: number;
}> = {
  office: { cpu: 20000, gpu: 1, weights: { cpu: .7, gpu: 0, ram: .2, storage: .1 }, thrift: .3 },
  home_study: { cpu: 26000, gpu: 1, weights: { cpu: .7, gpu: 0, ram: .2, storage: .1 }, thrift: .3 },
  creative: { cpu: 60000, gpu: 25000, weights: { cpu: .4, gpu: .25, ram: .25, storage: .1 }, thrift: .1 },
  gaming: { cpu: 34000, gpu: 28000, weights: { cpu: .22, gpu: .56, ram: .15, storage: .07 }, thrift: .1 },
  dev_data: { cpu: 60000, gpu: 25000, weights: { cpu: .45, gpu: .15, ram: .3, storage: .1 }, thrift: .1 },
};
export function capacityTargets(f: BuilderFilters) {
  const light = f.useCase === "office" || f.useCase === "home_study";
  const heavy = f.useCase === "creative" || f.useCase === "dev_data";
  const ram = light ? 16 : heavy ? (f.budgetCLP >= 2400000 ? 64 : f.budgetCLP >= 1100000 ? 32 : 16) : f.budgetCLP >= 1500000 ? 32 : 16;
  const storage = light ? 1000 : f.budgetCLP >= 1800000 ? 2000 : 1000;
  return { ram: Math.max(ram, capacity(f.ramCapacity)), storage: Math.max(storage, capacity(f.storageCapacity)) };
}
// Without a stated minimum, still avoid a PC that cannot run a current system.
const MIN_RAM_GB = 8, MIN_STORAGE_GB = 240;

type RamOption = { p: Product; quantity: number; gb: number; cost: number };
function ramOptions(board: Product, pool: Product[], f: BuilderFilters, target: number): RamOption[] {
  const minimum = Math.max(MIN_RAM_GB, capacity(f.ramCapacity)), slots = num(board, "memory_slots_quantity");
  const best = new Map<number, RamOption & { rank: number }>();
  for (const p of pool) {
    if (memoryType(p) !== memoryType(board) || !ramGB(p)) continue;
    const kit = num(p, "capacity_dimm_quantity_value") || 1;
    for (const quantity of [1, 2, 4]) {
      const gb = ramGB(p) * quantity, modules = kit * quantity;
      if (gb < minimum || gb > Math.max(target, minimum) * 1.5 || modules > slots) continue;
      const cost = p.priceCLP * quantity;
      // Two modules run in dual channel; prefer them unless they cost clearly more.
      const rank = cost * (modules === 2 ? 1 : 1.08), current = best.get(gb);
      if (!current || rank < current.rank) best.set(gb, { p, quantity, gb, cost, rank });
    }
  }
  return [...best.values()];
}
// Cheapest drive for each capacity, without those a cheaper drive already beats.
function cheapestByCapacity(pool: Product[], minimum: number): Product[] {
  const front: Product[] = [];
  const sorted = pool.filter(p => num(p, "capacity_value") >= minimum)
    .sort((a, b) => a.priceCLP - b.priceCLP || num(b, "capacity_value") - num(a, "capacity_value"));
  for (const p of sorted) if (!front.length || num(p, "capacity_value") > num(front.at(-1)!, "capacity_value")) front.push(p);
  return front;
}

export function reasonsFor(chosen: Map<ComponentCategory, { p: Product; quantity: number }>, f: BuilderFilters): Record<string, string> {
  const cpu = chosen.get("cpu")!.p, gpu = chosen.get("gpu")?.p, board = chosen.get("motherboard")!.p, ram = chosen.get("ram")!;
  const storage = chosen.get("storage")!.p, psu = chosen.get("psu")!.p;
  const cores = num(cpu, "total_core_count"), modules = (num(ram.p, "capacity_dimm_quantity_value") || 1) * ram.quantity;
  return {
    cpu: `${cores ? `${cores} núcleos` : "Procesador"}${gpu ? "" : " con gráficos integrados: no necesitas tarjeta de video"}.`,
    gpu: gpu ? (f.useCase === "gaming" ? "Concentra la mayor parte del presupuesto porque define el rendimiento en juegos."
      : /no posee/i.test(str(cpu, "graphics_name")) ? "Entrega la salida de video que este procesador no incluye." : "Acelera el software que aprovecha la tarjeta de video.") : "",
    motherboard: `Compatible con el socket ${cpu.socket ?? "del procesador"} y memoria ${memoryType(board) || "del equipo"}.`,
    ram: `${ramGB(ram.p) * ram.quantity} GB en total${modules === 2 ? ", en doble canal" : modules === 1 ? ", con una ranura libre para ampliar" : ""}.`,
    storage: `${num(storage, "capacity_value") >= 1000 ? `${num(storage, "capacity_value") / 1000} TB` : `${num(storage, "capacity_value")} GB`} de los más económicos con esa capacidad.`,
    psu: `${num(psu, "power_value")} W, con margen sobre el consumo estimado.`,
    case: "Admite la placa y las medidas conocidas de las piezas elegidas.",
    cooler: f.coolingPreference === "liquid" ? "Refrigeración líquida compatible con el socket, como pediste." : "Necesario: este procesador no incluye disipador.",
  };
}

export function prepareConfigurations(f: BuilderFilters, candidates: Product[], objective: "value" | "cost" = "value"): Configuration[] {
  const of = (category: ComponentCategory) => candidates.filter(p => p.category === category).sort((a, b) => a.priceCLP - b.priceCLP);
  const cpus = of("cpu"), gpus = of("gpu"), allBoards = of("motherboard"), rams = of("ram"), psus = of("psu"), cases = of("case");
  const coolers = of("cooler").map(p => ({ p, sockets: (specifications(p) as { sockets: string[] }).sockets.map(normalize) }));
  const storages = cheapestByCapacity(of("storage"), Math.max(MIN_STORAGE_GB, capacity(f.storageCapacity)));
  const goal = goals[f.useCase], target = capacityTargets(f), light = f.useCase === "office" || f.useCase === "home_study";
  const ramByBoard = new Map(allBoards.map(board => [board.id, ramOptions(board, rams, f, target.ram)]));
  const drafts: { chosen: Map<ComponentCategory, { p: Product; quantity: number }>; score: number; cost: number }[] = [];
  for (const cpu of cpus) {
    const noGraphics = /no posee/i.test(str(cpu, "graphics_name"));
    const needsGpu = f.useCase === "gaming" || f.gpuPreference !== "any" || noGraphics;
    const needsCooler = /no posee/i.test(str(cpu, "cooler_name")) || f.coolingPreference === "liquid";
    const cooler = needsCooler ? coolers.find(({ p, sockets }) => (num(cpu, "tdp") <= 100 || p.priceCLP >= 30000) && sockets.includes(normalize(cpu.socket ?? "")))?.p : undefined;
    if (needsCooler && !cooler) continue;
    // Expensive processors deserve a board with matching power delivery.
    const boards = allBoards.filter(p => cpu.socket && p.socket && normalize(cpu.socket) === normalize(p.socket) &&
      (objective === "cost" || p.priceCLP >= Math.min(cpu.priceCLP * .25, 130000)));
    const boardOptions = groupBy(boards, memoryType).flatMap(group => group.slice(0, 3));
    const cpuPart = goal.weights.cpu * Math.min(1, benchmarkScore(cpu) / goal.cpu);
    for (const board of boardOptions) for (const gpu of needsGpu ? gpus : light ? [undefined] : [undefined, ...gpus]) {
      const watts = Math.max(450, (num(cpu, "tdp") + (gpu ? num(gpu, "gpu_tdp") : 0) + 75) * 1.35);
      const psu = psus.find(p => num(p, "power_value") >= watts);
      const chassis = cases.find(p =>
        num(p, "largest_motherboard_format_format_height") >= num(board, "format_format_height") &&
        num(p, "largest_motherboard_format_format_width") >= num(board, "format_format_width") &&
        (!gpu || !num(gpu, "length") || num(p, "max_video_card_length") >= num(gpu, "length")) &&
        (!cooler || /líquida/i.test(str(cooler, "type_name")) || !num(cooler, "height") || num(p, "max_cpu_cooler_height") >= num(cooler, "height")));
      if (!psu || !chassis) continue;
      const base = [cpu, board, psu, chassis, gpu, cooler].reduce((sum, p) => sum + (p?.priceCLP ?? 0), 0);
      const gpuPart = gpu ? goal.weights.gpu * Math.min(1, benchmarkScore(gpu) / goal.gpu) : 0;
      let best: (typeof drafts)[number] | undefined;
      for (const ram of ramByBoard.get(board.id)!) for (const storage of storages) {
        const cost = base + ram.cost + storage.priceCLP;
        if (cost > f.budgetCLP) continue;
        const score = objective === "cost" ? -cost : cpuPart + gpuPart +
          goal.weights.ram * Math.min(1, ram.gb / target.ram) +
          goal.weights.storage * Math.min(1, num(storage, "capacity_value") / target.storage) - goal.thrift * cost / f.budgetCLP;
        if (best && score <= best.score) continue;
        const parts: [ComponentCategory, Product | undefined, number][] = [["cpu", cpu, 1], ["motherboard", board, 1], ["ram", ram.p, ram.quantity],
          ["storage", storage, 1], ["psu", psu, 1], ["case", chassis, 1], ["gpu", gpu, 1], ["cooler", cooler, 1]];
        best = { score, cost, chosen: new Map(parts.flatMap(([category, p, quantity]) => p ? [[category, { p, quantity }] as const] : [])) };
      }
      if (best) drafts.push(best);
    }
  }
  drafts.sort((a, b) => b.score - a.score || a.cost - b.cost);
  const configurations: Configuration[] = [];
  const seen = new Set<string>();
  for (const { chosen, score } of drafts) {
    const key = `${chosen.get("cpu")!.p.id}-${chosen.get("gpu")?.p.id ?? ""}`;
    if (seen.has(key)) continue;
    const reasons = reasonsFor(chosen, f);
    try {
      const quote = assembleQuote({ buildName: "Configuración compatible", summary: "", upgradePath: "",
        components: Object.fromEntries([...chosen].map(([category, { p, quantity }]) => [category, { id: p.id, quantity, reason: reasons[category] }])),
      }, f, candidates);
      seen.add(key);
      configurations.push({ option: configurations.length + 1, quote, score });
    } catch (error) {
      if (!(error instanceof QuoteError)) throw error;
    }
    if (configurations.length === (objective === "cost" ? 1 : 8)) break;
  }
  return configurations;
}
