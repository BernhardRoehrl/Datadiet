import { useEffect, useRef, useState } from 'react';
import {
  TrendingDown,
  TrendingUp,
  Plus,
  Download,
  Upload,
  CheckCircle2,
  Trash2,
  Calendar,
  BarChart3,
  Target,
  Flame,
  Sparkles,
} from 'lucide-react';
import type { GoalStrategy, Phase } from '../types/models';
import { formatDateDe, parseDeDateToIso } from '../lib/dates';
import {
  defaultBackupFilename,
  exportBackupJson,
  exportDailyCsv,
  importBackupJson,
  loadDemoBackup,
  triggerFileDownload,
} from '../lib/exportImport';
import { DateInputDe } from './DateInputDe';

interface PhasesDataTabProps {
  phases: Phase[];
  activePhase: Phase | null;
  effectiveTargetCalories: number | null;
  totalLogs: number;
  totalWorkouts: number;
  onOpenNewPhaseWizard: () => void;
  onUpdatePhase: (phase: Phase) => Promise<void>;
  onDeletePhase: (id: string) => Promise<void>;
  onInspectPhaseInAnalytics: (phaseId: string) => void;
  onReloadAll: (snapToLatest?: boolean) => Promise<void>;
  onClearAllData: () => Promise<void>;
}

