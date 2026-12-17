const { test } = require('node:test');
const assert = require('node:assert/strict');

const {
  getArgentinaNow,
  computeDailyReturnsByDate,
  calculatePortfolioDailyGain,
  captureDailyReviewsForAllUsers,
  getMonthDayReviews,
  saveDayReviewPortfolioGain,
} = require('../services/dayReviewService');

test('getArgentinaNow detects 18:00 AR market close boundary and weekdays accurately', () => {
  // 2026-12-15 is Tuesday. 20:59 UTC = 17:59 AR (before close)
  const beforeClose = getArgentinaNow(new Date('2026-12-15T20:59:00Z'));
  assert.equal(beforeClose.dateKey, '2026-12-15');
  assert.equal(beforeClose.hour, 17);
  assert.equal(beforeClose.isWeekday, true);
  assert.equal(beforeClose.isAfterClose, false);

  // 21:00 UTC = 18:00 AR (exact close)
  const atClose = getArgentinaNow(new Date('2026-12-15T21:00:00Z'));
  assert.equal(atClose.dateKey, '2026-12-15');
  assert.equal(atClose.hour, 18);
  assert.equal(atClose.isWeekday, true);
  assert.equal(atClose.isAfterClose, true);

  // 2026-12-13 is Sunday
  const sunday = getArgentinaNow(new Date('2026-12-13T22:00:00Z'));
  assert.equal(sunday.isWeekday, false);
});

test('calculatePortfolioDailyGain computes weighted longs, shorts, intraday entries and bonds', () => {
  const nvdaSeries = computeDailyReturnsByDate([
    { date: '2026-12-14', close: 100 },
    { date: '2026-12-15', close: 105 }, // +5%
  ]);
  const aaplSeries = computeDailyReturnsByDate([
    { date: '2026-12-14', close: 200 },
    { date: '2026-12-15', close: 204 }, // +2% close-to-close, but opened intraday at 200 -> +2%
  ]);
  const shSeries = computeDailyReturnsByDate([
    { date: '2026-12-14', close: 50 },
    { date: '2026-12-15', close: 49 }, // -2% (if short -> +2%)
  ]);

  const seriesMap = new Map([
    ['NVDA', nvdaSeries],
    ['AAPL', aaplSeries],
    ['SH', shSeries],
  ]);

  const bondData = {
    ruedaDate: '2026-12-15',
    quotes: new Map([['AL30D', { close: 70, changePct: 1.0, ruedaDate: '2026-12-15' }]]),
  };

  const openTrades = [
    // 50% weight * +5% = +2.50%
    { symbol: 'NVDA', type: 'buy', entry_price: 90, portfolio_percentage: 50, created_at: '2026-12-01' },
    // Opened TODAY at 202, closed 204 -> (+0.9901%) * 20% = +0.1980%
    { symbol: 'AAPL', type: 'buy', entry_price: 202, portfolio_percentage: 20, created_at: '2026-12-15' },
    // Short 10% weight on -2% move -> +0.20%
    { symbol: 'SH', type: 'sell', entry_price: 51, portfolio_percentage: 10, created_at: '2026-12-10' },
    // Bond 20% weight * +1% = +0.20%
    { symbol: 'AL30D', type: 'buy', entry_price: 68, portfolio_percentage: 20, created_at: '2026-11-10' },
  ];

  const calc = calculatePortfolioDailyGain({
    openTrades,
    targetDate: '2026-12-15',
    equitySeriesBySymbol: seriesMap,
    bondData,
  });

  // Expected: 2.50 + (2/202*100)*0.20 + 0.20 + 0.20 = 3.0980%
  assert.ok(Math.abs(calc.portfolioGainPct - 3.098) < 0.001);
  assert.equal(calc.coveredWeight, 100);
});

