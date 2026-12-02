const structurePoints = {
  bullish_reversal_confirmed: 30, bullish_pullback: 26, bullish_breakout: 23,
  early_bullish_reversal: 20, strong_uptrend: 19, strong_uptrend_extended: 16,
  bullish_transition: 12, lateral_trend: 8, neutral: 5, messy_chop: 3,
  bearish_transition: 2, bearish_trend: 0
};

const themes = {
  NCLD: ['NBIS', 'CRWV', 'IREN', 'CIFR', 'APLD', 'WULF'],
  PRAM: ['MU', 'SNDK', 'LITE', 'COHR', 'WDC', 'STX'],
  CIBR: ['CRWD', 'PANW', 'FTNT', 'ZS', 'NET', 'OKTA']
};
const themeBySymbol = new Map(Object.entries(themes).flatMap(([ticker, symbols]) =>
  symbols.map(symbol => [symbol, ticker])));

function sectorContribution(stock, sectors, reversal, now) {
  const empty = { points: 0, label: 'Sin referencia sectorial vigente' };
  if (stock.type === 'ETF' || stock.sector === 'ETF' || /\b(ETF|ProShares|iShares)\b/i.test(stock.name)) {
    return { points: 0, label: 'Sin ajuste sectorial para ETF' };
  }
  const theme = themeBySymbol.get(stock.symbol);
  const valid = sector => {
    const date = Date.parse(sector.trail?.at(-1)?.date);
    return ['leading', 'improving', 'weakening', 'lagging'].includes(sector.quadrant) &&
      date <= now && now - date < 5 * 86400000;
  };
  const sector = sectors.find(s => s.ticker === theme && valid(s)) ||
    sectors.find(s => s.name === stock.sector && valid(s));
  if (!sector) return empty;
  const phase = sector.quadrant;
  const previous = sector.trail.at(-2);
  const persistent = previous?.rawMom > 0 && sector.rawMom > 0;
  const aboveFast = Number.isFinite(sector.ema21Dist) && sector.ema21Dist >= 0;
  const aboveSlow = Number.isFinite(sector.ema200Dist) && sector.ema200Dist >= 0;
  const phases = { leading: 'líder', improving: 'en recuperación', weakening: 'perdiendo fuerza', lagging: 'rezagado' };
  const base = { leading: reversal ? 7 : 10, improving: reversal ? 10 : 6, weakening: -3, lagging: -7 };
  let points = base[phase];
  if (points > 0) {
    points = aboveFast ? points + Number(persistent) * 3 + Number(aboveSlow) * 2 : Math.min(points, 3);
  } else if (Number.isFinite(sector.ema21Dist) && !aboveFast) points -= 3;
  return { points, label: `${sector.ticker} · ${phases[phase]} · ${sector.trail.at(-1).date}` };
}

export function calculateOpScoreV2(stock, sectors = [], now = Date.now()) {
  const f = stock.setupFactors;
  const state = stock.setupState;
  if (!f || !Object.hasOwn(structurePoints, state) || !(f.currentPrice > 0 && f.currentEma21 > 0 && f.currentSma30 > 0)) return null;
  const confirmed = f.reversalSignal === 'confirmed' || f.reversalConfirmed || state === 'bullish_reversal_confirmed';
  const early = !confirmed && (f.reversalSignal === 'early' || f.reversalEarly || state === 'early_bullish_reversal');
  const reversal = confirmed || early;
  const structure = Math.max(structurePoints[state], confirmed ? 30 : early ? 20 : 0);
  const distance = f.distToEma21Atr;
  let timing = 0;
  if (Number.isFinite(distance) && f.priceAboveEma21) {
    timing = Math.round(Math.max(0, 20 - 5 * distance));
    timing = Math.max(0, timing - Math.min(8, 2 * Math.max(0, (f.daysSinceTrigger ?? 1) - 1)));
  }
  const rising = Number.isFinite(stock.rsValue) && Number.isFinite(stock.rsPrevious) && stock.rsValue > stock.rsPrevious;
  const relative = Number(rising) * (reversal ? 10 : 6) + Number(stock.rsValue > 0) * (reversal ? 5 : 9);
  const macd = f.macd || {};
  const momentum = Number.isFinite(macd.hist) && Number.isFinite(macd.prevHist) && macd.hist > macd.prevHist;
  const confirmation = Number(momentum) * 5 + Number(f.rsiDaily >= 50 && f.rsiDaily < 80) * 4 +
    Number(Boolean(f.volume?.isAccumulationDay)) * 6;
  const sector = sectorContribution(stock, sectors, reversal, now);
  const market = { BULLISH: 5, BEARISH: -5 }[stock.marketRegime] ?? 0;
  const components = { Estructura: structure, Entrada: timing, 'Fuerza relativa': relative,
    Confirmación: confirmation, Sector: sector.points, Mercado: market };
  const raw = Object.values(components).reduce((sum, n) => sum + n, 0);
  const limits = [];
  if (f.ema200SlopeDir === 'DOWN') limits.push([30, 'EMA200 descendente']);
  if (!f.priceAboveEma21 && !f.priceAboveSma30) limits.push([30, 'Debajo de ambas medias']);
  if (early) limits.push([65, 'Reversión pendiente de confirmación']);
  if (distance > 3 || state === 'strong_uptrend_extended') limits.push([60, 'Entrada extendida']);
  const days = stock.daysToEarnings;
  if (Number.isFinite(days) && days >= 0 && days <= 5) limits.push([days === 0 ? 35 : days <= 2 ? 50 : 65, 'Resultados próximos']);
  const cap = Math.min(100, ...limits.map(([value]) => value));
  return { version: 'v2', score: Math.max(0, Math.min(raw, cap)), raw, cap, components, limits,
    sector: sector.label, reversal: confirmed ? 'Reversión confirmada' : early ? 'Reversión temprana' : null };
}
