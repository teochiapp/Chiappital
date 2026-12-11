import React, { useState, useRef, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import styled, { keyframes } from 'styled-components';
import {
  Search,
  DollarSign,
  Percent,
  Shield,
  Target,
  BookOpen,
  RefreshCw,
  CheckCircle2,
  Scale,
} from 'lucide-react';
import SymbolSearch from '../common/SymbolSearch';
import TickerLogo from './TickerLogo';
import priceService from '../../services/priceService';
import { colors } from '../../styles/colors';
import { getAllCountries, getAllSectors } from '../../config/marketData';

// Helper function para convertir valores de estrategia a nombres legibles
export const getStrategyDisplayName = (strategyValue) => {
  if (!strategyValue) return 'N/A';
  
  const strategyMap = {
    'day_trading': 'Day Trading',
    'swing_trading': 'Swing Trading', 
    'largo_plazo': 'Largo Plazo'
  };
  
  return strategyMap[strategyValue] || strategyValue;
};

const FormContainer = styled.div`
  background: #1e293b;
  padding: 2rem;
  border-radius: 12px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
  margin-bottom: 2rem;
  border: 1px solid rgba(255, 255, 255, 0.1);
`;

const FormTitle = styled.h2`
  font-size: 1.8rem;
  font-weight: 600;
  font-family: 'Unbounded', sans-serif;
  color: white;
  margin: 0 0 1.5rem 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
`;

const FormGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 1.5rem;
  margin-bottom: 1.5rem;

  @media (max-width: 1024px) {
    grid-template-columns: repeat(2, 1fr);
  }

  @media (max-width: 768px) {
    grid-template-columns: 1fr;
  }
`;

const FormGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`;

const Label = styled.label`
  font-weight: 600;
  font-family: 'Unbounded', sans-serif;
  color: #e2e8f0;
  font-size: 0.9rem;
  display: flex;
  align-items: center;
  gap: 0.5rem;
`;

const Input = styled.input`
  padding: 0.75rem;
  background: rgba(255, 255, 255, 0.05);
  border: 2px solid rgba(255, 255, 255, 0.1);
  color: white;
  border-radius: 8px;
  font-size: 1rem;
  font-family: 'Unbounded', sans-serif;
  transition: border-color 0.2s ease;

  &:focus {
    outline: none;
    border-color: #3498db;
  }

  &::placeholder {
    color: #bdc3c7;
  }
`;

const Select = styled.select`
  padding: 0.75rem;
  background: #1e293b;
  border: 2px solid rgba(255, 255, 255, 0.1);
  color: white;
  border-radius: 8px;
  font-size: 1rem;
  font-family: 'Unbounded', sans-serif;
  transition: border-color 0.2s ease;

  &:focus {
    outline: none;
    border-color: #3498db;
  }
`;



const ButtonGroup = styled.div`
  display: flex;
  gap: 1rem;
  justify-content: flex-end;

  @media (max-width: 480px) {
    flex-direction: column;
    button { width: 100%; margin-top: 0; }
  }
`;

const Button = styled.button`
  padding: 0.75rem 1.5rem;
  border-radius: 8px;
  font-size: 1rem;
  margin-top: 1rem;
  font-weight: 500;
  font-family: 'Unbounded', sans-serif;
  cursor: pointer;
  transition: all 0.3s ease;
  border: none;

  &.primary {
    background: ${colors.primary};
    color: white;

    &:hover {
      background: ${colors.primaryDark};
    }

    &:disabled {
      background: ${colors.gray[400]};
      cursor: not-allowed;
    }
  }

  &.secondary {
    background: transparent;
    color: #94a3b8;
    border: 2px solid rgba(255, 255, 255, 0.1);

    &:hover {
      background: rgba(255, 255, 255, 0.05);
      color: white;
    }
  }
`;

const SuccessMessage = styled.div`
  background: #d4edda;
  color: #155724;
  padding: 1rem;
  border-radius: 8px;
  margin-bottom: 1rem;
  font-family: 'Unbounded', sans-serif;
  font-weight: 500;
`;

const ErrorMessage = styled.div`
  background: #f8d7da;
  color: #721c24;
  padding: 1rem;
  border-radius: 8px;
  margin-bottom: 1rem;
  font-family: 'Unbounded', sans-serif;
  font-weight: 500;
`;

const InfoBox = styled.div`
  background: #e3f2fd;
  color: #1565c0;
  padding: 1rem;
  border-radius: 8px;
  margin-bottom: 1.5rem;
  font-family: 'Unbounded', sans-serif;
  font-weight: 500;
  font-size: 0.9rem;
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
`;

const SelectedSymbolInfo = styled.div`
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 6px;
  margin-top: 0.5rem;
`;

const SymbolIcon = styled.div`
  font-size: 1.5rem;
  display: flex;
  align-items: center;
  justify-content: center;
`;

const SymbolDetails = styled.div`
  flex: 1;
`;

const SymbolTitle = styled.div`
  font-family: 'Unbounded', sans-serif;
  font-weight: 600;
  font-size: 0.9rem;
  color: white;
  margin-bottom: 0.2rem;
`;

const SymbolSubtitle = styled.div`
  font-family: 'Unbounded', sans-serif;
  font-size: 0.75rem;
  color: #94a3b8;
`;

const spin = keyframes`
  from { transform: rotate(0deg); }
  to   { transform: rotate(360deg); }
`;

const LabelRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
`;

const PriceRefreshMini = styled.button`
  background: rgba(56, 189, 248, 0.1);
  border: 1px solid rgba(56, 189, 248, 0.25);
  color: #7dd3fc;
  border-radius: 6px;
  padding: 0.22rem 0.48rem;
  font-family: monospace;
  font-size: 0.68rem;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  transition: all 0.18s ease;

  &:hover:not(:disabled) {
    background: rgba(56, 189, 248, 0.2);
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

const PriceHint = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  font-family: monospace;
  font-size: 0.72rem;
  color: ${(p) => (p.$tone === 'ok' ? '#34d399' : p.$tone === 'loading' ? '#38bdf8' : '#94a3b8')};
`;

const RiskRewardBanner = styled(motion.div)`
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem;
  padding: 0.85rem 1.05rem;
  border-radius: 10px;
  background: ${(p) =>
    p.$ratio >= 2
      ? 'rgba(16, 185, 129, 0.08)'
      : p.$ratio >= 1
        ? 'rgba(245, 158, 11, 0.08)'
        : 'rgba(244, 63, 94, 0.08)'};
  border: 1px solid
    ${(p) =>
      p.$ratio >= 2
        ? 'rgba(52, 211, 153, 0.28)'
        : p.$ratio >= 1
          ? 'rgba(251, 191, 36, 0.28)'
          : 'rgba(248, 113, 113, 0.28)'};
`;

const RRTitle = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-family: 'Unbounded', sans-serif;
  font-size: 0.82rem;
  font-weight: 600;
  color: #e2e8f0;
`;

const RRMetrics = styled.div`
  display: flex;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;
  font-family: monospace;
  font-size: 0.8rem;
`;

const RRMetric = styled.span`
  color: ${(p) => p.$color || '#cbd5e1'};
  font-weight: 700;
`;

const formatAutoPrice = (price, isBond = false) => {
  const num = Number(price);
  if (!Number.isFinite(num) || num <= 0) return '';
  const decimals = isBond ? (num < 10 ? 4 : 2) : 2;
  return String(Number(num.toFixed(decimals)));
};

const TradeForm = ({ onTradeAdded }) => {
  const [formData, setFormData] = useState({
    symbol: '',
    symbolData: null, // Datos completos del símbolo seleccionado
    type: 'buy',
    entryPrice: '',
    entryPriceArs: '',
    portfolioPercentage: '',
    stopLoss: '',
    takeProfit: '',
    customCountry: '',
    customSector: ''
  });

  const [loading, setLoading] = useState(false);
  const [priceLoading, setPriceLoading] = useState(false);
  const [priceStatus, setPriceStatus] = useState(null); // { tone: 'ok'|'loading'|'info', text: string }
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const priceReqIdRef = useRef(0);
  const entryManuallyEditedRef = useRef(false);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    if (name === 'entryPrice') {
      entryManuallyEditedRef.current = true;
    }
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const fetchAndPrefillPrice = async (symbol, { force = false, isBond = false } = {}) => {
    const clean = String(symbol || '').trim().toUpperCase();
    if (!clean) return;
    const reqId = ++priceReqIdRef.current;
    setPriceLoading(true);
    setPriceStatus({ tone: 'loading', text: `Obteniendo precio actual de ${clean}…` });
    try {
      const livePrice = await priceService.getCurrentPrice(clean, force);
      if (reqId !== priceReqIdRef.current) return;
      if (livePrice && Number(livePrice) > 0) {
        const formatted = formatAutoPrice(livePrice, isBond);
        if (force || !entryManuallyEditedRef.current) {
          setFormData(prev => (prev.symbol === clean ? { ...prev, entryPrice: formatted } : prev));
        }
        setPriceStatus({ tone: 'ok', text: `Precio actual cargado ($${formatted}) · editable` });
      } else {
        setPriceStatus({ tone: 'info', text: 'Sin cotización automática · ingresá el precio manualmente' });
      }
    } catch {
      if (reqId !== priceReqIdRef.current) return;
      setPriceStatus({ tone: 'info', text: 'Sin cotización automática · ingresá el precio manualmente' });
    } finally {
      if (reqId === priceReqIdRef.current) setPriceLoading(false);
    }
  };

  // Manejar selección de símbolo desde el buscador y precargar precio actual
  const handleSymbolSelect = (symbolData) => {
    entryManuallyEditedRef.current = false;
    const immediatePrice = Number(symbolData?.currentPrice);
    const hasImmediate = Number.isFinite(immediatePrice) && immediatePrice > 0;
    const formattedImmediate = hasImmediate
      ? formatAutoPrice(immediatePrice, Boolean(symbolData?.isBond))
      : '';

    setFormData(prev => ({
      ...prev,
      symbol: symbolData.symbol,
      symbolData: symbolData,
      entryPrice: hasImmediate ? formattedImmediate : '',
    }));

    if (hasImmediate) {
      priceReqIdRef.current += 1;
      setPriceLoading(false);
      setPriceStatus({ tone: 'ok', text: `Precio actual cargado ($${formattedImmediate}) · editable` });
    } else {
      fetchAndPrefillPrice(symbolData.symbol, { force: false, isBond: Boolean(symbolData?.isBond) });
    }
  };

  const riskReward = useMemo(() => {
    const entry = parseFloat(formData.entryPrice);
    const sl = parseFloat(formData.stopLoss);
    const tp = parseFloat(formData.takeProfit);
    if (!(entry > 0) || !(sl > 0) || !(tp > 0)) return null;
    const isBuy = formData.type !== 'sell';
    const risk = isBuy ? entry - sl : sl - entry;
    const reward = isBuy ? tp - entry : entry - tp;
    if (!(risk > 0) || !(reward > 0)) return null;
    return {
      riskPct: (risk / entry) * 100,
      rewardPct: (reward / entry) * 100,
      ratio: reward / risk,
    };
  }, [formData.entryPrice, formData.stopLoss, formData.takeProfit, formData.type]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      // Validar datos requeridos
      if (!formData.symbol || !formData.entryPrice) {
        throw new Error('Por favor completa el símbolo y precio de entrada');
      }

      const tradeData = {
        symbol: formData.symbol,
        type: formData.type,
        entry_price: parseFloat(formData.entryPrice),
        entry_price_ars: formData.entryPriceArs ? parseFloat(formData.entryPriceArs) : null,
        portfolio_percentage: formData.portfolioPercentage ? parseFloat(formData.portfolioPercentage) : null,
        stop_loss: formData.stopLoss ? parseFloat(formData.stopLoss) : null,
        take_profit: formData.takeProfit ? parseFloat(formData.takeProfit) : null,
        custom_country: formData.symbolData?.isCustom ? formData.customCountry : null,
        custom_sector: formData.symbolData?.isCustom ? formData.customSector : null,
        status: 'open'
      };

      // Usar el callback del componente padre
      await onTradeAdded(tradeData);

      setSuccess('Trade registrado exitosamente!');
      
      // Limpiar formulario
      setFormData({
        symbol: '',
        symbolData: null,
        type: 'buy',
        entryPrice: '',
        entryPriceArs: '',
        portfolioPercentage: '',
        stopLoss: '',
        takeProfit: '',
        customCountry: '',
        customSector: ''
      });

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    priceReqIdRef.current += 1;
    entryManuallyEditedRef.current = false;
    setPriceLoading(false);
    setPriceStatus(null);
    setFormData({
      symbol: '',
      symbolData: null,
      type: 'buy',
      entryPrice: '',
      entryPriceArs: '',
      portfolioPercentage: '',
      stopLoss: '',
      takeProfit: '',
      customCountry: '',
      customSector: ''
    });
    setError('');
    setSuccess('');
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
    >
      <FormContainer>
        <FormTitle>
          <BookOpen size={24} />
          Nuevo Trade
        </FormTitle>
        
        
        {success && <SuccessMessage>{success}</SuccessMessage>}
        {error && <ErrorMessage>{error}</ErrorMessage>}

        <form onSubmit={handleSubmit}>
          <FormGrid>
            <FormGroup>
              <Label>
                <Search size={16} />
                Instrumento *
              </Label>
              <SymbolSearch
                onSymbolSelect={handleSymbolSelect}
                onQuoteUpdate={(item) => {
                  setFormData((prev) => {
                    if (prev.symbol !== item.symbol) return prev;
                    const next = { ...prev, symbolData: item };
                    if (!entryManuallyEditedRef.current && item.currentPrice > 0) {
                      const formatted = formatAutoPrice(item.currentPrice, Boolean(item.isBond));
                      next.entryPrice = formatted;
                      setPriceStatus({ tone: 'ok', text: `Precio actual cargado ($${formatted}) · editable` });
                      setPriceLoading(false);
                    }
                    return next;
                  });
                }}
                placeholder="Buscar Apple, AL30, GD30, bonos..."
                initialValue={formData.symbol}
              />
              {formData.symbolData && (
                <SelectedSymbolInfo>
                  <TickerLogo symbol={formData.symbolData.symbol} size={42} />
                  <SymbolDetails>
                    <SymbolTitle>{formData.symbolData.symbol} - {formData.symbolData.name}</SymbolTitle>
                    <SymbolSubtitle>{formData.symbolData.sector} • {formData.symbolData.region} • {formData.symbolData.currency}</SymbolSubtitle>
                    {formData.symbolData.currentPrice > 0 && (
                      <SymbolSubtitle>
                        Última cotización: {formData.symbolData.currentPrice.toLocaleString('es-AR', { maximumFractionDigits: 6 })}
                        {' · '}{formData.symbolData.quoteTime
                          ? new Date(formData.symbolData.quoteTime).toLocaleString('es-AR')
                          : 'Hora no disponible'}
                      </SymbolSubtitle>
                    )}
                    {formData.symbolData.isBond && <SymbolSubtitle>
                      Precio para el portafolio en USD · CompararFondos · Rueda {formData.symbolData.quote?.quoteDate || 'sin fecha'}.
                      {formData.symbolData.quote?.conversion && ` Convertido al MEP de referencia: ${formData.symbolData.quote.exchangeRate}.`}
                      {' '}Usá la misma escala para el precio de entrada. El PnL refleja la variación de precio, sin cupones cobrados.
                      {formData.symbolData.quote?.stale && ' Cotización desactualizada.'}
                    </SymbolSubtitle>}
                  </SymbolDetails>
                </SelectedSymbolInfo>
              )}
            </FormGroup>

            {formData.symbolData?.isCustom && (
              <>
                <FormGroup>
                  <Label htmlFor="customCountry">
                    🌎 País de Origen (Diversificación)
                  </Label>
                  <Select
                    id="customCountry"
                    name="customCountry"
                    value={formData.customCountry}
                    onChange={handleInputChange}
                    required
                  >
                    <option value="">Selecciona un país...</option>
                    {getAllCountries().map(country => (
                      <option key={country.code} value={country.code}>
                        {country.name}
                      </option>
                    ))}
                  </Select>
                </FormGroup>
                
                <FormGroup>
                  <Label htmlFor="customSector">
                    🏭 Sector (Diversificación)
                  </Label>
                  <Select
                    id="customSector"
                    name="customSector"
                    value={formData.customSector}
                    onChange={handleInputChange}
                    required
                  >
                    <option value="">Selecciona un sector...</option>
                    {getAllSectors().map(sector => (
                      <option key={sector.code} value={sector.code}>
                        {sector.name}
                      </option>
                    ))}
                  </Select>
                </FormGroup>
              </>
            )}

            <FormGroup>
              <LabelRow>
                <Label htmlFor="entryPrice">
                  <DollarSign size={16} />
                  Precio de Entrada (USD) *
                </Label>
                {formData.symbol && (
                  <PriceRefreshMini
                    type="button"
                    disabled={priceLoading}
                    onClick={() => {
                      entryManuallyEditedRef.current = false;
                      fetchAndPrefillPrice(formData.symbol, {
                        force: true,
                        isBond: Boolean(formData.symbolData?.isBond),
                      });
                    }}
                    title="Actualizar con el precio actual del sistema"
                  >
                    <RefreshCw size={11} className={priceLoading ? 'spin' : ''} />
                    {priceLoading ? 'Cargando…' : 'Precio actual'}
                  </PriceRefreshMini>
                )}
              </LabelRow>
              <Input
                type="number"
                id="entryPrice"
                name="entryPrice"
                value={formData.entryPrice}
                onChange={handleInputChange}
                placeholder={priceLoading ? 'Obteniendo precio…' : '0.00'}
                step={formData.symbolData?.isBond ? 'any' : '0.01'}
                required
              />
              {priceStatus && (
                <PriceHint $tone={priceStatus.tone}>
                  {priceStatus.tone === 'ok' && <CheckCircle2 size={12} />}
                  <span>{priceStatus.text}</span>
                </PriceHint>
              )}
            </FormGroup>

            <FormGroup>
              <Label htmlFor="portfolioPercentage">
                <Percent size={16} />
                % de Cartera (Opcional)
              </Label>
              <Input
                type="number"
                id="portfolioPercentage"
                name="portfolioPercentage"
                value={formData.portfolioPercentage}
                onChange={handleInputChange}
                placeholder="Ej: 5"
                step="any"
                min="0"
                max="100"
              />
            </FormGroup>

            <FormGroup>
              <Label htmlFor="stopLoss">
                <Shield size={16} />
                Stop Loss
              </Label>
              <Input
                type="number"
                id="stopLoss"
                name="stopLoss"
                value={formData.stopLoss}
                onChange={handleInputChange}
                placeholder="0.00"
                step="0.01"
              />
            </FormGroup>

            <FormGroup>
              <Label htmlFor="takeProfit">
                <Target size={16} />
                Take Profit
              </Label>
              <Input
                type="number"
                id="takeProfit"
                name="takeProfit"
                value={formData.takeProfit}
                onChange={handleInputChange}
                placeholder="0.00"
                step="0.01"
              />
            </FormGroup>

            <AnimatePresence>
              {riskReward && (
                <RiskRewardBanner
                  $ratio={riskReward.ratio}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22 }}
                >
                  <RRTitle>
                    <Scale size={16} color={riskReward.ratio >= 2 ? '#34d399' : riskReward.ratio >= 1 ? '#fbbf24' : '#f87171'} />
                    Relación Riesgo / Beneficio
                  </RRTitle>
                  <RRMetrics>
                    <RRMetric $color="#f87171">Riesgo: -{riskReward.riskPct.toFixed(2)}%</RRMetric>
                    <RRMetric $color="#4ade80">Objetivo: +{riskReward.rewardPct.toFixed(2)}%</RRMetric>
                    <RRMetric $color={riskReward.ratio >= 2 ? '#34d399' : riskReward.ratio >= 1 ? '#fbbf24' : '#f87171'}>
                      R:R 1 : {riskReward.ratio.toFixed(2)}
                    </RRMetric>
                  </RRMetrics>
                </RiskRewardBanner>
              )}
            </AnimatePresence>

          </FormGrid>

          <ButtonGroup>
            <Button type="button" className="secondary" onClick={handleReset}>
              Limpiar
            </Button>
            <Button type="submit" className="primary" disabled={loading}>
              {loading ? 'Guardando...' : 'Guardar Trade'}
            </Button>
          </ButtonGroup>
        </form>
      </FormContainer>
    </motion.div>
  );
};

export default TradeForm;
