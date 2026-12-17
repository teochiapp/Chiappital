// components/Trades/DayReviewReminderModal.jsx
// Recordatorio global en toda la web a las 18:05 hs (Argentina, lunes a viernes)
// para cargar la nota de Day Review al cierre del mercado, usando TheEndBegins.mp3.

import React, { useState, useEffect, useCallback, useRef } from 'react';
import styled from 'styled-components';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useLocation } from 'react-router-dom';
import { BookOpenCheck, X, Clock, Volume2, ArrowRight, BellRing } from 'lucide-react';
import { playAlertSound, stopAlertSound } from '../../services/alertSoundService';
import apiService from '../../services/apiService';
import { useAccount } from '../../context/AccountContext';

const ARGENTINA_TZ = 'America/Argentina/Buenos_Aires';
const DONE_STORAGE_KEY = 'chiappital_day_review_reminder_done';
const SNOOZE_STORAGE_KEY = 'chiappital_day_review_reminder_snooze';

export function getArgentinaClock(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ARGENTINA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }

  const year = parseInt(map.year, 10);
  const month = parseInt(map.month, 10);
  const day = parseInt(map.day, 10);
  const rawHour = parseInt(map.hour, 10);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = parseInt(map.minute, 10);
  const dateKey = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const dayOfWeek = new Date(Date.UTC(year, month - 1, day)).getUTCDay(); // 0=Dom .. 6=Sáb
  const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
  const isAtOrAfter1805 = hour > 18 || (hour === 18 && minute >= 5);

  return { year, month, day, hour, minute, dateKey, dayOfWeek, isWeekday, isAtOrAfter1805 };
}

const formatPct = (val) => {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return null;
  const n = Number(val);
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
};

