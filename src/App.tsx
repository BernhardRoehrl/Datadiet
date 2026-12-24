import { useCallback, useEffect, useMemo, useState } from 'react';
import { HelpCircle } from 'lucide-react';
import { APP_CONFIG } from './config/app';
import {
  addWorkout,
  db,
  deleteDailyLog,
  deletePhase,
  deleteWorkout,
  ensureActivePhase,
  startNewPhase,
  updatePhase,
  upsertDailyLog,
} from './db/database';
import { computeAnalytics } from './lib/analytics';
import { loadDemoBackup } from './lib/exportImport';
import { todayIso } from './lib/dates';
import type { DailyLog, FormulaBreakdown, GoalStrategy, Phase, PhaseMode, Workout } from './types/models';
import { BottomNav, type AppTab } from './components/BottomNav';
import { FormulaModal } from './components/FormulaModal';
import { PhaseWizardModal } from './components/PhaseWizardModal';
import { TodayTab } from './components/TodayTab';
import { TrendTab } from './components/TrendTab';
import { AnalyticsTab } from './components/AnalyticsTab';
import { HistoryTab } from './components/HistoryTab';
import { PhasesDataTab } from './components/PhasesDataTab';

export function App() {
  const [tab, setTab] = useState<AppTab>('trend');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso());
  const [focusedPhaseId, setFocusedPhaseId] = useState<string | null>(null);
  const [windowDays, setWindowDays] = useState<14 | 28>(14);
  const [formulaModal, setFormulaModal] = useState<FormulaBreakdown | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardFirstSetup, setWizardFirstSetup] = useState(false);

  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [phases, setPhases] = useState<Phase[]>([]);
  const [ready, setReady] = useState(false);

  const loadAll = useCallback(async (snapToLatestDate = false) => {
    const existingCount = await db.phases.count();
    const logCount = await db.daily_logs.count();
    if (existingCount === 0 && logCount === 0) {
      setWizardFirstSetup(true);
      setWizardOpen(true);
    }
    await ensureActivePhase();
    const [allLogs, allWorkouts, allPhases] = await Promise.all([
      db.daily_logs.orderBy('date').toArray(),
      db.workouts.orderBy('date').toArray(),
      db.phases.orderBy('start_date').toArray(),
    ]);
    setLogs(allLogs);
    setWorkouts(allWorkouts);
    setPhases(allPhases);
    if (snapToLatestDate && allLogs.length > 0) {
      const newest = allLogs[allLogs.length - 1].date;
      const today = todayIso();
      setSelectedDate(newest < today ? newest : today);
    }
    setReady(true);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const activePhase = useMemo(
    () => phases.find((p) => p.end_date === null) ?? phases[phases.length - 1] ?? null,
    [phases]
  );

  const analytics = useMemo(
    () => computeAnalytics(logs, workouts, activePhase, windowDays),
    [logs, workouts, activePhase, windowDays]
  );

  const dayLog = useMemo(
    () => logs.find((l) => l.date === selectedDate) ?? null,
    [logs, selectedDate]
  );

  const dayWorkouts = useMemo(
    () => workouts.filter((w) => w.date === selectedDate),
    [workouts, selectedDate]
  );

  const todayDateIso = todayIso();
  const todayLog = useMemo(
    () => logs.find((l) => l.date === todayDateIso) ?? null,
    [logs, todayDateIso]
  );
  const todayWorkouts = useMemo(
    () => workouts.filter((w) => w.date === todayDateIso),
    [workouts, todayDateIso]
  );

  const lastKnownWeight = useMemo(() => {
    for (let i = logs.length - 1; i >= 0; i--) {
      if (logs[i].weight_kg !== null) return logs[i].weight_kg;
    }
    return null;
  }, [logs]);

  const lastKnownWaist = useMemo(() => {
    for (let i = logs.length - 1; i >= 0; i--) {
      const w = logs[i].waist_cm;
      if (w !== null) return { value: w, date: logs[i].date };
    }
    return null;
  }, [logs]);

  async function handleSaveLog(date: string, patch: Partial<Omit<DailyLog, 'date' | 'updated_at'>>) {
    await upsertDailyLog(date, patch);
    await loadAll();
  }

  async function handleAddWorkout(w: Omit<Workout, 'id' | 'updated_at'>) {
    await addWorkout(w);
    await loadAll();
  }

  async function handleDeleteWorkout(id: string) {
    await deleteWorkout(id);
    await loadAll();
  }

  async function handleDeleteDate(date: string) {
    await deleteDailyLog(date);
    await loadAll();
  }

  async function handleStartNewPhase(input: {
    name: string;
    mode: PhaseMode;
    start_date: string;
    goal_strategy: GoalStrategy;
    target_rate_value: number;
    target_calories: number | null;
    initial_tdee_kcal: number | null;
    target_weight_kg: number | null;
    target_date: string | null;
  }) {
    if (wizardFirstSetup && activePhase && logs.length === 0) {
      // Update the initial default phase in-place rather than leaving an empty closed phase behind
      await updatePhase({
        ...activePhase,
        name: input.name,
        mode: input.mode,
        start_date: input.start_date,
        goal_strategy: input.goal_strategy,
        target_rate_value: input.target_rate_value,
        target_rate_unit: input.mode === 'cut' ? 'pct_per_week' : 'g_per_week',
        target_calories: input.target_calories,
        initial_tdee_kcal: input.initial_tdee_kcal,
        target_weight_kg: input.target_weight_kg,
        target_date: input.target_date,
      });
      setWizardFirstSetup(false);
    } else {
      await startNewPhase(input);
    }
    await loadAll();
  }

  async function handleUpdatePhase(p: Phase) {
    await updatePhase(p);
    await loadAll();
  }

  async function handleDeletePhase(id: string) {
    await deletePhase(id);
    await loadAll();
  }

  async function handleClearAllData() {
    await db.transaction('rw', db.daily_logs, db.workouts, db.phases, async () => {
      await db.daily_logs.clear();
      await db.workouts.clear();
      await db.phases.clear();
    });
    await loadAll();
  }

  const isCut = (activePhase?.mode ?? 'cut') === 'cut';

  return (
    <div className="min-h-screen bg-[#0C0E13] text-[#F4F5F7] pb-28">
      {/* Top Brand Header */}
      <header className="sticky top-0 z-30 bg-[#0C0E13]/85 backdrop-blur-xl border-b border-white/[0.05] pt-[env(safe-area-inset-top)]">
        <div className="max-w-2xl mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/logo-mark.png"
              alt="DataDiet Logo"
              className={`w-9 h-9 rounded-xl object-cover shadow-lg border ${
                isCut ? 'border-[#FF6B35]/35' : 'border-teal-400/35'
              }`}
            />
            <div className="leading-none">
              <h1 className="text-sm font-extrabold tracking-tight text-white">{APP_CONFIG.name}</h1>
              <p className="text-[10px] text-slate-400 font-medium mt-0.5">{APP_CONFIG.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
              {logs.length > 0 ? `${logs.length} Tage geloggt` : 'Bereit'}
            </span>
            <button
              onClick={() => {
                setWizardFirstSetup(true);
                setWizardOpen(true);
              }}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
              title="Kurz-Guide & Einrichtung öffnen"
              aria-label="Guide öffnen"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-2xl mx-auto px-4 pt-4">
        {!ready ? (
          <div className="py-20 text-center text-xs text-slate-500">Lade Daten…</div>
        ) : (
          <>
            {tab === 'today' && (
              <TodayTab
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                dayLog={dayLog}
                dayWorkouts={dayWorkouts}
                lastKnownWeight={lastKnownWeight}
                lastKnownWaist={lastKnownWaist}
                activePhase={activePhase}
                analytics={analytics}
                onSaveLog={handleSaveLog}
                onAddWorkout={handleAddWorkout}
                onDeleteWorkout={handleDeleteWorkout}
                onJumpToTrend={() => setTab('trend')}
                onJumpToPhases={() => setTab('phases')}
              />
            )}

            {tab === 'trend' && (
              <TrendTab
                todayLog={todayLog}
                todayWorkouts={todayWorkouts}
                activePhase={activePhase}
                analytics={analytics}
                workouts={workouts}
                onOpenFormula={setFormulaModal}
                onJumpToToday={() => {
                  setSelectedDate(todayIso());
                  setTab('today');
                }}
                onJumpToPhases={() => setTab('phases')}
              />
            )}

            {tab === 'analytics' && (
              <AnalyticsTab
                analytics={analytics}
                phases={phases}
                activePhase={activePhase}
                focusedPhaseId={focusedPhaseId}
                windowDays={windowDays}
                onChangeWindowDays={setWindowDays}
                onOpenFormula={setFormulaModal}
              />
            )}

            {tab === 'history' && (
              <HistoryTab
                logs={logs}
                workouts={workouts}
                activePhase={activePhase}
                onEditDate={(d) => {
                  setSelectedDate(d);
                  setTab('today');
                }}
                onDeleteDate={handleDeleteDate}
              />
            )}

            {tab === 'phases' && (
              <PhasesDataTab
                phases={phases}
                activePhase={activePhase}
                effectiveTargetCalories={analytics.effectiveTargetCalories}
                totalLogs={logs.length}
                totalWorkouts={workouts.length}
                onOpenNewPhaseWizard={() => {
                  setWizardFirstSetup(false);
                  setWizardOpen(true);
                }}
                onUpdatePhase={handleUpdatePhase}
                onDeletePhase={handleDeletePhase}
                onInspectPhaseInAnalytics={(phaseId) => {
                  setFocusedPhaseId(phaseId);
                  setTab('analytics');
                }}
                onReloadAll={(snap) => loadAll(Boolean(snap))}
                onClearAllData={handleClearAllData}
              />
            )}
          </>
        )}
      </main>

      <BottomNav active={tab} onChange={setTab} phaseMode={activePhase?.mode ?? 'cut'} />
      <FormulaModal breakdown={formulaModal} onClose={() => setFormulaModal(null)} />
      <PhaseWizardModal
        open={wizardOpen}
        isFirstSetup={wizardFirstSetup}
        currentTrendKg={analytics.latestTrendKg}
        currentTdeeKcal={analytics.tdeeKcal}
        onClose={() => {
          setWizardOpen(false);
          setWizardFirstSetup(false);
        }}
        onComplete={handleStartNewPhase}
        onUploadBackupInstead={() => setTab('phases')}
        onLoadDemoData={async () => {
          await loadDemoBackup();
          await loadAll(true);
          setTab('trend');
        }}
      />
    </div>
  );
}

export default App;
