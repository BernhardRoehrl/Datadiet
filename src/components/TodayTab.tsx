import { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Calendar,
  Info,
  Scale,
  Flame,
  Dumbbell,
  Plus,
  Trash2,
  Ruler,
  ChevronDown,
  ChevronUp,
  Check,
  Circle,
  Sparkles,
  AlertTriangle,
  TrendingDown,
  TrendingUp,
  Target,
  X,
} from 'lucide-react';
import {
  CARDIO_ZONES,
  WORKOUT_META,
  type AnalyticsSummary,
  type CardioZone,
  type DailyLog,
  type FormulaBreakdown,
  type Phase,
  type Workout,
  type WorkoutType,
} from '../types/models';
import { addDays, diffDays, formatDateDe, formatFullDe, todayIso } from '../lib/dates';
import { ProgressRing } from './ProgressRing';

interface TodayTabProps {
  selectedDate: string;
  onSelectDate: (date: string) => void;
  dayLog: DailyLog | null;
  dayWorkouts: Workout[];
  lastKnownWeight: number | null;
  lastKnownWaist: { value: number; date: string } | null;
  activePhase: Phase | null;
  analytics: AnalyticsSummary;
  onSaveLog: (date: string, patch: Partial<Omit<DailyLog, 'date' | 'updated_at'>>) => Promise<void>;
  onAddWorkout: (w: Omit<Workout, 'id' | 'updated_at'>) => Promise<void>;
  onDeleteWorkout: (id: string) => Promise<void>;
  onOpenFormula: (b: FormulaBreakdown) => void;
  onJumpToPhases: () => void;
}

const WORKOUT_TYPES: WorkoutType[] = [
  'gym',
  'run',
  'walk',
  'walk_indoor',
  'bicycle',
  'swim',
  'motorcycle',
  'other',
];

function fmtSigned(val: number | null, decimals = 0, suffix = ''): string {
  if (val === null) return '—';
  const sign = val > 0 ? '+' : '';
  const body = decimals === 0 ? String(Math.round(val)) : val.toFixed(decimals).replace('.', ',');
  return `${sign}${body}${suffix}`;
}

