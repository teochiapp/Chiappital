import config from '../config/environment';
import { createBondsCache, withAbort } from './bondsCache.mjs';
import { createBondQuotes } from '../utils/bondQuotes.mjs';

async function requestBonds() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(`${config.API_URL}/api/bonds`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('st_token') || ''}` },
      signal: controller.signal,
    });
    if (response.status === 401) {
      const error = new Error('Tu sesión expiró. Volvé a iniciar sesión para consultar los bonos.');
      error.status = 401;
      throw error;
    }
    if (!response.ok) throw new Error('No pudimos consultar CompararFondos. Probá actualizar en unos minutos.');
    const data = await response.json();
    if (data.status !== 'ok' || !Array.isArray(data.bonds)) throw new Error('La fuente devolvió un formato inesperado.');
    return data;
  } finally { clearTimeout(timeout); }
}

let storage;
try { storage = window.localStorage; } catch { /* Cache works in memory as well. */ }
const cache = createBondsCache({ request: requestBonds, storage });
let indexedSnapshot;
let indexedQuotes;

function indexSnapshot(data = cache.peek()) {
  if (!indexedQuotes || data !== indexedSnapshot) {
    indexedSnapshot = data;
    indexedQuotes = createBondQuotes(data);
  }
  return indexedQuotes;
}

export function fetchBonds({ signal, force = false } = {}) {
  return withAbort(cache.load({ force }), signal);
}

export function getBondSymbols() { return indexSnapshot().symbols; }

export function isKnownBond(symbol) { return Boolean(cache.find(symbol)); }

export function getCachedBondQuote(symbol) { return indexSnapshot().find(symbol); }

export async function getBondQuotes(symbols, { force = false } = {}) {
  let data;
  try { data = await fetchBonds({ force }); }
  catch {
    // Keep instrument identity beyond expiry so a known bond never falls through to an equity provider.
    const indexed = indexSnapshot();
    return Object.fromEntries(symbols.filter(isKnownBond).map(symbol => [symbol.toUpperCase(),
      { ...indexed.find(symbol), price: null, changePercent: null, stale: true }]));
  }
  const indexed = indexSnapshot(data);
  return Object.fromEntries(symbols.map(symbol => [symbol.toUpperCase(), indexed.find(symbol)]).filter(([, quote]) => quote));
}
