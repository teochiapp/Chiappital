import config from '../config/environment';
import apiService from './apiService';

const cache = new Map();
const TTL = 86400000;
const STORAGE_KEY = 'chiappital_fundamentals_v1';
try {
  const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
  for (const [symbol, row] of stored) {
    if (row?.status === 'ok' && row.fetchedAt <= Date.now() && Date.now() - row.fetchedAt < 7 * TTL) cache.set(symbol, row);
  }
} catch { /* Storage is optional; fundamentals contain only public company data. */ }

export function cachedFundamentals(symbols) {
  return Object.fromEntries(symbols.filter(s => cache.has(s) && Date.now() - cache.get(s).fetchedAt < 7 * TTL).map(s => {
    const row = cache.get(s);
    return [s, { ...row, stale: row.stale || Date.now() - row.fetchedAt >= TTL }];
  }));
}

export async function loadFundamentals(symbols, accountType, { force = false, signal, onBatch = () => {} } = {}) {
  const missing = symbols.filter(s => {
    const row = cache.get(s);
    const ttl = row?.status === 'ok' ? TTL : row?.status === 'unavailable' ? 3600000 : 60000;
    return force || !row || row.stale || Date.now() - row.fetchedAt >= ttl;
  });
  for (let i = 0; i < missing.length; i += 8) {
    signal?.throwIfAborted();
    const batch = missing.slice(i, i + 8);
    const response = await fetch(`${config.API_URL}/api/fundamentals`, {
      method: 'POST', headers: apiService.getHeaders(), signal: AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(50000)]),
      body: JSON.stringify({ accountType, symbols: batch, force })
    });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 401) apiService.clearToken();
      throw new Error(typeof data.error === 'string' ? data.error : 'No pudimos consultar los fundamentales.');
    }
    signal?.throwIfAborted();
    const rows = Object.fromEntries(batch.map(symbol => {
      const row = data.instruments?.[symbol];
      if (!row) { cache.delete(symbol); return [symbol, { symbol, status: 'removed', metrics: {} }]; }
      const previous = cache.get(symbol);
      const result = row.status !== 'ok' && previous?.status === 'ok' && Date.now() - previous.fetchedAt < 7 * TTL
        ? { ...previous, stale: true, reason: row.reason } : row;
      cache.set(symbol, result);
      return [symbol, result];
    }));
    onBatch(rows);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...cache.entries()].filter(([, row]) => row.status === 'ok').slice(-200))); } catch { /* Optional cache. */ }
  }
  return cachedFundamentals(symbols);
}
