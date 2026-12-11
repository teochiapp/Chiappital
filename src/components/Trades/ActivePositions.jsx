// components/Trades/ActivePositions.jsx - Posiciones activas con estética moderna, logos y animaciones
import React, { useState, useEffect, useMemo } from 'react';
import styled, { keyframes } from 'styled-components';
import { motion, LayoutGroup } from 'framer-motion';
import {
  AlertTriangle,
  TrendingUp,
  TrendingDown,
  Minus,
  Hand,
  Target,
  Edit2,
  Briefcase,
  FolderOpen,
  RefreshCw,
  Activity,
  PlusCircle,
  XCircle,
  LineChart,
  ArrowUpDown,
  Plus,
  Check,
} from 'lucide-react';
import CloseTradeModal from './CloseTradeModal';
import EditTradeModal from './EditTradeModal';
import AddCapitalModal from './AddCapitalModal';
import QuickTakeProfitModal from './QuickTakeProfitModal';
import TickerLogo, { getTickerPalette } from './TickerLogo';
import { useRealTimePrices } from '../../hooks/useRealTimePrices';
import companyLogoService from '../../services/companyLogoService';
import { readInstruments } from '../../services/marketReadService';
import priceService from '../../services/priceService';
import { colors } from '../../styles/colors';

const SORT_OPTIONS = [
  { id: 'pnl', label: 'PnL %' },
  { id: 'daily', label: 'Var. diaria' },
  { id: 'weight', label: '% Cartera' },
  { id: 'alpha', label: 'A–Z' },
];

const getGoChartingUrl = (symbol) => {
  const clean = String(symbol || '').trim().toUpperCase().replace(/\.BA$/i, '');
  return `https://gocharting.com/terminal?ticker=${encodeURIComponent(clean)}`;
};

// ─── Animaciones ─────────────────────────────────────────────────────────────

const spin = keyframes`
  from { transform: rotate(0deg); }
  to   { transform: rotate(360deg); }
`;

const pulseDot = keyframes`
  0%, 100% { opacity: 1; transform: scale(1); }
  50%      { opacity: 0.45; transform: scale(0.85); }
`;

// ─── Estilos ─────────────────────────────────────────────────────────────────

const PositionsContainer = styled.div`
  background: rgba(30, 41, 59, 0.72);
  backdrop-filter: blur(12px);
  border-radius: 16px;
  box-shadow: 0 18px 40px -16px rgba(2, 6, 23, 0.65);
  overflow: hidden;
  border: 1px solid rgba(148, 163, 184, 0.14);
`;

const PositionsHeader = styled.div`
  padding: 1.65rem 1.75rem 1.25rem;
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  flex-wrap: wrap;
  gap: 1rem;

  @media (max-width: 640px) {
    padding: 1.25rem 1rem 1rem;
  }
`;

const HeaderLeft = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
`;

const PositionsTitle = styled.h2`
  font-size: 1.55rem;
  font-weight: 700;
  font-family: 'Unbounded', sans-serif;
  color: white;
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.65rem;
`;

const PositionsSubtitle = styled.p`
  font-size: 0.88rem;
  font-family: 'Unbounded', sans-serif;
  margin: 0;
  color: #94a3b8;
  display: flex;
  align-items: center;
  gap: 0.6rem;
  flex-wrap: wrap;
`;

const HeaderPill = styled.span`
  font-family: monospace;
  font-size: 0.76rem;
  font-weight: 700;
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.12);
  color: #7dd3fc;
  border: 1px solid rgba(56, 189, 248, 0.24);
`;

const SortBar = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.14);
  border-radius: 10px;
  padding: 0.25rem;
  flex-wrap: wrap;
`;

const SortIconWrap = styled.span`
  display: inline-flex;
  align-items: center;
  color: #64748b;
  padding: 0 0.35rem 0 0.45rem;
`;

const SortBtn = styled.button`
  position: relative;
  border: none;
  background: transparent;
  color: ${(p) => (p.$active ? '#ffffff' : '#94a3b8')};
  font-family: 'Unbounded', sans-serif;
  font-size: 0.72rem;
  font-weight: ${(p) => (p.$active ? 600 : 500)};
  padding: 0.4rem 0.7rem;
  border-radius: 7px;
  cursor: pointer;
  z-index: 1;
  transition: color 0.18s ease;

  &:hover {
    color: #ffffff;
  }
`;

const SortPillBg = styled(motion.span)`
  position: absolute;
  inset: 0;
  border-radius: 7px;
  background: rgba(56, 189, 248, 0.2);
  border: 1px solid rgba(56, 189, 248, 0.35);
  z-index: -1;
`;

const PriceUpdateHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.75rem;
  padding: 0.75rem 1.75rem;
  background: rgba(15, 23, 42, 0.42);
  border-top: 1px solid rgba(148, 163, 184, 0.09);
  border-bottom: 1px solid rgba(148, 163, 184, 0.09);
  font-size: 0.78rem;
  color: #94a3b8;
  font-family: 'Unbounded', sans-serif;

  @media (max-width: 640px) {
    padding: 0.75rem 1rem;
  }
`;

const LiveStatus = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
`;

const LiveDot = styled.span`
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: ${(p) => (p.$loading ? '#38bdf8' : '#22c55e')};
  box-shadow: 0 0 10px ${(p) => (p.$loading ? '#38bdf8' : '#22c55e')};
  animation: ${pulseDot} 2s ease-in-out infinite;
  flex-shrink: 0;
`;

const PositionsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(295px, 1fr));
  gap: 1.35rem;
  padding: 1.5rem 1.75rem 1.75rem;

  @media (max-width: 480px) {
    grid-template-columns: 1fr;
    padding: 1rem;
  }
`;

const CardWatermark = styled.img`
  position: absolute;
  right: -14px;
  bottom: 58px;
  width: 118px;
  height: 118px;
  object-fit: contain;
  opacity: 0.055;
  filter: grayscale(15%);
  pointer-events: none;
  user-select: none;
  transform: rotate(-10deg);
  transition: opacity 0.35s ease, transform 0.35s ease;
  z-index: 0;
