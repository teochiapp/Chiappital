// services/dayReviewService.js
// Registra y consulta el rendimiento diario del portafolio vs SPY y QQQ.
// Cierre automático todos los días hábiles a las 18:00 hora Argentina (America/Argentina/Buenos_Aires).

const { fetchYahooChartDirect } = require('./marketSyncService');
const { createBondsService } = require('./bondsService');
const { toYahooSymbol, toDateKey } = require('./tradeInsightsService');

const ARGENTINA_TZ = 'America/Argentina/Buenos_Aires';
const bondsService = createBondsService();

// Cache en memoria para series diarias de QQQ y SPY (5 minutos)
const indexSeriesCache = new Map();
const INDEX_CACHE_TTL_MS = 5 * 60 * 1000;

function round4(val) {
  return typeof val === 'number' && Number.isFinite(val) ? Math.round(val * 10000) / 10000 : null;
}

function round2(val) {
  return typeof val === 'number' && Number.isFinite(val) ? Math.round(val * 100) / 100 : null;
}

/**
 * Obtiene fecha y hora actual en horario de Argentina (UTC-3).
 */
function getArgentinaNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ARGENTINA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }

  const year = parseInt(map.year, 10);
  const month = parseInt(map.month, 10);
  const day = parseInt(map.day, 10);
  const rawHour = parseInt(map.hour, 10);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = parseInt(map.minute, 10);
  const dateKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Dom .. 6=Sáb
  const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
  const isAfterClose = hour >= 18;

  return { year, month, day, hour, minute, dateKey, dayOfWeek, isWeekday, isAfterClose };
}

/**
 * A partir de velas diarias de Yahoo, construye un Map YYYY-MM-DD -> { close, prevClose, changePct }.
 */
function computeDailyReturnsByDate(rawQuotes) {
  if (!Array.isArray(rawQuotes) || rawQuotes.length === 0) return new Map();

  const byDate = new Map();
  for (const q of rawQuotes) {
    const close = Number(q?.close);
    const dateKey = toDateKey(q?.date ?? q?.time);
    if (!dateKey || !Number.isFinite(close) || close <= 0) continue;
    byDate.set(dateKey, close);
  }

  const sorted = Array.from(byDate.entries()).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const result = new Map();
  for (let i = 0; i < sorted.length; i++) {
    const [dateKey, close] = sorted[i];
    const prevClose = i > 0 ? sorted[i - 1][1] : null;
    const changePct =
      prevClose && prevClose > 0 ? ((close - prevClose) / prevClose) * 100 : null;
    result.set(dateKey, { close, prevClose, changePct: round4(changePct) });
  }
  return result;
}

/**
 * Indexa variaciones diarias de bonos desde CompararFondos (para la fecha de rueda actual).
 */
function buildBondDailyMap(bondSnapshot) {
  const map = new Map();
  if (!bondSnapshot || !Array.isArray(bondSnapshot.bonds)) return { ruedaDate: null, quotes: map };

  const ruedaDate = toDateKey(bondSnapshot.rueda?.fechaRueda);
  const peers = new Map();
  for (const b of bondSnapshot.bonds) {
    if (b.moneda === 'USD' && b.tcType === 'MEP' && !b.precioStale && Number(b.precio) > 0) {
      peers.set(b.tickerBase, b);
    }
  }
  const refMep = bondSnapshot.bonds.find((b) => Number(b.mepReferencia) > 0)?.mepReferencia || null;

  for (const b of bondSnapshot.bonds) {
    const ticker = String(b.ticker || '').trim().toUpperCase();
    if (!ticker) continue;
    const isPesos = b.moneda === 'ARS';
    const rawPrice = Number(b.precio);
    const priceUsd =
      rawPrice > 0
        ? isPesos
          ? refMep > 0
            ? rawPrice / refMep
            : null
          : rawPrice
        : null;
    const dailyRaw = isPesos
      ? null
      : b.tcType === 'ARS'
        ? peers.get(b.tickerBase)?.pctChange
        : b.pctChange;
    const changePct = typeof dailyRaw === 'number' && Number.isFinite(dailyRaw) ? dailyRaw : null;
    map.set(ticker, { close: priceUsd, changePct: round4(changePct), ruedaDate });
  }

  return { ruedaDate, quotes: map };
}

/**
 * Calcula el rendimiento diario ponderado del portafolio para una fecha objetivo (YYYY-MM-DD).
 * Coincide con la fórmula del Dashboard: suma(dir * cambio_hoy * peso / 100).
 */
