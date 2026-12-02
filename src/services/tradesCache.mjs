// Shared by portfolio readers. Entries are scoped to the session and account.
export function createTradesCache({ request, now = Date.now, ttl = 30000 }) {
  const entries = new Map();
  return {
    peek(key) { return entries.get(key)?.data; },
    clear() { entries.clear(); },
    async load(key, { force = false } = {}) {
      let entry = entries.get(key);
      if (entry?.pending) return entry.pending;
      if (!force && entry?.data && now() - entry.at < ttl) return entry.data;
      entry = { data: entry?.data, at: entry?.at };
      entries.set(key, entry);
      entry.pending = request(key).then(data => {
        if (entries.get(key) === entry) { entry.data = data; entry.at = now(); }
        return data;
      }).finally(() => { entry.pending = null; });
      return entry.pending;
    }
  };
}
