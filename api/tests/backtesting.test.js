const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function chartAdapter(fetch) {
  const source = readFileSync(path.join(__dirname, '../services/marketSyncService.js'), 'utf8');
  const context = { fetch, URLSearchParams, AbortSignal, module: { exports: {} } };
  vm.runInNewContext(source.slice(source.indexOf('const YAHOO_USER_AGENT'), source.indexOf('let isSyncing ='))
    + '\nmodule.exports = fetchYahooChartDirect;', context);
  return context.module.exports;
}

test('historical chart uses exact dates, preserves adjusted closes and keeps range callers compatible', async () => {
  const urls = [];
  const fetchChart = chartAdapter(async url => {
    urls.push(new URL(url));
    return { ok: true, status: 200, json: async () => ({ chart: { result: [{
      meta: { shortName: 'Apple' }, timestamp: [1735641000],
      indicators: { quote: [{ open: [100], high: [102], low: [99], close: [101], volume: [500] }],
        adjclose: [{ adjclose: [98] }] }
    }] } }) };
  });
  const result = await fetchChart('AAPL', { period1: '2024-01-01', period2: '2025-01-01' });
  assert.equal(urls[0].searchParams.get('period1'), '1704067200');
  assert.equal(urls[0].searchParams.get('period2'), '1735689600');
  assert.equal(urls[0].searchParams.has('range'), false);
  assert.equal(result.quotes[0].adjclose, 98);
  await fetchChart('AAPL', { range: '5d', interval: '5m' });
  assert.equal(urls[1].searchParams.get('range'), '5d');
  assert.equal(urls[1].searchParams.get('interval'), '5m');
});

test('rate limits are handled before parsing a plain text Yahoo response', async () => {
  let calls = 0;
  const fetchChart = chartAdapter(async () => {
    calls++;
    return { status: 429, ok: false, json: () => { throw new Error('JSON should not be parsed'); } };
  });
  await assert.rejects(fetchChart('AAPL'), error => error.status === 429);
  assert.equal(calls, 1);
});

function backtestAdapter(fetchYahooChartDirect) {
  const source = readFileSync(path.join(__dirname, '../services/backtestingService.js'), 'utf8');
  const context = { module: { exports: {} }, require: name => {
    if (name === './marketSyncService') return { fetchYahooChartDirect };
    return require('../services/opScoreService');
  } };
  vm.runInNewContext(source, context);
  return context.module.exports.runBacktest;
}

const config = { ticker: 'AAPL', startDate: '2024-01-01', endDate: '2024-12-31', debug: true };

test('backtest completes with daily prices, includes end date and uses chart metadata without a quote request', async () => {
  const requests = [];
  const quotes = [];
  for (let day = new Date('2023-01-01T00:00:00Z'); day <= new Date('2024-12-31T00:00:00Z'); day.setUTCDate(day.getUTCDate() + 1)) {
    if ([0, 6].includes(day.getUTCDay())) continue;
    const price = 100 + quotes.length * 0.1;
    quotes.push({ date: new Date(day), open: price, high: price + 1, low: price - 1,
      close: price + 0.2, adjclose: price + 0.2, volume: 100000 });
  }
  const run = backtestAdapter(async (symbol, options) => {
    requests.push({ symbol, options });
    return { quotes, meta: { shortName: 'Apple Inc.' } };
  });
  const result = await run(config);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].options.period2, '2025-01-01');
  assert.equal(result.companyName, 'Apple Inc.');
  assert.equal(result.equityCurve.at(-1).date, '2024-12-31');
  assert.ok(result.indicatorHistory.length > 200);
  assert.ok(Number.isFinite(result.summary.finalCapital));
  assert.doesNotThrow(() => JSON.stringify(result));
});

test('rate limiting never silently changes a US ticker into an Argentine ticker', async () => {
  const symbols = [];
  const run = backtestAdapter(async symbol => {
    symbols.push(symbol);
    throw Object.assign(new Error('Too Many Requests'), { status: 429 });
  });
  await assert.rejects(run(config), /Yahoo limitó temporalmente/);
  assert.equal(symbols.includes('AAPL.BA'), false);
});

test('Argentine fallback remains available for missing symbols only', async () => {
  const symbols = [];
  const run = backtestAdapter(async symbol => {
    symbols.push(symbol);
    throw Object.assign(new Error('Not found'), { status: 404 });
  });
  await assert.rejects(run(config), /Not found/);
  assert.equal(symbols.includes('AAPL.BA'), true);
});
