// Fixed-window limit kept in memory. Each server instance counts on its own, so it
// stops bursts and loops from one visitor; a global limit belongs in Vercel's firewall.
type Window = { count: number; resetAt: number };
const windows = new Map<string, Window>();
const MAX_KEYS = 5000;

export function takeToken(key: string, limit: number, windowMs = 60_000, now = Date.now()): { allowed: boolean; retryAfter: number } {
  let current = windows.get(key);
  if (!current || current.resetAt <= now) {
    if (windows.size >= MAX_KEYS) {
      for (const [id, item] of windows) if (item.resetAt <= now) windows.delete(id);
      if (windows.size >= MAX_KEYS) windows.delete(windows.keys().next().value!);
    }
    current = { count: 0, resetAt: now + windowMs };
    windows.set(key, current);
  }
  current.count++;
  return { allowed: current.count <= limit, retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
}

// Vercel overwrites these headers, so a visitor cannot choose their own address there.
export function clientAddress(headers: Headers): string {
  return headers.get("x-real-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
}
