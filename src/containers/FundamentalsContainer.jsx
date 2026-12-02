import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useAccount } from '../context/AccountContext';
import apiService from '../services/apiService';
import symbolSearchService from '../services/symbolSearchService';
import { getSymbolData } from '../config/marketData';
import { isKnownBond } from '../services/bondsService';
import { portfolioCompanies } from '../utils/fundamentals.mjs';
import { cachedFundamentals, loadFundamentals } from '../services/fundamentalsService';
import FundamentalsPage from '../components/Fundamentals/FundamentalsPage';

const catalog = new Map([...symbolSearchService.getPopularSymbols(), ...symbolSearchService.getAllCedears()].map(row => [row.symbol, row]));
function metadata(symbol, trade) {
  const known = getSymbolData(trade);
  const entry = catalog.get(symbol);
  const name = entry?.name || known.company || symbol;
  const fund = known.sector === 'ETF' || entry?.type === 'ETF' || entry?.sector === 'ETF' || /\b(ETF|ETN|ProShares|iShares|SPDR|Vanguard|Invesco)\b/i.test(name);
  const bond = isKnownBond(symbol) || /bono|bonos|renta fija/i.test(trade.custom_sector || '') || /^(AL30|AL35|AL41|AE38|GD29|GD30|GD35|GD38|GD41|GD46)[DC]?(\.BA)?$/.test(symbol);
  const other = /[=^]|-USD$/.test(symbol);
  return { name, sector: known.sectorName !== 'Otro' ? known.sectorName : entry?.sector || 'Empresa',
    excluded: fund ? 'ETF / fondo' : bond ? 'Bono' : other ? 'Otro instrumento' : null };
}

function AccountFundamentals({ accountType }) {
  const [trades, setTrades] = useState(() => apiService.getCachedTrades(accountType) || []);
  const [instruments, setInstruments] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const controller = useRef(null);
  const positions = useMemo(() => portfolioCompanies(trades, metadata), [trades]);

  async function load(force = false) {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    setLoading(true);
    setError('');
    try {
      // The shared portfolio cache is the only source of the ticker universe.
      const currentTrades = await apiService.getTrades(accountType, { force });
      if (current.signal.aborted) return;
      setTrades(currentTrades);
      const { companies } = portfolioCompanies(currentTrades, metadata);
      const symbols = companies.map(row => row.symbol);
      setInstruments(cachedFundamentals(symbols));
      await loadFundamentals(symbols, accountType, { force, signal: current.signal,
        onBatch: rows => { if (!current.signal.aborted) setInstruments(prev => ({ ...prev, ...rows })); } });
    } catch (failure) {
      if (!current.signal.aborted) {
        setError(failure.message);
        setInstruments(prev => Object.fromEntries(Object.entries(prev).map(([s, row]) => [s, { ...row, stale: true }])));
      }
    } finally {
      if (!current.signal.aborted) setLoading(false);
    }
  }

  useEffect(() => { load(); return () => controller.current?.abort(); }, []);
  return <FundamentalsPage accountType={accountType} {...positions} instruments={instruments} loading={loading} error={error} onRefresh={() => load(true)} />;
}

export default function FundamentalsContainer() {
  const { accountType } = useAccount();
  return <AccountFundamentals key={accountType} accountType={accountType} />;
}
