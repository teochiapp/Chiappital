// components/Trades/MonthlyMovements.jsx - Movimientos del Mes (compras y ventas)
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import styled, { keyframes } from 'styled-components';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShoppingCart,
  TrendingDown,
  Calendar,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  BarChart2,
  Layers,
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  Minus,
  Lock,
  Clock
} from 'lucide-react';
import { colors, withOpacity } from '../../styles/colors';
import apiService from '../../services/apiService';
import yahooFinanceService from '../../services/yahooFinanceService';
import {
  computeClientWindowInsight,
  formatWindowSellInsight,
  resolveFallbackBenchmark,
} from '../../utils/movementInsights';

const MONTHS_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

const WINDOW_STORAGE_KEY = 'chiappital_mov_insight_window';

const getInitialWindowDays = () => {
  try {
    const saved = parseInt(localStorage.getItem(WINDOW_STORAGE_KEY), 10);
    return saved === 3 ? 3 : 5;
  } catch {
    return 5;
  }
};

const formatDate = (dateStr) => {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const formatShortDate = (isoDate) => {
  if (!isoDate) return '';
  const parts = String(isoDate).slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}`;
};

const formatPrice = (val) => {
  if (val === null || val === undefined || isNaN(val)) return '-';
  return `$${Number(val).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

const calcPctGain = (entry, exit) => {
  if (!entry || !exit || entry === 0) return null;
  return ((exit - entry) / entry) * 100;
};

// ─── Componente principal ─────────────────────────────────────────────────────

const MonthlyMovements = ({ trades = [], loading, error }) => {
  const now = new Date();
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());
  const [windowDays, setWindowDays] = useState(getInitialWindowDays);
  const [insightsByTrade, setInsightsByTrade] = useState({});
  const [loadingInsights, setLoadingInsights] = useState(false);

  const isCurrentMonth = viewYear === now.getFullYear() && viewMonth === now.getMonth();

  const handleWindowChange = (days) => {
    const next = days === 3 ? 3 : 5;
    setWindowDays(next);
    try {
      localStorage.setItem(WINDOW_STORAGE_KEY, String(next));
    } catch {
      // Ignorar si localStorage no está disponible
    }
  };

  const goBack = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goForward = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const canGoForward = !isCurrentMonth;

  // ── Cálculo de movimientos del mes ─────────────────────────────────────────
  const { compras, ventas, summary } = useMemo(() => {
    const compras = [];
    const ventas = [];

    for (const trade of trades) {
      const openDate = trade.createdAt || trade.created_at;
      const closeDate = trade.closedAt || trade.closed_at;

      const openInMonth = (() => {
        if (!openDate) return false;
        const d = new Date(openDate);
        return d.getFullYear() === viewYear && d.getMonth() === viewMonth;
      })();

      const closeInMonth = (() => {
        if (!closeDate) return false;
        const d = new Date(closeDate);
        return d.getFullYear() === viewYear && d.getMonth() === viewMonth;
      })();

      const noteStr = trade.notes || (trade.attributes && trade.attributes.notes) || '';
      const isPartialSale = noteStr.toLowerCase().includes('venta parcial');

      if (openInMonth && !isPartialSale) {
        compras.push({ ...trade, _movDate: openDate });
      }
      if (closeInMonth && trade.status === 'closed') {
        ventas.push({ ...trade, _movDate: closeDate });
      }
    }

    const byDate = (a, b) => new Date(b._movDate) - new Date(a._movDate);
    compras.sort(byDate);
    ventas.sort(byDate);

    const totalCompras = compras.length;
    const totalVentas = ventas.length;
    const totalMov = totalCompras + totalVentas;

    const pnl = ventas.reduce((acc, t) => {
      const result = t.result || t.profit_loss;
      return acc + (typeof result === 'number' ? result : 0);
    }, 0);

    return {
      compras,
      ventas,
      summary: { totalCompras, totalVentas, totalMov, pnl }
    };
  }, [trades, viewYear, viewMonth]);

  const ventaIdsKey = useMemo(
    () => ventas.map((t) => t.id).filter(Boolean).sort((a, b) => a - b).join(','),
    [ventas]
  );

  // Fallback cliente en caso de que el backend no tenga aún el endpoint desplegado
  const computeFallbackClientInsights = useCallback(async (salesList, win) => {
    const neededSymbols = new Set();
    for (const t of salesList) {
      const sym = String(t.symbol || '').trim().toUpperCase();
      if (!sym) continue;
      neededSymbols.add(sym);
      const bench = resolveFallbackBenchmark(sym);
      if (bench) neededSymbols.add(bench);
    }

    const candlesMap = {};
    await Promise.all(
      Array.from(neededSymbols).map(async (sym) => {
        try {
          candlesMap[sym] = await yahooFinanceService.getCandles(sym, '1d', '2y');
        } catch {
          candlesMap[sym] = [];
        }
      })
    );

    const result = {};
    for (const t of salesList) {
      const sym = String(t.symbol || '').trim().toUpperCase();
      const bench = resolveFallbackBenchmark(sym);
      result[t.id] = computeClientWindowInsight({
        symbol: sym,
        exitDate: t.closedAt || t.closed_at,
        exitPrice: t.exit_price,
        direction: t.type,
        windowDays: win,
        stockCandles: candlesMap[sym] || [],
        benchmarkCandles: candlesMap[bench] || [],
        benchmarkSymbol: bench,
      });
    }
    return result;
  }, []);

  const loadSellInsights = useCallback(async () => {
    if (!ventaIdsKey) {
      setInsightsByTrade({});
      return;
    }

    const ids = ventaIdsKey.split(',').map((s) => parseInt(s, 10)).filter(Boolean);
    setLoadingInsights(true);
    try {
      const res = await apiService.getTradeExitInsights(ids, windowDays);
      const rawMap = res?.insights || {};
      setInsightsByTrade((prev) => {
        const next = { ...prev };
        for (const [id, data] of Object.entries(rawMap)) {
          next[`${windowDays}:${id}`] = data;
        }
        return next;
      });
    } catch (err) {
      console.warn('Endpoint /trades/exit-insights no disponible, usando fallback cliente:', err.message);
      try {
        const fallback = await computeFallbackClientInsights(ventas, windowDays);
        setInsightsByTrade((prev) => {
          const next = { ...prev };
          for (const [id, data] of Object.entries(fallback)) {
            next[`${windowDays}:${id}`] = data;
          }
          return next;
        });
      } catch (fallbackErr) {
        console.warn('Error en fallback cliente de Insights:', fallbackErr);
      }
    } finally {
      setLoadingInsights(false);
    }
  }, [ventaIdsKey, windowDays, ventas, computeFallbackClientInsights]);

  useEffect(() => {
    loadSellInsights();
  }, [loadSellInsights]);

  const exitInsightStats = useMemo(() => {
    let evaluated = 0;
    let savedCount = 0;
    let missedCount = 0;
    for (const t of ventas) {
      const raw = insightsByTrade[`${windowDays}:${t.id}`];
      if (!raw) continue;
      const insight = formatWindowSellInsight(raw, t.type);
      if (insight.diffPct !== null) {
        evaluated++;
        if (insight.status === 'saved') savedCount++;
        if (insight.status === 'missed') missedCount++;
      }
    }
    return { evaluated, savedCount, missedCount };
  }, [ventas, insightsByTrade, windowDays]);

  const renderSellInsight = (trade) => {
    const raw = insightsByTrade[`${windowDays}:${trade.id}`];

    if (loadingInsights && !raw) {
      return (
        <InsightBox $tone="neutral">
          <InsightTop>
            <InsightTag $tone="neutral">
              <Sparkles size={11} />
              INSIGHT · {windowDays}D
            </InsightTag>
            <InsightMeta>Evaluando ventana de {windowDays} ruedas…</InsightMeta>
          </InsightTop>
        </InsightBox>
      );
    }

    const insight = formatWindowSellInsight(raw, trade.type);

    const IconComp =
      insight.tone === 'positive'
        ? ShieldCheck
        : insight.tone === 'warning' || insight.tone === 'warning_strong'
          ? AlertTriangle
          : Minus;

    const bench = insight.benchmarkSymbol;
    const hasRelBench = bench && insight.relativeVsBenchmark !== null;
    const benchTooltip =
      hasRelBench && insight.benchmarkReturnPct !== null
        ? `${bench} en esas ${insight.sessionsElapsed} ruedas: ${insight.benchmarkReturnPct >= 0 ? '+' : ''}${insight.benchmarkReturnPct.toFixed(2)}%`
        : '';

    return (
      <InsightBox $tone={insight.tone}>
        <InsightTop>
          <InsightTag $tone={insight.tone}>
            <Sparkles size={11} />
            INSIGHT
            <PhaseBadge
              $final={insight.isFinal}
              title={insight.cached ? 'Guardado permanentemente en base de datos' : 'Evaluación en curso'}
            >
              {insight.isFinal ? <Lock size={9} /> : <Clock size={9} />}
              {insight.phaseLabel}
            </PhaseBadge>
          </InsightTag>
          {insight.badge && <InsightPill $tone={insight.tone}>{insight.badge}</InsightPill>}
        </InsightTop>

        <InsightMessage $tone={insight.tone}>
          <IconComp size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
          <span>
            {insight.message}
            {hasRelBench && (
              <VsBenchmarkInline title={benchTooltip}>
                {' '}({insight.relativeVsBenchmark >= 0 ? '+' : ''}{insight.relativeVsBenchmark.toFixed(2)}% vs {bench})
              </VsBenchmarkInline>
            )}
          </span>
        </InsightMessage>

        {(insight.exitPrice > 0 && insight.targetClose > 0) && (
          <InsightFooter>
            <FooterPrices>
              <span>Salida: {formatPrice(insight.exitPrice)}</span>
              <span>→</span>
              <strong>
                Día +{insight.sessionsElapsed}
                {insight.targetDate ? ` (${formatShortDate(insight.targetDate)})` : ''}: {formatPrice(insight.targetClose)}
              </strong>
            </FooterPrices>
            {insight.extremeNote && (
              <ExtremeChip>{insight.extremeNote}</ExtremeChip>
            )}
          </InsightFooter>
        )}
      </InsightBox>
    );
  };

  // ── Estados de carga ────────────────────────────────────────────────────────
  if (loading) {
    return (
      <LoadingContainer>
        <SpinIcon size={32} />
        <p>Cargando movimientos...</p>
      </LoadingContainer>
    );
  }

  if (error) {
    return (
      <ErrorContainer>
        <Activity size={32} color="#f43f5e" />
        <p>Error al cargar movimientos: {error}</p>
      </ErrorContainer>
    );
  }

  // ── Render ──────────────────────────────────────────────────────────────────
  return (
    <Container>
      {/* Header + navegación de mes */}
      <PageHeader>
        <HeaderLeft>
          <HeaderTitle>
            <Calendar size={22} />
            Movimientos del Mes
          </HeaderTitle>
          <HeaderSub>
            Compras y ventas registradas · Insights de ventas en ventana fija de {windowDays} ruedas
          </HeaderSub>
        </HeaderLeft>

        <HeaderRightControls>
          <WindowToggleGroup title="Ventana fija post-salida para evaluar cada venta">
            <WindowToggleLabel>Ventana:</WindowToggleLabel>
            <WindowToggleBtn
              type="button"
              $active={windowDays === 3}
              onClick={() => handleWindowChange(3)}
            >
              3d
            </WindowToggleBtn>
            <WindowToggleBtn
              type="button"
              $active={windowDays === 5}
              onClick={() => handleWindowChange(5)}
            >
              5d
            </WindowToggleBtn>
          </WindowToggleGroup>

          {summary.totalVentas > 0 && (
            <RefreshInsightsBtn
              onClick={loadSellInsights}
              disabled={loadingInsights}
              title="Recalcular insights en curso (los cerrados ya quedan guardados)"
            >
              <RefreshCw size={14} className={loadingInsights ? 'spin' : ''} />
              {loadingInsights ? 'Evaluando…' : 'Actualizar'}
            </RefreshInsightsBtn>
          )}

          <MonthNav>
            <NavButton onClick={goBack} title="Mes anterior">
              <ChevronLeft size={18} />
            </NavButton>
            <MonthLabel $current={isCurrentMonth}>
              {MONTHS_ES[viewMonth]} {viewYear}
              {isCurrentMonth && <CurrentBadge>HOY</CurrentBadge>}
            </MonthLabel>
            <NavButton onClick={goForward} disabled={!canGoForward} title="Mes siguiente">
              <ChevronRight size={18} />
            </NavButton>
          </MonthNav>
        </HeaderRightControls>
      </PageHeader>

      {/* Tarjetas de resumen */}
      <SummaryGrid>
        <SummaryCard $color="#22c55e">
          <SummaryIcon $color="#22c55e"><ShoppingCart size={20} /></SummaryIcon>
          <SummaryData>
            <SummaryValue>{summary.totalCompras}</SummaryValue>
            <SummaryLabel>Compras</SummaryLabel>
          </SummaryData>
        </SummaryCard>

        <SummaryCard $color="#f43f5e">
          <SummaryIcon $color="#f43f5e"><TrendingDown size={20} /></SummaryIcon>
          <SummaryData>
            <SummaryValue>{summary.totalVentas}</SummaryValue>
            <SummaryLabel>Ventas</SummaryLabel>
          </SummaryData>
        </SummaryCard>

        <SummaryCard $color="#a78bfa">
          <SummaryIcon $color="#a78bfa"><Layers size={20} /></SummaryIcon>
          <SummaryData>
            <SummaryValue>{summary.totalMov}</SummaryValue>
            <SummaryLabel>Total movimientos</SummaryLabel>
          </SummaryData>
        </SummaryCard>

        {exitInsightStats.evaluated > 0 && (
          <SummaryCard $color="#38bdf8">
            <SummaryIcon $color="#38bdf8"><ShieldCheck size={20} /></SummaryIcon>
            <SummaryData>
              <SummaryValue>{exitInsightStats.savedCount}/{exitInsightStats.evaluated}</SummaryValue>
              <SummaryLabel>Salidas que evitaron baja ({windowDays}d)</SummaryLabel>
            </SummaryData>
          </SummaryCard>
        )}
      </SummaryGrid>

      {/* Sin movimientos */}
      {summary.totalMov === 0 ? (
        <EmptyState>
          <BarChart2 size={48} color="#334155" />
          <EmptyTitle>Sin movimientos este mes</EmptyTitle>
          <EmptyDesc>
            No se registraron compras ni ventas en {MONTHS_ES[viewMonth]} {viewYear}.
          </EmptyDesc>
        </EmptyState>
      ) : (
        <TwoColumns>
          {/* ── Compras (sin Insights) ── */}
          <Section>
            <SectionHeader $type="buy">
              <ArrowUpRight size={18} />
              Compras ({summary.totalCompras})
            </SectionHeader>

            <AnimatePresence>
              {compras.length === 0 ? (
                <EmptySection>Sin compras este mes</EmptySection>
              ) : (
                compras.map((t, i) => (
                  <MovCard
                    key={`buy-${t.id || i}`}
                    $type="buy"
                    as={motion.div}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: i * 0.04 }}
                  >
                    <MovTop>
                      <MovSymbol>{t.symbol}</MovSymbol>
                      <TypeBadge $type="buy">COMPRA</TypeBadge>
                    </MovTop>
                    <MovDetails>
                      <MovRow>
                        <MovLabel>Precio entrada</MovLabel>
                        <MovValue>{formatPrice(t.entry_price)}</MovValue>
                      </MovRow>
                      <MovRow>
                        <MovLabel>Fecha</MovLabel>
                        <MovValue>{formatDate(t.createdAt || t.created_at)}</MovValue>
                      </MovRow>
                      {t.notes && (
                        <MovRow>
                          <MovLabel>Notas</MovLabel>
                          <MovNotes>{t.notes}</MovNotes>
                        </MovRow>
                      )}
                    </MovDetails>
                  </MovCard>
                ))
              )}
            </AnimatePresence>
          </Section>

          {/* ── Ventas (con Insight de ventana fija + índice subyacente) ── */}
          <Section>
            <SectionHeader $type="sell">
              <ArrowDownRight size={18} />
              Ventas ({summary.totalVentas})
            </SectionHeader>

            <AnimatePresence>
              {ventas.length === 0 ? (
                <EmptySection>Sin ventas este mes</EmptySection>
              ) : (
                ventas.map((t, i) => {
                  const pct = calcPctGain(t.entry_price, t.exit_price);
                  return (
                    <MovCard
                      key={`sell-${t.id || i}`}
                      $type="sell"
                      as={motion.div}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.25, delay: i * 0.04 }}
                    >
                      <MovTop>
                        <MovSymbol>{t.symbol}</MovSymbol>
                        <TypeBadge $type="sell">VENTA</TypeBadge>
                      </MovTop>
                      <MovDetails>
                        <MovRow>
                          <MovLabel>Precio entrada</MovLabel>
                          <MovValue>{formatPrice(t.entry_price)}</MovValue>
                        </MovRow>
                        <MovRow>
                          <MovLabel>Precio salida</MovLabel>
                          <MovValue>{formatPrice(t.exit_price)}</MovValue>
                        </MovRow>
                        {pct !== null && (
                          <MovRow>
                            <MovLabel>Ganancia %</MovLabel>
                            <PctValue $positive={pct >= 0}>
                              {pct >= 0 ? '+' : ''}{pct.toFixed(2)}%
                            </PctValue>
                          </MovRow>
                        )}

                        <MovRow>
                          <MovLabel>Fecha cierre</MovLabel>
                          <MovValue>{formatDate(t.closedAt || t.closed_at)}</MovValue>
                        </MovRow>
                        {t.notes && (
                          <MovRow>
                            <MovLabel>Notas</MovLabel>
                            <MovNotes>{t.notes}</MovNotes>
                          </MovRow>
                        )}
                      </MovDetails>
                      {renderSellInsight(t)}
                    </MovCard>
                  );
                })
              )}
            </AnimatePresence>
          </Section>
        </TwoColumns>
      )}
    </Container>
  );
};

