import Dexie, { type Table } from 'dexie';
import type { DailyLog, GoalStrategy, Phase, PhaseMode, Workout } from '../types/models';
import { addDays, todayIso } from '../lib/dates';
import { APP_CONFIG } from '../config/app';

class EmberDatabase extends Dexie {
  daily_logs!: Table<DailyLog, string>;
  workouts!: Table<Workout, string>;
  phases!: Table<Phase, string>;

  constructor() {
    super('EmberFitnessDB');
    this.version(1).stores({
      daily_logs: 'date, updated_at',
      workouts: 'id, date, type, updated_at',
      phases: 'id, start_date, end_date, mode',
    });
  }
}

export const db = new EmberDatabase();

export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Ensures there is always at least one active open-ended phase (end_date === null).
 */
export async function ensureActivePhase(): Promise<Phase> {
  const allPhases = await db.phases.orderBy('start_date').toArray();
  const active = allPhases.find((p) => p.end_date === null);
  if (active) return active;

  const firstLog = await db.daily_logs.orderBy('date').first();
  const startDate = firstLog?.date ?? todayIso();

  const initial: Phase = {
    id: createId(),
    name: 'Aktuelle Phase',
    mode: 'cut',
    start_date: startDate,
    end_date: null,
    target_rate_value: APP_CONFIG.defaultCutTargetPctPerWeek,
    target_rate_unit: 'pct_per_week',
    target_calories: 2300,
    target_weight_kg: null,
    target_date: null,
    updated_at: new Date().toISOString(),
  };
  await db.phases.put(initial);
  return initial;
}

export async function upsertDailyLog(
  date: string,
  patch: Partial<Omit<DailyLog, 'date' | 'updated_at'>>
): Promise<DailyLog> {
  const existing = await db.daily_logs.get(date);
  const next: DailyLog = {
    date,
    weight_kg: existing?.weight_kg ?? null,
    calories: existing?.calories ?? null,
    calories_estimated: existing?.calories_estimated ?? false,
    waist_cm: existing?.waist_cm ?? null,
    steps: existing?.steps ?? null,
    commute_bike_min: existing?.commute_bike_min ?? null,
    rest_day: existing?.rest_day ?? false,
    note: existing?.note ?? null,
    ...patch,
    updated_at: new Date().toISOString(),
  };
  const isCompletelyEmpty =
    next.weight_kg === null &&
    next.calories === null &&
    next.waist_cm === null &&
    (next.steps ?? null) === null &&
    (next.commute_bike_min ?? null) === null &&
    !next.rest_day &&
    (next.note === null || next.note.trim() === '');

  if (isCompletelyEmpty) {
    const workoutCount = await db.workouts.where('date').equals(date).count();
    if (workoutCount === 0) {
      await db.daily_logs.delete(date);
      return next;
    }
  }

  await db.daily_logs.put(next);
  return next;
}

export async function deleteDailyLog(date: string): Promise<void> {
  await db.transaction('rw', db.daily_logs, db.workouts, async () => {
    await db.daily_logs.delete(date);
    await db.workouts.where('date').equals(date).delete();
  });
}

export async function addWorkout(workout: Omit<Workout, 'id' | 'updated_at'>): Promise<Workout> {
  const item: Workout = {
    ...workout,
    id: createId(),
    updated_at: new Date().toISOString(),
  };
  await db.transaction('rw', db.workouts, db.daily_logs, async () => {
    await db.workouts.put(item);
    const existingLog = await db.daily_logs.get(workout.date);
    if (existingLog?.rest_day) {
      await db.daily_logs.put({
        ...existingLog,
        rest_day: false,
        updated_at: new Date().toISOString(),
      });
    }
  });
  return item;
}

export async function deleteWorkout(id: string): Promise<void> {
  await db.workouts.delete(id);
}

/**
 * Closes the currently active phase and starts a new open-ended phase.
 */
