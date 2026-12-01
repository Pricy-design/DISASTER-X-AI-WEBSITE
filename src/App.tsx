import {
  Activity,
  Bot,
  Columns2,
  Compass,
  FileSpreadsheet,
  Home,
  LayoutDashboard,
  Menu,
  Satellite,
  ShieldAlert,
  Video,
  X,
} from 'lucide-react';
import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingView } from './components/LandingView';
import { GROUND_CONTROL_POINTS, SAMPLE_MISSIONS } from './data/sampleMissions';
import {
  AppView,
  CollaborativePlan,
  GroundControlPoint,
  MissionAssessment,
  NavicTelemetrySnapshot,
} from './types/disaster';

const CommandDashboard = lazy(() =>
  import('./components/CommandDashboard').then((m) => ({ default: m.CommandDashboard }))
);
const DroneMediaAnalysis = lazy(() =>
  import('./components/DroneMediaAnalysis').then((m) => ({ default: m.DroneMediaAnalysis }))
);
const BeforeAfterComparison = lazy(() =>
  import('./components/BeforeAfterComparison').then((m) => ({
    default: m.BeforeAfterComparison,
  }))
);
const NavicNavigationModule = lazy(() =>
  import('./components/NavicNavigationModule').then((m) => ({
    default: m.NavicNavigationModule,
  }))
);
const InteractiveDisasterMap = lazy(() =>
  import('./components/InteractiveDisasterMap').then((m) => ({
    default: m.InteractiveDisasterMap,
  }))
);
const DamageAssessmentView = lazy(() =>
  import('./components/DamageAssessmentView').then((m) => ({
    default: m.DamageAssessmentView,
  }))
);
const AgenticResponsePlanner = lazy(() =>
  import('./components/AgenticResponsePlanner').then((m) => ({
    default: m.AgenticResponsePlanner,
  }))
);
const ReportGenerationView = lazy(() =>
  import('./components/ReportGenerationView').then((m) => ({
    default: m.ReportGenerationView,
  }))
);

interface NavItem {
  id: AppView;
  label: string;
  icon: typeof LayoutDashboard;
}

const WORKSPACE_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Command Dashboard', icon: LayoutDashboard },
  { id: 'analysis', label: 'Drone Media AI', icon: Video },
  { id: 'navic', label: 'NavIC GNSS', icon: Satellite },
  { id: 'comparison', label: 'Before / After', icon: Columns2 },
  { id: 'map', label: 'Disaster Map', icon: Compass },
  { id: 'damage', label: 'Damage Assessment', icon: ShieldAlert },
  { id: 'agents', label: 'Agentic Planner', icon: Bot },
  { id: 'reports', label: 'Reports & Export', icon: FileSpreadsheet },
];

function ModuleLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="border border-slate-800 bg-[#0B1324] rounded-lg p-8 space-y-4 animate-pulse"
    >
      <div className="h-5 w-48 bg-slate-800 rounded" />
      <div className="h-4 w-80 bg-slate-800/70 rounded" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
        <div className="h-28 bg-slate-800/50 rounded" />
        <div className="h-28 bg-slate-800/50 rounded" />
        <div className="h-28 bg-slate-800/50 rounded" />
      </div>
    </div>
  );
}

