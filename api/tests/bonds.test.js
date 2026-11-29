const { test } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const { createBondsService } = require('../services/bondsService');
const { createBondsRouter } = require('../routes/bonds');

const payload = { status: 'ok', bonds: [{ ticker: 'AL30D', tipo: 'Soberano', precio: 61 }], timestamp: 123, rueda: { abierta: false } };

test('bonds cache shares requests, preserves source time and bounds stale fallback', async () => {
  let time = 100000;
  let calls = 0;
  let fails = false;
  const service = createBondsService({ now: () => time, fetchBonds: async () => {
    calls++;
    if (fails) throw new Error('offline');
    return payload;
  } });
  const results = await Promise.all([service.getBonds(), service.getBonds()]);
  assert.equal(calls, 1);
  assert.equal(results[0].timestamp, 123);
  assert.equal(results[0].fetchedAt, time);
  assert.equal(results[0].count, 1);
  await service.getBonds();
  assert.equal(calls, 1);
  time += 61000;
  fails = true;
  const stale = await service.getBonds();
  assert.equal(stale.stale, true);
  assert.equal(stale.fetchedAt, 100000);
  const failedCalls = calls;
  await Promise.all(Array.from({ length: 20 }, () => service.getBonds()));
  assert.equal(calls, failedCalls);
  time += 15 * 60000;
  await assert.rejects(service.getBonds(), /offline/);
});

test('invalid provider data is rejected and a following request can recover', async () => {
  for (const invalid of [{ status: 'error', bonds: [] }, { status: 'ok', bonds: [null] }, { status: 'ok', bonos: [] }]) {
    let current = invalid;
    let time = 100000;
    const service = createBondsService({ fetchBonds: async () => current, now: () => time });
    await assert.rejects(service.getBonds(), /Formato/);
    current = payload;
    time += 31000;
    assert.equal((await service.getBonds()).count, 1);
  }
});

test('HTTP endpoint requires authentication and handles provider failure', async t => {
  let fail = false;
  const app = express();
  app.use('/api/bonds', createBondsRouter({
    service: { getBonds: async () => { if (fail) throw new Error('QA provider unavailable'); return payload; } },
  }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => { server.closeAllConnections(); server.close(); });
  const url = `http://127.0.0.1:${server.address().port}/api/bonds`;
  assert.equal((await fetch(url)).status, 401);

  // Isolate provider behavior from the existing database-backed auth middleware.
  app.use('/qa/bonds', createBondsRouter({ auth: (req, res, next) => next(), service: {
    getBonds: async () => { if (fail) throw new Error('QA provider unavailable'); return payload; },
  } }));
  const qaUrl = url.replace('/api/', '/qa/');
  const success = await fetch(qaUrl);
  assert.equal(success.status, 200);
  assert.equal(success.headers.get('cache-control'), 'no-store');
  assert.equal((await success.json()).bonds[0].ticker, 'AL30D');
  fail = true;
  const failure = await fetch(qaUrl);
  assert.equal(failure.status, 502);
  assert.match((await failure.json()).error, /CompararFondos/);
});

test('categories, combined filters, accented searches and null-safe financial sorting', async () => {
  const { filterAndGroupBonds, categoryOf, formatNumber, formatDate } = await import('../../src/utils/bonds.mjs');
  const bonds = [
    { ticker: 'A', nombre: 'Obligación Energía', tipo: 'ON', moneda: 'USD', tcType: 'MEP', tir: null },
    { ticker: 'B', tipo: 'ON', moneda: 'USD', tcType: 'MEP', tir: -2 },
    { ticker: 'C', tipo: 'ON', moneda: 'USD', tcType: 'ARS', tir: 0 },
    { ticker: 'D', tipo: 'ON', moneda: 'USD', tcType: 'MEP', tir: 9 },
    { ticker: 'E', tipo: 'LECAP', moneda: 'ARS', tir: 22 },
    { ticker: 'F', tipo: 'FUTURO', moneda: 'USD' },
  ];
  assert.equal(categoryOf(bonds[4]).id, 'fija');
  assert.equal(categoryOf(bonds[5]).id, 'otros');
  assert.equal(filterAndGroupBonds(bonds, { search: 'obligacion energia' }).total, 1);
  const options = { category: 'on', currency: 'USD', settlement: 'MEP', sort: 'tir' };
  assert.deepEqual(filterAndGroupBonds(bonds, options).groups[0].bonds.map(b => b.ticker), ['B', 'D', 'A']);
  assert.deepEqual(filterAndGroupBonds(bonds, { ...options, direction: 'desc' }).groups[0].bonds.map(b => b.ticker), ['D', 'B', 'A']);
  assert.deepEqual(filterAndGroupBonds(bonds, { sort: 'tir', category: 'on' }).groups[0].bonds.map(b => b.ticker), ['B', 'C', 'D', 'A']);
  assert.equal(filterAndGroupBonds(bonds, { search: 'inexistente' }).total, 0);
  assert.equal(formatNumber(null), '—');
  assert.equal(formatNumber(0), '0,00');
  assert.equal(formatDate('2027-01-15'), '15/1/2027');
});
