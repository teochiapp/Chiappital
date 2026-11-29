// Keep exchange-qualified symbols intact; never guess an exchange from a ticker.
export function portfolioSymbols(trades, accountType) {
  return [...new Set((trades || []).flatMap(trade => {
    const row = trade.attributes || trade;
    if (row.status && row.status !== 'open') return [];
    if (accountType && row.account_type && row.account_type !== accountType) return [];
    const symbol = String(row.symbol || '').trim().toUpperCase();
    if (!symbol || /[\s,;]/.test(symbol)) return [];
    if (['CASH', 'USD', 'ARS', 'US$', 'U$S', 'EFECTIVO', 'DOLARES', 'PESOS'].includes(symbol)) return [];
    // Match the symbols already used by the app's GoCharting links.
    const aliases = { BTC: 'BTCUSD', 'BTC-USD': 'BTCUSD', ETH: 'ETHUSD', 'ETH-USD': 'ETHUSD' };
    return [aliases[symbol] || symbol];
  }))];
}
