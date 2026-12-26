type CacheEntry = { value: unknown; expiresAt: number };

const MAX_ENTRIES = 500;
const store = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<unknown>>();
let generation = 0;

// Short-lived, process-local in-memory cache with single-flight de-duplication.
// Public catalogue/search reads are identical for every shopper, so concurrent
// requests for the same query share one database round-trip. For multi-instance
// deployments, replace this backing store with a shared cache (e.g. Redis).
export function cached<T>(key: string, ttlMs: number, compute: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const existing = store.get(key);
  if (existing) {
    if (existing.expiresAt > now) {
      store.delete(key);
      store.set(key, existing);
      return Promise.resolve(existing.value as T);
    }
    store.delete(key);
  }
  const pending = inFlight.get(key);
  if (pending) return pending as Promise<T>;

  const startedAt = generation;
  const promise: Promise<T> = compute()
    .then((value) => {
      if (startedAt === generation) {
        store.set(key, { value, expiresAt: Date.now() + ttlMs });
        if (store.size > MAX_ENTRIES) {
          const oldest = store.keys().next().value;
          if (oldest !== undefined) store.delete(oldest);
        }
      }
      return value;
    })
    .finally(() => {
      if (inFlight.get(key) === promise) inFlight.delete(key);
    });
  inFlight.set(key, promise);
  return promise;
}

function notifyFrontendRevalidate(tags: readonly string[]): void {
  const secret = process.env.REVALIDATE_SECRET;
  const baseUrl = (process.env.FRONTEND_REVALIDATE_URL ?? process.env.APP_URL ?? "").replace(
    /\/$/,
    "",
  );
  if (!secret || !baseUrl) return;

  void fetch(`${baseUrl}/api/revalidate`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-revalidate-secret": secret,
    },
    body: JSON.stringify({ tags }),
    signal: AbortSignal.timeout(2000),
  }).catch((error: unknown) => {
    console.warn("[cache] frontend revalidation webhook failed", error);
  });
}

// Called after catalogue, inventory, order, return, or review mutations so
// shoppers do not see stale data. When REVALIDATE_SECRET is configured, also
// triggers on-demand Next.js Data Cache revalidation for public SSR routes.
export function invalidateCatalogCache(
  tags: readonly string[] = ["catalog"],
): void {
  generation += 1;
  store.clear();
  inFlight.clear();
  notifyFrontendRevalidate(tags);
}