export async function startNewPhase(input: {
  name: string;
  mode: PhaseMode;
  start_date?: string;
  goal_strategy?: GoalStrategy;
  target_rate_value?: number;
  target_calories?: number | null;
  initial_tdee_kcal?: number | null;
  target_weight_kg?: number | null;
  target_date?: string | null;
}): Promise<Phase> {
  const startDate = input.start_date ?? todayIso();
  const now = new Date().toISOString();

  return db.transaction('rw', db.phases, async () => {
    const activePhases = (await db.phases.toArray()).filter((p) => p.end_date === null);
    for (const prev of activePhases) {
      const closedEnd = prev.start_date < startDate ? addDays(startDate, -1) : startDate;
      await db.phases.put({
        ...prev,
        end_date: closedEnd,
        updated_at: now,
      });
    }

    const isCut = input.mode === 'cut';
    const nextPhase: Phase = {
      id: createId(),
      name: input.name.trim() || (isCut ? 'Cut' : 'Maingaining'),
      mode: input.mode,
      start_date: startDate,
      end_date: null,
      target_rate_value:
        input.target_rate_value ??
        (isCut ? APP_CONFIG.defaultCutTargetPctPerWeek : APP_CONFIG.defaultGainTargetGramsPerWeek),
      target_rate_unit: isCut ? 'pct_per_week' : 'g_per_week',
      goal_strategy: input.goal_strategy ?? (input.target_date ? 'date_target' : 'calorie_target'),
      target_calories: input.target_calories ?? null,
      initial_tdee_kcal: input.initial_tdee_kcal ?? null,
      target_weight_kg: input.target_weight_kg ?? null,
      target_date: input.target_date ?? null,
      updated_at: now,
    };

    await db.phases.put(nextPhase);
    return nextPhase;
  });
}

export async function updatePhase(phase: Phase): Promise<void> {
  await db.phases.put({
    ...phase,
    updated_at: new Date().toISOString(),
  });
}

export async function deletePhase(id: string): Promise<void> {
  await db.transaction('rw', db.phases, async () => {
    const target = await db.phases.get(id);
    await db.phases.delete(id);
    if (target?.end_date === null) {
      const remaining = await db.phases.orderBy('start_date').toArray();
      const hasActive = remaining.some((p) => p.end_date === null);
      if (!hasActive && remaining.length > 0) {
        const latest = remaining[remaining.length - 1];
        await db.phases.put({
          ...latest,
          end_date: null,
          updated_at: new Date().toISOString(),
        });
      }
    }
  });
}

export async function bulkImportData(
  logs: DailyLog[],
  workouts: Workout[],
  options: { overwriteExisting?: boolean } = {}
): Promise<{ logsImported: number; workoutsImported: number }> {
  const { overwriteExisting = true } = options;

  return db.transaction('rw', db.daily_logs, db.workouts, async () => {
    let logsImported = 0;
    let workoutsImported = 0;

    if (overwriteExisting) {
      await db.daily_logs.bulkPut(logs);
      logsImported = logs.length;

      const importedDates = Array.from(new Set(logs.map((l) => l.date)));
      if (importedDates.length > 0) {
        await db.workouts.where('date').anyOf(importedDates).delete();
      }
      if (workouts.length > 0) {
        await db.workouts.bulkPut(workouts);
        workoutsImported = workouts.length;
      }
    } else {
      const existingDates = new Set(await db.daily_logs.toCollection().primaryKeys());
      const newLogs = logs.filter((l) => !existingDates.has(l.date));
      if (newLogs.length > 0) {
        await db.daily_logs.bulkPut(newLogs);
        logsImported = newLogs.length;
      }
      const newDateSet = new Set(newLogs.map((l) => l.date));
      const newWorkouts = workouts.filter((w) => newDateSet.has(w.date));
      if (newWorkouts.length > 0) {
        await db.workouts.bulkPut(newWorkouts);
        workoutsImported = newWorkouts.length;
      }
    }

    return { logsImported, workoutsImported };
  });
}
