import React, { useState, useEffect } from 'react';
import styled from 'styled-components';
import { useNavigate, useLocation } from 'react-router-dom';
import { LayoutDashboard, Target, Dumbbell, Briefcase, Globe, ChefHat, Brain, Shield, Timer, Menu, X, CalendarDays, BrainCircuit, Lock, Unlock } from 'lucide-react';
import AppLogo from '../../../components/common/Logo';
import { getInvestmentLockState, toggleInvestmentLockState } from '../../../config/investmentLock';

const PersonalHeader = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isLocked, setIsLocked] = useState(() => getInvestmentLockState());

  useEffect(() => {
    const handleLockChange = (e) => setIsLocked(Boolean(e.detail));
    window.addEventListener('investment-lock-change', handleLockChange);
    return () => window.removeEventListener('investment-lock-change', handleLockChange);
  }, []);

  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setIsMobileMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [isMobileMenuOpen]);

  if (!location.pathname.startsWith('/personal')) {
    return null;
  }

  return (
    <HeaderContainer>
      <HeaderTop>
        <HeaderBrand>
          <BrandLogoWrap onClick={() => navigate('/personal')}>
            <AppLogo size="34px" fontSize="2.1rem" gap="0.25rem" />
          </BrandLogoWrap>
          <Badge>
            <span>🌱</span>
            <span className="badge-text">Personal OS</span>
          </Badge>
        </HeaderBrand>

        <HeaderRight>
          <HeaderActions>
            <LockToggleButton
              onClick={toggleInvestmentLockState}
              $locked={isLocked}
              title={isLocked ? 'Desbloquear Inversiones (Atajo: Ctrl+Shift+L)' : 'Bloquear Inversiones rápido (Atajo: Ctrl+Shift+L)'}
            >
              {isLocked ? <Lock size={15} /> : <Unlock size={15} />}
            </LockToggleButton>
            <SwitchButton onClick={() => navigate('/dashboard')} title={isLocked ? 'Inversiones en pausa por vacaciones' : 'Ir a Inversiones'}>
              <Briefcase size={18} />
              {isLocked ? 'Inversiones (En Pausa ⏸️)' : 'Ir a Inversiones'}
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
            $active={location.pathname === '/personal'}
            onClick={() => { navigate('/personal'); setIsMobileMenuOpen(false); }}
          >
            <LayoutDashboard size={18} />
            Dashboard
          </NavItem>
          <NavItem
            $active={location.pathname === '/personal/habits'}
            onClick={() => { navigate('/personal/habits'); setIsMobileMenuOpen(false); }}
          >
            <Dumbbell size={18} />
            Hábitos
          </NavItem>
          <NavItem
            $active={location.pathname === '/personal/goals'}
            onClick={() => { navigate('/personal/goals'); setIsMobileMenuOpen(false); }}
          >
            <Target size={18} />
            Objetivos
          </NavItem>
          <NavItem
            $active={location.pathname === '/personal/focus'}
            onClick={() => { navigate('/personal/focus'); setIsMobileMenuOpen(false); }}
          >
            <Timer size={18} />
            Focus
          </NavItem>
          <NavItem
            $active={location.pathname === '/personal/languages'}
            onClick={() => { navigate('/personal/languages'); setIsMobileMenuOpen(false); }}
          >
            <Globe size={18} />
            Idiomas
          </NavItem>
          <NavItem
            $active={location.pathname === '/personal/mental-models'}
            onClick={() => { navigate('/personal/mental-models'); setIsMobileMenuOpen(false); }}
          >
            <Brain size={18} />
            Mental Models
          </NavItem>
          <NavItem
            $active={location.pathname === '/personal/cybersecurity'}
            onClick={() => { navigate('/personal/cybersecurity'); setIsMobileMenuOpen(false); }}
          >
            <Shield size={18} />
            Ciberseguridad
          </NavItem>
          <NavItem
            $active={location.pathname.startsWith('/personal/knowledge')}
            onClick={() => { navigate('/personal/knowledge'); setIsMobileMenuOpen(false); }}
          >
            <BrainCircuit size={18} color={location.pathname.startsWith('/personal/knowledge') ? '#a78bfa' : undefined} />
            Knowledge Hub
          </NavItem>
          <NavItem
            $active={location.pathname.startsWith('/personal/mediterranean')}
            $med
            onClick={() => { navigate('/personal/mediterranean'); setIsMobileMenuOpen(false); }}
          >
            <ChefHat size={18} />
            Recetario
          </NavItem>
          <NavItem
            $active={location.pathname === '/personal/meal-planner'}
            onClick={() => { navigate('/personal/meal-planner'); setIsMobileMenuOpen(false); }}
          >
            <CalendarDays size={18} />
            Meal Planner
          </NavItem>

          <MobileActionsSection>
            <MobileActionBtn
              onClick={() => {
                navigate('/dashboard');
                setIsMobileMenuOpen(false);
              }}
            >
              <Briefcase size={16} />
              {isLocked ? 'Inversiones (Pausa)' : 'Ir a Inversiones'}
            </MobileActionBtn>
            <MobileActionBtn
              $accent={isLocked}
              onClick={() => toggleInvestmentLockState()}
            >
              {isLocked ? <Lock size={16} /> : <Unlock size={16} />}
              {isLocked ? 'Desbloquear' : 'Pausar Inv.'}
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
  background-color: #0f172a;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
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

  @media (max-width: 960px) {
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
  border-top: 1px solid rgba(16, 185, 129, 0.1);

  @media (max-width: 960px) {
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
      width: 28px;
      height: 28px;
    }
    span {
      font-size: 1.7rem;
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
  @media (max-width: 960px) {
    display: block;
    position: fixed;
    inset: 0;
    top: 56px;
    background: rgba(2, 6, 23, 0.65);
    backdrop-filter: blur(3px);
    z-index: 998;
  }
`;

const Badge = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.26rem 0.6rem;
  border-radius: 20px;
  font-size: 0.76rem;
  font-weight: 600;
  background: rgba(16, 185, 129, 0.15);
  color: #10b981;
  border: 1px solid rgba(16, 185, 129, 0.24);
  flex-shrink: 0;

  @media (max-width: 420px) {
    .badge-text {
      display: none;
    }
    padding: 0.28rem 0.45rem;
  }
`;

const HeaderNav = styled.nav`
  display: flex;
  gap: 0.75rem;
  justify-content: center;
  align-items: center;
  width: 100%;

  @media (max-width: 1200px) {
    gap: 0.35rem;
  }

  @media (max-width: 960px) {
    display: ${props => props.$isOpen ? 'flex' : 'none'};
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    flex-direction: column;
    align-items: stretch;
    gap: 0.25rem;
    background-color: #0b1222;
    padding: 0.75rem 1rem 1rem;
    border-top: 1px solid rgba(16, 185, 129, 0.14);
    border-bottom: 1px solid rgba(16, 185, 129, 0.2);
    box-shadow: 0 18px 40px rgba(2, 6, 23, 0.7);
    max-height: calc(100dvh - 58px);
    overflow-y: auto;
    z-index: 999;
  }
`;

const NavItem = styled.button`
  display: flex;
  align-items: center;
  gap: 0.4rem;
  background: ${props => props.$active ? (props.$med ? 'rgba(107, 142, 35, 0.15)' : 'rgba(16, 185, 129, 0.15)') : 'transparent'};
  color: ${props => props.$active ? (props.$med ? '#8FAF35' : '#10b981') : '#94a3b8'};
  border: none;
  padding: 0.4rem 0.7rem;
  border-radius: 8px;
  font-size: 0.84rem;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.2s ease;
  white-space: nowrap;
  min-height: 36px;

  &:hover {
    background: rgba(16, 185, 129, 0.1);
    color: #10b981;
  }

  @media (max-width: 1120px) {
    font-size: 0.76rem;
    padding: 0.35rem 0.55rem;
  }

  @media (max-width: 960px) {
    font-size: 0.92rem;
    padding: 0.72rem 0.9rem;
    width: 100%;
    justify-content: flex-start;
    gap: 0.65rem;
    min-height: 44px;
  }
`;

const MobileMenuButton = styled.button`
  display: none;
  background: rgba(16, 185, 129, 0.1);
  border: 1px solid rgba(16, 185, 129, 0.26);
  color: #f8fafc;
  cursor: pointer;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  flex-shrink: 0;
  transition: all 0.18s ease;

  &:hover {
    background: rgba(16, 185, 129, 0.2);
  }

  @media (max-width: 960px) {
    display: flex;
    align-items: center;
    justify-content: center;
  }
`;

const HeaderActions = styled.div`
  display: flex;
  gap: 0.6rem;
  flex-shrink: 0;

  @media (max-width: 960px) {
    display: none;
  }
`;

const MobileActionsSection = styled.div`
  display: none;

  @media (max-width: 960px) {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
    margin-top: 0.65rem;
    padding-top: 0.75rem;
    border-top: 1px solid rgba(16, 185, 129, 0.16);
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
  background: ${p => p.$accent ? 'rgba(245, 158, 11, 0.14)' : 'rgba(255, 255, 255, 0.06)'};
  color: ${p => p.$accent ? '#fbbf24' : '#e2e8f0'};
  border: 1px solid ${p => p.$accent ? 'rgba(245, 158, 11, 0.32)' : 'rgba(148, 163, 184, 0.18)'};
`;

const LockToggleButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  background: ${props => props.$locked ? 'rgba(245, 158, 11, 0.15)' : 'rgba(255, 255, 255, 0.05)'};
  color: ${props => props.$locked ? '#fbbf24' : '#94a3b8'};
  border: 1px solid ${props => props.$locked ? 'rgba(245, 158, 11, 0.35)' : 'rgba(255, 255, 255, 0.1)'};
  padding: 0.4rem 0.6rem;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.2s ease;
  min-height: 36px;

  &:hover {
    background: ${props => props.$locked ? 'rgba(245, 158, 11, 0.25)' : 'rgba(255, 255, 255, 0.1)'};
    color: ${props => props.$locked ? '#fde68a' : '#e2e8f0'};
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

export default PersonalHeader;