export default function App() {
  const [currentView, setCurrentView] = useState<AppView>('landing');
  const [missions, setMissions] = useState<MissionAssessment[]>(SAMPLE_MISSIONS);
  const [activeMissionId, setActiveMissionId] = useState<string>(SAMPLE_MISSIONS[0].id);
  const [gcpList, setGcpList] = useState<GroundControlPoint[]>(GROUND_CONTROL_POINTS);
  const [activeNavicSnapshot, setActiveNavicSnapshot] = useState<NavicTelemetrySnapshot | null>(null);
  const [latestPlan, setLatestPlan] = useState<CollaborativePlan | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeMission = useMemo(
    () => missions.find((m) => m.id === activeMissionId) ?? missions[0],
    [missions, activeMissionId]
  );

  const handleNavigate = useCallback((view: AppView) => {
    setCurrentView(view);
    setMobileMenuOpen(false);
    if (typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleSelectMission = useCallback(
    (missionId: string, targetView?: AppView) => {
      setActiveMissionId(missionId);
      if (targetView) {
        handleNavigate(targetView);
      }
    },
    [handleNavigate]
  );

  const handleAddMission = useCallback((newMission: MissionAssessment) => {
    setMissions((prev) => [newMission, ...prev.filter((m) => m.id !== newMission.id)]);
    setActiveMissionId(newMission.id);
  }, []);

  const handleAddGcp = useCallback((gcp: GroundControlPoint) => {
    setGcpList((prev) => [gcp, ...prev.filter((g) => g.id !== gcp.id)]);
  }, []);

  const handleDeployNavicMissionToMap = useCallback(
    (mission: MissionAssessment, gcp?: GroundControlPoint) => {
      handleAddMission(mission);
      if (gcp) handleAddGcp(gcp);
      handleNavigate('map');
    },
    [handleAddMission, handleAddGcp, handleNavigate]
  );

  if (currentView === 'landing') {
    return <LandingView missions={missions} onNavigate={handleNavigate} />;
  }

  const activeNavMeta = WORKSPACE_NAV.find((n) => n.id === currentView);

  return (
    <div className="min-h-screen bg-[#060B16] text-slate-100 flex flex-col lg:flex-row">
      <a
        href="#main-workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:bg-yellow-400 focus:text-slate-950 focus:font-semibold focus:rounded-md"
      >
        Skip to main content
      </a>

      {/* Desktop Command Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-slate-800 bg-[#080F1E]">
        <div className="h-16 px-6 flex items-center border-b border-slate-800">
          <button
            type="button"
            onClick={() => handleNavigate('landing')}
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
          >
            DISASTER-X AI
          </button>
        </div>

        <nav aria-label="Workspace modules" className="flex-1 px-3 py-5 space-y-1">
          {WORKSPACE_NAV.map((item) => {
            const Icon = item.icon;
            const isActive = currentView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400 ${
                  isActive
                    ? 'bg-yellow-400 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3 text-xs">
          <div>
            <p className="font-mono text-[11px] text-slate-400">Active Mission</p>
            <p className="font-medium text-white truncate mt-0.5">{activeMission.name}</p>
            <p className="font-mono text-[11px] text-yellow-400 mt-0.5">
              {activeMission.isSimulatedAnalysis ? 'Simulated Demo Mode' : 'Live Feed'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleNavigate('landing')}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 border border-slate-700 rounded-md hover:border-slate-500 hover:text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
          >
            <Home className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Overview</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 lg:px-8 border-b border-slate-800 bg-[#060B16]/95 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-2 rounded-md border border-slate-800 text-slate-200 hover:border-yellow-400/60 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
            >
              {mobileMenuOpen ? (
                <X className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Menu className="w-4 h-4" aria-hidden="true" />
              )}
            </button>

            <div className="flex items-center gap-2 text-xs min-w-0">
              <button
                type="button"
                onClick={() => handleNavigate('landing')}
                className="lg:hidden font-display font-bold text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                DISASTER-X AI
              </button>
              <span className="hidden lg:inline font-mono text-slate-400">Command</span>
              <span className="hidden lg:inline text-slate-600" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-white truncate">
                {activeNavMeta?.label ?? 'Command'}
              </span>
              <span className="hidden sm:inline text-slate-600" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline font-mono text-[11px] text-slate-400 truncate">
                {activeMission.name}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate(currentView === 'analysis' ? 'reports' : 'analysis')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-yellow-400 text-slate-950 rounded-md hover:bg-yellow-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-yellow-400"
            >
              <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{currentView === 'analysis' ? 'Generate Report' : 'Analyze Media'}</span>
            </button>
          </div>
        </header>

        {mobileMenuOpen && (
          <nav
            aria-label="Mobile workspace navigation"
            className="lg:hidden border-b border-slate-800 bg-[#080F1E] px-4 py-3 space-y-1"
          >
            {WORKSPACE_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = currentView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs font-medium rounded-md cursor-pointer ${
                    isActive
                      ? 'bg-yellow-400 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleNavigate('landing')}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-xs font-medium text-slate-300 hover:bg-slate-800 rounded-md cursor-pointer"
            >
              <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Overview Landing</span>
            </button>
          </nav>
        )}

        <main
          id="main-workspace"
          tabIndex={-1}
          className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto focus:outline-none"
        >
          <ErrorBoundary onResetView={() => handleNavigate('dashboard')}>
            <Suspense fallback={<ModuleLoadingFallback />}>
              {currentView === 'dashboard' && (
                <CommandDashboard
                  missions={missions}
                  activeMissionId={activeMission.id}
                  onSelectMission={handleSelectMission}
                  onNavigate={handleNavigate}
                />
              )}

              {currentView === 'analysis' && (
                <DroneMediaAnalysis
                  missions={missions}
                  activeMission={activeMission}
                  activeNavicSnapshot={activeNavicSnapshot}
                  onSelectMission={(id) => handleSelectMission(id)}
                  onAddMission={handleAddMission}
                  onOpenNavicModule={() => handleNavigate('navic')}
                />
              )}

              {currentView === 'navic' && (
                <NavicNavigationModule
                  activeNavicSnapshot={activeNavicSnapshot}
                  onSelectNavicSnapshot={setActiveNavicSnapshot}
                  gcpList={gcpList}
                  onAddGcp={handleAddGcp}
                  onAddMissionAndOpenMap={handleDeployNavicMissionToMap}
                  onApplyToMediaAnalysis={() => handleNavigate('analysis')}
                />
              )}

              {currentView === 'comparison' && (
                <BeforeAfterComparison
                  missions={missions}
                  activeMission={activeMission}
                  onSelectMission={(id) => handleSelectMission(id)}
                />
              )}

              {currentView === 'map' && (
                <InteractiveDisasterMap
                  missions={missions}
                  activeMission={activeMission}
                  gcpList={gcpList}
                  onAddGcp={handleAddGcp}
                  onSelectMission={(id) => handleSelectMission(id)}
                />
              )}

              {currentView === 'damage' && (
                <DamageAssessmentView
                  missions={missions}
                  activeMission={activeMission}
                  onSelectMission={(id) => handleSelectMission(id)}
                />
              )}

              {currentView === 'agents' && (
                <AgenticResponsePlanner
                  missions={missions}
                  activeMission={activeMission}
                  onSelectMission={(id) => handleSelectMission(id)}
                  onPlanUpdated={setLatestPlan}
                />
              )}

              {currentView === 'reports' && (
                <ReportGenerationView
                  missions={missions}
                  activeMission={activeMission}
                  latestPlan={latestPlan}
                  onSelectMission={(id) => handleSelectMission(id)}
                />
              )}
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
}
