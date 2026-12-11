const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const {
  computeWindowInsight,
  getOrComputeExitInsights,
  resolveBenchmarkSymbol,
} = require('../services/tradeInsightsService');

const frontendCode = readFileSync(path.join(__dirname, '../../src/utils/movementInsights.js'), 'utf8');
const frontendModulePromise = import(
  'data:text/javascript;base64,' + Buffer.from(frontendCode).toString('base64')
);

const sampleStockCandles = [
  { date: '2026-10-01', close: 100, high: 102, low: 99 },
  { date: '2026-10-02', close: 98, high: 100, low: 95 },   // +1
  { date: '2026-10-05', close: 94, high: 97, low: 92 },    // +2 (min low 92 => -8%)
  { date: '2026-10-06', close: 96, high: 98, low: 93 },    // +3
  { date: '2026-10-07', close: 95, high: 97, low: 94 },    // +4
  { date: '2026-10-08', close: 97, high: 99, low: 95 },    // +5 (close 97 => -3%)
  { date: '2026-10-09', close: 115, high: 116, low: 98 },  // +6 (outside 5d window!)
];

const sampleBenchCandles = [
  { date: '2026-10-01', close: 500 },
  { date: '2026-10-02', close: 502 },
  { date: '2026-10-05', close: 498 },
  { date: '2026-10-06', close: 505 }, // +3 (+1%)
  { date: '2026-10-07', close: 508 },
  { date: '2026-10-08', close: 510 }, // +5 (+2%)
  { date: '2026-10-09', close: 520 },
];

test('computeWindowInsight slices exact 5d and 3d post-exit windows with extremes and benchmark', () => {
  const res5 = computeWindowInsight({
    symbol: 'VALE',
    exitDate: '2026-10-01T18:00:00Z',
    exitPrice: 100,
    windowDays: 5,
    stockCandles: sampleStockCandles,
    benchmarkCandles: sampleBenchCandles,
    benchmarkSymbol: 'EWZ',
    asOfDate: '2026-10-12',
  });

  assert.equal(res5.status, 'ok');
  assert.equal(res5.isFinal, true);
  assert.equal(res5.sessionsElapsed, 5);
  assert.equal(res5.targetDate, '2026-10-08');
  assert.equal(res5.targetClose, 97);
  // Ignores day +6 rally to 115!
  assert.equal(res5.stockReturnPct, -3);
  assert.equal(res5.maxDropPct, -8); // low 92
  assert.equal(res5.benchmarkSymbol, 'EWZ');
  assert.equal(res5.benchmarkReturnPct, 2); // 500 -> 510
  // -3% stock - (+2% EWZ) = -5% vs EWZ
  assert.equal(res5.relativeVsBenchmark, -5);

  const res3 = computeWindowInsight({
    symbol: 'VALE',
    exitDate: '2026-10-01',
    exitPrice: 100,
    windowDays: 3,
    stockCandles: sampleStockCandles,
    benchmarkCandles: sampleBenchCandles,
    benchmarkSymbol: 'EWZ',
    asOfDate: '2026-10-12',
  });

  assert.equal(res3.isFinal, true);
  assert.equal(res3.sessionsElapsed, 3);
  assert.equal(res3.targetDate, '2026-10-06');
  assert.equal(res3.stockReturnPct, -4); // 100 -> 96
  assert.equal(res3.benchmarkReturnPct, 1); // 500 -> 505
  assert.equal(res3.relativeVsBenchmark, -5);
});

test('computeWindowInsight keeps in-progress trades unfrozen until the N-th session closes', () => {
  const partialCandles = sampleStockCandles.slice(0, 3); // exit + 2 sessions
  const inProgress = computeWindowInsight({
    symbol: 'NVDA',
    exitDate: '2026-10-01',
    exitPrice: 100,
    windowDays: 5,
    stockCandles: partialCandles,
    benchmarkCandles: sampleBenchCandles,
    benchmarkSymbol: 'SPY',
    asOfDate: '2026-10-05',
  });

  assert.equal(inProgress.status, 'ok');
  assert.equal(inProgress.isFinal, false);
  assert.equal(inProgress.sessionsElapsed, 2);

  // Even with 5 candles, if the 5th candle date === asOfDate (intraday today), do NOT freeze yet
  const fiveUpToToday = sampleStockCandles.slice(0, 6);
  const intradayFifth = computeWindowInsight({
    symbol: 'NVDA',
    exitDate: '2026-10-01',
    exitPrice: 100,
    windowDays: 5,
    stockCandles: fiveUpToToday,
    benchmarkCandles: sampleBenchCandles,
    benchmarkSymbol: 'SPY',
    asOfDate: '2026-10-08',
  });
  assert.equal(intradayFifth.sessionsElapsed, 5);
  assert.equal(intradayFifth.isFinal, false);
});

