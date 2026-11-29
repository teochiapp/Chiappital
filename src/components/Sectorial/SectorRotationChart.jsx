import React, { useEffect, useMemo, useState } from 'react';
import styled, { keyframes } from 'styled-components';
import { Compass, ExternalLink, Info, LineChart, X } from 'lucide-react';

const QUADRANTS = {
  improving: {
    key: 'improving',
    label: 'MEJORANDO',
    shortDesc: 'Débil vs SPY, pero acelerando',
    color: '#60a5fa',
    stroke: '#3b82f6',
    glow: 'rgba(96, 165, 250, 0.7)',
    bg: 'rgba(59, 130, 246, 0.12)',
    border: 'rgba(96, 165, 250, 0.28)',
    corner: 'rgba(96, 165, 250, 0.42)'
  },
  leading: {
    key: 'leading',
    label: 'LÍDERES',
    shortDesc: 'Fuerte vs SPY y acelerando',
    color: '#34d399',
    stroke: '#10b981',
    glow: 'rgba(52, 211, 153, 0.72)',
    bg: 'rgba(16, 185, 129, 0.12)',
    border: 'rgba(52, 211, 153, 0.28)',
    corner: 'rgba(52, 211, 153, 0.44)'
  },
  lagging: {
    key: 'lagging',
    label: 'REZAGADOS',
    shortDesc: 'Débil vs SPY y frenando',
    color: '#f87171',
    stroke: '#ef4444',
    glow: 'rgba(248, 113, 113, 0.72)',
    bg: 'rgba(239, 68, 68, 0.11)',
    border: 'rgba(248, 113, 113, 0.28)',
    corner: 'rgba(248, 113, 113, 0.40)'
  },
  weakening: {
    key: 'weakening',
    label: 'DEBILITÁNDOSE',
    shortDesc: 'Fuerte vs SPY, pero frenando',
    color: '#fbbf24',
    stroke: '#f59e0b',
    glow: 'rgba(251, 191, 36, 0.72)',
    bg: 'rgba(245, 158, 11, 0.12)',
    border: 'rgba(251, 191, 36, 0.28)',
    corner: 'rgba(251, 191, 36, 0.44)'
  }
};

const QUADRANT_ORDER = ['leading', 'improving', 'weakening', 'lagging'];

const TRAIL_OPTIONS = [
  { id: 'short', label: 'Corto', count: 4 },
  { id: 'medium', label: 'Medio', count: 7 },
  { id: 'long', label: 'Largo', count: 10 }
];

// Acciones / tickers representativos más importantes de cada índice o sector
const EXEMPLAR_TICKERS = {
  XLK: ['NVDA', 'AAPL', 'MSFT', 'AVGO', 'ORCL', 'PLTR'],
  IGV: ['MSFT', 'ORCL', 'CRM', 'NOW', 'PLTR', 'INTU'],
  SMH: ['NVDA', 'TSM', 'AVGO', 'MU', 'AMD', 'ASML'],
  CIBR: ['CRWD', 'PANW', 'FTNT', 'ZS', 'NET', 'OKTA'],
  NCLD: ['CRWV', 'NBIS', 'IREN', 'CIFR', 'APLD', 'WULF'],
  PRAM: ['MU', 'SNDK', 'LITE', 'COHR', 'WDC', 'STX'],
  MAGS: ['NVDA', 'AAPL', 'MSFT', 'AMZN', 'GOOGL', 'META', 'TSLA'],
  'BTC-USD': ['IBIT', 'MSTR', 'COIN', 'MARA', 'RIOT', 'IREN'],
  BTC: ['IBIT', 'MSTR', 'COIN', 'MARA', 'RIOT', 'IREN'],
  XLY: ['AMZN', 'TSLA', 'HD', 'MCD', 'BKNG', 'LOW'],
  XLC: ['META', 'GOOGL', 'NFLX', 'TMUS', 'DIS', 'SPOT'],
  XLF: ['BRK.B', 'JPM', 'V', 'MA', 'BAC', 'GS'],
  XLI: ['GE', 'CAT', 'RTX', 'UBER', 'UNP', 'HON'],
  XLV: ['LLY', 'UNH', 'JNJ', 'ABBV', 'MRK', 'ISRG'],
  XLP: ['WMT', 'COST', 'PG', 'KO', 'PEP', 'PM'],
  XLE: ['XOM', 'CVX', 'COP', 'SLB', 'EOG', 'WMB'],
  XLU: ['NEE', 'CEG', 'SO', 'DUK', 'VST', 'AEP'],
  XLRE: ['PLD', 'WELL', 'AMT', 'EQIX', 'DLR', 'O'],
  XLB: ['LIN', 'SHW', 'NEM', 'FCX', 'ECL', 'NUE'],
  IWM: ['CRDO', 'INSM', 'FTAI', 'FN', 'SOUN', 'HIMS'],
  ARGT: ['MELI', 'YPF', 'GGAL', 'VIST', 'BMA', 'PAM'],
  EWZ: ['NU', 'PBR', 'VALE', 'ITUB', 'BBD', 'ABEV'],
  FXI: ['BABA', 'PDD', 'JD', 'BIDU', 'NIO', 'TCEHY'],
  VGK: ['ASML', 'SAP', 'NVO', 'LVMUY', 'AZN', 'SHEL'],
  EWJ: ['TM', 'SONY', 'MUFG', 'HMC', 'SMFG', 'NMR'],
  EWY: ['CPNG', 'KB', 'SHG', 'PKX', 'KT', 'SKM'],
  EWC: ['RY', 'SHOP', 'TD', 'ENB', 'BMO', 'CNQ'],
  INDA: ['HDB', 'IBN', 'INFY', 'WIT', 'RDY', 'MMYT'],
  EEM: ['TSM', 'BABA', 'MELI', 'NU', 'PDD', 'INFY'],
  '^MERV': ['YPF', 'GGAL', 'VIST', 'PAM', 'BMA', 'CEPU']
};

function getGoChartingUrl(ticker) {
  const raw = String(ticker || '').trim().toUpperCase();
  const normalized = raw === 'BTC-USD' || raw === 'BTC' ? 'BTCUSD' : raw.replace(/^\^/, '');
  return `https://gocharting.com/terminal?ticker=${encodeURIComponent(normalized)}`;
}