// ─── Animaciones ─────────────────────────────────────────────────────────────

const spin = keyframes`
  from { transform: rotate(0deg); }
  to   { transform: rotate(360deg); }
`;

const SpinIcon = styled(RefreshCw)`
  animation: ${spin} 1s linear infinite;
  color: ${colors.primary};
`;

// ─── Estilos ─────────────────────────────────────────────────────────────────

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2rem;
  animation: fadeInUp 0.4s ease-out;

  @keyframes fadeInUp {
    from { opacity: 0; transform: translateY(12px); }
    to   { opacity: 1; transform: translateY(0); }
  }
`;

const PageHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 1.5rem;
`;

const HeaderLeft = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
`;

const HeaderTitle = styled.h2`
  font-family: 'Unbounded', sans-serif;
  font-size: 1.6rem;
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
  font-size: 0.92rem;
`;

/* ── Navegación de meses y selector de ventana ── */
const HeaderRightControls = styled.div`
  display: flex;
  align-items: center;
  gap: 0.65rem;
  flex-wrap: wrap;
`;

const WindowToggleGroup = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.09);
  border-radius: 10px;
  padding: 0.25rem 0.35rem 0.25rem 0.65rem;
`;

const WindowToggleLabel = styled.span`
  font-size: 0.72rem;
  font-weight: 600;
  color: #94a3b8;
  margin-right: 0.2rem;
`;

