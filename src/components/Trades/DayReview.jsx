// components/Trades/DayReview.jsx - Tabla mensual de análisis diario del Portafolio vs QQQ y SPY
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import { motion } from 'framer-motion';
import {
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Clock,
  Lock,
  Check,
  TrendingUp,
  Trophy,
  BarChart3,
  Sparkles,
  Camera,
  Filter,
  AlertCircle,
  Pencil,
  X,
} from 'lucide-react';
import apiService from '../../services/apiService';
import { useAccount } from '../../context/AccountContext';
import { withOpacity } from '../../styles/colors';

const MONTHS_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const WEEKDAYS_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const HIDE_WEEKENDS_KEY = 'chiappital_day_review_hide_weekends';

const formatPct = (val) => {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
  const n = Number(val);
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
};

const formatDateShort = (isoDate) => {
  if (!isoDate) return '';
  const [, m, d] = String(isoDate).split('-');
  return `${d}/${m}`;
};

// ─── Animaciones ─────────────────────────────────────────────────────────────

const spin = keyframes`
  from { transform: rotate(0deg); }
  to   { transform: rotate(360deg); }
`;

const pulse = keyframes`
  0%, 100% { opacity: 1; }
  50%      { opacity: 0.45; }
`;

// ─── Estilos ─────────────────────────────────────────────────────────────────

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
`;

const PageHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 1.25rem;
`;

const HeaderLeft = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
`;

const HeaderTitle = styled.h2`
  font-family: 'Unbounded', sans-serif;
  font-size: 1.55rem;
  font-weight: 700;
  color: white;
  margin: 0;
  display: flex;
  align-items: center;
  gap: 0.6rem;
`;

const HeaderSub = styled.p`
  color: #94a3b8;
  margin: 0;
  font-size: 0.88rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
`;

const AutoBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-family: monospace;
  font-size: 0.72rem;
  font-weight: 700;
  padding: 0.18rem 0.5rem;
  border-radius: 999px;
  background: rgba(56, 189, 248, 0.12);
  color: #7dd3fc;
  border: 1px solid rgba(56, 189, 248, 0.25);
`;

const HeaderControls = styled.div`
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
`;

const ControlBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  padding: 0.5rem 0.85rem;
  border-radius: 10px;
  font-size: 0.78rem;
  font-weight: 600;
  font-family: 'Unbounded', sans-serif;
  cursor: pointer;
  transition: all 0.18s ease;
  background: ${(p) =>
    p.$active
      ? 'rgba(56, 189, 248, 0.2)'
      : p.$primary
        ? 'rgba(16, 185, 129, 0.14)'
        : 'rgba(255, 255, 255, 0.045)'};
  border: 1px solid
    ${(p) =>
      p.$active
        ? 'rgba(56, 189, 248, 0.45)'
        : p.$primary
          ? 'rgba(52, 211, 153, 0.35)'
          : 'rgba(148, 163, 184, 0.18)'};
  color: ${(p) => (p.$active ? '#7dd3fc' : p.$primary ? '#6ee7b7' : '#cbd5e1')};

  &:hover:not(:disabled) {
    filter: brightness(1.12);
    color: white;
  }

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  .spin {
    animation: ${spin} 0.9s linear infinite;
  }
`;

const MonthNav = styled.div`
  display: flex;
  align-items: center;
  gap: 0.65rem;
  background: rgba(30, 41, 59, 0.72);
  border: 1px solid rgba(148, 163, 184, 0.16);
  border-radius: 12px;
  padding: 0.45rem 0.9rem;
`;

const NavButton = styled.button`
  background: none;
  border: none;
  color: ${(p) => (p.disabled ? '#334155' : '#94a3b8')};
  cursor: ${(p) => (p.disabled ? 'not-allowed' : 'pointer')};
  display: flex;
  align-items: center;
  padding: 0.25rem;
  border-radius: 6px;
  transition: color 0.18s, background 0.18s;

  &:hover:not(:disabled) {
    color: white;
    background: rgba(255, 255, 255, 0.08);
  }
