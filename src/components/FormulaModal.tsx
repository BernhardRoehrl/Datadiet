import { Calculator, X, AlertCircle } from 'lucide-react';
import type { FormulaBreakdown } from '../types/models';

interface FormulaModalProps {
  breakdown: FormulaBreakdown | null;
  onClose: () => void;
}

export function FormulaModal({ breakdown, onClose }: FormulaModalProps) {
  if (!breakdown) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-[#161B26] border border-white/10 p-5 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-[#FF6B35]/15 text-[#FF8A4C] flex items-center justify-center">
              <Calculator className="w-5 h-5" />
            </div>
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">Formel-Inspector</p>
              <h3 className="text-base font-bold text-white leading-tight">{breakdown.title}</h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 transition"
            aria-label="Schließen"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm font-medium text-slate-200">{breakdown.summary}</p>

        <div className="rounded-2xl bg-[#0D1017] border border-white/[0.06] px-3.5 py-2.5">
          <p className="text-[11px] uppercase tracking-wider text-slate-500 mb-1">Formel</p>
          <p className="font-mono text-xs text-[#FF8A4C] leading-relaxed">{breakdown.formula}</p>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] uppercase tracking-wider text-slate-500 font-semibold">Live-Rechnung</p>
          <ul className="space-y-1.5">
            {breakdown.steps.map((step, idx) => (
              <li
                key={idx}
                className="text-xs text-slate-300 bg-white/[0.03] border border-white/[0.04] rounded-xl px-3 py-2 font-mono leading-relaxed"
              >
                {step}
              </li>
            ))}
          </ul>
        </div>

        {breakdown.caveat && (
          <div className="flex items-start gap-2.5 rounded-2xl bg-amber-500/10 border border-amber-400/20 p-3 text-xs text-amber-200/90 leading-relaxed">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>{breakdown.caveat}</span>
          </div>
        )}

        <button
          onClick={onClose}
          className="w-full py-2.5 rounded-2xl bg-white/8 hover:bg-white/12 text-sm font-semibold text-white transition"
        >
          Verstanden
        </button>
      </div>
    </div>
  );
}
