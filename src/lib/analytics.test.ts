import { describe, expect, it } from 'vitest';
import { computeAnalytics } from './analytics';
import type { DailyLog, Phase } from '../types/models';

const cutPhase: Phase = {
  id: 'p1',
  name: 'Cut Test',
  mode: 'cut',
  start_date: '2026-01-01',
  end_date: null,
  target_rate_value: -0.5,
  target_rate_unit: 'pct_per_week',
  target_calories: 2200,
  updated_at: '2026-01-01T00:00:00Z',
};

const gainPhase: Phase = {
  id: 'p2',
  name: 'Maingaining',
  mode: 'gain',
  start_date: '2026-01-01',
  end_date: null,
  target_rate_value: 100,
  target_rate_unit: 'g_per_week',
  target_calories: 2900,
  updated_at: '2026-01-01T00:00:00Z',
};

describe('Analytics Engine', () => {
  it('handles missing days without counting 0 kcal or breaking trend/TDEE', () => {
    const logs: DailyLog[] = [];
    // 20 days losing ~0.07 kg/day (approx -500 kcal deficit) while eating 2100 kcal, with 3 gap days
    for (let i = 0; i < 20; i++) {
      const day = String(i + 1).padStart(2, '0');
      const isGap = i === 5 || i === 6 || i === 12;
      logs.push({
        date: `2026-01-${day}`,
        weight_kg: isGap ? null : Number((85.0 - i * 0.07).toFixed(2)),
        calories: isGap ? null : 2100,
        calories_estimated: false,
        waist_cm: null,
        note: null,
        updated_at: '2026-01-20T00:00:00Z',
      });
    }

    const res = computeAnalytics(logs, [], cutPhase, 14);
    expect(res.latestTrendKg).not.toBeNull();
    expect(res.avgCaloriesKcal).toBe(2100); // Gaps NEVER counted as 0 kcal!
    expect(res.physicalBalanceKcal).toBeLessThan(-300);
    expect(res.tdeeKcal).toBeGreaterThan(2400);
    expect(res.tdeeKcal).toBeLessThan(2800);
    expect(res.plateau.level).toBe('on_track');
  });

  it('detects recomp / water retention when scale stalls in Cut but waist drops', () => {
    const logs: DailyLog[] = [];
    for (let i = 0; i < 18; i++) {
      const day = String(i + 1).padStart(2, '0');
      logs.push({
        date: `2026-02-${day}`,
        weight_kg: 82.0, // completely flat scale
        calories: 2150,
        calories_estimated: false,
        waist_cm: i === 2 ? 84.5 : i === 17 ? 83.2 : null, // -1.3 cm waist drop!
        note: null,
        updated_at: '2026-02-18T00:00:00Z',
      });
    }

    const res = computeAnalytics(logs, [], cutPhase, 14);
    expect(res.plateau.level).toBe('recomp_hint');
    expect(res.plateau.waistDeltaCm).toBe(-1.3);
  });

  it('flags too-fast weight gain in Maingaining mode using grams/week', () => {
    const logs: DailyLog[] = [];
    for (let i = 0; i < 20; i++) {
      const day = String(i + 1).padStart(2, '0');
      // Gaining ~0.06 kg/day = ~420 g/week (way above 100 g/week target)
      logs.push({
        date: `2026-03-${day}`,
        weight_kg: Number((80.0 + i * 0.06).toFixed(2)),
        calories: 3200,
        calories_estimated: false,
        waist_cm: null,
        note: null,
        updated_at: '2026-03-20T00:00:00Z',
      });
    }

    const res = computeAnalytics(logs, [], gainPhase, 14);
    expect(res.weeklyRateGrams).toBeGreaterThan(250);
    expect(res.plateau.level).toBe('too_fast');
  });

  it('computes GoalPlan cleanly and gates fresh phase against pre-cut days', () => {
    const active: Phase = {
      id: 'cut-fresh',
      name: 'Fresh Cut',
      mode: 'cut',
      start_date: '2026-12-16',
      end_date: null,
      goal_strategy: 'date_target',
      target_rate_value: -0.6,
      target_rate_unit: 'pct_per_week',
      target_calories: null,
      initial_tdee_kcal: 2700,
      target_weight_kg: 75,
      target_date: '2027-04-01',
      updated_at: '2026-12-20T00:00:00Z',
    };

    const logs: DailyLog[] = [
      { date: '2026-12-01', weight_kg: 82.1, calories: null, calories_estimated: false, waist_cm: null, note: null, updated_at: '2026-12-20T00:00:00Z' },
      { date: '2026-12-13', weight_kg: 83.4, calories: null, calories_estimated: false, waist_cm: null, note: null, updated_at: '2026-12-20T00:00:00Z' },
      { date: '2026-12-14', weight_kg: 82.5, calories: null, calories_estimated: false, waist_cm: null, note: null, updated_at: '2026-12-20T00:00:00Z' },
      { date: '2026-12-15', weight_kg: 82.2, calories: null, calories_estimated: false, waist_cm: null, note: null, updated_at: '2026-12-20T00:00:00Z' },
      { date: '2026-12-16', weight_kg: 81.8, calories: 2310, calories_estimated: false, waist_cm: null, note: null, updated_at: '2026-12-20T00:00:00Z' },
      { date: '2026-12-17', weight_kg: 82.8, calories: 2535, calories_estimated: false, waist_cm: null, note: null, updated_at: '2026-12-20T00:00:00Z' },
      { date: '2026-12-18', weight_kg: 81.9, calories: 1776, calories_estimated: false, waist_cm: null, note: null, updated_at: '2026-12-20T00:00:00Z' },
      { date: '2026-12-19', weight_kg: 82.1, calories: 2180, calories_estimated: false, waist_cm: null, note: null, updated_at: '2026-12-20T00:00:00Z' },
      { date: '2026-12-20', weight_kg: 81.8, calories: 2081, calories_estimated: false, waist_cm: null, note: null, updated_at: '2026-12-20T00:00:00Z' },
    ];

    const res = computeAnalytics(logs, [], active, 14);

    expect(res.goalPlan).not.toBeNull();
    // Start EWMA entering 16.12 reflects pre-cut baseline (> 82.1 kg), NOT the single-day 81.8 dip
    expect(res.goalPlan!.startWeightKg).toBeGreaterThan(82.1);
    expect(res.goalPlan!.targetWeightKg).toBe(75);
    expect(res.goalPlan!.requiredDailyBalanceKcal).toBeLessThan(-450);
    expect(res.goalPlan!.requiredDailyBalanceKcal).toBeGreaterThan(-650);
    // Only 5 days into Cut -> NO pre-cut distortion on Tempo, Balance, TDEE, or Plateau!
    expect(res.phaseDayCount).toBe(5);
    expect(res.isProvisionalWindow).toBe(false);
    expect(res.weeklyRateGrams).toBeNull();
    expect(res.physicalBalanceKcal).toBeNull();
    expect(res.tdeeKcal).toBeNull();
    expect(res.plateau.level).toBe('insufficient_data');

    // Add days 6..8 (8 days into Cut -> provisional early tendency activates without triggering red plateau alarm!)
    const logs8: DailyLog[] = [
      ...logs,
      { date: '2026-12-21', weight_kg: 81.7, calories: 2220, calories_estimated: false, waist_cm: null, note: null, updated_at: '2026-12-23T00:00:00Z' },
      { date: '2026-12-22', weight_kg: 81.6, calories: 2200, calories_estimated: false, waist_cm: null, note: null, updated_at: '2026-12-23T00:00:00Z' },
      { date: '2026-12-23', weight_kg: 81.5, calories: 2250, calories_estimated: false, waist_cm: null, note: null, updated_at: '2026-12-23T00:00:00Z' },
    ];
    const res8 = computeAnalytics(logs8, [], active, 14);
    expect(res8.phaseDayCount).toBe(8);
    expect(res8.isProvisionalWindow).toBe(true);
    expect(res8.weeklyRateGrams).not.toBeNull();
    expect(res8.physicalBalanceKcal).not.toBeNull();
    expect(res8.tdeeKcal).not.toBeNull();
    expect(res8.plateau.level).toBe('insufficient_data'); // Calm early tendency, NO false red alarm yet!
  });
});
