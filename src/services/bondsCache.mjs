// One persisted public snapshot, one in-flight request and one ticker index for all views.
export function createBondsCache({ request, storage, now = Date.now }) {
  const key = 'chiappital_bonds_v1';
  const freshTTL = 60000;
  const staleTTL = 15 * 60000;
  let snapshot = null;
  let pending = null;
  let lastAttempt = -Infinity;
  let lastError = null;
  let index = new Map();
  let catalog = [];
  function install(data) {
    snapshot = data;
    index = new Map(data.bonds.map(bond => [bond.ticker.toUpperCase(), bond]));
    catalog = data.bonds;
  }
  try {
    const saved = JSON.parse(storage?.getItem(key) || 'null');
    if (saved?.status === 'ok' && Array.isArray(saved.bonds) && Number.isFinite(saved.fetchedAt)
      && saved.bonds.every(bond => typeof bond?.ticker === 'string')) install(saved);
  } catch { /* Storage may be unavailable or full. */ }

  function age() { return snapshot ? now() - snapshot.fetchedAt : Infinity; }
  function usable() { return age() >= 0 && age() < staleTTL; }
  return {
    peek: () => snapshot,
    catalog: () => catalog,
    find(symbol) {
      const ticker = String(symbol || '').trim().toUpperCase();
      return index.get(ticker) || (ticker.endsWith('.BA') ? index.get(ticker.slice(0, -3)) : null) || null;
    },
    async load({ force = false } = {}) {
      if (pending) return pending;
      if (!lastError && usable() && !snapshot.stale && ((!force && age() < freshTTL) || now() - lastAttempt < 5000)) return snapshot;
      // A failing provider must not be retried once for each portfolio ticker / keystroke.
      if (lastError && now() - lastAttempt < 30000) {
        if (lastError.status !== 401 && usable()) return { ...snapshot, stale: true };
        throw lastError;
      }
      lastAttempt = now();
      pending = (async () => {
        try {
          const data = await request();
          if (data?.status !== 'ok' || !Array.isArray(data.bonds)
            || data.bonds.some(bond => typeof bond?.ticker !== 'string') || !Number.isFinite(data.fetchedAt)) {
            throw new Error('La fuente devolvió un formato inesperado.');
          }
          install(data);
          lastError = data.stale ? new Error('La fuente no pudo actualizarse.') : null;
          try { storage?.setItem(key, JSON.stringify(data)); } catch { /* Memory cache remains usable. */ }
          return data;
        } catch (error) {
          lastError = error;
          if (error.status !== 401 && usable()) {
            install({ ...snapshot, stale: true });
            try { storage?.setItem(key, JSON.stringify(snapshot)); } catch { /* Memory remains usable. */ }
            return snapshot;
          }
          throw error;
        }
      })().finally(() => { pending = null; });
      return pending;
    },
  };
}

export function withAbort(promise, signal) {
  if (!signal) return promise;
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException('Consulta cancelada', 'AbortError'));
    if (signal.aborted) { abort(); return; }
    signal.addEventListener('abort', abort, { once: true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}
