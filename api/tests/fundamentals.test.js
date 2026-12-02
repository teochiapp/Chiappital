const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createFundamentalsService, normalizeFundamentals } = require('../services/fundamentalsService');
const { createFundamentalsRouter } = require('../routes/fundamentals');

const sample = { metric: { peTTM: 22, forwardPE: 19, revenueGrowthTTMYoy: 0, netProfitMarginTTM: -4,
  roeTTM: 15, 'totalDebt/totalEquityQuarterly': 0.7147, marketCapitalization: 1234, epsTTM: -2 },
  series: { quarterly: { totalDebtToEquity: [{ period: '2025-12-31' }, { period: '2026-09-30' }] } } };

test('normalizes fundamentals without losing zero, negative values, units or missing fields', () => {
  const row = normalizeFundamentals('AAPL', sample, 123);
  assert.equal(row.metrics.debtEquity, 0.7147);
  assert.equal(row.metrics.revenueGrowth, 0);
  assert.equal(row.metrics.netMargin, -4);
  assert.equal(row.metrics.roe, 15);
  assert.equal(row.metrics.marketCap, 1234000000);
  assert.equal(row.metrics.dividendYield, null);
  assert.equal(row.earningsNegative, true);
  assert.equal(row.periods.debtEquity, '2026-09-30');
  assert.equal(row.fetchedAt, 123);
  assert.throws(() => normalizeFundamentals('AAPL', {}));
});

test('shares concurrent requests, refreshes expired data and bounds stale fallback', async () => {
  let time = 100000;
  let calls = 0;
  let fail = false;
  const service = createFundamentalsService({ apiKey: () => 'test', now: () => time, fetchImpl: async () => {
    calls++;
    await Promise.resolve();
    if (fail) throw new Error('offline');
    return { ok: true, json: async () => sample };
  } });
  await Promise.all([service.getMany(['AAPL', 'AAPL']), service.getMany(['AAPL'])]);
  assert.equal(calls, 1);
  time += 60001;
  await service.getMany(['AAPL']);
  assert.equal(calls, 1);
  await service.getMany(['AAPL'], { force: true });
  assert.equal(calls, 2);
  const sourceTime = time;
  time += 86400001;
  fail = true;
  assert.equal((await service.getMany(['AAPL'])).AAPL.stale, true);
  assert.equal((await service.getMany(['AAPL'])).AAPL.fetchedAt, sourceTime);
  assert.equal(calls, 3);
  time += 60001;
  fail = false;
  assert.equal((await service.getMany(['AAPL'])).AAPL.stale, false);
  assert.equal(calls, 4);
  time += 8 * 86400000;
  fail = true;
  assert.equal((await service.getMany(['AAPL'])).AAPL.status, 'error');
});

test('retries failed data after cooldown and distinguishes restricted coverage', async () => {
  let time = 100000;
  let status = 429;
  let calls = 0;
  const service = createFundamentalsService({ apiKey: () => 'test', now: () => time, fetchImpl: async () => {
    calls++;
    return { ok: status === 200, status, json: async () => sample };
  } });
  assert.equal((await service.getMany(['AAPL'])).AAPL.reason, 'rate_limit');
  await service.getMany(['AAPL'], { force: true });
  assert.equal(calls, 1);
  time += 60001;
  status = 200;
  assert.equal((await service.getMany(['AAPL'])).AAPL.status, 'ok');
  status = 403;
  assert.equal((await service.getMany(['YPFD.BA']))['YPFD.BA'].status, 'unavailable');
});

