export type PhaseMode = 'cut' | 'gain';
export type GoalStrategy = 'date_target' | 'calorie_target';

export type WorkoutType =
  | 'gym'
  | 'run'
  | 'walk'
  | 'walk_indoor'
  | 'bicycle'
  | 'swim'
  | 'physio'
  | 'motorcycle'
  | 'other';

export type CardioZone = 'Z1' | 'Z2' | 'Z3' | 'Z4' | 'Z5';

export const WORKOUT_META: Record<
  WorkoutType,
  { emoji: string; label: string; shortLabel: string; supportsZone: boolean; defaultDuration: number; defaultRpe: number }
> = {
  gym: { emoji: '🏋️', label: 'Gym', shortLabel: 'Gym', supportsZone: false, defaultDuration: 60, defaultRpe: 7 },
  run: { emoji: '🏃', label: 'Laufen', shortLabel: 'Laufen', supportsZone: true, defaultDuration: 45, defaultRpe: 6 },
  walk: { emoji: '🚶', label: 'Walk / Hike', shortLabel: 'Walk', supportsZone: true, defaultDuration: 45, defaultRpe: 3 },
  walk_indoor: { emoji: '👟', label: 'Laufband', shortLabel: 'Indoor', supportsZone: true, defaultDuration: 30, defaultRpe: 2 },
  bicycle: { emoji: '🚴', label: 'Radfahren', shortLabel: 'Rad', supportsZone: true, defaultDuration: 60, defaultRpe: 5 },
  swim: { emoji: '🏊', label: 'Schwimmen', shortLabel: 'Schwimm', supportsZone: true, defaultDuration: 45, defaultRpe: 6 },
  physio: { emoji: '🩺', label: 'Physio', shortLabel: 'Physio', supportsZone: false, defaultDuration: 45, defaultRpe: 3 },
  motorcycle: { emoji: '🏍️', label: 'Motorrad', shortLabel: 'Motorrad', supportsZone: false, defaultDuration: 90, defaultRpe: 4 },
  other: { emoji: '⚡', label: 'Sonstiges', shortLabel: 'Sonst.', supportsZone: true, defaultDuration: 45, defaultRpe: 5 },
};

export const CARDIO_ZONES: CardioZone[] = ['Z1', 'Z2', 'Z3', 'Z4', 'Z5'];

export interface DailyLog {
  /** Primary key: YYYY-MM-DD */
  date: string;
  weight_kg: number | null;
  calories: number | null;
  calories_estimated: boolean;
  waist_cm: number | null;
  /** Optional raw steps from watch/phone */
  steps?: number | null;
  /** Optional everyday commute cycling in minutes (converted to NEAT steps, 0 AU training load) */
  commute_bike_min?: number | null;
  /** Optional explicit rest-day marker (0 AU load) */
  rest_day?: boolean;
  note: string | null;
  updated_at: string;
}

export interface Workout {
  id: string;
  /** Foreign key -> daily_logs.date (YYYY-MM-DD) */
  date: string;
  type: WorkoutType;
  duration_min: number;
  rpe: number; // 1-10
  zone: CardioZone | null;
  updated_at: string;
}

export interface Phase {
  id: string;
  name: string;
  mode: PhaseMode;
  start_date: string; // YYYY-MM-DD
  end_date: string | null; // null = currently active (open-ended)
  /** Cut: negative %/week (e.g. -0.5); Gain: positive g/week (e.g. 100) */
  target_rate_value: number;
  target_rate_unit: 'pct_per_week' | 'g_per_week';
  goal_strategy?: GoalStrategy;
  target_calories: number | null;
  initial_tdee_kcal?: number | null;
  target_weight_kg?: number | null;
  target_date?: string | null; // YYYY-MM-DD
  updated_at: string;
}

export interface GoalPlan {
  startWeightKg: number;
  currentTrendKg: number;
  targetWeightKg: number;
  targetDate: string | null;
  remainingKg: number; // negative = still to lose, positive = still to gain
  progressPct: number; // 0..100
  daysRemaining: number | null;
  requiredDailyBalanceKcal: number | null; // negative = required deficit/day
  requiredWeeklyGrams: number | null;
  recommendedDailyCalories: number | null; // TDEE + requiredDailyBalanceKcal
  estimatedDate: string | null;
  daysAheadOrBehind: number | null; // positive = ahead of schedule, negative = behind
  paceStatus: 'on_schedule' | 'behind' | 'wrong_direction' | 'pending_curve' | 'reached';
  breakdown: FormulaBreakdown;
}