export function PhasesDataTab({
  phases,
  activePhase,
  effectiveTargetCalories,
  totalLogs,
  totalWorkouts,
  onOpenNewPhaseWizard,
  onUpdatePhase,
  onDeletePhase,
  onInspectPhaseInAnalytics,
  onReloadAll,
  onClearAllData,
}: PhasesDataTabProps) {
  // Active phase strategy + fields (either date_target OR calorie_target — never conflicting!)
  const inferredStrategy: GoalStrategy =
    activePhase?.goal_strategy ?? (activePhase?.target_date ? 'date_target' : 'calorie_target');

  const [editName, setEditName] = useState(activePhase?.name ?? '');
  const [editStrategy, setEditStrategy] = useState<GoalStrategy>(inferredStrategy);
  const [editCals, setEditCals] = useState(activePhase?.target_calories ? String(activePhase.target_calories) : '');
  const [editInitialTdee, setEditInitialTdee] = useState(
    activePhase?.initial_tdee_kcal ? String(activePhase.initial_tdee_kcal) : ''
  );
  const [editWeight, setEditWeight] = useState(
    activePhase?.target_weight_kg != null ? String(activePhase.target_weight_kg).replace('.', ',') : ''
  );
  const [editTargetDate, setEditTargetDate] = useState(activePhase?.target_date ?? '');

  useEffect(() => {
    const strat: GoalStrategy =
      activePhase?.goal_strategy ?? (activePhase?.target_date ? 'date_target' : 'calorie_target');
    setEditName(activePhase?.name ?? '');
    setEditStrategy(strat);
    setEditCals(activePhase?.target_calories ? String(activePhase.target_calories) : '');
    setEditInitialTdee(activePhase?.initial_tdee_kcal ? String(activePhase.initial_tdee_kcal) : '');
    setEditWeight(activePhase?.target_weight_kg != null ? String(activePhase.target_weight_kg).replace('.', ',') : '');
    setEditTargetDate(activePhase?.target_date ?? '');
  }, [activePhase]);

  // Backup import state
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [statusMessage, setStatusMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDemo, setConfirmDemo] = useState(false);

  const isCut = (activePhase?.mode ?? 'cut') === 'cut';

  async function handleSaveActivePhaseTarget() {
    if (!activePhase) return;
    const weightNum = editWeight.trim() ? Number(editWeight.replace(',', '.')) : null;
    const validWeight = weightNum && Number.isFinite(weightNum) ? Math.round(weightNum * 10) / 10 : null;

    const resolvedName = editName.trim() || activePhase.name;

    if (editStrategy === 'date_target') {
      const tdeeNum = editInitialTdee.trim() ? Math.round(Number(editInitialTdee)) : null;
      await onUpdatePhase({
        ...activePhase,
        name: resolvedName,
        goal_strategy: 'date_target',
        target_weight_kg: validWeight,
        target_date: parseDeDateToIso(editTargetDate),
        initial_tdee_kcal: tdeeNum && Number.isFinite(tdeeNum) ? tdeeNum : null,
        target_calories: null, // calculated dynamically from date target + TDEE!
      });
    } else {
      const calNum = editCals.trim() ? Math.round(Number(editCals)) : null;
      await onUpdatePhase({
        ...activePhase,
        name: resolvedName,
        goal_strategy: 'calorie_target',
        target_calories: calNum && Number.isFinite(calNum) ? calNum : null,
        target_weight_kg: validWeight,
        target_date: null, // projected dynamically from curve!
      });
    }
    setStatusMessage({ text: 'Steuerung & Ziele gespeichert.' });
  }

  async function handleExportJson() {
    const json = await exportBackupJson();
    triggerFileDownload(json, defaultBackupFilename('json'), 'application/json');
    setStatusMessage({ text: 'JSON-Backup heruntergeladen.' });
  }

  async function handleExportCsv() {
    const csv = await exportDailyCsv();
    triggerFileDownload(csv, defaultBackupFilename('csv'), 'text/csv;charset=utf-8');
    setStatusMessage({ text: 'CSV-Export heruntergeladen.' });
  }

  async function handleImportJson(files: FileList | null) {
    if (!files || files.length === 0) return;
    try {
      const text = await files[0].text();
      const res = await importBackupJson(text, importMode);
      await onReloadAll(importMode === 'replace');
      setStatusMessage({
        text:
          importMode === 'merge'
            ? `Zusammengeführt: +${res.logs} Tage, +${res.workouts} Workouts, ${res.phases} Phasen (bestehende Daten erhalten).`
            : `Backup wiederhergestellt: ${res.logs} Tage, ${res.workouts} Workouts, ${res.phases} Phasen.`,
      });
    } catch (err) {
      setStatusMessage({
        text: `Fehler beim Backup-Import: ${(err as Error).message}`,
        isError: true,
      });
    } finally {
      if (jsonInputRef.current) jsonInputRef.current.value = '';
    }
  }

  async function handleLoadDemo() {
    try {
      const res = await loadDemoBackup();
      await onReloadAll(true);
      setConfirmDemo(false);
      setStatusMessage({
        text: `Demo-Daten geladen: ${res.logs} Tage, ${res.workouts} Workouts, ${res.phases} Beispiel-Cuts.`,
      });
    } catch (err) {
      setStatusMessage({
        text: `Fehler beim Laden der Demo-Daten: ${(err as Error).message}`,
        isError: true,
      });
    }
  }

  const sortedPhases = [...phases].sort((a, b) => b.start_date.localeCompare(a.start_date));

  return (
    <div className="space-y-4">
      {statusMessage && (
        <div
          className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs font-medium ${
            statusMessage.isError
              ? 'bg-rose-500/15 border-rose-400/30 text-rose-200'
              : 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
          }`}
        >
          <CheckCircle2 className={`w-4 h-4 shrink-0 ${statusMessage.isError ? 'text-rose-400' : 'text-emerald-400'}`} />
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* ACTIVE PHASE CARD */}
      <section className={`rounded-3xl p-5 space-y-4 ${isCut ? 'ember-hero-cut' : 'ember-hero-gain'}`}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[11px] font-bold uppercase tracking-wider ${
                isCut ? 'bg-[#FF6B35]/20 text-[#FF8A4C]' : 'bg-teal-500/20 text-teal-300'
              }`}
            >
              {isCut ? <TrendingDown className="w-3.5 h-3.5" /> : <TrendingUp className="w-3.5 h-3.5" />}
              Aktiv · {isCut ? 'Cut' : 'Gain / Maingaining'}
            </span>
            <h2 className="text-xl font-extrabold text-white mt-2">{activePhase?.name ?? 'Aktuelle Phase'}</h2>
            <p className="text-xs text-slate-400 mt-0.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              Seit {activePhase ? formatDateDe(activePhase.start_date) : 'heute'} · offen (kein Enddatum)
            </p>
          </div>
        </div>

        {/* Either/Or Goal Strategy Editor */}
        {activePhase && (
          <div className="space-y-2.5 pt-1">
            <div>
              <label className="text-[10px] text-slate-400 block mb-1">Phasen-Name</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="z. B. Pre-Weihnachts-Cut"
                className="w-full h-9 rounded-xl bg-black/30 border border-white/10 px-3 text-xs font-bold text-white focus:outline-none focus:border-white/30"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-black/30 border border-white/[0.07] rounded-2xl p-1">
              <button
                onClick={() => setEditStrategy('date_target')}
                className={`py-1.5 px-2 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 transition ${
                  editStrategy === 'date_target' ? 'bg-[#FF6B35]/25 text-[#FF8A4C]' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Target className="w-3.5 h-3.5" /> Zielgewicht & Datum
              </button>
              <button
                onClick={() => setEditStrategy('calorie_target')}
                className={`py-1.5 px-2 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1 transition ${
                  editStrategy === 'calorie_target' ? 'bg-amber-500/25 text-amber-300' : 'text-slate-400 hover:text-white'
                }`}
              >
                <Flame className="w-3.5 h-3.5" /> Festes Kalorienziel
              </button>
            </div>

            {editStrategy === 'date_target' ? (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Zielgewicht (kg)</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={editWeight}
                      onChange={(e) => setEditWeight(e.target.value)}
                      placeholder="75,0"
                      className="w-full h-9 rounded-xl bg-black/30 border border-white/10 px-2.5 text-xs font-bold text-white tabular-nums focus:outline-none focus:border-white/30"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Zieldatum</label>
                    <DateInputDe
                      value={editTargetDate}
                      onChange={setEditTargetDate}
                      placeholder="01.04.2027"
                      className="h-9 rounded-xl bg-black/30 border border-white/10 px-2 text-[11px] font-bold text-white focus:outline-none focus:border-white/30"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400 block mb-1">Start-TDEE</label>
                    <input
                      type="number"
                      value={editInitialTdee}
                      onChange={(e) => setEditInitialTdee(e.target.value)}
                      placeholder="2600"
                      className="w-full h-9 rounded-xl bg-black/30 border border-white/10 px-2.5 text-xs font-bold text-white tabular-nums focus:outline-none focus:border-white/30"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 tabular-nums">
                  {effectiveTargetCalories
                    ? `Berechnetes Tagesziel aktuell: ≈ ${effectiveTargetCalories} kcal/Tag`
                    : 'Tages-Kalorien werden automatisch aus Zieldatum + TDEE berechnet.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Tägliches Kalorienziel</label>
                  <input
                    type="number"
                    value={editCals}
                    onChange={(e) => setEditCals(e.target.value)}
                    placeholder="2200"
                    className="w-full h-9 rounded-xl bg-black/30 border border-white/10 px-2.5 text-xs font-bold text-white tabular-nums focus:outline-none focus:border-white/30"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400 block mb-1">Zielgewicht kg (opt.)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={editWeight}
                    onChange={(e) => setEditWeight(e.target.value)}
                    placeholder="75,0"
                    className="w-full h-9 rounded-xl bg-black/30 border border-white/10 px-2.5 text-xs font-bold text-white tabular-nums focus:outline-none focus:border-white/30"
                  />
                </div>
              </div>
            )}

            <button
              onClick={handleSaveActivePhaseTarget}
              className="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white transition"
            >
              Steuerung speichern
            </button>
          </div>
        )}

        <button
          onClick={onOpenNewPhaseWizard}
          className={`w-full py-3 rounded-2xl text-xs font-bold shadow-lg flex items-center justify-center gap-1.5 transition ${
            isCut ? 'flame-gradient text-white' : 'gain-gradient text-[#0C0E13]'
          }`}
        >
          <Plus className="w-4 h-4" />
          Phase beenden & neue starten (Guide)
        </button>
      </section>

      {/* PHASE HISTORY */}
      {sortedPhases.length > 0 && (
        <section className="ember-card rounded-3xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white">Alle Phasen ({sortedPhases.length})</h3>
            <span className="text-[11px] text-slate-400">Tippen zum Analysieren</span>
          </div>
          <div className="space-y-2">
            {sortedPhases.map((p) => {
              const isActive = p.end_date === null;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-[#0D1017] border border-white/[0.06] px-3.5 py-2.5 hover:border-white/15 transition"
                >
                  <button
                    onClick={() => onInspectPhaseInAnalytics(p.id)}
                    className="flex-1 text-left min-w-0 group"
                  >
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-white truncate group-hover:text-[#FF8A4C] transition">
                        {p.name}
                      </p>
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold uppercase shrink-0 ${
                          p.mode === 'cut' ? 'bg-[#FF6B35]/15 text-[#FF8A4C]' : 'bg-teal-500/15 text-teal-300'
                        }`}
                      >
                        {p.mode === 'cut' ? 'Cut' : 'Gain'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                      {formatDateDe(p.start_date)} – {p.end_date ? formatDateDe(p.end_date) : 'offen'}
                      {p.target_calories ? ` · ${p.target_calories} kcal` : ''}
                    </p>
                  </button>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => onInspectPhaseInAnalytics(p.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-[#FF6B35]/20 hover:text-[#FF8A4C] text-[11px] font-bold text-slate-200 transition"
                      title="In Analyse öffnen"
                    >
                      <BarChart3 className="w-3.5 h-3.5" /> Analyse
                    </button>
                    {sortedPhases.length > 1 && (
                      <button
                        onClick={() => onDeletePhase(p.id)}
                        className="p-1.5 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                        title={
                          isActive
                            ? 'Aktive Phase entfernen (vorherige Phase wird reaktiviert, Tagesdaten bleiben erhalten)'
                            : 'Phasen-Block entfernen (Tagesdaten bleiben erhalten)'
                        }
                        aria-label="Phase entfernen"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* BACKUP: IMPORT & EXPORT */}
      <section className="ember-card rounded-3xl p-4 space-y-3">
        <div>
          <h3 className="text-sm font-bold text-white">Datenhoheit · Import & Export</h3>
          <p className="text-[11px] text-slate-400 tabular-nums">
            Aktuell lokal gespeichert: {totalLogs} Tage · {totalWorkouts} Workouts
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={handleExportCsv}
            className="flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/10 text-xs font-bold text-white transition"
          >
            <Download className="w-4 h-4 text-[#FF8A4C]" /> CSV Export
          </button>
          <button
            onClick={handleExportJson}
            className="flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/10 text-xs font-bold text-white transition"
          >
            <Download className="w-4 h-4 text-teal-400" /> JSON Backup
          </button>
        </div>

        <input
          ref={jsonInputRef}
          type="file"
          accept=".json,application/json"
          onChange={(e) => handleImportJson(e.target.files)}
          className="hidden"
        />

        <div className="space-y-2 pt-1">
          <div className="grid grid-cols-2 gap-1.5 bg-[#0D1017] border border-white/[0.06] rounded-2xl p-1">
            <button
              onClick={() => setImportMode('merge')}
              className={`py-1.5 rounded-xl text-[11px] font-bold transition ${
                importMode === 'merge' ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white'
              }`}
            >
              Zusammenführen (Merge)
            </button>
            <button
              onClick={() => setImportMode('replace')}
              className={`py-1.5 rounded-xl text-[11px] font-bold transition ${
                importMode === 'replace' ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400 hover:text-white'
              }`}
            >
              Alles ersetzen
            </button>
          </div>

          <button
            onClick={() => jsonInputRef.current?.click()}
            className="w-full flex items-center justify-center gap-1.5 py-3 rounded-2xl bg-white/[0.07] hover:bg-white/12 border border-white/10 text-xs font-bold text-white transition"
          >
            <Upload className="w-4 h-4 text-emerald-400" />
            {importMode === 'merge' ? 'Backup dazuführen (.json)' : 'Backup komplett einspielen (.json)'}
          </button>
        </div>

        {statusMessage && (
          <div
            className={`rounded-2xl border px-3.5 py-2.5 text-xs font-medium ${
              statusMessage.isError
                ? 'bg-rose-500/15 border-rose-400/30 text-rose-200'
                : 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        {/* Demo Dataset Loader for New Users / Exploration */}
        <div className="pt-2 border-t border-white/[0.05] space-y-2">
          {!confirmDemo ? (
            <button
              onClick={() => {
                if (totalLogs === 0) void handleLoadDemo();
                else setConfirmDemo(true);
              }}
              className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-indigo-500/10 hover:bg-indigo-500/18 border border-indigo-400/25 text-xs font-bold text-indigo-200 transition"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-300" />
              Beispiel-Cuts zum Ausprobieren laden (Demo)
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-indigo-500/12 border border-indigo-400/30 p-3">
              <span className="text-xs text-indigo-100 font-semibold">
                Lokale Daten durch Demo-Cuts ersetzen?
              </span>
              <div className="flex gap-1.5 shrink-0">
                <button
                  onClick={() => setConfirmDemo(false)}
                  className="px-2.5 py-1 rounded-lg bg-white/10 text-xs text-white"
                >
                  Nein
                </button>
                <button
                  onClick={handleLoadDemo}
                  className="px-2.5 py-1 rounded-lg bg-indigo-500 text-xs font-bold text-white"
                >
                  Ja, laden
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-white/[0.05]">
          {!confirmClear ? (
            <button
              onClick={() => setConfirmClear(true)}
              className="text-[11px] text-slate-500 hover:text-rose-400 inline-flex items-center gap-1 transition"
            >
              <Trash2 className="w-3.5 h-3.5" /> Lokale Datenbank zurücksetzen
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 rounded-2xl bg-rose-500/10 border border-rose-500/30 p-3">
              <span className="text-xs text-rose-200 font-semibold">Wirklich alle Daten löschen?</span>
              <div className="flex gap-1.5">
                <button
                  onClick={() => setConfirmClear(false)}
                  className="px-2.5 py-1 rounded-lg bg-white/10 text-xs text-white"
                >
                  Nein
                </button>
                <button
                  onClick={async () => {
                    await onClearAllData();
                    setConfirmClear(false);
                    setStatusMessage({ text: 'Datenbank wurde geleert.' });
                  }}
                  className="px-2.5 py-1 rounded-lg bg-rose-500 text-xs font-bold text-white"
                >
                  Ja, löschen
                </button>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