`;

const MonthLabel = styled.div`
  font-family: 'Unbounded', sans-serif;
  font-size: 0.88rem;
  font-weight: 600;
  color: ${(p) => (p.$current ? '#34d399' : 'white')};
  min-width: 155px;
  text-align: center;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
`;

const CurrentBadge = styled.span`
  background: rgba(34, 197, 94, 0.16);
  color: #4ade80;
  font-size: 0.58rem;
  font-weight: 700;
  padding: 0.1rem 0.38rem;
  border-radius: 4px;
  letter-spacing: 0.05em;
`;

/* ── Summary KPIs ── */
const SummaryGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 1rem;
`;

const SummaryCard = styled(motion.div)`
  background: rgba(15, 23, 42, 0.72);
  border: 1px solid ${(p) => withOpacity(p.$color, 0.25)};
  border-radius: 12px;
  padding: 1.1rem 1.2rem;
  display: flex;
  align-items: center;
  gap: 0.9rem;
`;

const SummaryIcon = styled.div`
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: ${(p) => withOpacity(p.$color, 0.14)};
  color: ${(p) => p.$color};
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
`;

const SummaryData = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.18rem;
`;

const SummaryValue = styled.div`
  font-family: 'Unbounded', sans-serif;
  font-size: 1.22rem;
  font-weight: 700;
  color: ${(p) => p.$valColor || 'white'};
`;

const SummaryLabel = styled.div`
  font-size: 0.72rem;
  color: #94a3b8;
`;

/* ── Tabla Day Review ── */
const TableCard = styled.div`
  background: rgba(30, 41, 59, 0.72);
  backdrop-filter: blur(12px);
  border: 1px solid rgba(148, 163, 184, 0.15);
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 18px 40px -16px rgba(2, 6, 23, 0.65);
`;

const TableScroll = styled.div`
  width: 100%;
  overflow-x: auto;
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  min-width: 900px;
`;

const Thead = styled.thead`
  background: rgba(15, 23, 42, 0.8);
  border-bottom: 1px solid rgba(148, 163, 184, 0.16);
`;

const Th = styled.th`
  padding: 0.95rem 1rem;
  text-align: ${(p) => p.$align || 'left'};
  font-family: 'Unbounded', sans-serif;
  font-size: 0.72rem;
  font-weight: 700;
  color: #94a3b8;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  white-space: nowrap;
  width: ${(p) => p.$width || 'auto'};
`;

const Tr = styled.tr`
  border-bottom: 1px solid rgba(148, 163, 184, 0.08);
  background: ${(p) =>
    p.$isToday
      ? 'rgba(56, 189, 248, 0.08)'
      : p.$isWeekend
        ? 'rgba(15, 23, 42, 0.38)'
        : 'transparent'};
  opacity: ${(p) => (p.$isFuture ? 0.42 : p.$isWeekend ? 0.58 : 1)};
  transition: background 0.18s ease;

  &:hover {
    background: ${(p) =>
      p.$isToday
        ? 'rgba(56, 189, 248, 0.12)'
        : p.$isWeekend
          ? 'rgba(15, 23, 42, 0.5)'
          : 'rgba(255, 255, 255, 0.03)'};
  }

  &:last-child {
    border-bottom: none;
  }
`;

const Td = styled.td`
  padding: ${(p) => (p.$compact ? '0.45rem 1rem' : '0.78rem 1rem')};
  vertical-align: middle;
  text-align: ${(p) => p.$align || 'left'};
`;

const DateCell = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  white-space: nowrap;
`;

const DatePrimary = styled.div`
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-family: 'Unbounded', sans-serif;
  font-size: 0.82rem;
  font-weight: 600;
  color: ${(p) => (p.$isToday ? '#38bdf8' : p.$isWeekend ? '#64748b' : '#f1f5f9')};
`;

const DaySubTag = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.24rem;
  font-family: monospace;
  font-size: 0.65rem;
  font-weight: 600;
  color: ${(p) =>
    p.$live ? '#38bdf8' : p.$auto ? '#94a3b8' : '#64748b'};
`;

const LivePulse = styled.span`
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #38bdf8;
  animation: ${pulse} 1.6s ease-in-out infinite;