export interface FormulaBreakdown {
  title: string;
  summary: string;
  formula: string;
  steps: string[];
  caveat?: string;
}

export interface DailyComputedPoint {
  date: string;
  weight_kg: number | null;
  trend_kg: number | null;
  calories: number | null;
  calories_estimated: boolean;
  waist_cm: number | null;
  steps: number | null;
  commute_bike_min: number | null;
  /** Effective NEAT steps: raw steps + commute_bike_min * 110 */
  neat_steps: number | null;
  /** Rolling 7-day average NEAT steps */
  neat_steps_7d: number | null;
  rest_day: boolean;
  note: string | null;
  srpe_load: number;
  /** Rolling 7-day total sRPE training load (AU) */
  srpe_load_7d: number;
  workout_count: number;
  /** Rolling 14-day physical energy balance (negative = deficit, positive = surplus) */
  energy_balance_14d: number | null;
  /** Rolling 14-day derived TDEE */
  tdee_14d: number | null;
  /** Rolling 28-day derived TDEE */
  tdee_28d: number | null;
  /** Rolling 14-day average intake */
  avg_calories_14d: number | null;
}

export type PlateauStatusLevel = 'on_track' | 'too_fast' | 'slow_or_plateau' | 'recomp_hint' | 'insufficient_data';

export interface PlateauAssessment {
  level: PlateauStatusLevel;
  headline: string;
  detail: string;
  waistDeltaCm: number | null;
  breakdown: FormulaBreakdown;
}

export interface AnalyticsSummary {
  latestDate: string | null;
  latestWeightKg: number | null;
  latestTrendKg: number | null;
  latestWaistCm: number | null;
  windowDays: 14 | 28;
  /** Weekly trend delta in grams (negative = loss, positive = gain) */
  weeklyRateGrams: number | null;
  /** Weekly trend delta in % of body weight */
  weeklyRatePct: number | null;
  /** Physical energy balance in kcal/day (negative = deficit, positive = surplus) */
  physicalBalanceKcal: number | null;
  /** Derived TDEE in kcal/day */
  tdeeKcal: number | null;
  /** Average tracked calories in window */
  avgCaloriesKcal: number | null;
  /** Tracking coverage in window */
  trackedCaloriesDays: number;
  estimatedCaloriesDays: number;
  trackedWeightDays: number;
  windowCalendarDays: number;
  /** Days elapsed in the currently active phase (1-indexed, e.g. day 8 of Cut) */
  phaseDayCount: number;
  /** True when showing early provisional ramp-up metrics (days 7..windowDays-1 of a fresh phase) */
  isProvisionalWindow: boolean;
  /** Actual calendar span used for current rate/balance/TDEE (e.g. 8 during ramp-up, or 14/28) */
  effectiveWindowDays: number;
  /** Average calories tracked so far inside the active phase */
  phaseAvgCaloriesKcal: number | null;
  /** Diet compliance over last 14 days against effective target calories */
  effectiveTargetCalories: number | null;
  complianceRatePct: number | null;
  complianceDaysInTarget: number;
  complianceEvaluatedDays: number;
  /** Weekly sRPE training load (last 7 days vs prior 7 days) */
  weeklyLoadCurrent: number;
  weeklyLoadPrevious: number;
  /** Rolling 14-day NEAT steps average (raw steps + commute bike equivalent) */
  avgNeatSteps14d: number | null;
  trackedNeatDays14d: number;
  /** Plateau / progress checker */
  plateau: PlateauAssessment;
  /** Optional goal plan (target weight + target date projection) */
  goalPlan: GoalPlan | null;
  /** Live transparent formula breakdowns for the (i) inspector */
  formulas: {
    trend: FormulaBreakdown;
    rate: FormulaBreakdown;
    balance: FormulaBreakdown;
    tdee: FormulaBreakdown;
    load: FormulaBreakdown;
    compliance: FormulaBreakdown;
  };
  series: DailyComputedPoint[];
}
