import { useMemo, useState } from 'react';
import {
  Scale,
  Flame,
  Ruler,
  MessageSquare,
  ChevronRight,
  ChevronLeft,
  Trash2,
  Calendar,
  List,
  AlertCircle,
  Footprints,
} from 'lucide-react';
import { WORKOUT_META, type DailyLog, type Phase, type Workout } from '../types/models';
import { computeNeatSteps } from '../lib/analytics';
import { addDays, formatFullDe, parseIsoDate, toIsoDate, todayIso } from '../lib/dates';

interface HistoryTabProps {
  logs: DailyLog[];
  workouts: Workout[];
  activePhase: Phase | null;
  onEditDate: (date: string) => void;
  onDeleteDate: (date: string) => Promise<void>;
}

type FilterKey = 'all' | 'workouts' | 'steps' | 'estimated' | 'waist' | 'notes';
type ViewMode = 'calendar' | 'list';

const WEEKDAYS_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

export function HistoryTab({ logs, workouts, activePhase, onEditDate, onDeleteDate }: HistoryTabProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [filter, setFilter] = useState<FilterKey>('all');
  const [visibleCount, setVisibleCount] = useState(40);
  const [confirmDeleteDate, setConfirmDeleteDate] = useState<string | null>(null);

  // Anchor calendar month to latest log or today
  const latestIso = logs.length > 0 ? logs[logs.length - 1].date : todayIso();
  const initialDate = parseIsoDate(latestIso);
  const [calYear, setCalYear] = useState(initialDate.getFullYear());
  const [calMonth, setCalMonth] = useState(initialDate.getMonth()); // 0..11

  const logByDate = useMemo(() => {
    const map = new Map<string, DailyLog>();
    for (const l of logs) map.set(l.date, l);
    return map;
  }, [logs]);

  const workoutsByDate = useMemo(() => {
    const map = new Map<string, Workout[]>();
    for (const w of workouts) {
      const arr = map.get(w.date) ?? [];
      arr.push(w);
      map.set(w.date, arr);
    }
    return map;
  }, [workouts]);

  // Last 7 days quick status (for weekly FatSecret catch-up workflow)
  const last7Days = useMemo(() => {
    const today = todayIso();
    const res: {
      iso: string;
      dayNum: string;
      weekday: string;
      hasWeight: boolean;
      hasCalories: boolean;
      hasWorkout: boolean;
    }[] = [];
    for (let i = 6; i >= 0; i--) {
      const iso = addDays(today, -i);
      const dt = parseIsoDate(iso);
      const log = logByDate.get(iso);
      const ws = workoutsByDate.get(iso) ?? [];
      res.push({
        iso,
        dayNum: String(dt.getDate()).padStart(2, '0'),
        weekday: dt.toLocaleDateString('de-DE', { weekday: 'short' }).slice(0, 2),
        hasWeight: log?.weight_kg != null,
        hasCalories: log?.calories != null,
        hasWorkout: ws.length > 0,
      });
    }
    return res;
  }, [logByDate, workoutsByDate]);

  // Month grid (Monday-first European calendar)
  const monthCells = useMemo(() => {
    const firstOfMonth = new Date(calYear, calMonth, 1, 12, 0, 0);
    const daysInMonth = new Date(calYear, calMonth + 1, 0, 12, 0, 0).getDate();
    // JS getDay(): 0=Sun..6=Sat -> Monday-first offset 0..6
    const startOffset = (firstOfMonth.getDay() + 6) % 7;

    const cells: (string | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(toIsoDate(new Date(calYear, calMonth, d, 12, 0, 0)));
    }
    return cells;
  }, [calYear, calMonth]);

  const monthTitle = useMemo(() => {
    const dt = new Date(calYear, calMonth, 1, 12, 0, 0);
    return dt.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  }, [calYear, calMonth]);

  function shiftMonth(delta: number) {
    const dt = new Date(calYear, calMonth + delta, 1, 12, 0, 0);
    setCalYear(dt.getFullYear());
    setCalMonth(dt.getMonth());
  }

  const sortedLogs = useMemo(() => {
    const desc = [...logs].sort((a, b) => b.date.localeCompare(a.date));
    return desc.filter((l) => {
      const ws = workoutsByDate.get(l.date) ?? [];
      if (filter === 'workouts') return ws.length > 0;
      if (filter === 'steps') return computeNeatSteps(l.steps, l.commute_bike_min) !== null;
      if (filter === 'estimated') return l.calories_estimated;
      if (filter === 'waist') return l.waist_cm !== null;
      if (filter === 'notes') return Boolean(l.note && l.note.trim().length > 0);
      return true;
    });
  }, [logs, workoutsByDate, filter]);

  const shown = sortedLogs.slice(0, visibleCount);
  const today = todayIso();

  const missingInLast7 = last7Days.filter((d) => !d.hasWeight || !d.hasCalories).length;

  return (
    <div className="space-y-4">
      {/* Header + Calendar/List Switch */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white">Verlauf & Kalender</h2>
          <p className="text-xs text-slate-400">Tippe auf einen Tag zum schnellen Nachtragen</p>
        </div>

        <div className="flex items-center gap-1 bg-[#151922] border border-white/[0.06] rounded-2xl p-1">
          <button
            onClick={() => setViewMode('calendar')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              viewMode === 'calendar' ? 'bg-[#FF6B35] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Calendar className="w-3.5 h-3.5" /> Kalender
          </button>
          <button
            onClick={() => setViewMode('list')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              viewMode === 'list' ? 'bg-[#FF6B35] text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            <List className="w-3.5 h-3.5" /> Liste
          </button>
        </div>
      </div>

      {/* LAST 7 DAYS QUICK-STRIP (Catch-up Workflow) */}
      <section className="ember-card rounded-3xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-bold text-white">Letzte 7 Tage</span>
          {missingInLast7 === 0 ? (
            <span className="text-[11px] font-bold text-emerald-400">Komplett erfasst ✓</span>
          ) : (
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300">
              <AlertCircle className="w-3.5 h-3.5" /> {missingInLast7} {missingInLast7 === 1 ? 'Tag' : 'Tage'} unvollständig
            </span>
          )}
        </div>

        <div className="grid grid-cols-7 gap-1.5">
          {last7Days.map((d) => {
            const complete = d.hasWeight && d.hasCalories;
            const isCurrentDay = d.iso === today;
            return (
              <button
                key={d.iso}
                onClick={() => onEditDate(d.iso)}
                className={`flex flex-col items-center py-2 px-1 rounded-2xl border transition active:scale-95 ${
                  complete
                    ? 'bg-emerald-500/10 border-emerald-400/25 hover:border-emerald-400/50'
                    : 'bg-amber-500/[0.06] border-dashed border-amber-400/35 hover:border-amber-300'
                } ${isCurrentDay ? 'ring-1 ring-white/30' : ''}`}
              >
                <span className="text-[10px] font-semibold text-slate-400">{d.weekday}</span>
                <span className="text-xs font-extrabold text-white tabular-nums mt-0.5">{d.dayNum}</span>
                <div className="flex items-center gap-1 mt-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${d.hasWeight ? 'bg-[#FF7A45]' : 'bg-white/15'}`}
                    title="Gewicht"
                  />
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${d.hasCalories ? 'bg-amber-400' : 'bg-white/15'}`}
                    title="Kalorien"
                  />
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${d.hasWorkout ? 'bg-teal-400' : 'bg-white/10'}`}
                    title="Training"
                  />
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-center gap-4 text-[10px] text-slate-400 pt-0.5">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-[#FF7A45]" /> Gewicht
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-amber-400" /> Kalorien
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-teal-400" /> Training
          </span>
        </div>
      </section>

      {/* MONTH CALENDAR VIEW */}
      {viewMode === 'calendar' && (
        <section className="ember-card rounded-3xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <button
              onClick={() => shiftMonth(-1)}
              className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/10 text-slate-300 transition"
              aria-label="Vorheriger Monat"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h3 className="text-sm font-bold text-white capitalize">{monthTitle}</h3>
            <button
              onClick={() => shiftMonth(1)}
              className="p-2 rounded-xl bg-white/[0.04] hover:bg-white/10 text-slate-300 transition"
              aria-label="Nächster Monat"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center">
            {WEEKDAYS_DE.map((wd) => (
              <div key={wd} className="text-[10px] font-bold uppercase text-slate-500 py-1">
                {wd}
              </div>
            ))}

            {monthCells.map((iso, idx) => {
              if (!iso) return <div key={`empty-${idx}`} className="h-12" />;
              const log = logByDate.get(iso);
              const ws = workoutsByDate.get(iso) ?? [];
              const hasW = log?.weight_kg != null;
              const hasC = log?.calories != null;
              const hasWo = ws.length > 0;
              const isFuture = iso > today;
              const inActivePhase = activePhase ? iso >= activePhase.start_date && iso <= today : false;
              const isMissingInPhase = inActivePhase && (!hasW || !hasC);
              const isTodayCell = iso === today;

              return (
                <button
                  key={iso}
                  disabled={isFuture}
                  onClick={() => onEditDate(iso)}
                  className={`h-12 rounded-xl flex flex-col items-center justify-center border transition ${
                    isFuture
                      ? 'border-transparent text-slate-700 cursor-not-allowed'
                      : hasW && hasC
                        ? 'bg-emerald-500/[0.09] border-emerald-400/20 hover:border-emerald-400/50 text-white'
                        : isMissingInPhase
                          ? 'bg-amber-500/[0.06] border-dashed border-amber-400/30 hover:border-amber-300 text-amber-100'
                          : hasW || hasC || hasWo
                            ? 'bg-white/[0.04] border-white/10 hover:border-white/25 text-slate-200'
                            : 'bg-transparent border-white/[0.03] hover:border-white/15 text-slate-500'
                  } ${isTodayCell ? 'ring-1 ring-[#FF7A45]' : ''}`}
                >
                  <span className="text-xs font-bold tabular-nums leading-none">{Number(iso.slice(8, 10))}</span>
                  {!isFuture && (
                    <div className="flex items-center gap-0.5 mt-1.5">
                      <span className={`w-1.5 h-1.5 rounded-full ${hasW ? 'bg-[#FF7A45]' : 'bg-white/10'}`} />
                      <span className={`w-1.5 h-1.5 rounded-full ${hasC ? 'bg-amber-400' : 'bg-white/10'}`} />
                      {hasWo && <span className="w-1.5 h-1.5 rounded-full bg-teal-400" />}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* LIST VIEW (or shown directly below when List mode selected) */}
      {viewMode === 'list' && (
        <>
          {/* Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                ['all', `Alle (${logs.length})`],
                ['workouts', 'Training'],
                ['steps', 'Schritte'],
                ['estimated', '~Geschätzt'],
                ['waist', 'Bauchumfang'],
                ['notes', 'Notizen'],
              ] as [FilterKey, string][]
            ).map(([key, label]) => (
              <button
                key={key}
                onClick={() => {
                  setFilter(key);
                  setVisibleCount(40);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition ${
                  filter === key
                    ? 'bg-[#FF6B35] text-white'
                    : 'bg-[#151922] border border-white/[0.06] text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {shown.length === 0 ? (
            <div className="ember-card rounded-3xl p-8 text-center text-xs text-slate-400">
              Keine Einträge für diesen Filter vorhanden.
            </div>
          ) : (
            <div className="space-y-2">
              {shown.map((log) => {
                const ws = workoutsByDate.get(log.date) ?? [];
                const isConfirming = confirmDeleteDate === log.date;
                return (
                  <div key={log.date} className="ember-card rounded-2xl p-3.5 hover:border-white/15 transition">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        onClick={() => onEditDate(log.date)}
                        className="flex-1 text-left flex items-center gap-1.5 group"
                      >
                        <span className="text-xs font-bold text-slate-200 group-hover:text-white">
                          {formatFullDe(log.date)}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-white transition" />
                      </button>

                      {isConfirming ? (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => setConfirmDeleteDate(null)}
                            className="px-2 py-1 rounded-lg bg-white/10 text-[11px] font-semibold text-slate-300"
                          >
                            Abbrechen
                          </button>
                          <button
                            onClick={async () => {
                              await onDeleteDate(log.date);
                              setConfirmDeleteDate(null);
                            }}
                            className="px-2.5 py-1 rounded-lg bg-rose-500 text-[11px] font-bold text-white"
                          >
                            Löschen
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteDate(log.date)}
                          className="p-1.5 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                          title="Tag komplett löschen"
                          aria-label="Tag löschen"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <button onClick={() => onEditDate(log.date)} className="w-full text-left">
                      <div className="mt-2 flex items-center gap-3 flex-wrap text-xs tabular-nums">
                        {log.weight_kg !== null && (
                          <span className="inline-flex items-center gap-1 text-white font-bold">
                            <Scale className="w-3.5 h-3.5 text-[#FF8A4C]" />
                            {log.weight_kg.toFixed(1).replace('.', ',')} kg
                          </span>
                        )}

                        {log.calories !== null && (
                          <span
                            className={`inline-flex items-center gap-1 font-semibold ${
                              log.calories_estimated ? 'text-amber-300' : 'text-slate-200'
                            }`}
                          >
                            <Flame className="w-3.5 h-3.5 text-amber-400" />
                            {log.calories_estimated ? '~' : ''}
                            {log.calories} kcal
                          </span>
                        )}

                        {log.waist_cm !== null && (
                          <span className="inline-flex items-center gap-1 text-teal-300 font-semibold">
                            <Ruler className="w-3.5 h-3.5" />
                            {log.waist_cm.toFixed(1).replace('.', ',')} cm
                          </span>
                        )}

                        {(() => {
                          const neat = computeNeatSteps(log.steps, log.commute_bike_min);
                          if (neat === null) return null;
                          return (
                            <span className="inline-flex items-center gap-1 text-sky-300 font-semibold">
                              <Footprints className="w-3.5 h-3.5" />
                              {neat.toLocaleString('de-DE')}
                              {(log.commute_bike_min ?? 0) > 0 && (
                                <span className="text-[10px] text-sky-400/80">(🚲 {log.commute_bike_min}m)</span>
                              )}
                            </span>
                          );
                        })()}
                      </div>

                      {(ws.length > 0 || log.rest_day) && (
                        <div className="mt-2 flex items-center gap-1.5 flex-wrap">
                          {ws.length > 0 ? (
                            ws.map((w) => {
                              const meta = WORKOUT_META[w.type] ?? WORKOUT_META.other;
                              return (
                                <span
                                  key={w.id}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/[0.05] text-[11px] text-slate-300"
                                >
                                  <span>{meta.emoji}</span>
                                  {meta.shortLabel}
                                  {w.zone ? ` ${w.zone}` : ''} · {w.duration_min}m · RPE {w.rpe}
                                </span>
                              );
                            })
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/10 text-[11px] text-emerald-300">
                              🛋️ Ruhetag
                            </span>
                          )}
                        </div>
                      )}

                      {log.note && (
                        <p className="mt-2 flex items-start gap-1.5 text-[11px] text-slate-400 line-clamp-2">
                          <MessageSquare className="w-3 h-3 shrink-0 mt-0.5 text-slate-500" />
                          <span>{log.note}</span>
                        </p>
                      )}
                    </button>
                  </div>
                );
              })}

              {sortedLogs.length > visibleCount && (
                <button
                  onClick={() => setVisibleCount((c) => c + 50)}
                  className="w-full py-3 rounded-2xl bg-white/[0.05] hover:bg-white/[0.09] text-xs font-bold text-slate-300 transition"
                >
                  Mehr laden ({sortedLogs.length - visibleCount} weitere Tage)
                </button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
