// services/tradeInsightsService.js
// Calcula y congela en MySQL el feedback post-salida (ventana fija 3 o 5 ruedas)
// comparado contra el índice subyacente del activo (tracked_symbols + fallback regional).

const { fetchYahooChartDirect } = require('./marketSyncService');

const VALID_WINDOWS = new Set([3, 5]);

// Fallback para símbolos que no estén cargados en tracked_symbols
const FALLBACK_BENCHMARK_MAP = {
  // Argentina (ADRs y BYMA/Merval)
  YPF: 'ARGT', YPFD: 'ARGT', GGAL: 'ARGT', BMA: 'ARGT', BBAR: 'ARGT',
  SUPV: 'ARGT', PAM: 'ARGT', PAMP: 'ARGT', CEPU: 'ARGT', TGS: 'ARGT', TGSU2: 'ARGT',
  TEO: 'ARGT', TECO2: 'ARGT', EDN: 'ARGT', LOMA: 'ARGT', CRESY: 'ARGT', CRES: 'ARGT',
  IRS: 'ARGT', IRSA: 'ARGT', VIST: 'ARGT', MELI: 'ARGT', GLOB: 'ARGT', DESP: 'ARGT',
  CAAP: 'ARGT', TEN: 'ARGT', TX: 'ARGT', ARGT: 'ARGT',
  COME: 'ARGT', MIRG: 'ARGT', AUSO: 'ARGT', TGNO4: 'ARGT', TRAN: 'ARGT',
  METR: 'ARGT', ALUA: 'ARGT', TXAR: 'ARGT', BYMA: 'ARGT', VALO: 'ARGT',
  BHIP: 'ARGT', CECO2: 'ARGT',
  // Brasil
  NU: 'EWZ', PBR: 'EWZ', VALE: 'EWZ', BSBR: 'EWZ', GGB: 'EWZ',
  PAGS: 'EWZ', ITUB: 'EWZ', BBD: 'EWZ', ERJ: 'EWZ', STNE: 'EWZ',
  XP: 'EWZ', ABEV: 'EWZ', SID: 'EWZ', SBS: 'EWZ', EWZ: 'EWZ',
  // Cripto y mineras
  IBIT: 'BTC-USD', MSTR: 'BTC-USD', COIN: 'BTC-USD', IREN: 'BTC-USD',
  HUT: 'BTC-USD', RIOT: 'BTC-USD', ETHA: 'BTC-USD', BMNR: 'BTC-USD',
  MARA: 'BTC-USD', CLSK: 'BTC-USD', WULF: 'BTC-USD', CIFR: 'BTC-USD',
  BTBT: 'BTC-USD', BITF: 'BTC-USD', BTC: 'BTC-USD', 'BTC-USD': 'BTC-USD',
  ETH: 'BTC-USD', 'ETH-USD': 'BTC-USD', SOL: 'BTC-USD',
  // China
  BABA: 'FXI', PDD: 'FXI', JD: 'FXI', NIO: 'FXI', BIDU: 'FXI',
  NTES: 'FXI', TCOM: 'FXI', LI: 'FXI', XPEV: 'FXI', BILI: 'FXI',
  BEKE: 'FXI', YUMC: 'FXI', ZTO: 'FXI', VIPS: 'FXI', KWEB: 'FXI', FXI: 'FXI',
  // Japón
  MUFG: 'EWJ', SONY: 'EWJ', TM: 'EWJ', HMC: 'EWJ', SMFG: 'EWJ',
  NMR: 'EWJ', MFG: 'EWJ', EWJ: 'EWJ',
  // Europa
  VGK: 'VGK', ASML: 'VGK', SAP: 'VGK', NVO: 'VGK', AZN: 'VGK',
  SHEL: 'VGK', TTE: 'VGK', UL: 'VGK', NVS: 'VGK', SAN: 'VGK',
  BBVA: 'VGK', SPOT: 'VGK', ARM: 'VGK',
};