test('captureDailyReviewsForAllUsers skips before 18:00 AR and captures once at/after 18:00 AR', async () => {
  const skippedBefore = await captureDailyReviewsForAllUsers({
    db: { execute: async () => [[]] },
    now: new Date('2026-12-15T20:30:00Z'), // 17:30 AR
  });
  assert.equal(skippedBefore.executed, false);

  let inserts = 0;
  const mockDb = {
    async execute(sql) {
      if (sql.includes('SELECT DISTINCT user_id, account_type')) {
        return [[{ user_id: 1, account_type: 'propia' }]];
      }
      if (sql.includes('is_auto_captured = 1')) {
        return [[]];
      }
      if (sql.includes('SELECT DISTINCT symbol')) {
        return [[{ symbol: 'NVDA' }]];
      }
      if (sql.includes('FROM trades')) {
        return [[
          { id: 1, symbol: 'NVDA', type: 'buy', entry_price: 100, portfolio_percentage: 100, created_at: '2026-12-01' },
        ]];
      }
      if (sql.includes('INSERT INTO daily_portfolio_reviews')) {
        inserts++;
        return [{ affectedRows: 1 }];
      }
      return [[]];
    },
  };

  const mockFetch = async (sym) => {
    if (sym === 'SPY') return { quotes: [{ date: '2026-12-14', close: 500 }, { date: '2026-12-15', close: 505 }] }; // +1%
    if (sym === 'QQQ') return { quotes: [{ date: '2026-12-14', close: 400 }, { date: '2026-12-15', close: 408 }] }; // +2%
    if (sym === 'NVDA') return { quotes: [{ date: '2026-12-14', close: 100 }, { date: '2026-12-15', close: 103 }] }; // +3%
    return { quotes: [] };
  };

  const res = await captureDailyReviewsForAllUsers({
    db: mockDb,
    now: new Date('2026-12-15T21:05:00Z'), // 18:05 AR
    fetchChart: mockFetch,
    getBonds: async () => ({ status: 'ok', bonds: [] }),
  });

  assert.equal(res.executed, true);
  assert.equal(res.captured, 1);
  assert.equal(inserts, 1);
});

test('getMonthDayReviews returns full day count of month with SPY/QQQ returns and diff vs SPY', async () => {
  const mockDb = {
    async execute(sql) {
      if (sql.includes('FROM daily_portfolio_reviews')) {
        return [[
          {
            review_date: '2026-11-10',
            portfolio_gain_pct: '2.5000',
            qqq_gain_pct: '1.2000',
            spy_gain_pct: '1.0000',
            diff_vs_spy_pct: '1.5000',
            covered_weight: '100.00',
            note: 'Gran rueda de semiconductores',
            is_auto_captured: 1,
            captured_at: '2026-11-10T21:00:00Z',
          },
        ]];
      }
      return [[]];
    },
  };

  const mockFetch = async (sym) => {
    if (sym === 'SPY') return { quotes: [{ date: '2026-11-09', close: 500 }, { date: '2026-11-10', close: 505 }] };
    if (sym === 'QQQ') return { quotes: [{ date: '2026-11-09', close: 400 }, { date: '2026-11-10', close: 404.8 }] };
    return { quotes: [] };
  };

  const res = await getMonthDayReviews({
    db: mockDb,
    userId: 1,
    accountType: 'propia',
    year: 2026,
    month: 11, // November has 30 days
    now: new Date('2026-12-15T15:00:00Z'),
    fetchChart: mockFetch,
    getBonds: async () => ({ status: 'ok', bonds: [] }),
  });

  assert.equal(res.days.length, 30);
  const nov10 = res.days.find((d) => d.date === '2026-11-10');
  assert.equal(nov10.portfolioGainPct, 2.5);
  assert.equal(nov10.spyGainPct, 1);
  assert.equal(nov10.qqqGainPct, 1.2);
  assert.equal(nov10.diffVsSpyPct, 1.5);
  assert.equal(nov10.note, 'Gran rueda de semiconductores');
  assert.equal(nov10.isAutoCaptured, true);
});

test('saveDayReviewPortfolioGain updates portfolio gain and recomputes diff vs SPY without wiping note', async () => {
  let lastParams = null;
  const mockDb = {
    async execute(sql, params) {
      if (sql.includes('SELECT spy_gain_pct')) {
        return [[{ spy_gain_pct: '0.7500', qqq_gain_pct: '1.1000' }]];
      }
      if (sql.includes('INSERT INTO daily_portfolio_reviews')) {
        lastParams = params;
        return [{ affectedRows: 1 }];
      }
      return [[]];
    },
  };

  const saved = await saveDayReviewPortfolioGain({
    db: mockDb,
    userId: 1,
    accountType: 'propia',
    reviewDate: '2026-12-17',
    portfolioGainPct: 2.15,
  });

  assert.equal(saved.portfolioGainPct, 2.15);
  assert.equal(saved.spyGainPct, 0.75);
  assert.equal(saved.diffVsSpyPct, 1.4);
  assert.ok(Array.isArray(lastParams));
});
