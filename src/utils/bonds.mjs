export const CATEGORIES = [
  { id: 'soberanos', label: 'Soberanos', types: ['Soberano'] },
  { id: 'on', label: 'Obligaciones negociables', types: ['ON'] },
  { id: 'provinciales', label: 'Provinciales', types: ['Provincial'] },
  { id: 'fija', label: 'Tasa fija · LECAP / BONCAP', types: ['LECAP', 'BONCAP', 'FIJA'] },
  { id: 'cer', label: 'Ajustados por CER', types: ['CER'] },
  { id: 'variable', label: 'Tasa variable · Duales / TAMAR', types: ['DUAL', 'TAMAR'] },
  { id: 'dl', label: 'Dólar linked', types: ['DL'] },
  { id: 'treasury', label: 'Treasuries', types: ['Treasury'] },
  { id: 'internacionales', label: 'Internacionales', types: ['International'] },
  { id: 'otros', label: 'Otros', types: [] },
];

export function categoryOf(bond) {
  return CATEGORIES.find(category => category.types.includes(bond.tipo)) || CATEGORIES.at(-1);
}

const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export const numeric = value => typeof value === 'number' && Number.isFinite(value);

export function filterAndGroupBonds(bonds, { search = '', category = '', currency = '', settlement = '', sort = 'vencimiento', direction = 'asc' } = {}) {
  const query = normalize(search).trim();
  const filtered = bonds.filter(bond => (!category || categoryOf(bond).id === category)
    && (!currency || bond.moneda === currency)
    && (!settlement || bond.tcType === settlement)
    && (!query || normalize([bond.ticker, bond.tickerBase, bond.nombre, bond.tipo, bond.emisor, bond.pais, bond.ley].join(' ')).includes(query)));
  const groups = CATEGORIES.map(group => ({ ...group, bonds: filtered.filter(bond => categoryOf(bond).id === group.id).sort((a, b) => {
    const left = sort === 'semanal' ? a.semanal?.pct : a[sort];
    const right = sort === 'semanal' ? b.semanal?.pct : b[sort];
    const isText = ['ticker', 'vencimiento'].includes(sort);
    const leftMissing = isText ? !left : !numeric(left);
    const rightMissing = isText ? !right : !numeric(right);
    if (leftMissing !== rightMissing) return leftMissing ? 1 : -1;
    const comparison = leftMissing ? 0 : isText ? String(left).localeCompare(String(right), 'es', { numeric: true }) : left - right;
    return comparison * (direction === 'desc' ? -1 : 1) || a.ticker.localeCompare(b.ticker);
  }) })).filter(group => group.bonds.length);
  return { groups, total: filtered.length };
}

export function formatNumber(value, digits = 2) {
  return numeric(value) ? value.toLocaleString('es-AR', { minimumFractionDigits: digits, maximumFractionDigits: digits }) : '—';
}

export function formatDate(value) {
  if (!value) return '—';
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('es-AR', { timeZone: 'UTC' });
}
