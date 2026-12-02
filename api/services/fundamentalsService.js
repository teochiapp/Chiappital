const DAY = 86400000;
const METRICS = {
  pe: 'peTTM', forwardPe: 'forwardPE', revenueGrowth: 'revenueGrowthTTMYoy',
  netMargin: 'netProfitMarginTTM', roe: 'roeTTM', debtEquity: 'totalDebt/totalEquityQuarterly',
  peg: 'pegTTM', evEbitda: 'evEbitdaTTM', priceSales: 'psTTM', priceBook: 'pb',
  eps: 'epsTTM', operatingMargin: 'operatingMarginTTM', epsGrowth: 'epsGrowthTTMYoy',
  dividendYield: 'dividendYieldIndicatedAnnual', marketCap: 'marketCapitalization', currentRatio: 'currentRatioQuarterly'
};

function latestPeriod(series = []) {
  return series.map(row => row.period).filter(p => /^\d{4}-\d{2}-\d{2}$/.test(p || '')).sort().at(-1) || null;
}

function normalizeFundamentals(symbol, payload, fetchedAt) {
  const raw = payload?.metric;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid fundamentals response');
  const metrics = Object.fromEntries(Object.entries(METRICS).map(([key, field]) => {
    const value = raw[field];
    return [key, typeof value === 'number' && Number.isFinite(value) ? value : null];
  }));
  // Finnhub reports capitalisation in millions; all other fields retain source units.
  if (metrics.marketCap !== null) metrics.marketCap *= 1000000;
  const quarterly = payload.series?.quarterly || {};
  return {
    symbol, source: 'Finnhub', fetchedAt, stale: false,
    status: Object.values(metrics).some(v => v !== null) ? 'ok' : 'unavailable',
    metrics, earningsNegative: metrics.eps !== null && metrics.eps <= 0,
    periods: { debtEquity: latestPeriod(quarterly.totalDebtToEquity), currentRatio: latestPeriod(quarterly.currentRatio) }
  };
}

function createFundamentalsService({ fetchImpl = global.fetch, now = Date.now, apiKey = () => process.env.FINNHUB_API_KEY } = {}) {
  const cache = new Map();
  const pending = new Map();
  let cooldownUntil = 0;
  async function get(symbol, { force = false } = {}) {
    const cached = cache.get(symbol);
    const age = cached ? now() - cached.value.fetchedAt : Infinity;
    if (cached && (now() < cached.retryAt || (cached.value.status === 'ok' && !cached.value.stale && age < DAY && !force))) return cached.value;
    if (pending.has(symbol)) return pending.get(symbol);
    const task = (async () => {
      try {
        if (now() < cooldownUntil) throw new Error('rate_limit');
        if (!apiKey()) throw new Error('not_configured');
        const url = new URL('https://finnhub.io/api/v1/stock/metric');
        url.search = new URLSearchParams({ symbol, metric: 'all', token: apiKey() });
        const response = await fetchImpl(url, { signal: AbortSignal.timeout(10000) });
        if (!response.ok) {
          if (response.status === 429) { cooldownUntil = now() + 60000; throw new Error('rate_limit'); }
          throw new Error(response.status === 403 ? 'not_covered' : 'provider_error');
        }
        const payload = await response.json();
        if (payload.error) throw new Error('provider_error');
        const value = normalizeFundamentals(symbol, payload, now());
        cache.set(symbol, { value, retryAt: now() + (value.status === 'ok' ? 60000 : 3600000) });
        return value;
      } catch (error) {
        const reason = ['rate_limit', 'not_covered', 'not_configured'].includes(error.message) ? error.message : 'provider_error';
        const stale = cached?.value.status === 'ok' && age < 7 * DAY;
        const value = stale ? { ...cached.value, stale: true, reason } : {
          symbol, source: 'Finnhub', status: reason === 'not_covered' ? 'unavailable' : 'error',
          fetchedAt: now(), stale: false, reason, metrics: {}, periods: {}
        };
        cache.set(symbol, { value, retryAt: now() + (reason === 'not_covered' ? 3600000 : 60000) });
        return value;
      } finally {
        if (cache.size > 1000) cache.delete(cache.keys().next().value);
      }
    })().finally(() => pending.delete(symbol));
    pending.set(symbol, task);
    return task;
  }
  return {
    async getMany(symbols, options = {}) {
      const unique = [...new Set(symbols)];
      const rows = [];
      let next = 0;
      await Promise.all(Array.from({ length: Math.min(2, unique.length) }, async () => {
        while (next < unique.length) { const symbol = unique[next++]; rows.push(await get(symbol, options)); }
      }));
      return Object.fromEntries(rows.map(row => [row.symbol, row]));
    }
  };
}

module.exports = { createFundamentalsService, normalizeFundamentals };