function calculatePortfolioDailyGain({
  openTrades = [],
  targetDate,
  equitySeriesBySymbol = new Map(),
  bondData = { ruedaDate: null, quotes: new Map() },
}) {
  let portfolioGain = 0;
  let coveredWeight = 0;
  let totalWeight = 0;

  for (const trade of openTrades) {
    const symbol = String(trade.symbol || '').trim().toUpperCase();
    const weight = parseFloat(trade.portfolio_percentage) || 0;
    if (!symbol || weight <= 0) continue;

    totalWeight += weight;
    const direction = String(trade.type || 'buy').toLowerCase() === 'sell' ? -1 : 1;
    const entryPrice = parseFloat(trade.entry_price) || 0;
    const createdDateKey = toDateKey(trade.created_at ?? trade.createdAt);

    let dayEntry = null;
    const bondKey = symbol.endsWith('.BA') ? symbol.slice(0, -3) : symbol;
    if (bondData?.quotes?.has(bondKey)) {
      const bq = bondData.quotes.get(bondKey);
      if (bq && bq.ruedaDate === targetDate && bq.changePct !== null) {
        dayEntry = { close: bq.close, changePct: bq.changePct };
      }
    } else {
      const series = equitySeriesBySymbol.get(toYahooSymbol(symbol));
      if (series && series.has(targetDate)) {
        dayEntry = series.get(targetDate);
      }
    }

    if (!dayEntry || dayEntry.changePct === null) continue;

    // Si la posición se abrió hoy mismo (intradía), medir desde entry_price hasta el cierre del día
    const isIntradayOpen =
      entryPrice > 0 &&
      dayEntry.close > 0 &&
      createdDateKey &&
      createdDateKey === targetDate;

    const effectiveDayChange = isIntradayOpen
      ? ((dayEntry.close - entryPrice) / entryPrice) * 100
      : dayEntry.changePct;

    portfolioGain += (direction * effectiveDayChange * weight) / 100;
    coveredWeight += weight;
  }

  if (coveredWeight <= 0) {
    return { portfolioGainPct: null, coveredWeight: 0, totalWeight: round2(totalWeight) };
  }

  return {
    portfolioGainPct: round4(portfolioGain),
    coveredWeight: round2(coveredWeight),
    totalWeight: round2(totalWeight),
  };
}

async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let idx = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current], current);
    }
  });
  await Promise.all(runners);
  return results;
}

function chooseRangeForMonth(year, month, now = new Date()) {
  const targetMs = Date.UTC(year, month - 1, 1);
  const daysAgo = (now.getTime() - targetMs) / (1000 * 60 * 60 * 24);
  if (daysAgo <= 140) return '6mo';
  if (daysAgo <= 320) return '1y';
  if (daysAgo <= 680) return '2y';
  return '5y';
}

async function getIndexDailySeries(symbol, range, fetchChart = fetchYahooChartDirect) {
  const key = `${symbol}:${range}`;
  const cached = indexSeriesCache.get(key);
  if (cached && Date.now() - cached.at < INDEX_CACHE_TTL_MS) {
    return cached.series;
  }
  try {
    const chart = await fetchChart(symbol, { range, interval: '1d', timeoutMs: 12000 });
    const series = computeDailyReturnsByDate(chart?.quotes || []);
    indexSeriesCache.set(key, { at: Date.now(), series });
    return series;
  } catch (err) {
    console.warn(`[DayReview] Error obteniendo serie diaria de ${symbol}:`, err.message);
    return cached?.series || new Map();
  }
}

async function fetchSymbolSeriesBatch(symbols, range, fetchChart = fetchYahooChartDirect) {
  const uniqueYahoo = [...new Set(symbols.map((s) => toYahooSymbol(s)).filter(Boolean))];
  const result = new Map();
  await mapWithConcurrency(uniqueYahoo, 4, async (yahooSym) => {
    try {
      const chart = await fetchChart(yahooSym, { range, interval: '1d', timeoutMs: 12000 });
      result.set(yahooSym, computeDailyReturnsByDate(chart?.quotes || []));
    } catch {
      result.set(yahooSym, new Map());
    }
  });
  return result;
}

async function safeGetBondData(getBondsFn) {
  try {
    const snap = await getBondsFn();
    return buildBondDailyMap(snap);
  } catch {
    return { ruedaDate: null, quotes: new Map() };
  }
}