export function TodayTab({
  selectedDate,
  onSelectDate,
  dayLog,
  dayWorkouts,
  lastKnownWeight,
  lastKnownWaist,
  activePhase,
  analytics,
  onSaveLog,
  onAddWorkout,
  onDeleteWorkout,
  onOpenFormula,
  onJumpToPhases,
}: TodayTabProps) {
  const isToday = selectedDate === todayIso();
  const isCut = (activePhase?.mode ?? 'cut') === 'cut';

  // Local input state synced with selectedDate / dayLog
  const [weightInput, setWeightInput] = useState('');
  const [calInput, setCalInput] = useState('');
  const [calEstimated, setCalEstimated] = useState(false);
  const [waistInput, setWaistInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [extrasOpen, setExtrasOpen] = useState(false);
  const [savedFlash, setSavedFlash] = useState<'extras' | null>(null);
  const datePickerRef = useRef<HTMLInputElement>(null);
  const weightCardRef = useRef<HTMLElement>(null);
  const calCardRef = useRef<HTMLElement>(null);
  const workoutCardRef = useRef<HTMLElement>(null);

  // Workout adder state
  const [addingWorkout, setAddingWorkout] = useState(false);
  const [wType, setWType] = useState<WorkoutType>('gym');
  const [wDuration, setWDuration] = useState(60);
  const [wRpe, setWRpe] = useState(7);
  const [wZone, setWZone] = useState<CardioZone | null>(null);

  useEffect(() => {
    setWeightInput(dayLog?.weight_kg != null ? String(dayLog.weight_kg).replace('.', ',') : '');
    setCalInput(dayLog?.calories != null ? String(dayLog.calories) : '');
    setCalEstimated(dayLog?.calories_estimated ?? false);
    setWaistInput(dayLog?.waist_cm != null ? String(dayLog.waist_cm).replace('.', ',') : '');
    setNoteInput(dayLog?.note ?? '');
    if (dayLog?.waist_cm != null || (dayLog?.note && dayLog.note.length > 0)) {
      setExtrasOpen(true);
    }
  }, [selectedDate, dayLog]);

  function flash(field: 'extras') {
    setSavedFlash(field);
    window.setTimeout(() => setSavedFlash((prev) => (prev === field ? null : prev)), 1400);
  }

  async function commitWeight(rawStr: string) {
    const cleaned = rawStr.trim().replace(',', '.');
    if (!cleaned) {
      await onSaveLog(selectedDate, { weight_kg: null });
      return;
    }
    const num = Number(cleaned);
    if (Number.isFinite(num) && num >= 30 && num <= 250) {
      const rounded = Math.round(num * 100) / 100;
      setWeightInput(String(rounded).replace('.', ','));
      await onSaveLog(selectedDate, { weight_kg: rounded });
    }
  }

  async function stepWeight(delta: number) {
    const base =
      weightInput.trim() !== ''
        ? Number(weightInput.replace(',', '.'))
        : (lastKnownWeight ?? 80);
    if (!Number.isFinite(base)) return;
    const next = Math.round((base + delta) * 10) / 10;
    const formatted = next.toFixed(1).replace('.', ',');
    setWeightInput(formatted);
    await onSaveLog(selectedDate, { weight_kg: next });
  }

  async function commitCalories(rawStr: string, estimated: boolean) {
    const cleaned = rawStr.trim();
    if (!cleaned) {
      await onSaveLog(selectedDate, { calories: null, calories_estimated: false });
      return;
    }
    const num = Math.round(Number(cleaned));
    if (Number.isFinite(num) && num >= 200 && num <= 15000) {
      setCalInput(String(num));
      await onSaveLog(selectedDate, { calories: num, calories_estimated: estimated });
    }
  }

  async function commitExtras() {
    const wClean = waistInput.trim().replace(',', '.');
    let waistVal: number | null = null;
    if (wClean) {
      const parsed = Number(wClean);
      if (Number.isFinite(parsed) && parsed >= 45 && parsed <= 180) {
        waistVal = Math.round(parsed * 10) / 10;
      }
    }
    const trimmedNote = noteInput.trim();
    await onSaveLog(selectedDate, {
      waist_cm: waistVal,
      note: trimmedNote.length > 0 ? trimmedNote : null,
    });
    flash('extras');
  }

  function handleSelectWorkoutType(t: WorkoutType) {
    setWType(t);
    const meta = WORKOUT_META[t];
    setWDuration(meta.defaultDuration);
    setWRpe(meta.defaultRpe);
    setWZone(meta.supportsZone ? 'Z2' : null);
  }

  async function handleSaveWorkout() {
    if (wDuration <= 0) return;
    await onAddWorkout({
      date: selectedDate,
      type: wType,
      duration_min: Math.round(wDuration),
      rpe: wRpe,
      zone: WORKOUT_META[wType].supportsZone ? wZone : null,
    });
    setAddingWorkout(false);
  }

  // Hero progress ring calculation (uses calculated calorie target for date-driven phases!)
  const targetCals = analytics.effectiveTargetCalories;
  const loggedCals = dayLog?.calories ?? null;
  const ringPercent =
    targetCals && loggedCals
      ? Math.min(100, Math.round((loggedCals / targetCals) * 100))
      : (dayLog?.weight_kg ? 50 : 0) + (loggedCals ? 50 : 0);

  const ringAccent =
    targetCals && loggedCals && isCut && loggedCals > targetCals + 200
      ? 'amber'
      : isCut
        ? 'flame'
        : 'emerald';

  // Phase week badge
  const phaseWeek =
    activePhase != null ? Math.max(1, Math.floor(diffDays(activePhase.start_date, todayIso()) / 7) + 1) : 1;

  // Color logic for weekly rate based on phase mode
  function getRateColor(): string {
    const g = analytics.weeklyRateGrams;
    const pct = analytics.weeklyRatePct;
    if (g === null || pct === null) return 'text-slate-300';
    if (isCut) {
      if (pct < -1.15) return 'text-amber-400';
      if (pct <= -0.2) return 'text-emerald-400';
      return 'text-rose-400';
    }
    // Gain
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

  const daysSinceWaist =
    lastKnownWaist != null ? diffDays(lastKnownWaist.date, selectedDate) : null;

  const hasWeight = dayLog?.weight_kg != null;
  const hasCalories = dayLog?.calories != null;
  const hasWorkout = dayWorkouts.length > 0;
  const missingCoreCount = (hasWeight ? 0 : 1) + (hasCalories ? 0 : 1);

  return (
    <div className="space-y-4">
      {/* Top Date & Phase Strip */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1 bg-[#151922] border border-white/[0.06] rounded-2xl p-1">
          <button
            onClick={() => onSelectDate(addDays(selectedDate, -1))}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition"
            aria-label="Vorheriger Tag"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => onSelectDate(todayIso())}
            className="px-2 py-1 text-xs font-semibold text-white hover:text-[#FF8A4C] transition tabular-nums"
            title="Zurück zu Heute"
          >
            {isToday ? 'Heute' : formatFullDe(selectedDate)}
          </button>
          <button
            onClick={() => onSelectDate(addDays(selectedDate, 1))}
            disabled={isToday}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 disabled:opacity-30 transition"
            aria-label="Nächster Tag"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <div className="w-px h-5 bg-white/[0.08] mx-0.5" />
          <button
            type="button"
            onClick={() => {
              const el = datePickerRef.current;
              if (!el) return;
              if (typeof el.showPicker === 'function') el.showPicker();
              else el.click();
            }}
            className="p-2 rounded-xl text-slate-400 hover:text-[#FF8A4C] hover:bg-white/5 transition"
            title="Datum im Kalender wählen"
            aria-label="Kalender öffnen"
          >
            <Calendar className="w-4 h-4" />
          </button>
          <input
            ref={datePickerRef}
            type="date"
            max={todayIso()}
            value={selectedDate}
            onChange={(e) => {
              if (e.target.value) onSelectDate(e.target.value);
            }}
            className="sr-only"
          />
        </div>

        <button
          onClick={onJumpToPhases}
          className={`flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-bold tracking-wide border transition ${
            isCut
              ? 'bg-[#FF6B35]/15 border-[#FF6B35]/30 text-[#FF8A4C]'
              : 'bg-teal-500/15 border-teal-400/30 text-teal-300'
          }`}
        >
          {isCut ? <TrendingDown className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
          <span>{activePhase?.name ?? (isCut ? 'Cut' : 'Gain')}</span>
          <span className="opacity-65">· W{phaseWeek}</span>
        </button>
      </div>

      {/* Flamy Hero KPI Card */}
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
                  {dayLog?.weight_kg ? '1/2' : 'Start'}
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

            {/* Weekly Rate — ALWAYS showing BOTH g/week AND % BW/week */}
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

      {/* Zielplan Panel (if target_weight_kg is configured on active phase) */}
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

          {/* Progress Bar */}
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

          {/* Required Deficit & Estimated Arrival Date */}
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

      {/* CLEAR VISUAL DIVIDER: ANALYTICS ABOVE vs. DAILY CHECK-IN TO-DOS BELOW */}
      <div className="pt-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-extrabold uppercase tracking-widest text-slate-400">
              Tages-Check-in · {isToday ? 'Heute' : formatDateDe(selectedDate)}
            </span>
          </div>
          {missingCoreCount === 0 ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[11px] font-bold text-emerald-300">
              <Check className="w-3 h-3" /> Pflicht erledigt
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-400/30 text-[11px] font-bold text-amber-300">
              {missingCoreCount} {missingCoreCount === 1 ? 'Eintrag offen' : 'Einträge offen'}
            </span>
          )}
        </div>

        {/* At-a-glance Checklist Pills */}
        <div className="grid grid-cols-3 gap-2">
          <button
            onClick={() => weightCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-2xl text-[11px] font-bold border transition ${
              hasWeight
                ? 'bg-emerald-500/10 border-emerald-400/25 text-emerald-300'
                : 'bg-amber-500/10 border-amber-400/35 text-amber-200 animate-pulse'
            }`}
          >
            {hasWeight ? <Check className="w-3.5 h-3.5" /> : <Circle className="w-3 h-3" />}
            Gewicht
          </button>

          <button
            onClick={() => calCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-2xl text-[11px] font-bold border transition ${
              hasCalories
                ? 'bg-emerald-500/10 border-emerald-400/25 text-emerald-300'
                : 'bg-amber-500/10 border-amber-400/35 text-amber-200'
            }`}
          >
            {hasCalories ? <Check className="w-3.5 h-3.5" /> : <Circle className="w-3 h-3" />}
            Kalorien
          </button>

          <button
            onClick={() => workoutCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-2xl text-[11px] font-bold border transition ${
              hasWorkout
                ? 'bg-teal-500/10 border-teal-400/25 text-teal-300'
                : 'bg-white/[0.03] border-white/[0.07] text-slate-400'
            }`}
          >
            {hasWorkout ? <Check className="w-3.5 h-3.5" /> : <Dumbbell className="w-3 h-3 opacity-60" />}
            {hasWorkout ? `${dayWorkouts.length}× Sport` : 'Ruhetag'}
          </button>
        </div>
      </div>

      {/* QUICK-INPUT 1: WEIGHT */}
      <section
        ref={weightCardRef}
        className={`ember-card rounded-3xl p-4 space-y-3 transition ${
          hasWeight ? 'border-emerald-400/20' : 'border-amber-400/35 ring-1 ring-amber-400/15'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#FF6B35]/15 text-[#FF8A4C] flex items-center justify-center">
              <Scale className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Körpergewicht</h2>
              <p className="text-[11px] text-slate-400">
                {dayLog?.weight_kg != null
                  ? `Eingetragen für ${isToday ? 'heute' : formatDateDe(selectedDate)}`
                  : `Für ${isToday ? 'heute' : formatDateDe(selectedDate)} noch nicht eingetragen`}
              </p>
            </div>
          </div>

          {dayLog?.weight_kg != null ? (
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 rounded-xl">
                <Check className="w-3.5 h-3.5" /> Eingeloggt
              </span>
              <button
                onClick={() => {
                  setWeightInput('');
                  void commitWeight('');
                }}
                className="p-1.5 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                title="Eintrag für diesen Tag entfernen"
                aria-label="Gewicht löschen"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <span className="text-[11px] font-bold text-amber-300/90 bg-amber-500/10 border border-amber-400/25 px-2.5 py-1 rounded-xl">
              Noch offen
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => stepWeight(-0.1)}
            className="w-12 h-12 rounded-2xl bg-white/[0.05] hover:bg-white/10 border border-white/[0.06] text-base font-bold text-slate-200 transition active:scale-95"
          >
            −0,1
          </button>

          <div className="relative flex-1">
            <input
              type="text"
              inputMode="decimal"
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              onBlur={() => commitWeight(weightInput)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitWeight(weightInput);
                  (e.target as HTMLInputElement).blur();
                }
              }}
              placeholder="—"
              className={`w-full h-12 rounded-2xl text-center text-xl font-extrabold tabular-nums pr-8 focus:outline-none transition ${
                dayLog?.weight_kg != null
                  ? 'bg-emerald-500/[0.07] border border-emerald-400/35 text-white focus:border-emerald-400'
                  : 'bg-[#0D1017] border border-dashed border-white/15 text-white placeholder:text-slate-600 focus:border-[#FF6B35]/60 focus:border-solid'
              }`}
            />
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
              kg
            </span>
          </div>

          <button
            onClick={() => stepWeight(0.1)}
            className="w-12 h-12 rounded-2xl bg-white/[0.05] hover:bg-white/10 border border-white/[0.06] text-base font-bold text-slate-200 transition active:scale-95"
          >
            +0,1
          </button>
        </div>

        {dayLog?.weight_kg == null && lastKnownWeight !== null && (
          <button
            onClick={() => commitWeight(String(lastKnownWeight))}
            className="w-full py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.06] text-xs font-semibold text-slate-300 hover:text-white transition"
          >
            Letztes Gewicht übernehmen ({lastKnownWeight.toFixed(1).replace('.', ',')} kg)
          </button>
        )}
      </section>

      {/* QUICK-INPUT 2: CALORIES */}
      <section
        ref={calCardRef}
        className={`ember-card rounded-3xl p-4 space-y-3 transition ${
          hasCalories ? 'border-emerald-400/20' : 'border-amber-400/35 ring-1 ring-amber-400/15'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
              <Flame className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Kalorienzufuhr</h2>
              <p className="text-[11px] text-slate-400">
                {targetCals ? `Ziel: ${targetCals} kcal` : 'Getrackte Gesamtkalorien'}
              </p>
            </div>
          </div>

          {dayLog?.calories != null ? (
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/30 px-2.5 py-1 rounded-xl">
                <Check className="w-3.5 h-3.5" /> Eingeloggt
              </span>
              <button
                onClick={() => {
                  setCalInput('');
                  setCalEstimated(false);
                  void commitCalories('', false);
                }}
                className="p-1.5 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                title="Kalorien für diesen Tag entfernen"
                aria-label="Kalorien löschen"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <span className="text-[11px] font-bold text-amber-300/90 bg-amber-500/10 border border-amber-400/25 px-2.5 py-1 rounded-xl">
              Noch offen
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <input
              type="number"
              inputMode="numeric"
              value={calInput}
              onChange={(e) => setCalInput(e.target.value)}
              onBlur={() => commitCalories(calInput, calEstimated)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  commitCalories(calInput, calEstimated);
                  (e.target as HTMLInputElement).blur();
                }
              }}
              placeholder="—"
              className={`w-full h-12 rounded-2xl text-center text-xl font-extrabold tabular-nums pr-12 focus:outline-none transition ${
                dayLog?.calories != null
                  ? 'bg-emerald-500/[0.07] border border-emerald-400/35 text-white focus:border-emerald-400'
                  : 'bg-[#0D1017] border border-dashed border-white/15 text-white placeholder:text-slate-600 focus:border-amber-400/60 focus:border-solid'
              }`}
            />
            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500">
              kcal
            </span>
          </div>

          <button
            onClick={async () => {
              const nextEst = !calEstimated;
              setCalEstimated(nextEst);
              if (calInput.trim()) {
                await commitCalories(calInput, nextEst);
              }
            }}
            className={`h-12 px-3.5 rounded-2xl text-xs font-bold border transition shrink-0 ${
              calEstimated
                ? 'bg-amber-500/20 border-amber-400/40 text-amber-300'
                : 'bg-white/[0.04] border-white/[0.08] text-slate-400 hover:text-slate-200'
            }`}
            title="Optionaler Marker, falls der Tag grob geschätzt wurde (zählt trotzdem voll in den TDEE)"
          >
            {calEstimated ? '~ Geschätzt' : 'Exakt'}
          </button>
        </div>
      </section>

      {/* QUICK-INPUT 3: WORKOUTS (Multiple per day + Zones Z1-Z5 + RPE) */}
      <section ref={workoutCardRef} className="ember-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-teal-500/15 text-teal-300 flex items-center justify-center">
              <Dumbbell className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Training</h2>
              <p className="text-[11px] text-slate-400">
                {dayWorkouts.length === 0
                  ? 'Ruhetag · optional Einheit erfassen'
                  : `${dayWorkouts.length} ${dayWorkouts.length === 1 ? 'Einheit' : 'Einheiten'} · Load ${dayWorkouts.reduce((s, w) => s + w.duration_min * w.rpe, 0)} AU`}
              </p>
            </div>
          </div>

          <button
            onClick={() => setAddingWorkout((v) => !v)}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              addingWorkout
                ? 'bg-white/10 text-white'
                : 'bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 border border-teal-400/25'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            Einheit
          </button>
        </div>

        {/* Logged workouts list */}
        {dayWorkouts.length > 0 && (
          <div className="space-y-2">
            {dayWorkouts.map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-2 rounded-2xl bg-[#0D1017] border border-white/[0.06] px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-white">{WORKOUT_META[w.type].label}</span>
                  {w.zone && (
                    <span className="px-2 py-0.5 rounded-lg bg-teal-500/15 text-teal-300 text-[10px] font-bold">
                      {w.zone}
                    </span>
                  )}
                  <span className="text-xs text-slate-400 tabular-nums">{w.duration_min} min</span>
                  <span className="text-xs text-amber-300 font-semibold tabular-nums">RPE {w.rpe}</span>
                </div>
                <button
                  onClick={() => onDeleteWorkout(w.id)}
                  className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                  aria-label="Einheit löschen"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Inline Workout Adder */}
        {addingWorkout && (
          <div className="rounded-2xl bg-[#0D1017] border border-white/[0.08] p-3.5 space-y-3.5">
            {/* Sport Type Chips */}
            <div className="grid grid-cols-4 gap-1.5">
              {WORKOUT_TYPES.map((t) => {
                const active = wType === t;
                return (
                  <button
                    key={t}
                    onClick={() => handleSelectWorkoutType(t)}
                    className={`py-2 px-1 rounded-xl text-[11px] font-bold transition truncate ${
                      active
                        ? 'flame-gradient text-white shadow-md'
                        : 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                    }`}
                  >
                    {WORKOUT_META[t].shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Optional Cardio Zone Z1-Z5 */}
            {WORKOUT_META[wType].supportsZone && (
              <div className="space-y-1.5">
                <span className="text-[11px] text-slate-400 font-semibold">Cardio-Zone (optional)</span>
                <div className="grid grid-cols-6 gap-1.5">
                  <button
                    onClick={() => setWZone(null)}
                    className={`py-1.5 rounded-xl text-xs font-bold transition ${
                      wZone === null ? 'bg-white/15 text-white' : 'bg-white/[0.04] text-slate-400'
                    }`}
                  >
                    —
                  </button>
                  {CARDIO_ZONES.map((z) => (
                    <button
                      key={z}
                      onClick={() => setWZone(z)}
                      className={`py-1.5 rounded-xl text-xs font-bold transition ${
                        wZone === z
                          ? 'bg-teal-500/25 text-teal-200 border border-teal-400/40'
                          : 'bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]'
                      }`}
                    >
                      {z}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Duration */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400 font-semibold">Dauer (Minuten)</span>
                <div className="flex gap-1">
                  {[30, 45, 60, 90].map((m) => (
                    <button
                      key={m}
                      onClick={() => setWDuration(m)}
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold tabular-nums ${
                        wDuration === m ? 'bg-white/15 text-white' : 'bg-white/[0.04] text-slate-400'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                inputMode="numeric"
                value={wDuration}
                onChange={(e) => setWDuration(Math.max(0, Number(e.target.value)))}
                className="w-full h-10 rounded-xl bg-[#151922] border border-white/[0.08] px-3 text-sm font-bold text-white tabular-nums focus:outline-none focus:border-teal-400/50"
              />
            </div>

            {/* RPE 1-10 */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400 font-semibold">Belastung (RPE 1–10)</span>
                <span className="text-xs font-bold text-amber-300 tabular-nums">
                  RPE {wRpe} · Load {wDuration * wRpe}
                </span>
              </div>
              <div className="grid grid-cols-10 gap-1">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <button
                    key={n}
                    onClick={() => setWRpe(n)}
                    className={`h-8 rounded-lg text-xs font-bold tabular-nums transition ${
                      wRpe === n
                        ? 'bg-amber-400 text-[#0C0E13]'
                        : 'bg-white/[0.05] text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                onClick={() => setAddingWorkout(false)}
                className="flex-1 py-2.5 rounded-xl bg-white/[0.05] text-xs font-semibold text-slate-300"
              >
                Abbrechen
              </button>
              <button
                onClick={handleSaveWorkout}
                className="flex-1 py-2.5 rounded-xl flame-gradient text-xs font-bold text-white shadow-lg"
              >
                Speichern
              </button>
            </div>
          </div>
        )}
      </section>

      {/* COLLAPSIBLE EXTRAS: WAIST (Weekly) + NOTE */}
      <section className="ember-card rounded-3xl overflow-hidden">
        <button
          onClick={() => setExtrasOpen((v) => !v)}
          className="w-full p-4 flex items-center justify-between text-left"
        >
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-indigo-500/15 text-indigo-300 flex items-center justify-center">
              <Ruler className="w-4.5 h-4.5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Bauchnabelumfang & Notiz</h2>
              <p className="text-[11px] text-slate-400">
                {lastKnownWaist
                  ? `Zuletzt ${lastKnownWaist.value.toFixed(1).replace('.', ',')} cm (${daysSinceWaist === 0 ? 'heute' : `vor ${daysSinceWaist}T`})`
                  : 'Optional · 1× pro Woche empfohlen'}
              </p>
            </div>
          </div>
          {extrasOpen ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </button>

        {extrasOpen && (
          <div className="px-4 pb-4 space-y-3 border-t border-white/[0.05] pt-3">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  inputMode="decimal"
                  value={waistInput}
                  onChange={(e) => setWaistInput(e.target.value)}
                  onBlur={commitExtras}
                  placeholder={lastKnownWaist ? `${lastKnownWaist.value.toFixed(1).replace('.', ',')}` : '83,0'}
                  className="w-full h-11 rounded-2xl bg-[#0D1017] border border-white/[0.08] px-3.5 text-sm font-bold text-white tabular-nums focus:outline-none focus:border-indigo-400/60"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs text-slate-500">cm</span>
              </div>
              <button
                onClick={commitExtras}
                className="px-4 h-11 rounded-2xl bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 text-xs font-bold transition"
              >
                {savedFlash === 'extras' ? 'Gespeichert' : 'Speichern'}
              </button>
            </div>

            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              onBlur={commitExtras}
              placeholder="Kurze Notiz (z. B. Restaurant, Alkoholwochenende, Kreatin…)"
              className="w-full h-10 rounded-2xl bg-[#0D1017] border border-white/[0.08] px-3.5 text-xs text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-white/20"
            />
          </div>
        )}
      </section>
    </div>
  );
}
