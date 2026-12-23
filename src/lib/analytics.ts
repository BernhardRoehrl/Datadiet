import { APP_CONFIG } from '../config/app';
import type {
  AnalyticsSummary,
  DailyComputedPoint,
  DailyLog,
  FormulaBreakdown,
  GoalPlan,
  Phase,
  PlateauAssessment,
  Workout,
} from '../types/models';
import { addDays, diffDays, formatDateDe, generateDateRange, parseDeDateToIso, todayIso } from './dates';

const GAP_RESET_DAYS = 14;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function formatSigned(n: number, decimals = 0, unit = ''): string {
  const fixed = decimals === 0 ? String(Math.round(n)) : n.toFixed(decimals).replace('.', ',');
  const sign = n > 0 ? '+' : '';
  return `${sign}${fixed}${unit}`;
}

function formatNum(n: number, decimals = 1): string {
  return n.toFixed(decimals).replace('.', ',');
}

export function computeNeatSteps(
  steps?: number | null,
  commuteBikeMin?: number | null
): number | null {
  const rawSteps = steps != null && Number.isFinite(steps) && steps > 0 ? Math.round(steps) : null;
  const bikeMin =
    commuteBikeMin != null && Number.isFinite(commuteBikeMin) && commuteBikeMin > 0
      ? Math.round(commuteBikeMin)
      : null;
  if (rawSteps === null && bikeMin === null) return null;
  return (rawSteps ?? 0) + (bikeMin ?? 0) * APP_CONFIG.commuteBikeStepsPerMin;
}