/**
 * Captura y guarda el cierre diario de una cuenta específica en daily_portfolio_reviews.
 * Preserva cualquier nota (note) que el usuario ya haya escrito para esa fecha.
 */
async function captureDailyReviewForAccount({
  db,
  userId,
  accountType = 'propia',
  dateKey,
  isAutoCaptured = false,
  fetchChart = fetchYahooChartDirect,
  getBonds = () => bondsService.getBonds(),
  equitySeriesBySymbol = null,
  bondData = null,
  spySeries = null,
  qqqSeries = null,
}) {
  const [openTrades] = await db.execute(
    `SELECT id, symbol, type, entry_price, portfolio_percentage, created_at
     FROM trades
     WHERE user_id = ? AND account_type = ? AND status = 'open'`,
    [userId, accountType]
  );

  const spyMap = spySeries || (await getIndexDailySeries('SPY', '1mo', fetchChart));
  const qqqMap = qqqSeries || (await getIndexDailySeries('QQQ', '1mo', fetchChart));

  const spyDay = spyMap.get(dateKey);
  const qqqDay = qqqMap.get(dateKey);

  // Si SPY no tuvo rueda en esta fecha (ej. feriado US), no guardamos cierre automático ficticio
  if (!spyDay && !qqqDay) {
    return { skipped: true, reason: 'no_market_session', dateKey };
  }

  const resolvedBonds = bondData || (await safeGetBondData(getBonds));
  let resolvedSeries = equitySeriesBySymbol;
  if (!resolvedSeries) {
    const equitySyms = openTrades
      .map((t) => String(t.symbol || '').trim().toUpperCase())
      .filter((s) => s && !resolvedBonds.quotes.has(s.endsWith('.BA') ? s.slice(0, -3) : s));
    resolvedSeries = await fetchSymbolSeriesBatch(equitySyms, '1mo', fetchChart);
  }

  const { portfolioGainPct, coveredWeight } = calculatePortfolioDailyGain({
    openTrades,
    targetDate: dateKey,
    equitySeriesBySymbol: resolvedSeries,
    bondData: resolvedBonds,
  });

  const spyGainPct = spyDay?.changePct ?? null;
  const qqqGainPct = qqqDay?.changePct ?? null;
  const diffVsSpyPct =
    portfolioGainPct !== null && spyGainPct !== null
      ? round4(portfolioGainPct - spyGainPct)
      : null;

  await db.execute(
    `INSERT INTO daily_portfolio_reviews
      (user_id, account_type, review_date, portfolio_gain_pct, qqq_gain_pct, spy_gain_pct,
       diff_vs_spy_pct, covered_weight, is_auto_captured, captured_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
       portfolio_gain_pct = VALUES(portfolio_gain_pct),
       qqq_gain_pct = VALUES(qqq_gain_pct),
       spy_gain_pct = VALUES(spy_gain_pct),
       diff_vs_spy_pct = VALUES(diff_vs_spy_pct),
       covered_weight = VALUES(covered_weight),
       is_auto_captured = GREATEST(is_auto_captured, VALUES(is_auto_captured)),
       captured_at = NOW()`,
    [
      userId,
      accountType,
      dateKey,
      portfolioGainPct,
      qqqGainPct,
      spyGainPct,
      diffVsSpyPct,
      coveredWeight,
      isAutoCaptured ? 1 : 0,
    ]
  );

  return {
    skipped: false,
    dateKey,
    portfolioGainPct,
    qqqGainPct,
    spyGainPct,
    diffVsSpyPct,
    coveredWeight,
    isAutoCaptured,
  };
}

/**
 * Job automático de las 18:00 hora Argentina: captura el cierre diario para todas las cuentas
 * con posiciones abiertas que aún no hayan sido capturadas hoy.
 */
