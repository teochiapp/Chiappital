const express = require('express');
const { authenticate } = require('../middleware/auth');
const { getPool } = require('../database/db');
const { createFundamentalsService } = require('../services/fundamentalsService');

function createFundamentalsRouter({ service = createFundamentalsService(), auth = authenticate, db = getPool } = {}) {
  const router = express.Router();
  router.post('/', auth, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const { accountType, symbols, force = false } = req.body || {};
    if (!['propia', 'compartida'].includes(accountType) || !Array.isArray(symbols) || symbols.length > 100 ||
        symbols.some(s => typeof s !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9.-]{0,19}$/.test(s))) {
      return res.status(400).json({ error: 'La cartera o los tickers no son válidos.' });
    }
    try {
      const [rows] = await db().execute(
        "SELECT DISTINCT UPPER(TRIM(symbol)) AS symbol FROM trades WHERE user_id = ? AND account_type = ? AND status = 'open' AND type = 'buy'",
        [req.user.id, accountType]
      );
      const owned = new Set(rows.map(row => row.symbol));
      const active = [...new Set(symbols.map(s => s.toUpperCase()))].filter(s => owned.has(s));
      return res.json({ instruments: await service.getMany(active, { force: force === true }), symbols: active });
    } catch (error) {
      console.error('[Fundamentales] No se pudo consultar la cartera:', error.code || error.name);
      return res.status(502).json({ error: 'No pudimos consultar los fundamentales de tu cartera. Probá nuevamente.' });
    }
  });
  return router;
}

module.exports = createFundamentalsRouter();
module.exports.createFundamentalsRouter = createFundamentalsRouter;
