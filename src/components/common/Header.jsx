import React, { useState, useRef, useEffect } from 'react';
import styled from 'styled-components';
import { useNavigate, useLocation } from 'react-router-dom';
import { LayoutDashboard, BookOpen, LogOut, Wallet, Users, ArrowLeftRight, GraduationCap, FlaskConical, Search, BellRing, Menu, X, Globe, History, PieChart, Palmtree, Compass, ChevronDown, Landmark, BarChart3 } from 'lucide-react';
import { useAccount } from '../../context/AccountContext';
import { useStrapiAuth } from '../../hooks/useApiTrades';
import { toggleInvestmentLockState } from '../../config/investmentLock';
import AppLogo from './Logo';

const Header = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { accountType } = useAccount();
  const { user, logout } = useStrapiAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isLearnOpen, setIsLearnOpen] = useState(false);
  const learnMenuRef = useRef(null);

  useEffect(() => {
    setIsLearnOpen(false);
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const onKey = (event) => {
      if (event.key === 'Escape') setIsMobileMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isMobileMenuOpen]);

  useEffect(() => {
    if (!isLearnOpen) return;
    const handleClickOutside = (event) => {
      if (learnMenuRef.current && !learnMenuRef.current.contains(event.target)) {
        setIsLearnOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') setIsLearnOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isLearnOpen]);

  const isLearnActive = location.pathname === '/lab' || location.pathname === '/metodologia';

  // No renderizar el header en login, selección de cuenta o en el Personal Hub
  if (
    location.pathname === '/login' || 
    location.pathname === '/select-account' ||
    location.pathname.startsWith('/personal')
  ) {
    return null;
  }

  const handleLogoutClick = () => {
    logout();
    navigate('/login');
  };

  return (
    <HeaderContainer>
      <HeaderTop>
        <HeaderBrand>
          <BrandLogoWrap onClick={() => navigate('/dashboard')}>
            <AppLogo size="36px" fontSize="2.2rem" gap="0.25rem" />
          </BrandLogoWrap>
          <AccountBadge className={accountType}>
            {accountType === 'propia' ? <Wallet size={14} /> : <Users size={14} />}
            <span className="badge-text">
              {accountType === 'propia' ? 'Cuenta Propia' : 'Cuenta Compartida'}
            </span>
          </AccountBadge>
        </HeaderBrand>

        <HeaderRight>
          <HeaderActions>
            <QuickLockButton
              onClick={toggleInvestmentLockState}
              title="Activar Modo Vacaciones / Pausar Inversiones (Ctrl+Shift+L)"
            >
              <Palmtree size={16} />
            </QuickLockButton>
            <SwitchButton onClick={() => navigate('/select-account')}>
              <ArrowLeftRight size={18} />
              Cambiar Cartera
            </SwitchButton>
          </HeaderActions>

          <MobileMenuButton
            onClick={() => setIsMobileMenuOpen(prev => !prev)}
            aria-label={isMobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={isMobileMenuOpen}
          >
            {isMobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </MobileMenuButton>
        </HeaderRight>
      </HeaderTop>

      {isMobileMenuOpen && <MobileBackdrop onClick={() => setIsMobileMenuOpen(false)} />}

      <HeaderBottom>
        <HeaderNav $isOpen={isMobileMenuOpen}>
          <NavItem
            $active={location.pathname === '/dashboard'}
            onClick={() => { navigate('/dashboard'); setIsMobileMenuOpen(false); }}
          >
            <LayoutDashboard size={18} />
            Dashboard
          </NavItem>
          <NavItem
            $active={location.pathname === '/trades'}
            onClick={() => { navigate('/trades'); setIsMobileMenuOpen(false); }}
          >
            <BookOpen size={18} />
            Portafolio
          </NavItem>
          <NavItem
            $active={location.pathname === '/sectorial'}
            onClick={() => { navigate('/sectorial'); setIsMobileMenuOpen(false); }}
          >
            <PieChart size={18} />
            Sectorial
          </NavItem>
          <NavItem
            $active={location.pathname === '/geografico'}
            onClick={() => { navigate('/geografico'); setIsMobileMenuOpen(false); }}
          >
            <Compass size={18} />
            Geográfico
          </NavItem>
          <NavItem
            $active={location.pathname === '/screener'}
            onClick={() => { navigate('/screener'); setIsMobileMenuOpen(false); }}
          >
            <Search size={18} />
            Screener
          </NavItem>
          <NavItem
            $active={location.pathname === '/bonos'}
            onClick={() => { navigate('/bonos'); setIsMobileMenuOpen(false); }}
          >
            <Landmark size={18} />
            Bonos
          </NavItem>
          <NavItem
            $active={location.pathname === '/macro'}
            onClick={() => { navigate('/macro'); setIsMobileMenuOpen(false); }}
          >
            <Globe size={18} />
            Macro
          </NavItem>
          <NavItem
            $active={location.pathname === '/fundamentales'}
            onClick={() => { navigate('/fundamentales'); setIsMobileMenuOpen(false); }}
          >
            <BarChart3 size={18} />
            Fundamentales
          </NavItem>
          <NavItem
            $active={location.pathname.startsWith('/backtesting')}
            onClick={() => { navigate('/backtesting'); setIsMobileMenuOpen(false); }}
          >
            <History size={18} />
            Backtesting
          </NavItem>
          <NavItem
            $active={location.pathname === '/alertas'}
            onClick={() => { navigate('/alertas'); setIsMobileMenuOpen(false); }}
          >
            <BellRing size={18} />
            Alertas
          </NavItem>

          <DropdownContainer ref={learnMenuRef}>
            <NavItem
              $active={isLearnActive || isLearnOpen}
              onClick={() => setIsLearnOpen(prev => !prev)}
              aria-expanded={isLearnOpen}
              aria-haspopup="menu"
            >
              <GraduationCap size={18} />
              Learn
              <ChevronIcon $open={isLearnOpen} size={14} />
            </NavItem>
            {isLearnOpen && (
              <DropdownMenu role="menu">
                <DropdownItem
                  role="menuitem"
                  $active={location.pathname === '/lab'}
                  onClick={() => {
                    navigate('/lab');
                    setIsLearnOpen(false);
                    setIsMobileMenuOpen(false);
                  }}
                >
                  <FlaskConical size={16} />
                  Lab
                </DropdownItem>
                <DropdownItem
                  role="menuitem"
                  $active={location.pathname === '/metodologia'}
                  onClick={() => {
                    navigate('/metodologia');
                    setIsLearnOpen(false);
                    setIsMobileMenuOpen(false);
                  }}
                >
                  <GraduationCap size={16} />
                  Metodología
                </DropdownItem>
              </DropdownMenu>
            )}
          </DropdownContainer>

          <MobileActionsSection>
            <MobileActionBtn
              onClick={() => {
                navigate('/select-account');
                setIsMobileMenuOpen(false);
              }}
            >
              <ArrowLeftRight size={16} />
              Cambiar Cartera
            </MobileActionBtn>
            <MobileActionBtn
              $accent
              onClick={() => {
                toggleInvestmentLockState();
                setIsMobileMenuOpen(false);
              }}
            >
              <Palmtree size={16} />
              Modo Vacaciones
            </MobileActionBtn>
          </MobileActionsSection>
        </HeaderNav>
      </HeaderBottom>
    </HeaderContainer>
  );
};

// ─── Estilos ─────────────────────────────────────────────────────────────────

const HeaderContainer = styled.header`
  display: flex;
  flex-direction: column;
  background-color: #1e293b;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.22);
  color: white;
  position: sticky;
  top: 0;
  z-index: 1000;
  width: 100%;
`;

const HeaderTop = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.75rem;
  padding: 0.6rem 2rem;
  min-height: 56px;

  @media (max-width: 1100px) {
    padding: 0.55rem 1rem;
  }

  @media (max-width: 480px) {
    padding: 0.5rem 0.75rem;
  }
`;

const HeaderBottom = styled.div`
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 0.45rem 1.5rem;
  background-color: rgba(0, 0, 0, 0.15);
  border-top: 1px solid rgba(255, 255, 255, 0.05);

  @media (max-width: 1100px) {
    padding: 0;
    background-color: transparent;
    border-top: none;
  }
`;

const HeaderBrand = styled.div`
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-width: 0;
  flex: 1;
`;

const BrandLogoWrap = styled.div`
  display: flex;
  align-items: center;
  cursor: pointer;

  @media (max-width: 480px) {
    img {
      width: 30px;
      height: 30px;
    }
    span {
      font-size: 1.75rem;
    }
  }
`;

const HeaderRight = styled.div`
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-shrink: 0;
`;

const MobileBackdrop = styled.div`
  display: none;
  @media (max-width: 1100px) {
    display: block;
    position: fixed;
    inset: 0;
    top: 56px;
    background: rgba(2, 6, 23, 0.65);
    backdrop-filter: blur(3px);
    z-index: 998;
  }
`;

const AccountBadge = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.26rem 0.6rem;
  border-radius: 20px;
  font-size: 0.76rem;
  font-weight: 600;
  flex-shrink: 0;

  &.propia {
    background: rgba(169, 51, 63, 0.16);
    color: #f87171;
    border: 1px solid rgba(248, 113, 113, 0.25);
  }

  &.compartida {
    background: rgba(16, 185, 129, 0.15);
    color: #34d399;
    border: 1px solid rgba(16, 185, 129, 0.25);
  }

  @media (max-width: 1100px) {
    .badge-text {
      display: none;
    }
    padding: 0.32rem 0.45rem;
  }
`;

const HeaderNav = styled.nav`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: center;
  align-items: center;
  width: 100%;

  @media (max-width: 1200px) {
    gap: 0.35rem;
  }

  @media (max-width: 1100px) {
    display: ${props => props.$isOpen ? 'flex' : 'none'};
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    flex-direction: column;
    flex-wrap: nowrap;
    align-items: stretch;
    gap: 0.25rem;
    background-color: #162032;
    padding: 0.75rem 1rem 1rem;
    border-top: 1px solid rgba(148, 163, 184, 0.12);
    border-bottom: 1px solid rgba(148, 163, 184, 0.18);
    box-shadow: 0 18px 40px rgba(2, 6, 23, 0.65);
    max-height: calc(100dvh - 58px);
    overflow-y: auto;
    z-index: 999;
  }
`;

const NavItem = styled.button`
  display: flex;
  align-items: center;
  gap: 0.4rem;
  background: ${props => props.$active ? 'rgba(255, 255, 255, 0.1)' : 'transparent'};
  color: ${props => props.$active ? 'white' : '#94a3b8'};
  border: none;
  padding: 0.4rem 0.7rem;
  border-radius: 8px;
  font-size: 0.8rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  white-space: nowrap;
  min-height: 36px;

  &:hover {
    background: rgba(255, 255, 255, 0.1);
    color: white;
  }

  @media (max-width: 1120px) {
    font-size: 0.76rem;
    padding: 0.35rem 0.55rem;
  }

  @media (max-width: 1100px) {
    font-size: 0.92rem;
    padding: 0.72rem 0.9rem;
    width: 100%;
    justify-content: flex-start;
    gap: 0.65rem;
    min-height: 44px;
  }
`;

const DropdownContainer = styled.div`
  position: relative;
  display: flex;
  align-items: center;

  @media (max-width: 1100px) {
    width: 100%;
    flex-direction: column;
    align-items: stretch;
  }
`;

const ChevronIcon = styled(ChevronDown)`
  transition: transform 0.2s ease;
  transform: ${props => props.$open ? 'rotate(180deg)' : 'rotate(0deg)'};
  margin-left: 0.1rem;

  @media (max-width: 1100px) {
    margin-left: auto;
  }
`;

const DropdownMenu = styled.div`
  position: absolute;
  top: calc(100% + 0.45rem);
  right: 0;
  min-width: 175px;
  background-color: #0f172a;
  border: 1px solid rgba(148, 163, 184, 0.2);
  border-radius: 10px;
  padding: 0.35rem;
  box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  z-index: 1050;

  @media (max-width: 1100px) {
    position: static;
    width: 100%;
    margin-top: 0.2rem;
    padding: 0.2rem 0 0.2rem 1.25rem;
    background: transparent;
    border: none;
    box-shadow: none;
  }
`;

const DropdownItem = styled.button`
  display: flex;
  align-items: center;
  gap: 0.55rem;
  width: 100%;
  background: ${props => props.$active ? 'rgba(59, 130, 246, 0.18)' : 'transparent'};
  color: ${props => props.$active ? '#ffffff' : '#cbd5e1'};
  border: none;
  padding: 0.55rem 0.75rem;
  border-radius: 7px;
  font-size: 0.82rem;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background: rgba(255, 255, 255, 0.08);
    color: #ffffff;
  }

  @media (max-width: 1100px) {
    font-size: 0.88rem;
    padding: 0.65rem 0.9rem;
    min-height: 42px;
  }
`;

const MobileMenuButton = styled.button`
  display: none;
  background: rgba(255, 255, 255, 0.07);
  border: 1px solid rgba(148, 163, 184, 0.22);
  color: #f8fafc;
  cursor: pointer;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  flex-shrink: 0;
  transition: all 0.18s ease;

  &:hover {
    background: rgba(255, 255, 255, 0.14);
  }

  @media (max-width: 1100px) {
    display: flex;
    align-items: center;
    justify-content: center;
  }
`;

const HeaderActions = styled.div`
  display: flex;
  gap: 0.6rem;
  flex-shrink: 0;

  @media (max-width: 1100px) {
    display: none;
  }
`;

const MobileActionsSection = styled.div`
  display: none;

  @media (max-width: 1100px) {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
    margin-top: 0.65rem;
    padding-top: 0.75rem;
    border-top: 1px solid rgba(148, 163, 184, 0.14);
  }
`;

const MobileActionBtn = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  padding: 0.68rem 0.75rem;
  border-radius: 9px;
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  background: ${p => p.$accent ? 'rgba(245, 158, 11, 0.12)' : 'rgba(255, 255, 255, 0.06)'};
  color: ${p => p.$accent ? '#fbbf24' : '#e2e8f0'};
  border: 1px solid ${p => p.$accent ? 'rgba(245, 158, 11, 0.28)' : 'rgba(148, 163, 184, 0.18)'};
`;

const QuickLockButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(245, 158, 11, 0.1);
  color: #fbbf24;
  border: 1px solid rgba(245, 158, 11, 0.25);
  padding: 0.4rem 0.65rem;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  min-height: 36px;

  &:hover {
    background: rgba(245, 158, 11, 0.22);
    border-color: rgba(245, 158, 11, 0.45);
    transform: translateY(-1px);
  }
`;

const SwitchButton = styled.button`
  display: flex;
  align-items: center;
  gap: 0.4rem;
  background: rgba(255, 255, 255, 0.05);
  color: #e2e8f0;
  border: 1px solid rgba(255, 255, 255, 0.1);
  padding: 0.4rem 0.75rem;
  border-radius: 8px;
  font-size: 0.82rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  min-height: 36px;

  &:hover {
    background: rgba(255, 255, 255, 0.1);
  }
`;

export default Header;
