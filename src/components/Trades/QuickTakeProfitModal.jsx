// components/Trades/QuickTakeProfitModal.jsx - Modal rápido para fijar Take Profit
import React, { useState, useEffect, useMemo } from 'react';
import styled from 'styled-components';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Target, Check, Trash2 } from 'lucide-react';
import TickerLogo from './TickerLogo';

const Overlay = styled(motion.div)`
  position: fixed;
  inset: 0;
  background: rgba(2, 6, 23, 0.72);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1200;
  padding: 1rem;
`;

const ModalCard = styled(motion.div)`
  width: 100%;
  max-width: 420px;
  background: linear-gradient(165deg, #1e293b 0%, #0f172a 100%);
  border: 1px solid rgba(52, 211, 153, 0.28);
  border-radius: 16px;
  padding: 1.4rem;
  box-shadow: 0 24px 50px -12px rgba(2, 6, 23, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.04);
  color: white;
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1.15rem;
`;

const TitleGroup = styled.div`
  display: flex;
  align-items: center;
  gap: 0.7rem;
`;

const TitleCol = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
`;

const Title = styled.h3`
  margin: 0;
  font-family: 'Unbounded', sans-serif;
  font-size: 1.02rem;
  font-weight: 700;
  color: white;
  display: flex;
  align-items: center;
  gap: 0.4rem;
`;

const Sub = styled.span`
  font-family: monospace;
  font-size: 0.75rem;
  color: #94a3b8;
`;

const CloseBtn = styled.button`
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(148, 163, 184, 0.16);
  color: #94a3b8;
  width: 32px;
  height: 32px;
  border-radius: 9px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all 0.18s ease;

  &:hover {
    background: rgba(255, 255, 255, 0.12);
    color: white;
  }
`;

const RefStrip = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
  margin-bottom: 1rem;
  padding: 0.65rem 0.75rem;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(148, 163, 184, 0.12);
`;

const RefCell = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
`;

const RefLabel = styled.span`
  font-size: 0.66rem;
  color: #64748b;
  font-family: 'Unbounded', sans-serif;
`;

const RefVal = styled.span`
  font-size: 0.82rem;
  font-weight: 700;
  font-family: monospace;
  color: ${(p) => p.$color || '#e2e8f0'};
`;

const PresetsRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-bottom: 0.95rem;
`;

const PresetChip = styled.button`
  background: rgba(16, 185, 129, 0.1);
  border: 1px solid rgba(52, 211, 153, 0.25);
  color: #6ee7b7;
  padding: 0.34rem 0.58rem;
  border-radius: 8px;
  font-family: monospace;
  font-size: 0.74rem;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.16s ease;

  &:hover {
    background: rgba(16, 185, 129, 0.22);
    border-color: rgba(52, 211, 153, 0.55);
    color: #ffffff;
  }
`;

const FieldLabel = styled.label`
  display: block;
  font-family: 'Unbounded', sans-serif;
  font-size: 0.78rem;
  font-weight: 600;
  color: #cbd5e1;
  margin-bottom: 0.45rem;
`;

const Input = styled.input`
  width: 100%;
  box-sizing: border-box;
  padding: 0.78rem 0.9rem;
  border-radius: 10px;
  background: rgba(15, 23, 42, 0.85);
  border: 1.5px solid rgba(52, 211, 153, 0.35);
  color: white;
  font-family: 'Unbounded', sans-serif;
  font-size: 1.05rem;
  font-weight: 600;
  transition: border-color 0.2s ease, box-shadow 0.2s ease;

  &:focus {
    outline: none;
    border-color: #34d399;
    box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.16);
  }
`;

const PreviewLine = styled.div`
  margin-top: 0.55rem;
  min-height: 1.2rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
  font-family: monospace;
  font-size: 0.76rem;
  color: #94a3b8;
`;

const ErrorText = styled.div`
  margin-top: 0.55rem;
  font-size: 0.78rem;
  color: #f87171;
  font-family: 'Unbounded', sans-serif;
`;

const Actions = styled.div`
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.55rem;
  margin-top: 1.2rem;
`;

