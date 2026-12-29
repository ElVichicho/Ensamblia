import { randomUUID } from "node:crypto";
import reference from "@/data/solotodo-catalog.json";
import { products } from "./quote-selection";
import type { Snapshot } from "./catalog-snapshot";
import { catalogSource } from "./catalog-source";
import { catalogRpc } from "./supabase-catalog";
import { limitCatalog } from "./companies";
export type CatalogStatus = "current" | "stale" | "unconfigured" | "unavailable";
export type DailyCatalog = { snapshot: Snapshot; status: CatalogStatus };
export function catalogDay(date: number | string) {
  return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Santiago",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(date));
}
const fallback: Snapshot = {updatedAt:reference.updatedAt,products,offers:{}};
export function catalogIsCurrent(updatedAt:string,now=Date.now()) {
  const expected=new Date(now);expected.setUTCHours(9,0,0,0);
  if(now<expected.getTime())expected.setUTCDate(expected.getUTCDate()-1);
  // An explicit recovery published earlier on the scheduled day also counts.
  return catalogDay(updatedAt)>=catalogDay(expected.getTime());
}
export function validateSnapshot(value: unknown): Snapshot {
  const snapshot=value as Snapshot;
  if (!snapshot || !Number.isFinite(Date.parse(snapshot.updatedAt)) || !Array.isArray(snapshot.products) || !snapshot.products.length || !snapshot.offers) throw new Error("Invalid catalog snapshot");
  return snapshot;
}
// The catalog changes once a day, so each server instance keeps it for a few
// minutes. Simultaneous visits share one read; a failed read keeps the last copy.
const CACHE_MS = 5 * 60_000, RETRY_MS = 20_000;
type Cached = { key: string; snapshot: Snapshot | null; until: number };
let cached: Cached | undefined, pending: { key: string; read: Promise<Cached> } | undefined;
export function clearCatalogCache() { cached = undefined; pending = undefined; }
async function readCatalog(rpc: NonNullable<ReturnType<typeof catalogRpc>>, key: string): Promise<Cached> {
  try {
    const data=await rpc<Snapshot|null>("get_catalog_snapshot");
    return {key,snapshot:data?validateSnapshot(data):null,until:Date.now()+(data?CACHE_MS:RETRY_MS)};
  } catch(error) {
    if (cached?.key!==key || !cached.snapshot) throw error;
    return {...cached,until:Date.now()+RETRY_MS};
  }
}
// Reads only: visitors cannot trigger requests to a source API.
// `fresh` skips the copy, for a client that already saw a newer version.
export async function getDailyCatalog({fresh=false}: {fresh?: boolean} = {}): Promise<DailyCatalog> {
  try {
    const rpc=catalogRpc();
    if (!rpc) return {snapshot:fallback,status:"unconfigured"};
    const key=process.env.SUPABASE_URL!;
    let entry=cached;
    if (fresh || !entry || entry.key!==key || entry.until<=Date.now()) {
      if (pending?.key!==key) {
        const read=readCatalog(rpc,key);
        const current={key,read};
        pending=current;
        read.then(value=>{if(pending===current)cached=value;},()=>undefined).finally(()=>{if(pending===current)pending=undefined;});
      }
      entry=await pending!.read;
    }
    if (!entry.snapshot) return {snapshot:fallback,status:"stale"};
    return {snapshot:entry.snapshot,status:catalogIsCurrent(entry.snapshot.updatedAt)?"current":"stale"};
  } catch { return {snapshot:fallback,status:"unavailable"}; }
}
type SyncDependencies = { rpc: NonNullable<ReturnType<typeof catalogRpc>>; refresh: () => Promise<Snapshot>; owner?: string };
export async function synchronizeCatalog({rpc,refresh,owner=randomUUID()}: SyncDependencies) {
  const claimed=await rpc<boolean>("claim_catalog_sync",{p_owner:owner});
  if (!claimed) return {status:"already_attempted" as const};
  let stage="download";
  try {
    const fresh=validateSnapshot(await refresh());
    stage="selection";
    const snapshot=limitCatalog(fresh);
    stage="publication";
    await rpc("publish_catalog",{p_owner:owner,p_snapshot:snapshot});
    return {status:"published" as const,count:snapshot.products.length,updatedAt:snapshot.updatedAt};
  } catch(error) {
    console.error("Catalog sync failed",{stage,code:error instanceof Error&&error.message.startsWith("Catalog database request failed")?error.message:"SOURCE_OR_VALIDATION_FAILED"});
    await rpc("fail_catalog_sync",{p_owner:owner}).catch(()=>undefined);
    throw new Error("Catalog synchronization failed; previous version retained");
  }
}
export async function runDailySync() {
  const rpc=catalogRpc(true);
  if (!rpc) throw new Error("Catalog write credentials are not configured");
  const result=await synchronizeCatalog({rpc,refresh:catalogSource.fetchSnapshot});
  clearCatalogCache();
  return result;
}
