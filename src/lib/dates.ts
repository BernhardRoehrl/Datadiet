/**
 * Local-date helpers using strict YYYY-MM-DD strings (immune to UTC timezone shifts).
 */

export function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayIso(): string {
  return toIsoDate(new Date());
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0, 0);
}

export function addDays(iso: string, deltaDays: number): string {
  const dt = parseIsoDate(iso);
  dt.setDate(dt.getDate() + deltaDays);
  return toIsoDate(dt);
}

export function diffDays(startIso: string, endIso: string): number {
  const a = parseIsoDate(startIso).getTime();
  const b = parseIsoDate(endIso).getTime();
  return Math.round((b - a) / 86400000);
}

export function formatShortDe(iso: string): string {
  const [, m, d] = iso.split('-');
  if (!m || !d) return iso;
  return `${d}.${m}.`;
}

export function formatDateDe(iso: string): string {
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}.${m}.${y}`;
}

export function formatFullDe(iso: string): string {
  const dt = parseIsoDate(iso);
  const weekday = dt.toLocaleDateString('de-DE', { weekday: 'short' });
  return `${weekday}, ${formatDateDe(iso)}`;
}

/**
 * Parses European dd.mm.yyyy (also accepts d.m.yyyy or ISO yyyy-mm-dd) to YYYY-MM-DD.
 * Returns null if invalid.
 */
export function parseDeDateToIso(input: string): string | null {
  const s = input.trim();
  if (!s) return null;

  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const year = Number(s.slice(0, 4));
    if (year < 2000 || year > 2100) return null;
    const dt = parseIsoDate(s);
    return toIsoDate(dt) === s ? s : null;
  }

  const m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2000 || year > 2100) return null;

  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const check = parseIsoDate(iso);
  return toIsoDate(check) === iso ? iso : null;
}

export function excelSerialToIso(serial: number): string {
  // Excel epoch: 1899-12-30
  const utcMs = Date.UTC(1899, 11, 30) + Math.round(serial) * 86400000;
  const dt = new Date(utcMs);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateDateRange(startIso: string, endIso: string): string[] {
  const result: string[] = [];
  const total = diffDays(startIso, endIso);
  for (let i = 0; i <= total; i++) {
    result.push(addDays(startIso, i));
  }
  return result;
}