// Partículas ambientales determinísticas para dar profundidad sutil al canvas oscuro
const AMBIENT_DOTS = [
  { x: 0.08, y: 0.34, r: 1.4, c: '#38bdf8', o: 0.22 },
  { x: 0.14, y: 0.62, r: 1.1, c: '#60a5fa', o: 0.16 },
  { x: 0.21, y: 0.18, r: 1.0, c: '#94a3b8', o: 0.15 },
  { x: 0.39, y: 0.25, r: 2.0, c: '#34d399', o: 0.22 },
  { x: 0.48, y: 0.46, r: 1.2, c: '#34d399', o: 0.18 },
  { x: 0.54, y: 0.55, r: 1.8, c: '#10b981', o: 0.22 },
  { x: 0.68, y: 0.15, r: 1.1, c: '#34d399', o: 0.18 },
  { x: 0.76, y: 0.39, r: 1.3, c: '#34d399', o: 0.20 },
  { x: 0.88, y: 0.28, r: 1.8, c: '#34d399', o: 0.22 },
  { x: 0.92, y: 0.72, r: 1.3, c: '#fbbf24', o: 0.18 },
  { x: 0.28, y: 0.78, r: 1.2, c: '#f87171', o: 0.15 },
  { x: 0.62, y: 0.84, r: 1.1, c: '#fbbf24', o: 0.15 }
];

const VIEW_W = 1120;
const VIEW_H = 620;
const PAD = { left: 78, right: 36, top: 30, bottom: 60 };
const PLOT_W = VIEW_W - PAD.left - PAD.right;
const PLOT_H = VIEW_H - PAD.top - PAD.bottom;

function buildSmoothPath(points) {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].px.toFixed(1)} ${points[0].py.toFixed(1)}`;
  if (points.length === 2) {
    return `M ${points[0].px.toFixed(1)} ${points[0].py.toFixed(1)} L ${points[1].px.toFixed(1)} ${points[1].py.toFixed(1)}`;
  }
  let d = `M ${points[0].px.toFixed(1)} ${points[0].py.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].px + points[i + 1].px) / 2;
    const midY = (points[i].py + points[i + 1].py) / 2;
    d += ` Q ${points[i].px.toFixed(1)} ${points[i].py.toFixed(1)}, ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.px.toFixed(1)} ${last.py.toFixed(1)}`;
  return d;
}

// Relajación ligera para evitar que los tickers se superpongan entre sí
function resolveLabelPositions(nodes) {
  const placed = nodes.map(n => {
    const cleanTicker = n.ticker.replace('-USD', '');
    const width = Math.max(30, cleanTicker.length * 7.6 + 10);
    const height = 16;
    const defaultSide = n.px > PAD.left + PLOT_W - 85 ? -1 : 1;
    return {
      id: n.id,
      anchorX: n.px,
      anchorY: n.py,
      x: n.px + (defaultSide > 0 ? 12 : -(width + 10)),
      y: n.py - 8,
      w: width,
      h: height,
      label: cleanTicker
    };
  });

  for (let iter = 0; iter < 28; iter++) {
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + 4;
        const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + 3;
        if (overlapX > 0 && overlapY > 0) {
          if (overlapY <= overlapX) {
            const dy = overlapY / 2 + 0.6;
            if (a.y <= b.y) { a.y -= dy; b.y += dy; }
            else { a.y += dy; b.y -= dy; }
          } else {
            const dx = overlapX / 2 + 0.6;
            if (a.x <= b.x) { a.x -= dx; b.x += dx; }
            else { a.x += dx; b.x -= dx; }
          }
        }
      }
      // Mantener dentro del área del gráfico
      const p = placed[i];
      p.x = Math.max(PAD.left + 8, Math.min(PAD.left + PLOT_W - p.w - 8, p.x));
      p.y = Math.max(PAD.top + 8, Math.min(PAD.top + PLOT_H - p.h - 8, p.y));
    }
  }

  return new Map(placed.map(p => [p.id, p]));
}