`;

const CardAmbientGlow = styled.div`
  position: absolute;
  top: -40px;
  right: -40px;
  width: 160px;
  height: 160px;
  border-radius: 50%;
  background: radial-gradient(circle, ${(p) => p.$color}24 0%, transparent 70%);
  pointer-events: none;
  z-index: 0;
  transition: opacity 0.3s ease;
`;

const PositionCard = styled(motion.div)`
  position: relative;
  overflow: hidden;
  background: linear-gradient(165deg, rgba(15, 23, 42, 0.86) 0%, rgba(15, 23, 42, 0.64) 100%);
  border: 1px solid ${(p) => p.$accentBorder};
  border-radius: 14px;
  padding: 1.35rem;
  display: flex;
  flex-direction: column;
  box-shadow: 0 10px 26px -14px rgba(2, 6, 23, 0.75);
  transition: border-color 0.25s ease, box-shadow 0.25s ease, background 0.25s ease;

  &::before {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    right: 0;
    height: 3px;
    background: ${(p) => p.$topBar};
    opacity: 0.9;
  }

  &:hover {
    border-color: ${(p) => p.$hoverBorder};
    box-shadow: 0 18px 34px -14px ${(p) => p.$hoverShadow};
    background: linear-gradient(165deg, rgba(22, 33, 56, 0.92) 0%, rgba(15, 23, 42, 0.76) 100%);

    ${CardWatermark} {
      opacity: 0.11;
      transform: rotate(-4deg) scale(1.07);
    }
  }
`;

const CardInner = styled.div`
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  flex: 1;
`;

const PositionHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  margin-bottom: 1.05rem;
  padding: 0.55rem 0.65rem;
  background: rgba(255, 255, 255, 0.035);
  border-radius: 11px;
  border: 1px solid rgba(255, 255, 255, 0.07);
`;

const SymbolCluster = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  flex: 1;
  min-width: 0;
  gap: 0.2rem;
`;

const SymbolNameRow = styled.div`
  display: flex;
  align-items: center;
  gap: 0.4rem;
`;

const SymbolName = styled.span`
  font-size: 1.25rem;
  font-weight: 700;
  font-family: 'Unbounded', sans-serif;
  color: white;
  letter-spacing: -0.01em;
`;

const ChartLink = styled.a`
  color: #64748b;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0.25rem;
  border-radius: 6px;
  transition: color 0.18s ease, background 0.18s ease, transform 0.18s ease;

  &:hover {
    color: #38bdf8;
    background: rgba(56, 189, 248, 0.14);
    transform: translateY(-1px);
  }
`;

const DirectionTag = styled.span`
  font-family: monospace;
  font-size: 0.63rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  padding: 0.1rem 0.4rem;
  border-radius: 4px;
  background: ${(p) => (p.$isBuy ? 'rgba(34, 197, 94, 0.12)' : 'rgba(244, 63, 94, 0.12)')};
  color: ${(p) => (p.$isBuy ? '#4ade80' : '#fb7185')};
  border: 1px solid ${(p) => (p.$isBuy ? 'rgba(34, 197, 94, 0.24)' : 'rgba(244, 63, 94, 0.24)')};
`;

const TradeTypeContainer = styled.div`
  display: flex;
  align-items: center;
  gap: 0.4rem;