test('resolveBenchmarkSymbol maps regional/asset benchmarks and normalizes legacy symbols', () => {
  assert.equal(resolveBenchmarkSymbol('MELI', { MELI: '^MERV' }), 'ARGT');
  assert.equal(resolveBenchmarkSymbol('ETH', { ETH: 'BTC' }), 'BTC-USD');
  assert.equal(resolveBenchmarkSymbol('VALE', {}), 'EWZ');
  assert.equal(resolveBenchmarkSymbol('IBIT', {}), 'BTC-USD');
  assert.equal(resolveBenchmarkSymbol('BABA', {}), 'FXI');
  assert.equal(resolveBenchmarkSymbol('MUFG', {}), 'EWJ');
  assert.equal(resolveBenchmarkSymbol('GGAL', {}), 'ARGT');
  assert.equal(resolveBenchmarkSymbol('NVDA', {}), 'SPY');
  assert.equal(resolveBenchmarkSymbol('AAPL', { AAPL: 'QQQ' }), 'QQQ');
});

test('getOrComputeExitInsights reads frozen rows without fetching Yahoo and persists new final rows', async () => {
  let fetchCalls = 0;
  let insertedRows = 0;

  const mockDb = {
    async execute(sql) {
      if (sql.includes('FROM trades')) {
        return [[
          { id: 10, symbol: 'NVDA', type: 'buy', exit_price: '100.000000', closed_at: '2026-10-01 15:00:00', status: 'closed' },
          { id: 11, symbol: 'VALE', type: 'buy', exit_price: '100.000000', closed_at: '2026-10-01 15:00:00', status: 'closed' },
        ]];
      }
      if (sql.includes('FROM trade_exit_insights')) {
        // Trade 10 is already frozen in DB; Trade 11 is not cached yet
        return [[
          {
            trade_id: 10,
            symbol: 'NVDA',
            window_days: 5,
            exit_date: '2026-10-01',
            exit_price: '100.000000',
            target_date: '2026-10-08',
            target_close: '92.000000',
            sessions_elapsed: 5,
            is_final: 1,
            stock_return_pct: '-8.0000',
            window_low: '90.000000',
            window_high: '101.000000',
            max_drop_pct: '-10.0000',
            max_rally_pct: '1.0000',
            benchmark_symbol: 'SPY',
            benchmark_return_pct: '1.0000',
            relative_vs_benchmark: '-9.0000',
          },
        ]];
      }
      if (sql.includes('FROM tracked_symbols')) {
        return [[{ symbol: 'VALE', index_symbol: 'EWZ' }]];
      }
      if (sql.includes('INSERT INTO trade_exit_insights')) {
        insertedRows++;
        return [{ affectedRows: 1 }];
      }
      return [[]];
    },
  };

  const mockFetch = async (sym) => {
    fetchCalls++;
    if (sym === 'VALE') return { quotes: sampleStockCandles };
    if (sym === 'EWZ') return { quotes: sampleBenchCandles };
    throw new Error(`Unexpected fetch for ${sym}`);
  };

  const out = await getOrComputeExitInsights({
    db: mockDb,
    userId: 1,
    tradeIds: [10, 11],
    windowDays: 5,
    fetchChart: mockFetch,
    asOfDate: '2026-10-12',
  });

  // Only VALE + EWZ fetched (NVDA came straight from frozen DB row!)
  assert.equal(fetchCalls, 2);
  assert.equal(insertedRows, 1);
  assert.equal(out.insights[10].cached, true);
  assert.equal(out.insights[10].stockReturnPct, -8);
  assert.equal(out.insights[11].cached, false);
  assert.equal(out.insights[11].isFinal, true);
  assert.equal(out.insights[11].benchmarkSymbol, 'EWZ');
  assert.equal(out.insights[11].relativeVsBenchmark, -5);
});

test('frontend formatWindowSellInsight formats saved, missed, neutral, extremes and phases', async () => {
  const { formatWindowSellInsight } = await frontendModulePromise;

  const saved = formatWindowSellInsight({
    status: 'ok',
    windowDays: 5,
    sessionsElapsed: 5,
    isFinal: true,
    cached: true,
    exitPrice: 100,
    targetClose: 94,
    targetDate: '2026-10-08',
    stockReturnPct: -6,
    maxDropPct: -8.5,
    maxRallyPct: 0.5,
    benchmarkSymbol: 'EWZ',
    benchmarkReturnPct: -2,
    relativeVsBenchmark: -4,
  });

  assert.equal(saved.status, 'saved');
  assert.equal(saved.tone, 'positive');
  assert.equal(saved.phaseLabel, 'Cerrado · 5 ruedas');
  assert.match(saved.message, /6\.00%/);
  assert.equal(saved.extremeNote, 'bajó hasta -8.5% en la ventana');
  assert.equal(saved.relativeVsBenchmark, -4);

  const missed = formatWindowSellInsight({
    status: 'ok',
    windowDays: 3,
    sessionsElapsed: 2,
    isFinal: false,
    exitPrice: 100,
    targetClose: 109,
    stockReturnPct: 9,
    maxDropPct: -0.5,
    maxRallyPct: 10.2,
    benchmarkSymbol: 'BTC-USD',
    benchmarkReturnPct: 4,
    relativeVsBenchmark: 5,
  });

  assert.equal(missed.status, 'missed');
  assert.equal(missed.tone, 'warning_strong');
  assert.equal(missed.phaseLabel, 'En curso · día 2/3');
  assert.equal(missed.extremeNote, 'llegó hasta +10.2% en la ventana');

  const pending = formatWindowSellInsight({ status: 'pending', windowDays: 5 });
  assert.equal(pending.status, 'pending');
  assert.equal(pending.phaseLabel, 'En curso · día 0/5');
});
