const express = require('express');
const { authenticate } = require('../middleware/auth');
const { createBondsService } = require('../services/bondsService');

function createBondsRouter({ service = createBondsService(), auth = authenticate } = {}) {
  const router = express.Router();
  router.get('/', auth, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    try {
      res.json(await service.getBonds());
    } catch (error) {
      console.error('[Bonos]', error.message);
      res.status(502).json({ error: 'No pudimos consultar CompararFondos. Volvé a intentar en unos minutos.' });
    }
  });
  return router;
}

module.exports = createBondsRouter();
module.exports.createBondsRouter = createBondsRouter;