const WindowToggleBtn = styled.button`
  border: none;
  border-radius: 7px;
  padding: 0.32rem 0.6rem;
  font-family: monospace;
  font-size: 0.76rem;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.16s ease;
  background: ${(p) => (p.$active ? 'rgba(56, 189, 248, 0.22)' : 'transparent')};
  color: ${(p) => (p.$active ? '#38bdf8' : '#64748b')};
  box-shadow: ${(p) => (p.$active ? 'inset 0 0 0 1px rgba(56, 189, 248, 0.45)' : 'none')};

  &:hover {
    color: ${(p) => (p.$active ? '#7dd3fc' : '#cbd5e1')};
  }
`;

const RefreshInsightsBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  background: rgba(56, 189, 248, 0.1);
  border: 1px solid rgba(56, 189, 248, 0.28);
  color: #7dd3fc;
  padding: 0.52rem 0.85rem;
  border-radius: 10px;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.18s ease;

  &:hover:not(:disabled) {
    background: rgba(56, 189, 248, 0.18);
    color: #ffffff;
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .spin {
    animation: ${spin} 1s linear infinite;
  }
`;

const MonthNav = styled.div`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
  border-radius: 12px;
  padding: 0.5rem 1rem;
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
  transition: color 0.2s, background 0.2s;

  &:hover:not(:disabled) {
    color: white;
    background: rgba(255, 255, 255, 0.08);
  }
`;

const MonthLabel = styled.div`
  font-family: 'Unbounded', sans-serif;
  font-size: 0.9rem;
  font-weight: 600;
  color: ${(p) => (p.$current ? '#22c55e' : 'white')};
  min-width: 160px;
  text-align: center;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
`;

const CurrentBadge = styled.span`
  background: rgba(34, 197, 94, 0.15);
  color: #22c55e;
  font-size: 0.6rem;
  font-weight: 700;
  padding: 0.1rem 0.4rem;
  border-radius: 4px;
  letter-spacing: 0.05em;
`;

/* ── Resumen ── */
const SummaryGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 1rem;
`;

const SummaryCard = styled.div`
  background: rgba(15, 23, 42, 0.7);
  border: 1px solid ${(p) => withOpacity(p.$color, 0.25)};
  border-radius: 12px;
  padding: 1.25rem;
  display: flex;
  align-items: center;
  gap: 1rem;
  transition: transform 0.2s, box-shadow 0.2s;

  &:hover {
    transform: translateY(-2px);
    box-shadow: 0 8px 20px -4px ${(p) => withOpacity(p.$color, 0.2)};
  }
`;

const SummaryIcon = styled.div`
  background: ${(p) => withOpacity(p.$color, 0.15)};
  color: ${(p) => p.$color};
  width: 40px;
  height: 40px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
`;

const SummaryData = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
`;

const SummaryValue = styled.div`
  font-family: 'Unbounded', sans-serif;
  font-size: 1.4rem;
  font-weight: 700;
  color: ${(p) => (p.$pnl !== undefined ? (p.$pnl >= 0 ? '#22c55e' : '#f43f5e') : 'white')};
`;

const SummaryLabel = styled.div`
  font-size: 0.75rem;
  color: #64748b;
  font-weight: 500;
`;

/* ── Dos columnas ── */
const TwoColumns = styled.div`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1.5rem;

  @media (max-width: 900px) {
    grid-template-columns: 1fr;
  }
`;

const Section = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
`;

const SectionHeader = styled.div`
  font-family: 'Unbounded', sans-serif;
  font-size: 0.9rem;
  font-weight: 700;
  color: ${(p) => (p.$type === 'buy' ? '#22c55e' : '#f43f5e')};
  background: ${(p) => (p.$type === 'buy' ? 'rgba(34,197,94,0.08)' : 'rgba(244,63,94,0.08)')};
  border: 1px solid ${(p) => (p.$type === 'buy' ? 'rgba(34,197,94,0.2)' : 'rgba(244,63,94,0.2)')};
  border-radius: 10px;
  padding: 0.75rem 1rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  letter-spacing: 0.03em;
`;

const EmptySection = styled.div`
  color: #475569;
  font-size: 0.9rem;
  text-align: center;
  padding: 2rem;
  border: 1px dashed rgba(255, 255, 255, 0.06);
  border-radius: 10px;
`;

/* ── Tarjeta de movimiento ── */
const MovCard = styled.div`
  background: rgba(15, 23, 42, 0.6);
  border: 1px solid ${(p) => (p.$type === 'buy' ? 'rgba(34,197,94,0.12)' : 'rgba(244,63,94,0.12)')};
  border-radius: 10px;
  padding: 1rem 1.1rem;
  transition: all 0.2s ease;

  &:hover {
    background: rgba(30, 41, 59, 0.8);
    transform: translateX(3px);
    border-color: ${(p) => (p.$type === 'buy' ? 'rgba(34,197,94,0.3)' : 'rgba(244,63,94,0.3)')};
  }
`;

const MovTop = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.75rem;
`;

const MovSymbol = styled.span`
  font-family: 'Unbounded', sans-serif;
  font-size: 1.05rem;
  font-weight: 700;
  color: white;
`;

const TypeBadge = styled.span`
  background: ${(p) => (p.$type === 'buy' ? 'rgba(34,197,94,0.15)' : 'rgba(244,63,94,0.15)')};
  color: ${(p) => (p.$type === 'buy' ? '#22c55e' : '#f43f5e')};
  font-size: 0.65rem;
  font-weight: 700;
  padding: 0.2rem 0.5rem;
  border-radius: 5px;
  letter-spacing: 0.07em;
`;

const MovDetails = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
`;

const MovRow = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
`;

const MovLabel = styled.span`
  color: #64748b;
  font-size: 0.8rem;
`;

const MovValue = styled.span`
  color: #cbd5e1;
  font-size: 0.85rem;
  font-weight: 500;
`;

const MovNotes = styled.span`
  color: #94a3b8;
  font-size: 0.78rem;
  font-style: italic;
  text-align: right;
  max-width: 160px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const PctValue = styled.span`
  font-size: 0.85rem;
  font-weight: 700;
  color: ${(p) => (p.$positive ? '#22c55e' : '#f43f5e')};
`;

/* ── Apartado Insights post-salida ── */
const insightPalette = {
  positive: {
    bg: 'rgba(16, 185, 129, 0.08)',
    border: 'rgba(52, 211, 153, 0.26)',
    text: '#34d399',
    pillBg: 'rgba(16, 185, 129, 0.16)',
  },
  warning: {
    bg: 'rgba(245, 158, 11, 0.08)',
    border: 'rgba(251, 191, 36, 0.28)',
    text: '#fbbf24',
    pillBg: 'rgba(245, 158, 11, 0.16)',
  },
  warning_strong: {
    bg: 'rgba(249, 115, 22, 0.1)',
    border: 'rgba(251, 146, 60, 0.34)',
    text: '#fb923c',
    pillBg: 'rgba(249, 115, 22, 0.18)',
  },
  neutral: {
    bg: 'rgba(148, 163, 184, 0.06)',
    border: 'rgba(148, 163, 184, 0.16)',
    text: '#94a3b8',
    pillBg: 'rgba(148, 163, 184, 0.14)',
  },
};

const InsightBox = styled.div`
  margin-top: 0.85rem;
  padding: 0.72rem 0.85rem;
  border-radius: 9px;
  background: ${(p) => (insightPalette[p.$tone] || insightPalette.neutral).bg};
  border: 1px solid ${(p) => (insightPalette[p.$tone] || insightPalette.neutral).border};
  display: flex;
  flex-direction: column;
  gap: 0.42rem;
`;

const InsightTop = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.45rem;
`;

const InsightTag = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-family: monospace;
  font-size: 0.65rem;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: ${(p) => (insightPalette[p.$tone] || insightPalette.neutral).text};
`;

const PhaseBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.24rem;
  font-family: monospace;
  font-size: 0.62rem;
  font-weight: 600;
  letter-spacing: 0.02em;
  padding: 0.1rem 0.42rem;
  border-radius: 6px;
  background: ${(p) => (p.$final ? 'rgba(148, 163, 184, 0.14)' : 'rgba(56, 189, 248, 0.14)')};
  color: ${(p) => (p.$final ? '#cbd5e1' : '#7dd3fc')};
`;

const InsightPill = styled.span`
  font-family: monospace;
  font-size: 0.62rem;
  font-weight: 700;
  letter-spacing: 0.05em;
  padding: 0.14rem 0.45rem;
  border-radius: 999px;
  color: ${(p) => (insightPalette[p.$tone] || insightPalette.neutral).text};
  background: ${(p) => (insightPalette[p.$tone] || insightPalette.neutral).pillBg};
`;

const InsightMeta = styled.span`
  font-size: 0.72rem;
  color: #64748b;
`;

const InsightMessage = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 0.45rem;
  font-size: 0.82rem;
  font-weight: 600;
  line-height: 1.38;
  color: ${(p) => (insightPalette[p.$tone] || insightPalette.neutral).text};
`;

const VsBenchmarkInline = styled.span`
  font-family: monospace;
  font-size: 0.75rem;
  font-weight: 600;
  color: #cbd5e1;
  opacity: 0.92;
  cursor: help;
`;

const InsightFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.4rem;
  padding-top: 0.2rem;
  border-top: 1px solid rgba(255, 255, 255, 0.05);
`;

const FooterPrices = styled.div`
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-family: monospace;
  font-size: 0.71rem;
  color: #94a3b8;

  strong {
    color: #e2e8f0;
  }
`;

const ExtremeChip = styled.span`
  font-family: monospace;
  font-size: 0.67rem;
  color: #94a3b8;
  background: rgba(15, 23, 42, 0.55);
  border: 1px solid rgba(148, 163, 184, 0.16);
  padding: 0.12rem 0.45rem;
  border-radius: 6px;
`;

/* ── Estados vacíos/carga ── */
const EmptyState = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 280px;
  gap: 1rem;
  text-align: center;
`;

const EmptyTitle = styled.h3`
  font-family: 'Unbounded', sans-serif;
  font-size: 1.2rem;
  color: #475569;
  margin: 0;
`;

const EmptyDesc = styled.p`
  color: #334155;
  font-size: 0.9rem;
  margin: 0;
  max-width: 360px;
`;

const LoadingContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 300px;
  color: #94a3b8;
  gap: 1rem;
`;

const ErrorContainer = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 300px;
  color: #f43f5e;
  gap: 1rem;
`;

export default MonthlyMovements;