test('endpoint only requests current user active buys in the selected account', async t => {
  const records = [
    { user: 7, account: 'propia', status: 'open', type: 'buy', symbol: 'AAPL' },
    { user: 7, account: 'propia', status: 'closed', type: 'buy', symbol: 'MSFT' },
    { user: 7, account: 'propia', status: 'open', type: 'sell', symbol: 'TSLA' },
    { user: 7, account: 'compartida', status: 'open', type: 'buy', symbol: 'MELI' },
    { user: 8, account: 'propia', status: 'open', type: 'buy', symbol: 'NVDA' }
  ];
  const requests = [];
  const db = () => ({ execute: async (sql, [user, account]) => {
    assert.match(sql, /status = 'open' AND type = 'buy'/);
    return [records.filter(r => r.user === user && r.account === account && r.status === 'open' && r.type === 'buy')];
  } });
  const app = express();
  app.use(express.json());
  app.use('/api/fundamentals', createFundamentalsRouter({ db,
    auth: (req, res, next) => { if (!req.headers.authorization) return res.sendStatus(401); req.user = { id: 7 }; next(); },
    service: { getMany: async (symbols, options) => { requests.push({ symbols, options }); return {}; } }
  }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}/api/fundamentals`;
  const request = (body, auth = true) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'fixture' } : {}) }, body: JSON.stringify(body) });
  const symbols = ['AAPL', 'aapl', 'MSFT', 'TSLA', 'MELI', 'NVDA'];
  assert.equal((await request({ accountType: 'propia', symbols }, false)).status, 401);
  assert.equal((await request({ accountType: 'invalid', symbols })).status, 400);
  assert.equal((await request({ accountType: 'propia', symbols: ['../secret'] })).status, 400);
  assert.equal((await request({ accountType: 'propia', symbols, force: true })).status, 200);
  assert.deepEqual(requests.at(-1), { symbols: ['AAPL'], options: { force: true } });
  await request({ accountType: 'compartida', symbols });
  assert.deepEqual(requests.at(-1).symbols, ['MELI']);
});

test('portfolio selection and display preserve account data semantics', async () => {
  const { portfolioCompanies, metricDisplay, PRIMARY_METRICS } = await import('../../src/utils/fundamentals.mjs');
  const { companies, excluded } = portfolioCompanies([
    { symbol: ' aapl ', status: 'open', type: 'buy', portfolio_percentage: 10 },
    { attributes: { symbol: 'AAPL', status: 'open', type: 'buy', portfolio_percentage: 5 } },
    { symbol: 'MSFT', status: 'closed', type: 'buy' },
    { symbol: 'NVDA', status: 'open', type: 'sell' },
    { symbol: 'TQQQ', status: 'open', type: 'buy' }
  ], symbol => ({ excluded: symbol === 'TQQQ' ? 'ETF' : null }));
  assert.deepEqual(companies.map(r => [r.symbol, r.weight, r.count]), [['AAPL', 15, 2]]);
  assert.equal(excluded[0].symbol, 'TQQQ');
  assert.equal(metricDisplay(PRIMARY_METRICS[0], { pe: 20, eps: -1 }).text, 'N/S');
  assert.equal(metricDisplay(PRIMARY_METRICS[2], { revenueGrowth: 0 }).text, '0,00%');
  assert.equal(metricDisplay(PRIMARY_METRICS[4], { roe: null }).text, '—');
});

test('portfolio cache separates accounts, deduplicates and prevents invalidated requests restoring stale positions', async () => {
  const { createTradesCache } = await import('../../src/services/tradesCache.mjs');
  let calls = 0;
  let unblock;
  const cache = createTradesCache({ request: async account => { calls++; return [{ symbol: account }]; } });
  await Promise.all([cache.load('propia'), cache.load('propia')]);
  assert.equal(calls, 1);
  await cache.load('compartida');
  assert.equal(calls, 2);
  assert.equal(cache.peek('propia')[0].symbol, 'propia');
  await cache.load('propia', { force: true });
  assert.equal(calls, 3);
  const pendingCache = createTradesCache({ request: () => new Promise(resolve => { unblock = resolve; }) });
  const pending = pendingCache.load('propia');
  pendingCache.clear();
  unblock([{ symbol: 'closed-position' }]);
  await pending;
  assert.equal(pendingCache.peek('propia'), undefined);
});
