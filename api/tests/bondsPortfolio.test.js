const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

function memoryStorage() {
  const values = new Map();
  return { getItem: key => values.get(key) || null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
}

// Execute the actual frontend services with isolated provider/browser dependencies.
function loadService(file, result, bindings) {
  const code = readFileSync(path.join(__dirname, '../../src/services', file), 'utf8')
    .replace(/^import .*;\r?\n/gm, '')
    .replace(/import\.meta\.env/g, '({})')
    .replace(/^export default .*;\r?$/gm, '')
    .replace(/^export /gm, '');
  return new Function(...Object.keys(bindings), `${code}\nreturn ${result};`)(...Object.values(bindings));
}

const fixture = () => ({ status: 'ok', timestamp: 1795795200000, fetchedAt: 100000, stale: false,
  rueda: { fechaRueda: '2026-11-27' }, bonds: [
    { ticker: 'AL30', tickerBase: 'AL30', nombre: 'Bono Argentina', tipo: 'Soberano', moneda: 'USD', tcType: 'ARS', precio: 49.61, precioARS: 82200, mepReferencia: 1656.92, pctChange: 0.06, tir: 17.69 },
    { ticker: 'AL30D', tickerBase: 'AL30', tipo: 'Soberano', moneda: 'USD', tcType: 'MEP', precio: 49.61, pctChange: 0.43, tir: 17.69 },
    { ticker: 'AL30C', tickerBase: 'AL30', tipo: 'Soberano', moneda: 'USD', tcType: 'CCL', precio: 48, pctChange: -1 },
    { ticker: 'S29E7', tipo: 'LECAP', moneda: 'ARS', precio: 107.27, pctChange: 0.25, tir: 27.81 },
    { ticker: 'ONBAD', tipo: 'ON', moneda: 'USD', precio: null, pctChange: null },
  ] });

test('bond prices keep USD basis, ARS reference conversion and correct daily currency', async () => {
  const { createBondQuotes } = await import('../../src/utils/bondQuotes.mjs');
  const quotes = createBondQuotes(fixture());
  assert.equal(quotes.find('al30.ba').price, 49.61);
  assert.equal(quotes.find('AL30').changePercent, 0.43); // USD species, not the 0.06% ARS variation.
  assert.equal(quotes.find('AL30C').changePercent, -1);
  assert.equal(quotes.find('AL30D').quoteTime, null);
  assert.equal(quotes.find('AL30D').quoteDate, '2026-11-27');
  assert.equal(quotes.find('S29E7').price, 107.27 / 1656.92);
  assert.equal(quotes.find('S29E7').changePercent, null);
  assert.equal(quotes.find('S29E7').nativeChangePercent, 0.25);
  assert.equal(quotes.find('ONBAD').price, null);
  const withoutMep = fixture();
  delete withoutMep.bonds[0].mepReferencia;
  assert.equal(createBondQuotes(withoutMep).find('S29E7').price, null);
});

test('persistent client cache deduplicates, expires and backs off without extending source time', async () => {
  const { createBondsCache, withAbort } = await import('../../src/services/bondsCache.mjs');
  const storage = memoryStorage();
  let time = 100000;
  let calls = 0;
  let fail = false;
  const options = { storage, now: () => time, request: async () => { calls++; await new Promise(resolve => setTimeout(resolve, 2)); if (fail) throw new Error('offline'); return { ...fixture(), fetchedAt: time }; } };
  const cache = createBondsCache(options);
  const controller = new AbortController();
  const shared = cache.load();
  const cancelled = withAbort(cache.load(), controller.signal);
  controller.abort();
  await assert.rejects(cancelled, { name: 'AbortError' });
  await Promise.all([shared, ...Array.from({ length: 20 }, () => cache.load({ force: true }))]);
  assert.equal(calls, 1);
  const reloaded = createBondsCache(options);
  await reloaded.load();
  assert.equal(calls, 1);
  assert.equal(reloaded.find('AL30.BA').ticker, 'AL30');
  time += 61000;
  fail = true;
  const stale = await cache.load();
  assert.equal(stale.stale, true);
  assert.equal(stale.fetchedAt, 100000);
  await Promise.all(Array.from({ length: 20 }, () => cache.load()));
  assert.equal(calls, 2);
  assert.equal(createBondsCache(options).peek().stale, true);
  time += 15 * 60000;
  await assert.rejects(cache.load(), /offline/);
  assert.equal(cache.find('AL30D').ticker, 'AL30D'); // Identity survives price expiry.
});

test('an authentication failure never serves a stale fallback even on repeated calls', async () => {
  const { createBondsCache } = await import('../../src/services/bondsCache.mjs');
  let time = 100000;
  let denied = false;
  const cache = createBondsCache({ now: () => time, request: async () => {
    if (denied) { const error = new Error('Unauthorized'); error.status = 401; throw error; }
    return fixture();
  } });
  await cache.load();
  time += 61000;
  denied = true;
  await assert.rejects(cache.load(), /Unauthorized/);
  await assert.rejects(cache.load(), /Unauthorized/);
});

test('portfolio search and price services share a batch; known bonds never reach stock providers', async () => {
  const { createBondsCache } = await import('../../src/services/bondsCache.mjs');
  const { createBondQuotes } = await import('../../src/utils/bondQuotes.mjs');
  let requests = 0;
  const cache = createBondsCache({ now: () => 100000, request: async () => { requests++; return fixture(); } });
  let indexed;
  const getBondQuotes = async symbols => {
    const data = await cache.load();
    indexed ||= createBondQuotes(data);
    return Object.fromEntries(symbols.map(symbol => [symbol.toUpperCase(), indexed.find(symbol)]).filter(([, quote]) => quote));
  };
  const localStorage = memoryStorage();
  let stockCalls = 0;
  const prices = loadService('priceService.js', 'priceService', {
    readInstruments: async () => { throw new Error('Unexpected EMA request'); },
    priceConfig: { demoMode: false }, buildPriceUrl: () => '', extractPriceFromResponse: () => null,
    yahooFinanceService: { getQuote: () => { throw new Error('Unexpected Yahoo request'); } },
    loggerService: new Proxy({}, { get: () => () => {} }), getBondQuotes,
    isKnownBond: symbol => Boolean(indexed?.find(symbol)), localStorage,
  });
  prices.fetchPriceWithFallback = async (symbol, key) => {
    assert.equal(symbol, 'AAPL'); stockCalls++;
    prices.savePriceToCache(key, { price: 200, changePercent: 2, timestamp: Date.now() });
    return 200;
  };
  const result = await prices.getMultiplePrices(['AL30', 'AL30D', 'AL30.BA', 'S29E7', 'ONBAD', 'AAPL']);
  assert.equal(result.AL30, 49.61);
  assert.equal(result['AL30.BA'], 49.61);
  assert.equal(result.ONBAD, null);
  assert.equal(result.S29E7, 107.27 / 1656.92);
  assert.equal(result.AAPL, 200);
  assert.equal(stockCalls, 1);
  assert.equal(requests, 1);
  const source = prices.getPriceFromCache('AL30D');
  assert.equal(source.source, 'CompararFondos');
  assert.equal((await prices.getMultipleQuotes(['AL30D', 'S29E7'])).AL30D.price, 49.61);
  const search = loadService('symbolSearchService.js', 'symbolSearchServiceInstance', {
    priceConfig: {}, PRICE_PROVIDERS: {}, fetchBonds: () => cache.load(), getBondSymbols: () => indexed.symbols,
  });
  assert.equal(search.searchSymbols('AL30')[0].symbol, 'AL30');
  assert.equal(search.searchSymbols('AL30D.BA')[0].symbol, 'AL30D');
  assert.equal(search.searchSymbols('S29E7')[0].type, 'Bono');
  assert.equal(search.searchSymbols('AAPL')[0].symbol, 'AAPL');
  assert.ok(search.searchSymbols('bonos').length <= 10);
  assert.ok(search.searchSymbols('bonos').every(item => item.isBond));
  assert.equal(requests, 1);
});

test('reference reads avoid stock/EMA requests for bonds and batch remaining equities', async () => {
  const { createBondQuotes } = await import('../../src/utils/bondQuotes.mjs');
  const indexed = createBondQuotes(fixture());
  let stockReads = 0;
  const readInstruments = loadService('marketReadService.js', 'readInstruments', {
    config: { API_URL: 'http://isolated.test' },
    getBondQuotes: async symbols => Object.fromEntries(symbols.map(symbol => [symbol, indexed.find(symbol)]).filter(([, quote]) => quote)),
    fetch: async url => { stockReads++; assert.match(url, /symbols=AAPL/); assert.doesNotMatch(url, /AL30/); return { ok: true, json: async () => ({ instruments: { AAPL: { price: 200, ema21: 190 } } }) }; },
  });
  assert.equal((await readInstruments(['AL30D'])).AL30D.price, 49.61);
  assert.equal(stockReads, 0);
  const rows = await Promise.all([readInstruments(['AL30D', 'AAPL']), readInstruments(['AL30D', 'AAPL'])]);
  assert.equal(rows[0].AAPL.price, 200);
  assert.equal(stockReads, 1);
});

test('daily portfolio gain uses bond session date and excludes old, stale or unconvertible returns', async () => {
  const source = readFileSync(path.join(__dirname, '../../src/services/portfolioMetrics.js'), 'utf8');
  const { dailyPortfolioReturn } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);
  const rows = [{ symbol: 'AL30D', portfolio_percentage: 20, entry_price: 40 }];
  const quote = { isBond: true, quoteDate: '2026-11-27', changePercent: 2, price: 50 };
  const today = Date.parse('2026-11-27T18:00:00Z');
  assert.equal(dailyPortfolioReturn(rows, { AL30D: quote }, today).percent, 0.4);
  assert.equal(dailyPortfolioReturn(rows, { AL30D: { ...quote, stale: true } }, today).missing, 20);
  assert.equal(dailyPortfolioReturn(rows, { AL30D: quote }, today + 86400000).missing, 20);
  assert.equal(dailyPortfolioReturn(rows, { AL30D: { ...quote, changePercent: null } }, today).missing, 20);
});
