import React, { useEffect, useMemo, useRef, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { ArrowDownUp, ChevronDown, ExternalLink, Landmark, RefreshCw, Search } from 'lucide-react';
import { fetchBonds } from '../../services/bondsService';
import { CATEGORIES, categoryOf, filterAndGroupBonds, formatDate, formatNumber, numeric } from '../../utils/bonds.mjs';

const SORTS = [
  ['vencimiento', 'Vencimiento'], ['ticker', 'Ticker'], ['tir', 'TIR'],
  ['duration', 'Duration'], ['paridad', 'Paridad'], ['pctChange', 'Variación diaria'],
  ['semanal', 'Rendimiento semanal'], ['operaciones', 'Operaciones'],
];

function Percent({ value }) {
  return <Change $value={value}>{numeric(value) ? `${value > 0 ? '+' : ''}${formatNumber(value)}%` : '—'}</Change>;
}

function BondRow({ bond }) {
  const [expanded, setExpanded] = useState(false);
  const detailId = React.useId();
  return <>
    <tr>
      <td><Ticker>{bond.ticker}</Ticker><Name>{bond.nombre || bond.tickerBase}</Name>
        {bond.precioStale && <Flag>Precio desactualizado</Flag>}
        {bond.isReference && <Flag $reference>Referencia</Flag>}
      </td>
      <td><Badge>{bond.tipo}</Badge><Name>{bond.ley || bond.pais || '—'}</Name></td>
      <td><strong>{bond.moneda || '—'}</strong><Name>{bond.tcType || 'Sin especie cambiaria'}</Name></td>
      <td><strong>{formatNumber(bond.precio)}</strong>
        {numeric(bond.precioARS) && <Name>ARS {formatNumber(bond.precioARS)}</Name>}
      </td>
      <td><Percent value={bond.pctChange} /></td>
      <td>{numeric(bond.tir) ? `${formatNumber(bond.tir)}%` : '—'}</td>
      <td>{formatNumber(bond.duration)}</td>
      <td>{numeric(bond.paridad) ? `${formatNumber(bond.paridad)}%` : '—'}</td>
      <td>{formatDate(bond.vencimiento)}</td>
      <td><DetailButton aria-label={`${expanded ? 'Cerrar' : 'Ver'} detalle de ${bond.ticker}`} aria-expanded={expanded} aria-controls={detailId} onClick={() => setExpanded(value => !value)}>
        <ChevronDown size={17} style={{ transform: expanded ? 'rotate(180deg)' : undefined }} />
      </DetailButton></td>
    </tr>
    {expanded && <tr><td colSpan={10}><Detail id={detailId}>
      <DetailGrid>
        <div><Name>Rendimiento semanal</Name><Percent value={bond.semanal?.pct} />
          {bond.semanal?.desde && <Name>Desde {formatDate(bond.semanal.desde)} · {bond.semanal.diasReales} días</Name>}</div>
        <div><Name>Operaciones</Name>{formatNumber(bond.operaciones, 0)}</div>
        <div><Name>Volumen informado</Name>{formatNumber(bond.volume, 0)}</div>
        <div><Name>Próximo flujo</Name>{formatDate(bond.nextCoupon?.fecha)}<Name>{formatNumber(bond.nextCoupon?.monto, 4)} {bond.cuponMoneda || bond.moneda}</Name></div>
        <div><Name>Valor técnico / capital residual</Name>{formatNumber(bond.valorTecnico)} / {formatNumber(bond.capitalResidual)}</div>
        <div><Name>Base de paridad</Name>{bond.paridadBase || '—'}</div>
      </DetailGrid>
      {bond.tirEnPesosCorta && <Note>La fuente no informa TIR para esta especie en pesos de corto plazo.</Note>}
      {numeric(bond.precioARS) && <Note>El precio principal está expresado en {bond.moneda}, tal como lo entrega la fuente. El precio ARS corresponde a la especie en pesos; se conserva la escala original de la API.</Note>}
      {bond.flujos?.length > 0 && <details><summary>Ver flujos de fondos ({bond.flujos.length})</summary>
        <Note>Fechas y montos informados por CompararFondos, en {bond.cuponMoneda || bond.moneda}. No representan una tenencia personal.</Note>
        <FlowList>{bond.flujos.map((flow, index) => <div key={`${flow.fecha}-${index}`}><span>{formatDate(flow.fecha)}</span><strong>{formatNumber(flow.monto, 4)}</strong></div>)}</FlowList>
      </details>}
    </Detail></td></tr>}
  </>;
}

function BondGroup({ group }) {
  const [limit, setLimit] = useState(15);
  return <Section>
    <SectionHeader><h2>{group.label}</h2><Badge>{group.bonds.length} {group.bonds.length === 1 ? 'especie' : 'especies'}</Badge></SectionHeader>
    <TableScroll tabIndex={0} aria-label={`Tabla de ${group.label}`}>
      <Table>
        <thead><tr>
          <th scope="col">Bono</th><th scope="col">Tipo / Ley</th><th scope="col">Moneda / Especie</th>
          <th scope="col" title="Precio original de la API en la moneda indicada. Las especies ARS de bonos USD también muestran el precio en pesos de la fuente.">Precio informado</th>
          <th scope="col">Var. diaria</th><th scope="col" title="Tasa interna de retorno informada por la fuente">TIR</th>
          <th scope="col" title="Duration en años, informada por la fuente">Duration</th><th scope="col">Paridad</th><th scope="col">Vencimiento</th><th scope="col">Detalle</th>
        </tr></thead>
        <tbody>{group.bonds.slice(0, limit).map(bond => <BondRow key={bond.ticker} bond={bond} />)}</tbody>
      </Table>
    </TableScroll>
    {limit < group.bonds.length && <MoreButton onClick={() => setLimit(value => value + 30)}>Mostrar más · {limit} de {group.bonds.length}<ChevronDown size={16} /></MoreButton>}
  </Section>;
}

export default function BondsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [currency, setCurrency] = useState('');
  const [settlement, setSettlement] = useState('');
  const [sort, setSort] = useState('vencimiento');
  const [direction, setDirection] = useState('asc');
  const controller = useRef(null);

  async function load(force = false) {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    const timeout = setTimeout(() => current.abort(), 25000);
    setLoading(true);
    setError('');
    try {
      const result = await fetchBonds({ signal: current.signal, force });
      if (controller.current === current && !current.signal.aborted) setData(result);
    } catch (failure) {
      if (controller.current === current) setError(failure.name === 'AbortError' ? 'La consulta tardó demasiado. Probá actualizar nuevamente.' : failure.message);
    } finally {
      clearTimeout(timeout);
      if (controller.current === current) setLoading(false);
    }
  }

  useEffect(() => {
    load();
    return () => { controller.current?.abort(); controller.current = null; };
  }, []);

  const bonds = data?.bonds || [];
  const categories = useMemo(() => CATEGORIES.map(item => ({ ...item, count: bonds.filter(bond => categoryOf(bond).id === item.id).length })).filter(item => item.count), [data]);
  const currencies = useMemo(() => [...new Set(bonds.map(bond => bond.moneda).filter(Boolean))].sort(), [data]);
  const settlements = useMemo(() => [...new Set(bonds.map(bond => bond.tcType).filter(Boolean))].sort(), [data]);
  const { groups, total } = useMemo(() => filterAndGroupBonds(bonds, { search, category, currency, settlement, sort, direction }), [data, search, category, currency, settlement, sort, direction]);
  const hasFilters = search || category || currency || settlement;
  const sourceTime = data?.timestamp ? new Date(data.timestamp) : null;
  const updated = sourceTime && !Number.isNaN(sourceTime.getTime()) ? sourceTime.toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' }) : 'Sin fecha informada';

  function clearFilters() { setSearch(''); setCategory(''); setCurrency(''); setSettlement(''); }

  return <Page><Container>
    <PageHeader><div><Eyebrow><Landmark size={16} /> INVERSIONES · RENTA FIJA</Eyebrow><h1>Bonos</h1><Subtitle>Explorá y compará bonos por categoría, rendimiento y vencimiento.</Subtitle></div>
      <Button onClick={() => load(true)} disabled={loading}><RefreshCw size={16} className={loading ? 'spin' : ''} />{loading ? 'Consultando…' : 'Actualizar'}</Button>
    </PageHeader>

    {error && <Notice role="alert">{error}{data && ' Se conservan los últimos datos cargados; pueden estar desactualizados.'}<Button onClick={() => load(true)} disabled={loading}>Reintentar</Button></Notice>}
    {data?.stale && <Notice role="status">La fuente no respondió. Mostramos una copia temporal consultada a las {new Date(data.fetchedAt).toLocaleTimeString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}; los datos pueden estar desactualizados.</Notice>}

    <Stats>
      <Stat><Name>Especies disponibles</Name><strong>{data ? formatNumber(bonds.length, 0) : '—'}</strong><Name>Incluye variantes ARS, MEP y CCL</Name></Stat>
      <Stat><Name>Categorías</Name><strong>{data ? categories.length : '—'}</strong><Name>Clasificadas según la fuente</Name></Stat>
      <Stat><Name>Estado de rueda</Name><strong>{data?.rueda ? data.rueda.abierta ? 'Abierta' : 'Cerrada' : '—'}</strong><Name>Rueda informada: {formatDate(data?.rueda?.fechaRueda)}</Name></Stat>
    </Stats>

    <FilterPanel aria-label="Filtros de bonos">
      <SearchLabel><Search size={17} /><input aria-label="Buscar bonos" placeholder="Buscar ticker, nombre o emisor…" value={search} onChange={event => setSearch(event.target.value)} /></SearchLabel>
      <Field>Categoría<select value={category} onChange={event => setCategory(event.target.value)}><option value="">Todas las categorías</option>{categories.map(item => <option key={item.id} value={item.id}>{item.label} ({item.count})</option>)}</select></Field>
      <Field>Moneda del bono<select value={currency} onChange={event => setCurrency(event.target.value)}><option value="">Todas las monedas</option>{currencies.map(value => <option key={value}>{value}</option>)}</select></Field>
      <Field>Especie de negociación<select value={settlement} onChange={event => setSettlement(event.target.value)}><option value="">Todas las especies</option>{settlements.map(value => <option key={value}>{value}</option>)}</select></Field>
    </FilterPanel>

    <Toolbar><span role="status">{loading && !data ? 'Consultando CompararFondos…' : `${total} ${total === 1 ? 'especie' : 'especies'} en ${groups.length} ${groups.length === 1 ? 'categoría' : 'categorías'}`}{hasFilters && <ClearButton onClick={clearFilters}>Limpiar filtros</ClearButton>}</span>
      <SortControls><Field>Ordenar dentro de cada categoría<select value={sort} onChange={event => { const key = event.target.value; setSort(key); setDirection(['vencimiento', 'ticker', 'duration'].includes(key) ? 'asc' : 'desc'); }}>{SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></Field>
        <Button aria-label={`Cambiar orden a ${direction === 'asc' ? 'descendente' : 'ascendente'}`} onClick={() => setDirection(value => value === 'asc' ? 'desc' : 'asc')}><ArrowDownUp size={16} />{direction === 'asc' ? 'Ascendente' : 'Descendente'}</Button>
      </SortControls>
    </Toolbar>

    {loading && !data ? <Empty role="status"><RefreshCw className="spin" size={26} /><h2>Cargando bonos</h2><p>Obteniendo cotizaciones y rendimientos de la fuente.</p></Empty>
      : !total ? <Empty><Landmark size={30} /><h2>{error && !data ? 'No se pudieron cargar los bonos' : hasFilters ? 'No hay bonos con estos filtros' : 'La fuente no informó bonos'}</h2><p>{hasFilters ? 'Probá con otro ticker o ampliá la selección.' : 'Podés volver a consultar con el botón Actualizar.'}</p>{hasFilters && <Button onClick={clearFilters}>Limpiar filtros</Button>}</Empty>
        : groups.map(group => <BondGroup key={`${group.id}:${search}:${currency}:${settlement}:${sort}:${direction}`} group={group} />)}

    <Footer><a href="https://compararfondos.com.ar" target="_blank" rel="noreferrer">Fuente: CompararFondos <ExternalLink size={13} /></a><span>Actualización informada por la fuente: {updated} (Argentina).</span>
      <p>Los precios se muestran en la moneda indicada por la API. En especies ARS de bonos USD también se informa el precio original en pesos. TIR, duration y paridad se conservan según la fuente; los campos no disponibles aparecen como —. Las referencias internacionales se identifican en cada fila.</p>
    </Footer>
  </Container></Page>;
}

const spin = keyframes`to { transform: rotate(360deg); }`;
const Page = styled.main`
  background: #0f172a; color: #e2e8f0; min-height: calc(100vh - 110px);
  .spin { animation: ${spin} 1.2s linear infinite; }
  button, input, select { font-size: 0.78rem; }
  button:focus-visible, input:focus-visible, select:focus-visible, summary:focus-visible, [tabindex]:focus-visible { outline: 2px solid #60a5fa; outline-offset: 3px; }
`;
const Container = styled.div`max-width: 1600px; margin: 0 auto; padding: 2rem; @media(max-width: 768px) { padding: 1rem; }`;
const PageHeader = styled.div`display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 1rem; margin-bottom: 1.6rem; h1 { color: white; font-size: 1.8rem; margin: 0.35rem 0; }`;
const Eyebrow = styled.div`display: flex; align-items: center; gap: 0.5rem; color: #60a5fa; font-size: 0.66rem; letter-spacing: 0.07em;`;
const Subtitle = styled.p`color: #94a3b8; font-size: 0.85rem;`;
const Button = styled.button`display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem; min-height: 42px; padding: 0.6rem 0.9rem; border-radius: 8px; border: 1px solid #334155; background: #1e293b; color: #e2e8f0; cursor: pointer; &:hover { background: #29374e; } &:disabled { opacity: 0.6; cursor: wait; }`;
const Stats = styled.div`display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-bottom: 1.5rem; @media(max-width: 640px) { grid-template-columns: 1fr; gap: 0.6rem; }`;
const Stat = styled.div`padding: 1.1rem 1.25rem; background: #1e293b; border: 1px solid #334155; border-radius: 12px; strong { display: block; font-size: 1.5rem; color: #f8fafc; margin: 0.3rem 0; }`;
const Name = styled.span`display: block; color: #94a3b8; font-size: 0.65rem; font-weight: 400; line-height: 1.6;`;
const FilterPanel = styled.div`display: grid; grid-template-columns: minmax(220px, 1.4fr) minmax(180px, 1fr) repeat(2, minmax(140px, 0.7fr)); align-items: end; gap: 0.85rem; padding: 1.15rem; border: 1px solid #334155; border-radius: 12px; background: #1e293b; @media(max-width: 1100px) { grid-template-columns: 1fr 1fr; } @media(max-width: 600px) { grid-template-columns: 1fr; }`;
const Field = styled.label`display: flex; flex-direction: column; gap: 0.4rem; font-size: 0.64rem; color: #94a3b8; min-width: 0; select { width: 100%; min-height: 42px; padding: 0.6rem; color: #e2e8f0; border: 1px solid #475569; border-radius: 7px; background: #0f172a; }`;
const SearchLabel = styled.label`display: flex; align-items: center; gap: 0.5rem; min-height: 42px; padding: 0 0.7rem; border: 1px solid #475569; border-radius: 7px; background: #0f172a; color: #94a3b8; input { min-width: 0; width: 100%; min-height: 40px; border: 0; color: #f8fafc; background: transparent; }`;
const Toolbar = styled.div`display: flex; justify-content: space-between; align-items: end; flex-wrap: wrap; gap: 1rem; margin: 1.3rem 0; > span { color: #94a3b8; font-size: 0.72rem; }`;
const SortControls = styled.div`display: flex; align-items: end; gap: 0.6rem; flex-wrap: wrap;`;
const ClearButton = styled.button`border: 0; background: transparent; color: #60a5fa; cursor: pointer; padding: 0 0.75rem;`;
const Section = styled.section`border: 1px solid #334155; border-radius: 12px; background: #1e293b; overflow: hidden; margin-bottom: 1.25rem;`;
const SectionHeader = styled.div`display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; padding: 1rem 1.15rem; border-bottom: 1px solid #334155; h2 { margin: 0; font-size: 0.95rem; color: #f8fafc; }`;
const Badge = styled.span`display: inline-block; color: #93c5fd; background: rgba(59,130,246,0.12); padding: 0.15rem 0.5rem; border-radius: 6px; font-size: 0.64rem; white-space: nowrap;`;
const TableScroll = styled.div`overflow-x: auto;`;
const Table = styled.table`
  width: 100%; border-collapse: collapse; font-size: 0.72rem; min-width: 1050px; text-align: right;
  th { color: #94a3b8; font-weight: 500; font-size: 0.62rem; background: rgba(15,23,42,0.55); white-space: nowrap; }
  th, td { padding: 0.8rem 0.7rem; border-bottom: 1px solid rgba(148,163,184,0.1); }
  th:first-child, td:first-child { text-align: left; padding-left: 1.15rem; width: 25%; min-width: 220px; }
  td { vertical-align: top; font-variant-numeric: tabular-nums; }
  tbody tr:hover { background: rgba(148,163,184,0.035); }
`;
const Ticker = styled.strong`display: block; color: #f8fafc; font-size: 0.8rem;`;
const Change = styled.span`color: ${props => !numeric(props.$value) || props.$value === 0 ? '#94a3b8' : props.$value > 0 ? '#34d399' : '#f87171'}; white-space: nowrap;`;
const Flag = styled.span`display: inline-block; font-size: 0.57rem; color: ${props => props.$reference ? '#a5b4fc' : '#fbbf24'}; margin: 0.3rem 0.4rem 0 0;`;
const DetailButton = styled(Button)`min-height: 32px; padding: 0.35rem;`;
const Detail = styled.div`text-align: left; padding: 0.6rem; summary { cursor: pointer; color: #93c5fd; padding: 0.6rem 0; }`;
const DetailGrid = styled.div`display: grid; grid-template-columns: repeat(3, 1fr); gap: 1rem; margin-bottom: 0.8rem;`;
const Note = styled.p`color: #94a3b8; font-size: 0.65rem; margin: 0.5rem 0;`;
const FlowList = styled.div`max-height: 230px; overflow-y: auto; max-width: 480px; div { display: flex; justify-content: space-between; padding: 0.45rem; border-bottom: 1px solid #334155; }`;
const MoreButton = styled(Button)`display: flex; width: 100%; background: transparent; border: none; border-radius: 0; color: #93c5fd;`;
const Notice = styled.div`display: flex; align-items: center; flex-wrap: wrap; gap: 0.8rem; border: 1px solid #854d0e; color: #fde68a; background: rgba(161,98,7,0.12); padding: 1rem; border-radius: 10px; font-size: 0.75rem; margin-bottom: 1rem;`;
const Empty = styled.div`display: flex; align-items: center; flex-direction: column; gap: 0.8rem; text-align: center; color: #94a3b8; padding: 3rem 1rem; h2 { color: #e2e8f0; font-size: 1rem; margin: 0; } p { font-size: 0.8rem; }`;
const Footer = styled.footer`display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 1.25rem; color: #94a3b8; font-size: 0.62rem; padding: 0.5rem 0 1rem; a { display: inline-flex; align-items: center; gap: 0.4rem; color: #93c5fd; } p { width: 100%; line-height: 1.8; }`;
