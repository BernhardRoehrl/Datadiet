export const APP_CONFIG = {
  name: 'DataDiet',
  subtitle: 'Barely Invested',
  version: '1.0.0',
  ewmaAlpha: 0.15, // Trend(t) = 0.85 * Trend(t-1) + 0.15 * Weight(t)
  kcalPerKg: 7700,
  defaultCutTargetPctPerWeek: -0.5, // -0.5% BW/week
  defaultGainTargetGramsPerWeek: 100, // +100 g/week
  defaultComplianceToleranceKcal: 120,
  commuteBikeStepsPerMin: 110, // Alltagsradeln (~4 METs) -> NEAT-Schritte/min (0 AU Trainingsload)
} as const;
