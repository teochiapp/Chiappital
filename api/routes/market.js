const express = require('express');
const router = express.Router();
const { getPool } = require('../database/db');
const { runSync, ensureEmaSnapshots, fetchYahooChartDirect } = require('../services/marketSyncService');
const { getMacroSummary, getSectorSummary } = require('../services/macroSectorService');
const { createBondsService } = require('../services/bondsService');

const bondsService = createBondsService();

// Cache 6h para betas empíricos y max drawdown calculados desde Yahoo Finance
const empiricalRiskCache = new Map();
const EMPIRICAL_RISK_TTL_MS = 6 * 60 * 60 * 1000;

// Mapeo de tickers BYMA/Merval a su ADR en USD (para Finnhub y beta en USD vs SPY)
const BYMA_TO_ADR_MAP = {
  YPFD: 'YPF',
  'YPFD.BA': 'YPF',
  'YPF.BA': 'YPF',
  'GGAL.BA': 'GGAL',
  'EDN.BA': 'EDN',
  PAMP: 'PAM',
  'PAMP.BA': 'PAM',
  'BMA.BA': 'BMA',
  'BBAR.BA': 'BBAR',
  'CEPU.BA': 'CEPU',
  'SUPV.BA': 'SUPV',
  'LOMA.BA': 'LOMA',
  TGSU2: 'TGS',
  'TGSU2.BA': 'TGS',
  TECO2: 'TEO',
  'TECO2.BA': 'TEO',
  CRES: 'CRESY',
  'CRES.BA': 'CRESY',
  IRSA: 'IRS',
  'IRSA.BA': 'IRS',
};

function toFinnhubSymbol(sym) {
  const upper = String(sym || '').trim().toUpperCase();
  return BYMA_TO_ADR_MAP[upper] || upper;
}

function weeklyReturnsByKey(quotes = []) {
  const valid = quotes
    .map((q) => ({
      key: q?.date ? new Date(q.date).toISOString().slice(0, 10) : null,
      close: Number(q?.adjclose ?? q?.close),
    }))
    .filter((q) => q.key && Number.isFinite(q.close) && q.close > 0)
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

  const returns = new Map();
  let peak = 0;
  let maxDrawdown = 0;
  for (let i = 0; i < valid.length; i++) {
    const c = valid[i].close;
    if (c > peak) peak = c;
    if (peak > 0) {
      const dd = ((c - peak) / peak) * 100;
      if (dd < maxDrawdown) maxDrawdown = dd;
    }
    if (i > 0) {
      const prev = valid[i - 1].close;
      if (prev > 0) returns.set(valid[i].key, (c - prev) / prev);
    }
  }
  return { returns, maxDrawdown: valid.length >= 20 ? Math.round(maxDrawdown * 100) / 100 : null };
}

function computeBetaFromWeeklyReturns(stockReturns, spyReturns) {
  const pairs = [];
  for (const [weekKey, rStock] of stockReturns.entries()) {
    const rSpy = spyReturns.get(weekKey);
    if (Number.isFinite(rStock) && Number.isFinite(rSpy)) {
      pairs.push([rStock, rSpy]);
    }
  }
  if (pairs.length < 18) return null;
  const n = pairs.length;
  const meanX = pairs.reduce((s, [, x]) => s + x, 0) / n;
  const meanY = pairs.reduce((s, [y]) => s + y, 0) / n;
  let cov = 0;
  let varX = 0;
  for (const [y, x] of pairs) {
    cov += (x - meanX) * (y - meanY);
    varX += (x - meanX) * (x - meanX);
  }
  if (!(varX > 1e-10)) return null;
  const beta = cov / varX;
  const clamped = Math.max(-3, Math.min(4, beta));
  return Math.round(clamped * 100) / 100;
}

async function computeEmpiricalRiskFromYahoo(symbols) {
  const out = {};
  const toFetch = [];
  const now = Date.now();

  for (const sym of symbols) {
    const cached = empiricalRiskCache.get(sym);
    if (cached && now - cached.at < EMPIRICAL_RISK_TTL_MS) {
      out[sym] = cached.value;
    } else {
      toFetch.push(sym);
    }
  }

  if (toFetch.length === 0) return out;

  let spyReturns = null;
  try {
    const spyChart = await fetchYahooChartDirect('SPY', { range: '1y', interval: '1wk', timeoutMs: 12000 });
    spyReturns = weeklyReturnsByKey(spyChart?.quotes || []).returns;
  } catch (err) {
    console.warn('[RiskMetrics] No se pudo obtener SPY semanal para beta empírico:', err.message);
    return out;
  }

  await Promise.all(
    toFetch.map(async (sym) => {
      try {
        const lookupSym = BYMA_TO_ADR_MAP[sym] || sym;
        const chart = await fetchYahooChartDirect(lookupSym, { range: '1y', interval: '1wk', timeoutMs: 12000 });
        const { returns, maxDrawdown } = weeklyReturnsByKey(chart?.quotes || []);
        const beta = computeBetaFromWeeklyReturns(returns, spyReturns);
        const value = { beta, max_drawdown_52w: maxDrawdown, betaSource: beta != null ? 'yahoo_empirical' : null };
        empiricalRiskCache.set(sym, { at: now, value });
        out[sym] = value;
      } catch (err) {
        console.warn(`[RiskMetrics] Beta empírico no disponible para ${sym}: ${err.message}`);
        empiricalRiskCache.set(sym, { at: now, value: { beta: null, max_drawdown_52w: null, betaSource: null } });
      }
    })
  );

  return out;
}

