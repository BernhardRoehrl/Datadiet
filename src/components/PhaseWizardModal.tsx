import { useEffect, useState } from 'react';
import {
  X,
  TrendingDown,
  TrendingUp,
  Target,
  Flame,
  ArrowRight,
  ArrowLeft,
  Check,
  Sparkles,
  Upload,
  Scale,
  Calculator,
  HelpCircle,
} from 'lucide-react';
import type { GoalStrategy, PhaseMode } from '../types/models';
import { APP_CONFIG } from '../config/app';
import { diffDays, formatDateDe, parseDeDateToIso, todayIso } from '../lib/dates';
import { DateInputDe } from './DateInputDe';

interface PhaseWizardModalProps {
  open: boolean;
  isFirstSetup?: boolean;
  currentTrendKg: number | null;
  currentTdeeKcal: number | null;
  onClose: () => void;
  onComplete: (input: {
    name: string;
    mode: PhaseMode;
    start_date: string;
    goal_strategy: GoalStrategy;
    target_rate_value: number;
    target_calories: number | null;
    initial_tdee_kcal: number | null;
    target_weight_kg: number | null;
    target_date: string | null;
  }) => Promise<void>;
  onUploadBackupInstead?: () => void;
  onLoadDemoData?: () => Promise<void>;
}