const DayReviewReminderModal = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { accountType } = useAccount();

  const [visible, setVisible] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [todaySummary, setTodaySummary] = useState(null);
  const [activeDateKey, setActiveDateKey] = useState(null);
  const checkingRef = useRef(false);

  const checkReminder = useCallback(async () => {
    if (checkingRef.current || visible) return;
    if (location.pathname === '/login') return;

    const token = localStorage.getItem('st_token');
    if (!token) return;

    const clock = getArgentinaClock();
    // Excepto sábado y domingo; dispara a partir de las 18:05 hs AR
    if (!clock.isWeekday || !clock.isAtOrAfter1805) return;

    try {
      const doneDate = localStorage.getItem(DONE_STORAGE_KEY);
      if (doneDate === clock.dateKey) return;

      const snoozeRaw = localStorage.getItem(SNOOZE_STORAGE_KEY);
      if (snoozeRaw) {
        const snoozeUntil = parseInt(snoozeRaw, 10);
        if (Number.isFinite(snoozeUntil) && Date.now() < snoozeUntil) return;
      }
    } catch {
      // ignore storage errors
    }

    checkingRef.current = true;
    try {
      // Verificar si la nota de hoy ya fue cargada para no molestar innecesariamente
      let summary = null;
      try {
        const res = await apiService.getDayReviews({
          accountType,
          year: clock.year,
          month: clock.month,
        });
        const todayRow = (res?.days || []).find((d) => d.date === clock.dateKey);
        if (todayRow?.note && todayRow.note.trim().length > 0) {
          localStorage.setItem(DONE_STORAGE_KEY, clock.dateKey);
          return;
        }
        if (todayRow) {
          summary = {
            portfolioGainPct: todayRow.portfolioGainPct,
            spyGainPct: todayRow.spyGainPct,
            diffVsSpyPct: todayRow.diffVsSpyPct,
          };
        }
      } catch {
        // Si la API demora o falla, igual disparamos el recordatorio puntual
      }

      setTodaySummary(summary);
      setActiveDateKey(clock.dateKey);
      setVisible(true);
    } finally {
      checkingRef.current = false;
    }
  }, [visible, location.pathname, accountType]);

  // Chequear al montar, cada 15 segundos y al volver a la pestaña
  useEffect(() => {
    checkReminder();
    const interval = setInterval(checkReminder, 15000);
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') checkReminder();
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [checkReminder]);

  // Reproducir TheEndBegins.mp3 cuando se abre el modal
  useEffect(() => {
    let cancelled = false;
    setAudioBlocked(false);
    if (visible) {
      playAlertSound().catch(() => {
        if (!cancelled) setAudioBlocked(true);
      });
    }
    return () => {
      cancelled = true;
      if (visible) stopAlertSound();
    };
  }, [visible]);

  const markDoneForToday = () => {
    const key = activeDateKey || getArgentinaClock().dateKey;
    try {
      localStorage.setItem(DONE_STORAGE_KEY, key);
      localStorage.removeItem(SNOOZE_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const handleGoToReview = () => {
    stopAlertSound();
    markDoneForToday();
    setVisible(false);
    navigate('/trades?tab=day-review');
  };

  const handleSnooze = () => {
    stopAlertSound();
    try {
      localStorage.setItem(SNOOZE_STORAGE_KEY, String(Date.now() + 15 * 60 * 1000));
    } catch {
      // ignore
    }
    setVisible(false);
  };

  const handleDismiss = () => {
    stopAlertSound();
    markDoneForToday();
    setVisible(false);
  };

  return (
    <AnimatePresence>
      {visible && (
        <Overlay
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleDismiss}
        >
          <ModalCard
            initial={{ opacity: 0, scale: 0.92, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 12 }}
            transition={{ type: 'spring', stiffness: 360, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
          >
            <CloseBtn type="button" onClick={handleDismiss} aria-label="Cerrar recordatorio">
              <X size={18} />
            </CloseBtn>

            <IconBadge>
              <BellRing size={32} color="#38bdf8" />
            </IconBadge>

            <TimeChip>
              <Clock size={12} />
              18:05 HS · CIERRE DE MERCADO
            </TimeChip>

            <Title>Hora del Day Review</Title>
            <Description>
              Cerró la rueda de hoy. Tomate 2 minutos para anotar qué funcionó, qué falló y por qué le ganaste o perdiste contra el SPY.
            </Description>

            {todaySummary &&
              (todaySummary.portfolioGainPct !== null || todaySummary.spyGainPct !== null) && (
                <StatsStrip>
                  <StatBox>
                    <StatLabel>Portafolio</StatLabel>
                    <StatVal $val={todaySummary.portfolioGainPct}>
                      {formatPct(todaySummary.portfolioGainPct) || '—'}
                    </StatVal>
                  </StatBox>
                  <StatBox>
                    <StatLabel>SPY</StatLabel>
                    <StatVal $val={todaySummary.spyGainPct}>
                      {formatPct(todaySummary.spyGainPct) || '—'}
                    </StatVal>
                  </StatBox>
                  <StatBox>
                    <StatLabel>Diferencia</StatLabel>
                    <StatVal $val={todaySummary.diffVsSpyPct}>
                      {formatPct(todaySummary.diffVsSpyPct) || '—'}
                    </StatVal>
                  </StatBox>
                </StatsStrip>
              )}

            {audioBlocked && (
              <AudioPromptBtn
                type="button"
                onClick={() =>
                  playAlertSound()
                    .then(() => setAudioBlocked(false))
                    .catch(() => setAudioBlocked(true))
                }
              >
                <Volume2 size={15} />
                Activar sonido de alerta
              </AudioPromptBtn>
            )}

            <PrimaryBtn type="button" onClick={handleGoToReview}>
              <BookOpenCheck size={18} />
              Cargar Day Review
              <ArrowRight size={16} />
            </PrimaryBtn>

            <SecondaryRow>
              <SecondaryBtn type="button" onClick={handleSnooze}>
                Recordarme en 15 min
              </SecondaryBtn>
              <SecondaryBtn type="button" onClick={handleDismiss}>
                Cerrar por hoy
              </SecondaryBtn>
            </SecondaryRow>
          </ModalCard>
        </Overlay>
      )}
    </AnimatePresence>
  );
};

// ─── Estilos ─────────────────────────────────────────────────────────────────

const Overlay = styled(motion.div)`
  position: fixed;
  inset: 0;
  background: rgba(2, 6, 23, 0.76);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 9998;
`;

const ModalCard = styled(motion.div)`
  position: relative;
  width: 100%;
  max-width: 450px;
  background: linear-gradient(165deg, #1e293b 0%, #0f172a 100%);
  border: 1px solid rgba(56, 189, 248, 0.42);
  border-radius: 22px;
  padding: 2rem 1.75rem 1.65rem;
  box-shadow: 0 28px 65px rgba(0, 0, 0, 0.65), 0 0 40px rgba(56, 189, 248, 0.16);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  color: white;
`;

const CloseBtn = styled.button`
  position: absolute;
  top: 1rem;
  right: 1rem;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(148, 163, 184, 0.16);
  color: #94a3b8;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.18s ease;

  &:hover {
    color: white;
    background: rgba(255, 255, 255, 0.12);
  }
`;

const IconBadge = styled.div`
  width: 68px;
  height: 68px;
  border-radius: 50%;
  background: rgba(56, 189, 248, 0.14);
  border: 2px solid rgba(56, 189, 248, 0.4);
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 0.9rem;
  box-shadow: 0 0 28px rgba(56, 189, 248, 0.25);
`;

const TimeChip = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-family: monospace;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  color: #7dd3fc;
  background: rgba(56, 189, 248, 0.12);
  border: 1px solid rgba(56, 189, 248, 0.28);
  padding: 0.24rem 0.65rem;
  border-radius: 999px;
  margin-bottom: 0.75rem;
`;

const Title = styled.h2`
  margin: 0 0 0.55rem 0;
  font-family: 'Unbounded', sans-serif;
  font-size: 1.38rem;
  font-weight: 700;
  color: white;
`;

const Description = styled.p`
  margin: 0 0 1.25rem 0;
  font-size: 0.92rem;
  line-height: 1.5;
  color: #cbd5e1;
`;

const StatsStrip = styled.div`
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.55rem;
  margin-bottom: 1.25rem;
  padding: 0.75rem;
  border-radius: 12px;
  background: rgba(15, 23, 42, 0.68);
  border: 1px solid rgba(148, 163, 184, 0.14);
`;

const StatBox = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
`;

const StatLabel = styled.span`
  font-size: 0.68rem;
  color: #64748b;
  font-family: 'Unbounded', sans-serif;
`;

const StatVal = styled.span`
  font-family: monospace;
  font-size: 0.94rem;
  font-weight: 700;
  color: ${(p) =>
    p.$val === null || p.$val === undefined
      ? '#64748b'
      : p.$val > 0
        ? '#4ade80'
        : p.$val < 0
          ? '#f87171'
          : '#cbd5e1'};
`;

const AudioPromptBtn = styled.button`
  margin-bottom: 0.85rem;
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  padding: 0.45rem 0.9rem;
  border-radius: 9px;
  background: rgba(245, 158, 11, 0.14);
  border: 1px solid rgba(251, 191, 36, 0.35);
  color: #fbbf24;
  font-family: 'Unbounded', sans-serif;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    background: rgba(245, 158, 11, 0.22);
  }
`;

const PrimaryBtn = styled.button`
  width: 100%;
  padding: 0.9rem 1.25rem;
  border-radius: 12px;
  border: 1px solid rgba(125, 211, 252, 0.35);
  background: linear-gradient(135deg, #0ea5e9, #2563eb);
  color: white;
  font-family: 'Unbounded', sans-serif;
  font-size: 0.9rem;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.55rem;
  box-shadow: 0 10px 24px -8px rgba(14, 165, 233, 0.65);
  transition: filter 0.18s ease, transform 0.18s ease;

  &:hover {
    filter: brightness(1.08);
    transform: translateY(-1px);
  }
`;

const SecondaryRow = styled.div`
  width: 100%;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.6rem;
  margin-top: 0.7rem;
`;

const SecondaryBtn = styled.button`
  padding: 0.65rem 0.75rem;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.045);
  border: 1px solid rgba(148, 163, 184, 0.16);
  color: #94a3b8;
  font-family: 'Unbounded', sans-serif;
  font-size: 0.74rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.18s ease;

  &:hover {
    background: rgba(255, 255, 255, 0.1);
    color: white;
  }
`;

export default DayReviewReminderModal;
