import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { GlobalStyles } from './styles/GlobalStyles';

// Importar containers
import LoginContainer from './containers/LoginContainer';
import AccountSelectionContainer from './containers/AccountSelectionContainer';
import DashboardContainer from './containers/DashboardContainer';
import TradeLogsContainer from './containers/TradeLogsContainer';
import MethodologyContainer from './containers/MethodologyContainer';
import LabContainer from './containers/LabContainer';
import ScreenerContainer from './containers/ScreenerContainer';
import AlertsContainer from './containers/AlertsContainer';
import MacroContainer from './containers/MacroContainer';
import FundamentalsContainer from './containers/FundamentalsContainer';
import BacktestingContainer from './containers/BacktestingContainer';
import SectorialContainer from './containers/SectorialContainer';
import GeographicContainer from './containers/GeographicContainer';
import BondsContainer from './containers/BondsContainer';

// Personal Hub
import PersonalHub from './modules/personal/pages/PersonalHub';
import HabitsPage from './modules/personal/pages/HabitsPage';
import GoalsPage from './modules/personal/pages/GoalsPage';
import LanguagesPage from './modules/personal/pages/LanguagesPage';
import FitnessPage from './modules/personal/pages/FitnessPage';
import JournalPage from './modules/personal/pages/JournalPage';
import FocusSessionsPage from './modules/personal/pages/FocusSessionsPage';
import MentalModelsPage from './modules/personal/pages/MentalModelsPage';
import CybersecurityPage from './modules/personal/pages/CybersecurityPage';
import MealPlannerPage from './modules/personal/pages/MealPlannerPage';
import RepertoirePage from './modules/personal/pages/RepertoirePage';
import { PersonalHubProvider } from './context/PersonalHubContext';

// Mediterranean Hub
import { MediterraneanProvider } from './context/MediterraneanContext';
import MediterraneanPage from './modules/personal/pages/MediterraneanPage';
import MediterraneanRecipesPage from './modules/personal/pages/MediterraneanRecipesPage';
import MediterraneanRecipeDetailPage from './modules/personal/pages/MediterraneanRecipeDetailPage';
import MediterraneanAddRecipePage from './modules/personal/pages/MediterraneanAddRecipePage';
import MediterraneanShoppingPage from './modules/personal/pages/MediterraneanShoppingPage';
import MediterraneanStatsPage from './modules/personal/pages/MediterraneanStatsPage';

// Knowledge Hub (Second Brain)
import { KnowledgeProvider } from './modules/knowledge/context/KnowledgeContext';
import KnowledgeLayout from './modules/knowledge/components/KnowledgeLayout';
import KnowledgeDashboard from './modules/knowledge/pages/KnowledgeDashboard';
import NotesPage from './modules/knowledge/pages/NotesPage';
import KnowledgeGraphPage from './modules/knowledge/pages/KnowledgeGraphPage';
import CategoriesPage from './modules/knowledge/pages/CategoriesPage';

// Importar Contexto
import { AccountProvider } from './context/AccountContext';
import { LabProvider } from './context/LabContext';
import { AlertsProvider } from './context/AlertsContext';

// Componentes
import Header from './components/common/Header';
import DebugConsole from './components/common/DebugConsole';


// Personal Hub Layout
import PersonalLayout from './modules/personal/components/PersonalLayout';

// Global UI
import MarketAlertModal from './components/Alerts/MarketAlertModal';
import DayReviewReminderModal from './components/Trades/DayReviewReminderModal';
import InvestmentBlockModal from './components/common/InvestmentBlockModal';

// Componente para rutas protegidas
import ProtectedRoute from './components/Auth/ProtectedRoute';