async function captureDailyReviewsForAllUsers({
  db,
  now = new Date(),
  fetchChart = fetchYahooChartDirect,
  getBonds = () => bondsService.getBonds(),
}) {
  const arg = getArgentinaNow(now);
  if (!arg.isWeekday || !arg.isAfterClose) {
    return { executed: false, reason: 'before_18_ar_or_weekend', dateKey: arg.dateKey };
  }

  const [accounts] = await db.execute(
    `SELECT DISTINCT user_id, account_type
     FROM trades
     WHERE status = 'open'`
  );

  if (!accounts || accounts.length === 0) {
    return { executed: true, captured: 0, dateKey: arg.dateKey };
  }

  // Filtrar cuentas que aún no tienen captura automática o valor manual hoy
  const [alreadyCaptured] = await db.execute(
    `SELECT user_id, account_type
     FROM daily_portfolio_reviews
     WHERE review_date = ? AND (is_auto_captured = 1 OR portfolio_gain_pct IS NOT NULL)`,
    [arg.dateKey]
  );
  const doneSet = new Set(alreadyCaptured.map((r) => `${r.user_id}:${r.account_type}`));
  const pendingAccounts = accounts.filter((a) => !doneSet.has(`${a.user_id}:${a.account_type}`));

  if (pendingAccounts.length === 0) {
    return { executed: true, captured: 0, alreadyDone: true, dateKey: arg.dateKey };
  }

  const [spySeries, qqqSeries, bondData] = await Promise.all([
    getIndexDailySeries('SPY', '1mo', fetchChart),
    getIndexDailySeries('QQQ', '1mo', fetchChart),
    safeGetBondData(getBonds),
  ]);

  if (!spySeries.has(arg.dateKey) && !qqqSeries.has(arg.dateKey)) {
    return { executed: false, reason: 'market_holiday', dateKey: arg.dateKey };
  }

  // Batch único de todos los símbolos abiertos para minimizar requests a Yahoo
  const [allOpenSyms] = await db.execute(
    `SELECT DISTINCT symbol FROM trades WHERE status = 'open'`
  );
  const equitySyms = allOpenSyms
    .map((r) => String(r.symbol || '').trim().toUpperCase())
    .filter((s) => s && !bondData.quotes.has(s.endsWith('.BA') ? s.slice(0, -3) : s));
  const equitySeriesBySymbol = await fetchSymbolSeriesBatch(equitySyms, '1mo', fetchChart);

  let captured = 0;
  for (const acc of pendingAccounts) {
    try {
      const res = await captureDailyReviewForAccount({
        db,
        userId: acc.user_id,
        accountType: acc.account_type,
        dateKey: arg.dateKey,
        isAutoCaptured: true,
        fetchChart,
        getBonds,
        equitySeriesBySymbol,
        bondData,
        spySeries,
        qqqSeries,
      });
      if (!res.skipped) captured++;
    } catch (err) {
      console.warn(
        `[DayReview] Error capturando cierre para user=${acc.user_id} (${acc.account_type}):`,
        err.message
      );
    }
  }

  return { executed: true, captured, dateKey: arg.dateKey };
}

/**
 * Devuelve la grilla completa del mes (un registro por cada día del mes) mezclando:
 * - Cierres guardados y notas desde MySQL
 * - Retornos diarios de SPY y QQQ
 * - Captura automática si ya pasaron las 18:00 AR de hoy, o preview en vivo si es durante la rueda.
 */
