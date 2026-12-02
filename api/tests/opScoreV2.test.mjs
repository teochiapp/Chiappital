import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateOpScoreV2 } from '../../src/utils/opScoreV2.mjs';
import signalService from '../services/reversalSignal.js';

const now = Date.parse('2026-12-01T20:00:00Z');
const f = { currentPrice: 101, currentEma21: 100, currentSma30: 99, priceAboveEma21: true,
  priceAboveSma30: true, rsiDaily: 60, ema21: { slope5Dir: 'UP' }, ema200SlopeDir: 'UP',
  distToEma21Atr: 0.2, macd: { hist: 1, prevHist: 0 }, volume: { isAccumulationDay: true } };
const stock = { symbol: 'NBIS', sector: 'Software', setupState: 'bullish_breakout',
  setupFactors: f, rsValue: -2, rsPrevious: -3, marketRegime: 'BULLISH' };
const theme = { ticker: 'NCLD', quadrant: 'improving', rawMom: 1, ema21Dist: 1, ema200Dist: 1,
  trail: [{ rawMom: 1 }, { date: '2026-12-01' }] };
const broad = { ...theme, ticker: 'IGV', name: 'Software', quadrant: 'lagging' };

test('la recuperación histórica conserva la reversión al cruzar las medias', () => {
  const signal = signalService.reversalSignal([92, 101], [95, 100], [97, 99], f);
  assert.equal(signal, 'confirmed');
  assert.equal(signalService.reversalSignal([98, 101], [95, 100], [97, 99], f), null);
  const score = calculateOpScoreV2({ ...stock, setupFactors: { ...f, reversalSignal: signal } }, [theme, broad], now);
  const breakout = calculateOpScoreV2(stock, [theme, broad], now);
  assert.ok(score.score > breakout.score);
  assert.equal(score.components.Sector, 15);
  assert.equal(score.components['Fuerza relativa'], 10);
  assert.equal(stock.setupState, 'bullish_breakout');
});

test('sector ausente, desactualizado y ETF; alternativa sectorial sin duplicación', () => {
  const stale = { ...theme, trail: [{ date: '2026-11-20' }] };
  assert.equal(calculateOpScoreV2(stock, [stale], now).components.Sector, 0);
  assert.equal(calculateOpScoreV2(stock, [stale, broad], now).components.Sector, -7);
  assert.equal(calculateOpScoreV2({ ...stock, type: 'ETF' }, [theme], now).components.Sector, 0);
  assert.equal(calculateOpScoreV2({ ...stock, setupFactors: {} }), null);
});

test('el límite más estricto se aplica al final y contempla resultados hoy', () => {
  const calc = changes => calculateOpScoreV2({ ...stock, ...changes }, [theme], now);
  assert.equal(calc({ daysToEarnings: 0 }).score, 35);
  assert.equal(calc({ daysToEarnings: 2, setupFactors: { ...f, ema200SlopeDir: 'DOWN' } }).score, 30);
  assert.equal(calc({ setupFactors: { ...f, reversalSignal: 'early' } }).score, 65);
  assert.ok(calc({ daysToEarnings: null }).score > 65);
});