export function computeAnalytics(
  logs: DailyLog[],
  workouts: Workout[],
  activePhase: Phase | null,
  windowDays: 14 | 28 = 14
): AnalyticsSummary {
  const emptyBreakdown = (title: string): FormulaBreakdown => ({
    title,
    summary: 'Noch nicht genügend Daten vorhanden.',
    formula: '—',
    steps: ['Trage Gewicht und Kalorien ein, um Berechnungen zu starten.'],
  });

  if (logs.length === 0) {
    return {
      latestDate: null,
      latestWeightKg: null,
      latestTrendKg: null,
      latestWaistCm: null,
      windowDays,
      weeklyRateGrams: null,
      weeklyRatePct: null,
      physicalBalanceKcal: null,
      tdeeKcal: null,
      avgCaloriesKcal: null,
      trackedCaloriesDays: 0,
      estimatedCaloriesDays: 0,
      trackedWeightDays: 0,
      windowCalendarDays: windowDays,
      phaseDayCount: 0,
      isProvisionalWindow: false,
      effectiveWindowDays: windowDays,
      phaseAvgCaloriesKcal: null,
      effectiveTargetCalories: activePhase?.target_calories ?? null,
      complianceRatePct: null,
      complianceDaysInTarget: 0,
      complianceEvaluatedDays: 0,
      weeklyLoadCurrent: 0,
      weeklyLoadPrevious: 0,
      avgNeatSteps14d: null,
      trackedNeatDays14d: 0,
      plateau: {
        level: 'insufficient_data',
        headline: 'Daten sammeln',
        detail: 'Sobald mindestens ~7–14 Tage erfasst sind, bewertet der Checker deinen Fortschritt.',
        waistDeltaCm: null,
        breakdown: emptyBreakdown('Fortschritts- & Plateau-Checker'),
      },
      goalPlan: null,
      formulas: {
        trend: emptyBreakdown('EWMA Trendgewicht'),
        rate: emptyBreakdown('Wochentempo (g & %)'),
        balance: emptyBreakdown('Physikalische Energiebilanz'),
        tdee: emptyBreakdown('Abgeleiteter TDEE'),
        load: emptyBreakdown('Wöchentlicher Trainingsload (sRPE)'),
        compliance: emptyBreakdown('Diet Compliance'),
      },
      series: [],
    };
  }

  const workoutsByDate = new Map<string, Workout[]>();
  for (const w of workouts) {
    const arr = workoutsByDate.get(w.date) ?? [];
    arr.push(w);
    workoutsByDate.set(w.date, arr);
  }

  // Filter out empty shell rows (no measurements, no notes, no workouts) so they never stretch charts
  const sortedLogs = [...logs]
    .filter(
      (l) =>
        l.weight_kg !== null ||
        l.calories !== null ||
        l.waist_cm !== null ||
        (l.steps ?? null) !== null ||
        (l.commute_bike_min ?? null) !== null ||
        Boolean(l.rest_day) ||
        (l.note !== null && l.note.trim() !== '') ||
        (workoutsByDate.get(l.date)?.length ?? 0) > 0
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  if (sortedLogs.length === 0) {
    return {
      latestDate: null,
      latestWeightKg: null,
      latestTrendKg: null,
      latestWaistCm: null,
      windowDays,
      weeklyRateGrams: null,
      weeklyRatePct: null,
      physicalBalanceKcal: null,
      tdeeKcal: null,
      avgCaloriesKcal: null,
      trackedCaloriesDays: 0,
      estimatedCaloriesDays: 0,
      trackedWeightDays: 0,
      windowCalendarDays: windowDays,
      phaseDayCount: 0,
      isProvisionalWindow: false,
      effectiveWindowDays: windowDays,
      phaseAvgCaloriesKcal: null,
      effectiveTargetCalories: activePhase?.target_calories ?? null,
      complianceRatePct: null,
      complianceDaysInTarget: 0,
      complianceEvaluatedDays: 0,
      weeklyLoadCurrent: 0,
      weeklyLoadPrevious: 0,
      avgNeatSteps14d: null,
      trackedNeatDays14d: 0,
      plateau: {
        level: 'insufficient_data',
        headline: 'Daten sammeln',
        detail: 'Sobald mindestens ~7–14 Tage erfasst sind, bewertet der Checker deinen Fortschritt.',
        waistDeltaCm: null,
        breakdown: emptyBreakdown('Fortschritts- & Plateau-Checker'),
      },
      goalPlan: null,
      formulas: {
        trend: emptyBreakdown('EWMA Trendgewicht'),
        rate: emptyBreakdown('Wochentempo (g & %)'),
        balance: emptyBreakdown('Physikalische Energiebilanz'),
        tdee: emptyBreakdown('Abgeleiteter TDEE'),
        load: emptyBreakdown('Wöchentlicher Trainingsload (sRPE)'),
        compliance: emptyBreakdown('Diet Compliance'),
      },
      series: [],
    };
  }

  const logMap = new Map<string, DailyLog>();
  for (const l of sortedLogs) logMap.set(l.date, l);

  const startDate = sortedLogs[0].date;
  const endDate = sortedLogs[sortedLogs.length - 1].date;
  const allDates = generateDateRange(startDate, endDate);

  const alpha = APP_CONFIG.ewmaAlpha;
  const beta = round2(1 - alpha);

  // Track EWMA and reset markers (if user took >14 days off from weighing)
  let currentTrend: number | null = null;
  let lastWeightDate: string | null = null;
  const resetIndices = new Set<number>();

  // Pre-build base points with EWMA
  const series: DailyComputedPoint[] = allDates.map((date, idx) => {
    const log = logMap.get(date);
    const ws = workoutsByDate.get(date) ?? [];
    const srpe = ws.reduce((sum, w) => sum + w.duration_min * w.rpe, 0);
    const weight = log?.weight_kg ?? null;

    if (weight !== null) {
      if (currentTrend === null || (lastWeightDate !== null && diffDays(lastWeightDate, date) > GAP_RESET_DAYS)) {
        currentTrend = weight;
        if (lastWeightDate !== null) resetIndices.add(idx);
      } else {
        currentTrend = beta * currentTrend + alpha * weight;
      }
      lastWeightDate = date;
    }

    let displayedTrend: number | null = currentTrend !== null ? round2(currentTrend) : null;
    if (weight === null && lastWeightDate !== null && diffDays(lastWeightDate, date) > 7) {
      // Break EWMA line visually during long pauses (> 7 days without weigh-in) instead of drawing a flat horizontal bar
      displayedTrend = null;
    }

    return {
      date,
      weight_kg: weight,
      trend_kg: displayedTrend,
      calories: log?.calories ?? null,
      calories_estimated: log?.calories_estimated ?? false,
      waist_cm: log?.waist_cm ?? null,
      steps: log?.steps ?? null,
      commute_bike_min: log?.commute_bike_min ?? null,
      neat_steps: computeNeatSteps(log?.steps, log?.commute_bike_min),
      neat_steps_7d: null,
      rest_day: Boolean(log?.rest_day && ws.length === 0),
      note: log?.note ?? null,
      srpe_load: srpe,
      srpe_load_7d: 0,
      workout_count: ws.length,
      energy_balance_14d: null,
      tdee_14d: null,
      tdee_28d: null,
      avg_calories_14d: null,
    };
  });

  // Compute rolling 7-day average NEAT steps & rolling 7-day sRPE training load (AU)
  for (let i = 0; i < series.length; i++) {
    let sum = 0;
    let cnt = 0;
    let loadSum = 0;
    const from = Math.max(0, i - 6);
    for (let k = from; k <= i; k++) {
      const ns = series[k].neat_steps;
      if (ns !== null) {
        sum += ns;
        cnt++;
      }
      loadSum += series[k].srpe_load;
    }
    if (cnt >= 3 || (cnt > 0 && series[i].neat_steps !== null)) {
      series[i].neat_steps_7d = Math.round(sum / cnt);
    }
    series[i].srpe_load_7d = Math.round(loadSum);
  }

  // Helper to compute rolling window metrics ending at index `idx`
  function computeWindowAt(idx: number, win: number) {
    if (idx < win) return null;
    const startIdx = idx - win;
    const endPoint = series[idx];
    const startPoint = series[startIdx];
    if (endPoint.trend_kg === null || startPoint.trend_kg === null) return null;

    // Do not span across a >14-day weigh-in break
    for (let k = startIdx + 1; k <= idx; k++) {
      if (resetIndices.has(k)) return null;
    }

    let weightDays = 0;
    let calSum = 0;
    let calDays = 0;
    let estDays = 0;

    for (let k = startIdx + 1; k <= idx; k++) {
      const p = series[k];
      if (p.weight_kg !== null) weightDays++;
      if (p.calories !== null) {
        calSum += p.calories;
        calDays++;
        if (p.calories_estimated) estDays++;
      }
    }

    const minWeights = Math.max(4, Math.ceil(win * 0.35));
    if (weightDays < minWeights) return null;

    const deltaKg = endPoint.trend_kg - startPoint.trend_kg;
    const balanceKcal = Math.round((deltaKg * APP_CONFIG.kcalPerKg) / win);
    const weeklyRateGrams = Math.round((deltaKg / win) * 7 * 1000);
    const weeklyRatePct = round2((deltaKg / startPoint.trend_kg) * (7 / win) * 100);

    const minCalDays = Math.max(5, Math.ceil(win * 0.5));
    const avgCalories = calDays >= minCalDays ? Math.round(calSum / calDays) : null;
    const tdee = avgCalories !== null ? Math.round(avgCalories - balanceKcal) : null;

    return {
      startDate: startPoint.date,
      endDate: endPoint.date,
      startTrend: startPoint.trend_kg,
      endTrend: endPoint.trend_kg,
      deltaKg,
      balanceKcal,
      weeklyRateGrams,
      weeklyRatePct,
      avgCalories,
      tdee,
      weightDays,
      calDays,
      estDays,
    };
  }

  for (let i = 0; i < series.length; i++) {
    const w14 = computeWindowAt(i, 14);
    if (w14) {
      series[i].energy_balance_14d = w14.balanceKcal;
      series[i].avg_calories_14d = w14.avgCalories;
      series[i].tdee_14d = w14.tdee;
    }
    const w28 = computeWindowAt(i, 28);
    if (w28) {
      series[i].tdee_28d = w28.tdee;
    }
  }

  // Anchor "latest" metrics to the most recent day with an actual weigh-in or calorie log
  const lastIdx = series.length - 1;
  let latestWeightIdx = -1;
  for (let i = lastIdx; i >= 0; i--) {
    if (series[i].weight_kg !== null) {
      latestWeightIdx = i;
      break;
    }
  }

  const evalIdx = latestWeightIdx !== -1 ? latestWeightIdx : lastIdx;
  const evalDate = series[evalIdx].date;

  // Enforce active phase boundary so pre-phase (e.g. maintenance/bulk) days NEVER poison a fresh Cut's KPIs
  const phaseDayCount = activePhase
    ? Math.max(0, diffDays(activePhase.start_date, evalDate) + 1)
    : evalIdx + 1;

  let phaseCalSum = 0;
  let phaseCalCount = 0;
  let phaseEstCount = 0;
  let phaseWeightCount = 0;
  for (let i = 0; i <= evalIdx; i++) {
    const p = series[i];
    if (!activePhase || p.date >= activePhase.start_date) {
      if (p.weight_kg !== null) phaseWeightCount++;
      if (p.calories !== null) {
        phaseCalSum += p.calories;
        phaseCalCount++;
        if (p.calories_estimated) phaseEstCount++;
      }
    }
  }
  const phaseAvgCaloriesKcal = phaseCalCount > 0 ? Math.round(phaseCalSum / phaseCalCount) : null;

  const rawWin = computeWindowAt(evalIdx, windowDays);
  // Full rolling window is valid when it does not reach before activePhase.start_date
  const phaseBoundaryOk = !activePhase || (rawWin !== null && rawWin.startDate >= activePhase.start_date);

  // Ramp-up: between Day 7 and windowDays-1 of a fresh phase, compute a provisional early trend
  // strictly inside the active phase (anchored to the EWMA entering the phase) so the user sees a real tendency after 1 week!
  let provisionalWin: ReturnType<typeof computeWindowAt> = null;
  let isProvisionalWindow = false;
  let effectiveWindowDays: number = windowDays;

  if (!phaseBoundaryOk && activePhase && phaseDayCount >= 7) {
    const prevDayIso = addDays(activePhase.start_date, -1);
    const startAnchorIdx =
      series.findIndex((p) => p.date === prevDayIso && p.trend_kg !== null) !== -1
        ? series.findIndex((p) => p.date === prevDayIso && p.trend_kg !== null)
        : series.findIndex((p) => p.date >= activePhase.start_date && p.trend_kg !== null);

    const spanDays = startAnchorIdx !== -1 ? evalIdx - startAnchorIdx : 0;
    if (spanDays >= 6) {
      const candidate = computeWindowAt(evalIdx, spanDays);
      if (candidate) {
        provisionalWin = candidate;
        isProvisionalWindow = true;
        effectiveWindowDays = spanDays;
      }
    }
  }

  const activeWin = phaseBoundaryOk ? rawWin : provisionalWin;

  let latestWaistCm: number | null = null;
  let latestWaistDate: string | null = null;
  for (let i = lastIdx; i >= 0; i--) {
    if (series[i].waist_cm !== null) {
      latestWaistCm = series[i].waist_cm;
      latestWaistDate = series[i].date;
      break;
    }
  }

  // Waist delta: compare latest waist against an earlier measurement 12..45 days before it
  let waistDeltaCm: number | null = null;
  let prevWaistDate: string | null = null;
  let prevWaistCm: number | null = null;
  if (latestWaistDate !== null && latestWaistCm !== null) {
    for (let i = lastIdx; i >= 0; i--) {
      const p = series[i];
      if (p.waist_cm !== null && p.date < latestWaistDate) {
        const gap = diffDays(p.date, latestWaistDate);
        if (gap >= 10 && gap <= 45) {
          prevWaistCm = p.waist_cm;
          prevWaistDate = p.date;
          waistDeltaCm = round1(latestWaistCm - p.waist_cm);
          break;
        }
      }
    }
  }

  // Weekly sRPE load (last 7 days ending at lastIdx vs prior 7 days)
  const loadStartCur = Math.max(0, lastIdx - 6);
  const loadStartPrev = Math.max(0, lastIdx - 13);
  let weeklyLoadCurrent = 0;
  let weeklyLoadPrevious = 0;
  for (let i = loadStartCur; i <= lastIdx; i++) weeklyLoadCurrent += series[i].srpe_load;
  for (let i = loadStartPrev; i < loadStartCur; i++) weeklyLoadPrevious += series[i].srpe_load;

  // Build live Formula Breakdowns for the (i) Inspector
  const latestPoint = series[evalIdx];
  const prevTrendPoint = evalIdx > 0 ? series[evalIdx - 1] : null;

  const trendFormula: FormulaBreakdown = {
    title: 'EWMA Trendgewicht',
    summary:
      latestPoint.trend_kg !== null
        ? `Aktuelles Trendgewicht: ${formatNum(latestPoint.trend_kg, 2)} kg (Stand ${formatDateDe(latestPoint.date)})`
        : 'Kein Gewicht vorhanden.',
    formula: `Trend(heute) = ${formatNum(beta, 2)} × Trend(gestern) + ${formatNum(alpha, 2)} × Gewicht(heute)`,
    steps:
      latestPoint.weight_kg !== null && prevTrendPoint?.trend_kg !== null && prevTrendPoint !== null
        ? [
            `Gestern (${formatDateDe(prevTrendPoint.date)}): Trend = ${formatNum(prevTrendPoint.trend_kg, 2)} kg`,
            `Heute (${formatDateDe(latestPoint.date)}): Waage = ${formatNum(latestPoint.weight_kg, 2)} kg`,
            `${formatNum(beta, 2)} × ${formatNum(prevTrendPoint.trend_kg, 2)} + ${formatNum(alpha, 2)} × ${formatNum(latestPoint.weight_kg, 2)} = ${formatNum(latestPoint.trend_kg ?? 0, 2)} kg`,
          ]
        : [
            `Erster Messpunkt (${formatDateDe(latestPoint.date)}): Trend startet bei ${formatNum(latestPoint.trend_kg ?? 0, 2)} kg.`,
          ],
    caveat:
      'Fehlende Wiegetage lassen den Trend unverändert stehen statt Formeln zu brechen. Bei Pausen > 14 Tage startet der Trend sauber neu.',
  };

  const phasePendingSteps = (metricLabel: string): FormulaBreakdown => ({
    title: `${metricLabel} (${windowDays}-Tage-Fenster)`,
    summary: `Aktive Phase läuft seit Tag ${phaseDayCount} (Frühtendenz ab Tag 7, voll ab Tag ${windowDays}).`,
    formula: `Startet als Frühtendenz ab Tag 7 im Block, stabil ab Tag ${windowDays} (ohne Pre-Phase-Tage).`,
    steps: [
      `Phasenstart: ${activePhase ? formatDateDe(activePhase.start_date) : '—'} (Tag ${phaseDayCount} im Block)`,
      phaseAvgCaloriesKcal !== null
        ? `Bisherige Zufuhr im Block (${phaseCalCount} Tage): Ø ${phaseAvgCaloriesKcal} kcal/Tag`
        : 'Noch keine Kalorien im aktuellen Block erfasst.',
      `Noch ${Math.max(0, 7 - phaseDayCount)} ${7 - phaseDayCount === 1 ? 'Tag' : 'Tage'} bis zur ersten Wochen-Tendenz.`,
    ],
    caveat:
      'In den ersten 6 Tagen dominieren reine Wasserschwankungen – ab Tag 7 zeigt die App eine vorläufige Wochen-Tendenz, ab Tag 14 die voll belastbare Auswertung.',
  });

  const provisionalCaveat = isProvisionalWindow
    ? `Frühtendenz (Tag ${phaseDayCount}/${windowDays} im Block, ${effectiveWindowDays}T-Spanne): noch empfindlicher gegenüber einzelnen Wasser-/Refeed-Sprüngen. Ab Tag ${windowDays} übernimmt das volle, ruhigere ${windowDays}T-Fenster.`
    : undefined;

  const rateFormula: FormulaBreakdown = activeWin
    ? {
        title: isProvisionalWindow
          ? `Wochentempo · Frühtendenz (${effectiveWindowDays}T)`
          : `Wochentempo (${windowDays}-Tage-Fenster)`,
        summary: `${formatSigned(activeWin.weeklyRateGrams, 0, ' g/Woche')} (${formatSigned(activeWin.weeklyRatePct, 2, ' % BW/Woche')})`,
        formula: 'Wochenrate = (Trend_heute − Trend_Start) / Tage × 7',
        steps: [
          `Start (${formatDateDe(activeWin.startDate)}): ${formatNum(activeWin.startTrend, 2)} kg`,
          `Aktuell (${formatDateDe(activeWin.endDate)}): ${formatNum(activeWin.endTrend, 2)} kg`,
          `Differenz in ${effectiveWindowDays} Tagen: ${formatSigned(activeWin.deltaKg, 2, ' kg')}`,
          `Hochgerechnet auf 7 Tage: ${formatSigned(activeWin.weeklyRateGrams, 0, ' g/Woche')} bzw. ${formatSigned(activeWin.weeklyRatePct, 2, ' %/Woche')}`,
        ],
        caveat: provisionalCaveat,
      }
    : phaseDayCount < 7
      ? phasePendingSteps('Wochentempo')
      : emptyBreakdown(`Wochentempo (${windowDays}-Tage-Fenster)`);

  const balanceFormula: FormulaBreakdown = activeWin
    ? {
        title: isProvisionalWindow
          ? `Physikalische Bilanz · Frühtendenz (${effectiveWindowDays}T)`
          : `Physikalische Energiebilanz (${windowDays} Tage)`,
        summary: `${formatSigned(activeWin.balanceKcal, 0, ' kcal/Tag')} (${activeWin.balanceKcal <= 0 ? 'Defizit' : 'Überschuss'})`,
        formula: 'Bilanz = (ΔTrendgewicht × 7.700 kcal) / Tage',
        steps: [
          `Trend-Änderung (${formatDateDe(activeWin.startDate)} → ${formatDateDe(activeWin.endDate)}): ${formatSigned(activeWin.deltaKg, 2, ' kg')}`,
          `Energie-Äquivalent: ${formatSigned(activeWin.deltaKg, 2)} × 7.700 = ${formatSigned(activeWin.deltaKg * 7700, 0, ' kcal')}`,
          `Geteilt durch ${effectiveWindowDays} Tage = ${formatSigned(activeWin.balanceKcal, 0, ' kcal/Tag')}`,
        ],
        caveat:
          provisionalCaveat ??
          'Rein physikalisch aus dem Körpergewicht abgeleitet – komplett unabhängig von Kalorien-Tracking-Fehlern.',
      }
    : phaseDayCount < 7
      ? phasePendingSteps('Physikalische Energiebilanz')
      : emptyBreakdown(`Physikalische Energiebilanz (${windowDays} Tage)`);

  const missingCalDays = activeWin ? effectiveWindowDays - activeWin.calDays : windowDays;
  const tdeeFormula: FormulaBreakdown =
    activeWin && activeWin.tdee !== null && activeWin.avgCalories !== null
      ? {
          title: isProvisionalWindow
            ? `Abgeleiteter TDEE · Vorläufig (${effectiveWindowDays}T)`
            : `Abgeleiteter TDEE (${windowDays}-Tage-Fenster)`,
          summary: `Geschätzter Verbrauch: ${activeWin.tdee} kcal/Tag`,
          formula: 'TDEE = Ø Kalorienzufuhr − Physikalische Bilanz',
          steps: [
            `Ø Kalorien (${activeWin.calDays} von ${effectiveWindowDays} Tagen erfasst${activeWin.estDays > 0 ? `, davon ${activeWin.estDays}× ~geschätzt` : ''}): ${activeWin.avgCalories} kcal/Tag`,
            `Physikalische Bilanz aus Waage: ${formatSigned(activeWin.balanceKcal, 0, ' kcal/Tag')}`,
            `TDEE = ${activeWin.avgCalories} − (${formatSigned(activeWin.balanceKcal, 0)}) = ${activeWin.tdee} kcal/Tag`,
          ],
          caveat: isProvisionalWindow
            ? provisionalCaveat
            : missingCalDays >= 2
              ? `Achtung: ${missingCalDays} Tage ohne Kalorieneintrag im Fenster. Falls das ungetrackte Restaurant-/Überschusstage waren, wirkt der TDEE künstlich niedriger. Nutze dafür am besten "~Geschätzt".`
              : 'Leere Tage werden nie als 0 kcal gezählt. Hohe Datenabdeckung im aktuellen Fenster.',
        }
      : phaseDayCount < 7
        ? phasePendingSteps('Abgeleiteter TDEE')
        : {
            ...emptyBreakdown(`Abgeleiteter TDEE (${windowDays}-Tage-Fenster)`),
            caveat: `Mindestens ${Math.ceil(effectiveWindowDays * 0.5)} Kalorientage im Fenster nötig.`,
          };

  const loadFormula: FormulaBreakdown = {
    title: 'Trainingsload (Session-RPE)',
    summary: `Aktuelle 7 Tage: ${weeklyLoadCurrent} AU (Vorwoche: ${weeklyLoadPrevious} AU)`,
    formula: 'sRPE Load = Σ (Dauer in Minuten × RPE 1–10)',
    steps: [
      `Zeitraum aktuell: ${formatDateDe(addDays(series[lastIdx].date, -6))} – ${formatDateDe(series[lastIdx].date)} = ${weeklyLoadCurrent} AU`,
      `Vorwoche: ${weeklyLoadPrevious} AU`,
      weeklyLoadPrevious > 0
        ? `Veränderung: ${formatSigned(((weeklyLoadCurrent - weeklyLoadPrevious) / weeklyLoadPrevious) * 100, 0, ' %')}`
        : 'Noch keine Vorwoche zum Vergleich vorhanden.',
    ],
    caveat: 'Hilft ohne Smartwatch, Belastungssprünge (z. B. beim Laufen / Achillessehne) im Blick zu behalten.',
  };

  // Plateau & Progress Assessment (only fires full alarms after full windowDays; days 7..13 show calm early tendency!)
  const plateau = assessPlateau(
    activePhase,
    isProvisionalWindow ? null : activeWin,
    waistDeltaCm,
    latestWaistDate,
    prevWaistDate,
    prevWaistCm,
    latestWaistCm,
    windowDays,
    phaseDayCount,
    phaseAvgCaloriesKcal,
    isProvisionalWindow ? activeWin : null
  );

  // Optional Zielplan (target weight + target date projection)
  const goalPlan = computeGoalPlan(
    activePhase,
    series,
    latestPoint.date,
    latestPoint.trend_kg,
    activeWin?.weeklyRateGrams ?? null,
    activeWin?.tdee ?? null,
    windowDays
  );

  // Effective calorie target: if phase is date-driven, prefer calculated daily kcal (TDEE + required balance)
  const isDateDriven = activePhase?.goal_strategy === 'date_target' || Boolean(activePhase?.target_date && !activePhase?.target_calories);
  const effectiveTargetCalories = isDateDriven
    ? (goalPlan?.recommendedDailyCalories ?? activePhase?.target_calories ?? null)
    : (activePhase?.target_calories ?? goalPlan?.recommendedDailyCalories ?? null);

  const activePhasePoints = activePhase ? series.filter((p) => p.date >= activePhase.start_date) : series;
  const compliance = evaluatePhaseCompliance(activePhasePoints, activePhase, effectiveTargetCalories);

  // 14-day rolling NEAT steps average for active phase
  const neatStart14 = addDays(evalDate, -13);
  const effectiveNeatStart =
    activePhase && activePhase.start_date > neatStart14 ? activePhase.start_date : neatStart14;
  let neatSum14 = 0;
  let trackedNeatDays14d = 0;
  for (let i = 0; i <= evalIdx; i++) {
    const p = series[i];
    if (p.date >= effectiveNeatStart && p.neat_steps !== null) {
      neatSum14 += p.neat_steps;
      trackedNeatDays14d++;
    }
  }
  const avgNeatSteps14d = trackedNeatDays14d > 0 ? Math.round(neatSum14 / trackedNeatDays14d) : null;

  return {
    latestDate: latestPoint.date,
    latestWeightKg: latestPoint.weight_kg,
    latestTrendKg: latestPoint.trend_kg,
    latestWaistCm,
    windowDays,
    weeklyRateGrams: activeWin?.weeklyRateGrams ?? null,
    weeklyRatePct: activeWin?.weeklyRatePct ?? null,
    physicalBalanceKcal: activeWin?.balanceKcal ?? null,
    tdeeKcal: activeWin?.tdee ?? null,
    avgCaloriesKcal: activeWin?.avgCalories ?? phaseAvgCaloriesKcal,
    trackedCaloriesDays: activeWin?.calDays ?? phaseCalCount,
    estimatedCaloriesDays: activeWin?.estDays ?? phaseEstCount,
    trackedWeightDays: activeWin?.weightDays ?? phaseWeightCount,
    windowCalendarDays: effectiveWindowDays,
    phaseDayCount,
    isProvisionalWindow,
    effectiveWindowDays,
    phaseAvgCaloriesKcal,
    effectiveTargetCalories,
    complianceRatePct: compliance.ratePct,
    complianceDaysInTarget: compliance.daysInTarget,
    complianceEvaluatedDays: compliance.evaluatedDays,
    weeklyLoadCurrent,
    weeklyLoadPrevious,
    avgNeatSteps14d,
    trackedNeatDays14d,
    plateau,
    goalPlan,
    formulas: {
      trend: trendFormula,
      rate: rateFormula,
      balance: balanceFormula,
      tdee: tdeeFormula,
      load: loadFormula,
      compliance: compliance.breakdown,
    },
    series,
  };
}

function assessPlateau(
  phase: Phase | null,
  win: {
    weeklyRateGrams: number;
    weeklyRatePct: number;
    endTrend: number;
    calDays: number;
  } | null,
  waistDeltaCm: number | null,
  latestWaistDate: string | null,
  prevWaistDate: string | null,
  prevWaistCm: number | null,
  latestWaistCm: number | null,
  windowDays: number,
  phaseDayCount: number,
  phaseAvgCaloriesKcal: number | null,
  provisionalWin: {
    weeklyRateGrams: number;
    weeklyRatePct: number;
    tdee: number | null;
  } | null = null
): PlateauAssessment {
  const mode = phase?.mode ?? 'cut';

  if (!win) {
    const remaining = Math.max(0, windowDays - phaseDayCount);
    const isFreshPhase = phase !== null && phaseDayCount < windowDays;
    const hasEarlyTendency = isFreshPhase && provisionalWin !== null;
    return {
      level: 'insufficient_data',
      headline: hasEarlyTendency
        ? `Frühtendenz aktiv · Tag ${phaseDayCount}/${windowDays}`
        : isFreshPhase
          ? `${mode === 'cut' ? 'Cut' : 'Gain'} läuft an · Tag ${phaseDayCount}/${windowDays}`
          : 'Noch im Aufbau',
      detail: hasEarlyTendency
        ? `Erste Tendenz (${formatSigned(provisionalWin.weeklyRateGrams, 0, ' g/W')}${
            provisionalWin.tdee ? `, ~${provisionalWin.tdee} kcal TDEE` : ''
          }) bei Ø ${phaseAvgCaloriesKcal ?? '—'} kcal/Tag. Noch ${remaining}T bis zum vollen Plateau-Checker (weniger anfällig auf Wasser-Spikes).`
        : isFreshPhase
          ? `Block aktiv seit ${formatDateDe(phase.start_date)}${
              phaseAvgCaloriesKcal ? ` (Ø ${phaseAvgCaloriesKcal} kcal/Tag)` : ''
            }. Ab Tag 7 siehst du die erste Wochen-Tendenz, ab Tag ${windowDays} die volle Auswertung.`
          : `Für eine seriöse Bewertung werden mindestens ${windowDays} Tage Verlauf im aktuellen Block benötigt.`,
      waistDeltaCm,
      breakdown: {
        title: 'Fortschritts- & Plateau-Checker',
        summary: hasEarlyTendency
          ? `Frühtendenz aktiv (Tag ${phaseDayCount} von ${windowDays}) – noch kein harter Plateau-Alarm.`
          : isFreshPhase
            ? `Phase sammelt Daten (Tag ${phaseDayCount} von ${windowDays}).`
            : 'Datenbasis noch zu kurz.',
        formula: 'Ab Tag 7: Frühtendenz ohne Alarm · Ab Tag 14: voller Zielkorridor- & Bauchumfang-Check',
        steps: [
          `Aktiver Block: ${phase?.name ?? '—'} (seit ${phase ? formatDateDe(phase.start_date) : '—'})`,
          `Tage im Block: ${phaseDayCount} (Frühtendenz ab Tag 7, voll ab Tag ${windowDays})`,
          phaseAvgCaloriesKcal !== null
            ? `Ø Zufuhr bisher im Block: ${phaseAvgCaloriesKcal} kcal/Tag`
            : 'Noch keine Kalorien im Block erfasst.',
        ],
        caveat:
          'Zwischen Tag 7 und 13 zeigen wir dir bewusst schon die Wochen-Tendenz & einen vorläufigen TDEE, lösen aber noch keinen roten Plateau-Alarm aus (ein einzelner Refeed/Wasser-Spike hat sonst zu viel Gewicht).',
      },
    };
  }

  const waistStep =
    waistDeltaCm !== null && latestWaistDate && prevWaistDate && prevWaistCm !== null && latestWaistCm !== null
      ? `Bauchumfang (${formatDateDe(prevWaistDate)} → ${formatDateDe(latestWaistDate)}): ${formatNum(prevWaistCm, 1)} → ${formatNum(latestWaistCm, 1)} cm (${formatSigned(waistDeltaCm, 1, ' cm')})`
      : 'Kein aktueller Bauchumfang-Vergleich vorhanden.';

  if (mode === 'cut') {
    const pct = win.weeklyRatePct;
    const g = win.weeklyRateGrams;
    const baseSteps = [
      `Aktive Phase: Cut (Ziel: ${formatSigned(phase?.target_rate_value ?? -0.5, 2, ' %/Woche')})`,
      `Gemessenes Tempo (${windowDays}T): ${formatSigned(pct, 2, ' %/Woche')} (${formatSigned(g, 0, ' g/Woche')})`,
      waistStep,
    ];

    if (pct < -1.15) {
      return {
        level: 'too_fast',
        headline: 'Cut sehr aggressiv',
        detail: `${formatSigned(pct, 2, ' %')} (${formatSigned(g, 0, ' g')})/Woche — über 1 % BW/Woche steigt das Risiko für Muskelverlust & Leistungseinbruch.`,
        waistDeltaCm,
        breakdown: {
          title: 'Fortschritts-Checker (Cut)',
          summary: 'Abnahmerate über 1,15 % BW/Woche.',
          formula: 'Optimaler Cut-Korridor: −0,25 % bis −1,0 % BW/Woche',
          steps: baseSteps,
        },
      };
    }

    if (pct <= -0.2) {
      return {
        level: 'on_track',
        headline: 'Cut läuft im Korridor',
        detail: `${formatSigned(pct, 2, ' %')} (${formatSigned(g, 0, ' g')})/Woche — sauberer Fortschritt ohne Übertreibung.`,
        waistDeltaCm,
        breakdown: {
          title: 'Fortschritts-Checker (Cut)',
          summary: 'Tempo liegt sauber im Zielkorridor.',
          formula: 'Optimaler Cut-Korridor: −0,20 % bis −1,15 % BW/Woche',
          steps: baseSteps,
        },
      };
    }

    // Stagnating or rising in Cut
    if (waistDeltaCm !== null && waistDeltaCm <= -0.5) {
      return {
        level: 'recomp_hint',
        headline: 'Waage flach, Umfang sinkt',
        detail: `Trend nur ${formatSigned(g, 0, ' g')}/Woche, aber Bauchumfang ${formatSigned(waistDeltaCm, 1, ' cm')} — sehr wahrscheinlich Wasser oder Recomp. Erstmal ruhig bleiben!`,
        waistDeltaCm,
        breakdown: {
          title: 'Plateau-Checker (Gegencheck Bauchumfang)',
          summary: 'Waage stagniert, aber Bauchumfang bestätigt Fettabbau.',
          formula: 'Stagnation (>-0,20 %/Woche) + Bauchumfang ≤ −0,5 cm ⇒ Recomp / Wassereinlagerung',
          steps: baseSteps,
        },
      };
    }

    return {
      level: 'slow_or_plateau',
      headline: 'Plateau / kein Defizit',
      detail: `Trend bei ${formatSigned(g, 0, ' g')} (${formatSigned(pct, 2, ' %')})/Woche. Prüfe TDEE-Verlauf und ob ungetrackte Tage das Defizit aufheben.`,
      waistDeltaCm,
      breakdown: {
        title: 'Plateau-Checker (Cut)',
        summary: 'Abnahme liegt unter 0,20 % BW/Woche.',
        formula: 'Warnschwelle Cut: Trendrate > −0,20 %/Woche ohne rückläufigen Bauchumfang',
        steps: baseSteps,
      },
    };
  }

  // Gain / Maingaining mode
  const g = win.weeklyRateGrams;
  const pct = win.weeklyRatePct;
  const targetG =
    phase?.target_rate_unit === 'g_per_week'
      ? phase.target_rate_value
      : Math.round(((win.endTrend * (phase?.target_rate_value ?? 0.15)) / 100) * 1000);

  const upperLimitG = Math.max(Math.round(targetG * 1.8), 200);
  const lowerLimitG = Math.min(Math.round(targetG * 0.25), 25);

  const baseSteps = [
    `Aktive Phase: Gain / Maingaining (Ziel: ${formatSigned(targetG, 0, ' g/Woche')})`,
    `Gemessenes Tempo (${windowDays}T): ${formatSigned(g, 0, ' g/Woche')} (${formatSigned(pct, 2, ' %/Woche')})`,
    waistStep,
  ];

  if (g > upperLimitG) {
    return {
      level: 'too_fast',
      headline: 'Zunahme zu schnell',
      detail: `${formatSigned(g, 0, ' g')} (${formatSigned(pct, 2, ' %')})/Woche — über dem Zielkorridor (max. ~${upperLimitG} g). Kalorien leicht reduzieren, um nicht zu früh cutten zu müssen.`,
      waistDeltaCm,
      breakdown: {
        title: 'Fortschritts-Checker (Gain)',
        summary: 'Zunahmerate über Zielkorridor.',
        formula: `Sauberer Gain-Korridor: +${lowerLimitG} g bis +${upperLimitG} g/Woche`,
        steps: baseSteps,
      },
    };
  }

  if (g >= lowerLimitG) {
    return {
      level: 'on_track',
      headline: 'Sauberes Gain-Tempo',
      detail: `${formatSigned(g, 0, ' g')} (${formatSigned(pct, 2, ' %')})/Woche — kontrollierter Aufbau im Zielkorridor.`,
      waistDeltaCm,
      breakdown: {
        title: 'Fortschritts-Checker (Gain)',
        summary: 'Kontrollierter Aufbau im Zielkorridor.',
        formula: `Sauberer Gain-Korridor: +${lowerLimitG} g bis +${upperLimitG} g/Woche`,
        steps: baseSteps,
      },
    };
  }

  return {
    level: 'slow_or_plateau',
    headline: 'Kaum Zunahme',
    detail: `Trend bei ${formatSigned(g, 0, ' g')} (${formatSigned(pct, 2, ' %')})/Woche. Falls Gym-Leistung stagniert, Kalorien um +100–150 kcal anheben.`,
    waistDeltaCm,
    breakdown: {
      title: 'Fortschritts-Checker (Gain)',
      summary: 'Gewichtstrend unterhalb der Zielzunahme.',
      formula: `Untergrenze Gain: +${lowerLimitG} g/Woche`,
      steps: baseSteps,
    },
  };
}

function computeGoalPlan(
  phase: Phase | null,
  series: DailyComputedPoint[],
  latestDate: string,
  latestTrendKg: number | null,
  windowWeeklyRateGrams: number | null,
  tdeeKcal: number | null,
  windowDays: number
): GoalPlan | null {
  if (!phase || phase.target_weight_kg == null || latestTrendKg === null) {
    return null;
  }

  const targetWeightKg = phase.target_weight_kg;
  const targetDate = phase.target_date ? parseDeDateToIso(phase.target_date) : null;

  // Use EWMA trend entering the phase (day before start_date if available, else start_date itself)
  // so a single-day dip on Cut start day doesn't unfairly lower the start weight
  const prevDay = addDays(phase.start_date, -1);
  const startPoint =
    series.find((p) => p.date === prevDay && p.trend_kg !== null) ??
    series.find((p) => p.date >= phase.start_date && p.trend_kg !== null) ??
    series.find((p) => p.trend_kg !== null);
  const startWeightKg = startPoint?.trend_kg ?? latestTrendKg;

  const remainingKg = round2(targetWeightKg - latestTrendKg);
  const totalDeltaKg = targetWeightKg - startWeightKg;

  let progressPct = 0;
  if (Math.abs(totalDeltaKg) < 0.05) {
    progressPct = 100;
  } else {
    const doneKg = latestTrendKg - startWeightKg;
    progressPct = Math.max(0, Math.min(100, Math.round((doneKg / totalDeltaKg) * 100)));
  }

  const today = todayIso();
  const refDate = diffDays(latestDate, today) > 14 ? latestDate : latestDate > today ? latestDate : today;
  const daysRemaining = targetDate ? diffDays(refDate, targetDate) : null;

  const isCutGoal = targetWeightKg < startWeightKg || (phase.mode === 'cut' && remainingKg <= 0);
  const reached = isCutGoal ? latestTrendKg <= targetWeightKg : latestTrendKg >= targetWeightKg;

  let requiredDailyBalanceKcal: number | null = null;
  let requiredWeeklyGrams: number | null = null;
  if (!reached && daysRemaining !== null && daysRemaining > 0) {
    requiredDailyBalanceKcal = Math.round((remainingKg * APP_CONFIG.kcalPerKg) / daysRemaining);
    requiredWeeklyGrams = Math.round((remainingKg / daysRemaining) * 7 * 1000);
  }

  const effectiveTdeeForPlan = tdeeKcal ?? phase.initial_tdee_kcal ?? null;
  const recommendedDailyCalories =
    effectiveTdeeForPlan !== null && requiredDailyBalanceKcal !== null
      ? Math.round(effectiveTdeeForPlan + requiredDailyBalanceKcal)
      : null;

  // Determine effective rate for curve projection without poisoning fresh cuts with pre-cut days
  const daysIntoPhase = Math.max(0, diffDays(phase.start_date, latestDate));
  let effectiveWeeklyGrams: number | null = null;
  let rateLabel = `${windowDays}T-Kurve`;

  if (daysIntoPhase >= windowDays && windowWeeklyRateGrams !== null) {
    effectiveWeeklyGrams = windowWeeklyRateGrams;
  } else if (daysIntoPhase >= 7) {
    const phaseDeltaKg = latestTrendKg - startWeightKg;
    effectiveWeeklyGrams = Math.round((phaseDeltaKg / daysIntoPhase) * 7 * 1000);
    rateLabel = `Phase-Kurve (${daysIntoPhase}T)`;
  }

  let estimatedDate: string | null = null;
  let daysAheadOrBehind: number | null = null;
  let paceStatus: GoalPlan['paceStatus'] = 'pending_curve';

  if (reached) {
    paceStatus = 'reached';
    estimatedDate = latestDate;
    daysAheadOrBehind = daysRemaining !== null ? daysRemaining : 0;
  } else if (effectiveWeeklyGrams === null) {
    paceStatus = 'pending_curve';
  } else {
    const movingRightWay = isCutGoal ? effectiveWeeklyGrams < -30 : effectiveWeeklyGrams > 20;
    if (!movingRightWay) {
      paceStatus = 'wrong_direction';
    } else {
      const dailyKgRate = Math.abs(effectiveWeeklyGrams) / 1000 / 7;
      const daysNeeded = Math.round(Math.abs(remainingKg) / dailyKgRate);
      if (daysNeeded <= 730) {
        estimatedDate = addDays(latestDate, daysNeeded);
        if (targetDate) {
          daysAheadOrBehind = diffDays(estimatedDate, targetDate); // positive = finished BEFORE targetDate
          paceStatus = daysAheadOrBehind >= -5 ? 'on_schedule' : 'behind';
        } else {
          paceStatus = 'on_schedule';
        }
      } else {
        paceStatus = 'wrong_direction';
      }
    }
  }

  const steps: string[] = [
    `Start-Trend (${formatDateDe(phase.start_date)}): ${formatNum(startWeightKg, 2)} kg → Aktuell: ${formatNum(latestTrendKg, 2)} kg`,
    `Zielgewicht: ${formatNum(targetWeightKg, 1)} kg (offen: ${formatSigned(remainingKg, 2, ' kg')})`,
  ];

  if (targetDate && daysRemaining !== null && requiredDailyBalanceKcal !== null && requiredWeeklyGrams !== null) {
    steps.push(
      `Bis ${formatDateDe(targetDate)} (${daysRemaining} Tage): benötigt ${formatSigned(requiredWeeklyGrams, 0, ' g/Woche')} = ${formatSigned(requiredDailyBalanceKcal, 0, ' kcal/Tag')} ${requiredDailyBalanceKcal <= 0 ? 'Defizit' : 'Überschuss'}`
    );
  }
  if (recommendedDailyCalories !== null && effectiveTdeeForPlan !== null) {
    steps.push(
      `Mit ${tdeeKcal !== null ? 'echtem TDEE' : 'Start-TDEE'} (${effectiveTdeeForPlan} kcal): Zielzufuhr ≈ ${recommendedDailyCalories} kcal/Tag`
    );
  }
  if (estimatedDate && effectiveWeeklyGrams !== null && !reached) {
    steps.push(
      `Prognose (${rateLabel}: ${formatSigned(effectiveWeeklyGrams, 0, ' g/Woche')}): Ziel ca. am ${formatDateDe(estimatedDate)}${
        daysAheadOrBehind !== null
          ? daysAheadOrBehind >= 0
            ? ` (${daysAheadOrBehind}T vor Plan)`
            : ` (${Math.abs(daysAheadOrBehind)}T hinter Plan)`
          : ''
      }`
    );
  }

  return {
    startWeightKg: round2(startWeightKg),
    currentTrendKg: round2(latestTrendKg),
    targetWeightKg,
    targetDate,
    remainingKg,
    progressPct,
    daysRemaining,
    requiredDailyBalanceKcal,
    requiredWeeklyGrams,
    recommendedDailyCalories,
    estimatedDate,
    daysAheadOrBehind,
    paceStatus,
    breakdown: {
      title: 'Zielplan & Prognose',
      summary: targetDate
        ? `Ziel ${formatNum(targetWeightKg, 1)} kg bis ${formatDateDe(targetDate)}`
        : `Zielgewicht ${formatNum(targetWeightKg, 1)} kg`,
      formula: 'Benötigtes Defizit/Tag = ((Ziel − Trend) × 7.700) / Resttage',
      steps,
      caveat:
        paceStatus === 'pending_curve'
          ? `Phase läuft erst seit ${daysIntoPhase} Tagen – für eine belastbare Kurven-Prognose warten wir 7 Tage ab, damit keine Pre-Cut-Tage das Ergebnis verzerren.`
          : 'Basiert auf deinem geglätteten EWMA-Trend, nicht auf einzelnen Waagen-Ausreißern.',
    },
  };
}

export interface ComplianceWeekDetail {
  startDate: string;
  endDate: string;
  avgKcal: number;
  trackedDays: number;
  compliant: boolean;
}

export interface BingeDayDetail {
  date: string;
  calories: number;
  overByKcal: number;
}

export interface ComplianceResult {
  ratePct: number | null;
  weeksInTarget: number;
  evaluatedWeeks: number;
  daysInTarget: number;
  evaluatedDays: number;
  targetKcal: number | null;
  minAllowedKcal: number | null;
  maxAllowedKcal: number | null;
  avgIntakeKcal: number | null;
  bingeThresholdKcal: number | null;
  bingeDays: BingeDayDetail[];
  bingeWarning: boolean;
  weeks: ComplianceWeekDetail[];
  breakdown: FormulaBreakdown;
}

/**
 * Evaluates Weekly Diet Compliance based on 7-day weekly averages + detects extreme Cheat/Binge days.
 * - scope 'recent14': evaluates up to the last 2 weeks (14 days) for the live Übersicht cockpit.
 * - scope 'full_phase': evaluates all 7-day weeks of the phase (historical review in Analyse).
 * Cut weekly average corridor: [target - 400, target + 150] kcal.
 * Gain weekly average corridor: [target - 150, target + 250] kcal.
 * Cheat/Binge day threshold: Cut > target + 500 kcal, Gain > target + 600 kcal.
 */
export function evaluatePhaseCompliance(
  phasePoints: DailyComputedPoint[],
  phase: Phase | null,
  explicitTargetKcal: number | null,
  scope: 'recent14' | 'full_phase' = 'recent14'
): ComplianceResult {
  const mode = phase?.mode ?? 'cut';
  const targetKcal = explicitTargetKcal ?? phase?.target_calories ?? null;

  if (targetKcal === null) {
    return {
      ratePct: null,
      weeksInTarget: 0,
      evaluatedWeeks: 0,
      daysInTarget: 0,
      evaluatedDays: 0,
      targetKcal: null,
      minAllowedKcal: null,
      maxAllowedKcal: null,
      avgIntakeKcal: null,
      bingeThresholdKcal: null,
      bingeDays: [],
      bingeWarning: false,
      weeks: [],
      breakdown: {
        title: 'Wochen-Compliance & Ausreißer',
        summary: 'Kein Kalorienziel (oder Zielplan + TDEE) für diesen Block hinterlegt.',
        formula: 'Prüft, wie viele 7-Tage-Wochenschnitte im Ziel-Korridor lagen + erkennt Binge-Tage.',
        steps: ['Lege unter Phasen ein Kalorienziel oder Zieldatum + Start-TDEE fest.'],
      },
    };
  }

  const minAllowed = mode === 'cut' ? targetKcal - 400 : targetKcal - 150;
  const maxAllowed = mode === 'cut' ? targetKcal + 150 : targetKcal + 250;
  const bingeThreshold = mode === 'cut' ? targetKcal + 500 : targetKcal + 600;

  const calDays = phasePoints.filter((p) => p.calories !== null);
  if (calDays.length === 0) {
    return {
      ratePct: null,
      weeksInTarget: 0,
      evaluatedWeeks: 0,
      daysInTarget: 0,
      evaluatedDays: 0,
      targetKcal,
      minAllowedKcal: minAllowed,
      maxAllowedKcal: maxAllowed,
      avgIntakeKcal: null,
      bingeThresholdKcal: bingeThreshold,
      bingeDays: [],
      bingeWarning: false,
      weeks: [],
      breakdown: {
        title: `Wochen-Compliance (${phase?.name ?? 'Aktiver Block'})`,
        summary: 'Noch keine Kalorientage im Block erfasst.',
        formula: `7T-Wochenschnitt im Korridor ${minAllowed}–${maxAllowed} kcal · Binge-Schwelle > ${bingeThreshold} kcal`,
        steps: ['Trage mindestens 4 Kalorientage in einer 7-Tage-Woche ein.'],
      },
    };
  }

  const endIso = calDays[calDays.length - 1].date;
  const phaseStartIso = phase?.start_date ?? calDays[0].date;
  const evalSpanStart =
    scope === 'recent14'
      ? addDays(endIso, -13) > phaseStartIso
        ? addDays(endIso, -13)
        : phaseStartIso
      : phaseStartIso;

  // Build 7-day week buckets backwards from endIso
  const maxWeeks = scope === 'recent14' ? 2 : 104;
  const weeks: ComplianceWeekDetail[] = [];
  for (let w = 0; w < maxWeeks; w++) {
    const wEnd = addDays(endIso, -w * 7);
    if (wEnd < evalSpanStart) break;
    const rawStart = addDays(wEnd, -6);
    const wStart = rawStart < evalSpanStart ? evalSpanStart : rawStart;

    const inWeek = calDays.filter((p) => p.date >= wStart && p.date <= wEnd);
    if (inWeek.length >= 4) {
      const avgKcal = Math.round(inWeek.reduce((s, p) => s + (p.calories ?? 0), 0) / inWeek.length);
      weeks.push({
        startDate: wStart,
        endDate: wEnd,
        avgKcal,
        trackedDays: inWeek.length,
        compliant: avgKcal >= minAllowed && avgKcal <= maxAllowed,
      });
    }
  }
  weeks.reverse(); // chronological order

  const evaluatedWeeks = weeks.length;
  const weeksInTarget = weeks.filter((w) => w.compliant).length;
  const ratePct = evaluatedWeeks > 0 ? Math.round((weeksInTarget / evaluatedWeeks) * 100) : null;

  const spanCalDays = calDays.filter((p) => p.date >= evalSpanStart && p.date <= endIso);
  const avgIntakeKcal =
    spanCalDays.length > 0
      ? Math.round(spanCalDays.reduce((s, p) => s + (p.calories ?? 0), 0) / spanCalDays.length)
      : null;

  const bingeDays: BingeDayDetail[] = spanCalDays
    .filter((p) => (p.calories ?? 0) > bingeThreshold)
    .map((p) => ({
      date: p.date,
      calories: p.calories!,
      overByKcal: p.calories! - targetKcal,
    }));

  // Warn if >= 2 binge/cheat days in 2 weeks, or recurring >= ~0.75/week over longer phases
  const bingeWarning =
    scope === 'recent14'
      ? bingeDays.length >= 2
      : bingeDays.length >= 2 && bingeDays.length / Math.max(1, evaluatedWeeks) >= 0.75;

  const steps: string[] = [
    `Richtwert: ${targetKcal} kcal/Tag · 7T-Wochenkorridor: ${minAllowed} – ${maxAllowed} kcal`,
    `Ausgewertet (${scope === 'full_phase' ? 'gesamter Block' : 'letzte 2 Wochen'}): ${weeksInTarget} von ${evaluatedWeeks} Wochen im Korridor (min. 4 getrackte Tage/Woche)`,
  ];

  for (const wk of weeks.slice(-6)) {
    steps.push(
      `Woche ${formatDateDe(wk.startDate)} – ${formatDateDe(wk.endDate)}: Ø ${wk.avgKcal} kcal (${wk.trackedDays}T) ${wk.compliant ? '✓' : '✗'}`
    );
  }

  steps.push(
    `Ausreißer / Binge-Tage (> ${bingeThreshold} kcal): ${bingeDays.length}${
      bingeDays.length > 0
        ? ' → ' +
          bingeDays
            .slice(-4)
            .map((b) => `${formatDateDe(b.date)} (${b.calories} kcal, +${b.overByKcal})`)
            .join(', ')
        : ''
    }`
  );

  return {
    ratePct,
    weeksInTarget,
    evaluatedWeeks,
    daysInTarget: weeksInTarget,
    evaluatedDays: evaluatedWeeks,
    targetKcal,
    minAllowedKcal: minAllowed,
    maxAllowedKcal: maxAllowed,
    avgIntakeKcal,
    bingeThresholdKcal: bingeThreshold,
    bingeDays,
    bingeWarning,
    weeks,
    breakdown: {
      title: `Wochen-Compliance (${phase?.name ?? 'Aktiver Block'}${scope === 'full_phase' ? ' · Gesamt' : ' · 2W'})`,
      summary:
        ratePct !== null
          ? `${ratePct}% (${weeksInTarget} von ${evaluatedWeeks} Wochen im 7T-Schnitt) · ${bingeDays.length} Ausreißer`
          : `Noch keine volle 7T-Woche (min. 4 Kalorientage) · ${bingeDays.length} Ausreißer`,
      formula: `7T-Wochenschnitt in [${minAllowed} – ${maxAllowed} kcal] · Ausreißer-Schwelle > ${bingeThreshold} kcal`,
      steps,
      caveat: bingeWarning
        ? 'Mehrere deutliche Ausreißer (> +500 kcal über Ziel) deuten darauf hin, dass dein aktuelles Defizit zu aggressiv sein könnte und regelmäßig Binge-Tage provoziert – ein etwas moderateres Ziel bringt oft besseren Gesamtfortschritt.'
        : 'Einzelne etwas höhere Tage sind völlig okay, solange der 7-Tage-Wochenschnitt passt. Nur echte Ausreißer (> +500 kcal über Ziel) werden separat als Binge/Cheat-Risiko markiert.',
    },
  };
}

/**
 * Builds phase-scoped formula breakdowns for the AnalyticsTab (i) inspectors so inspecting
 * historical phases (e.g. Cut 2025 / Cut 2026) always shows that phase's real numbers.
 */
export function buildPhaseInspectorFormulas(
  points: DailyComputedPoint[],
  phase: Phase | null,
  windowDays: 14 | 28
): {
  trend: FormulaBreakdown;
  tdee: FormulaBreakdown;
  balance: FormulaBreakdown;
  neat: FormulaBreakdown;
} {
  const label = phase?.name ?? 'Ausgewählter Zeitraum';
  const span =
    points.length > 0
      ? `${formatDateDe(points[0].date)} – ${formatDateDe(points[points.length - 1].date)}`
      : '—';

  const withTrend = points.filter((p) => p.trend_kg !== null);
  const startT = withTrend[0]?.trend_kg ?? null;
  const endT = withTrend[withTrend.length - 1]?.trend_kg ?? null;
  const deltaKg = startT !== null && endT !== null ? round2(endT - startT) : null;
  const weightCount = points.filter((p) => p.weight_kg !== null).length;

  const calPoints = points.filter((p) => p.calories !== null);
  const avgCal =
    calPoints.length > 0
      ? Math.round(calPoints.reduce((s, p) => s + (p.calories ?? 0), 0) / calPoints.length)
      : null;

  const tdeeKey = windowDays === 28 ? 'tdee_28d' : 'tdee_14d';
  const tdeePoints = points.filter((p) => p[tdeeKey] !== null);
  const avgTdee =
    tdeePoints.length > 0
      ? Math.round(tdeePoints.reduce((s, p) => s + (p[tdeeKey] ?? 0), 0) / tdeePoints.length)
      : null;

  const balPoints = points.filter((p) => p.energy_balance_14d !== null);
  const avgBal =
    balPoints.length > 0
      ? Math.round(balPoints.reduce((s, p) => s + (p.energy_balance_14d ?? 0), 0) / balPoints.length)
      : null;

  const neatPoints = points.filter((p) => p.neat_steps !== null);
  const avgNeat =
    neatPoints.length > 0
      ? Math.round(neatPoints.reduce((s, p) => s + (p.neat_steps ?? 0), 0) / neatPoints.length)
      : null;
  const bikeDays = neatPoints.filter((p) => (p.commute_bike_min ?? 0) > 0).length;

  return {
    trend: {
      title: `EWMA Trendgewicht (${label})`,
      summary:
        startT !== null && endT !== null && deltaKg !== null
          ? `${formatNum(startT, 1)} → ${formatNum(endT, 1)} kg (${formatSigned(deltaKg, 1, ' kg')})`
          : 'Keine Trenddaten im Zeitraum.',
      formula: 'Trend(t) = 0,85 × Trend(t−1) + 0,15 × Waage(t)',
      steps: [
        `Zeitraum: ${span} (${points.length} Kalendertage)`,
        `Erfasste Wiegetage: ${weightCount}`,
        startT !== null && endT !== null && deltaKg !== null
          ? `Trend-Delta: ${formatNum(startT, 2)} kg → ${formatNum(endT, 2)} kg (${formatSigned(deltaKg, 2, ' kg')})`
          : 'Zu wenige Wiegedaten für ein Delta.',
      ],
    },
    tdee: {
      title: `Echter TDEE vs. Zufuhr (${label})`,
      summary:
        avgTdee !== null
          ? `Ø TDEE (${windowDays}T-Fenster): ${avgTdee} kcal · Ø Zufuhr: ${avgCal ?? '—'} kcal`
          : 'Noch zu wenige überlappende Daten für TDEE.',
      formula: `TDEE(${windowDays}T) = Ø Zufuhr − Physikalische Bilanz`,
      steps: [
        `Zeitraum: ${span}`,
        `Ø Kalorienzufuhr (${calPoints.length} Tage): ${avgCal !== null ? `${avgCal} kcal/Tag` : '—'}`,
        `Ø Abgeleiteter TDEE (${tdeePoints.length} Datenpunkte): ${avgTdee !== null ? `${avgTdee} kcal/Tag` : '—'}`,
      ],
    },
    balance: {
      title: `Physikalische Bilanz (${label})`,
      summary:
        avgBal !== null
          ? `Ø Bilanz (14T-Fenster): ${formatSigned(avgBal, 0, ' kcal/Tag')}`
          : 'Noch keine 14T-Bilanzpunkte im Zeitraum.',
      formula: 'Bilanz(14T) = (Δ Trendgewicht × 7.700 kcal/kg) / 14 Tage',
      steps: [
        `Zeitraum: ${span}`,
        `Ausgewertete 14T-Fenster: ${balPoints.length}`,
        avgBal !== null
          ? `Mittlere Energiebilanz: ${formatSigned(avgBal, 0, ' kcal/Tag')} (${avgBal <= 0 ? 'Defizit' : 'Überschuss'})`
          : 'Mindestens 14 Tage Verlauf erforderlich.',
      ],
    },
    neat: {
      title: `Schritte & Alltags-NEAT (${label})`,
      summary:
        avgNeat !== null
          ? `Ø ${avgNeat.toLocaleString('de-DE')} NEAT-Schritte/Tag (${neatPoints.length} Tage)`
          : 'Keine Schrittdaten in diesem Zeitraum.',
      formula: `NEAT-Schritte = Schritte + (Alltagsrad in min × ${APP_CONFIG.commuteBikeStepsPerMin})`,
      steps: [
        `Zeitraum: ${span}`,
        `Tage mit NEAT-Daten: ${neatPoints.length}${bikeDays > 0 ? ` (davon ${bikeDays}× mit Alltagsrad-Umrechnung)` : ''}`,
        `Alltagsradeln (~4 METs) wird automatisch mit ${APP_CONFIG.commuteBikeStepsPerMin} Schritten/min als NEAT gezählt und erzeugt 0 AU Trainingsload.`,
      ],
    },
  };
}

export interface NeatImpactSummary {
  sampleCount: number;
  medianSteps: number;
  highStepsAvg: number;
  lowStepsAvg: number;
  highTdeeAvg: number | null;
  lowTdeeAvg: number | null;
  highCalAvg: number | null;
  lowCalAvg: number | null;
  tdeeDeltaKcal: number | null;
  highBalanceAvg: number | null;
  lowBalanceAvg: number | null;
  highWeeklyGrams: number | null;
  lowWeeklyGrams: number | null;
  pearsonTdee: number | null;
  pearsonDeficit: number | null;
  breakdown: FormulaBreakdown;
}

function pearsonCorrelation(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 8 || ys.length !== n) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const vx = xs[i] - mx;
    const vy = ys[i] - my;
    num += vx * vy;
    dx += vx * vx;
    dy += vy * vy;
  }
  const denom = Math.sqrt(dx * dy);
  if (denom < 1e-6) return null;
  return round2(num / denom);
}