export function PhaseWizardModal({
  open,
  isFirstSetup = false,
  currentTrendKg,
  currentTdeeKcal,
  onClose,
  onComplete,
  onUploadBackupInstead,
  onLoadDemoData,
}: PhaseWizardModalProps) {
  // Step 0 = Honest Welcome Briefing (only shown on first setup)
  const [step, setStep] = useState<0 | 1 | 2 | 3>(isFirstSetup ? 0 : 1);
  const [mode, setMode] = useState<PhaseMode>('cut');
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(todayIso());
  const [strategy, setStrategy] = useState<GoalStrategy>('date_target');

  // Strategy A: Weight + Date
  const [targetWeight, setTargetWeight] = useState(
    currentTrendKg ? String(Math.round((currentTrendKg - 5) * 10) / 10).replace('.', ',') : '75'
  );
  const [targetDate, setTargetDate] = useState('');
  const [initialTdee, setInitialTdee] = useState(currentTdeeKcal ? String(currentTdeeKcal) : '2600');

  // Optional 2-second beginner TDEE estimator helper
  const [showEstimator, setShowEstimator] = useState(false);
  const [estWeightKg, setEstWeightKg] = useState(
    currentTrendKg ? String(Math.round(currentTrendKg)) : '80'
  );
  const [estFactor, setEstFactor] = useState<29 | 32 | 35>(32);

  // Strategy B: Fixed Daily Calories
  const [targetCalories, setTargetCalories] = useState('2200');
  const [optTargetWeight, setOptTargetWeight] = useState('');

  useEffect(() => {
    if (open) {
      setStep(isFirstSetup ? 0 : 1);
      setShowEstimator(false);
    }
  }, [open, isFirstSetup]);

  if (!open) return null;

  const isCut = mode === 'cut';

  function handleSelectMode(next: PhaseMode) {
    setMode(next);
    if (next === 'cut') {
      setTargetCalories('2200');
      if (currentTrendKg) setTargetWeight(String(Math.round((currentTrendKg - 5) * 10) / 10).replace('.', ','));
    } else {
      setTargetCalories('2900');
      setStrategy('calorie_target');
      if (currentTrendKg) setTargetWeight(String(Math.round((currentTrendKg + 3) * 10) / 10).replace('.', ','));
    }
  }

  function applyEstimatedTdee(weightStr: string, factor: 29 | 32 | 35) {
    const w = Number(weightStr.replace(',', '.'));
    if (!Number.isFinite(w) || w < 40 || w > 200) return;
    const est = Math.round((w * factor) / 50) * 50;
    setInitialTdee(String(est));
    if (strategy === 'calorie_target') {
      setTargetCalories(String(isCut ? Math.max(1400, est - 500) : est + 150));
    }
  }

  // Live preview math for Step 2 & 3
  const parsedWeight = Number(targetWeight.replace(',', '.'));
  const validWeight = Number.isFinite(parsedWeight) && parsedWeight >= 35 && parsedWeight <= 200 ? parsedWeight : null;
  const validTargetDate = parseDeDateToIso(targetDate);
  const validStartDate = parseDeDateToIso(startDate) ?? todayIso();
  const parsedTdee = Number(initialTdee);
  const validTdee = Number.isFinite(parsedTdee) && parsedTdee >= 1200 && parsedTdee <= 6000 ? Math.round(parsedTdee) : null;
  const parsedCals = Number(targetCalories);
  const validCals = Number.isFinite(parsedCals) && parsedCals >= 1000 && parsedCals <= 7000 ? Math.round(parsedCals) : null;

  const previewDays = validTargetDate ? diffDays(validStartDate, validTargetDate) : null;
  const baseWeightForPreview = currentTrendKg ?? (Number(estWeightKg.replace(',', '.')) || null);
  const previewDeltaKg = baseWeightForPreview !== null && validWeight !== null ? validWeight - baseWeightForPreview : null;
  const previewDailyDeficit =
    previewDeltaKg !== null && previewDays !== null && previewDays > 0
      ? Math.round((previewDeltaKg * APP_CONFIG.kcalPerKg) / previewDays)
      : null;
  const previewCalculatedCals =
    validTdee !== null && previewDailyDeficit !== null ? Math.round(validTdee + previewDailyDeficit) : null;

  async function handleSubmit() {
    const resolvedName = name.trim() || (isCut ? 'Cut' : 'Maingaining');
    if (strategy === 'date_target') {
      await onComplete({
        name: resolvedName,
        mode,
        start_date: validStartDate,
        goal_strategy: 'date_target',
        target_rate_value: isCut ? APP_CONFIG.defaultCutTargetPctPerWeek : APP_CONFIG.defaultGainTargetGramsPerWeek,
        target_calories: previewCalculatedCals,
        initial_tdee_kcal: validTdee,
        target_weight_kg: validWeight,
        target_date: validTargetDate,
      });
    } else {
      const optW = Number(optTargetWeight.replace(',', '.'));
      const validOptW = Number.isFinite(optW) && optW >= 35 && optW <= 200 ? Math.round(optW * 10) / 10 : null;
      await onComplete({
        name: resolvedName,
        mode,
        start_date: validStartDate,
        goal_strategy: 'calorie_target',
        target_rate_value: isCut ? APP_CONFIG.defaultCutTargetPctPerWeek : APP_CONFIG.defaultGainTargetGramsPerWeek,
        target_calories: validCals,
        initial_tdee_kcal: null,
        target_weight_kg: validOptW,
        target_date: null,
      });
    }
    setStep(1);
    setName('');
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-[#141823] border border-white/10 p-5 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] uppercase tracking-wider font-bold text-[#FF8A4C]">
              {step === 0
                ? `${APP_CONFIG.name} · Kurz-Briefing`
                : `${isFirstSetup ? 'Ersteinrichtung' : 'Neuer Phasen-Block'} · Schritt ${step}/3`}
            </p>
            <h2 className="text-lg font-extrabold text-white mt-0.5">
              {step === 0 && 'Ehrlich gesagt: So funktioniert das hier'}
              {step === 1 && 'Was ist dein Ziel?'}
              {step === 2 && 'Wie willst du steuern?'}
              {step === 3 && 'Dein Plan auf einen Blick'}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition"
            aria-label="Schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Step Indicator Bar (Steps 1..3) */}
        {step > 0 && (
          <div className="grid grid-cols-3 gap-1.5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className={`h-1.5 rounded-full transition-all ${
                  n <= step ? (isCut ? 'flame-gradient' : 'gain-gradient') : 'bg-white/10'
                }`}
              />
            ))}
          </div>
        )}

        {/* STEP 0: HONEST WELCOME BRIEFING FOR NEW ACCOUNTS */}
        {step === 0 && (
          <div className="space-y-3">
            <p className="text-xs text-slate-300 leading-relaxed">
              Diese App ist kein Kalorien-Ratespiel, sondern ein <strong className="text-white">präzises Analyse- & Steuerungstool</strong> für Cut und Maingaining. Sie liefert dir messerscharfe Zahlen – vorausgesetzt, du fütterst sie sauber:
            </p>

            <div className="space-y-2">
              <div className="flex items-start gap-3 rounded-2xl bg-[#0D1017] border border-white/[0.06] p-3">
                <div className="w-8 h-8 rounded-xl bg-[#FF6B35]/15 text-[#FF8A4C] flex items-center justify-center shrink-0">
                  <Scale className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">1. Täglich wiegen & genau tracken</p>
                  <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
                    Morgens nüchtern wiegen + Gesamtkalorien (z. B. aus FatSecret / MyFitnessPal) eintragen. Ohne saubere Daten kann keine Formel zaubern.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl bg-[#0D1017] border border-white/[0.06] p-3">
                <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                  <Calculator className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">2. Nach 14 Tagen kennt sie deinen echten TDEE</p>
                  <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
                    Du kennst deinen Verbrauch noch nicht? Kein Stress – starte mit einem groben Richtwert. Ab Tag 14 berechnet die App deinen echten Verbrauch direkt aus Waage + Kalorien.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl bg-[#0D1017] border border-white/[0.06] p-3">
                <div className="w-8 h-8 rounded-xl bg-teal-500/15 text-teal-300 flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <p className="text-xs font-bold text-white">3. Keine Blackbox – jede Zahl nachprüfbar</p>
                  <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
                    Über jedes <strong className="text-slate-200">(i)</strong>-Icon siehst du die exakte Formel mit deinen echten Live-Werten.
                  </p>
                </div>
              </div>
            </div>

            {(onUploadBackupInstead || onLoadDemoData) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {onUploadBackupInstead && (
                  <button
                    onClick={() => {
                      onClose();
                      onUploadBackupInstead();
                    }}
                    className="w-full py-2.5 px-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] text-xs font-semibold text-slate-300 flex items-center justify-center gap-1.5 transition"
                  >
                    <Upload className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    Backup hochladen
                  </button>
                )}
                {onLoadDemoData && (
                  <button
                    onClick={async () => {
                      await onLoadDemoData();
                      onClose();
                    }}
                    className="w-full py-2.5 px-3 rounded-2xl bg-indigo-500/12 hover:bg-indigo-500/20 border border-indigo-400/25 text-xs font-semibold text-indigo-200 flex items-center justify-center gap-1.5 transition"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                    Demo-Daten testen
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* STEP 1: MODE + NAME + START DATE */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                onClick={() => handleSelectMode('cut')}
                className={`p-4 rounded-2xl border text-left space-y-2 transition ${
                  isCut
                    ? 'bg-[#FF6B35]/15 border-[#FF6B35] ring-1 ring-[#FF6B35]/30'
                    : 'bg-[#0D1017] border-white/[0.07] hover:border-white/20'
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-[#FF6B35]/20 text-[#FF8A4C] flex items-center justify-center">
                  <TrendingDown className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-white">Cut</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Fettabbau im kontrollierten Defizit</p>
                </div>
              </button>

              <button
                onClick={() => handleSelectMode('gain')}
                className={`p-4 rounded-2xl border text-left space-y-2 transition ${
                  !isCut
                    ? 'bg-teal-500/15 border-teal-400 ring-1 ring-teal-400/30'
                    : 'bg-[#0D1017] border-white/[0.07] hover:border-white/20'
                }`}
              >
                <div className="w-9 h-9 rounded-xl bg-teal-500/20 text-teal-300 flex items-center justify-center">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-white">Maingaining</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">Sauberer Aufbau in g/Woche</p>
                </div>
              </button>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1">Name des Blocks</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isCut ? 'z. B. Cut Frühjahr 2027' : 'z. B. Lean Bulk / Maingaining'}
                  className="w-full h-11 rounded-2xl bg-[#0D1017] border border-white/[0.08] px-3.5 text-sm text-white focus:outline-none focus:border-[#FF6B35]/60"
                />
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1">Startdatum (TT.MM.JJJJ)</label>
                <DateInputDe
                  value={startDate}
                  onChange={setStartDate}
                  className="h-11 rounded-2xl bg-[#0D1017] border border-white/[0.08] px-3.5 text-sm text-white focus:outline-none focus:border-[#FF6B35]/60"
                />
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: EITHER DATE+WEIGHT OR FIXED CALORIES (NEVER BOTH!) */}
        {step === 2 && (
          <div className="space-y-4">
            <p className="text-xs text-slate-400 leading-relaxed">
              Wähle <strong className="text-white">entweder</strong> ein Datums- & Gewichtsziel{' '}
              <strong className="text-white">oder</strong> ein festes Kalorienziel – den jeweils anderen Wert berechnet dir die App automatisch.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setStrategy('date_target')}
                className={`p-3 rounded-2xl border text-left transition ${
                  strategy === 'date_target'
                    ? 'bg-[#FF6B35]/15 border-[#FF6B35] text-white'
                    : 'bg-[#0D1017] border-white/[0.07] text-slate-400 hover:text-white'
                }`}
              >
                <Target className="w-4 h-4 text-[#FF8A4C] mb-1.5" />
                <p className="text-xs font-extrabold">Zielgewicht & Datum</p>
                <p className="text-[10px] opacity-75 mt-0.5">App berechnet nötiges Defizit & kcal</p>
              </button>

              <button
                onClick={() => setStrategy('calorie_target')}
                className={`p-3 rounded-2xl border text-left transition ${
                  strategy === 'calorie_target'
                    ? 'bg-amber-500/15 border-amber-400 text-white'
                    : 'bg-[#0D1017] border-white/[0.07] text-slate-400 hover:text-white'
                }`}
              >
                <Flame className="w-4 h-4 text-amber-400 mb-1.5" />
                <p className="text-xs font-extrabold">Festes Kalorienziel</p>
                <p className="text-[10px] opacity-75 mt-0.5">App projiziert dein Zieldatum</p>
              </button>
            </div>

            {strategy === 'date_target' ? (
              <div className="space-y-3 rounded-2xl bg-[#0D1017] border border-white/[0.06] p-3.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="text-[11px] font-semibold text-slate-400 block mb-1">Zielgewicht (kg)</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={targetWeight}
                      onChange={(e) => setTargetWeight(e.target.value)}
                      placeholder="75,0"
                      className="w-full h-10 rounded-xl bg-[#151922] border border-white/10 px-3 text-sm font-bold text-white tabular-nums focus:outline-none focus:border-[#FF6B35]"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-slate-400 block mb-1">Zieldatum</label>
                    <DateInputDe
                      value={targetDate}
                      onChange={setTargetDate}
                      placeholder="01.04.2027"
                      className="h-10 rounded-xl bg-[#151922] border border-white/10 px-2.5 text-xs font-bold text-white focus:outline-none focus:border-[#FF6B35]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold text-slate-400">
                      Geschätzter Start-TDEE (Tag 1–13)
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowEstimator((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#FF8A4C] hover:underline"
                    >
                      <HelpCircle className="w-3 h-3" /> Weiß ich nicht
                    </button>
                  </div>
                  <input
                    type="number"
                    value={initialTdee}
                    onChange={(e) => setInitialTdee(e.target.value)}
                    placeholder="2600"
                    className="w-full h-10 rounded-xl bg-[#151922] border border-white/10 px-3 text-sm font-bold text-white tabular-nums focus:outline-none focus:border-[#FF6B35]"
                  />
                </div>

                {previewDailyDeficit !== null && (
                  <div className="rounded-xl bg-[#FF6B35]/10 border border-[#FF6B35]/25 px-3 py-2 text-xs text-slate-200 tabular-nums">
                    Ergibt{' '}
                    <strong className="text-[#FF8A4C]">
                      {previewDailyDeficit > 0 ? '+' : ''}
                      {previewDailyDeficit} kcal/Tag
                    </strong>
                    {previewCalculatedCals ? (
                      <>
                        {' '}
                        → ca. <strong className="text-white">{previewCalculatedCals} kcal/Tag</strong> Zufuhr
                      </>
                    ) : null}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3 rounded-2xl bg-[#0D1017] border border-white/[0.06] p-3.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-semibold text-slate-400">Tägliches Kalorienziel (kcal)</label>
                    <button
                      type="button"
                      onClick={() => setShowEstimator((v) => !v)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:underline"
                    >
                      <HelpCircle className="w-3 h-3" /> Groben Startwert schätzen
                    </button>
                  </div>
                  <input
                    type="number"
                    value={targetCalories}
                    onChange={(e) => setTargetCalories(e.target.value)}
                    placeholder={isCut ? '2200' : '2900'}
                    className="w-full h-11 rounded-xl bg-[#151922] border border-white/10 px-3 text-base font-extrabold text-white tabular-nums focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-semibold text-slate-400 block mb-1">
                    Optionales Zielgewicht (kg · für Kurven-Prognose, ohne fixes Datum)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={optTargetWeight}
                    onChange={(e) => setOptTargetWeight(e.target.value)}
                    placeholder={isCut ? 'z. B. 75,0 (optional)' : 'z. B. 84,0 (optional)'}
                    className="w-full h-10 rounded-xl bg-[#151922] border border-white/10 px-3 text-sm font-bold text-white tabular-nums focus:outline-none focus:border-white/30"
                  />
                </div>
              </div>
            )}

            {/* Collapsible 2-Second Beginner TDEE Estimator */}
            {showEstimator && (
              <div className="rounded-2xl bg-indigo-500/10 border border-indigo-400/25 p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-indigo-200">Schnell-Schätzung (nur als Startwert für Tag 1–13)</p>
                <div className="flex items-center gap-2">
                  <div className="w-24">
                    <label className="text-[10px] text-slate-400 block mb-1">Gewicht (kg)</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={estWeightKg}
                      onChange={(e) => {
                        setEstWeightKg(e.target.value);
                        applyEstimatedTdee(e.target.value, estFactor);
                      }}
                      className="w-full h-9 rounded-xl bg-[#0D1017] border border-white/10 px-2.5 text-xs font-bold text-white tabular-nums"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="text-[10px] text-slate-400 block mb-1">Alltag & Sport</label>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          [29, 'Wenig'],
                          [32, 'Normal'],
                          [35, 'Sehr aktiv'],
                        ] as [29 | 32 | 35, string][]
                      ).map(([f, lbl]) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => {
                            setEstFactor(f);
                            applyEstimatedTdee(estWeightKg, f);
                          }}
                          className={`h-9 rounded-xl text-[11px] font-bold transition ${
                            estFactor === f
                              ? 'bg-indigo-400 text-[#0C0E13]'
                              : 'bg-[#0D1017] text-slate-300 hover:bg-white/10'
                          }`}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <p className="text-[10px] text-indigo-200/80 leading-relaxed">
                  Faustregel ({estFactor} kcal/kg). Keine Sorge, wenn es ±200 kcal daneben liegt – nach 14 Tagen sauberem Tracking ersetzt dein echter TDEE diesen Wert automatisch.
                </p>
              </div>
            )}
          </div>
        )}

        {/* STEP 3: SUMMARY & LAUNCH */}
        {step === 3 && (
          <div className="space-y-3.5">
            <div className={`rounded-2xl p-4 space-y-2.5 ${isCut ? 'ember-hero-cut' : 'ember-hero-gain'}`}>
              <div className="flex items-center gap-2">
                <Sparkles className={`w-4 h-4 ${isCut ? 'text-[#FF8A4C]' : 'text-teal-300'}`} />
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  {isCut ? 'Cut' : 'Gain / Maingaining'}
                </span>
              </div>
              <p className="text-lg font-extrabold text-white">
                {name.trim() || (isCut ? 'Cut' : 'Maingaining')}
              </p>
              <div className="space-y-1 text-xs text-slate-300 tabular-nums">
                <p>
                  Start: <strong className="text-white">{formatDateDe(validStartDate)}</strong> (nach oben offen)
                </p>
                {strategy === 'date_target' ? (
                  <>
                    <p>
                      Zielplan:{' '}
                      <strong className="text-white">
                        {validWeight ? `${validWeight.toFixed(1).replace('.', ',')} kg` : '—'}
                      </strong>
                      {validTargetDate ? ` bis ${formatDateDe(validTargetDate)}` : ''}
                    </p>
                    <p>
                      Steuerung:{' '}
                      <strong className="text-[#FF8A4C]">Kalorienziel wird aus Zieldatum & TDEE berechnet</strong>
                      {previewCalculatedCals ? ` (Start ~${previewCalculatedCals} kcal/Tag)` : ''}
                    </p>
                  </>
                ) : (
                  <>
                    <p>
                      Kalorienziel: <strong className="text-amber-300">{validCals ?? '—'} kcal/Tag</strong>
                    </p>
                    <p>
                      Steuerung:{' '}
                      <strong className="text-white">Zieldatum wird dynamisch aus deiner Kurve projiziert</strong>
                    </p>
                  </>
                )}
              </div>
            </div>

            {!isFirstSetup && (
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Dein bisheriger Block wird automatisch abgeschlossen und bleibt komplett in deiner Phasen-Historie erhalten.
              </p>
            )}
          </div>
        )}

        {/* Footer Navigation */}
        <div className="flex items-center gap-2 pt-1">
          {step === 0 ? (
            <button
              onClick={() => setStep(1)}
              className="w-full py-3 rounded-2xl flame-gradient text-xs font-extrabold text-white inline-flex items-center justify-center gap-1.5 shadow-lg transition"
            >
              Verstanden · Ersten Block einrichten <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <>
              {step > 1 || isFirstSetup ? (
                <button
                  onClick={() => setStep((s) => (s === 3 ? 2 : s === 2 ? 1 : 0))}
                  className="px-4 py-3 rounded-2xl bg-white/[0.06] hover:bg-white/10 text-xs font-bold text-slate-200 inline-flex items-center gap-1 transition"
                >
                  <ArrowLeft className="w-4 h-4" /> Zurück
                </button>
              ) : (
                <button
                  onClick={onClose}
                  className="px-4 py-3 rounded-2xl bg-white/[0.05] text-xs font-semibold text-slate-400 hover:text-white transition"
                >
                  Abbrechen
                </button>
              )}

              {step < 3 ? (
                <button
                  onClick={() => setStep((s) => (s === 1 ? 2 : 3))}
                  className={`flex-1 py-3 rounded-2xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-lg transition ${
                    isCut ? 'flame-gradient text-white' : 'gain-gradient text-[#0C0E13]'
                  }`}
                >
                  Weiter <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={handleSubmit}
                  className={`flex-1 py-3 rounded-2xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-lg transition ${
                    isCut ? 'flame-gradient text-white' : 'gain-gradient text-[#0C0E13]'
                  }`}
                >
                  <Check className="w-4 h-4" /> Block starten
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
