import React, { useState, useRef, useEffect } from 'react';
import IebImportModal from './IebImportModal';
import PortfolioListExport from './PortfolioListExport';
import { motion, AnimatePresence } from 'framer-motion';
import styled from 'styled-components';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  TrendingUp,
  PlusCircle,
  History,
  PieChart,
  DownloadCloud,
  CalendarDays,
  BookOpenCheck,
} from 'lucide-react';
import TradeForm from './TradeForm';
import ClosedTradesHistory from './ClosedTradesHistory';
import TradeStats from './TradeStats';
import ActivePositions from './ActivePositions';
import MonthlyMovements from './MonthlyMovements';
import DayReview from './DayReview';
import Logo from '../common/Logo';
import { useStrapiTrades } from '../../hooks/useApiTrades';
import { useAccount } from '../../context/AccountContext';
import { colors } from '../../styles/colors';

const PageWrapper = styled.div`
  min-height: calc(100vh - 80px);
  background: radial-gradient(circle at 18% 0%, rgba(56, 189, 248, 0.08), transparent 42%),
              radial-gradient(circle at 85% 12%, rgba(99, 102, 241, 0.08), transparent 40%),
              #0f172a;
  width: 100%;
`;

const PageContainer = styled.div`
  max-width: 1500px;
  margin: 0 auto;
  padding: 2rem;
  color: white;

  @media (max-width: 768px) {
    padding: 1.25rem 0.9rem;
  }
`;

const PageHeader = styled.div`
  text-align: center;
  margin-bottom: 2.5rem;
`;

const PageTitle = styled.h1`
  font-size: 2.5rem;
  font-weight: 700;
  font-family: 'Unbounded', sans-serif;
  color: white;
  margin: 0 0 0.75rem 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1rem;
`;

const TabContainer = styled.div`
  display: flex;
  gap: 0.35rem;
  margin-bottom: 2rem;
  background: rgba(30, 41, 59, 0.78);
  backdrop-filter: blur(12px);
  border-radius: 14px;
  padding: 0.45rem;
  border: 1px solid rgba(148, 163, 184, 0.14);
  box-shadow: 0 10px 30px -12px rgba(2, 6, 23, 0.65);
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const Tab = styled.button`
  position: relative;
  flex: 1;
  min-width: fit-content;
  padding: 0.85rem 1.05rem;
  border: none;
  background: transparent;
  color: ${(props) => (props.$active ? '#ffffff' : '#94a3b8')};
  font-size: 0.9rem;
  font-weight: ${(props) => (props.$active ? 600 : 500)};
  font-family: 'Unbounded', sans-serif;
  border-radius: 10px;
  cursor: pointer;
  transition: color 0.22s ease;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  white-space: nowrap;
  z-index: 1;

  &:hover {
    color: #ffffff;
  }
`;

const ActiveTabPill = styled(motion.span)`
  position: absolute;
  inset: 0;
  border-radius: 10px;
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.22), rgba(99, 102, 241, 0.22));
  border: 1px solid rgba(56, 189, 248, 0.35);
  box-shadow: 0 4px 18px -4px rgba(56, 189, 248, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.14);
  z-index: -1;
`;

const TabCountBadge = styled.span`
  font-family: monospace;
  font-size: 0.72rem;
  font-weight: 700;
  padding: 0.12rem 0.45rem;
  border-radius: 999px;
  background: ${(props) =>
    props.$active ? 'rgba(56, 189, 248, 0.26)' : 'rgba(148, 163, 184, 0.14)'};
  color: ${(props) => (props.$active ? '#e0f2fe' : '#94a3b8')};
  border: 1px solid
    ${(props) => (props.$active ? 'rgba(125, 211, 252, 0.35)' : 'rgba(148, 163, 184, 0.16)')};
`;

const TabContent = styled.div`
  min-height: 400px;
`;

const HeaderActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: flex-end;
  margin-top: -54px;
  margin-bottom: 34px;

  @media (max-width: 768px) {
    margin-top: 0;
    margin-bottom: 1.5rem;
    justify-content: center;
  }
`;

const ImportButton = styled(motion.button)`
  background: linear-gradient(135deg, ${colors.primary}, #2563eb);
  color: white;
  border: 1px solid rgba(147, 197, 253, 0.25);
  padding: 0.55rem 1rem;
  border-radius: 10px;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.82rem;
  font-weight: 600;
  font-family: 'Unbounded', sans-serif;
  box-shadow: 0 6px 18px -6px rgba(59, 130, 246, 0.55);
  transition: filter 0.2s ease;

  &:hover {
    filter: brightness(1.08);
  }
`;

const VALID_TABS = new Set(['portfolio', 'stats', 'form', 'list', 'movements', 'day-review']);

