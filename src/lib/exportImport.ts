import type { DailyLog, Phase, Workout } from '../types/models';
import { db } from '../db/database';
import { todayIso } from './dates';

export interface EmberBackupPayload {
  app: 'ember';
  schema_version: 1;
  exported_at: string;
  daily_logs: DailyLog[];
  workouts: Workout[];
  phases: Phase[];
}

export async function exportBackupJson(): Promise<string> {
  const [daily_logs, workouts, phases] = await Promise.all([
    db.daily_logs.orderBy('date').toArray(),
    db.workouts.orderBy('date').toArray(),
    db.phases.orderBy('start_date').toArray(),
  ]);

  const payload: EmberBackupPayload = {
    app: 'ember',
    schema_version: 1,
    exported_at: new Date().toISOString(),
    daily_logs,
    workouts,
    phases,
  };

  return JSON.stringify(payload, null, 2);
}

export async function importBackupJson(
  jsonText: string,
  mode: 'replace' | 'merge' = 'replace'
): Promise<{
  logs: number;
  workouts: number;
  phases: number;
}> {
  const parsed = JSON.parse(jsonText) as Partial<EmberBackupPayload>;
  if (!parsed || !Array.isArray(parsed.daily_logs)) {
    throw new Error('Ungültiges Backup-Format (daily_logs fehlt).');
  }

  const logs = parsed.daily_logs;
  const workouts = Array.isArray(parsed.workouts) ? parsed.workouts : [];
  const phases = Array.isArray(parsed.phases) ? parsed.phases : [];

  await db.transaction('rw', db.daily_logs, db.workouts, db.phases, async () => {
    if (mode === 'replace') {
      await db.daily_logs.clear();
      await db.workouts.clear();
      await db.phases.clear();
      if (logs.length) await db.daily_logs.bulkPut(logs);
      if (workouts.length) await db.workouts.bulkPut(workouts);
      if (phases.length) await db.phases.bulkPut(phases);
      return;
    }

    // Merge mode: preserve existing data and add/update incoming entries
    if (logs.length) await db.daily_logs.bulkPut(logs);
    if (workouts.length) await db.workouts.bulkPut(workouts);

    if (phases.length) {
      const existingPhases = await db.phases.toArray();
      const maxImportedLogDate =
        logs.length > 0 ? [...logs].sort((a, b) => a.date.localeCompare(b.date))[logs.length - 1].date : null;

      // Combine existing + incoming, ensuring only the newest open-ended phase stays active (end_date === null)
      const combinedMap = new Map<string, Phase>();
      for (const p of existingPhases) combinedMap.set(p.id, p);
      for (const p of phases) combinedMap.set(p.id, { ...p });

      const combined = Array.from(combinedMap.values()).sort((a, b) => a.start_date.localeCompare(b.start_date));
      const openPhases = combined.filter((p) => p.end_date === null);

      if (openPhases.length > 1) {
        // Keep only the latest open phase active; close older ones cleanly
        for (let i = 0; i < openPhases.length - 1; i++) {
          const older = openPhases[i];
          const nextPhase = openPhases[i + 1];
          const fromImport = phases.some((ip) => ip.id === older.id);
          // If this older open phase came from the import, cap at its last log date (or day before next phase)
          const fallbackEnd =
            fromImport && maxImportedLogDate && maxImportedLogDate < nextPhase.start_date
              ? maxImportedLogDate
              : nextPhase.start_date;
          older.end_date = fallbackEnd;
        }
      }

      await db.phases.bulkPut(combined);
    }
  });

  return { logs: logs.length, workouts: workouts.length, phases: phases.length };
}

function csvEscape(val: unknown): string {
  if (val === null || val === undefined) return '';
  const str = String(val);
  if (/[",\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportDailyCsv(): Promise<string> {
  const [logs, workouts] = await Promise.all([
    db.daily_logs.orderBy('date').toArray(),
    db.workouts.toArray(),
  ]);

  const byDate = new Map<string, Workout[]>();
  for (const w of workouts) {
    const arr = byDate.get(w.date) ?? [];
    arr.push(w);
    byDate.set(w.date, arr);
  }

  const header = [
    'date',
    'weight_kg',
    'calories',
    'calories_estimated',
    'waist_cm',
    'workouts_summary',
    'srpe_load',
    'note',
  ];

  const rows = logs.map((l) => {
    const ws = byDate.get(l.date) ?? [];
    const summary = ws
      .map((w) => `${w.type}${w.zone ? `(${w.zone})` : ''}:${w.duration_min}m@RPE${w.rpe}`)
      .join(' | ');
    const load = ws.reduce((sum, w) => sum + w.duration_min * w.rpe, 0);

    return [
      l.date,
      l.weight_kg ?? '',
      l.calories ?? '',
      l.calories_estimated ? 'true' : 'false',
      l.waist_cm ?? '',
      summary,
      load > 0 ? load : '',
      l.note ?? '',
    ]
      .map(csvEscape)
      .join(',');
  });

  return [header.join(','), ...rows].join('\n');
}

export function triggerFileDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function defaultBackupFilename(ext: 'json' | 'csv'): string {
  return `datadiet-backup-${todayIso()}.${ext}`;
}
