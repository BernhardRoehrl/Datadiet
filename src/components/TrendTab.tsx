import { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts';
import {
  Info,
  Flame,
  Sparkles,
  AlertTriangle,
  TrendingDown,
  TrendingUp,
  Target,
  Activity,
  Check,
  ChevronRight,
  Footprints,
} from 'lucide-react';
import {
  WORKOUT_META,
  type AnalyticsSummary,
  type DailyLog,
  type FormulaBreakdown,
  type Phase,
  type Workout,
} from '../types/models';
import { addDays, diffDays, formatDateDe, formatShortDe, todayIso } from '../lib/dates';
import { APP_CONFIG } from '../config/app';
import { evaluatePhaseCompliance } from '../lib/analytics';
import { ProgressRing } from './ProgressRing';

interface TrendTabProps {
  todayLog: DailyLog | null;
  todayWorkouts: Workout[];
  activePhase: Phase | null;
  analytics: AnalyticsSummary;
  workouts: Workout[];
  onOpenFormula: (b: FormulaBreakdown) => void;
  onJumpToToday: () => void;
  onJumpToPhases: () => void;
}

function fmtSigned(val: number | null, decimals = 0, suffix = ''): string {
  if (val === null) return '—';
  const sign = val > 0 ? '+' : '';
  const body = decimals === 0 ? String(Math.round(val)) : val.toFixed(decimals).replace('.', ',');
  return `${sign}${body}${suffix}`;
}

export function TrendTab({
  todayLog,
  todayWorkouts,
  activePhase,
  analytics,
  workouts,
  onOpenFormula,
  onJumpToToday,
  onJumpToPhases,
}: TrendTabProps) {
  const isCut = (activePhase?.mode ?? 'cut') === 'cut';

  const targetCals = analytics.effectiveTargetCalories;
  const loggedCals = todayLog?.calories ?? null;
  const ringPercent =
    targetCals && loggedCals
      ? Math.min(100, Math.round((loggedCals / targetCals) * 100))
      : (todayLog?.weight_kg ? 50 : 0) + (loggedCals ? 50 : 0);

  const ringAccent =
    targetCals && loggedCals && isCut && loggedCals > targetCals + 200
      ? 'amber'
      : isCut
        ? 'flame'
        : 'emerald';

  const phaseWeek =
    activePhase != null ? Math.max(1, Math.floor(diffDays(activePhase.start_date, todayIso()) / 7) + 1) : 1;

  function getRateColor(): string {
    const g = analytics.weeklyRateGrams;
    const pct = analytics.weeklyRatePct;
    if (g === null || pct === null) return 'text-slate-300';
    if (analytics.isProvisionalWindow) {
      if (isCut) return pct <= -0.2 ? 'text-emerald-400' : 'text-amber-300';
      return g >= 25 && g <= 220 ? 'text-emerald-400' : 'text-amber-300';
    }
    if (isCut) {
      if (pct < -1.15) return 'text-amber-400';
      if (pct <= -0.2) return 'text-emerald-400';
      return 'text-rose-400';
    }
    if (g > 220) return 'text-amber-400';
    if (g >= 25) return 'text-emerald-400';
    return 'text-slate-300';
  }

  const plateauStyles = {
    on_track: 'bg-emerald-500/10 border-emerald-400/25 text-emerald-200',
    recomp_hint: 'bg-amber-500/10 border-amber-400/25 text-amber-200',
    too_fast: 'bg-amber-500/10 border-amber-400/25 text-amber-200',
    slow_or_plateau: 'bg-rose-500/10 border-rose-400/25 text-rose-200',
    insufficient_data: 'bg-white/[0.04] border-white/[0.08] text-slate-300',
  }[analytics.plateau.level];

  // Live 14-day Diet Compliance for the active phase
  const recentCompliance = useMemo(() => {
    const points = activePhase
      ? analytics.series.filter((p) => p.date >= activePhase.start_date)
      : analytics.series;
    return evaluatePhaseCompliance(points, activePhase, analytics.effectiveTargetCalories, 'recent14');
  }, [analytics.series, activePhase, analytics.effectiveTargetCalories]);

  // Live 8-week sRPE load chart anchored to latest date / today
  const weeklyLoadData = useMemo(() => {
    const endIso = analytics.latestDate ?? todayIso();
    const weeks: { label: string; gym: number; cardio: number; total: number }[] = [];
    for (let w = 7; w >= 0; w--) {
      const wEnd = addDays(endIso, -w * 7);
      const wStart = addDays(wEnd, -6);
      let gym = 0;
      let cardio = 0;
      for (const wo of workouts) {
        if (wo.date >= wStart && wo.date <= wEnd) {
          const load = wo.duration_min * wo.rpe;
          if (wo.type === 'gym') gym += load;
          else cardio += load;
        }
      }
      weeks.push({
        label: formatShortDe(wEnd),
        gym,
        cardio,
        total: gym + cardio,
      });
    }
    return weeks;
  }, [analytics.latestDate, workouts]);

  const hasWeight = todayLog?.weight_kg != null;
  const hasCalories = todayLog?.calories != null;
  const missingCore = (hasWeight ? 0 : 1) + (hasCalories ? 0 : 1);

  return (
    <div className="space-y-4">
      {/* Top Bar: Compact Today Check-in Shortcut + Active Phase Pill */}
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={onJumpToToday}
          className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-3 py-2 rounded-2xl border text-left transition ${
            missingCore === 0
              ? 'bg-emerald-500/[0.08] border-emerald-400/25 text-emerald-200 hover:border-emerald-400/45'
              : 'bg-amber-500/[0.08] border-amber-400/30 text-amber-200 hover:border-amber-400/50'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 truncate text-[11px] font-bold tabular-nums">
            {missingCore === 0 ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">
                  Heute: {todayLog?.weight_kg?.toFixed(1).replace('.', ',')} kg · {todayLog?.calories} kcal
                  {todayWorkouts.length > 0
                    ? ` · ${todayWorkouts.map((w) => WORKOUT_META[w.type].emoji).join('')}`
                    : todayLog?.rest_day
                      ? ' · 🛋️'
                      : ''}
                </span>
              </>
            ) : (
              <span className="truncate">
                Heute: {missingCore} {missingCore === 1 ? 'Check-in offen' : 'Check-ins offen'}
              </span>
            )}
          </div>
          <ChevronRight className="w-3.5 h-3.5 shrink-0 opacity-70" />
        </button>

        <button
          onClick={onJumpToPhases}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-bold tracking-wide border shrink-0 transition ${
            isCut
              ? 'bg-[#FF6B35]/15 border-[#FF6B35]/30 text-[#FF8A4C]'
              : 'bg-teal-500/15 border-teal-400/30 text-teal-300'
          }`}
        >
          {isCut ? <TrendingDown className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
          <span className="max-w-[130px] truncate">{activePhase?.name ?? (isCut ? 'Cut' : 'Gain')}</span>
          <span className="opacity-65">· W{phaseWeek}</span>
        </button>
      </div>

      {/* Hero KPI Card */}
      <section className={`rounded-3xl p-5 ${isCut ? 'ember-hero-cut' : 'ember-hero-gain'} space-y-4`}>
        <div className="flex items-center gap-4">
          <ProgressRing percent={ringPercent} size={96} strokeWidth={8} accent={ringAccent}>
            {loggedCals !== null ? (
              <>
                <span className="text-lg font-extrabold tabular-nums text-white leading-none">{loggedCals}</span>
                <span className="text-[10px] text-slate-400 mt-1">
                  {targetCals ? `/ ${targetCals} kcal` : 'kcal'}
                </span>
              </>
            ) : (
              <>
                <Flame className={`w-6 h-6 ${isCut ? 'text-[#FF7A45]' : 'text-teal-400'}`} />
                <span className="text-[10px] text-slate-400 mt-1 font-medium">
                  {todayLog?.weight_kg ? '1/2' : 'Start'}
                </span>
              </>
            )}
          </ProgressRing>

          <div className="flex-1 min-w-0 space-y-2">
            {/* Trend Weight */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">EWMA Trendgewicht</p>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-3xl font-extrabold tracking-tight text-white tabular-nums">
                    {analytics.latestTrendKg !== null
                      ? analytics.latestTrendKg.toFixed(1).replace('.', ',')
                      : '—'}
                  </span>
                  <span className="text-sm font-medium text-slate-400">kg</span>
                </div>
              </div>
              <button
                onClick={() => onOpenFormula(analytics.formulas.trend)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
                title="Formel anzeigen"
              >
                <Info className="w-4 h-4" />
              </button>
            </div>

            {/* Weekly Rate */}
            <button
              onClick={() => onOpenFormula(analytics.formulas.rate)}
              className="w-full text-left group flex items-center justify-between gap-2 rounded-2xl bg-black/25 border border-white/[0.05] px-3 py-2 hover:border-white/15 transition"
            >
              <div>
                <p className="text-[10px] uppercase tracking-wider text-slate-400">
                  {analytics.isProvisionalWindow
                    ? `Frühtendenz (${analytics.effectiveWindowDays}T · vorläufig)`
                    : `Tempo (${analytics.windowDays}T-Trend)`}
                </p>
                <p className={`text-sm font-bold tabular-nums ${getRateColor()}`}>
                  {analytics.weeklyRateGrams !== null ? (
                    <>
                      {fmtSigned(analytics.weeklyRateGrams, 0, ' g/W')}
                      <span className="text-slate-400 font-medium mx-1.5">·</span>
                      {fmtSigned(analytics.weeklyRatePct, 2, ' %/W')}
                    </>
                  ) : (
                    <span className="text-slate-300 font-semibold">
                      Ab Tag 7 · Tag {analytics.phaseDayCount}/7
                    </span>
                  )}
                </p>
              </div>
              <Info className="w-3.5 h-3.5 text-slate-500 group-hover:text-white transition shrink-0" />
            </button>
          </div>
        </div>

        {/* Bottom 2 Mini Metrics: Derived TDEE & Physical Energy Balance */}
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          <button
            onClick={() => onOpenFormula(analytics.formulas.tdee)}
            className="text-left rounded-2xl bg-black/25 border border-white/[0.06] p-3 hover:border-white/15 transition group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-medium">
                {analytics.isProvisionalWindow ? 'TDEE (vorläufig)' : 'Echter TDEE'}
              </span>
              <Info className="w-3.5 h-3.5 text-slate-500 group-hover:text-white" />
            </div>
            <p className="text-xl font-extrabold text-white tabular-nums mt-0.5">
              {analytics.tdeeKcal !== null ? `${analytics.isProvisionalWindow ? '~' : ''}${analytics.tdeeKcal}` : '—'}
              <span className="text-xs font-normal text-slate-400 ml-1">kcal</span>
            </p>
            <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
              {analytics.trackedCaloriesDays}/{analytics.effectiveWindowDays} Tage
              {analytics.estimatedCaloriesDays > 0 ? ` · ${analytics.estimatedCaloriesDays}× ~` : ''}
            </p>
          </button>

          <button
            onClick={() => onOpenFormula(analytics.formulas.balance)}
            className="text-left rounded-2xl bg-black/25 border border-white/[0.06] p-3 hover:border-white/15 transition group"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400 font-medium">Physik. Bilanz</span>
              <Info className="w-3.5 h-3.5 text-slate-500 group-hover:text-white" />
            </div>
            <p
              className={`text-xl font-extrabold tabular-nums mt-0.5 ${
                analytics.physicalBalanceKcal === null
                  ? 'text-white'
                  : isCut
                    ? analytics.physicalBalanceKcal <= -150
                      ? 'text-emerald-400'
                      : analytics.isProvisionalWindow
                        ? 'text-amber-300'
                        : 'text-rose-400'
                    : analytics.physicalBalanceKcal >= 30 && analytics.physicalBalanceKcal <= 300
                      ? 'text-emerald-400'
                      : 'text-amber-400'
              }`}
            >
              {fmtSigned(analytics.physicalBalanceKcal, 0)}
              <span className="text-xs font-normal text-slate-400 ml-1">kcal/T</span>
            </p>
            <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
              {analytics.physicalBalanceKcal === null
                ? analytics.phaseDayCount < 7
                  ? `Ab Tag 7 (${analytics.phaseDayCount}/7)`
                  : 'Aus Waage abgeleitet'
                : analytics.isProvisionalWindow
                  ? `Tendenz (${analytics.effectiveWindowDays}T)`
                  : analytics.physicalBalanceKcal <= 0
                    ? 'Echtes Defizit'
                    : 'Echter Überschuss'}
            </p>
          </button>
        </div>
      </section>

      {/* Plateau / Progress Checker Banner */}
      <button
        onClick={() => onOpenFormula(analytics.plateau.breakdown)}
        className={`w-full text-left rounded-2xl border px-4 py-3 flex items-start gap-3 transition hover:brightness-110 ${plateauStyles}`}
      >
        {analytics.plateau.level === 'on_track' ? (
          <Sparkles className="w-5 h-5 shrink-0 mt-0.5 text-emerald-400" />
        ) : analytics.plateau.level === 'insufficient_data' ? (
          <Flame className={`w-5 h-5 shrink-0 mt-0.5 ${isCut ? 'text-[#FF8A4C]' : 'text-teal-400'}`} />
        ) : (
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 opacity-90" />
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold uppercase tracking-wide">{analytics.plateau.headline}</p>
            <Info className="w-3.5 h-3.5 opacity-60 shrink-0" />
          </div>
          <p className="text-xs opacity-85 mt-0.5 leading-relaxed">{analytics.plateau.detail}</p>
        </div>
      </button>

      {/* Zielplan Panel */}
      {analytics.goalPlan && (
        <section className="ember-card rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-8 h-8 rounded-2xl flex items-center justify-center ${
                  isCut ? 'bg-[#FF6B35]/15 text-[#FF8A4C]' : 'bg-teal-500/15 text-teal-300'
                }`}
              >
                <Target className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">
                  Zielplan · {analytics.goalPlan.targetWeightKg.toFixed(1).replace('.', ',')} kg
                </h2>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {analytics.goalPlan.targetDate
                    ? `Zieldatum ${formatDateDe(analytics.goalPlan.targetDate)} (${analytics.goalPlan.daysRemaining ?? 0} Tage)`
                    : 'Offenes Zieldatum'}
                  {' · '}
                  {fmtSigned(analytics.goalPlan.remainingKg, 1, ' kg')} offen
                </p>
              </div>
            </div>
            <button
              onClick={() => onOpenFormula(analytics.goalPlan!.breakdown)}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
              title="Zielplan-Rechnung anzeigen"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1">
            <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  isCut ? 'flame-gradient' : 'gain-gradient'
                }`}
                style={{ width: `${Math.max(4, analytics.goalPlan.progressPct)}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[10px] text-slate-500 tabular-nums">
              <span>Start-Trend {analytics.goalPlan.startWeightKg.toFixed(1).replace('.', ',')} kg</span>
              <span className="font-semibold text-slate-300">{analytics.goalPlan.progressPct}%</span>
              <span>Ziel {analytics.goalPlan.targetWeightKg.toFixed(1).replace('.', ',')} kg</span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-[#0D1017] border border-white/[0.06] p-3">
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Nötige Bilanz / Tag
              </p>
              <p className="text-base font-extrabold text-white tabular-nums mt-0.5">
                {analytics.goalPlan.requiredDailyBalanceKcal !== null
                  ? `${fmtSigned(analytics.goalPlan.requiredDailyBalanceKcal, 0)} kcal`
                  : '—'}
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                {analytics.goalPlan.recommendedDailyCalories !== null
                  ? `≈ ${analytics.goalPlan.recommendedDailyCalories} kcal/Tag essen`
                  : analytics.goalPlan.requiredWeeklyGrams !== null
                    ? `${fmtSigned(analytics.goalPlan.requiredWeeklyGrams, 0, ' g/Woche')}`
                    : 'Zieldatum angeben'}
              </p>
            </div>

            <div className="rounded-2xl bg-[#0D1017] border border-white/[0.06] p-3">
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Prognose (Kurve)
              </p>
              <p
                className={`text-base font-extrabold tabular-nums mt-0.5 ${
                  analytics.goalPlan.paceStatus === 'on_schedule' || analytics.goalPlan.paceStatus === 'reached'
                    ? 'text-emerald-400'
                    : analytics.goalPlan.paceStatus === 'behind'
                      ? 'text-amber-400'
                      : analytics.goalPlan.paceStatus === 'wrong_direction'
                        ? 'text-rose-400'
                        : 'text-slate-300'
                }`}
              >
                {analytics.goalPlan.paceStatus === 'reached'
                  ? 'Erreicht!'
                  : analytics.goalPlan.estimatedDate
                    ? formatDateDe(analytics.goalPlan.estimatedDate)
                    : analytics.goalPlan.paceStatus === 'pending_curve'
                      ? 'Ab Tag 7'
                      : 'Kurve flach'}
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5 tabular-nums">
                {analytics.goalPlan.daysAheadOrBehind !== null && analytics.goalPlan.estimatedDate
                  ? analytics.goalPlan.daysAheadOrBehind >= 0
                    ? `${analytics.goalPlan.daysAheadOrBehind}T vor Ziel`
                    : `${Math.abs(analytics.goalPlan.daysAheadOrBehind)}T hinter Plan`
                  : analytics.goalPlan.paceStatus === 'pending_curve'
                    ? 'Sammelt Block-Daten'
                    : 'Tempo anpassen'}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* WEEKLY INTAKE AVERAGE + 2W COMPLIANCE + BINGE TRACKER */}
      <section className="ember-card rounded-3xl p-4 space-y-3.5">
        <div className="flex items-center gap-3.5">
          <ProgressRing
            percent={recentCompliance.ratePct ?? 0}
            size={82}
            strokeWidth={7}
            accent={(recentCompliance.ratePct ?? 0) >= 75 ? 'emerald' : 'amber'}
          >
            <span className="text-lg font-extrabold text-white tabular-nums">
              {recentCompliance.ratePct !== null ? `${recentCompliance.ratePct}%` : '—'}
            </span>
          </ProgressRing>
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-1">
              <h3 className="text-sm font-bold text-white">Zufuhr-Wochenschnitt & Compliance</h3>
              <button
                onClick={() => onOpenFormula(recentCompliance.breakdown)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
                title="Compliance- & Binge-Regel anzeigen"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed tabular-nums">
              {recentCompliance.targetKcal === null
                ? 'Lege unter Phasen ein Kalorienziel oder Zieldatum + TDEE fest.'
                : recentCompliance.evaluatedWeeks > 0
                  ? `${recentCompliance.weeksInTarget}/${recentCompliance.evaluatedWeeks} ${
                      recentCompliance.evaluatedWeeks === 1 ? 'Woche' : 'Wochen'
                    } im 7T-Schnitt (${recentCompliance.minAllowedKcal}–${recentCompliance.maxAllowedKcal} kcal).`
                  : 'Ab 4 Kalorientagen in einer 7T-Woche.'}
            </p>
          </div>
        </div>

        {/* 7-Day Weekly Average Intake Comparison (Current Week vs. Prior Week) */}
        {(() => {
          const latestWeek = recentCompliance.weeks[recentCompliance.weeks.length - 1] ?? null;
          const prevWeek =
            recentCompliance.weeks.length >= 2
              ? recentCompliance.weeks[recentCompliance.weeks.length - 2]
              : null;
          const currentAvg = latestWeek?.avgKcal ?? analytics.phaseAvgCaloriesKcal;
          const targetDiff =
            currentAvg !== null && recentCompliance.targetKcal !== null
              ? currentAvg - recentCompliance.targetKcal
              : null;

          return (
            <div className="grid grid-cols-2 gap-2.5 tabular-nums">
              <div className="rounded-2xl bg-[#0D1017] border border-white/[0.06] p-3">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Ø Zufuhr (7T-Woche)
                  </p>
                  {latestWeek && (
                    <span
                      className={`text-[10px] font-bold ${
                        latestWeek.compliant ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {latestWeek.compliant ? '✓' : '✗'}
                    </span>
                  )}
                </div>
                <p className="text-lg font-extrabold text-white mt-0.5">
                  {currentAvg !== null ? currentAvg : '—'}
                  <span className="text-xs font-normal text-slate-400 ml-1">kcal/T</span>
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {targetDiff !== null
                    ? `${targetDiff > 0 ? '+' : ''}${targetDiff} kcal vs. Ziel (${recentCompliance.targetKcal})`
                    : latestWeek
                      ? `${latestWeek.trackedDays}T erfasst`
                      : 'Noch keine Kalorien'}
                </p>
              </div>

              <div className="rounded-2xl bg-[#0D1017] border border-white/[0.06] p-3">
                <div className="flex items-center justify-between gap-1">
                  <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                    Vorwoche (7T)
                  </p>
                  {prevWeek && (
                    <span
                      className={`text-[10px] font-bold ${
                        prevWeek.compliant ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {prevWeek.compliant ? '✓' : '✗'}
                    </span>
                  )}
                </div>
                <p className="text-lg font-extrabold text-slate-200 mt-0.5">
                  {prevWeek ? prevWeek.avgKcal : '—'}
                  <span className="text-xs font-normal text-slate-400 ml-1">kcal/T</span>
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {prevWeek
                    ? `${formatShortDe(prevWeek.startDate)}–${formatShortDe(prevWeek.endDate)} (${prevWeek.trackedDays}T)`
                    : 'Ab Woche 2 im Block'}
                </p>
              </div>
            </div>
          );
        })()}

        {recentCompliance.bingeThresholdKcal !== null && (
          <button
            onClick={() => onOpenFormula(recentCompliance.breakdown)}
            className={`w-full text-left rounded-2xl border px-3 py-2 text-[11px] leading-snug transition tabular-nums ${
              recentCompliance.bingeWarning
                ? 'bg-rose-500/12 border-rose-400/35 text-rose-200'
                : recentCompliance.bingeDays.length > 0
                  ? 'bg-amber-500/10 border-amber-400/25 text-amber-200'
                  : 'bg-white/[0.03] border-white/[0.06] text-slate-400'
            }`}
          >
            {recentCompliance.bingeWarning ? (
              <>
                <strong className="text-rose-300">
                  ⚠️ {recentCompliance.bingeDays.length} Binge-Tage (&gt; {recentCompliance.bingeThresholdKcal} kcal)
                </strong>{' '}
                — Ziel evtl. zu aggressiv (Diät-Sabotage-Risiko).
              </>
            ) : recentCompliance.bingeDays.length === 1 ? (
              <>
                <strong className="text-amber-300">
                  ⚡ 1 Ausreißer (&gt; {recentCompliance.bingeThresholdKcal} kcal)
                </strong>{' '}
                in 2 Wochen — im Rahmen, solange Wochenschnitt passt.
              </>
            ) : (
              <>✓ 0 Binge-Tage (&gt; {recentCompliance.bingeThresholdKcal} kcal) in 2 Wochen</>
            )}
          </button>
        )}
      </section>

      {/* FULL-WIDTH 8W TRAINING LOAD */}
      <section className="ember-card rounded-3xl p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-teal-400" />
            <div>
              <h3 className="text-sm font-bold text-white leading-tight">Trainingsload (8W)</h3>
              <p className="text-[10px] text-slate-400 tabular-nums">
                Aktuelle 7T: {analytics.weeklyLoadCurrent} AU (Vorwoche: {analytics.weeklyLoadPrevious} AU)
              </p>
            </div>
          </div>
          <button
            onClick={() => onOpenFormula(analytics.formulas.load)}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
            title="Trainingsload-Formel anzeigen"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>
        <div className="h-32 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyLoadData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
              <XAxis
                dataKey="label"
                tick={{ fill: '#7C8598', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis tick={{ fill: '#7C8598', fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#131722',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '14px',
                  fontSize: '11px',
                }}
              />
              <Bar dataKey="gym" name="Gym" stackId="a" fill="#FF7A45" radius={[0, 0, 3, 3]} isAnimationActive={false} />
              <Bar
                dataKey="cardio"
                name="Cardio/Sonst."
                stackId="a"
                fill="#2DD4BF"
                radius={[3, 3, 0, 0]}
                isAnimationActive={false}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* OPTIONAL NEAT / STEPS 14T CARD (only shown once steps/commute bike are tracked in last 14 days) */}
      {analytics.avgNeatSteps14d !== null && (
        <section className="ember-card rounded-3xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/15 text-sky-300 flex items-center justify-center shrink-0">
              <Footprints className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Alltags-NEAT (14T)
              </p>
              <p className="text-lg font-extrabold text-white tabular-nums">
                Ø {analytics.avgNeatSteps14d.toLocaleString('de-DE')}{' '}
                <span className="text-xs font-normal text-slate-400">Schritte/Tag</span>
              </p>
              <p className="text-[10px] text-slate-400 tabular-nums">
                {analytics.trackedNeatDays14d} erfasste Tage · inkl. Alltagsrad ({APP_CONFIG.commuteBikeStepsPerMin} Schr./min)
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