const YAHOO_SYMBOL_OVERRIDES = {
  BTC: 'BTC-USD',
  ETH: 'ETH-USD',
  'BRK.B': 'BRK-B',
  BRKB: 'BRK-B',
  'BF.B': 'BF-B',
  YPFD: 'YPF',
  PAMP: 'PAM',
  TGSU2: 'TGS',
  TECO2: 'TEO',
  CRES: 'CRESY',
  IRSA: 'IRS',
  TGNO4: 'TGNO4.BA',
  TRAN: 'TRAN.BA',
  METR: 'METR.BA',
  COME: 'COME.BA',
  ALUA: 'ALUA.BA',
  TXAR: 'TXAR.BA',
  BYMA: 'BYMA.BA',
  MIRG: 'MIRG.BA',
  VALO: 'VALO.BA',
  AUSO: 'AUSO.BA',
  BHIP: 'BHIP.BA',
  CECO2: 'CECO2.BA',
};

function toDateKey(input) {
  if (!input) return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input.toISOString().slice(0, 10);
  }
  if (typeof input === 'number') {
    const ms = input < 1e12 ? input * 1000 : input;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
  }
  const str = String(input).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) return str.slice(0, 10);
  const d = new Date(str);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

function getTodayNyDateKey(now = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

function normalizeBenchmarkSymbol(raw) {
  const s = String(raw || '').trim().toUpperCase();
  if (!s) return 'SPY';
  if (s === 'BTC') return 'BTC-USD';
  if (s === 'ETH') return 'ETH-USD';
  if (s === '^MERV' || s === 'MERVAL') return 'ARGT';
  return s;
}

function resolveBenchmarkSymbol(symbol, trackedMap = {}) {
  const clean = String(symbol || '').trim().toUpperCase();
  if (!clean) return 'SPY';
  if (trackedMap[clean]) {
    return normalizeBenchmarkSymbol(trackedMap[clean]);
  }
  if (FALLBACK_BENCHMARK_MAP[clean]) {
    return FALLBACK_BENCHMARK_MAP[clean];
  }
  if (clean.endsWith('.BA') || clean.endsWith('.AR')) {
    return 'ARGT';
  }
  return 'SPY';
}

function toYahooSymbol(symbol) {
  const clean = String(symbol || '').trim().toUpperCase();
  return YAHOO_SYMBOL_OVERRIDES[clean] || clean;
}

function normalizeCandles(rawCandles) {
  if (!Array.isArray(rawCandles) || rawCandles.length === 0) return [];
  const byDate = new Map();
  for (const c of rawCandles) {
    const close = Number(c?.close);
    const date = toDateKey(c?.date ?? c?.time);
    if (!date || !Number.isFinite(close) || close <= 0) continue;
    const high = Number(c?.high);
    const low = Number(c?.low);
    byDate.set(date, {
      date,
      close,
      high: Number.isFinite(high) && high > 0 ? high : close,
      low: Number.isFinite(low) && low > 0 ? low : close,
    });
  }
  return Array.from(byDate.values()).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

function findLastCandleOnOrBefore(candles, dateKey) {
  for (let i = candles.length - 1; i >= 0; i--) {
    if (candles[i].date <= dateKey) return candles[i];
  }
  return null;
}

function round4(val) {
  return Number.isFinite(val) ? Math.round(val * 10000) / 10000 : null;
}

/**
 * Función pura que evalúa el comportamiento post-salida en una ventana fija de N ruedas hábiles.
 */
function computeWindowInsight({
  symbol = '',
  exitDate,
  exitPrice,
  direction = 'buy',
  windowDays = 5,
  stockCandles = [],
  benchmarkCandles = [],
  benchmarkSymbol = 'SPY',
  asOfDate = getTodayNyDateKey(),
}) {
  const win = VALID_WINDOWS.has(Number(windowDays)) ? Number(windowDays) : 5;
  const exit = Number(exitPrice);
  const exitDateKey = toDateKey(exitDate);
  const cleanSymbol = String(symbol || '').trim().toUpperCase();
  const cleanBench = normalizeBenchmarkSymbol(benchmarkSymbol);

  if (!Number.isFinite(exit) || exit <= 0) {
    return { status: 'missing_ref', windowDays: win, benchmarkSymbol: cleanBench };
  }
  if (!exitDateKey) {
    return { status: 'unavailable', windowDays: win, benchmarkSymbol: cleanBench };
  }

  const normalizedStock = normalizeCandles(stockCandles);
  if (normalizedStock.length === 0) {
    return { status: 'unavailable', windowDays: win, benchmarkSymbol: cleanBench };
  }

  // Ruedas posteriores a la fecha de salida
  const postCandles = normalizedStock.filter((c) => c.date > exitDateKey);
  if (postCandles.length === 0) {
    return {
      status: 'pending',
      windowDays: win,
      sessionsElapsed: 0,
      isFinal: false,
      exitDate: exitDateKey,
      exitPrice: exit,
      targetDate: null,
      targetClose: null,
      stockReturnPct: null,
      windowLow: null,
      windowHigh: null,
      maxDropPct: null,
      maxRallyPct: null,
      benchmarkSymbol: cleanBench,
      benchmarkReturnPct: null,
      relativeVsBenchmark: null,
    };
  }

  const windowSlice = postCandles.slice(0, win);
  const sessionsElapsed = windowSlice.length;
  const targetCandle = windowSlice[windowSlice.length - 1];
  const targetDate = targetCandle.date;
  const targetClose = targetCandle.close;

  // Congelar únicamente cuando ya cerró oficialmente la N-ésima rueda
  const isFinal =
    postCandles.length > win ||
    (sessionsElapsed >= win && (!asOfDate || targetDate < asOfDate));

  let windowLow = Infinity;
  let windowHigh = -Infinity;
  for (const c of windowSlice) {
    if (c.low < windowLow) windowLow = c.low;
    if (c.high > windowHigh) windowHigh = c.high;
  }

  const rawStockReturnPct = ((targetClose - exit) / exit) * 100;
  const isShort = String(direction || 'buy').toLowerCase() === 'sell';
  const effectiveMove = isShort ? -rawStockReturnPct : rawStockReturnPct;

  const maxDropPct = ((windowLow - exit) / exit) * 100;
  const maxRallyPct = ((windowHigh - exit) / exit) * 100;

  let benchmarkReturnPct = null;
  let relativeVsBenchmark = null;
  const sameAsBenchmark =
    cleanSymbol === cleanBench || toYahooSymbol(cleanSymbol) === toYahooSymbol(cleanBench);

  if (!sameAsBenchmark && Array.isArray(benchmarkCandles) && benchmarkCandles.length > 0) {
    const normalizedBench = normalizeCandles(benchmarkCandles);
    const benchStart = findLastCandleOnOrBefore(normalizedBench, exitDateKey);
    const benchEnd = findLastCandleOnOrBefore(normalizedBench, targetDate);
    if (benchStart && benchEnd && benchStart.close > 0 && benchEnd.close > 0) {
      benchmarkReturnPct = ((benchEnd.close - benchStart.close) / benchStart.close) * 100;
      relativeVsBenchmark = effectiveMove - benchmarkReturnPct;
    }
  }

  return {
    status: 'ok',
    windowDays: win,
    sessionsElapsed,
    isFinal,
    exitDate: exitDateKey,
    exitPrice: exit,
    targetDate,
    targetClose,
    stockReturnPct: round4(rawStockReturnPct),
    windowLow,
    windowHigh,
    maxDropPct: round4(maxDropPct),
    maxRallyPct: round4(maxRallyPct),
    benchmarkSymbol: sameAsBenchmark ? null : cleanBench,
    benchmarkReturnPct: round4(benchmarkReturnPct),
    relativeVsBenchmark: round4(relativeVsBenchmark),
  };
}

function formatDbRow(row) {
  return {
    tradeId: row.trade_id,
    symbol: row.symbol,
    status: 'ok',
    windowDays: Number(row.window_days),
    sessionsElapsed: Number(row.sessions_elapsed),
    isFinal: Boolean(row.is_final),
    cached: true,
    exitDate: toDateKey(row.exit_date),
    exitPrice: Number(row.exit_price),
    targetDate: toDateKey(row.target_date),
    targetClose: Number(row.target_close),
    stockReturnPct: Number(row.stock_return_pct),
    windowLow: row.window_low !== null ? Number(row.window_low) : null,
    windowHigh: row.window_high !== null ? Number(row.window_high) : null,
    maxDropPct: row.max_drop_pct !== null ? Number(row.max_drop_pct) : null,
    maxRallyPct: row.max_rally_pct !== null ? Number(row.max_rally_pct) : null,
    benchmarkSymbol: row.benchmark_symbol || null,
    benchmarkReturnPct: row.benchmark_return_pct !== null ? Number(row.benchmark_return_pct) : null,
    relativeVsBenchmark: row.relative_vs_benchmark !== null ? Number(row.relative_vs_benchmark) : null,
  };
}

function chooseYahooRange(oldestDateKey, now = new Date()) {
  if (!oldestDateKey) return '6mo';
  const oldestMs = new Date(`${oldestDateKey}T00:00:00Z`).getTime();
  if (Number.isNaN(oldestMs)) return '1y';
  const daysAgo = (now.getTime() - oldestMs) / (1000 * 60 * 60 * 24);
  if (daysAgo <= 140) return '6mo';
  if (daysAgo <= 320) return '1y';
  if (daysAgo <= 680) return '2y';
  return '5y';
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let nextIdx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIdx < items.length) {
      const idx = nextIdx++;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
  return results;
}

/**
 * Obtiene o calcula (y congela si ya cumplió la ventana) los insights post-salida de una lista de trades.
 */
async function getOrComputeExitInsights({
  db,
  userId,
  tradeIds = [],
  windowDays = 5,
  fetchChart = fetchYahooChartDirect,
  asOfDate = getTodayNyDateKey(),
}) {
  const win = VALID_WINDOWS.has(Number(windowDays)) ? Number(windowDays) : 5;
  const cleanIds = [...new Set(tradeIds.map((id) => parseInt(id, 10)).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 100);

  if (cleanIds.length === 0) {
    return { windowDays: win, insights: {} };
  }

  const placeholders = cleanIds.map(() => '?').join(',');
  const [tradeRows] = await db.execute(
    `SELECT id, symbol, type, exit_price, closed_at, status
     FROM trades
     WHERE user_id = ? AND status = 'closed' AND id IN (${placeholders})`,
    [userId, ...cleanIds]
  );

  if (tradeRows.length === 0) {
    return { windowDays: win, insights: {} };
  }

  const foundIds = tradeRows.map((t) => t.id);
  const foundPlaceholders = foundIds.map(() => '?').join(',');

  // 1. Leer insights ya congelados en MySQL (si is_final = 1 nunca se recalculan)
  const [cachedRows] = await db.execute(
    `SELECT * FROM trade_exit_insights
     WHERE user_id = ? AND window_days = ? AND trade_id IN (${foundPlaceholders})`,
    [userId, win, ...foundIds]
  );

  const cachedByTradeId = new Map();
  for (const row of cachedRows) {
    cachedByTradeId.set(row.trade_id, row);
  }

  const insights = {};
  const toCompute = [];

  for (const trade of tradeRows) {
    const existing = cachedByTradeId.get(trade.id);
    const tradeExitDate = toDateKey(trade.closed_at);
    const tradeExitPrice = Number(trade.exit_price);

    if (
      existing &&
      Number(existing.is_final) === 1 &&
      toDateKey(existing.exit_date) === tradeExitDate &&
      Math.abs(Number(existing.exit_price) - tradeExitPrice) < 1e-4
    ) {
      insights[trade.id] = formatDbRow(existing);
    } else {
      toCompute.push(trade);
    }
  }

  if (toCompute.length === 0) {
    return { windowDays: win, insights };
  }

  // 2. Resolver benchmarks desde tracked_symbols + fallback regional
  const uniqueTradeSymbols = [...new Set(toCompute.map((t) => String(t.symbol || '').trim().toUpperCase()).filter(Boolean))];
  const trackedMap = {};
  if (uniqueTradeSymbols.length > 0) {
    const symPlaceholders = uniqueTradeSymbols.map(() => '?').join(',');
    try {
      const [tsRows] = await db.execute(
        `SELECT symbol, index_symbol FROM tracked_symbols WHERE symbol IN (${symPlaceholders})`,
        uniqueTradeSymbols
      );
      for (const r of tsRows) {
        if (r.symbol && r.index_symbol) {
          trackedMap[String(r.symbol).trim().toUpperCase()] = String(r.index_symbol).trim().toUpperCase();
        }
      }
    } catch (err) {
      console.warn('[TradeInsights] No se pudo consultar tracked_symbols:', err.message);
    }
  }

  // 3. Agrupar descargas únicas por símbolo de Yahoo con rango mínimo suficiente
  const rangeByYahooSym = new Map();
  const trackSymbolRange = (rawSym, dateKey) => {
    const yahooSym = toYahooSymbol(rawSym);
    if (!yahooSym) return;
    const prev = rangeByYahooSym.get(yahooSym);
    if (!prev || (dateKey && dateKey < prev)) {
      rangeByYahooSym.set(yahooSym, dateKey);
    }
  };

  const tradeMeta = toCompute.map((trade) => {
    const cleanSym = String(trade.symbol || '').trim().toUpperCase();
    const benchSym = resolveBenchmarkSymbol(cleanSym, trackedMap);
    const exitDateKey = toDateKey(trade.closed_at);
    if (exitDateKey && Number(trade.exit_price) > 0) {
      trackSymbolRange(cleanSym, exitDateKey);
      if (benchSym && benchSym !== cleanSym) {
        trackSymbolRange(benchSym, exitDateKey);
      }
    }
    return { trade, cleanSym, benchSym, exitDateKey };
  });

  const candlesByYahooSym = new Map();
  const symbolsToFetch = Array.from(rangeByYahooSym.entries());

  await mapWithConcurrency(symbolsToFetch, 4, async ([yahooSym, oldestDateKey]) => {
    const range = chooseYahooRange(oldestDateKey);
    try {
      const chart = await fetchChart(yahooSym, { range, interval: '1d', timeoutMs: 12000 });
      candlesByYahooSym.set(yahooSym, Array.isArray(chart?.quotes) ? chart.quotes : []);
    } catch (err) {
      console.warn(`[TradeInsights] Yahoo sin datos para ${yahooSym}: ${err.message}`);
      candlesByYahooSym.set(yahooSym, []);
    }
  });

  // 4. Calcular y persistir los que ya cerraron su ventana (isFinal = true)
  for (const { trade, cleanSym, benchSym } of tradeMeta) {
    const stockCandles = candlesByYahooSym.get(toYahooSymbol(cleanSym)) || [];
    const benchmarkCandles = benchSym ? (candlesByYahooSym.get(toYahooSymbol(benchSym)) || []) : [];

    const computed = computeWindowInsight({
      symbol: cleanSym,
      exitDate: trade.closed_at,
      exitPrice: trade.exit_price,
      direction: trade.type,
      windowDays: win,
      stockCandles,
      benchmarkCandles,
      benchmarkSymbol: benchSym,
      asOfDate,
    });

    const payload = {
      tradeId: trade.id,
      symbol: cleanSym,
      cached: false,
      ...computed,
    };

    insights[trade.id] = payload;

    // Guardar para siempre en MySQL una vez completada la ventana oficial
    if (computed.status === 'ok' && computed.isFinal) {
      try {
        await db.execute(
          `INSERT INTO trade_exit_insights
            (trade_id, user_id, symbol, window_days, exit_date, exit_price,
             target_date, target_close, sessions_elapsed, is_final,
             stock_return_pct, window_low, window_high, max_drop_pct, max_rally_pct,
             benchmark_symbol, benchmark_return_pct, relative_vs_benchmark)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             symbol = VALUES(symbol),
             exit_date = VALUES(exit_date),
             exit_price = VALUES(exit_price),
             target_date = VALUES(target_date),
             target_close = VALUES(target_close),
             sessions_elapsed = VALUES(sessions_elapsed),
             is_final = 1,
             stock_return_pct = VALUES(stock_return_pct),
             window_low = VALUES(window_low),
             window_high = VALUES(window_high),
             max_drop_pct = VALUES(max_drop_pct),
             max_rally_pct = VALUES(max_rally_pct),
             benchmark_symbol = VALUES(benchmark_symbol),
             benchmark_return_pct = VALUES(benchmark_return_pct),
             relative_vs_benchmark = VALUES(relative_vs_benchmark)`,
          [
            trade.id,
            userId,
            cleanSym,
            win,
            computed.exitDate,
            computed.exitPrice,
            computed.targetDate,
            computed.targetClose,
            computed.sessionsElapsed,
            computed.stockReturnPct,
            computed.windowLow,
            computed.windowHigh,
            computed.maxDropPct,
            computed.maxRallyPct,
            computed.benchmarkSymbol,
            computed.benchmarkReturnPct,
            computed.relativeVsBenchmark,
          ]
        );
      } catch (dbErr) {
        console.warn(`[TradeInsights] Error guardando insight congelado trade ${trade.id}:`, dbErr.message);
      }
    }
  }

  return { windowDays: win, insights };
}

module.exports = {
  computeWindowInsight,
  getOrComputeExitInsights,
  resolveBenchmarkSymbol,
  normalizeBenchmarkSymbol,
  toYahooSymbol,
  toDateKey,
  getTodayNyDateKey,
};
