import { ClipboardCheck, Flame, TrendingUp, CalendarDays, Layers } from 'lucide-react';

export type AppTab = 'today' | 'trend' | 'analytics' | 'history' | 'phases';

interface BottomNavProps {
  active: AppTab;
  onChange: (tab: AppTab) => void;
  phaseMode: 'cut' | 'gain';
}

const ITEMS: { id: AppTab; label: string; icon: typeof Flame }[] = [
  { id: 'trend', label: 'Übersicht', icon: Flame },
  { id: 'today', label: 'Check-In', icon: ClipboardCheck },
  { id: 'analytics', label: 'Analyse', icon: TrendingUp },
  { id: 'history', label: 'Verlauf', icon: CalendarDays },
  { id: 'phases', label: 'Phasen', icon: Layers },
];

export function BottomNav({ active, onChange, phaseMode }: BottomNavProps) {
  const activeColor = phaseMode === 'cut' ? 'text-[#FF7A45]' : 'text-[#2DD4BF]';
  const activeBg = phaseMode === 'cut' ? 'bg-[#FF6B35]/15' : 'bg-[#2DD4BF]/15';

  return (
    <nav className="fixed bottom-0 inset-x-0 z-40 pointer-events-none px-2.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-4">
      <div className="pointer-events-auto max-w-lg mx-auto rounded-3xl bg-[#131722]/90 backdrop-blur-xl border border-white/[0.08] shadow-2xl px-1.5 py-1.5 grid grid-cols-5 gap-0.5">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onChange(item.id)}
              className={`flex flex-col items-center justify-center gap-1 py-2 rounded-2xl transition-all duration-200 ${
                isActive ? `${activeBg} ${activeColor}` : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className={`w-5 h-5 ${isActive ? 'scale-105' : ''} transition-transform`} />
              <span className="text-[10px] font-semibold tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