`;

const RefreshButton = styled.button`
  background: rgba(255, 255, 255, 0.05);
  color: #e2e8f0;
  border: 1px solid rgba(148, 163, 184, 0.18);
  padding: 0.48rem 0.85rem;
  border-radius: 8px;
  font-size: 0.76rem;
  cursor: pointer;
  font-family: 'Unbounded', sans-serif;
  transition: all 0.2s ease;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;

  &:hover:not(:disabled) {
    background: rgba(56, 189, 248, 0.14);
    border-color: rgba(56, 189, 248, 0.35);
    color: white;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .animate-spin {
    animation: ${spin} 0.9s linear infinite;
  }
`;

const PositionDetails = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.8rem;
  margin-bottom: 0.85rem;

  @media (max-width: 350px) {
    grid-template-columns: 1fr;
  }
`;

const DetailItem = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
`;

const DetailLabel = styled.span`
  font-size: 0.72rem;
  color: #64748b;
  font-family: 'Unbounded', sans-serif;
  font-weight: 500;
`;

const DetailLabelRow = styled.div`
  display: flex;
  align-items: center;
  gap: 0.4rem;
`;

const QuickEmaSlBtn = styled(motion.button)`
  width: 20px;
  height: 20px;
  padding: 0;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  border: 1px solid
    ${(p) =>
      p.$saved
        ? 'rgba(52, 211, 153, 0.5)'
        : 'rgba(56, 189, 248, 0.35)'};
  background: ${(p) =>
    p.$saved
      ? 'rgba(16, 185, 129, 0.2)'
      : 'rgba(56, 189, 248, 0.12)'};
  color: ${(p) => (p.$saved ? '#4ade80' : '#38bdf8')};
  transition: background 0.18s ease, border-color 0.18s ease, color 0.18s ease;

  &:hover:not(:disabled) {
    background: rgba(56, 189, 248, 0.24);
    border-color: rgba(125, 211, 252, 0.65);
    color: #ffffff;
  }

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .spin {
    animation: ${spin} 0.8s linear infinite;
  }
`;

const DetailValue = styled.span`
  font-size: 0.96rem;
  font-weight: 600;
  font-family: 'Unbounded', sans-serif;
  color: #f1f5f9;
`;

const CurrentPrice = styled.div`
  font-size: 0.96rem;
  font-weight: 700;
  font-family: 'Unbounded', sans-serif;
  color: white;
`;

const UnrealizedPnL = styled.div`
  font-size: 0.96rem;
  font-weight: 700;
  font-family: 'Unbounded', sans-serif;
  color: ${(props) => {
    if (props.$pnl > 0) return '#4ade80';
    if (props.$pnl < 0) return '#f87171';
    return '#94a3b8';
  }};
  display: flex;
  align-items: center;
  gap: 0.25rem;
`;

const PnLIcon = styled.span`
  display: inline-flex;
  align-items: center;
`;

/* ── Barra visual de rango SL / Entrada / Actual / TP ── */
const RangeTrackCard = styled.div`
  margin-top: 0.25rem;
  margin-bottom: 0.75rem;
  padding: 0.55rem 0.7rem;
  border-radius: 9px;
  background: rgba(255, 255, 255, 0.025);
  border: 1px solid rgba(148, 163, 184, 0.1);
`;

const RangeHeader = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-family: monospace;
  font-size: 0.67rem;
  color: #94a3b8;
  margin-bottom: 0.42rem;
`;

const RangeTrack = styled.div`
  position: relative;
  height: 6px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(248, 113, 113, 0.32) 0%, rgba(148, 163, 184, 0.22) 45%, rgba(74, 222, 128, 0.38) 100%);
`;

const EntryTick = styled.span`
  position: absolute;
  top: -3px;
  width: 2px;
  height: 12px;
  background: rgba(226, 232, 240, 0.75);
  border-radius: 2px;
  transform: translateX(-50%);
`;

const CurrentDot = styled(motion.span)`
  position: absolute;
  top: 50%;
  width: 11px;
  height: 11px;
  border-radius: 50%;
  background: ${(p) => (p.$positive ? '#4ade80' : '#f87171')};
  border: 2px solid #0f172a;
  box-shadow: 0 0 10px ${(p) => (p.$positive ? 'rgba(74, 222, 128, 0.85)' : 'rgba(248, 113, 113, 0.85)')};
  transform: translate(-50%, -50%);
`;

/* ── EMA 21 Badge ── */
const EmaBadgeWrapper = styled.div`
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.55rem 0.75rem;
  border-radius: 9px;
  background: ${(props) => {
    if (props.$loading || props.$value === null) return 'rgba(255, 255, 255, 0.035)';
    return props.$value >= 0 ? 'rgba(74, 222, 128, 0.08)' : 'rgba(248, 113, 113, 0.08)';
  }};
  border: 1px solid ${(props) => {
    if (props.$loading || props.$value === null) return 'rgba(255, 255, 255, 0.09)';
    return props.$value >= 0 ? 'rgba(74, 222, 128, 0.22)' : 'rgba(248, 113, 113, 0.22)';
  }};
`;

const EmaSpinner = styled.div`
  width: 14px;
  height: 14px;
  border: 2px solid rgba(255, 255, 255, 0.15);
  border-top-color: #94a3b8;
  border-radius: 50%;
  animation: ${spin} 0.8s linear infinite;
  flex-shrink: 0;
`;

const EmaLabel = styled.span`
  font-family: 'Unbounded', sans-serif;
  font-size: 0.7rem;
  color: #94a3b8;
  font-weight: 500;
  white-space: nowrap;
`;

const EmaValue = styled.span`
  font-family: 'Unbounded', sans-serif;
  font-size: 0.84rem;
  font-weight: 700;
  margin-left: auto;
  color: ${(props) => {
    if (props.$value === null) return '#64748b';
    if (Math.abs(props.$value) < 1) return '#fbbf24';
    return props.$value >= 0 ? '#4ade80' : '#f87171';
  }};
`;

/* ── Recomendación ── */
const RecommendationLabel = styled.div`
  font-family: 'Unbounded', sans-serif;
  font-size: 0.7rem;
  color: #94a3b8;
  font-weight: 500;
  margin-top: 0.2rem;
  margin-bottom: 0.3rem;
  display: flex;
  align-items: center;
`;

const RecommendationContainer = styled.div`
  padding: 0.65rem 0.75rem;
  border-radius: 9px;
  border: 1px solid ${(props) => props.$borderColor};
  background: ${(props) => props.$bgColor};
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.65rem;
`;

const RecommendationText = styled.span`
  font-family: 'Unbounded', sans-serif;
  font-weight: 600;
  font-size: 0.82rem;
  color: ${(props) => props.$color};
`;

/* ── Footer + Micro-barra de peso en cartera ── */
const PositionFooter = styled.div`
  margin-top: auto;
  border-top: 1px solid rgba(148, 163, 184, 0.1);
  padding-top: 0.8rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
`;

const FooterTopRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
`;

const PortfolioPercentage = styled.div`
  font-size: 0.82rem;
  color: #cbd5e1;
  font-weight: 600;
  font-family: 'Unbounded', sans-serif;
`;

const DaysOpen = styled.div`
  font-size: 0.78rem;
  color: #64748b;
  font-family: 'Unbounded', sans-serif;
`;

const WeightBarTrack = styled.div`
  width: 100%;
  height: 5px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.12);
  overflow: hidden;
`;

const WeightBarFill = styled(motion.div)`
  height: 100%;
  border-radius: 999px;
  transform-origin: left center;
  background: linear-gradient(90deg, ${(p) => p.$c1}, ${(p) => p.$c2});
`;

/* ── Botones de acción ── */
const CloseButtonContainer = styled.div`
  display: flex;
  flex-wrap: wrap;
  margin-top: 0.95rem;
  padding-top: 0.85rem;
  border-top: 1px solid rgba(148, 163, 184, 0.1);
  gap: 0.5rem;

  @media (max-width: 350px) {
    flex-direction: column;
  }
`;

const CloseButton = styled(motion.button)`
  flex: 1;
  min-width: 40%;
  padding: 0.65rem 0.75rem;
  border: none;
  border-radius: 9px;
  font-size: 0.8rem;
  font-weight: 600;
  font-family: 'Unbounded', sans-serif;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;

  &.danger {
    background: rgba(239, 68, 68, 0.1);
    color: #f87171;
    border: 1px solid rgba(239, 68, 68, 0.22);
    flex-basis: 100%;

    &:hover {
      background: rgba(239, 68, 68, 0.2);
      border-color: rgba(248, 113, 113, 0.45);
    }
  }

  &.secondary {
    background: rgba(255, 255, 255, 0.045);
    color: #e2e8f0;
    border: 1px solid rgba(148, 163, 184, 0.15);

    &:hover {
      background: rgba(255, 255, 255, 0.1);
      border-color: rgba(148, 163, 184, 0.3);
      color: white;
    }
  }
