const https = require('node:https');

const SOURCE_URL = 'https://compararfondos.com.ar/api/bonos';

function requestBonds() {
  return new Promise((resolve, reject) => {
    const request = https.get(SOURCE_URL, { headers: { Accept: 'application/json' } }, response => {
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`CompararFondos HTTP ${response.statusCode}`));
        return;
      }
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => {
        body += chunk;
        if (body.length > 5 * 1024 * 1024) request.destroy(new Error('Respuesta demasiado grande'));
      });
      response.on('error', reject);
      response.on('end', () => {
        try { resolve(JSON.parse(body)); } catch { reject(new Error('Respuesta JSON inválida')); }
      });
    });
    const timer = setTimeout(() => request.destroy(new Error('CompararFondos no respondió a tiempo')), 15000);
    request.on('close', () => clearTimeout(timer));
    request.on('error', reject);
  });
}

// Share a single request between visitors. Preserve the provider timestamp even on cache hits.
function createBondsService({ fetchBonds = requestBonds, now = Date.now } = {}) {
  let cache = null;
  let pending = null;
  let lastFailure = -Infinity;
  let lastError = null;
  return {
    async getBonds() {
      if (cache && now() - cache.fetchedAt < 60000) return { ...cache, stale: false };
      if (lastError && now() - lastFailure < 30000) {
        if (cache && now() - cache.fetchedAt < 15 * 60000) return { ...cache, stale: true };
        throw lastError;
      }
      if (!pending) {
        pending = (async () => {
          try {
            const data = await fetchBonds();
            if (data?.status !== 'ok' || !Array.isArray(data.bonds)
              || data.bonds.some(bond => !bond || typeof bond.ticker !== 'string' || !bond.ticker.trim())) {
              throw new Error('Formato de bonos inesperado');
            }
            cache = {
              status: 'ok', bonds: data.bonds, count: data.bonds.length,
              timestamp: data.timestamp ?? null, rueda: data.rueda ?? null,
              historial: data.historial ?? null, source: SOURCE_URL, fetchedAt: now(),
            };
            lastError = null;
            return { ...cache, stale: false };
          } catch (error) {
            lastFailure = now();
            lastError = error;
            if (cache && now() - cache.fetchedAt < 15 * 60000) return { ...cache, stale: true };
            throw error;
          }
        })().finally(() => { pending = null; });
      }
      return pending;
    },
  };
}

module.exports = { createBondsService, requestBonds };