const ActionBtn = styled.button`
  padding: 0.65rem 1rem;
  border-radius: 10px;
  font-family: 'Unbounded', sans-serif;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  transition: all 0.18s ease;

  &.primary {
    background: linear-gradient(135deg, #10b981, #059669);
    border: 1px solid rgba(110, 231, 183, 0.35);
    color: white;

    &:hover:not(:disabled) {
      filter: brightness(1.08);
    }
  }

  &.ghost {
    background: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(148, 163, 184, 0.18);
    color: #cbd5e1;

    &:hover:not(:disabled) {
      background: rgba(255, 255, 255, 0.1);
      color: white;
    }
  }

  &.clear {
    margin-right: auto;
    background: rgba(239, 68, 68, 0.08);
    border: 1px solid rgba(248, 113, 113, 0.24);
    color: #f87171;

    &:hover:not(:disabled) {
      background: rgba(239, 68, 68, 0.18);
    }
  }

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
`;

const getAttr = (trade, key) => (trade?.attributes ? trade.attributes[key] : trade?.[key]);

const QuickTakeProfitModal = ({
  isOpen,
  onClose,
  trade,
  currentPrice,
  logoUrl,
  isBond = false,
  onSave,
}) => {
  const symbol = getAttr(trade, 'symbol') || '';
  const tradeType = getAttr(trade, 'type') || 'buy';
  const isBuy = tradeType !== 'sell';
  const entryPrice = parseFloat(getAttr(trade, 'entry_price')) || 0;
  const stopLoss = parseFloat(getAttr(trade, 'stop_loss')) || 0;
  const existingTp = parseFloat(getAttr(trade, 'take_profit')) || 0;

  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen && trade) {
      setValue(existingTp > 0 ? String(existingTp) : '');
      setError('');
      setSaving(false);
    }
  }, [isOpen, trade, existingTp]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const decimals = isBond ? 4 : 2;
  const basePrice = currentPrice > 0 ? currentPrice : entryPrice;

  const presets = useMemo(() => {
    const items = [];
    if (basePrice > 0) {
      const sign = isBuy ? 1 : -1;
      for (const pct of [10, 15, 20, 30]) {
        const target = basePrice * (1 + (sign * pct) / 100);
        if (target > 0) {
          items.push({
            label: `${isBuy ? '+' : '-'}${pct}%`,
            price: Number(target.toFixed(decimals)),
          });
        }
      }
    }
    if (entryPrice > 0 && stopLoss > 0) {
      const risk = isBuy ? entryPrice - stopLoss : stopLoss - entryPrice;
      if (risk > 0) {
        for (const mult of [2, 3]) {
          const target = isBuy ? entryPrice + risk * mult : entryPrice - risk * mult;
          if (target > 0) {
            items.push({
              label: `${mult}R`,
              price: Number(target.toFixed(decimals)),
            });
          }
        }
      }
    }
    return items;
  }, [basePrice, entryPrice, stopLoss, isBuy, decimals]);

  const preview = useMemo(() => {
    const tp = parseFloat(value);
    if (!(tp > 0) || !(entryPrice > 0)) return null;
    const movePct = isBuy
      ? ((tp - entryPrice) / entryPrice) * 100
      : ((entryPrice - tp) / entryPrice) * 100;

    let rr = null;
    if (stopLoss > 0) {
      const risk = isBuy ? entryPrice - stopLoss : stopLoss - entryPrice;
      const reward = isBuy ? tp - entryPrice : entryPrice - tp;
      if (risk > 0 && reward > 0) rr = reward / risk;
    }
    return { movePct, rr };
  }, [value, entryPrice, stopLoss, isBuy]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const parsed = parseFloat(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Ingresá un precio objetivo mayor a 0.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave(trade.id, Number(parsed.toFixed(decimals)));
      onClose();
    } catch (err) {
      setError(err?.message || 'No se pudo guardar el Take Profit.');
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    setSaving(true);
    setError('');
    try {
      await onSave(trade.id, null);
      onClose();
    } catch (err) {
      setError(err?.message || 'No se pudo quitar el Take Profit.');
    } finally {
      setSaving(false);
    }
  };

  const fmt = (v) =>
    v > 0
      ? `$${Number(v).toLocaleString('es-AR', {
          minimumFractionDigits: 2,
          maximumFractionDigits: decimals,
        })}`
      : '—';

  return (
    <AnimatePresence>
      {isOpen && trade && (
        <Overlay
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <ModalCard
            initial={{ opacity: 0, scale: 0.94, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 8 }}
            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
            onClick={(e) => e.stopPropagation()}
          >
            <Header>
              <TitleGroup>
                <TickerLogo symbol={symbol} logoUrl={logoUrl} size={40} interactive={false} />
                <TitleCol>
                  <Title>
                    <Target size={16} color="#34d399" />
                    Take Profit · {symbol}
                  </Title>
                  <Sub>Configuración rápida ({isBuy ? 'LONG' : 'SHORT'})</Sub>
                </TitleCol>
              </TitleGroup>
              <CloseBtn type="button" onClick={onClose} aria-label="Cerrar">
                <X size={16} />
              </CloseBtn>
            </Header>

            <RefStrip>
              <RefCell>
                <RefLabel>Entrada</RefLabel>
                <RefVal>{fmt(entryPrice)}</RefVal>
              </RefCell>
              <RefCell>
                <RefLabel>Actual</RefLabel>
                <RefVal $color="#38bdf8">{fmt(currentPrice)}</RefVal>
              </RefCell>
              <RefCell>
                <RefLabel>Stop Loss</RefLabel>
                <RefVal $color={stopLoss > 0 ? '#f87171' : '#64748b'}>{fmt(stopLoss)}</RefVal>
              </RefCell>
            </RefStrip>

            {presets.length > 0 && (
              <PresetsRow>
                {presets.map((p) => (
                  <PresetChip
                    key={p.label}
                    type="button"
                    onClick={() => setValue(String(p.price))}
                    title={`Fijar en $${p.price}`}
                  >
                    {p.label} · ${p.price}
                  </PresetChip>
                ))}
              </PresetsRow>
            )}

            <form onSubmit={handleSubmit}>
              <FieldLabel htmlFor="quick-tp-input">Precio objetivo (USD)</FieldLabel>
              <Input
                id="quick-tp-input"
                type="number"
                step={isBond ? 'any' : '0.01'}
                placeholder="0.00"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                autoFocus
                required
              />

              <PreviewLine>
                {preview ? (
                  <>
                    <span style={{ color: preview.movePct >= 0 ? '#4ade80' : '#f87171', fontWeight: 700 }}>
                      {preview.movePct >= 0 ? '+' : ''}
                      {preview.movePct.toFixed(2)}% desde entrada
                    </span>
                    {preview.rr !== null && (
                      <span
                        style={{
                          color: preview.rr >= 2 ? '#34d399' : preview.rr >= 1 ? '#fbbf24' : '#f87171',
                          fontWeight: 700,
                        }}
                      >
                        R:R 1 : {preview.rr.toFixed(2)}
                      </span>
                    )}
                  </>
                ) : (
                  <span>Elegí un preset arriba o ingresá tu precio objetivo</span>
                )}
              </PreviewLine>

              {error && <ErrorText>{error}</ErrorText>}

              <Actions>
                {existingTp > 0 && (
                  <ActionBtn
                    type="button"
                    className="clear"
                    onClick={handleClear}
                    disabled={saving}
                    title="Eliminar Take Profit"
                  >
                    <Trash2 size={14} />
                    Quitar
                  </ActionBtn>
                )}
                <ActionBtn type="button" className="ghost" onClick={onClose} disabled={saving}>
                  Cancelar
                </ActionBtn>
                <ActionBtn type="submit" className="primary" disabled={saving}>
                  <Check size={15} />
                  {saving ? 'Guardando…' : 'Guardar'}
                </ActionBtn>
              </Actions>
            </form>
          </ModalCard>
        </Overlay>
      )}
    </AnimatePresence>
  );
};

export default QuickTakeProfitModal;
