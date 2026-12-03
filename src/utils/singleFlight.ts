/**
 * Lets an action run once at a time. A second call made while the first is still running is ignored (it returns undefined) instead of
 * sending the request again: a double click, Enter pressed twice, a retry on a slow connection. Unlike disabling a button, this answers
 * at once, before the screen has re-rendered, and it covers every way the action can be started.
 */
export interface SingleFlight {
  readonly busy: boolean;
  /** The task calls `keepBusy` when what it did must never be repeated: the action then stays closed after it finishes */
  run<T>(task: (keepBusy: () => void) => Promise<T>): Promise<T | undefined>;
}

export function createSingleFlight(): SingleFlight {
  let busy = false;
  return {
    get busy() {
      return busy;
    },
    async run<T>(task: (keepBusy: () => void) => Promise<T>): Promise<T | undefined> {
      if (busy) return undefined;
      busy = true;
      let keep = false;
      try {
        return await task(() => { keep = true; });
      } finally {
        busy = keep; // freed also after a failure, so the user can try again
      }
    },
  };
}

export interface KeyStore {
  getItem(name: string): string | null;
  setItem(name: string, value: string): void;
  removeItem(name: string): void;
}

/**
 * The key that stands for one create request. The very same request keeps its key, even after the page is reloaded (the answer to the
 * first try may have been lost), so the server returns what it already made. A changed request gets a new key.
 */
export function keyForAttempt(store: KeyStore, name: string, body: string, make: () => string): string {
  try {
    const saved = JSON.parse(store.getItem(name) || "null") as { body?: string; key?: string } | null;
    if (saved?.body === body && saved.key) return saved.key;
  } catch { /* unreadable: a new key */ }
  const key = make();
  try { store.setItem(name, JSON.stringify({ body, key })); } catch { /* storage blocked: the key then lasts only this attempt */ }
  return key;
}
