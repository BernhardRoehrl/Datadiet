import { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Scatter,
  Bar,
  BarChart,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  Cell,
} from 'recharts';
import { Info, Flame, Scale, Ruler, Footprints, Dumbbell } from 'lucide-react';
import type { AnalyticsSummary, FormulaBreakdown, Phase } from '../types/models';
import { addDays, diffDays, formatDateDe, formatShortDe } from '../lib/dates';
import {
  buildPhaseInspectorFormulas,
  computeNeatImpact,
  computeSportImpact,
  evaluatePhaseCompliance,
} from '../lib/analytics';
import { ProgressRing } from './ProgressRing';

interface AnalyticsTabProps {
  analytics: AnalyticsSummary;
  phases: Phase[];
  activePhase: Phase | null;
  focusedPhaseId: string | null;
  windowDays: 14 | 28;
  onChangeWindowDays: (w: 14 | 28) => void;
  onOpenFormula: (b: FormulaBreakdown) => void;
}

type RangeKey = '14d' | '30d' | '90d' | 'phase' | 'all';

export function AnalyticsTab({
  analytics,
  phases,
  activePhase,
  focusedPhaseId,
  windowDays,
  onChangeWindowDays,
  onOpenFormula,
}: AnalyticsTabProps) {
  const [range, setRange] = useState<RangeKey>('phase');
  const [selectedPhaseId, setSelectedPhaseId] = useState<string>(focusedPhaseId ?? activePhase?.id ?? '');
  const [showWaist, setShowWaist] = useState(true);
  const [neatMode, setNeatMode] = useState<'tdee' | 'deficit' | 'steps'>('tdee');
  const [sportMode, setSportMode] = useState<'tdee' | 'deficit' | 'load'>('tdee');

  useEffect(() => {
    if (focusedPhaseId) {
      setSelectedPhaseId(focusedPhaseId);
      setRange('phase');
    }
  }, [focusedPhaseId]);

  const inspectedPhase = useMemo(
    () => phases.find((p) => p.id === selectedPhaseId) ?? activePhase,
    [phases, selectedPhaseId, activePhase]
  );
  const isCut = (inspectedPhase?.mode ?? 'cut') === 'cut';

  const filteredSeries = useMemo(() => {
    const s = analytics.series;
    if (s.length === 0) return [];
    const lastDate = s[s.length - 1].date;
    if (range === 'all') return s;
    if (range === 'phase' && inspectedPhase) {
      return s.filter(
        (p) =>
          p.date >= inspectedPhase.start_date &&
          (inspectedPhase.end_date === null || p.date <= inspectedPhase.end_date)
      );
    }
    const days = range === '14d' ? 14 : range === '30d' ? 30 : 90;
    const cutoff = addDays(lastDate, -days);
    return s.filter((p) => p.date >= cutoff);
  }, [analytics.series, range, inspectedPhase]);

  const hasWaistInRange = useMemo(
    () => filteredSeries.some((p) => p.waist_cm !== null),
    [filteredSeries]
  );

  const hasNeatInRange = useMemo(
    () => filteredSeries.some((p) => p.neat_steps !== null),
    [filteredSeries]
  );

  const hasWorkoutsInRange = useMemo(
    () => filteredSeries.some((p) => p.workout_count > 0),
    [filteredSeries]
  );

  // Phase-scoped (i) inspector formulas so historical phases always show their own real numbers
  const phaseFormulas = useMemo(
    () =>
      buildPhaseInspectorFormulas(
        filteredSeries,
        range === 'phase' ? inspectedPhase : activePhase,
        windowDays
      ),
    [filteredSeries, range, inspectedPhase, activePhase, windowDays]
  );

  const neatImpact = useMemo(
    () =>
      computeNeatImpact(
        filteredSeries,
        range === 'phase' ? inspectedPhase : activePhase,
        windowDays
      ),
    [filteredSeries, range, inspectedPhase, activePhase, windowDays]
  );

  const sportImpact = useMemo(
    () =>
      computeSportImpact(
        filteredSeries,
        range === 'phase' ? inspectedPhase : activePhase,
        windowDays
      ),
    [filteredSeries, range, inspectedPhase, activePhase, windowDays]
  );

  // Retrospective summary for the currently inspected phase (works for both active & historical Cuts/Gains)
  const phaseSummary = useMemo(() => {
    if (range !== 'phase' || !inspectedPhase || filteredSeries.length === 0) return null;
    const withTrend = filteredSeries.filter((p) => p.trend_kg !== null);
    const startTrend = withTrend[0]?.trend_kg ?? null;
    const endTrend = withTrend[withTrend.length - 1]?.trend_kg ?? null;
    const deltaKg = startTrend !== null && endTrend !== null ? Math.round((endTrend - startTrend) * 100) / 100 : null;
    const calPoints = filteredSeries.filter((p) => p.calories !== null);
    const avgCal =
      calPoints.length > 0
        ? Math.round(calPoints.reduce((s, p) => s + (p.calories ?? 0), 0) / calPoints.length)
        : null;
    const tdeeKeyLocal = windowDays === 28 ? 'tdee_28d' : 'tdee_14d';
    const tdeePoints = filteredSeries.filter((p) => p[tdeeKeyLocal] !== null);
    const avgTdee =
      tdeePoints.length > 0
        ? Math.round(tdeePoints.reduce((s, p) => s + (p[tdeeKeyLocal] ?? 0), 0) / tdeePoints.length)
        : null;
    const neatPoints = filteredSeries.filter((p) => p.neat_steps !== null);
    const avgNeatSteps =
      neatPoints.length > 0
        ? Math.round(neatPoints.reduce((s, p) => s + (p.neat_steps ?? 0), 0) / neatPoints.length)
        : null;
    const workoutCount = filteredSeries.reduce((s, p) => s + p.workout_count, 0);
    const durationDays =
      filteredSeries.length > 1
        ? diffDays(filteredSeries[0].date, filteredSeries[filteredSeries.length - 1].date) + 1
        : filteredSeries.length;

    return {
      startTrend,
      endTrend,
      deltaKg,
      avgCal,
      avgTdee,
      avgNeatSteps,
      workoutCount,
      durationDays,
    };
  }, [range, inspectedPhase, filteredSeries, windowDays]);

  // Phase-specific Diet Compliance: FULL phase over all tracked days when inspecting a phase!
  const inspectedCompliance = useMemo(() => {
    const targetPhase = range === 'phase' ? inspectedPhase : activePhase;
    const isInspectingActive = targetPhase?.id === activePhase?.id;
    const explicitTarget = isInspectingActive
      ? analytics.effectiveTargetCalories
      : (targetPhase?.target_calories ?? null);
    const points =
      range === 'phase'
        ? filteredSeries
        : targetPhase
          ? analytics.series.filter((p) => p.date >= targetPhase.start_date)
          : analytics.series;
    const scope = range === 'phase' ? 'full_phase' : 'recent14';
    return evaluatePhaseCompliance(points, targetPhase ?? null, explicitTarget, scope);
  }, [range, inspectedPhase, activePhase, analytics.effectiveTargetCalories, analytics.series, filteredSeries]);

  const tdeeKey = windowDays === 28 ? 'tdee_28d' : 'tdee_14d';

  const weightDomain = useMemo((): [number, number] => {
    const vals: number[] = [];
    for (const p of filteredSeries) {
      if (p.weight_kg !== null) vals.push(p.weight_kg);
      if (p.trend_kg !== null) vals.push(p.trend_kg);
    }
    if (vals.length === 0) return [70, 90];
    const min = Math.floor(Math.min(...vals) - 0.8);
    const max = Math.ceil(Math.max(...vals) + 0.8);
    return [min, max];
  }, [filteredSeries]);

  const waistDomain = useMemo((): [number, number] => {
    const vals = filteredSeries.map((p) => p.waist_cm).filter((v): v is number => v !== null);
    if (vals.length === 0) return [75, 95];
    return [Math.floor(Math.min(...vals) - 1), Math.ceil(Math.max(...vals) + 1)];
  }, [filteredSeries]);

  if (analytics.series.length === 0) {
    return (
      <div className="ember-card rounded-3xl p-8 text-center space-y-3">
        <Flame className="w-10 h-10 text-[#FF7A45] mx-auto" />
        <h2 className="text-lg font-bold text-white">Noch keine Analyse-Daten</h2>
        <p className="text-xs text-slate-400 max-w-xs mx-auto leading-relaxed">
          Trage ein paar Tage unter <strong>Heute</strong> ein oder importiere unter <strong>Phasen</strong> direkt
          deine 2025/2026-Excel-Dateien!
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Range & TDEE-Window Controls */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1 bg-[#151922] border border-white/[0.06] rounded-2xl p-1">
          {(
            [
              ['14d', '14T'],
              ['30d', '30T'],
              ['90d', '90T'],
              ['phase', 'Phase'],
              ['all', 'Alle'],
            ] as [RangeKey, string][]
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setRange(key)}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition ${
                range === key
                  ? isCut
                    ? 'bg-[#FF6B35] text-white'
                    : 'bg-teal-500 text-[#0C0E13]'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 bg-[#151922] border border-white/[0.06] rounded-2xl p-1">
          {([14, 28] as const).map((w) => (
            <button
              key={w}
              onClick={() => onChangeWindowDays(w)}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition ${
                windowDays === w ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
              }`}
              title={`TDEE- & Tempo-Fenster: ${w} Tage`}
            >
              {w}T-TDEE
            </button>
          ))}
        </div>
      </div>

      {/* Historical Phase Selector when viewing "Phase" and multiple phases exist */}
      {range === 'phase' && phases.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {[...phases]
            .sort((a, b) => b.start_date.localeCompare(a.start_date))
            .map((p) => {
              const selected = inspectedPhase?.id === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => setSelectedPhaseId(p.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 border transition ${
                    selected
                      ? p.mode === 'cut'
                        ? 'bg-[#FF6B35]/20 border-[#FF6B35]/50 text-[#FF8A4C]'
                        : 'bg-teal-500/20 border-teal-400/50 text-teal-300'
                      : 'bg-[#151922] border-white/[0.06] text-slate-400 hover:text-white'
                  }`}
                >
                  {p.name} ({formatDateDe(p.start_date)}–{p.end_date ? formatDateDe(p.end_date) : 'offen'})
                </button>
              );
            })}
        </div>
      )}

      {/* Phase Retrospective Summary Card */}
      {phaseSummary && inspectedPhase && (
        <section className={`rounded-3xl p-4 space-y-2.5 ${isCut ? 'ember-hero-cut' : 'ember-hero-gain'}`}>
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-white">{inspectedPhase.name}</h3>
              <p className="text-[11px] text-slate-400 tabular-nums">
                {formatDateDe(inspectedPhase.start_date)} –{' '}
                {inspectedPhase.end_date ? formatDateDe(inspectedPhase.end_date) : 'offen'} · {phaseSummary.durationDays}{' '}
                Tage · {phaseSummary.workoutCount} Workouts
              </p>
            </div>
            <span
              className={`px-2 py-0.5 rounded-lg text-[10px] font-bold uppercase ${
                isCut ? 'bg-[#FF6B35]/20 text-[#FF8A4C]' : 'bg-teal-500/20 text-teal-300'
              }`}
            >
              {isCut ? 'Cut' : 'Gain'}
            </span>
          </div>

          <div className={`grid gap-2 ${phaseSummary.avgNeatSteps !== null ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
            <div className="rounded-2xl bg-black/25 border border-white/[0.05] p-2.5">
              <p className="text-[10px] text-slate-400 uppercase font-semibold">Trend-Verlauf</p>
              <p className="text-xs font-extrabold text-white tabular-nums mt-0.5">
                {phaseSummary.startTrend !== null && phaseSummary.endTrend !== null
                  ? `${phaseSummary.startTrend.toFixed(1).replace('.', ',')} → ${phaseSummary.endTrend.toFixed(1).replace('.', ',')} kg`
                  : '—'}
              </p>
              <p
                className={`text-[10px] font-bold tabular-nums mt-0.5 ${
                  phaseSummary.deltaKg === null
                    ? 'text-slate-500'
                    : (isCut && phaseSummary.deltaKg <= 0) || (!isCut && phaseSummary.deltaKg >= 0)
                      ? 'text-emerald-400'
                      : 'text-amber-400'
                }`}
              >
                {phaseSummary.deltaKg !== null
                  ? `${phaseSummary.deltaKg > 0 ? '+' : ''}${phaseSummary.deltaKg.toFixed(1).replace('.', ',')} kg`
                  : '—'}
              </p>
            </div>

            <div className="rounded-2xl bg-black/25 border border-white/[0.05] p-2.5">
              <p className="text-[10px] text-slate-400 uppercase font-semibold">Ø Zufuhr</p>
              <p className="text-sm font-extrabold text-white tabular-nums mt-0.5">
                {phaseSummary.avgCal !== null ? `${phaseSummary.avgCal}` : '—'}
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">kcal / Tag</p>
            </div>

            <div className="rounded-2xl bg-black/25 border border-white/[0.05] p-2.5">
              <p className="text-[10px] text-slate-400 uppercase font-semibold">Ø TDEE</p>
              <p className="text-sm font-extrabold text-amber-300 tabular-nums mt-0.5">
                {phaseSummary.avgTdee !== null ? `${phaseSummary.avgTdee}` : '—'}
              </p>
              <p className="text-[10px] text-slate-400 mt-0.5">kcal / Tag</p>
            </div>

            {phaseSummary.avgNeatSteps !== null && (
              <div className="rounded-2xl bg-black/25 border border-white/[0.05] p-2.5">
                <p className="text-[10px] text-slate-400 uppercase font-semibold">Ø NEAT</p>
                <p className="text-sm font-extrabold text-sky-300 tabular-nums mt-0.5">
                  {phaseSummary.avgNeatSteps.toLocaleString('de-DE')}
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">Schritte / Tag</p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* CHART 1: WEIGHT + EWMA TREND + WAIST */}
      <section className="ember-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#FF8A4C]" />
            <h3 className="text-sm font-bold text-white">Gewicht & EWMA-Trend</h3>
          </div>
          <div className="flex items-center gap-1.5">
            {hasWaistInRange && (
              <button
                onClick={() => setShowWaist((v) => !v)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition ${
                  showWaist
                    ? 'bg-teal-500/15 border-teal-400/35 text-teal-300'
                    : 'bg-white/[0.04] border-white/[0.06] text-slate-400'
                }`}
              >
                <Ruler className="w-3 h-3" /> Bauch
              </button>
            )}
            <button
              onClick={() => onOpenFormula(phaseFormulas.trend)}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="h-60 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={filteredSeries} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatShortDe}
                tick={{ fill: '#7C8598', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                minTickGap={28}
              />
              <YAxis
                yAxisId="weight"
                domain={weightDomain}
                tick={{ fill: '#7C8598', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v) => `${v}`}
              />
              {showWaist && hasWaistInRange && (
                <YAxis
                  yAxisId="waist"
                  orientation="right"
                  domain={waistDomain}
                  tick={{ fill: '#2DD4BF', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  width={34}
                  tickFormatter={(v) => `${v}cm`}
                />
              )}
              <Tooltip
                contentStyle={{
                  backgroundColor: '#131722',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '16px',
                  fontSize: '12px',
                }}
                labelFormatter={(l) => `Datum: ${formatDateDe(String(l))}`}
                formatter={(value: unknown, name: string) => {
                  if (value === null || value === undefined) return ['—', name];
                  const num = Number(value);
                  if (name === 'trend_kg') return [`${num.toFixed(2).replace('.', ',')} kg`, 'EWMA Trend'];
                  if (name === 'weight_kg') return [`${num.toFixed(1).replace('.', ',')} kg`, 'Waage'];
                  if (name === 'waist_cm') return [`${num.toFixed(1).replace('.', ',')} cm`, 'Bauchumfang'];
                  return [String(value), name];
                }}
              />
              {inspectedPhase &&
                range !== 'phase' &&
                filteredSeries.some((p) => p.date === inspectedPhase.start_date) && (
                  <ReferenceLine
                    yAxisId="weight"
                    x={inspectedPhase.start_date}
                    stroke={isCut ? '#FF7A45' : '#2DD4BF'}
                    strokeDasharray="4 4"
                    strokeOpacity={0.65}
                    label={{
                      value: isCut ? 'Cut-Start' : 'Gain-Start',
                      position: 'insideTopLeft',
                      fill: isCut ? '#FF8A4C' : '#2DD4BF',
                      fontSize: 10,
                    }}
                  />
                )}
              <Scatter
                yAxisId="weight"
                dataKey="weight_kg"
                fill="rgba(255,255,255,0.32)"
                r={2.4}
                isAnimationActive={false}
              />
              <Line
                yAxisId="weight"
                type="monotone"
                dataKey="trend_kg"
                stroke="#FF7A45"
                strokeWidth={2.8}
                dot={false}
                connectNulls={false}
                isAnimationActive={false}
              />
              {showWaist && hasWaistInRange && (
                <Line
                  yAxisId="waist"
                  type="monotone"
                  dataKey="waist_cm"
                  stroke="#2DD4BF"
                  strokeWidth={2}
                  strokeDasharray="4 4"
                  dot={{ r: 3.5, fill: '#2DD4BF', strokeWidth: 0 }}
                  connectNulls
                  isAnimationActive={false}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="flex items-center gap-4 text-[11px] text-slate-400 px-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#FF7A45] rounded-full" /> EWMA Trend
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 bg-white/35 rounded-full" /> Tagesgewicht
          </span>
          {showWaist && hasWaistInRange && (
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-teal-400 rounded-full" /> Bauch (cm)
            </span>
          )}
        </div>
      </section>

      {/* CHART 2: TDEE VS AVERAGE CALORIE INTAKE (Metabolic Adaptation Radar) */}
      <section className="ember-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-400" />
            <div>
              <h3 className="text-sm font-bold text-white">Stoffwechsel (TDEE) vs. Zufuhr</h3>
              <p className="text-[11px] text-slate-400">
                {windowDays}-Tage-TDEE vs. 14T-Ø Kalorien — zeigt metabolische Anpassung
              </p>
            </div>
          </div>
          <button
            onClick={() => onOpenFormula(phaseFormulas.tdee)}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={filteredSeries} margin={{ top: 8, right: 6, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatShortDe}
                tick={{ fill: '#7C8598', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                minTickGap={28}
              />
              <YAxis
                domain={['auto', 'auto']}
                tick={{ fill: '#7C8598', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#131722',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '16px',
                  fontSize: '12px',
                }}
                labelFormatter={(l) => `Stand: ${formatDateDe(String(l))}`}
                formatter={(value: unknown, name: string) => {
                  if (value === null || value === undefined) return ['—', name];
                  if (name === tdeeKey) return [`${Math.round(Number(value))} kcal`, `Echter TDEE (${windowDays}T)`];
                  if (name === 'avg_calories_14d') return [`${Math.round(Number(value))} kcal`, 'Ø Kalorien (14T)'];
                  return [String(value), name];
                }}
              />
              <Line
                type="monotone"
                dataKey={tdeeKey}
                stroke="#FBBF24"
                strokeWidth={2.6}
                dot={false}
                connectNulls
                isAnimationActive={false}
              />
              <Line
                type="monotone"
                dataKey="avg_calories_14d"
                stroke="#818CF8"
                strokeWidth={2}
                dot={false}
                connectNulls
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div className="flex items-center gap-4 text-[11px] text-slate-400 px-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-amber-400 rounded-full" /> Echter TDEE ({windowDays}T)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-indigo-400 rounded-full" /> Ø Kalorienzufuhr (14T)
          </span>
        </div>
      </section>

      {/* CHART 3: PHYSICAL DEFICIT / SURPLUS BARS */}
      <section className="ember-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">Physikalische Bilanz (Defizit / Überschuss)</h3>
            <p className="text-[11px] text-slate-400">Aus Trendgewicht abgeleitet (14T-Fenster, kcal/Tag)</p>
          </div>
          <button
            onClick={() => onOpenFormula(phaseFormulas.balance)}
            className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>

        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={filteredSeries} margin={{ top: 6, right: 6, left: -12, bottom: 0 }}>
              <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
              <XAxis
                dataKey="date"
                tickFormatter={formatShortDe}
                tick={{ fill: '#7C8598', fontSize: 10 }}
                axisLine={false}
                tickLine={false}
                minTickGap={28}
              />
              <YAxis tick={{ fill: '#7C8598', fontSize: 10 }} axisLine={false} tickLine={false} />
              <ReferenceLine y={0} stroke="rgba(255,255,255,0.2)" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#131722',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '16px',
                  fontSize: '12px',
                }}
                labelFormatter={(l) => formatDateDe(String(l))}
                formatter={(value: unknown) => {
                  const n = Math.round(Number(value));
                  return [`${n > 0 ? '+' : ''}${n} kcal/Tag`, n <= 0 ? 'Defizit' : 'Überschuss'];
                }}
              />
              <Bar dataKey="energy_balance_14d" radius={[3, 3, 0, 0]} isAnimationActive={false}>
                {filteredSeries.map((entry, index) => {
                  const val = entry.energy_balance_14d ?? 0;
                  let fill = '#64748B';
                  if (isCut) {
                    fill = val <= 0 ? '#34D399' : '#FB7185';
                  } else {
                    fill = val >= 0 && val <= 320 ? '#2DD4BF' : val > 320 ? '#FBBF24' : '#FB7185';
                  }
                  return <Cell key={`cell-${index}`} fill={fill} fillOpacity={0.85} />;
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* CHART 4: NEAT / STEPS CORRELATION WITH TDEE & FAT-LOSS RATE */}
      {hasNeatInRange && (
        <section className="ember-card rounded-3xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <Footprints className="w-4 h-4 text-sky-400 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-white">NEAT-Einfluss (Schritte & Verbrauch)</h3>
                <p className="text-[11px] text-slate-400">
                  {neatMode === 'tdee'
                    ? `7T-Ø NEAT-Schritte vs. Echter TDEE (${windowDays}T)`
                    : neatMode === 'deficit'
                      ? '7T-Ø NEAT-Schritte vs. Abnahmetempo (14T-Bilanz)'
                      : 'Tägliche NEAT-Schritte (inkl. Alltagsrad) + 7T-Schnitt'}
                </p>
              </div>
            </div>
            <button
              onClick={() => onOpenFormula(neatImpact ? neatImpact.breakdown : phaseFormulas.neat)}
              className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
              title="NEAT-Analyse-Formel anzeigen"
            >
              <Info className="w-4 h-4" />
            </button>
          </div>

          {/* Mode Toggle: vs. TDEE | vs. Abnahme | Nur Schritte */}
          <div className="grid grid-cols-3 gap-1 bg-[#0D1017] border border-white/[0.06] rounded-2xl p-1">
            {(
              [
                ['tdee', 'vs. TDEE'],
                ['deficit', 'vs. Abnahme'],
                ['steps', 'Nur Schritte'],
              ] as const
            ).map(([m, lbl]) => (
              <button
                key={m}
                onClick={() => setNeatMode(m)}
                className={`py-1.5 rounded-xl text-[11px] font-bold transition ${
                  neatMode === m
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart key={neatMode} data={filteredSeries} margin={{ top: 6, right: neatMode === 'steps' ? 6 : 2, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatShortDe}
                  tick={{ fill: '#7C8598', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={28}
                />
                <YAxis
                  yAxisId="steps"
                  tick={{ fill: '#38BDF8', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                />
                {neatMode === 'tdee' && (
                  <YAxis
                    yAxisId="metric"
                    orientation="right"
                    domain={['auto', 'auto']}
                    tick={{ fill: '#FBBF24', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                    tickFormatter={(v) => `${Math.round(Number(v))}`}
                  />
                )}
                {neatMode === 'deficit' && (
                  <YAxis
                    yAxisId="metric"
                    orientation="right"
                    domain={['auto', 'auto']}
                    tick={{ fill: '#34D399', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                    tickFormatter={(v) => `${Math.round(Number(v))}`}
                  />
                )}
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#131722',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '16px',
                    fontSize: '12px',
                  }}
                  labelFormatter={(l) => formatDateDe(String(l))}
                  formatter={(value: unknown, name: string) => {
                    if (value === null || value === undefined) return ['—', name];
                    const raw = Number(value);
                    if (name === 'neat_steps') return [`${Math.round(raw).toLocaleString('de-DE')} Schritte`, 'NEAT (Tag)'];
                    if (name === 'neat_steps_7d') return [`${Math.round(raw).toLocaleString('de-DE')} Schritte`, '7T-Ø NEAT'];
                    if (name === tdeeKey) return [`${Math.round(raw)} kcal`, `Echter TDEE (${windowDays}T)`];
                    if (name === 'energy_balance_14d') {
                      const gWeek = Math.round((raw * 7 * 1000) / 7700);
                      return [
                        `${raw > 0 ? '+' : ''}${Math.round(raw)} kcal/T (${gWeek > 0 ? '+' : ''}${gWeek} g/W)`,
                        'Physik. Bilanz (14T)',
                      ];
                    }
                    return [String(value), name];
                  }}
                />
                <Bar
                  yAxisId="steps"
                  dataKey="neat_steps"
                  fill="#38BDF8"
                  fillOpacity={neatMode === 'steps' ? 0.35 : 0.18}
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="steps"
                  type="monotone"
                  dataKey="neat_steps_7d"
                  stroke="#38BDF8"
                  strokeWidth={2.2}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
                {neatMode === 'tdee' && (
                  <Line
                    yAxisId="metric"
                    type="monotone"
                    dataKey={tdeeKey}
                    stroke="#FBBF24"
                    strokeWidth={2.6}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                )}
                {neatMode === 'deficit' && (
                  <ReferenceLine yAxisId="metric" y={0} stroke="rgba(255,255,255,0.22)" strokeDasharray="3 3" />
                )}
                {neatMode === 'deficit' && (
                  <Line
                    yAxisId="metric"
                    type="monotone"
                    dataKey="energy_balance_14d"
                    stroke="#34D399"
                    strokeWidth={2.5}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="flex items-center gap-4 flex-wrap text-[11px] text-slate-400 px-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-sky-400 rounded-full" /> 7T-Ø NEAT-Schritte
            </span>
            {neatMode === 'tdee' && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-amber-400 rounded-full" /> Echter TDEE ({windowDays}T)
              </span>
            )}
            {neatMode === 'deficit' && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-emerald-400 rounded-full" /> Bilanz (negativ = Defizit)
              </span>
            )}
            {neatMode === 'steps' && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 bg-sky-400/40 rounded-sm" /> Tages-NEAT
              </span>
            )}
          </div>

          {/* Quantified High-NEAT vs. Low-NEAT Comparison */}
          {neatImpact && (
            <div className="rounded-2xl bg-[#0D1017] border border-white/[0.06] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  High- vs. Low-NEAT Split (Schwelle {neatImpact.medianSteps.toLocaleString('de-DE')} Schr.)
                </span>
                {neatMode !== 'steps' && (
                  <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                    {neatMode === 'tdee' && neatImpact.pearsonTdee !== null
                      ? `r = ${neatImpact.pearsonTdee > 0 ? '+' : ''}${neatImpact.pearsonTdee.toFixed(2).replace('.', ',')}`
                      : neatMode === 'deficit' && neatImpact.pearsonDeficit !== null
                        ? `r = ${neatImpact.pearsonDeficit > 0 ? '+' : ''}${neatImpact.pearsonDeficit.toFixed(2).replace('.', ',')}`
                        : null}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 tabular-nums">
                <div className="rounded-xl bg-sky-500/[0.07] border border-sky-400/20 px-2.5 py-2">
                  <p className="text-[10px] text-sky-300 font-semibold">
                    ≥ {neatImpact.medianSteps.toLocaleString('de-DE')} (Ø {neatImpact.highStepsAvg.toLocaleString('de-DE')})
                  </p>
                  <p className="text-xs font-extrabold text-white mt-0.5">
                    {neatImpact.highTdeeAvg !== null ? `${neatImpact.highTdeeAvg} kcal TDEE` : '—'}
                  </p>
                  <p className="text-[10px] text-slate-300 mt-0.5">
                    {neatImpact.highCalAvg !== null ? `Ø ${neatImpact.highCalAvg} kcal` : '—'}
                    {neatImpact.highWeeklyGrams !== null
                      ? ` · ${neatImpact.highWeeklyGrams > 0 ? '+' : ''}${neatImpact.highWeeklyGrams} g/W`
                      : ''}
                  </p>
                </div>

                <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-2.5 py-2">
                  <p className="text-[10px] text-slate-400 font-semibold">
                    &lt; {neatImpact.medianSteps.toLocaleString('de-DE')} (Ø {neatImpact.lowStepsAvg.toLocaleString('de-DE')})
                  </p>
                  <p className="text-xs font-extrabold text-slate-200 mt-0.5">
                    {neatImpact.lowTdeeAvg !== null ? `${neatImpact.lowTdeeAvg} kcal TDEE` : '—'}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {neatImpact.lowCalAvg !== null ? `Ø ${neatImpact.lowCalAvg} kcal` : '—'}
                    {neatImpact.lowWeeklyGrams !== null
                      ? ` · ${neatImpact.lowWeeklyGrams > 0 ? '+' : ''}${neatImpact.lowWeeklyGrams} g/W`
                      : ''}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* CHART 5: SPORT / EAT IMPACT (7D TRAINING LOAD VS TDEE & FAT-LOSS RATE) */}
      {hasWorkoutsInRange && (
        <section className="ember-card rounded-3xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <Dumbbell className="w-4 h-4 text-teal-400 shrink-0" />
              <div>
                <h3 className="text-sm font-bold text-white">Sport-Einfluss (EAT · 7T-Load)</h3>
                <p className="text-[11px] text-slate-400">
                  {sportMode === 'tdee'
                    ? `7T-Trainingsload (inkl. Rad/Schwimmen/Gym) vs. Echter TDEE (${windowDays}T)`
                    : sportMode === 'deficit'
                      ? '7T-Trainingsload (AU) vs. Abnahmetempo (14T-Bilanz)'
                      : 'Rollender 7-Tage-Trainingsload (Session-RPE AU)'}
                </p>
              </div>
            </div>
            {sportImpact && (
              <button
                onClick={() => onOpenFormula(sportImpact.breakdown)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
                title="Sport-Analyse-Formel anzeigen"
              >
                <Info className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-1 bg-[#0D1017] border border-white/[0.06] rounded-2xl p-1">
            {(
              [
                ['tdee', 'vs. TDEE'],
                ['deficit', 'vs. Abnahme'],
                ['load', 'Nur Load'],
              ] as const
            ).map(([m, lbl]) => (
              <button
                key={m}
                onClick={() => setSportMode(m)}
                className={`py-1.5 rounded-xl text-[11px] font-bold transition ${
                  sportMode === m
                    ? 'bg-teal-500/20 text-teal-300'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart key={sportMode} data={filteredSeries} margin={{ top: 6, right: sportMode === 'load' ? 6 : 2, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" vertical={false} />
                <XAxis
                  dataKey="date"
                  tickFormatter={formatShortDe}
                  tick={{ fill: '#7C8598', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={28}
                />
                <YAxis
                  yAxisId="load"
                  tick={{ fill: '#2DD4BF', fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(Number(v))}`}
                />
                {sportMode === 'tdee' && (
                  <YAxis
                    yAxisId="metric"
                    orientation="right"
                    domain={['auto', 'auto']}
                    tick={{ fill: '#FBBF24', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                    tickFormatter={(v) => `${Math.round(Number(v))}`}
                  />
                )}
                {sportMode === 'deficit' && (
                  <YAxis
                    yAxisId="metric"
                    orientation="right"
                    domain={['auto', 'auto']}
                    tick={{ fill: '#34D399', fontSize: 10 }}
                    axisLine={false}
                    tickLine={false}
                    width={42}
                    tickFormatter={(v) => `${Math.round(Number(v))}`}
                  />
                )}
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#131722',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: '16px',
                    fontSize: '12px',
                  }}
                  labelFormatter={(l) => formatDateDe(String(l))}
                  formatter={(value: unknown, name: string) => {
                    if (value === null || value === undefined) return ['—', name];
                    const raw = Number(value);
                    if (name === 'srpe_load') return [`${Math.round(raw)} AU`, 'Einzeltag-Load'];
                    if (name === 'srpe_load_7d') return [`${Math.round(raw).toLocaleString('de-DE')} AU`, '7T-Sport-Load'];
                    if (name === tdeeKey) return [`${Math.round(raw)} kcal`, `Echter TDEE (${windowDays}T)`];
                    if (name === 'energy_balance_14d') {
                      const gWeek = Math.round((raw * 7 * 1000) / 7700);
                      return [
                        `${raw > 0 ? '+' : ''}${Math.round(raw)} kcal/T (${gWeek > 0 ? '+' : ''}${gWeek} g/W)`,
                        'Physik. Bilanz (14T)',
                      ];
                    }
                    return [String(value), name];
                  }}
                />
                <Bar
                  yAxisId="load"
                  dataKey="srpe_load"
                  fill="#2DD4BF"
                  fillOpacity={0.22}
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="load"
                  type="monotone"
                  dataKey="srpe_load_7d"
                  stroke="#2DD4BF"
                  strokeWidth={2.2}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
                {sportMode === 'tdee' && (
                  <Line
                    yAxisId="metric"
                    type="monotone"
                    dataKey={tdeeKey}
                    stroke="#FBBF24"
                    strokeWidth={2.6}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                )}
                {sportMode === 'deficit' && (
                  <ReferenceLine yAxisId="metric" y={0} stroke="rgba(255,255,255,0.22)" strokeDasharray="3 3" />
                )}
                {sportMode === 'deficit' && (
                  <Line
                    yAxisId="metric"
                    type="monotone"
                    dataKey="energy_balance_14d"
                    stroke="#34D399"
                    strokeWidth={2.5}
                    dot={false}
                    connectNulls
                    isAnimationActive={false}
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="flex items-center gap-4 flex-wrap text-[11px] text-slate-400 px-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-teal-400 rounded-full" /> 7T-Sport-Load (AU)
            </span>
            {sportMode === 'tdee' && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-amber-400 rounded-full" /> Echter TDEE ({windowDays}T)
              </span>
            )}
            {sportMode === 'deficit' && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-emerald-400 rounded-full" /> Bilanz (negativ = Defizit)
              </span>
            )}
          </div>

          {sportImpact && (
            <div className="rounded-2xl bg-[#0D1017] border border-white/[0.06] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-teal-300">
                  High- vs. Low-Sport Split (Schwelle {sportImpact.medianLoad7d.toLocaleString('de-DE')} AU/W)
                </span>
                {sportMode !== 'load' && (
                  <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                    {sportMode === 'tdee' && sportImpact.pearsonTdee !== null
                      ? `r = ${sportImpact.pearsonTdee > 0 ? '+' : ''}${sportImpact.pearsonTdee.toFixed(2).replace('.', ',')}`
                      : sportMode === 'deficit' && sportImpact.pearsonDeficit !== null
                        ? `r = ${sportImpact.pearsonDeficit > 0 ? '+' : ''}${sportImpact.pearsonDeficit.toFixed(2).replace('.', ',')}`
                        : null}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 tabular-nums">
                <div className="rounded-xl bg-teal-500/[0.07] border border-teal-400/20 px-2.5 py-2">
                  <p className="text-[10px] text-teal-300 font-semibold">
                    ≥ {sportImpact.medianLoad7d.toLocaleString('de-DE')} (Ø {sportImpact.highLoadAvg.toLocaleString('de-DE')} AU)
                  </p>
                  <p className="text-xs font-extrabold text-white mt-0.5">
                    {sportImpact.highTdeeAvg !== null ? `${sportImpact.highTdeeAvg} kcal TDEE` : '—'}
                  </p>
                  <p className="text-[10px] text-slate-300 mt-0.5">
                    {sportImpact.highCalAvg !== null ? `Ø ${sportImpact.highCalAvg} kcal` : '—'}
                    {sportImpact.highWeeklyGrams !== null
                      ? ` · ${sportImpact.highWeeklyGrams > 0 ? '+' : ''}${sportImpact.highWeeklyGrams} g/W`
                      : ''}
                  </p>
                </div>

                <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-2.5 py-2">
                  <p className="text-[10px] text-slate-400 font-semibold">
                    &lt; {sportImpact.medianLoad7d.toLocaleString('de-DE')} (Ø {sportImpact.lowLoadAvg.toLocaleString('de-DE')} AU)
                  </p>
                  <p className="text-xs font-extrabold text-slate-200 mt-0.5">
                    {sportImpact.lowTdeeAvg !== null ? `${sportImpact.lowTdeeAvg} kcal TDEE` : '—'}
                  </p>
                  <p className="text-[10px] text-slate-400 mt-0.5">
                    {sportImpact.lowCalAvg !== null ? `Ø ${sportImpact.lowCalAvg} kcal` : '—'}
                    {sportImpact.lowWeeklyGrams !== null
                      ? ` · ${sportImpact.lowWeeklyGrams > 0 ? '+' : ''}${sportImpact.lowWeeklyGrams} g/W`
                      : ''}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* FULL-PHASE WEEKLY COMPLIANCE + BINGE TRACKER */}
      <section className="ember-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center gap-4">
          <ProgressRing
            percent={inspectedCompliance.ratePct ?? 0}
            size={84}
            strokeWidth={7}
            accent={(inspectedCompliance.ratePct ?? 0) >= 75 ? 'emerald' : 'amber'}
          >
            <span className="text-lg font-extrabold text-white tabular-nums">
              {inspectedCompliance.ratePct !== null ? `${inspectedCompliance.ratePct}%` : '—'}
            </span>
          </ProgressRing>
          <div className="flex-1 min-w-0 space-y-1">
            <div className="flex items-center justify-between gap-1">
              <h3 className="text-sm font-bold text-white">
                {range === 'phase' ? 'Wochen-Compliance (gesamt)' : 'Wochen-Compliance (2W)'}
              </h3>
              <button
                onClick={() => onOpenFormula(inspectedCompliance.breakdown)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
                title="Compliance- & Binge-Regel anzeigen"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed tabular-nums">
              {inspectedCompliance.targetKcal === null
                ? 'Lege unter Phasen ein Kalorienziel oder Zieldatum + TDEE fest.'
                : inspectedCompliance.evaluatedWeeks > 0
                  ? `${inspectedCompliance.weeksInTarget}/${inspectedCompliance.evaluatedWeeks} ${
                      inspectedCompliance.evaluatedWeeks === 1 ? 'Woche' : 'Wochen'
                    } im 7T-Schnitt (${inspectedCompliance.minAllowedKcal}–${inspectedCompliance.maxAllowedKcal} kcal).`
                  : 'Mindestens 4 Kalorientage in einer 7T-Woche benötigt.'}
            </p>
          </div>
        </div>

        {inspectedCompliance.bingeThresholdKcal !== null && (
          <button
            onClick={() => onOpenFormula(inspectedCompliance.breakdown)}
            className={`w-full text-left rounded-2xl border px-3.5 py-2 text-xs leading-snug transition tabular-nums ${
              inspectedCompliance.bingeWarning
                ? 'bg-rose-500/12 border-rose-400/35 text-rose-200'
                : inspectedCompliance.bingeDays.length > 0
                  ? 'bg-amber-500/10 border-amber-400/25 text-amber-200'
                  : 'bg-white/[0.03] border-white/[0.06] text-slate-400'
            }`}
          >
            {inspectedCompliance.bingeWarning ? (
              <>
                <strong className="text-rose-300">
                  ⚠️ {inspectedCompliance.bingeDays.length} Ausreißer / Binge-Tage (&gt;{' '}
                  {inspectedCompliance.bingeThresholdKcal} kcal)
                </strong>{' '}
                — häufige Binges deuten auf ein zu aggressives Kalorienziel hin.
              </>
            ) : inspectedCompliance.bingeDays.length > 0 ? (
              <>
                <strong className="text-amber-300">
                  ⚡ {inspectedCompliance.bingeDays.length}{' '}
                  {inspectedCompliance.bingeDays.length === 1 ? 'Ausreißer-Tag' : 'Ausreißer-Tage'} (&gt;{' '}
                  {inspectedCompliance.bingeThresholdKcal} kcal)
                </strong>{' '}
                im Zeitraum — Details im (i)-Inspector.
              </>
            ) : (
              <>✓ 0 Ausreißer / Binge-Tage (&gt; {inspectedCompliance.bingeThresholdKcal} kcal) im Zeitraum</>
            )}
          </button>
        )}
      </section>
    </div>
  );
}
