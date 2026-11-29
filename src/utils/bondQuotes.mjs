import { categoryOf, numeric } from './bonds.mjs';

const valid = value => numeric(value) && value > 0;
const normalize = text => String(text || '').trim().toUpperCase();

export function createBondQuotes(snapshot) {
  const bonds = snapshot?.bonds || [];
  const index = new Map(bonds.map(bond => [normalize(bond.ticker), bond]));
  const peers = new Map();
  for (const bond of bonds) {
    if (bond.moneda === 'USD' && bond.tcType === 'MEP' && !bond.precioStale && valid(bond.precio)) peers.set(bond.tickerBase, bond);
  }
  const reference = bonds.find(bond => valid(bond.mepReferencia))?.mepReferencia ?? null;
  const quotes = new Map();
  const symbols = [];
  for (const bond of bonds) {
    const symbol = normalize(bond.ticker);
    const pesos = bond.moneda === 'ARS';
    const convertible = pesos && valid(reference);
    const price = valid(bond.precio) && (bond.moneda === 'USD' || convertible)
      ? pesos ? bond.precio / reference : bond.precio : null;
    // ARS species of USD bonds use the matching USD quote's daily return.
    // Peso bonds have no previous MEP in this API, so a USD daily return cannot be derived.
    const daily = pesos ? null : bond.tcType === 'ARS' ? peers.get(bond.tickerBase)?.pctChange : bond.pctChange;
    const quote = {
      price, changePercent: numeric(daily) ? daily : null,
      nativePrice: bond.precio, nativeCurrency: bond.moneda,
      nativeChangePercent: numeric(bond.pctChange) ? bond.pctChange : null,
      priceARS: bond.precioARS ?? (pesos ? bond.precio : null),
      currency: 'USD', settlement: bond.tcType ?? null,
      conversion: convertible ? 'MEP de referencia' : null,
      exchangeRate: convertible ? reference : null,
      tir: numeric(bond.tir) ? bond.tir : null,
      weeklyReturn: bond.semanal?.pct ?? null, weeklyCurrency: bond.tcType === 'ARS' || pesos ? 'ARS' : bond.moneda,
      source: 'CompararFondos', sourceTime: snapshot.timestamp ?? null,
      quoteTime: null, quoteDate: snapshot.rueda?.fechaRueda ?? null,
      timestamp: snapshot.fetchedAt, isBond: true, isMock: false, isDelayed: true,
      stale: Boolean(snapshot.stale || bond.precioStale),
    };
    quotes.set(symbol, quote);
    symbols.push({ symbol, name: bond.nombre || symbol, type: 'Bono', region: ['Treasury', 'International'].includes(bond.tipo) ? (bond.pais || 'US') : 'AR',
      currency: 'USD', sector: categoryOf(bond).label, macroCategory: 'Bonos',
      settlement: bond.tcType ?? null, nativeCurrency: bond.moneda, isBond: true });
  }
  return {
    symbols,
    find(symbol) {
      const ticker = normalize(symbol);
      const key = index.has(ticker) ? ticker : ticker.endsWith('.BA') ? ticker.slice(0, -3) : ticker;
      return quotes.get(key) || null;
    },
  };
}