const TradeLogs = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { accountType } = useAccount();
  // Portafolio es la pantalla principal por defecto (o ?tab=... desde recordatorios)
  const initialTab = VALID_TABS.has(searchParams.get('tab')) ? searchParams.get('tab') : 'portfolio';
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    const paramTab = searchParams.get('tab');
    if (paramTab && VALID_TABS.has(paramTab) && paramTab !== activeTab) {
      setActiveTab(paramTab);
    }
  }, [searchParams, activeTab]);

  const handleTabSelect = (tabId) => {
    setActiveTab(tabId);
    if (searchParams.get('tab')) {
      const next = new URLSearchParams(searchParams);
      next.delete('tab');
      setSearchParams(next, { replace: true });
    }
  };
  const {
    trades,
    openTrades,
    closedTrades,
    stats,
    loading,
    error,
    createTrade,
    updateTrade,
    deleteTrade,
    closeTrade,
    refreshTrades,
  } = useStrapiTrades();

  const handleTradeAdded = async (tradeData) => {
    try {
      await createTrade(tradeData);
      setActiveTab('portfolio');
    } catch (err) {
      console.error('Error adding trade:', err);
    }
  };

  const handleLogoClick = () => {
    navigate('/');
  };

  const handleCloseTrade = async (tradeId, exitPrice, result, notes, partialData) => {
    try {
      await closeTrade(tradeId, exitPrice, result, notes, partialData);
    } catch (err) {
      console.error('Error closing trade:', err);
    }
  };

  const handleUpdateTrade = async (tradeId, updateData) => {
    try {
      await updateTrade(tradeId, updateData);
    } catch (err) {
      console.error('Error updating trade:', err);
      throw err;
    }
  };

  const fileInputRef = useRef(null);
  const [importFile, setImportFile] = useState(null);
  const [importAccount, setImportAccount] = useState(null);

  const handleFileUpload = (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) {
      setImportAccount(accountType);
      setImportFile(file);
    }
  };

  const tabs = [
    {
      id: 'portfolio',
      label: 'Portafolio',
      icon: PieChart,
      count: openTrades?.length || 0,
    },
    {
      id: 'stats',
      label: 'Estadísticas',
      icon: TrendingUp,
    },
    {
      id: 'form',
      label: 'Nuevo Trade',
      icon: PlusCircle,
    },
    {
      id: 'list',
      label: 'Historial',
      icon: History,
      count: closedTrades?.length || 0,
    },
    {
      id: 'movements',
      label: 'Movimientos',
      icon: CalendarDays,
    },
    {
      id: 'day-review',
      label: 'Day Review',
      icon: BookOpenCheck,
    },
  ];

  return (
    <PageWrapper>
      {importFile && (
        <IebImportModal
          file={importFile}
          accountType={importAccount}
          onClose={() => setImportFile(null)}
          onImported={() => refreshTrades(true)}
        />
      )}

      <PageContainer>
        <PageHeader>
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          >
            <PageTitle>
              <Logo
                size="80px"
                fontSize="3.5rem"
                gap="1.5rem"
                onClick={handleLogoClick}
                style={{ cursor: 'pointer' }}
              />
            </PageTitle>
          </motion.div>
        </PageHeader>

        <HeaderActions>
          <PortfolioListExport
            key={accountType}
            trades={openTrades}
            accountType={accountType}
            disabled={loading || !!error}
          />

          <input
            type="file"
            accept=".xlsx, .xls, .csv"
            ref={fileInputRef}
            style={{ display: 'none' }}
            onChange={handleFileUpload}
          />
          <ImportButton
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => fileInputRef.current?.click()}
          >
            <DownloadCloud size={17} />
            Importar Portafolio IEB
          </ImportButton>
        </HeaderActions>

        <TabContainer role="tablist" aria-label="Secciones de Portafolio">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <Tab
                key={tab.id}
                role="tab"
                aria-selected={isActive}
                $active={isActive}
                onClick={() => handleTabSelect(tab.id)}
              >
                {isActive && (
                  <ActiveTabPill
                    layoutId="activePortfolioTabPill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <Icon size={18} />
                <span>{tab.label}</span>
                {tab.id === 'portfolio' && tab.count > 0 && (
                  <TabCountBadge $active={isActive}>{tab.count}</TabCountBadge>
                )}
              </Tab>
            );
          })}
        </TabContainer>

        <TabContent>
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: 'easeOut' }}
            >
              {activeTab === 'portfolio' ? (
                <ActivePositions
                  openTrades={openTrades}
                  loading={loading}
                  error={error}
                  onCloseTrade={handleCloseTrade}
                  onUpdateTrade={handleUpdateTrade}
                />
              ) : activeTab === 'stats' ? (
                <TradeStats
                  stats={stats}
                  trades={trades}
                  openTrades={openTrades}
                  loading={loading}
                  error={error}
                />
              ) : activeTab === 'form' ? (
                <TradeForm onTradeAdded={handleTradeAdded} />
              ) : activeTab === 'movements' ? (
                <MonthlyMovements trades={trades} loading={loading} error={error} />
              ) : activeTab === 'day-review' ? (
                <DayReview />
              ) : (
                <ClosedTradesHistory
                  closedTrades={closedTrades}
                  loading={loading}
                  error={error}
                  onDeleteTrade={deleteTrade}
                  onUpdateTrade={handleUpdateTrade}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </TabContent>
      </PageContainer>
    </PageWrapper>
  );
};

export default TradeLogs;
