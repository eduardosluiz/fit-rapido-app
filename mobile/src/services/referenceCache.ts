// Short-lived reference data only. Never use for access checks or purchase state.
export class ReferenceCache {
  private scope: string | null | undefined;
  private values = new Map<string, { value: unknown; expires: number }>();
  private pending = new Map<string, Promise<unknown>>();

  clear() {
    this.values.clear();
    this.pending.clear();
  }

  async get<T>(scope: string | null, key: string, load: () => Promise<T>, ttl = 60_000): Promise<T> {
    if (this.scope !== scope) { this.clear(); this.scope = scope; }
    for (const [id, entry] of this.values) if (entry.expires <= Date.now()) this.values.delete(id);
    const hit = this.values.get(key);
    if (hit && hit.expires > Date.now()) return hit.value as T;
    const running = this.pending.get(key);
    if (running) return running as Promise<T>;
    const task = load().then(value => {
      if (this.pending.get(key) === task) {
        if (this.values.size >= 100 && !this.values.has(key)) this.values.delete(this.values.keys().next().value!);
        this.values.set(key, { value, expires: Date.now() + ttl });
      }
      return value;
    }).finally(() => {
      if (this.pending.get(key) === task) this.pending.delete(key);
    });
    this.pending.set(key, task);
    return task;
  }
}