`;

const PctBadge = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 78px;
  padding: 0.28rem 0.55rem;
  border-radius: 8px;
  font-family: monospace;
  font-size: 0.84rem;
  font-weight: 700;
  color: ${(p) =>
    p.$val === null || p.$val === undefined
      ? '#475569'
      : p.$val > 0
        ? '#4ade80'
        : p.$val < 0
          ? '#f87171'
          : '#cbd5e1'};
  background: ${(p) =>
    p.$val === null || p.$val === undefined
      ? 'transparent'
      : p.$strong
        ? p.$val > 0
          ? 'rgba(16, 185, 129, 0.16)'
          : p.$val < 0
            ? 'rgba(244, 63, 94, 0.16)'
            : 'rgba(148, 163, 184, 0.1)'
        : 'rgba(15, 23, 42, 0.45)'};
  border: 1px solid
    ${(p) =>
      p.$val === null || p.$val === undefined
        ? 'transparent'
        : p.$strong
          ? p.$val > 0
            ? 'rgba(52, 211, 153, 0.34)'
            : p.$val < 0
              ? 'rgba(248, 113, 113, 0.34)'
              : 'rgba(148, 163, 184, 0.2)'
          : 'rgba(148, 163, 184, 0.12)'};
`;

const PlainPct = styled.span`
  font-family: monospace;
  font-size: 0.84rem;
  font-weight: 600;
  color: ${(p) =>
    p.$val === null || p.$val === undefined
      ? '#475569'
      : p.$val > 0
        ? '#4ade80'
        : p.$val < 0
          ? '#f87171'
          : '#94a3b8'};
`;

/* ── Editor rápido inline de Portfolio Gain % ── */
const GainCellWrap = styled.div`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.32rem;
`;

const EditGainBtn = styled.button`
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid rgba(148, 163, 184, 0.16);
  background: rgba(255, 255, 255, 0.03);
  color: #64748b;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.16s ease;

  &:hover {
    color: #38bdf8;
    background: rgba(56, 189, 248, 0.14);
    border-color: rgba(56, 189, 248, 0.4);
  }
`;

const InlineGainForm = styled.form`
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
`;

const InlineGainInput = styled.input`
  width: 78px;
  padding: 0.28rem 0.42rem;
  border-radius: 7px;
  background: rgba(15, 23, 42, 0.92);
  border: 1.5px solid #38bdf8;
  color: white;
  font-family: monospace;
  font-size: 0.82rem;
  font-weight: 700;
  text-align: center;
  box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.16);

  &:focus {
    outline: none;
  }
`;

const InlineActionBtn = styled.button`
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  border: 1px solid
    ${(p) => (p.$confirm ? 'rgba(52, 211, 153, 0.45)' : 'rgba(148, 163, 184, 0.22)')};
  background: ${(p) =>
    p.$confirm ? 'rgba(16, 185, 129, 0.18)' : 'rgba(255, 255, 255, 0.05)'};
  color: ${(p) => (p.$confirm ? '#4ade80' : '#94a3b8')};
  transition: all 0.15s ease;

  &:hover:not(:disabled) {
    filter: brightness(1.15);
    color: white;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

/* ── Celda de Nota (espaciosa y cómoda para analizar el día) ── */
const NoteWrap = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 340px;
`;

const NoteTextarea = styled.textarea`
  width: 100%;
  box-sizing: border-box;
  min-height: 54px;
  padding: 0.55rem 0.75rem;
  border-radius: 9px;
  background: rgba(15, 23, 42, 0.62);
  border: 1px solid
    ${(p) =>
      p.$dirty
        ? 'rgba(251, 191, 36, 0.45)'
        : p.$saved
          ? 'rgba(52, 211, 153, 0.4)'
          : 'rgba(148, 163, 184, 0.16)'};
  color: #f1f5f9;
  font-family: inherit;
  font-size: 0.85rem;
  line-height: 1.45;
  resize: vertical;
  transition: border-color 0.2s ease, background 0.2s ease, min-height 0.2s ease;

  &::placeholder {
    color: #475569;
  }

  &:focus {
    outline: none;
    min-height: 82px;
    background: rgba(15, 23, 42, 0.9);
    border-color: #38bdf8;
    box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.15);
  }
`;