/**
 * Quantifies the real-world relationship between rolling 7d NEAT steps and TDEE / fat-loss rate
 * using a transparent median split (High-NEAT vs. Low-NEAT days) and Pearson correlation.
 */
export function computeNeatImpact(
  points: DailyComputedPoint[],
  phase: Phase | null,
  windowDays: 14 | 28
): NeatImpactSummary | null {
  const tdeeKey = windowDays === 28 ? 'tdee_28d' : 'tdee_14d';
  const valid = points.filter(
    (p) => p.neat_steps_7d !== null && (p[tdeeKey] !== null || p.energy_balance_14d !== null)
  );
  if (valid.length < 10) return null;

  const sortedSteps = [...valid].map((p) => p.neat_steps_7d!).sort((a, b) => a - b);
  const medianRaw = sortedSteps[Math.floor(sortedSteps.length / 2)];
  const medianSteps = Math.round(medianRaw / 100) * 100;

  const high = valid.filter((p) => p.neat_steps_7d! >= medianRaw);
  const low = valid.filter((p) => p.neat_steps_7d! < medianRaw);
  if (high.length < 3 || low.length < 3) return null;

  const avg = (arr: number[]) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null);

  const highStepsAvg = avg(high.map((p) => p.neat_steps_7d!)) ?? 0;
  const lowStepsAvg = avg(low.map((p) => p.neat_steps_7d!)) ?? 0;

  const highTdeeAvg = avg(high.map((p) => p[tdeeKey]).filter((v): v is number => v !== null));
  const lowTdeeAvg = avg(low.map((p) => p[tdeeKey]).filter((v): v is number => v !== null));
  const highCalAvg = avg(high.map((p) => p.avg_calories_14d ?? p.calories).filter((v): v is number => v !== null));
  const lowCalAvg = avg(low.map((p) => p.avg_calories_14d ?? p.calories).filter((v): v is number => v !== null));
  const tdeeDeltaKcal =
    highTdeeAvg !== null && lowTdeeAvg !== null ? highTdeeAvg - lowTdeeAvg : null;

  const highBalanceAvg = avg(high.map((p) => p.energy_balance_14d).filter((v): v is number => v !== null));
  const lowBalanceAvg = avg(low.map((p) => p.energy_balance_14d).filter((v): v is number => v !== null));
  const toWeeklyGrams = (bal: number | null) =>
    bal !== null ? Math.round((bal * 7 * 1000) / APP_CONFIG.kcalPerKg) : null;
  const highWeeklyGrams = toWeeklyGrams(highBalanceAvg);
  const lowWeeklyGrams = toWeeklyGrams(lowBalanceAvg);

  const tdeePairs = valid.filter((p) => p[tdeeKey] !== null);
  const pearsonTdee = pearsonCorrelation(
    tdeePairs.map((p) => p.neat_steps_7d!),
    tdeePairs.map((p) => p[tdeeKey]!)
  );

  const balPairs = valid.filter((p) => p.energy_balance_14d !== null);
  // Negate balance so positive r = more steps -> stronger deficit / faster weight loss
  const pearsonDeficit = pearsonCorrelation(
    balPairs.map((p) => p.neat_steps_7d!),
    balPairs.map((p) => -(p.energy_balance_14d!))
  );

  const label = phase?.name ?? 'Ausgewählter Zeitraum';
  const steps: string[] = [
    `Datenbasis: ${valid.length} Tage mit 7T-Ø NEAT und TDEE/Bilanz (Median-Schwelle: ${medianSteps.toLocaleString('de-DE')} Schritte)`,
    `Aktivere Hälfte (Ø ${highStepsAvg.toLocaleString('de-DE')} Schritte/T): ${
      highTdeeAvg !== null ? `Ø TDEE ${highTdeeAvg} kcal` : ''
    }${highCalAvg !== null ? ` · Ø Zufuhr ${highCalAvg} kcal` : ''}${
      highWeeklyGrams !== null ? ` · Tempo ${formatSigned(highWeeklyGrams, 0, ' g/W')}` : ''
    }`,
    `Ruhigere Hälfte (Ø ${lowStepsAvg.toLocaleString('de-DE')} Schritte/T): ${
      lowTdeeAvg !== null ? `Ø TDEE ${lowTdeeAvg} kcal` : ''
    }${lowCalAvg !== null ? ` · Ø Zufuhr ${lowCalAvg} kcal` : ''}${
      lowWeeklyGrams !== null ? ` · Tempo ${formatSigned(lowWeeklyGrams, 0, ' g/W')}` : ''
    }`,
  ];

  if (pearsonTdee !== null) {
    steps.push(`Korrelation NEAT ↔ TDEE: r = ${formatSigned(pearsonTdee, 2)} (1,0 = perfekter Gleichlauf)`);
  }
  if (pearsonDeficit !== null) {
    steps.push(`Korrelation NEAT ↔ Defizit: r = ${formatSigned(pearsonDeficit, 2)}`);
  }

  return {
    sampleCount: valid.length,
    medianSteps,
    highStepsAvg,
    lowStepsAvg,
    highTdeeAvg,
    lowTdeeAvg,
    highCalAvg,
    lowCalAvg,
    tdeeDeltaKcal,
    highBalanceAvg,
    lowBalanceAvg,
    highWeeklyGrams,
    lowWeeklyGrams,
    pearsonTdee,
    pearsonDeficit,
    breakdown: {
      title: `NEAT-Einfluss auf Verbrauch & Abnahme (${label})`,
      summary:
        tdeeDeltaKcal !== null
          ? `Aktivere Phasen (≥ ${medianSteps.toLocaleString('de-DE')} Schr.): ${formatSigned(tdeeDeltaKcal, 0, ' kcal/Tag')} TDEE-Unterschied`
          : `Vergleich von ${valid.length} Tagen nach 7T-Ø NEAT-Schritten.`,
      formula: 'Median-Split der 7T-Ø NEAT-Schritte vs. abgeleitetem TDEE & 14T-Energiebilanz (inkl. Pearson r)',
      steps,
      caveat:
        'Korrelation zeigt den realen Zusammenhang in deinen eigenen Daten; im tiefen Cut kann der TDEE zusätzlich durch geringeres Körpergewicht und metabolische Anpassung sinken.',
    },
  };
}