const BOND_DEFAULT_BETAS = {
  Soberano: 0.45,
  Provincial: 0.40,
  International: 0.30,
  ON: 0.25,
  CER: 0.15,
  DL: 0.15,
  DUAL: 0.15,
  TAMAR: 0.15,
  BONCAP: 0.15,
  LECAP: 0.10,
  FIJA: 0.15,
  Treasury: 0.05
};

const AR_SOVEREIGN_REGEX = /^(AO28|AL29|AL30|AL35|AL41|AE38|GD29|GD30|GD35|GD38|GD41|GD46|BPO[ABCD]\d|BPY26)[DC]?(\.BA)?$/i;

// Lectura por clave primaria para precios y EMA de una lista visible.
router.get('/instruments', async (req, res) => {
  const raw = typeof req.query.symbols === 'string' ? req.query.symbols : '';
  const symbols = [...new Set(raw.split(',').map(s => s.trim().toUpperCase()).filter(Boolean))];
  if (!symbols.length || symbols.length > 100 || symbols.some(s => s.length > 20)) {
    return res.status(400).json({ error: 'Se requieren entre 1 y 100 tickers válidos.' });
  }
  const queryInstruments = async (list) => {
    const [rows] = await getPool().query(
      `SELECT symbol, price, quote_time, ema_updated_at,
              COALESCE(
                JSON_UNQUOTE(JSON_EXTRACT(setup_factors, '$.currentEma21')),
                JSON_UNQUOTE(JSON_EXTRACT(setup_factors, '$.ema21'))
              ) AS ema21
       FROM market_snapshot WHERE symbol IN (?)`, [list]
    );
    return rows;
  };
  try {
    let rows = await queryInstruments(symbols);
    const bySymbol = new Map(rows.map(r => [r.symbol, r]));
    const missingEma = symbols.filter(sym => {
      const r = bySymbol.get(sym);
      return !r || !(Number(r.ema21) > 0) || !r.ema_updated_at;
    });

    // Calcular on-demand si faltan EMAs para los símbolos visibles (ej. Portafolio)
    if (missingEma.length > 0 && missingEma.length <= 50 && typeof ensureEmaSnapshots === 'function') {
      try {
        await ensureEmaSnapshots(missingEma);
        rows = await queryInstruments(symbols);
      } catch (e) {
        console.warn('On-demand EMA refresh skipped:', e.message);
      }
    }

    const instruments = Object.fromEntries(rows.map(row => [row.symbol, {
      price: Number(row.price) > 0 ? Number(row.price) : null,
      quoteTime: Number(row.quote_time) > 0 ? Number(row.quote_time) * 1000 : null,
      ema21: Number(row.ema21) > 0 ? Number(row.ema21) : null,
      emaUpdatedAt: row.ema_updated_at
    }]));
    res.json({ instruments });
  } catch (error) {
    console.error('Error leyendo instrumentos:', error.message);
    res.status(500).json({ error: 'No se pudieron obtener los instrumentos.' });
  }
});