`;

const EmptyState = styled.div`
  text-align: center;
  padding: 3rem;
  color: #94a3b8;
  font-family: 'Unbounded', sans-serif;
`;

const EmptyIcon = styled.div`
  display: flex;
  justify-content: center;
  margin-bottom: 1rem;
  color: rgba(255, 255, 255, 0.12);
`;

const EmptyTitle = styled.h3`
  font-size: 1.4rem;
  font-weight: 600;
  color: white;
  margin: 0 0 0.5rem 0;
`;

const EmptyText = styled.p`
  font-size: 0.95rem;
  margin: 0;
`;

// ─── Helper para obtener atributos de trade ──────────────────────────────────

const getTradeAttr = (trade, attr) => {
  if (!trade) return null;
  return trade.attributes ? trade.attributes[attr] : trade[attr];
};

// ─── Componente principal ────────────────────────────────────────────────────

const ActivePositions = ({ openTrades, loading, error, onCloseTrade, onUpdateTrade }) => {
  const [selectedTrade, setSelectedTrade] = useState(null);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showAddCapitalModal, setShowAddCapitalModal] = useState(false);
  const [tpModalTrade, setTpModalTrade] = useState(null);
  const [companyLogos, setCompanyLogos] = useState(new Map());
  const [references, setReferences] = useState({});
  const [sortBy, setSortBy] = useState('pnl');
  const [savingEmaSlId, setSavingEmaSlId] = useState(null);
  const [savedEmaSlId, setSavedEmaSlId] = useState(null);

  const {
    symbols,
    loading: pricesLoading,
    error: pricesError,
    lastUpdate,
    getPrice,
    getUnrealizedPnL,
    getDailyVariation,
    refreshPrices,
    refreshSinglePrice,
  } = useRealTimePrices(openTrades || []);

  const symbolKey = [...symbols].sort().join(',');

  useEffect(() => {
    if (!symbolKey) return;
    let active = true;
    const tickers = symbolKey.split(',');
    let timer;
    async function loadReferences() {
      let retryIn = 60000;
      try {
        const rows = await readInstruments(tickers, 60 * 60 * 1000);
        if (tickers.every((symbol) => rows[symbol]?.ema21)) retryIn = 60 * 60 * 1000;
        if (active) setReferences(rows);
      } catch {
        if (active) setReferences(Object.fromEntries(tickers.map((symbol) => [symbol, null])));
      }
      if (active) timer = setTimeout(loadReferences, retryIn);
    }
    loadReferences();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [symbolKey]);

  // Cargar logos en paralelo para aparición instantánea
  useEffect(() => {
    if (!openTrades || openTrades.length === 0) return;
    let active = true;
    const uniqueSymbols = [
      ...new Set(openTrades.map((t) => getTradeAttr(t, 'symbol')).filter(Boolean)),
    ];

    Promise.all(
      uniqueSymbols.map(async (sym) => {
        try {
          const url = await companyLogoService.getCompanyLogo(sym);
          return [sym, url];
        } catch {
          return [sym, null];
        }
      })
    ).then((entries) => {
      if (!active) return;
      setCompanyLogos((prev) => {
        const next = new Map(prev);
        for (const [sym, url] of entries) {
          next.set(sym, url);
        }
        return next;
      });
    });

    return () => {
      active = false;
    };
  }, [symbolKey]);

  const getRecommendation = (trade) => {
    const currentPrice = getPrice(getTradeAttr(trade, 'symbol'));
    const stopLoss = parseFloat(getTradeAttr(trade, 'stop_loss'));
    const takeProfit = parseFloat(getTradeAttr(trade, 'take_profit'));

    if (!currentPrice || (!stopLoss && !takeProfit)) return null;

    if (stopLoss && currentPrice < stopLoss) {
      return {
        text: 'Efectuar Stop Loss',
        icon: <AlertTriangle size={15} />,
        color: '#f87171',
        bgColor: 'rgba(239, 68, 68, 0.1)',
        borderColor: 'rgba(239, 68, 68, 0.28)',
      };
    }

    if (takeProfit && currentPrice >= takeProfit) {
      return {
        text: 'Tomar Ganancias',
        icon: <TrendingUp size={15} />,
        color: '#4ade80',
        bgColor: 'rgba(34, 197, 94, 0.1)',
        borderColor: 'rgba(34, 197, 94, 0.28)',
      };
    }

    if (
      (stopLoss && takeProfit && currentPrice >= stopLoss && currentPrice < takeProfit) ||
      (stopLoss && !takeProfit && currentPrice >= stopLoss) ||
      (!stopLoss && takeProfit && currentPrice < takeProfit)
    ) {
      return {
        text: 'Holdear',
        icon: <Hand size={15} />,
        color: '#fbbf24',
        bgColor: 'rgba(245, 158, 11, 0.1)',
        borderColor: 'rgba(245, 158, 11, 0.26)',
      };
    }

    return null;
  };

  const handleCloseTrade = (trade) => {
    setSelectedTrade(trade);
    setShowCloseModal(true);
  };
  const handleEditTrade = (trade) => {
    setSelectedTrade(trade);
    setShowEditModal(true);
  };
  const handleAddCapital = (trade) => {
    setSelectedTrade(trade);
    setShowAddCapitalModal(true);
  };
  const handleCloseModal = () => {
    setShowCloseModal(false);
    setSelectedTrade(null);
  };
  const handleCloseEditModal = () => {
    setShowEditModal(false);
    setSelectedTrade(null);
  };
  const handleCloseAddCapitalModal = () => {
    setShowAddCapitalModal(false);
    setSelectedTrade(null);
  };

  const handleTradeClosed = async (tradeId, exitPrice, result, notes, partialData) => {
    await onCloseTrade(tradeId, exitPrice, result, notes, partialData);
    handleCloseModal();
  };

  const handleTradeUpdated = async (tradeId, updateData) => {
    await onUpdateTrade(tradeId, updateData);
    handleCloseEditModal();
  };

  const handleSaveQuickTakeProfit = async (tradeId, takeProfitValue) => {
    await onUpdateTrade(tradeId, { take_profit: takeProfitValue });
  };

  const handleSetStopLossToEma21 = async (trade, ema21Value, isBond = false) => {
    const numericEma = Number(ema21Value);
    if (!Number.isFinite(numericEma) || numericEma <= 0 || savingEmaSlId === trade.id) return;
    const rounded = Number(numericEma.toFixed(isBond ? 4 : 2));
    setSavingEmaSlId(trade.id);
    try {
      await onUpdateTrade(trade.id, { stop_loss: rounded });
      setSavedEmaSlId(trade.id);
      setTimeout(() => {
        setSavedEmaSlId((curr) => (curr === trade.id ? null : curr));
      }, 1600);
    } catch (err) {
      console.error('Error fijando Stop Loss en EMA 21:', err);
    } finally {
      setSavingEmaSlId((curr) => (curr === trade.id ? null : curr));
    }
  };

  const calculateDaysOpen = (createdAt) => {
    const now = new Date();
    const created = new Date(createdAt);
    const diffTime = Math.abs(now - created);
    return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  };

  const formatCurrency = (amount, bond = false) => {
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: bond ? 6 : 2,
    }).format(amount);
  };

  const handleManualRefresh = async () => {
    const tickers = symbolKey ? symbolKey.split(',') : [];
    const tasks = [refreshPrices()];
    if (tickers.length > 0) {
      tasks.push(
        readInstruments(tickers, 0)
          .then((rows) => setReferences(rows))
          .catch(() => {})
      );
    }
    await Promise.allSettled(tasks);
  };

  const { sortedTrades, totalAllocatedPct, maxWeightPct } = useMemo(() => {
    const list = [...(openTrades || [])];
    const totalPct = list.reduce(
      (sum, t) => sum + (parseFloat(getTradeAttr(t, 'portfolio_percentage')) || 0),
      0
    );
    const maxPct = Math.max(
      1,
      ...list.map((t) => parseFloat(getTradeAttr(t, 'portfolio_percentage')) || 0)
    );

    list.sort((a, b) => {
      if (sortBy === 'alpha') {
        const sA = String(getTradeAttr(a, 'symbol') || '').toUpperCase();
        const sB = String(getTradeAttr(b, 'symbol') || '').toUpperCase();
        return sA.localeCompare(sB);
      }
      if (sortBy === 'weight') {
        const wA = parseFloat(getTradeAttr(a, 'portfolio_percentage')) || 0;
        const wB = parseFloat(getTradeAttr(b, 'portfolio_percentage')) || 0;
        return wB - wA;
      }
      if (sortBy === 'daily') {
        const dA = getDailyVariation(getTradeAttr(a, 'symbol'));
        const dB = getDailyVariation(getTradeAttr(b, 'symbol'));
        if (dA == null && dB == null) return 0;
        if (dA == null) return 1;
        if (dB == null) return -1;
        return dB - dA;
      }
      // Default: PnL %
      const pnlA = getUnrealizedPnL(a);
      const pnlB = getUnrealizedPnL(b);
      if (pnlA === null && pnlB === null) return 0;
      if (pnlA === null) return 1;
      if (pnlB === null) return -1;
      return pnlB - pnlA;
    });

    return { sortedTrades: list, totalAllocatedPct: totalPct, maxWeightPct: maxPct };
  }, [openTrades, sortBy, getUnrealizedPnL, getDailyVariation]);

  if (loading) {
    return (
      <PositionsContainer>
        <PositionsHeader>
          <HeaderLeft>
            <PositionsTitle>
              <Briefcase size={22} />
              Posiciones Activas
            </PositionsTitle>
            <PositionsSubtitle>Cargando posiciones...</PositionsSubtitle>
          </HeaderLeft>
        </PositionsHeader>
        <EmptyState>
          <EmptyIcon>
            <FolderOpen size={64} strokeWidth={1} />
          </EmptyIcon>
          <EmptyTitle>Cargando...</EmptyTitle>
          <EmptyText>Por favor espera mientras cargamos tus posiciones</EmptyText>
        </EmptyState>
      </PositionsContainer>
    );
  }

  if (error) {
    return (
      <PositionsContainer>
        <PositionsHeader>
          <HeaderLeft>
            <PositionsTitle>
              <Briefcase size={22} />
              Posiciones Activas
            </PositionsTitle>
            <PositionsSubtitle>Error al cargar</PositionsSubtitle>
          </HeaderLeft>
        </PositionsHeader>
        <EmptyState>
          <EmptyIcon>
            <AlertTriangle size={64} strokeWidth={1} />
          </EmptyIcon>
          <EmptyTitle>Error</EmptyTitle>
          <EmptyText>{error}</EmptyText>
        </EmptyState>
      </PositionsContainer>
    );
  }

  if (openTrades.length === 0) {
    return (
      <PositionsContainer>
        <PositionsHeader>
          <HeaderLeft>
            <PositionsTitle>
              <Briefcase size={22} />
              Posiciones Activas
            </PositionsTitle>
            <PositionsSubtitle>No hay posiciones abiertas</PositionsSubtitle>
          </HeaderLeft>
        </PositionsHeader>
        <EmptyState>
          <EmptyIcon>
            <FolderOpen size={64} strokeWidth={1} />
          </EmptyIcon>
          <EmptyTitle>Sin posiciones activas</EmptyTitle>
          <EmptyText>Registra un nuevo trade para verlo aquí</EmptyText>
        </EmptyState>
      </PositionsContainer>
    );
  }

  return (
    <>
      <PositionsContainer>
        <PositionsHeader>
          <HeaderLeft>
            <PositionsTitle>
              <Briefcase size={22} color="#38bdf8" />
              Posiciones Activas
            </PositionsTitle>
            <PositionsSubtitle>
              <span>{openTrades.length} posición(es) abierta(s)</span>
              {totalAllocatedPct > 0 && (
                <HeaderPill>{totalAllocatedPct.toFixed(1)}% invertido</HeaderPill>
              )}
            </PositionsSubtitle>
          </HeaderLeft>

          <SortBar role="group" aria-label="Ordenar posiciones">
            <SortIconWrap title="Ordenar posiciones">
              <ArrowUpDown size={14} />
            </SortIconWrap>
            {SORT_OPTIONS.map((opt) => (
              <SortBtn
                key={opt.id}
                type="button"
                $active={sortBy === opt.id}
                onClick={() => setSortBy(opt.id)}
              >
                {sortBy === opt.id && (
                  <SortPillBg
                    layoutId="activeSortPill"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                  />
                )}
                {opt.label}
              </SortBtn>
            ))}
          </SortBar>
        </PositionsHeader>

        <PriceUpdateHeader>
          <LiveStatus>
            <LiveDot $loading={pricesLoading} />
            {lastUpdate ? (
              <>
                Última actualización: {lastUpdate.toLocaleDateString()} {lastUpdate.toLocaleTimeString()}
                <span style={{ color: '#64748b', fontSize: '0.72rem' }}>(automática)</span>
              </>
            ) : (
              <>Obteniendo precios en vivo...</>
            )}
            {pricesError && (
              <span style={{ color: colors.status.error }}>⚠️ {pricesError}</span>
            )}
          </LiveStatus>
          <RefreshButton onClick={handleManualRefresh} disabled={pricesLoading}>
            <RefreshCw size={14} className={pricesLoading ? 'animate-spin' : ''} />
            {pricesLoading ? 'Actualizando...' : 'Actualizar Manual'}
          </RefreshButton>
        </PriceUpdateHeader>

        <LayoutGroup>
          <PositionsGrid>
            {sortedTrades.map((trade, index) => {
              const symbol = getTradeAttr(trade, 'symbol');
              const tradeType = getTradeAttr(trade, 'type');
              const entryPrice = parseFloat(getTradeAttr(trade, 'entry_price'));
              const stopLoss = parseFloat(getTradeAttr(trade, 'stop_loss'));
              const takeProfit = parseFloat(getTradeAttr(trade, 'take_profit'));
              const weightPct = parseFloat(getTradeAttr(trade, 'portfolio_percentage')) || 0;
              const currentPrice = getPrice(symbol);
              const quote = priceService.getPriceFromCache(symbol);
              const isBond = Boolean(quote?.isBond);
              const pnl = getUnrealizedPnL(trade);
              const variation = getDailyVariation(symbol);
              const logoUrl = companyLogos.get(symbol);
              const [c1, c2] = getTickerPalette(symbol);

              // Acento cromático dinámico por PnL
              const isPos = pnl !== null && pnl > 0;
              const isNeg = pnl !== null && pnl < 0;
              const topBar = isPos
                ? 'linear-gradient(90deg, #10b981, #34d399)'
                : isNeg
                  ? 'linear-gradient(90deg, #f43f5e, #fb7185)'
                  : `linear-gradient(90deg, ${c1}, ${c2})`;
              const accentBorder = isPos
                ? 'rgba(52, 211, 153, 0.2)'
                : isNeg
                  ? 'rgba(248, 113, 113, 0.2)'
                  : 'rgba(148, 163, 184, 0.14)';
              const hoverBorder = isPos
                ? 'rgba(52, 211, 153, 0.5)'
                : isNeg
                  ? 'rgba(248, 113, 113, 0.5)'
                  : 'rgba(56, 189, 248, 0.45)';
              const hoverShadow = isPos
                ? 'rgba(16, 185, 129, 0.22)'
                : isNeg
                  ? 'rgba(244, 63, 94, 0.22)'
                  : 'rgba(56, 189, 248, 0.22)';

              // Barra visual SL <-> Entrada <-> Actual <-> TP
              const hasTargets =
                currentPrice > 0 &&
                entryPrice > 0 &&
                ((Number.isFinite(stopLoss) && stopLoss > 0) ||
                  (Number.isFinite(takeProfit) && takeProfit > 0));
              let rangeBarData = null;
              if (hasTargets) {
                const lowBound =
                  Number.isFinite(stopLoss) && stopLoss > 0
                    ? Math.min(stopLoss, entryPrice, currentPrice)
                    : Math.min(entryPrice, currentPrice) * 0.94;
                const highBound =
                  Number.isFinite(takeProfit) && takeProfit > 0
                    ? Math.max(takeProfit, entryPrice, currentPrice)
                    : Math.max(entryPrice, currentPrice) * 1.06;
                const span = Math.max(highBound - lowBound, 1e-6);
                const clampPct = (v) => Math.max(2, Math.min(98, ((v - lowBound) / span) * 100));
                rangeBarData = {
                  entryPos: clampPct(entryPrice),
                  currPos: clampPct(currentPrice),
                  hasSL: Number.isFinite(stopLoss) && stopLoss > 0,
                  hasTP: Number.isFinite(takeProfit) && takeProfit > 0,
                };
              }

              const reference = references[symbol?.toUpperCase()];
              const isEmaLoading = reference === undefined;
              const emaValue =
                currentPrice > 0 && reference?.ema21 > 0
                  ? (currentPrice / reference.ema21 - 1) * 100
                  : null;
              const recommendation = getRecommendation(trade);

              return (
                <PositionCard
                  key={trade.id}
                  layout
                  $topBar={topBar}
                  $accentBorder={accentBorder}
                  $hoverBorder={hoverBorder}
                  $hoverShadow={hoverShadow}
                  initial={{ opacity: 0, y: 16, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  whileHover={{ y: -4 }}
                  transition={{
                    layout: { type: 'spring', stiffness: 360, damping: 30 },
                    opacity: { duration: 0.28, delay: Math.min(index * 0.035, 0.35) },
                    y: { duration: 0.28, delay: Math.min(index * 0.035, 0.35) },
                    scale: { duration: 0.28, delay: Math.min(index * 0.035, 0.35) },
                  }}
                >
                  {/* Watermark ambiental del logo */}
                  {logoUrl ? (
                    <CardWatermark src={logoUrl} alt="" aria-hidden="true" loading="lazy" />
                  ) : (
                    <CardAmbientGlow $color={c1} aria-hidden="true" />
                  )}

                  <CardInner>
                    <PositionHeader>
                      <TickerLogo symbol={symbol} logoUrl={logoUrl} size={46} />

                      <SymbolCluster>
                        <SymbolNameRow>
                          <SymbolName>{symbol}</SymbolName>
                          <ChartLink
                            href={getGoChartingUrl(symbol)}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Ver gráfico en GoCharting"
                          >
                            <LineChart size={16} />
                          </ChartLink>
                        </SymbolNameRow>
                        <DirectionTag $isBuy={tradeType === 'buy'}>
                          {tradeType === 'buy' ? 'LONG' : 'SHORT'}
                        </DirectionTag>
                      </SymbolCluster>

                      <TradeTypeContainer>
                        <RefreshButton
                          onClick={() => refreshSinglePrice(symbol)}
                          disabled={pricesLoading}
                          style={{ padding: '0.42rem', minWidth: 'auto' }}
                          title="Recalcular Precio Actual"
                        >
                          <RefreshCw size={15} className={pricesLoading ? 'animate-spin' : ''} />
                        </RefreshButton>
                      </TradeTypeContainer>
                    </PositionHeader>

                    <PositionDetails>
                      <DetailItem>
                        <DetailLabel>Precio Entrada</DetailLabel>
                        <DetailValue>{formatCurrency(entryPrice, isBond)}</DetailValue>
                      </DetailItem>
                      <DetailItem>
                        <DetailLabel>Precio Actual</DetailLabel>
                        <CurrentPrice>
                          {currentPrice === null ? (
                            <span style={{ color: '#95a5a6', fontSize: '0.85rem' }}>No disponible</span>
                          ) : currentPrice ? (
                            formatCurrency(currentPrice, isBond)
                          ) : (
                            'Cargando...'
                          )}
                        </CurrentPrice>
                        {isBond && (
                          <span
                            style={{
                              color: quote.stale ? '#fbbf24' : '#94a3b8',
                              fontSize: '0.62rem',
                            }}
                          >
                            CompararFondos · Rueda {quote.quoteDate || 'sin fecha'}
                            {quote.conversion && ` · USD al MEP ${quote.exchangeRate}`}
                            {quote.stale && ' · Desactualizado'}
                          </span>
                        )}
                      </DetailItem>
                      <DetailItem>
                        <DetailLabel>Var. Diaria</DetailLabel>
                        {variation === null || variation === undefined ? (
                          <span style={{ color: '#64748b', fontSize: '0.85rem' }}>No disponible</span>
                        ) : (
                          <UnrealizedPnL $pnl={variation}>
                            <PnLIcon>
                              {variation > 0 ? (
                                <TrendingUp size={14} />
                              ) : variation < 0 ? (
                                <TrendingDown size={14} />
                              ) : (
                                <Minus size={14} />
                              )}
                            </PnLIcon>
                            {`${variation > 0 ? '+' : ''}${variation.toFixed(2)}%`}
                          </UnrealizedPnL>
                        )}
                      </DetailItem>
                      <DetailItem>
                        <DetailLabel>PnL No Realizado</DetailLabel>
                        <UnrealizedPnL $pnl={pnl}>
                          <PnLIcon>
                            {pnl > 0 ? (
                              <TrendingUp size={14} />
                            ) : pnl < 0 ? (
                              <TrendingDown size={14} />
                            ) : (
                              <Minus size={14} />
                            )}
                          </PnLIcon>
                          {pnl !== null && pnl !== 0 ? (
                            `${pnl > 0 ? '+' : ''}${pnl.toFixed(2)}%`
                          ) : (
                            <span style={{ color: '#64748b', fontSize: '0.85rem' }}>No disponible</span>
                          )}
                        </UnrealizedPnL>
                      </DetailItem>
                      <DetailItem>
                        <DetailLabelRow>
                          <DetailLabel>Stop Loss</DetailLabel>
                          {reference?.ema21 > 0 && (
                            <QuickEmaSlBtn
                              type="button"
                              $saved={savedEmaSlId === trade.id}
                              disabled={savingEmaSlId === trade.id}
                              whileTap={{ scale: 0.9 }}
                              onClick={() => handleSetStopLossToEma21(trade, reference.ema21, isBond)}
                              title={
                                stopLoss
                                  ? `Actualizar Stop Loss a EMA 21 (${formatCurrency(reference.ema21, isBond)})`
                                  : `Fijar Stop Loss en EMA 21 (${formatCurrency(reference.ema21, isBond)})`
                              }
                              aria-label={`Fijar Stop Loss de ${symbol} en EMA 21`}
                            >
                              {savingEmaSlId === trade.id ? (
                                <RefreshCw size={11} className="spin" />
                              ) : savedEmaSlId === trade.id ? (
                                <Check size={12} strokeWidth={2.8} />
                              ) : (
                                <Plus size={13} strokeWidth={2.6} />
                              )}
                            </QuickEmaSlBtn>
                          )}
                        </DetailLabelRow>
                        <DetailValue>
                          {stopLoss ? formatCurrency(stopLoss, isBond) : 'N/A'}
                        </DetailValue>
                      </DetailItem>
                      <DetailItem>
                        <DetailLabelRow>
                          <DetailLabel>Take Profit</DetailLabel>
                          <QuickEmaSlBtn
                            type="button"
                            $saved={Boolean(takeProfit)}
                            whileTap={{ scale: 0.9 }}
                            onClick={() => setTpModalTrade(trade)}
                            title={
                              takeProfit
                                ? `Editar Take Profit (${formatCurrency(takeProfit, isBond)})`
                                : 'Configurar Take Profit rápido'
                            }
                            aria-label={`Configurar Take Profit de ${symbol}`}
                          >
                            <Plus size={13} strokeWidth={2.6} />
                          </QuickEmaSlBtn>
                        </DetailLabelRow>
                        <DetailValue>
                          {takeProfit ? formatCurrency(takeProfit, isBond) : 'N/A'}
                        </DetailValue>
                      </DetailItem>

                      {/* Distancia a EMA 21 */}
                      <EmaBadgeWrapper
                        $value={emaValue}
                        $loading={isEmaLoading}
                        title={
                          reference?.ema21 > 0
                            ? `EMA21 diaria: $${Number(reference.ema21).toFixed(2)}`
                            : undefined
                        }
                      >
                        {isEmaLoading ? (
                          <EmaSpinner />
                        ) : (
                          <Activity
                            size={14}
                            color={
                              emaValue === null
                                ? '#64748b'
                                : emaValue >= 0
                                  ? '#4ade80'
                                  : '#f87171'
                            }
                          />
                        )}
                        <EmaLabel>Dist. EMA 21</EmaLabel>
                        <EmaValue $value={emaValue}>
                          {isEmaLoading
                            ? 'Calculando…'
                            : emaValue !== null
                              ? `${emaValue >= 0 ? '+' : ''}${emaValue.toFixed(2)}%`
                              : '—'}
                        </EmaValue>
                      </EmaBadgeWrapper>
                    </PositionDetails>

                    {/* Barra visual de posición SL <-> Entrada <-> Actual <-> TP */}
                    {rangeBarData && (
                      <RangeTrackCard title="Ubicación del precio actual entre Stop Loss, Entrada y Take Profit">
                        <RangeHeader>
                          <span style={{ color: rangeBarData.hasSL ? '#f87171' : '#64748b' }}>
                            {rangeBarData.hasSL ? `SL ${formatCurrency(stopLoss, isBond)}` : 'Min'}
                          </span>
                          <span style={{ color: '#cbd5e1' }}>Entrada</span>
                          <span style={{ color: rangeBarData.hasTP ? '#4ade80' : '#64748b' }}>
                            {rangeBarData.hasTP ? `TP ${formatCurrency(takeProfit, isBond)}` : 'Max'}
                          </span>
                        </RangeHeader>
                        <RangeTrack>
                          <EntryTick style={{ left: `${rangeBarData.entryPos}%` }} />
                          <CurrentDot
                            $positive={isPos || (!isNeg && currentPrice >= entryPrice)}
                            initial={{ left: `${rangeBarData.entryPos}%` }}
                            animate={{ left: `${rangeBarData.currPos}%` }}
                            transition={{ type: 'spring', stiffness: 220, damping: 24 }}
                          />
                        </RangeTrack>
                      </RangeTrackCard>
                    )}

                    {/* Recomendación inteligente */}
                    {recommendation && (
                      <>
                        <RecommendationLabel>
                          <Target size={13} style={{ marginRight: '0.3rem' }} />
                          Recomendación
                        </RecommendationLabel>
                        <RecommendationContainer
                          $bgColor={recommendation.bgColor}
                          $borderColor={recommendation.borderColor}
                        >
                          {recommendation.icon}
                          <RecommendationText $color={recommendation.color}>
                            {recommendation.text}
                          </RecommendationText>
                        </RecommendationContainer>
                      </>
                    )}

                    {/* Footer con barra animada de % cartera */}
                    <PositionFooter>
                      <FooterTopRow>
                        <PortfolioPercentage>
                          {weightPct > 0 ? `${weightPct}% cartera` : 'Sin % cartera'}
                        </PortfolioPercentage>
                        <DaysOpen>{calculateDaysOpen(getTradeAttr(trade, 'createdAt'))} días</DaysOpen>
                      </FooterTopRow>
                      {weightPct > 0 && (
                        <WeightBarTrack>
                          <WeightBarFill
                            $c1={c1}
                            $c2={c2}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: Math.min(1, weightPct / maxWeightPct) }}
                            transition={{ duration: 0.65, ease: 'easeOut', delay: 0.1 }}
                          />
                        </WeightBarTrack>
                      )}
                    </PositionFooter>

                    {/* Botones de acción */}
                    <CloseButtonContainer>
                      {tradeType === 'buy' && (
                        <CloseButton
                          whileTap={{ scale: 0.97 }}
                          className="secondary"
                          onClick={() => handleAddCapital(trade)}
                        >
                          <PlusCircle size={15} />
                          Agregar
                        </CloseButton>
                      )}
                      <CloseButton
                        whileTap={{ scale: 0.97 }}
                        className="secondary"
                        onClick={() => handleEditTrade(trade)}
                      >
                        <Edit2 size={15} />
                        Editar
                      </CloseButton>
                      <CloseButton
                        whileTap={{ scale: 0.97 }}
                        className="danger"
                        onClick={() => handleCloseTrade(trade)}
                      >
                        <XCircle size={15} />
                        Cerrar Posición
                      </CloseButton>
                    </CloseButtonContainer>
                  </CardInner>
                </PositionCard>
              );
            })}
          </PositionsGrid>
        </LayoutGroup>
      </PositionsContainer>

      {showCloseModal && (
        <CloseTradeModal
          isOpen={showCloseModal}
          onClose={handleCloseModal}
          trade={selectedTrade}
          onTradeClosed={handleTradeClosed}
        />
      )}

      {showEditModal && (
        <EditTradeModal
          isOpen={showEditModal}
          onClose={handleCloseEditModal}
          trade={selectedTrade}
          onTradeUpdated={handleTradeUpdated}
        />
      )}

      {showAddCapitalModal && (
        <AddCapitalModal
          isOpen={showAddCapitalModal}
          onClose={handleCloseAddCapitalModal}
          trade={selectedTrade}
          onTradeUpdated={handleTradeUpdated}
        />
      )}

      <QuickTakeProfitModal
        isOpen={Boolean(tpModalTrade)}
        onClose={() => setTpModalTrade(null)}
        trade={tpModalTrade}
        currentPrice={tpModalTrade ? getPrice(getTradeAttr(tpModalTrade, 'symbol')) : null}
        logoUrl={tpModalTrade ? companyLogos.get(getTradeAttr(tpModalTrade, 'symbol')) : null}
        isBond={
          tpModalTrade
            ? Boolean(priceService.getPriceFromCache(getTradeAttr(tpModalTrade, 'symbol'))?.isBond)
            : false
        }
        onSave={handleSaveQuickTakeProfit}
      />
    </>
  );
};

export default ActivePositions;