const formatSigned = (val, digits = 2, suffix = '') => {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(digits)}${suffix}`;
};

const TRAIL_STORAGE_KEY = 'chiappital_rrg_trail_size';

const SectorRotationChart = ({ items = [], loading = false, activeTab = 'sectores' }) => {
  const [hoveredId, setHoveredId] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedQuadrant, setSelectedQuadrant] = useState('all');
  const [trailSize, setTrailSize] = useState(() => {
    try {
      const saved = localStorage.getItem(TRAIL_STORAGE_KEY);
      if (saved && TRAIL_OPTIONS.some(o => o.id === saved)) return saved;
    } catch { /* ignorar */ }
    return 'long';
  });

  useEffect(() => {
    setSelectedId(null);
    setHoveredId(null);
  }, [activeTab]);

  useEffect(() => {
    if (!selectedId) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setSelectedId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedId]);

  const handleTrailSizeChange = (id) => {
    setTrailSize(id);
    try {
      localStorage.setItem(TRAIL_STORAGE_KEY, id);
    } catch { /* ignorar */ }
  };

  const trailCount = TRAIL_OPTIONS.find(o => o.id === trailSize)?.count || 10;

  // Calcular dominio simétrico alrededor de 0
  const { domainX, domainY, projected, labelMap, counts } = useMemo(() => {
    const valid = (items || []).filter(it => Array.isArray(it.trail) && it.trail.length > 0);
    const countsObj = { all: valid.length, leading: 0, improving: 0, weakening: 0, lagging: 0 };
    valid.forEach(it => {
      if (countsObj[it.quadrant] !== undefined) countsObj[it.quadrant]++;
    });

    let maxAbsX = 2.15;
    let maxAbsY = 2.0;
    for (const it of valid) {
      const sliced = it.trail.slice(-trailCount);
      for (const pt of sliced) {
        if (Math.abs(pt.x) > maxAbsX) maxAbsX = Math.abs(pt.x);
        if (Math.abs(pt.y) > maxAbsY) maxAbsY = Math.abs(pt.y);
      }
    }
    const dX = Math.min(2.75, Math.max(2.35, maxAbsX * 1.12));
    const dY = Math.min(2.75, Math.max(2.15, maxAbsY * 1.15));

    const toPx = (x) => PAD.left + ((x + dX) / (2 * dX)) * PLOT_W;
    const toPy = (y) => PAD.top + ((dY - y) / (2 * dY)) * PLOT_H;

    const proj = valid.map(it => {
      const sliced = it.trail.slice(-trailCount);
      const pts = sliced.map(p => ({ ...p, px: toPx(p.x), py: toPy(p.y) }));
      const head = pts[pts.length - 1];
      const start = pts[0];
      return {
        ...it,
        px: head.px,
        py: head.py,
        startPx: start.px,
        startPy: start.py,
        pts,
        pathD: buildSmoothPath(pts),
        qMeta: QUADRANTS[it.quadrant] || QUADRANTS.leading
      };
    });

    const visibleForLabels = selectedQuadrant === 'all'
      ? proj
      : proj.filter(p => p.quadrant === selectedQuadrant);

    return {
      domainX: dX,
      domainY: dY,
      projected: proj,
      labelMap: resolveLabelPositions(visibleForLabels),
      counts: countsObj
    };
  }, [items, trailCount, selectedQuadrant]);

  const zeroX = PAD.left + PLOT_W / 2;
  const zeroY = PAD.top + PLOT_H / 2;

  const toPx = (x) => PAD.left + ((x + domainX) / (2 * domainX)) * PLOT_W;
  const toPy = (y) => PAD.top + ((domainY - y) / (2 * domainY)) * PLOT_H;

  const selectedItem = projected.find(p => p.id === selectedId) || null;
  const activeHighlightId = hoveredId ?? selectedId;

  const xTicks = [-2, -1, 0, 1, 2];
  const yTicks = [-2, -1, 1, 2];

  const entityLabel = activeTab === 'sectores' ? 'sectores' : 'regiones';

  return (
    <Wrapper>
      <HeaderBar>
        <TitleBlock>
          <TitleRow>
            <Compass size={19} color="#34d399" />
            <CardTitle>Mapa de Rotación Relativa vs SPY</CardTitle>
            <BenchmarkBadge>BENCHMARK: SPY (0, 0)</BenchmarkBadge>
          </TitleRow>
          <CardSubtitle>
            Evolución de la fuerza relativa y su momentum en 4 cuadrantes para los {entityLabel}. Hacé click en cualquier ticker o ETF para ver sus datos, acciones líderes y abrir el gráfico en GoCharting.
          </CardSubtitle>
        </TitleBlock>

        <ControlsGroup>
          <ControlPillGroup role="group" aria-label="Longitud de trayectoria">
            <ControlLabel>Estela:</ControlLabel>
            {TRAIL_OPTIONS.map(opt => (
              <SmallPill
                key={opt.id}
                $active={trailSize === opt.id}
                onClick={() => handleTrailSizeChange(opt.id)}
              >
                {opt.label}
              </SmallPill>
            ))}
          </ControlPillGroup>

          <FilterRow>
            <FilterChip
              $active={selectedQuadrant === 'all'}
              $accent="#94a3b8"
              onClick={() => setSelectedQuadrant('all')}
            >
              Todos <span>{counts.all}</span>
            </FilterChip>
            {QUADRANT_ORDER.map(qKey => {
              const q = QUADRANTS[qKey];
              return (
                <FilterChip
                  key={qKey}
                  $active={selectedQuadrant === qKey}
                  $accent={q.color}
                  onClick={() => setSelectedQuadrant(prev => prev === qKey ? 'all' : qKey)}
                >
                  <DotIndicator $color={q.color} />
                  {q.label.charAt(0) + q.label.slice(1).toLowerCase()}
                  <span>{counts[qKey]}</span>
                </FilterChip>
              );
            })}
          </FilterRow>
        </ControlsGroup>
      </HeaderBar>

      {loading && projected.length === 0 ? (
        <EmptyChart>Calculando fuerza relativa y momentum contra SPY…</EmptyChart>
      ) : projected.length === 0 ? (
        <EmptyChart>
          <Info size={18} />
          Todavía no hay historial suficiente para calcular la rotación relativa. Presioná «Cargar / Actualizar».
        </EmptyChart>
      ) : (
        <CanvasFrame onMouseLeave={() => setHoveredId(null)}>
          <StyledSvg
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            role="img"
            aria-label="Mapa de rotación relativa en 4 cuadrantes contra SPY"
          >
            <defs>
              {/* Glow suave para cada color de cuadrante */}
              <filter id="rrg-glow-leading" x="-120%" y="-120%" width="340%" height="340%">
                <feGaussianBlur stdDeviation="5.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id="rrg-glow-improving" x="-120%" y="-120%" width="340%" height="340%">
                <feGaussianBlur stdDeviation="5.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id="rrg-glow-weakening" x="-120%" y="-120%" width="340%" height="340%">
                <feGaussianBlur stdDeviation="5.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
              <filter id="rrg-glow-lagging" x="-120%" y="-120%" width="340%" height="340%">
                <feGaussianBlur stdDeviation="5.5" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>

              {/* Gradientes sutiles por cuadrante */}
              <radialGradient id="quad-improving" cx="15%" cy="15%" r="85%">
                <stop offset="0%" stopColor="#1e3a8a" stopOpacity="0.24" />
                <stop offset="100%" stopColor="#070d19" stopOpacity="0.06" />
              </radialGradient>
              <radialGradient id="quad-leading" cx="85%" cy="15%" r="85%">
                <stop offset="0%" stopColor="#065f46" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#070d19" stopOpacity="0.06" />
              </radialGradient>
              <radialGradient id="quad-lagging" cx="15%" cy="85%" r="85%">
                <stop offset="0%" stopColor="#7f1d1d" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#090b12" stopOpacity="0.06" />
              </radialGradient>
              <radialGradient id="quad-weakening" cx="85%" cy="85%" r="85%">
                <stop offset="0%" stopColor="#78350f" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#090b12" stopOpacity="0.06" />
              </radialGradient>

              {/* Gradiente de estela por cada instrumento */}
              {projected.map(item => (
                <linearGradient
                  key={`grad-${item.id}`}
                  id={`trail-grad-${item.id}`}
                  gradientUnits="userSpaceOnUse"
                  x1={item.startPx}
                  y1={item.startPy}
                  x2={item.px}
                  y2={item.py}
                >
                  <stop offset="0%" stopColor={item.qMeta.stroke} stopOpacity="0.20" />
                  <stop offset="55%" stopColor={item.qMeta.stroke} stopOpacity="0.68" />
                  <stop offset="100%" stopColor={item.qMeta.color} stopOpacity="0.98" />
                </linearGradient>
              ))}
            </defs>

            {/* Fondo base profundo */}
            <rect
              x={PAD.left}
              y={PAD.top}
              width={PLOT_W}
              height={PLOT_H}
              rx="10"
              fill="#070b14"
              stroke="rgba(148, 163, 184, 0.14)"
              strokeWidth="1"
            />

            {/* 4 Cuadrantes tintados */}
            <rect x={PAD.left} y={PAD.top} width={PLOT_W / 2} height={PLOT_H / 2} fill="url(#quad-improving)" />
            <rect x={zeroX} y={PAD.top} width={PLOT_W / 2} height={PLOT_H / 2} fill="url(#quad-leading)" />
            <rect x={PAD.left} y={zeroY} width={PLOT_W / 2} height={PLOT_H / 2} fill="url(#quad-lagging)" />
            <rect x={zeroX} y={zeroY} width={PLOT_W / 2} height={PLOT_H / 2} fill="url(#quad-weakening)" />

            {/* Partículas ambientales sutiles */}
            {AMBIENT_DOTS.map((d, idx) => (
              <circle
                key={idx}
                cx={PAD.left + d.x * PLOT_W}
                cy={PAD.top + d.y * PLOT_H}
                r={d.r}
                fill={d.c}
                opacity={d.o}
                pointerEvents="none"
              />
            ))}

            {/* Grilla secundaria ultra tenue */}
            {xTicks.filter(t => t !== 0).map(t => {
              const x = toPx(t);
              return (
                <line
                  key={`gx-${t}`}
                  x1={x}
                  y1={PAD.top}
                  x2={x}
                  y2={PAD.top + PLOT_H}
                  stroke="rgba(148, 163, 184, 0.055)"
                  strokeWidth="1"
                />
              );
            })}
            {yTicks.map(t => {
              const y = toPy(t);
              return (
                <line
                  key={`gy-${t}`}
                  x1={PAD.left}
                  y1={y}
                  x2={PAD.left + PLOT_W}
                  y2={y}
                  stroke="rgba(148, 163, 184, 0.055)"
                  strokeWidth="1"
                />
              );
            })}

            {/* Ejes centrales en (0, 0) punteados */}
            <line
              x1={zeroX}
              y1={PAD.top}
              x2={zeroX}
              y2={PAD.top + PLOT_H}
              stroke="rgba(148, 163, 184, 0.24)"
              strokeDasharray="4 5"
              strokeWidth="1.2"
            />
            <line
              x1={PAD.left}
              y1={zeroY}
              x2={PAD.left + PLOT_W}
              y2={zeroY}
              stroke="rgba(148, 163, 184, 0.24)"
              strokeDasharray="4 5"
              strokeWidth="1.2"
            />

            {/* Etiquetas de los 4 cuadrantes en las esquinas */}
            <text x={PAD.left + 14} y={PAD.top + 20} fill={QUADRANTS.improving.corner} fontSize="11" fontWeight="700" letterSpacing="1.8" fontFamily="monospace">
              MEJORANDO
            </text>
            <text x={PAD.left + PLOT_W - 14} y={PAD.top + 20} textAnchor="end" fill={QUADRANTS.leading.corner} fontSize="11" fontWeight="700" letterSpacing="1.8" fontFamily="monospace">
              LÍDERES
            </text>
            <text x={PAD.left + 14} y={PAD.top + PLOT_H - 12} fill={QUADRANTS.lagging.corner} fontSize="11" fontWeight="700" letterSpacing="1.8" fontFamily="monospace">
              REZAGADOS
            </text>
            <text x={PAD.left + PLOT_W - 14} y={PAD.top + PLOT_H - 12} textAnchor="end" fill={QUADRANTS.weakening.corner} fontSize="11" fontWeight="700" letterSpacing="1.8" fontFamily="monospace">
              DEBILITÁNDOSE
            </text>

            {/* Ticks numéricos del eje Y */}
            {yTicks.map(t => (
              <text
                key={`ty-${t}`}
                x={PAD.left - 10}
                y={toPy(t) + 4}
                textAnchor="end"
                fill="#64748b"
                fontSize="11"
                fontWeight="500"
                fontFamily="monospace"
              >
                {t > 0 ? `+${t}` : `${t}`}
              </text>
            ))}

            {/* Ticks numéricos del eje X */}
            {xTicks.map(t => (
              <text
                key={`tx-${t}`}
                x={toPx(t)}
                y={PAD.top + PLOT_H + 19}
                textAnchor="middle"
                fill={t === 0 ? '#cbd5e1' : '#64748b'}
                fontSize="11"
                fontWeight={t === 0 ? '700' : '500'}
                fontFamily="monospace"
              >
                {t > 0 ? `+${t}` : `${t}`}
              </text>
            ))}

            {/* Títulos y direcciones de ejes (fiel a la imagen de referencia) */}
            <text x={PAD.left + 4} y={VIEW_H - 12} fill="#64748b" fontSize="11" fontFamily="monospace">
              ◀ más débil que SPY
            </text>
            <text x={zeroX} y={VIEW_H - 12} textAnchor="middle" fill="#94a3b8" fontSize="11.5" fontWeight="700" letterSpacing="1.6" fontFamily="monospace">
              FUERZA RELATIVA vs SPY
            </text>
            <text x={PAD.left + PLOT_W - 4} y={VIEW_H - 12} textAnchor="end" fill="#64748b" fontSize="11" fontFamily="monospace">
              más fuerte que SPY ▶
            </text>

            {/* Eje Y vertical */}
            <text
              x={22}
              y={PAD.top + 38}
              textAnchor="middle"
              fill="#64748b"
              fontSize="10.5"
              fontFamily="monospace"
              transform={`rotate(-90, 22, ${PAD.top + 38})`}
            >
              acelera ▶
            </text>
            <text
              x={22}
              y={zeroY}
              textAnchor="middle"
              fill="#94a3b8"
              fontSize="11"
              fontWeight="700"
              letterSpacing="1.4"
              fontFamily="monospace"
              transform={`rotate(-90, 22, ${zeroY})`}
            >
              MOMENTUM DE LA FUERZA RELATIVA
            </text>
            <text
              x={22}
              y={PAD.top + PLOT_H - 34}
              textAnchor="middle"
              fill="#64748b"
              fontSize="10.5"
              fontFamily="monospace"
              transform={`rotate(-90, 22, ${PAD.top + PLOT_H - 34})`}
            >
              ◀ frena
            </text>

            {/* Trayectorias y Nodos */}
            {projected.map(item => {
              const matchesFilter = selectedQuadrant === 'all' || item.quadrant === selectedQuadrant;
              if (!matchesFilter) return null;

              const isHighlighted = activeHighlightId === item.id;
              const isDimmed = activeHighlightId !== null && !isHighlighted;
              const opacity = isDimmed ? 0.14 : 1;
              const labelPos = labelMap.get(item.id);

              return (
                <g
                  key={item.id}
                  style={{
                    opacity,
                    transition: 'opacity 0.2s ease',
                    cursor: 'pointer'
                  }}
                  onMouseEnter={() => setHoveredId(item.id)}
                  onClick={() => setSelectedId(item.id)}
                >
                  {/* Hitbox invisible más ancho para facilitar hover y click */}
                  <path
                    d={item.pathD}
                    fill="none"
                    stroke="transparent"
                    strokeWidth="14"
                  />

                  {/* Estela principal con gradiente de opacidad */}
                  <path
                    d={item.pathD}
                    fill="none"
                    stroke={`url(#trail-grad-${item.id})`}
                    strokeWidth={isHighlighted ? 3.1 : 2.15}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Punto de origen sutil */}
                  <circle
                    cx={item.startPx}
                    cy={item.startPy}
                    r={isHighlighted ? 3 : 2}
                    fill={item.qMeta.stroke}
                    opacity={isHighlighted ? 0.85 : 0.45}
                  />

                  {/* Puntos intermedios visibles al resaltar */}
                  {isHighlighted && item.pts.slice(1, -1).map((pt, idx) => (
                    <circle
                      key={idx}
                      cx={pt.px}
                      cy={pt.py}
                      r={2.5}
                      fill={item.qMeta.color}
                      opacity={0.45 + (idx / item.pts.length) * 0.45}
                    />
                  ))}

                  {/* Halo luminoso externo de la cabeza */}
                  <circle
                    cx={item.px}
                    cy={item.py}
                    r={isHighlighted ? 12 : 8.5}
                    fill={item.qMeta.color}
                    opacity={isHighlighted ? 0.34 : 0.24}
                    filter={`url(#rrg-glow-${item.quadrant})`}
                  />

                  {/* Anillo de color del cuadrante */}
                  <circle
                    cx={item.px}
                    cy={item.py}
                    r={isHighlighted ? 6.5 : 5}
                    fill={item.qMeta.color}
                    filter={`url(#rrg-glow-${item.quadrant})`}
                  />

                  {/* Núcleo blanco brillante */}
                  <circle
                    cx={item.px}
                    cy={item.py}
                    r={isHighlighted ? 3.2 : 2.4}
                    fill="#ffffff"
                  />

                  {/* Etiqueta del ticker clicable con anti-colisión */}
                  {labelPos && (
                    <g>
                      {Math.hypot(labelPos.x - item.px, labelPos.y + 8 - item.py) > 22 && (
                        <line
                          x1={item.px}
                          y1={item.py}
                          x2={labelPos.x + (labelPos.x > item.px ? 0 : labelPos.w)}
                          y2={labelPos.y + 8}
                          stroke={item.qMeta.color}
                          strokeOpacity="0.35"
                          strokeWidth="1"
                          pointerEvents="none"
                        />
                      )}
                      <rect
                        x={labelPos.x - 2}
                        y={labelPos.y - 2}
                        width={labelPos.w + 4}
                        height={labelPos.h + 4}
                        rx="4"
                        fill="transparent"
                      />
                      <text
                        x={labelPos.x + 2}
                        y={labelPos.y + 12}
                        fill={isHighlighted ? '#ffffff' : '#e2e8f0'}
                        fontSize={isHighlighted ? '12.5' : '11'}
                        fontWeight="800"
                        fontFamily="monospace"
                        style={{
                          textShadow: '0 1px 6px rgba(2, 6, 23, 0.95), 0 0 12px rgba(2, 6, 23, 0.9)'
                        }}
                      >
                        {labelPos.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </StyledSvg>
        </CanvasFrame>
      )}

      {/* Modal de detalle al hacer click en un ticker o ETF */}
      {selectedItem && (
        <ModalOverlay onClick={() => setSelectedId(null)}>
          <DetailModal
            role="dialog"
            aria-modal="true"
            aria-labelledby="rrg-modal-title"
            $borderColor={selectedItem.qMeta.border}
            onClick={e => e.stopPropagation()}
          >
            <ModalHeader>
              <div>
                <ModalTitleRow>
                  <ModalTicker id="rrg-modal-title">{selectedItem.ticker}</ModalTicker>
                  {selectedItem.price > 0 && (
                    <ModalPrice>${selectedItem.price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</ModalPrice>
                  )}
                  <QuadrantPill
                    $color={selectedItem.qMeta.color}
                    $bg={selectedItem.qMeta.bg}
                    $border={selectedItem.qMeta.border}
                  >
                    {selectedItem.qMeta.label}
                  </QuadrantPill>
                </ModalTitleRow>
                <ModalSubtitle>{selectedItem.name} · {selectedItem.qMeta.shortDesc}</ModalSubtitle>
              </div>
              <ModalCloseBtn onClick={() => setSelectedId(null)} aria-label="Cerrar detalle">
                <X size={18} />
              </ModalCloseBtn>
            </ModalHeader>

            <EmaSection>
              <SectionSmallTitle>Distancia a Medias Móviles (Diarias)</SectionSmallTitle>
              <EmaGrid>
                {[
                  { label: 'EMA 21', value: selectedItem.ema21, dist: selectedItem.ema21Dist, maxBar: 12 },
                  { label: 'EMA 200', value: selectedItem.ema200, dist: selectedItem.ema200Dist, maxBar: 25 }
                ].map(ema => {
                  const hasData = typeof ema.dist === 'number' && Number.isFinite(ema.dist) && ema.value > 0;
                  const toneColor = !hasData
                    ? '#64748b'
                    : Math.abs(ema.dist) < 1
                      ? '#fbbf24'
                      : ema.dist >= 0
                        ? '#34d399'
                        : '#f87171';
                  const pctWidth = hasData ? Math.min(50, (Math.abs(ema.dist) / ema.maxBar) * 50) : 0;
                  return (
                    <EmaCard key={ema.label}>
                      <EmaCardTop>
                        <span>{ema.label}</span>
                        <strong style={{ color: toneColor }}>
                          {hasData ? formatSigned(ema.dist, 2, '%') : '—'}
                        </strong>
                      </EmaCardTop>
                      <EmaPriceRow>
                        {hasData
                          ? `${ema.label}: $${ema.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                          : 'Historial < 200 sesiones'}
                      </EmaPriceRow>
                      <EmaTrack>
                        <EmaCenterMark />
                        {hasData && (
                          <EmaFill
                            $color={toneColor}
                            $positive={ema.dist >= 0}
                            $width={pctWidth}
                          />
                        )}
                      </EmaTrack>
                    </EmaCard>
                  );
                })}
              </EmaGrid>
            </EmaSection>

            <MetricsGrid>
              <MetricBox>
                <span>Fuerza Rel. vs SPY</span>
                <strong style={{ color: selectedItem.x >= 0 ? '#34d399' : '#f87171' }}>
                  {formatSigned(selectedItem.x, 2)}
                </strong>
                <small>{formatSigned(selectedItem.rawRs, 2, '%')} vs SPY</small>
              </MetricBox>
              <MetricBox>
                <span>Momentum RS</span>
                <strong style={{ color: selectedItem.y >= 0 ? '#60a5fa' : '#fbbf24' }}>
                  {formatSigned(selectedItem.y, 2)}
                </strong>
                <small>{selectedItem.y >= 0 ? 'Acelerando ▲' : 'Frenando ▼'}</small>
              </MetricBox>
              <MetricBox>
                <span>Diario</span>
                <strong style={{ color: (selectedItem.dailyPerf || 0) >= 0 ? '#34d399' : '#f87171' }}>
                  {formatSigned(selectedItem.dailyPerf, 2, '%')}
                </strong>
                <small>Última sesión</small>
              </MetricBox>
              <MetricBox>
                <span>Semanal</span>
                <strong style={{ color: (selectedItem.weeklyPerf || 0) >= 0 ? '#34d399' : '#f87171' }}>
                  {formatSigned(selectedItem.weeklyPerf, 2, '%')}
                </strong>
                <small>Últimos 5 días</small>
              </MetricBox>
              <MetricBox>
                <span>Mensual</span>
                <strong style={{ color: (selectedItem.monthlyPerf || 0) >= 0 ? '#34d399' : '#f87171' }}>
                  {formatSigned(selectedItem.monthlyPerf, 2, '%')}
                </strong>
                <small>21 sesiones</small>
              </MetricBox>
              <MetricBox>
                <span>Estela</span>
                <strong style={{ color: '#e2e8f0', fontSize: '0.78rem' }}>
                  {selectedItem.pts[0]?.date}
                </strong>
                <small>→ {selectedItem.pts[selectedItem.pts.length - 1]?.date}</small>
              </MetricBox>
            </MetricsGrid>

            {(EXEMPLAR_TICKERS[selectedItem.ticker] || []).length > 0 && (
              <ExemplarsSection>
                <ExemplarsTitle>Acciones / tickers ejemplares del índice</ExemplarsTitle>
                <ExemplarList>
                  {EXEMPLAR_TICKERS[selectedItem.ticker].map(sym => (
                    <ExemplarLink
                      key={sym}
                      href={getGoChartingUrl(sym)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`Ver ${sym} en GoCharting`}
                    >
                      <span>{sym}</span>
                      <ExternalLink size={11} />
                    </ExemplarLink>
                  ))}
                </ExemplarList>
              </ExemplarsSection>
            )}

            <ModalActions>
              <ChartCtaLink
                href={getGoChartingUrl(selectedItem.ticker)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <LineChart size={16} />
                Ver gráfico en GoCharting
                <ExternalLink size={14} />
              </ChartCtaLink>
              <SecondaryBtn onClick={() => setSelectedId(null)}>Cerrar</SecondaryBtn>
            </ModalActions>
          </DetailModal>
        </ModalOverlay>
      )}

      {/* Resumen interactivo de los 4 cuadrantes */}
      {projected.length > 0 && (
        <QuadrantSummaryGrid>
          {['improving', 'leading', 'lagging', 'weakening'].map(qKey => {
            const q = QUADRANTS[qKey];
            const qItems = projected.filter(p => p.quadrant === qKey);
            return (
              <QuadrantBox key={qKey} $border={q.border} $bg={q.bg}>
                <QuadrantBoxHeader>
                  <QuadrantBoxTitle $color={q.color}>{q.label}</QuadrantBoxTitle>
                  <QuadrantCount $color={q.color}>{qItems.length}</QuadrantCount>
                </QuadrantBoxHeader>
                <QuadrantDesc>{q.shortDesc}</QuadrantDesc>
                <ChipList>
                  {qItems.length === 0 ? (
                    <EmptyTag>Sin {entityLabel}</EmptyTag>
                  ) : (
                    qItems.map(it => (
                      <SectorChip
                        key={it.id}
                        $color={q.color}
                        $active={activeHighlightId === it.id}
                        onMouseEnter={() => {
                          setSelectedQuadrant('all');
                          setHoveredId(it.id);
                        }}
                        onMouseLeave={() => setHoveredId(null)}
                        onClick={() => setSelectedId(it.id)}
                        title={`Click para ver detalle de ${it.name} (${it.ticker})`}
                      >
                        <DotIndicator $color={q.color} />
                        <strong>{it.ticker.replace('-USD', '')}</strong>
                        <span>{it.name}</span>
                      </SectorChip>
                    ))
                  )}
                </ChipList>
              </QuadrantBox>
            );
          })}
        </QuadrantSummaryGrid>
      )}
    </Wrapper>
  );
};

// ─── Estilos ─────────────────────────────────────────────────────────────────

const fadeIn = keyframes`
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
`;

const Wrapper = styled.section`
  margin-bottom: 2.25rem;
  background: linear-gradient(180deg, rgba(15, 23, 42, 0.92) 0%, rgba(10, 16, 30, 0.96) 100%);
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 16px;
  padding: 1.5rem 1.75rem 1.75rem;
  box-shadow: 0 20px 50px rgba(2, 6, 23, 0.45);
  animation: ${fadeIn} 0.35s ease-out;

  @media (max-width: 768px) {
    padding: 1rem;
  }
`;

const HeaderBar = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1.25rem;
  flex-wrap: wrap;
  margin-bottom: 1.25rem;
`;

const TitleBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
`;

const CardTitle = styled.h2`
  font-family: 'Unbounded', sans-serif;
  font-size: 1.15rem;
  font-weight: 600;
  color: #f8fafc;
  margin: 0;
`;

const BenchmarkBadge = styled.span`
  font-family: monospace;
  font-size: 0.7rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: #94a3b8;
  background: rgba(148, 163, 184, 0.1);
  border: 1px solid rgba(148, 163, 184, 0.2);
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
`;

const CardSubtitle = styled.p`
  margin: 0;
  color: #94a3b8;
  font-size: 0.86rem;
  max-width: 720px;
`;

const ControlsGroup = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 0.6rem;

  @media (max-width: 900px) {
    align-items: flex-start;
  }
`;

const ControlPillGroup = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  background: rgba(2, 6, 23, 0.55);
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 8px;
  padding: 0.2rem 0.25rem 0.2rem 0.6rem;
`;

const ControlLabel = styled.span`
  font-size: 0.75rem;
  color: #64748b;
  margin-right: 0.25rem;
`;

const SmallPill = styled.button`
  border: none;
  background: ${p => p.$active ? 'rgba(59, 130, 246, 0.22)' : 'transparent'};
  color: ${p => p.$active ? '#60a5fa' : '#94a3b8'};
  font-size: 0.75rem;
  font-weight: 600;
  padding: 0.28rem 0.65rem;
  border-radius: 6px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    color: #f8fafc;
  }
`;

const FilterRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
`;

const FilterChip = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  background: ${p => p.$active ? 'rgba(30, 41, 59, 0.95)' : 'rgba(15, 23, 42, 0.55)'};
  color: ${p => p.$active ? '#f8fafc' : '#94a3b8'};
  border: 1px solid ${p => p.$active ? p.$accent : 'rgba(148, 163, 184, 0.14)'};
  border-radius: 999px;
  padding: 0.28rem 0.7rem;
  font-size: 0.76rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;

  span {
    font-family: monospace;
    font-size: 0.72rem;
    opacity: 0.75;
  }

  &:hover {
    border-color: ${p => p.$accent};
    color: #f8fafc;
  }
`;

const DotIndicator = styled.span`
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: ${p => p.$color};
  box-shadow: 0 0 8px ${p => p.$color};
  display: inline-block;
  flex-shrink: 0;
`;

const CanvasFrame = styled.div`
  position: relative;
  width: 100%;
  border-radius: 12px;
  overflow: hidden;
  background: #050911;
  border: 1px solid rgba(148, 163, 184, 0.12);
`;

const StyledSvg = styled.svg`
  display: block;
  width: 100%;
  height: auto;
  user-select: none;
`;

const EmptyChart = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.6rem;
  min-height: 220px;
  border-radius: 12px;
  background: rgba(7, 11, 20, 0.8);
  border: 1px dashed rgba(148, 163, 184, 0.18);
  color: #94a3b8;
  font-size: 0.9rem;
  padding: 1.5rem;
`;

const ModalOverlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: 10000;
  background: rgba(2, 6, 23, 0.72);
  backdrop-filter: blur(5px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  animation: ${fadeIn} 0.18s ease-out;
`;

const DetailModal = styled.div`
  width: 100%;
  max-width: 470px;
  background: linear-gradient(180deg, #111b2e 0%, #0b1220 100%);
  border: 1px solid ${p => p.$borderColor || 'rgba(148, 163, 184, 0.25)'};
  border-radius: 16px;
  padding: 1.35rem 1.45rem;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
`;

const ModalHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.75rem;
`;

const ModalTitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
`;

const ModalTicker = styled.h3`
  margin: 0;
  font-family: 'Unbounded', monospace;
  font-size: 1.3rem;
  font-weight: 700;
  color: #ffffff;
`;

const ModalPrice = styled.span`
  font-family: monospace;
  font-size: 0.95rem;
  font-weight: 700;
  color: #cbd5e1;
  background: rgba(148, 163, 184, 0.1);
  border: 1px solid rgba(148, 163, 184, 0.18);
  padding: 0.16rem 0.5rem;
  border-radius: 6px;
`;

const EmaSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
`;

const SectionSmallTitle = styled.div`
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #94a3b8;
`;

const EmaGrid = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.65rem;
`;

const EmaCard = styled.div`
  background: rgba(2, 6, 23, 0.56);
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 10px;
  padding: 0.65rem 0.8rem;
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
`;

const EmaCardTop = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: baseline;

  span {
    font-family: monospace;
    font-size: 0.74rem;
    font-weight: 700;
    color: #94a3b8;
  }

  strong {
    font-family: monospace;
    font-size: 1rem;
    font-weight: 800;
  }
`;

const EmaPriceRow = styled.div`
  font-family: monospace;
  font-size: 0.72rem;
  color: #64748b;
`;

const EmaTrack = styled.div`
  position: relative;
  height: 5px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.12);
  margin-top: 0.15rem;
  overflow: hidden;
`;

const EmaCenterMark = styled.div`
  position: absolute;
  left: 50%;
  top: 0;
  bottom: 0;
  width: 1px;
  background: rgba(226, 232, 240, 0.4);
`;

const EmaFill = styled.div`
  position: absolute;
  top: 0;
  bottom: 0;
  left: ${p => p.$positive ? '50%' : `${50 - p.$width}%`};
  width: ${p => `${p.$width}%`};
  background: ${p => p.$color};
  border-radius: 999px;
`;

const ModalSubtitle = styled.p`
  margin: 0.3rem 0 0;
  font-size: 0.84rem;
  color: #94a3b8;
`;

const ModalCloseBtn = styled.button`
  background: rgba(148, 163, 184, 0.08);
  border: 1px solid rgba(148, 163, 184, 0.16);
  color: #94a3b8;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.15s ease;
  flex-shrink: 0;

  &:hover {
    color: #ffffff;
    background: rgba(148, 163, 184, 0.18);
  }
`;

const QuadrantPill = styled.span`
  font-family: monospace;
  font-size: 0.68rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: ${p => p.$color};
  background: ${p => p.$bg};
  border: 1px solid ${p => p.$border};
  padding: 0.22rem 0.55rem;
  border-radius: 6px;
  white-space: nowrap;
`;

const MetricsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.6rem;

  @media (max-width: 480px) {
    grid-template-columns: repeat(2, 1fr);
  }
`;

const MetricBox = styled.div`
  background: rgba(2, 6, 23, 0.48);
  border: 1px solid rgba(148, 163, 184, 0.12);
  border-radius: 10px;
  padding: 0.65rem 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.18rem;

  span {
    font-size: 0.66rem;
    color: #64748b;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  strong {
    font-family: monospace;
    font-size: 0.98rem;
    font-weight: 700;
  }

  small {
    font-family: monospace;
    font-size: 0.68rem;
    color: #94a3b8;
  }
`;

const ExemplarsSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding-top: 0.2rem;
`;

const ExemplarsTitle = styled.div`
  font-size: 0.74rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #94a3b8;
`;

const ExemplarList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
`;

const ExemplarLink = styled.a`
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.34rem 0.65rem;
  border-radius: 8px;
  background: rgba(30, 41, 59, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.18);
  color: #e2e8f0;
  font-family: monospace;
  font-size: 0.8rem;
  font-weight: 700;
  text-decoration: none;
  transition: all 0.15s ease;

  svg {
    opacity: 0.6;
  }

  &:hover {
    border-color: #38bdf8;
    color: #ffffff;
    background: rgba(56, 189, 248, 0.16);
    transform: translateY(-1px);
    svg { opacity: 1; }
  }
`;

const ModalActions = styled.div`
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding-top: 0.35rem;
  border-top: 1px solid rgba(148, 163, 184, 0.12);
`;

const ChartCtaLink = styled.a`
  flex: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  background: linear-gradient(135deg, #2563eb, #0ea5e9);
  color: #ffffff;
  font-weight: 700;
  font-size: 0.9rem;
  text-decoration: none;
  padding: 0.72rem 1rem;
  border-radius: 10px;
  transition: all 0.18s ease;

  &:hover {
    transform: translateY(-1px);
    box-shadow: 0 8px 22px rgba(14, 165, 233, 0.35);
  }
`;

const SecondaryBtn = styled.button`
  background: rgba(148, 163, 184, 0.08);
  border: 1px solid rgba(148, 163, 184, 0.2);
  color: #cbd5e1;
  font-weight: 600;
  font-size: 0.86rem;
  padding: 0.72rem 1rem;
  border-radius: 10px;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: rgba(148, 163, 184, 0.16);
    color: #ffffff;
  }
`;

const QuadrantSummaryGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.9rem;
  margin-top: 1.15rem;

  @media (max-width: 1100px) {
    grid-template-columns: repeat(2, 1fr);
  }

  @media (max-width: 600px) {
    grid-template-columns: 1fr;
  }
`;

const QuadrantBox = styled.div`
  background: linear-gradient(160deg, ${p => p.$bg} 0%, rgba(10, 15, 28, 0.65) 100%);
  border: 1px solid ${p => p.$border};
  border-radius: 12px;
  padding: 0.85rem 0.95rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
`;

const QuadrantBoxHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const QuadrantBoxTitle = styled.span`
  font-family: monospace;
  font-size: 0.78rem;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: ${p => p.$color};
`;

const QuadrantCount = styled.span`
  font-family: monospace;
  font-size: 0.75rem;
  font-weight: 700;
  color: ${p => p.$color};
  background: rgba(2, 6, 23, 0.45);
  padding: 0.1rem 0.45rem;
  border-radius: 999px;
`;

const QuadrantDesc = styled.span`
  font-size: 0.74rem;
  color: #94a3b8;
`;

const ChipList = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  margin-top: 0.2rem;
`;

const SectorChip = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  background: ${p => p.$active ? 'rgba(30, 41, 59, 0.95)' : 'rgba(2, 6, 23, 0.45)'};
  border: 1px solid ${p => p.$active ? p.$color : 'rgba(148, 163, 184, 0.16)'};
  border-radius: 7px;
  padding: 0.26rem 0.52rem;
  cursor: pointer;
  transition: all 0.15s ease;

  strong {
    font-family: monospace;
    font-size: 0.75rem;
    color: #f8fafc;
  }

  span {
    font-size: 0.72rem;
    color: #94a3b8;
    max-width: 115px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  &:hover {
    border-color: ${p => p.$color};
    transform: translateY(-1px);
  }
`;

const EmptyTag = styled.span`
  font-size: 0.75rem;
  color: #475569;
  font-style: italic;
`;

export default SectorRotationChart;