// GET /api/market/snapshot
router.get('/snapshot', async (req, res) => {
  try {
    const db = getPool();
    const [rows] = await db.query(`
      SELECT ms.symbol, ms.price, ms.change_amount, ms.change_percent, ms.ema21_distance, 
             ms.rsi_weekly, ms.rsi_previous, ms.rsi_delta, ms.rsi_updated_at,
             ms.macd_weekly, ms.macd_signal, ms.macd_hist, ms.macd_prev_weekly, ms.macd_prev_signal, ms.macd_prev_hist,
             ms.drawdown_52w, ms.rs_value, ms.rs_previous, ms.rs_state, ms.rs_updated_at,
             ms.setup_state, ms.setup_verdict, ms.setup_factors, ms.op_score, ms.op_score_conclusions, ms.source, ms.updated_at, ms.status,
             ts.name, ts.market, ts.exchange, ms.market_regime,
             DATEDIFF(ts.next_earnings_date, CURDATE()) AS days_to_earnings
      FROM market_snapshot ms
      LEFT JOIN tracked_symbols ts ON ms.symbol = ts.symbol
    `);

    // Transformamos el array en un objeto indexado por symbol para facilidad del frontend
    const snapshot = {};
    rows.forEach(row => {
      snapshot[row.symbol] = {
        name: row.name || row.symbol,
        market: row.market || 'Equity',
        exchange: row.exchange || 'US',
        price: row.price !== null ? parseFloat(row.price) : null,
        changeAmount: row.change_amount !== null ? parseFloat(row.change_amount) : null,
        changePercent: row.change_percent !== null ? parseFloat(row.change_percent) : null,
        ema21Distance: row.ema21_distance !== null ? parseFloat(row.ema21_distance) : null,
        rsiWeekly: row.rsi_weekly !== null ? parseFloat(row.rsi_weekly) : null,
        rsiPrevious: row.rsi_previous !== null ? parseFloat(row.rsi_previous) : null,
        rsiDelta: row.rsi_delta !== null ? parseFloat(row.rsi_delta) : null,
        rsiUpdatedAt: row.rsi_updated_at,
        macdWeekly: row.macd_weekly !== null ? parseFloat(row.macd_weekly) : null,
        macdSignal: row.macd_signal !== null ? parseFloat(row.macd_signal) : null,
        macdHist: row.macd_hist !== null ? parseFloat(row.macd_hist) : null,
        macdPrevWeekly: row.macd_prev_weekly !== null ? parseFloat(row.macd_prev_weekly) : null,
        macdPrevSignal: row.macd_prev_signal !== null ? parseFloat(row.macd_prev_signal) : null,
        macdPrevHist: row.macd_prev_hist !== null ? parseFloat(row.macd_prev_hist) : null,
        drawdown52w: row.drawdown_52w !== null ? parseFloat(row.drawdown_52w) : null,
        rsValue: row.rs_value !== null ? parseFloat(row.rs_value) : null,
        rsPrevious: row.rs_previous !== null ? parseFloat(row.rs_previous) : null,
        rsState: row.rs_state,
        marketRegime: row.market_regime,
        daysToEarnings: row.days_to_earnings,
        rsUpdatedAt: row.rs_updated_at,
        setupState: row.setup_state,
        setupVerdict: row.setup_verdict,
        setupFactors: typeof row.setup_factors === 'string' ? JSON.parse(row.setup_factors) : row.setup_factors,
        opScore: row.op_score !== null ? parseInt(row.op_score, 10) : null,
        opScoreConclusions: typeof row.op_score_conclusions === 'string' ? JSON.parse(row.op_score_conclusions) : row.op_score_conclusions,
        source: row.source,
        updatedAt: row.updated_at,
        status: row.status
      };
    });

    res.json({ snapshot });
  } catch (error) {
    console.error('❌ Error obteniendo market snapshot:', error);
    res.status(500).json({ error: 'Error obteniendo market snapshot' });
  }
});

// GET /api/market/sync-now (opcional, para forzar)
router.post('/sync-now', async (req, res) => {
  // Disparamos asíncronamente
  runSync('force').catch(e => console.error('Error in manual sync:', e));
  res.json({ message: 'Sync started' });
});

// GET /api/market/logs (para frontend DebugConsole)
router.get('/logs', (req, res) => {
  const logger = require('../utils/logger');
  res.json({
    logs: logger.getLogs(),
    metrics: logger.getMetrics()
  });
});

