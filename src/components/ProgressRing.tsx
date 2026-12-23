import React from 'react';

interface ProgressRingProps {
  /** 0 to 100 */
  percent: number;
  size?: number;
  strokeWidth?: number;
  accent?: 'flame' | 'emerald' | 'amber' | 'rose';
  children?: React.ReactNode;
}

const ACCENT_COLORS = {
  flame: { start: '#FF8A4C', end: '#FF4D6D', glow: 'rgba(255, 107, 53, 0.35)' },
  emerald: { start: '#34D399', end: '#2DD4BF', glow: 'rgba(45, 212, 191, 0.32)' },
  amber: { start: '#FBBF24', end: '#F59E0B', glow: 'rgba(251, 191, 36, 0.30)' },
  rose: { start: '#FB7185', end: '#F43F5E', glow: 'rgba(251, 113, 133, 0.32)' },
};

export function ProgressRing({
  percent,
  size = 96,
  strokeWidth = 8,
  accent = 'flame',
  children,
}: ProgressRingProps) {
  const clamped = Math.max(0, Math.min(100, percent));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;
  const gradId = React.useId();
  const colors = ACCENT_COLORS[accent];

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90 overflow-visible">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={colors.start} />
            <stop offset="100%" stopColor={colors.end} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{
            transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1)',
            filter: `drop-shadow(0 0 8px ${colors.glow})`,
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}