export interface SportImpactSummary {
  sampleCount: number;
  medianLoad7d: number;
  highLoadAvg: number;
  lowLoadAvg: number;
  highTdeeAvg: number | null;
  lowTdeeAvg: number | null;
  highCalAvg: number | null;
  lowCalAvg: number | null;
  tdeeDeltaKcal: number | null;
  highWeeklyGrams: number | null;
  lowWeeklyGrams: number | null;
  pearsonTdee: number | null;
  pearsonDeficit: number | null;
  breakdown: FormulaBreakdown;
}

/**
 * Quantifies the real-world impact of structured Sport / EAT (rolling 7d sRPE load in AU —
 * including cycling, swimming, gym, running, physio) on derived TDEE and fat-loss rate.
 */
export function computeSportImpact(
  points: DailyComputedPoint[],
  phase: Phase | null,
  windowDays: 14 | 28
): SportImpactSummary | null {
  const tdeeKey = windowDays === 28 ? 'tdee_28d' : 'tdee_14d';
  const hasAnyWorkouts = points.some((p) => p.workout_count > 0);
  if (!hasAnyWorkouts) return null;

  const valid = points.filter((p) => p[tdeeKey] !== null || p.energy_balance_14d !== null);
  if (valid.length < 10) return null;

  const sortedLoad = [...valid].map((p) => p.srpe_load_7d).sort((a, b) => a - b);
  const medianRaw = sortedLoad[Math.floor(sortedLoad.length / 2)];
  const medianLoad7d = Math.round(medianRaw / 50) * 50;

  const high = valid.filter((p) => p.srpe_load_7d >= medianRaw);
  const low = valid.filter((p) => p.srpe_load_7d < medianRaw);
  if (high.length < 3 || low.length < 3) return null;

  const avg = (arr: number[]) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null);

  const highLoadAvg = avg(high.map((p) => p.srpe_load_7d)) ?? 0;
  const lowLoadAvg = avg(low.map((p) => p.srpe_load_7d)) ?? 0;

  const highTdeeAvg = avg(high.map((p) => p[tdeeKey]).filter((v): v is number => v !== null));
  const lowTdeeAvg = avg(low.map((p) => p[tdeeKey]).filter((v): v is number => v !== null));
  const highCalAvg = avg(high.map((p) => p.avg_calories_14d ?? p.calories).filter((v): v is number => v !== null));
  const lowCalAvg = avg(low.map((p) => p.avg_calories_14d ?? p.calories).filter((v): v is number => v !== null));
  const tdeeDeltaKcal =
    highTdeeAvg !== null && lowTdeeAvg !== null ? highTdeeAvg - lowTdeeAvg : null;

  const highBalanceAvg = avg(high.map((p) => p.energy_balance_14d).filter((v): v is number => v !== null));
  const lowBalanceAvg = avg(low.map((p) => p.energy_balance_14d).filter((v): v is number => v !== null));
  const toWeeklyGrams = (bal: number | null) =>
    bal !== null ? Math.round((bal * 7 * 1000) / APP_CONFIG.kcalPerKg) : null;
  const highWeeklyGrams = toWeeklyGrams(highBalanceAvg);
  const lowWeeklyGrams = toWeeklyGrams(lowBalanceAvg);

  const tdeePairs = valid.filter((p) => p[tdeeKey] !== null);
  const pearsonTdee = pearsonCorrelation(
    tdeePairs.map((p) => p.srpe_load_7d),
    tdeePairs.map((p) => p[tdeeKey]!)
  );

  const balPairs = valid.filter((p) => p.energy_balance_14d !== null);
  const pearsonDeficit = pearsonCorrelation(
    balPairs.map((p) => p.srpe_load_7d),
    balPairs.map((p) => -(p.energy_balance_14d!))
  );

  const label = phase?.name ?? 'Ausgewählter Zeitraum';
  const steps: string[] = [
    `Datenbasis: ${valid.length} Tage mit 7T-Trainingsload (AU) und TDEE/Bilanz (Median-Schwelle: ${medianLoad7d.toLocaleString('de-DE')} AU/Woche)`,
    `Trainingsreichere Wochen (Ø ${highLoadAvg.toLocaleString('de-DE')} AU): ${
      highTdeeAvg !== null ? `Ø TDEE ${highTdeeAvg} kcal` : ''
    }${highCalAvg !== null ? ` · Ø Zufuhr ${highCalAvg} kcal` : ''}${
      highWeeklyGrams !== null ? ` · Tempo ${formatSigned(highWeeklyGrams, 0, ' g/W')}` : ''
    }`,
    `Ruhigere Wochen (Ø ${lowLoadAvg.toLocaleString('de-DE')} AU): ${
      lowTdeeAvg !== null ? `Ø TDEE ${lowTdeeAvg} kcal` : ''
    }${lowCalAvg !== null ? ` · Ø Zufuhr ${lowCalAvg} kcal` : ''}${
      lowWeeklyGrams !== null ? ` · Tempo ${formatSigned(lowWeeklyGrams, 0, ' g/W')}` : ''
    }`,
  ];

  if (pearsonTdee !== null) {
    steps.push(`Korrelation Sport-Load ↔ TDEE: r = ${formatSigned(pearsonTdee, 2)}`);
  }
  if (pearsonDeficit !== null) {
    steps.push(`Korrelation Sport-Load ↔ Defizit: r = ${formatSigned(pearsonDeficit, 2)}`);
  }

  return {
    sampleCount: valid.length,
    medianLoad7d,
    highLoadAvg,
    lowLoadAvg,
    highTdeeAvg,
    lowTdeeAvg,
    highCalAvg,
    lowCalAvg,
    tdeeDeltaKcal,
    highWeeklyGrams,
    lowWeeklyGrams,
    pearsonTdee,
    pearsonDeficit,
    breakdown: {
      title: `Sport-Einfluss (EAT) auf Verbrauch & Abnahme (${label})`,
      summary:
        tdeeDeltaKcal !== null
          ? `Wochen ≥ ${medianLoad7d.toLocaleString('de-DE')} AU: ${formatSigned(tdeeDeltaKcal, 0, ' kcal/Tag')} TDEE-Unterschied`
          : `Vergleich von ${valid.length} Tagen nach 7T-Trainingsload (sRPE AU).`,
      formula: '7T-Trainingsload = Σ (Dauer in min × RPE 1–10) inkl. Rad, Schwimmen, Gym, Laufen · Median-Split vs. TDEE & Bilanz',
      steps,
      caveat:
        'Erfasst gezielt strukturierten Sport (EAT) – auch lange Radtouren oder Schwimmeinheiten, die im Schrittzähler (NEAT) untergehen würden.',
    },
  };
}