// POST /api/market/truncate-snapshot
router.post('/truncate-snapshot', async (req, res) => {
  try {
    const db = getPool();
    await db.query('TRUNCATE TABLE market_snapshot');
    const logger = require('../utils/logger');
    logger.info('System', 'market_snapshot table truncated manually.');
    res.json({ message: 'Table truncated successfully' });
  } catch (error) {
    console.error('Error truncating table:', error);
    res.status(500).json({ error: 'Error truncating table' });
  }
});
// GET /api/market/risk-metrics?symbols=AAPL,MSFT
router.get('/risk-metrics', async (req, res) => {
  try {
    const { symbols } = req.query;
    if (!symbols) return res.json({ metrics: {} });

    const symbolList = symbols.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    if (!symbolList.length) return res.json({ metrics: {} });

    const FINNHUB_API_KEY = process.env.FINNHUB_API_KEY;
    const db = getPool();
    
    // 1. Fetch drawdown_52w from market_snapshot
    const placeholders = symbolList.map(() => '?').join(',');
    const [rows] = await db.query(
      `SELECT symbol, drawdown_52w, max_drawdown_52w FROM market_snapshot WHERE symbol IN (${placeholders})`,
      symbolList
    );
    const dbMetrics = {};
    rows.forEach(r => { 
      dbMetrics[r.symbol] = { 
        drawdown_52w: r.drawdown_52w != null ? parseFloat(r.drawdown_52w) : null,
        max_drawdown_52w: r.max_drawdown_52w != null ? Number(r.max_drawdown_52w) : null
      }; 
    });

    const metrics = {};
    const missingBetaSymbols = [];
    
    // 2. Fetch Beta from Finnhub Basic Financials (mapeando BYMA a ADR cuando corresponde)
    for (const sym of symbolList) {
      metrics[sym] = { ...dbMetrics[sym], beta: null };
      const finnhubSym = toFinnhubSymbol(sym);

      if (FINNHUB_API_KEY && !finnhubSym.endsWith('.BA')) {
        try {
          const response = await fetch(`https://finnhub.io/api/v1/stock/metric?symbol=${encodeURIComponent(finnhubSym)}&metric=all&token=${FINNHUB_API_KEY}`);
          if (response.ok) {
            const data = await response.json();
            if (data && data.metric && data.metric.beta !== undefined && data.metric.beta !== null && !isNaN(Number(data.metric.beta))) {
              metrics[sym].beta = Number(data.metric.beta);
            }
          }
        } catch (err) {
          console.error(`Error fetching beta for ${sym} from Finnhub:`, err.message);
        }
      }

      if (metrics[sym].beta === null || isNaN(metrics[sym].beta)) {
        metrics[sym].beta = null;
        missingBetaSymbols.push(sym);
      }
    }

    // 3. Beta por defecto para bonos (CompararFondos + patrones soberanos AR)
    const remainingForEmpirical = [];
    if (missingBetaSymbols.length > 0) {
      let bondsByTicker = new Map();
      try {
        const bondPayload = await bondsService.getBonds();
        for (const b of (bondPayload?.bonds || [])) {
          if (b?.ticker) bondsByTicker.set(String(b.ticker).trim().toUpperCase(), b);
        }
      } catch (err) {
        console.warn('No se pudo consultar bonos para beta default:', err.message);
      }

      for (const sym of missingBetaSymbols) {
        const clean = sym.endsWith('.BA') ? sym.slice(0, -3) : sym;
        const bond = bondsByTicker.get(sym) || bondsByTicker.get(clean);
        if (bond) {
          metrics[sym].beta = BOND_DEFAULT_BETAS[bond.tipo] ?? 0.30;
          metrics[sym].betaSource = 'bond_default';
          metrics[sym].bondType = bond.tipo;
          metrics[sym].isBond = true;
        } else if (AR_SOVEREIGN_REGEX.test(sym)) {
          metrics[sym].beta = BOND_DEFAULT_BETAS.Soberano;
          metrics[sym].betaSource = 'bond_default';
          metrics[sym].bondType = 'Soberano';
          metrics[sym].isBond = true;
        } else {
          remainingForEmpirical.push(sym);
        }
      }
    }

    // 4. Beta empírico semanal vs SPY (+ max_drawdown_52w) desde Yahoo Finance para acciones BYMA / sin Finnhub
    const needEmpirical = [
      ...new Set([
        ...remainingForEmpirical,
        ...symbolList.filter(
          (sym) => !metrics[sym]?.isBond && metrics[sym]?.max_drawdown_52w == null && metrics[sym]?.beta != null
        ),
      ]),
    ].slice(0, 25);

    if (needEmpirical.length > 0) {
      const empirical = await computeEmpiricalRiskFromYahoo(needEmpirical);
      for (const sym of needEmpirical) {
        const emp = empirical[sym];
        if (!emp) continue;
        if (metrics[sym].beta === null && emp.beta !== null) {
          metrics[sym].beta = emp.beta;
          metrics[sym].betaSource = emp.betaSource || 'yahoo_empirical';
        }
        if (metrics[sym].max_drawdown_52w == null && emp.max_drawdown_52w !== null) {
          metrics[sym].max_drawdown_52w = emp.max_drawdown_52w;
        }
      }
    }

    res.json({ metrics });
  } catch (error) {
    console.error('❌ Error obteniendo risk metrics:', error);
    res.status(500).json({ error: 'Error obteniendo risk metrics' });
  }
});

// GET /api/market/macro-summary
router.get('/macro-summary', async (req, res) => {
  try {
    const force = req.query.force === 'true';
    const data = await getMacroSummary(force);
    res.json(data);
  } catch (error) {
    console.error('❌ Error in /macro-summary:', error);
    res.status(500).json({ error: 'Error obteniendo datos macro' });
  }
});

// GET /api/market/sector-summary
router.get('/sector-summary', async (req, res) => {
  try {
    const force = req.query.force === 'true';
    const data = await getSectorSummary(force);
    res.json(data);
  } catch (error) {
    console.error('❌ Error in /sector-summary:', error);
    res.status(500).json({ error: 'Error obteniendo análisis sectorial' });
  }
});

module.exports = router;