function App() {
    return (
        <>
            <GlobalStyles />
            <AccountProvider>
                <LabProvider>
                    <AlertsProvider>
                        <Router>
                            <div className="App">
                                <Header />
                                <MarketAlertModal />
                                <DayReviewReminderModal />
                                <InvestmentBlockModal />
                            <Routes>
                            <Route path="/login" element={<LoginContainer />} />
                            <Route path="/bonos" element={<ProtectedRoute><BondsContainer /></ProtectedRoute>} />
                            <Route
                                path="/select-account"
                                element={
                                    <ProtectedRoute>
                                        <AccountSelectionContainer />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/dashboard"
                                element={
                                    <ProtectedRoute>
                                        <DashboardContainer />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/trades"
                                element={
                                    <ProtectedRoute>
                                        <TradeLogsContainer />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/metodologia"
                                element={
                                    <ProtectedRoute>
                                        <MethodologyContainer />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/lab"
                                element={
                                    <ProtectedRoute>
                                        <LabContainer />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/screener"
                                element={
                                    <ProtectedRoute>
                                        <ScreenerContainer />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/alertas"
                                element={
                                    <ProtectedRoute>
                                        <AlertsContainer />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/macro"
                                element={
                                    <ProtectedRoute>
                                        <MacroContainer />
                                    </ProtectedRoute>
                                }
                            />
                            <Route path="/fundamentales" element={<ProtectedRoute><FundamentalsContainer /></ProtectedRoute>} />
                            <Route
                                path="/backtesting"
                                element={
                                    <ProtectedRoute>
                                        <BacktestingContainer />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/sectorial"
                                element={
                                    <ProtectedRoute>
                                        <SectorialContainer />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/geografico"
                                element={
                                    <ProtectedRoute>
                                        <GeographicContainer />
                                    </ProtectedRoute>
                                }
                            />
                            <Route
                                path="/backtesting/:ticker"
                                element={
                                    <ProtectedRoute>
                                        <BacktestingContainer />
                                    </ProtectedRoute>
                                }
                            />


                            {/* ─── Personal Hub (ruta oculta, acceso directo por URL) ─── */}
                            <Route
                                path="/personal"
                                element={
                                    <ProtectedRoute>
                                        <PersonalHubProvider>
                                            <MediterraneanProvider>
                                                <PersonalLayout />
                                            </MediterraneanProvider>
                                        </PersonalHubProvider>
                                    </ProtectedRoute>
                                }
                            >
                                <Route index element={<PersonalHub />} />
                                <Route path="habits" element={<HabitsPage />} />
                                <Route path="goals" element={<GoalsPage />} />
                                <Route path="languages" element={<LanguagesPage />} />
                                <Route path="fitness" element={<FitnessPage />} />
                                <Route path="journal" element={<JournalPage />} />
                                <Route path="focus" element={<FocusSessionsPage />} />
                                <Route path="mental-models" element={<MentalModelsPage />} />
                                <Route path="cybersecurity" element={<CybersecurityPage />} />
                                <Route path="meal-planner" element={<MealPlannerPage />} />
                                <Route path="repertorio" element={<RepertoirePage />} />

                                {/* ─── Subrutas de Recetario Mediterráneo ─── */}
                                <Route path="mediterranean" element={<MediterraneanPage />} />
                                <Route path="mediterranean/recipes" element={<MediterraneanRecipesPage />} />
                                <Route path="mediterranean/recipes/new" element={<MediterraneanAddRecipePage />} />
                                <Route path="mediterranean/recipes/:id" element={<MediterraneanRecipeDetailPage />} />
                                <Route path="mediterranean/shopping" element={<MediterraneanShoppingPage />} />
                                <Route path="mediterranean/stats" element={<MediterraneanStatsPage />} />

                                {/* ─── Subrutas de Knowledge Hub ─── */}
                                <Route
                                    path="knowledge"
                                    element={
                                        <KnowledgeProvider>
                                            <KnowledgeLayout />
                                        </KnowledgeProvider>
                                    }
                                >
                                    <Route index element={<KnowledgeDashboard />} />
                                    <Route path="notes" element={<NotesPage />} />
                                    <Route path="graph" element={<KnowledgeGraphPage />} />
                                    <Route path="categories" element={<CategoriesPage />} />
                                </Route>
                            </Route>

                            <Route path="*" element={<Navigate to="/login" replace />} />
                        </Routes>
                        <DebugConsole />
                    </div>
                    </Router>
                    </AlertsProvider>
                </LabProvider>
            </AccountProvider>
        </>
    );
}

export default App;
