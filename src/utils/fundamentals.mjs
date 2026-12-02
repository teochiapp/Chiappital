export const PRIMARY_METRICS = [
  { key: 'pe', label: 'P/E · PER', period: 'Últimos 12 meses', unit: 'multiple', help: 'Precio de la acción dividido por el beneficio por acción de los últimos doce meses. No es significativo si los beneficios son negativos o cero. Comparalo con empresas del mismo sector.' },
  { key: 'forwardPe', label: 'Forward P/E', period: 'Beneficios estimados', unit: 'multiple', help: 'Relaciona el precio con beneficios futuros estimados. Puede cambiar cuando se revisan las estimaciones. Finnhub no informa aquí el horizonte fiscal exacto; no lo interpretamos automáticamente como los próximos doce meses.' },
  { key: 'revenueGrowth', label: 'Crecimiento de ingresos', period: '12 meses · interanual', unit: 'percent', signed: true, help: 'Variación de los ingresos de los últimos doce meses frente a los doce meses anteriores. Un crecimiento de ventas no implica necesariamente crecimiento de ganancias.' },
  { key: 'netMargin', label: 'Margen neto', period: 'Últimos 12 meses', unit: 'percent', help: 'Porcentaje de los ingresos que queda como beneficio neto después de gastos, intereses e impuestos. Su interpretación depende del sector.' },
  { key: 'roe', label: 'ROE', period: 'Últimos 12 meses', unit: 'percent', help: 'Rentabilidad sobre el patrimonio de los accionistas. Un patrimonio pequeño, recompras o deuda elevada pueden aumentar este ratio; conviene leerlo junto al endeudamiento.' },
  { key: 'debtEquity', label: 'Deuda / patrimonio', period: 'Último trimestre disponible', unit: 'multiple', help: 'Deuda total dividida por el patrimonio contable del último trimestre disponible. Por ejemplo, 0,70× equivale a una deuda del 70% del patrimonio. Con patrimonio negativo el ratio pierde comparabilidad.' }
];

export const EXTRA_METRICS = [
  { key: 'marketCap', label: 'Capitalización', period: 'Según la fuente · USD', unit: 'money', help: 'Valor bursátil de la empresa. Se muestra en dólares según el dato de Finnhub, convertido de millones a unidades.' },
  { key: 'eps', label: 'Beneficio por acción', period: 'Últimos 12 meses', unit: 'number', help: 'Beneficio por acción de los últimos doce meses en la moneda de reporte de la empresa. La fuente no especifica esa moneda en esta respuesta.' },
  { key: 'peg', label: 'PEG', period: 'Según Finnhub · TTM', unit: 'multiple', help: 'Relaciona P/E y crecimiento de beneficios según la metodología de la fuente. Puede dejar de ser comparable con ganancias o crecimiento negativos.' },
  { key: 'evEbitda', label: 'EV / EBITDA', period: 'Últimos 12 meses', unit: 'multiple', help: 'Valor de empresa, que incorpora deuda y caja, dividido por EBITDA. Tiene limitaciones para comparar bancos y otros negocios financieros.' },
  { key: 'priceSales', label: 'Precio / ventas', period: 'Últimos 12 meses', unit: 'multiple', help: 'Capitalización en relación con las ventas. No incorpora las diferencias de rentabilidad entre empresas.' },
  { key: 'priceBook', label: 'Precio / valor libro', period: 'Según la fuente', unit: 'multiple', help: 'Precio respecto del patrimonio contable por acción. Un patrimonio negativo o activos intangibles importantes dificultan la comparación.' },
  { key: 'operatingMargin', label: 'Margen operativo', period: 'Últimos 12 meses', unit: 'percent', help: 'Porcentaje de ingresos que queda como resultado operativo antes de intereses e impuestos.' },
  { key: 'epsGrowth', label: 'Crecimiento del BPA', period: '12 meses · interanual', unit: 'percent', signed: true, help: 'Variación interanual del beneficio por acción de los últimos doce meses. Los porcentajes pueden ser extremos cuando la base de comparación es pequeña o negativa.' },
  { key: 'dividendYield', label: 'Dividend yield', period: 'Anual indicado', unit: 'percent', help: 'Rendimiento por dividendos anuales indicados respecto del precio. Es una indicación de la fuente, no una garantía de pagos futuros.' },
  { key: 'currentRatio', label: 'Liquidez corriente', period: 'Último trimestre disponible', unit: 'multiple', help: 'Activo corriente dividido por pasivo corriente. Resume la relación entre recursos y obligaciones de corto plazo; varía mucho según la actividad.' }
];

export function metricDisplay(definition, metrics = {}) {
  const value = metrics[definition.key];
  if (typeof value !== 'number' || !Number.isFinite(value)) return { text: '—', missing: true, note: 'No disponible en la fuente' };
  if ((['pe', 'forwardPe', 'evEbitda', 'peg', 'priceBook'].includes(definition.key) && value <= 0) ||
      (definition.key === 'pe' && typeof metrics.eps === 'number' && metrics.eps <= 0)) {
    return { text: 'N/S', note: 'No significativo para esta empresa o período' };
  }
  if (definition.unit === 'money') {
    const divisor = Math.abs(value) >= 1e12 ? 1e12 : Math.abs(value) >= 1e9 ? 1e9 : 1e6;
    const suffix = divisor === 1e12 ? ' Bn' : divisor === 1e9 ? ' mil M' : ' M';
    return { text: `US$ ${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(value / divisor)}${suffix}` };
  }
  const number = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: definition.signed ? 'exceptZero' : 'auto' }).format(value);
  return { text: `${number}${definition.unit === 'percent' ? '%' : definition.unit === 'multiple' ? '×' : ''}` };
}

export function portfolioCompanies(trades, metadata = () => ({})) {
  const positions = new Map();
  for (const trade of trades || []) {
    const row = trade.attributes || trade;
    if (row.status !== 'open' || row.type !== 'buy') continue;
    const symbol = String(row.symbol || '').trim().toUpperCase();
    if (!symbol) continue;
    const meta = metadata(symbol, row);
    const existing = positions.get(symbol);
    const parsedWeight = Number(row.portfolio_percentage);
    const weight = row.portfolio_percentage != null && Number.isFinite(parsedWeight) ? parsedWeight : null;
    if (existing) {
      existing.weight = existing.weight === null && weight === null ? null : (existing.weight || 0) + (weight || 0);
      existing.count++;
    } else positions.set(symbol, { symbol, ...meta, weight, count: 1 });
  }
  const all = [...positions.values()];
  return { companies: all.filter(p => !p.excluded), excluded: all.filter(p => p.excluded) };
}
