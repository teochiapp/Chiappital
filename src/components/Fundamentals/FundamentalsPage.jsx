import React, { useId, useMemo, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { ArrowUpRight, BarChart3, BriefcaseBusiness, ChevronDown, CircleHelp, Clock3, Layers3, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import { PRIMARY_METRICS, EXTRA_METRICS, metricDisplay } from '../../utils/fundamentals.mjs';

const ALL_METRICS = [...PRIMARY_METRICS, ...EXTRA_METRICS];
const date = value => value ? new Date(value).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Argentina/Buenos_Aires' }) : 'Sin consulta disponible';
const percent = value => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(value);

function Metric({ definition, metrics, periods, compact = false }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const display = metricDisplay(definition, metrics);
  const value = metrics?.[definition.key];
  const tone = definition.signed && typeof value === 'number' ? value > 0 ? 'positive' : value < 0 ? 'negative' : '' : '';
  const period = periods?.[definition.key];
  return <MetricCell $compact={compact}>
    <MetricButton type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} aria-controls={id} aria-label={`Explicar ${definition.label}`}>
      <MetricLabel>{definition.label}<CircleHelp size={13} aria-hidden="true" /></MetricLabel>
      <MetricValue $tone={tone} $muted={display.missing} $compact={compact}>{display.text}</MetricValue>
      <MetricPeriod>{display.note || (period ? `Trimestre al ${period.split('-').reverse().join('/')}` : definition.period)}</MetricPeriod>
    </MetricButton>
    {open && <Explanation id={id}>{definition.help}</Explanation>}
  </MetricCell>;
}

function CompanyCard({ position, data, loading }) {
  const metrics = data?.metrics || {};
  const count = ALL_METRICS.filter(item => typeof metrics[item.key] === 'number').length;
  const pending = !data && loading;
  const unavailable = !pending && data?.status !== 'ok';
  const message = data?.status === 'removed' ? 'Esta posición ya no figura como compra activa. Actualizá tu cartera.'
    : data?.reason === 'not_covered' ? 'Finnhub no habilita datos para este ticker con el acceso actual.'
      : data?.reason === 'rate_limit' ? 'La fuente alcanzó su límite de consultas. Podés volver a intentar en unos minutos.'
        : data?.reason === 'not_configured' ? 'La conexión de fundamentales todavía no está configurada en el servidor.'
          : 'La fuente no devolvió datos fundamentales para esta empresa.';

  return <Card aria-label={`Fundamentales de ${position.symbol}`} aria-busy={pending}>
    <CompanyHeader>
      <Identity><Monogram aria-hidden="true">{position.symbol.slice(0, 2)}</Monogram><div><Ticker>{position.symbol}</Ticker><CompanyName title={position.name}>{position.name}</CompanyName></div></Identity>
      <Weight><span>En tu cartera</span><strong>{position.weight === null ? '—' : `${percent(position.weight)}%`}</strong></Weight>
    </CompanyHeader>
    <CompanyMeta><Sector>{position.sector}</Sector><Status $warning={data?.stale || unavailable}>
      <i />{pending ? 'Consultando' : data?.stale ? 'Datos anteriores' : unavailable ? 'Sin cobertura' : `${count} de ${ALL_METRICS.length} indicadores`}
    </Status></CompanyMeta>
    {pending ? <SkeletonGrid role="status" aria-label={`Cargando indicadores de ${position.symbol}`}>{PRIMARY_METRICS.map(def => <Skeleton key={def.key}><span>{def.label}</span><i /><small>Consultando fuente</small></Skeleton>)}</SkeletonGrid>
      : unavailable ? <Unavailable><BarChart3 size={24} /><strong>Información no disponible</strong><p>{message}</p></Unavailable>
        : <><Metrics>{PRIMARY_METRICS.map(def => <Metric key={def.key} definition={def} metrics={metrics} periods={data.periods} />)}</Metrics>
          <More><summary><span><Layers3 size={15} /> Más indicadores <small>Valuación, crecimiento y dividendos</small></span><ChevronDown size={16} /></summary>
            <ExtraGrid>{EXTRA_METRICS.map(def => <Metric key={def.key} definition={def} metrics={metrics} periods={data.periods} compact />)}</ExtraGrid>
          </More></>}
    <CardFooter><span><Clock3 size={12} />{pending ? 'Esperando datos' : `Consulta: ${date(data?.fetchedAt)}`}</span><span>{data?.stale ? 'Copia anterior · Finnhub' : 'Fuente: Finnhub'}</span></CardFooter>
  </Card>;
}

export default function FundamentalsPage({ accountType, companies, excluded, instruments, loading, error, onRefresh }) {
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('weight');
  const visible = useMemo(() => companies.filter(p => `${p.symbol} ${p.name}`.toLowerCase().includes(search.toLowerCase().trim()))
    .sort((a, b) => sort === 'name' ? a.symbol.localeCompare(b.symbol) : (b.weight ?? -1) - (a.weight ?? -1) || a.symbol.localeCompare(b.symbol)), [companies, search, sort]);
  const covered = companies.filter(p => instruments[p.symbol]?.status === 'ok').length;
  const stale = companies.some(p => instruments[p.symbol]?.stale);
  return <Page><Container>
    <Hero>
      <div><Eyebrow><BarChart3 size={16} /> LA EMPRESA DETRÁS DEL TICKER</Eyebrow><h1>Fundamentales<span>.</span></h1><Subtitle>Una mirada al negocio de las empresas que ya tenés.</Subtitle></div>
      <HeroActions><AccountPill><BriefcaseBusiness size={14} />Cartera {accountType === 'compartida' ? 'compartida' : 'propia'}</AccountPill><RefreshButton onClick={onRefresh} disabled={loading}><RefreshCw size={15} className={loading ? 'spin' : ''} />{loading ? 'Actualizando…' : 'Actualizar'}</RefreshButton></HeroActions>
      <HeroBottom><SummaryItem><strong>{companies.length}</strong><span>empresas en cartera</span></SummaryItem><Divider /><SummaryItem><strong>{covered}<small>/{companies.length}</small></strong><span>con datos disponibles</span></SummaryItem><HeroNote><ShieldCheck size={17} /><span>Compras activas.<br />Tu cartera, en un vistazo.</span></HeroNote></HeroBottom>
    </Hero>

    {error && <Notice role="alert">{error} <button onClick={onRefresh} disabled={loading}>Reintentar</button></Notice>}
    {stale && <Notice role="status">Se muestran datos de una consulta anterior. Revisá la fecha de cada empresa; la fuente no pudo renovarlos.</Notice>}

    <Toolbar><div><h2>Tus empresas</h2><p>Valuación, crecimiento y calidad financiera en una sola vista.</p></div><Filters>
      <SearchBox><Search size={15} /><input aria-label="Filtrar empresas de tu cartera" placeholder="Filtrar tu cartera…" value={search} onChange={e => setSearch(e.target.value)} /></SearchBox>
      <SortLabel><span>Orden</span><select aria-label="Ordenar empresas" value={sort} onChange={e => setSort(e.target.value)}><option value="weight">Mayor participación</option><option value="name">Ticker A–Z</option></select></SortLabel>
    </Filters></Toolbar>

    {!companies.length && loading ? <Empty role="status"><RefreshCw className="spin" size={28} /><h2>Preparando tu cartera</h2><p>Buscando tus posiciones compradas y activas.</p></Empty>
      : !companies.length ? <Empty><BriefcaseBusiness size={30} /><h2>{error ? 'No pudimos cargar tu cartera' : 'No hay acciones compradas para analizar'}</h2><p>{excluded.length ? 'Tus instrumentos actuales están identificados más abajo. Los ratios de empresa no se aplican a ETF, bonos u otros instrumentos.' : 'Las compras abiertas de esta cartera aparecerán acá automáticamente.'}</p><PortfolioLink href="/trades">Ir al portafolio <ArrowUpRight size={15} /></PortfolioLink></Empty>
        : !visible.length ? <Empty><Search size={26} /><h2>No hay coincidencias en tu cartera</h2><p>Probá con otro nombre o ticker.</p><button onClick={() => setSearch('')}>Limpiar búsqueda</button></Empty>
          : <CardGrid>{visible.map(position => <CompanyCard key={position.symbol} position={position} data={instruments[position.symbol]} loading={loading} />)}</CardGrid>}

    {excluded.length > 0 && <Excluded><summary><span><Layers3 size={16} /> Otros instrumentos de tu cartera <b>{excluded.length}</b></span><ChevronDown size={16} /></summary><p>Los ratios empresariales de este panel no se aplican a estos instrumentos.</p><ExcludedList>{excluded.map(p => <span key={p.symbol}><strong>{p.symbol}</strong>{p.excluded}</span>)}</ExcludedList></Excluded>}
    <Footnote><CircleHelp size={15} /><p>Tocá cualquier indicador para ver qué significa. TTM = últimos doce meses. Las estimaciones pueden cambiar; compará empresas del mismo sector. “—” indica un dato no disponible y “N/S”, un ratio no significativo. La fecha de consulta no es la fecha de publicación del balance.</p></Footnote>
  </Container></Page>;
}

const rotate = keyframes`to { transform: rotate(360deg); }`;
const pulse = keyframes`50% { opacity: 0.35; }`;
const Page = styled.main`
  min-height: calc(100vh - 110px); background: #0c1422; color: #dce4ee;
  .spin { animation: ${rotate} 1.2s linear infinite; }
  button, input, select { font-size: 0.73rem; }
  button:focus-visible, input:focus-visible, select:focus-visible, summary:focus-visible, a:focus-visible { outline: 2px solid #d4af37; outline-offset: 4px; }
`;
const Container = styled.div`max-width: 1540px; margin: auto; padding: 2rem 2.25rem 3rem; @media(max-width: 700px) { padding: 1rem 0.9rem 2rem; }`;
const Hero = styled.header`
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1.5rem; position: relative; overflow: hidden;
  padding: 2rem 2rem 0; border: 1px solid #314052; border-radius: 20px; background: radial-gradient(ellipse at 95% 0%, #35403b88, transparent 55%), linear-gradient(120deg, #182536, #121d2e); box-shadow: 0 15px 50px #0002;
  h1 { font-size: clamp(1.7rem, 3.3vw, 2.65rem); color: #f5f7fa; letter-spacing: -0.05em; margin: 0.55rem 0 0.6rem; span { color: #d4af37; } }
  @media(max-width: 700px) { padding: 1.35rem 1.1rem 0; gap: 1.15rem; border-radius: 14px; }
`;
const Eyebrow = styled.div`display: flex; align-items: center; gap: 0.55rem; color: #d8bd68; font-size: 0.59rem; letter-spacing: 0.12em;`;
const Subtitle = styled.p`font-size: 0.76rem; color: #a4b2c3; line-height: 1.8; max-width: 530px;`;
const HeroActions = styled.div`display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;`;
const AccountPill = styled.span`display: inline-flex; gap: 0.45rem; align-items: center; padding: 0.55rem 0.7rem; color: #b6c4d4; font-size: 0.65rem; border: 1px solid #394858; border-radius: 30px;`;
const RefreshButton = styled.button`display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem; min-height: 42px; padding: 0.65rem 0.9rem; background: #d4af37; color: #19202a; font-weight: 600; border: 1px solid #e0bf54; border-radius: 9px; cursor: pointer; &:hover { background: #e2c25b; } &:disabled { opacity: 0.65; cursor: wait; }`;
const HeroBottom = styled.div`display: flex; align-items: center; gap: 1.75rem; border-top: 1px solid #ffffff12; width: 100%; padding: 1.15rem 0; margin-top: 0.2rem; @media(max-width: 600px) { gap: 1rem; flex-wrap: wrap; }`;
const SummaryItem = styled.div`display: flex; align-items: center; gap: 0.7rem; strong { font-size: 1.45rem; font-variant-numeric: tabular-nums; color: #f1f5f9; font-weight: 500; small { font-size: 0.82rem; color: #8393a8; } } > span { font-size: 0.61rem; color: #99aabd; max-width: 120px; line-height: 1.6; }`;
const Divider = styled.div`height: 25px; width: 1px; background: #ffffff18;`;
const HeroNote = styled.div`margin-left: auto; display: flex; align-items: center; gap: 0.65rem; color: #93a69d; font-size: 0.59rem; line-height: 1.7; @media(max-width: 650px) { display: none; }`;
const Toolbar = styled.div`display: flex; align-items: end; justify-content: space-between; flex-wrap: wrap; gap: 1rem; margin: 2rem 0 1rem; h2 { margin: 0 0 0.4rem; font-size: 1rem; color: #eef2f7; } p { color: #8d9db1; font-size: 0.66rem; }`;
const Filters = styled.div`display: flex; gap: 0.65rem; align-items: center; flex-wrap: wrap; @media(max-width: 600px) { width: 100%; }`;
const SearchBox = styled.label`display: flex; align-items: center; gap: 0.5rem; padding: 0 0.75rem; border: 1px solid #334155; border-radius: 9px; background: #131f30; color: #8495aa; input { background: none; color: #f1f5f9; border: 0; min-height: 42px; min-width: 0; width: 185px; } @media(max-width: 600px) { flex: 1; input { width: 100%; } }`;
const SortLabel = styled.label`position: relative; display: flex; align-items: center; gap: 0.5rem; > span { color: #8293a7; font-size: 0.6rem; } select { color: #b8c5d4; background: #131f30; border: 1px solid #334155; border-radius: 9px; min-height: 42px; padding: 0.5rem; max-width: 210px; } @media(max-width: 420px) { width: 100%; select { flex: 1; max-width: none; } }`;
const CardGrid = styled.div`display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.2rem; align-items: start; @media(max-width: 1050px) { grid-template-columns: 1fr; }`;
const Card = styled.article`min-width: 0; background: linear-gradient(140deg, #192638, #141f30); border: 1px solid #2d3c4e; border-radius: 15px; overflow: hidden; box-shadow: 0 8px 24px #0001;`;
const CompanyHeader = styled.div`display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: 1.25rem 1.25rem 0.75rem; @media(max-width: 450px) { padding: 1rem 0.9rem 0.6rem; gap: 0.5rem; }`;
const Identity = styled.div`display: flex; gap: 0.75rem; align-items: center; min-width: 0; > div:last-child { min-width: 0; }`;
const Monogram = styled.div`flex: 0 0 42px; height: 42px; display: grid; place-items: center; color: #e0c76e; font-size: 0.85rem; background: linear-gradient(140deg, #d4af3722, #d4af3709); border: 1px solid #d4af3738; border-radius: 11px;`;
const Ticker = styled.h3`font-size: 1.02rem; color: #f8fafc; margin: 0 0 0.25rem; letter-spacing: 0.02em;`;
const CompanyName = styled.p`font-size: 0.59rem; color: #9faec0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`;
const Weight = styled.div`flex-shrink: 0; text-align: right; span { color: #8899ae; font-size: 0.53rem; display: block; margin-bottom: 0.2rem; } strong { font-weight: 500; color: #d7e1ed; font-size: 0.87rem; font-variant-numeric: tabular-nums; }`;
const CompanyMeta = styled.div`display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; justify-content: space-between; padding: 0 1.25rem 1rem; @media(max-width: 450px) { padding: 0 0.9rem 0.8rem; }`;
const Sector = styled.span`color: #a6b8cc; background: #93b5d50b; border: 1px solid #93b5d520; padding: 0.22rem 0.45rem; border-radius: 5px; font-size: 0.53rem;`;
const Status = styled.span`display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.52rem; color: ${p => p.$warning ? '#d8b575' : '#8eafab'}; i { height: 5px; width: 5px; border-radius: 50%; background: currentColor; }`;
const Metrics = styled.div`display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); border-top: 1px solid #ffffff0b; @media(max-width: 480px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }`;
const MetricCell = styled.div`min-width: 0; border-right: 1px solid #ffffff09; border-bottom: 1px solid #ffffff09; background: #08111f18;`;
const MetricButton = styled.button`display: flex; flex-direction: column; align-items: flex-start; text-align: left; gap: 0.3rem; width: 100%; min-height: 112px; padding: 0.95rem 1rem; background: none; color: inherit; border: 0; cursor: pointer; &:hover { background: #ffffff04; } @media(max-width: 450px) { padding: 0.85rem 0.8rem; }`;
const MetricLabel = styled.span`display: flex; align-items: center; gap: 0.3rem; color: #b5c2d2; font-size: 0.7rem; line-height: 1.6; svg { flex-shrink: 0; opacity: 0.65; }`;
const MetricValue = styled.strong`font-variant-numeric: tabular-nums; font-size: ${p => p.$compact ? '1.02rem' : '1.35rem'}; letter-spacing: -0.04em; font-weight: 500; color: ${p => p.$muted ? '#52647b' : p.$tone === 'positive' ? '#6cd2b4' : p.$tone === 'negative' ? '#f49a9c' : '#edf2f8'}; overflow-wrap: anywhere;`;
const MetricPeriod = styled.span`font-size: 0.6rem; color: #91a3ba; line-height: 1.7;`;
const Explanation = styled.p`padding: 0 0.9rem 0.9rem; font-size: 0.7rem; line-height: 1.85; color: #b5c4d6;`;
const More = styled.details`summary { display: flex; justify-content: space-between; align-items: center; gap: 0.5rem; cursor: pointer; list-style: none; padding: 0.9rem 1.15rem; font-size: 0.61rem; color: #b9c7d8; min-height: 48px; > span { display: flex; align-items: center; gap: 0.45rem; flex-wrap: wrap; } small { color: #778ca5; font-size: 0.5rem; } &::-webkit-details-marker { display: none; } } &[open] > summary > svg { transform: rotate(180deg); } @media(max-width: 550px) { summary small { display: none; } }`;
const ExtraGrid = styled(Metrics)`grid-template-columns: repeat(3, minmax(0, 1fr)); @media(max-width: 480px) { grid-template-columns: repeat(2, minmax(0, 1fr)); }`;
const CardFooter = styled.footer`display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.4rem; padding: 0.65rem 1.15rem; border-top: 1px solid #ffffff0a; background: #0b152144; color: #7f91a7; font-size: 0.48rem; span { display: flex; align-items: center; gap: 0.3rem; }`;
const SkeletonGrid = styled(Metrics)``;
const Skeleton = styled.div`padding: 1rem; min-height: 112px; span, small { display: block; color: #8597ae; font-size: 0.55rem; } i { display: block; height: 23px; width: 65%; background: #334155; border-radius: 4px; margin: 0.6rem 0; animation: ${pulse} 1.5s ease-in-out infinite; } small { font-size: 0.47rem; }`;
const Unavailable = styled.div`min-height: 246px; padding: 2rem 1.5rem; border-top: 1px solid #ffffff0b; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.75rem; text-align: center; color: #889bb2; strong { font-size: 0.75rem; font-weight: 500; color: #c1cddd; } p { font-size: 0.63rem; max-width: 380px; line-height: 1.8; }`;
const Empty = styled(Unavailable)`border: 1px dashed #38495e; border-radius: 14px; min-height: 280px; h2 { font-size: 0.95rem; color: #c8d6e7; } button { padding: 0.6rem; border: 1px solid #475569; color: #dce4ee; background: #1e293b; border-radius: 7px; cursor: pointer; }`;
const PortfolioLink = styled.a`color: #e0c671; text-decoration: none; display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.65rem; padding: 0.5rem;`;
const Notice = styled.div`margin-top: 1rem; padding: 0.85rem 1rem; border: 1px solid #a57a3444; background: #a57a3410; color: #dfc491; border-radius: 10px; font-size: 0.65rem; line-height: 1.9; button { background: transparent; color: #f1d58f; border: 0; text-decoration: underline; cursor: pointer; margin-left: 0.4rem; }`;
const Excluded = styled(More)`margin-top: 1.3rem; border: 1px solid #2d3c4e; border-radius: 11px; background: #141f30; summary { color: #98aac0; b { font-size: 0.55rem; background: #253449; padding: 0.1rem 0.4rem; border-radius: 4px; font-weight: 400; } } > p { font-size: 0.62rem; color: #8fa1b7; padding: 0 1.15rem; }`;
const ExcludedList = styled.div`padding: 0.8rem 1.15rem 1.1rem; display: flex; flex-wrap: wrap; gap: 0.5rem; > span { display: flex; align-items: center; gap: 0.5rem; font-size: 0.55rem; color: #889bb3; border: 1px solid #334155; border-radius: 6px; padding: 0.4rem 0.55rem; } strong { color: #b7c7db; font-weight: 500; }`;
const Footnote = styled.div`margin-top: 1.5rem; display: flex; align-items: flex-start; gap: 0.55rem; color: #778aa2; svg { flex-shrink: 0; margin-top: 0.1rem; } p { font-size: 0.56rem; line-height: 1.9; max-width: 1000px; }`;
