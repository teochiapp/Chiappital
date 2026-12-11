// Lógica pura para evaluar y formatear Insights post-salida en ventana fija (3 o 5 ruedas)
// comparados contra el índice subyacente del activo.

const FALLBACK_BENCHMARK_MAP = {
  // Argentina
  YPF: 'ARGT', YPFD: 'ARGT', GGAL: 'ARGT', BMA: 'ARGT', BBAR: 'ARGT',
  SUPV: 'ARGT', PAM: 'ARGT', CEPU: 'ARGT', TGS: 'ARGT', EDN: 'ARGT',
  LOMA: 'ARGT', CRESY: 'ARGT', IRS: 'ARGT', VIST: 'ARGT', MELI: 'ARGT',
  GLOB: 'ARGT', DESP: 'ARGT', CAAP: 'ARGT', TEN: 'ARGT', TX: 'ARGT',
  ARGT: 'ARGT', COME: 'ARGT', MIRG: 'ARGT', AUSO: 'ARGT', TGNO4: 'ARGT',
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

export function toDateKey(input) {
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

export function resolveFallbackBenchmark(symbol) {
  const clean = String(symbol || '').trim().toUpperCase();
  if (!clean) return 'SPY';
  if (FALLBACK_BENCHMARK_MAP[clean]) return FALLBACK_BENCHMARK_MAP[clean];
  if (clean.endsWith('.BA') || clean.endsWith('.AR')) return 'ARGT';
  return 'SPY';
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

/**
 * Fallback en el cliente si el endpoint del backend aún no está disponible.
 */
export function computeClientWindowInsight({
  symbol = '',
  exitDate,
  exitPrice,
  direction = 'buy',
  windowDays = 5,
  stockCandles = [],
  benchmarkCandles = [],
  benchmarkSymbol = null,
}) {
  const win = Number(windowDays) === 3 ? 3 : 5;
  const exit = Number(exitPrice);
  const exitDateKey = toDateKey(exitDate);
  const cleanSym = String(symbol || '').trim().toUpperCase();
  const benchSym = benchmarkSymbol || resolveFallbackBenchmark(cleanSym);

  if (!Number.isFinite(exit) || exit <= 0) {
    return { status: 'missing_ref', windowDays: win, benchmarkSymbol: benchSym };
  }
  if (!exitDateKey) {
    return { status: 'unavailable', windowDays: win, benchmarkSymbol: benchSym };
  }

  const normalizedStock = normalizeCandles(stockCandles);
  if (normalizedStock.length === 0) {
    return { status: 'unavailable', windowDays: win, benchmarkSymbol: benchSym };
  }

  const postCandles = normalizedStock.filter((c) => c.date > exitDateKey);
  if (postCandles.length === 0) {
    return {
      status: 'pending',
      windowDays: win,
      sessionsElapsed: 0,
      isFinal: false,
      exitDate: exitDateKey,
      exitPrice: exit,
      benchmarkSymbol: benchSym,
    };
  }

  const slice = postCandles.slice(0, win);
  const targetCandle = slice[slice.length - 1];
  const todayKey = new Date().toISOString().slice(0, 10);
  const isFinal = postCandles.length > win || (slice.length >= win && targetCandle.date < todayKey);

  let windowLow = Infinity;
  let windowHigh = -Infinity;
  for (const c of slice) {
    if (c.low < windowLow) windowLow = c.low;
    if (c.high > windowHigh) windowHigh = c.high;
  }

  const rawReturn = ((targetCandle.close - exit) / exit) * 100;
  const isShort = String(direction || 'buy').toLowerCase() === 'sell';
  const effectiveMove = isShort ? -rawReturn : rawReturn;

  let benchmarkReturnPct = null;
  let relativeVsBenchmark = null;
  const sameAsBench = cleanSym === benchSym;
  if (!sameAsBench && Array.isArray(benchmarkCandles) && benchmarkCandles.length > 0) {
    const normBench = normalizeCandles(benchmarkCandles);
    const bStart = findLastCandleOnOrBefore(normBench, exitDateKey);
    const bEnd = findLastCandleOnOrBefore(normBench, targetCandle.date);
    if (bStart && bEnd && bStart.close > 0 && bEnd.close > 0) {
      benchmarkReturnPct = ((bEnd.close - bStart.close) / bStart.close) * 100;
      relativeVsBenchmark = effectiveMove - benchmarkReturnPct;
    }
  }

  return {
    status: 'ok',
    windowDays: win,
    sessionsElapsed: slice.length,
    isFinal,
    cached: false,
    exitDate: exitDateKey,
    exitPrice: exit,
    targetDate: targetCandle.date,
    targetClose: targetCandle.close,
    stockReturnPct: rawReturn,
    windowLow,
    windowHigh,
    maxDropPct: ((windowLow - exit) / exit) * 100,
    maxRallyPct: ((windowHigh - exit) / exit) * 100,
    benchmarkSymbol: sameAsBench ? null : benchSym,
    benchmarkReturnPct,
    relativeVsBenchmark,
  };
}

function buildExtremeNote({ maxDropPct, maxRallyPct, isShort }) {
  const drop = typeof maxDropPct === 'number' && Number.isFinite(maxDropPct) ? maxDropPct : null;
  const rally = typeof maxRallyPct === 'number' && Number.isFinite(maxRallyPct) ? maxRallyPct : null;

  if (isShort) {
    // En un short, que el precio suba en la ventana significa que evitaste un apretón
    if (rally !== null && rally >= 1.5 && drop !== null && drop <= -1.5) {
      return `rango ventana: ${drop.toFixed(1)}% / +${rally.toFixed(1)}%`;
    }
    if (rally !== null && rally >= 1.5) return `subió hasta +${rally.toFixed(1)}% en la ventana`;
    if (drop !== null && drop <= -1.5) return `bajó hasta ${drop.toFixed(1)}% en la ventana`;
    return null;
  }

  if (drop !== null && drop <= -1.5 && rally !== null && rally >= 1.5) {
    return `rango ventana: ${drop.toFixed(1)}% / +${rally.toFixed(1)}%`;
  }
  if (drop !== null && drop <= -1.5) {
    return `bajó hasta ${drop.toFixed(1)}% en la ventana`;
  }
  if (rally !== null && rally >= 1.5) {
    return `llegó hasta +${rally.toFixed(1)}% en la ventana`;
  }
  return null;
}

/**
 * Convierte un objeto de insight de ventana (backend o fallback) en la estructura lista para UI.
 */
export function formatWindowSellInsight(raw, direction = 'buy') {
  const win = Number(raw?.windowDays) === 3 ? 3 : 5;

  if (!raw || raw.status === 'unavailable') {
    return {
      status: 'unavailable',
      tone: 'neutral',
      badge: null,
      phaseLabel: `Ventana ${win}d`,
      isFinal: false,
      cached: false,
      message: 'Sin histórico disponible para evaluar esta salida',
      extremeNote: null,
      diffPct: null,
      benchmarkSymbol: raw?.benchmarkSymbol || null,
      benchmarkReturnPct: null,
      relativeVsBenchmark: null,
      exitPrice: raw?.exitPrice || null,
      targetClose: null,
      targetDate: null,
      sessionsElapsed: 0,
      windowDays: win,
    };
  }

  if (raw.status === 'missing_ref') {
    return {
      status: 'missing_ref',
      tone: 'neutral',
      badge: null,
      phaseLabel: `Ventana ${win}d`,
      isFinal: false,
      cached: false,
      message: 'Sin precio de salida registrado',
      extremeNote: null,
      diffPct: null,
      benchmarkSymbol: raw.benchmarkSymbol || null,
      benchmarkReturnPct: null,
      relativeVsBenchmark: null,
      exitPrice: null,
      targetClose: null,
      targetDate: null,
      sessionsElapsed: 0,
      windowDays: win,
    };
  }

  if (raw.status === 'pending') {
    return {
      status: 'pending',
      tone: 'neutral',
      badge: 'EN CURSO',
      phaseLabel: `En curso · día 0/${win}`,
      isFinal: false,
      cached: false,
      message: 'Salida reciente — esperando el cierre de la próxima rueda',
      extremeNote: null,
      diffPct: null,
      benchmarkSymbol: raw.benchmarkSymbol || null,
      benchmarkReturnPct: null,
      relativeVsBenchmark: null,
      exitPrice: raw.exitPrice || null,
      targetClose: null,
      targetDate: null,
      sessionsElapsed: 0,
      windowDays: win,
    };
  }

  const isShort = String(direction || 'buy').toLowerCase() === 'sell';
  const rawReturn = Number(raw.stockReturnPct);
  const postExitMove = isShort ? -rawReturn : rawReturn;
  const sessionsElapsed = Number(raw.sessionsElapsed || 0);
  const isFinal = Boolean(raw.isFinal);
  const phaseLabel = isFinal
    ? `Cerrado · ${win} ruedas`
    : `En curso · día ${sessionsElapsed}/${win}`;

  const extremeNote = buildExtremeNote({
    maxDropPct: raw.maxDropPct,
    maxRallyPct: raw.maxRallyPct,
    isShort,
  });

  const base = {
    windowDays: win,
    sessionsElapsed,
    isFinal,
    cached: Boolean(raw.cached),
    phaseLabel,
    extremeNote,
    diffPct: rawReturn,
    absPct: Math.abs(postExitMove),
    exitPrice: Number(raw.exitPrice),
    targetClose: Number(raw.targetClose),
    targetDate: raw.targetDate || null,
    benchmarkSymbol: raw.benchmarkSymbol || null,
    benchmarkReturnPct:
      typeof raw.benchmarkReturnPct === 'number' && Number.isFinite(raw.benchmarkReturnPct)
        ? raw.benchmarkReturnPct
        : null,
    relativeVsBenchmark:
      typeof raw.relativeVsBenchmark === 'number' && Number.isFinite(raw.relativeVsBenchmark)
        ? raw.relativeVsBenchmark
        : null,
  };

  if (postExitMove <= -1.0) {
    return {
      ...base,
      status: 'saved',
      tone: 'positive',
      badge: 'BUENA SALIDA',
      message: `Con esta salida te salvaste de perder ${Math.abs(postExitMove).toFixed(2)}% adicional`,
    };
  }

  if (postExitMove >= 1.0) {
    return {
      ...base,
      status: 'missed',
      tone: postExitMove >= 8 ? 'warning_strong' : 'warning',
      badge: 'SIGUIÓ SUBIENDO',
      message: `Te perdiste una suba posterior de +${Math.abs(postExitMove).toFixed(2)}%`,
    };
  }

  return {
    ...base,
    status: 'neutral',
    tone: 'neutral',
    badge: 'NEUTRO',
    message: `Precio estable en ${sessionsElapsed === 1 ? 'la 1ra rueda' : `${sessionsElapsed} ruedas`} (${rawReturn >= 0 ? '+' : ''}${rawReturn.toFixed(2)}%)`,
  };
}
