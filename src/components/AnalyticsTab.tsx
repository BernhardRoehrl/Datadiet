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
import { Info, Activity, Flame, Scale, Ruler } from 'lucide-react';
import type { AnalyticsSummary, FormulaBreakdown, Phase, Workout } from '../types/models';
import { addDays, diffDays, formatDateDe, formatShortDe } from '../lib/dates';
import { evaluatePhaseCompliance } from '../lib/analytics';
import { ProgressRing } from './ProgressRing';

interface AnalyticsTabProps {
  analytics: AnalyticsSummary;
  phases: Phase[];
  activePhase: Phase | null;
  focusedPhaseId: string | null;
  workouts: Workout[];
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
  workouts,
  windowDays,
  onChangeWindowDays,
  onOpenFormula,
}: AnalyticsTabProps) {
  const [range, setRange] = useState<RangeKey>('phase');
  const [selectedPhaseId, setSelectedPhaseId] = useState<string>(focusedPhaseId ?? activePhase?.id ?? '');
  const [showWaist, setShowWaist] = useState(true);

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

  // Weekly sRPE breakdown (Gym vs Cardio/Other) anchored to the currently inspected range/phase end
  const weeklyLoadData = useMemo(() => {
    const baseSeries = filteredSeries.length > 0 ? filteredSeries : analytics.series;
    if (baseSeries.length === 0) return [];
    const endIso = baseSeries[baseSeries.length - 1].date;
    const minIso = range === 'phase' && inspectedPhase ? inspectedPhase.start_date : null;
    const weeks: { label: string; gym: number; cardio: number; total: number }[] = [];

    for (let w = 7; w >= 0; w--) {
      const wEnd = addDays(endIso, -w * 7);
      const wStart = addDays(wEnd, -6);
      if (minIso && wEnd < minIso) continue;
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
  }, [filteredSeries, analytics.series, workouts, range, inspectedPhase]);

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
      workoutCount,
      durationDays,
    };
  }, [range, inspectedPhase, filteredSeries, windowDays]);

  // Phase-specific Diet Compliance (works for BOTH active AND historical phases!)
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
    return evaluatePhaseCompliance(points, targetPhase ?? null, explicitTarget);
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

          <div className="grid grid-cols-3 gap-2">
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
              onClick={() => onOpenFormula(analytics.formulas.trend)}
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
            onClick={() => onOpenFormula(analytics.formulas.tdee)}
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
            onClick={() => onOpenFormula(analytics.formulas.balance)}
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

      {/* BOTTOM ROW: DIET COMPLIANCE RING + WEEKLY sRPE LOAD */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <section className="ember-card rounded-3xl p-4 flex items-center gap-4">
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
              <h3 className="text-sm font-bold text-white">Diet Compliance</h3>
              <button
                onClick={() => onOpenFormula(inspectedCompliance.breakdown)}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
                title="Compliance-Regel anzeigen"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed tabular-nums">
              {inspectedCompliance.targetKcal !== null && inspectedCompliance.evaluatedDays > 0
                ? `${inspectedCompliance.daysInTarget}/${inspectedCompliance.evaluatedDays} Tage im Korridor (${inspectedCompliance.minAllowedKcal}–${inspectedCompliance.maxAllowedKcal} kcal).`
                : 'Lege unter Phasen ein Kalorienziel oder Zieldatum + TDEE fest.'}
            </p>
          </div>
        </section>

        <section className="ember-card rounded-3xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-teal-400" />
              <h3 className="text-sm font-bold text-white">Trainingsload (8W)</h3>
            </div>
            <button
              onClick={() => onOpenFormula(analytics.formulas.load)}
              className="p-1 rounded-lg text-slate-400 hover:text-white"
            >
              <Info className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-28 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyLoadData} margin={{ top: 4, right: 2, left: -24, bottom: 0 }}>
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#7C8598', fontSize: 9 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis tick={{ fill: '#7C8598', fontSize: 9 }} axisLine={false} tickLine={false} />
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
      </div>
    </div>
  );
}