const NoteMeta = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  min-height: 16px;
  font-family: monospace;
  font-size: 0.68rem;
  gap: 0.4rem;
`;

const SaveNoteBtn = styled.button`
  background: rgba(56, 189, 248, 0.16);
  border: 1px solid rgba(56, 189, 248, 0.35);
  color: #7dd3fc;
  border-radius: 5px;
  padding: 0.12rem 0.45rem;
  font-family: monospace;
  font-size: 0.68rem;
  font-weight: 700;
  cursor: pointer;

  &:hover {
    background: rgba(56, 189, 248, 0.28);
    color: white;
  }
`;

const StatusMessage = styled.div`
  padding: 2.5rem 1.5rem;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.85rem;
  color: #94a3b8;
  text-align: center;

  .spin {
    animation: ${spin} 1s linear infinite;
  }
`;

// ─── Componente Principal ────────────────────────────────────────────────────

const DayReview = () => {
  const { accountType } = useAccount();
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth() + 1); // 1..12
  const [days, setDays] = useState([]);
  const [loading, setLoading] = useState(true);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState('');

  // Drafts de notas por fecha YYYY-MM-DD
  const [noteDrafts, setNoteDrafts] = useState({});
  const [savedNotes, setSavedNotes] = useState({});
  const [savingDates, setSavingDates] = useState({});
  const [justSavedDates, setJustSavedDates] = useState({});

  // Editor rápido inline de Portfolio Gain %
  const [editingGainDate, setEditingGainDate] = useState(null);
  const [gainDraft, setGainDraft] = useState('');
  const [savingGainDate, setSavingGainDate] = useState(null);

  const [hideWeekends, setHideWeekends] = useState(() => {
    try {
      return localStorage.getItem(HIDE_WEEKENDS_KEY) === '1';
    } catch {
      return false;
    }
  });

  const isCurrentMonth = viewYear === now.getFullYear() && viewMonth === now.getMonth() + 1;

  const toggleWeekends = () => {
    setHideWeekends((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(HIDE_WEEKENDS_KEY, next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  const goBack = () => {
    if (viewMonth === 1) {
      setViewYear((y) => y - 1);
      setViewMonth(12);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goForward = () => {
    if (isCurrentMonth) return;
    if (viewMonth === 12) {
      setViewYear((y) => y + 1);
      setViewMonth(1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const loadMonth = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiService.getDayReviews({
        accountType,
        year: viewYear,
        month: viewMonth,
      });
      const list = Array.isArray(res?.days) ? res.days : [];
      setDays(list);
      const drafts = {};
      const persisted = {};
      for (const d of list) {
        drafts[d.date] = d.note || '';
        persisted[d.date] = d.note || '';
      }
      setNoteDrafts(drafts);
      setSavedNotes(persisted);
    } catch (err) {
      console.error('Error cargando Day Review:', err);
      setError(err.message || 'No se pudo cargar el Day Review.');
    } finally {
      setLoading(false);
    }
  }, [accountType, viewYear, viewMonth]);

  useEffect(() => {
    loadMonth();
  }, [loadMonth]);

  const handleCaptureToday = async () => {
    setCapturing(true);
    try {
      await apiService.captureDayReview(accountType);
      await loadMonth();
    } catch (err) {
      console.error('Error capturando cierre diario:', err);
      setError(err.message || 'No se pudo capturar el cierre diario.');
    } finally {
      setCapturing(false);
    }
  };

  const startEditGain = (day) => {
    setEditingGainDate(day.date);
    setGainDraft(
      day.portfolioGainPct !== null && day.portfolioGainPct !== undefined
        ? Number(day.portfolioGainPct).toFixed(2)
        : ''
    );
  };

  const cancelEditGain = () => {
    setEditingGainDate(null);
    setGainDraft('');
  };

  const handleSaveGain = async (e, day) => {
    e.preventDefault();
    const trimmed = String(gainDraft ?? '').trim().replace(',', '.').replace(/%$/, '');
    let numericValue = null;
    if (trimmed !== '') {
      const parsed = Number(trimmed);
      if (!Number.isFinite(parsed) || Math.abs(parsed) > 500) {
        return;
      }
      numericValue = parsed;
    }

    setSavingGainDate(day.date);
    try {
      const saved = await apiService.saveDayReviewPortfolioGain(day.date, numericValue, {
        accountType,
        spyGainPct: day.spyGainPct,
        qqqGainPct: day.qqqGainPct,
      });

      setDays((prev) =>
        prev.map((d) => {
          if (d.date !== day.date) return d;
          const nextPort = saved?.portfolioGainPct ?? numericValue;
          const nextSpy = d.spyGainPct;
          const nextDiff =
            nextPort !== null && nextSpy !== null
              ? Math.round((nextPort - nextSpy) * 10000) / 10000
              : null;
          return {
            ...d,
            portfolioGainPct: nextPort,
            diffVsSpyPct: saved?.diffVsSpyPct !== undefined ? saved.diffVsSpyPct : nextDiff,
            isSavedClose: nextPort !== null,
            isLivePreview: false,
          };
        })
      );
      setEditingGainDate(null);
      setGainDraft('');
    } catch (err) {
      console.error(`Error guardando rendimiento del ${day.date}:`, err);
    } finally {
      setSavingGainDate(null);
    }
  };

  const persistNote = async (dateKey) => {
    const draft = noteDrafts[dateKey] ?? '';
    const original = savedNotes[dateKey] ?? '';
    if (draft.trim() === original.trim()) return;

    setSavingDates((prev) => ({ ...prev, [dateKey]: true }));
    try {
      const res = await apiService.saveDayReviewNote(dateKey, draft, accountType);
      const clean = res?.note ?? draft.trim();
      setSavedNotes((prev) => ({ ...prev, [dateKey]: clean }));
      setNoteDrafts((prev) => ({ ...prev, [dateKey]: clean }));
      setJustSavedDates((prev) => ({ ...prev, [dateKey]: true }));
      setTimeout(() => {
        setJustSavedDates((prev) => ({ ...prev, [dateKey]: false }));
      }, 1800);
    } catch (err) {
      console.error(`Error guardando nota del ${dateKey}:`, err);
    } finally {
      setSavingDates((prev) => ({ ...prev, [dateKey]: false }));
    }
  };

  const visibleDays = useMemo(() => {
    if (!hideWeekends) return days;
    return days.filter((d) => !d.isWeekend);
  }, [days, hideWeekends]);

  const monthlyStats = useMemo(() => {
    let portCompound = 1;
    let spyCompound = 1;
    let measuredDays = 0;
    let beatSpyDays = 0;
    let totalDiffDays = 0;

    for (const d of days) {
      if (d.portfolioGainPct !== null) {
        portCompound *= 1 + d.portfolioGainPct / 100;
        measuredDays++;
        if (d.spyGainPct !== null) {
          spyCompound *= 1 + d.spyGainPct / 100;
          totalDiffDays++;
          if (d.portfolioGainPct > d.spyGainPct) beatSpyDays++;
        }
      }
    }

    const portPct = measuredDays > 0 ? (portCompound - 1) * 100 : null;
    const spyPct = totalDiffDays > 0 ? (spyCompound - 1) * 100 : null;
    const alphaPct = portPct !== null && spyPct !== null ? portPct - spyPct : null;

    return {
      measuredDays,
      portPct,
      spyPct,
      alphaPct,
      beatSpyDays,
      totalDiffDays,
    };
  }, [days]);

  return (
    <Container>
      <PageHeader>
        <HeaderLeft>
          <HeaderTitle>
            <BookOpenCheck size={22} color="#38bdf8" />
            Day Review
          </HeaderTitle>
          <HeaderSub>
            <span>Análisis diario del rendimiento del portafolio contra QQQ y SPY</span>
            <AutoBadge title="El servidor guarda automáticamente el cierre de lunes a viernes a las 18:00 hs Argentina">
              <Clock size={11} />
              Cierre auto 18:00 AR
            </AutoBadge>
          </HeaderSub>
        </HeaderLeft>

        <HeaderControls>
          <ControlBtn
            type="button"
            $active={hideWeekends}
            onClick={toggleWeekends}
            title="Alternar visibilidad de sábados y domingos"
          >
            <Filter size={14} />
            {hideWeekends ? 'Solo hábiles' : 'Todos los días'}
          </ControlBtn>

          {isCurrentMonth && (
            <ControlBtn
              type="button"
              $primary
              onClick={handleCaptureToday}
              disabled={capturing || loading}
              title="Calcular y guardar ahora mismo el cierre diario de hoy en la base de datos"
            >
              <Camera size={14} className={capturing ? 'spin' : ''} />
              {capturing ? 'Guardando…' : 'Capturar hoy'}
            </ControlBtn>
          )}

          <ControlBtn
            type="button"
            onClick={loadMonth}
            disabled={loading}
            title="Recargar datos del mes"
          >
            <RefreshCw size={14} className={loading ? 'spin' : ''} />
          </ControlBtn>

          <MonthNav>
            <NavButton onClick={goBack} title="Mes anterior">
              <ChevronLeft size={18} />
            </NavButton>
            <MonthLabel $current={isCurrentMonth}>
              {MONTHS_ES[viewMonth - 1]} {viewYear}
              {isCurrentMonth && <CurrentBadge>HOY</CurrentBadge>}
            </MonthLabel>
            <NavButton onClick={goForward} disabled={isCurrentMonth} title="Mes siguiente">
              <ChevronRight size={18} />
            </NavButton>
          </MonthNav>
        </HeaderControls>
      </PageHeader>

      {/* Tarjetas resumen del mes */}
      <SummaryGrid>
        <SummaryCard $color="#38bdf8" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <SummaryIcon $color="#38bdf8">
            <TrendingUp size={20} />
          </SummaryIcon>
          <SummaryData>
            <SummaryValue
              $valColor={
                monthlyStats.portPct === null
                  ? '#94a3b8'
                  : monthlyStats.portPct >= 0
                    ? '#4ade80'
                    : '#f87171'
              }
            >
              {formatPct(monthlyStats.portPct)}
            </SummaryValue>
            <SummaryLabel>
              Portafolio acumulado ({monthlyStats.measuredDays} rueda{monthlyStats.measuredDays === 1 ? '' : 's'})
            </SummaryLabel>
          </SummaryData>
        </SummaryCard>

        <SummaryCard $color="#a78bfa" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <SummaryIcon $color="#a78bfa">
            <BarChart3 size={20} />
          </SummaryIcon>
          <SummaryData>
            <SummaryValue
              $valColor={
                monthlyStats.spyPct === null
                  ? '#94a3b8'
                  : monthlyStats.spyPct >= 0
                    ? '#4ade80'
                    : '#f87171'
              }
            >
              {formatPct(monthlyStats.spyPct)}
            </SummaryValue>
            <SummaryLabel>SPY (mismas ruedas)</SummaryLabel>
          </SummaryData>
        </SummaryCard>

        <SummaryCard $color="#10b981" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <SummaryIcon $color="#10b981">
            <Sparkles size={20} />
          </SummaryIcon>
          <SummaryData>
            <SummaryValue
              $valColor={
                monthlyStats.alphaPct === null
                  ? '#94a3b8'
                  : monthlyStats.alphaPct >= 0
                    ? '#4ade80'
                    : '#f87171'
              }
            >
              {formatPct(monthlyStats.alphaPct)}
            </SummaryValue>
            <SummaryLabel>Diferencia acumulada vs SPY</SummaryLabel>
          </SummaryData>
        </SummaryCard>

        <SummaryCard $color="#f59e0b" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <SummaryIcon $color="#f59e0b">
            <Trophy size={20} />
          </SummaryIcon>
          <SummaryData>
            <SummaryValue>
              {monthlyStats.totalDiffDays > 0
                ? `${monthlyStats.beatSpyDays}/${monthlyStats.totalDiffDays}`
                : '—'}
            </SummaryValue>
            <SummaryLabel>
              Días ganando al SPY
              {monthlyStats.totalDiffDays > 0
                ? ` (${Math.round((monthlyStats.beatSpyDays / monthlyStats.totalDiffDays) * 100)}%)`
                : ''}
            </SummaryLabel>
          </SummaryData>
        </SummaryCard>
      </SummaryGrid>

      {/* Tabla mensual */}
      <TableCard>
        {loading ? (
          <StatusMessage>
            <RefreshCw size={28} color="#38bdf8" className="spin" />
            <span>Cargando Day Review de {MONTHS_ES[viewMonth - 1]} {viewYear}…</span>
          </StatusMessage>
        ) : error ? (
          <StatusMessage>
            <AlertCircle size={28} color="#f87171" />
            <span style={{ color: '#fca5a5' }}>{error}</span>
            <ControlBtn type="button" onClick={loadMonth}>
              Reintentar
            </ControlBtn>
          </StatusMessage>
        ) : (
          <TableScroll>
            <Table>
              <Thead>
                <tr>
                  <Th $width="135px">Fecha</Th>
                  <Th $align="center" $width="170px">Portfolio Gain %</Th>
                  <Th $align="center" $width="120px">QQQ % Gain</Th>
                  <Th $align="center" $width="120px">SPY % Gain</Th>
                  <Th $align="center" $width="150px">Diferencia (SPY)</Th>
                  <Th>Review (Nota)</Th>
                </tr>
              </Thead>
              <tbody>
                {visibleDays.map((day) => {
                  const draft = noteDrafts[day.date] ?? '';
                  const saved = savedNotes[day.date] ?? '';
                  const isDirty = draft.trim() !== saved.trim();
                  const isSaving = Boolean(savingDates[day.date]);
                  const isJustSaved = Boolean(justSavedDates[day.date]);
                  const weekdayName = WEEKDAYS_ES[day.dayOfWeek] || '';

                  return (
                    <Tr
                      key={day.date}
                      $isToday={day.isToday}
                      $isWeekend={day.isWeekend}
                      $isFuture={day.isFuture}
                    >
                      <Td $compact={day.isWeekend}>
                        <DateCell>
                          <DatePrimary $isToday={day.isToday} $isWeekend={day.isWeekend}>
                            <span>{weekdayName} {formatDateShort(day.date)}</span>
                            {day.isToday && <CurrentBadge>HOY</CurrentBadge>}
                          </DatePrimary>
                          {day.isWeekend ? (
                            <DaySubTag>Fin de semana</DaySubTag>
                          ) : day.isLivePreview ? (
                            <DaySubTag $live title="Cálculo intradía en vivo; se guarda automáticamente a las 18:00 AR">
                              <LivePulse />
                              En vivo · guarda 18:00
                            </DaySubTag>
                          ) : day.isAutoCaptured ? (
                            <DaySubTag $auto title="Cierre guardado automáticamente en BD">
                              <Lock size={10} />
                              Cierre 18:00 AR
                            </DaySubTag>
                          ) : day.isSavedClose ? (
                            <DaySubTag $auto title="Cierre guardado en BD">
                              <Lock size={10} />
                              Guardado
                            </DaySubTag>
                          ) : null}
                        </DateCell>
                      </Td>

                      <Td $align="center" $compact={day.isWeekend}>
                        {!day.isWeekend && editingGainDate === day.date ? (
                          <InlineGainForm onSubmit={(e) => handleSaveGain(e, day)}>
                            <InlineGainInput
                              type="text"
                              inputMode="decimal"
                              placeholder="0.00"
                              value={gainDraft}
                              onChange={(e) => setGainDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') cancelEditGain();
                              }}
                              autoFocus
                              disabled={savingGainDate === day.date}
                              aria-label={`Editar Portfolio Gain % del ${day.date}`}
                            />
                            <InlineActionBtn
                              type="submit"
                              $confirm
                              disabled={savingGainDate === day.date}
                              title="Guardar (Enter)"
                            >
                              <Check size={13} strokeWidth={2.8} />
                            </InlineActionBtn>
                            <InlineActionBtn
                              type="button"
                              onClick={cancelEditGain}
                              disabled={savingGainDate === day.date}
                              title="Cancelar (Esc)"
                            >
                              <X size={13} />
                            </InlineActionBtn>
                          </InlineGainForm>
                        ) : (
                          <GainCellWrap>
                            <PctBadge
                              $val={day.portfolioGainPct}
                              $strong
                              title={
                                day.coveredWeight
                                  ? `Cobertura ponderada: ${day.coveredWeight}% del portafolio`
                                  : undefined
                              }
                            >
                              {formatPct(day.portfolioGainPct)}
                            </PctBadge>
                            {!day.isWeekend && (
                              <EditGainBtn
                                type="button"
                                onClick={() => startEditGain(day)}
                                title="Editar rendimiento propio manualmente"
                                aria-label={`Editar rendimiento propio del ${day.date}`}
                              >
                                <Pencil size={12} />
                              </EditGainBtn>
                            )}
                          </GainCellWrap>
                        )}
                      </Td>

                      <Td $align="center" $compact={day.isWeekend}>
                        <PlainPct $val={day.qqqGainPct}>{formatPct(day.qqqGainPct)}</PlainPct>
                      </Td>

                      <Td $align="center" $compact={day.isWeekend}>
                        <PlainPct $val={day.spyGainPct}>{formatPct(day.spyGainPct)}</PlainPct>
                      </Td>

                      <Td $align="center" $compact={day.isWeekend}>
                        <PctBadge
                          $val={day.diffVsSpyPct}
                          $strong
                          title={
                            day.diffVsSpyPct !== null
                              ? day.diffVsSpyPct >= 0
                                ? `Superaste al SPY por +${day.diffVsSpyPct.toFixed(2)}%`
                                : `Quedaste ${day.diffVsSpyPct.toFixed(2)}% por debajo del SPY`
                              : undefined
                          }
                        >
                          {formatPct(day.diffVsSpyPct)}
                        </PctBadge>
                      </Td>

                      <Td $compact={day.isWeekend}>
                        {day.isWeekend ? (
                          <span style={{ color: '#475569', fontSize: '0.78rem', fontStyle: 'italic' }}>
                            Mercado cerrado
                          </span>
                        ) : (
                          <NoteWrap>
                            <NoteTextarea
                              rows={2}
                              $dirty={isDirty}
                              $saved={isJustSaved}
                              value={draft}
                              placeholder={
                                day.isFuture
                                  ? 'Día futuro'
                                  : 'Anotá qué pasó hoy, qué activos impulsaron o frenaron la cartera vs el SPY…'
                              }
                              onChange={(e) =>
                                setNoteDrafts((prev) => ({
                                  ...prev,
                                  [day.date]: e.target.value,
                                }))
                              }
                              onBlur={() => persistNote(day.date)}
                              onKeyDown={(e) => {
                                if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                  e.preventDefault();
                                  persistNote(day.date);
                                }
                              }}
                            />
                            {(isDirty || isSaving || isJustSaved) && (
                              <NoteMeta>
                                {isSaving ? (
                                  <span style={{ color: '#38bdf8' }}>Guardando…</span>
                                ) : isJustSaved ? (
                                  <span
                                    style={{
                                      color: '#4ade80',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '0.2rem',
                                    }}
                                  >
                                    <Check size={11} /> Guardado
                                  </span>
                                ) : (
                                  <>
                                    <span style={{ color: '#fbbf24' }}>Sin guardar (Ctrl+Enter)</span>
                                    <SaveNoteBtn
                                      type="button"
                                      onMouseDown={(e) => e.preventDefault()}
                                      onClick={() => persistNote(day.date)}
                                    >
                                      Guardar
                                    </SaveNoteBtn>
                                  </>
                                )}
                              </NoteMeta>
                            )}
                          </NoteWrap>
                        )}
                      </Td>
                    </Tr>
                  );
                })}
              </tbody>
            </Table>
          </TableScroll>
        )}
      </TableCard>
    </Container>
  );
};

export default DayReview;