async function getMonthDayReviews({
  db,
  userId,
  accountType = 'propia',
  year,
  month, // 1..12
  now = new Date(),
  fetchChart = fetchYahooChartDirect,
  getBonds = () => bondsService.getBonds(),
}) {
  const arg = getArgentinaNow(now);
  const y = Number.isInteger(year) ? year : arg.year;
  const m = Number.isInteger(month) && month >= 1 && month <= 12 ? month : arg.month;

  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const startDate = `${y}-${String(m).padStart(2, '0')}-01`;
  const endDate = `${y}-${String(m).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

  const isCurrentMonth = y === arg.year && m === arg.month;
  const range = chooseRangeForMonth(y, m, now);

  const [dbRowsRes, spySeries, qqqSeries] = await Promise.all([
    db.execute(
      `SELECT * FROM daily_portfolio_reviews
       WHERE user_id = ? AND account_type = ? AND review_date BETWEEN ? AND ?
       ORDER BY review_date ASC`,
      [userId, accountType, startDate, endDate]
    ),
    getIndexDailySeries('SPY', range, fetchChart),
    getIndexDailySeries('QQQ', range, fetchChart),
  ]);

  let dbRows = dbRowsRes[0] || [];
  let byDate = new Map(dbRows.map((r) => [toDateKey(r.review_date), r]));

  // Si estamos en el mes actual, es día hábil, ya pasaron las 18:00 AR y hoy no se capturó aún: capturar automáticamente
  const todayDbRow = byDate.get(arg.dateKey);
  if (
    isCurrentMonth &&
    arg.isWeekday &&
    arg.isAfterClose &&
    (!todayDbRow || (Number(todayDbRow.is_auto_captured) !== 1 && todayDbRow.portfolio_gain_pct === null)) &&
    (spySeries.has(arg.dateKey) || qqqSeries.has(arg.dateKey))
  ) {
    try {
      await captureDailyReviewForAccount({
        db,
        userId,
        accountType,
        dateKey: arg.dateKey,
        isAutoCaptured: true,
        fetchChart,
        getBonds,
        spySeries,
        qqqSeries,
      });
      const [refreshed] = await db.execute(
        `SELECT * FROM daily_portfolio_reviews
         WHERE user_id = ? AND account_type = ? AND review_date BETWEEN ? AND ?
         ORDER BY review_date ASC`,
        [userId, accountType, startDate, endDate]
      );
      dbRows = refreshed || [];
      byDate = new Map(dbRows.map((r) => [toDateKey(r.review_date), r]));
    } catch (err) {
      console.warn('[DayReview] No se pudo auto-capturar el cierre de hoy:', err.message);
    }
  }

  // Preview en vivo para hoy antes de las 18:00 AR si aún no está guardado
  let todayLivePreview = null;
  const currentTodayRow = byDate.get(arg.dateKey);
  if (
    isCurrentMonth &&
    arg.isWeekday &&
    (!currentTodayRow || currentTodayRow.portfolio_gain_pct === null) &&
    (spySeries.has(arg.dateKey) || qqqSeries.has(arg.dateKey))
  ) {
    try {
      const [openTrades] = await db.execute(
        `SELECT id, symbol, type, entry_price, portfolio_percentage, created_at
         FROM trades
         WHERE user_id = ? AND account_type = ? AND status = 'open'`,
        [userId, accountType]
      );
      if (openTrades.length > 0) {
        const bondData = await safeGetBondData(getBonds);
        const equitySyms = openTrades
          .map((t) => String(t.symbol || '').trim().toUpperCase())
          .filter((s) => s && !bondData.quotes.has(s.endsWith('.BA') ? s.slice(0, -3) : s));
        const equitySeries = await fetchSymbolSeriesBatch(equitySyms, '1mo', fetchChart);
        const liveCalc = calculatePortfolioDailyGain({
          openTrades,
          targetDate: arg.dateKey,
          equitySeriesBySymbol: equitySeries,
          bondData,
        });
        if (liveCalc.portfolioGainPct !== null) {
          todayLivePreview = liveCalc;
        }
      }
    } catch (err) {
      console.warn('[DayReview] Error calculando preview intradía:', err.message);
    }
  }

  const days = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dateKey = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const isWeekend = dow === 0 || dow === 6;
    const isToday = dateKey === arg.dateKey;
    const isFuture = dateKey > arg.dateKey;

    const saved = byDate.get(dateKey) || null;
    const spyFromMarket = spySeries.get(dateKey)?.changePct ?? null;
    const qqqFromMarket = qqqSeries.get(dateKey)?.changePct ?? null;

    let portfolioGainPct =
      saved && saved.portfolio_gain_pct !== null ? Number(saved.portfolio_gain_pct) : null;
    let coveredWeight =
      saved && saved.covered_weight !== null ? Number(saved.covered_weight) : null;
    let isLivePreview = false;

    if (isToday && portfolioGainPct === null && todayLivePreview) {
      portfolioGainPct = todayLivePreview.portfolioGainPct;
      coveredWeight = todayLivePreview.coveredWeight;
      isLivePreview = true;
    }

    const spyGainPct =
      saved && saved.spy_gain_pct !== null ? Number(saved.spy_gain_pct) : spyFromMarket;
    const qqqGainPct =
      saved && saved.qqq_gain_pct !== null ? Number(saved.qqq_gain_pct) : qqqFromMarket;

    const diffVsSpyPct =
      portfolioGainPct !== null && spyGainPct !== null
        ? round4(portfolioGainPct - spyGainPct)
        : saved && saved.diff_vs_spy_pct !== null
          ? Number(saved.diff_vs_spy_pct)
          : null;

    days.push({
      date: dateKey,
      dayOfMonth: d,
      dayOfWeek: dow,
      isWeekend,
      isToday,
      isFuture,
      portfolioGainPct,
      qqqGainPct,
      spyGainPct,
      diffVsSpyPct,
      coveredWeight,
      note: saved?.note || '',
      isAutoCaptured: Boolean(saved && Number(saved.is_auto_captured) === 1),
      isSavedClose: Boolean(saved && saved.portfolio_gain_pct !== null),
      isLivePreview,
      capturedAt: saved?.captured_at || null,
    });
  }

  return {
    year: y,
    month: m,
    accountType,
    argentinaNow: arg,
    days,
  };
}

/**
 * Guarda o actualiza la nota del día sin alterar los porcentajes capturados.
 */
async function saveDayReviewNote({ db, userId, accountType = 'propia', reviewDate, note = '' }) {
  const cleanDate = toDateKey(reviewDate);
  if (!cleanDate) {
    const err = new Error('Fecha de review inválida (usar YYYY-MM-DD).');
    err.status = 400;
    throw err;
  }

  const trimmedNote = String(note ?? '').trim();

  await db.execute(
    `INSERT INTO daily_portfolio_reviews (user_id, account_type, review_date, note)
     VALUES (?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE note = VALUES(note)`,
    [userId, accountType, cleanDate, trimmedNote || null]
  );

  return { date: cleanDate, accountType, note: trimmedNote };
}

/**
 * Permite editar manualmente el Portfolio Gain % de cualquier día sin perder la nota.
 * Recalcula automáticamente diff_vs_spy_pct.
 */
async function saveDayReviewPortfolioGain({
  db,
  userId,
  accountType = 'propia',
  reviewDate,
  portfolioGainPct,
  spyGainPct = null,
  qqqGainPct = null,
}) {
  const cleanDate = toDateKey(reviewDate);
  if (!cleanDate) {
    const err = new Error('Fecha de review inválida (usar YYYY-MM-DD).');
    err.status = 400;
    throw err;
  }

  let parsedGain = null;
  if (portfolioGainPct !== null && portfolioGainPct !== '' && portfolioGainPct !== undefined) {
    const num = Number(portfolioGainPct);
    if (!Number.isFinite(num) || Math.abs(num) > 500) {
      const err = new Error('El rendimiento del portafolio debe ser un porcentaje numérico válido.');
      err.status = 400;
      throw err;
    }
    parsedGain = round4(num);
  }

  const [existingRows] = await db.execute(
    `SELECT spy_gain_pct, qqq_gain_pct FROM daily_portfolio_reviews
     WHERE user_id = ? AND account_type = ? AND review_date = ?`,
    [userId, accountType, cleanDate]
  );
  const existing = existingRows?.[0] || null;

  const resolvedSpy =
    existing && existing.spy_gain_pct !== null
      ? Number(existing.spy_gain_pct)
      : spyGainPct !== null && spyGainPct !== undefined && Number.isFinite(Number(spyGainPct))
        ? round4(Number(spyGainPct))
        : null;

  const resolvedQqq =
    existing && existing.qqq_gain_pct !== null
      ? Number(existing.qqq_gain_pct)
      : qqqGainPct !== null && qqqGainPct !== undefined && Number.isFinite(Number(qqqGainPct))
        ? round4(Number(qqqGainPct))
        : null;

  const diffVsSpyPct =
    parsedGain !== null && resolvedSpy !== null ? round4(parsedGain - resolvedSpy) : null;

  await db.execute(
    `INSERT INTO daily_portfolio_reviews
      (user_id, account_type, review_date, portfolio_gain_pct, qqq_gain_pct, spy_gain_pct, diff_vs_spy_pct, captured_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
     ON DUPLICATE KEY UPDATE
       portfolio_gain_pct = VALUES(portfolio_gain_pct),
       qqq_gain_pct = COALESCE(qqq_gain_pct, VALUES(qqq_gain_pct)),
       spy_gain_pct = COALESCE(spy_gain_pct, VALUES(spy_gain_pct)),
       diff_vs_spy_pct = VALUES(diff_vs_spy_pct),
       captured_at = NOW()`,
    [userId, accountType, cleanDate, parsedGain, resolvedQqq, resolvedSpy, diffVsSpyPct]
  );

  return {
    date: cleanDate,
    accountType,
    portfolioGainPct: parsedGain,
    spyGainPct: resolvedSpy,
    qqqGainPct: resolvedQqq,
    diffVsSpyPct,
  };
}

module.exports = {
  getArgentinaNow,
  computeDailyReturnsByDate,
  calculatePortfolioDailyGain,
  captureDailyReviewForAccount,
  captureDailyReviewsForAllUsers,
  getMonthDayReviews,
  saveDayReviewNote,
  saveDayReviewPortfolioGain,
};
