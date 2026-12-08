import type { DailyLog, Habit } from '../types';

export function getDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function getPreviousMonthKey(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  let y = Number(yStr);
  let m = Number(mStr) - 1;
  if (m < 1) {
    m = 12;
    y -= 1;
  }
  return `${y}-${String(m).padStart(2, '0')}`;
}

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split('-');
  const d = new Date(Number(yStr), Number(mStr) - 1, 1);
  return d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export function getRecentMonthKeys(count: number = 6): string[] {
  const keys: string[] = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.push(getMonthKey(d));
  }
  return keys;
}

export function getLastNDaysKeys(n: number, endDate: Date = new Date()): string[] {
  const keys: string[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(endDate);
    d.setDate(d.getDate() - i);
    keys.push(getDateKey(d));
  }
  return keys;
}

export function computeStreak(logsByDate: Record<string, DailyLog>, todayKey: string): number {
  let streak = 0;
  const startDate = new Date(todayKey + 'T12:00:00');

  // If today already has >= 1 completed habit (or >= 50% completion), include today; otherwise check from yesterday
  const todayLog = logsByDate[todayKey];
  const includeToday = Boolean(todayLog && todayLog.completedCount > 0);
  if (!includeToday) {
    startDate.setDate(startDate.getDate() - 1);
  }

  for (let i = 0; i < 3650; i++) {
    const d = new Date(startDate);
    d.setDate(d.getDate() - i);
    const key = getDateKey(d);
    const log = logsByDate[key];
    if (log && log.completedCount > 0) {
      streak += 1;
    } else {
      break;
    }
  }
  return streak;
}

export interface MonthlyMetrics {
  completionPct: number;
  consistencyScore: number;
  totalCompleted: number;
  activeDays: number;
}

/**
 * Computes fair monthly metrics using ONLY non-future saved logs for the specified monthKey.
 */
export function computeMonthlyMetrics(
  logs: DailyLog[],
  monthKey: string,
  todayKey: string,
  userCreatedDateKey?: string
): MonthlyMetrics {
  // Never count future dates
  const validLogs = logs.filter(
    (log) => log.monthKey === monthKey && log.dateKey <= todayKey && log.totalCount > 0
  );

  if (validLogs.length === 0) {
    return {
      completionPct: 0,
      consistencyScore: 0,
      totalCompleted: 0,
      activeDays: 0,
    };
  }

  const totalCompleted = validLogs.reduce((sum, l) => sum + l.completedCount, 0);
  const activeLogs = validLogs.filter((l) => l.completedCount > 0);
  const activeDays = activeLogs.length;

  const avgPct = Math.round(
    validLogs.reduce((sum, l) => sum + l.completionPct, 0) / validLogs.length
  );

  // Elapsed days in month (handling mid-month joiners fairly without counting future dates)
  const currentMonthKey = todayKey.slice(0, 7);
  const [yr, mo] = monthKey.split('-').map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();
  const maxDayOfMonth =
    monthKey === currentMonthKey
      ? Number(todayKey.slice(8, 10))
      : monthKey < currentMonthKey
      ? daysInMonth
      : 0;

  let startDay = 1;
  if (userCreatedDateKey && userCreatedDateKey.slice(0, 7) === monthKey) {
    startDay = Math.max(1, Number(userCreatedDateKey.slice(8, 10)));
  }

  const eligibleDays = Math.max(1, maxDayOfMonth - startDay + 1);
  const participationRatio = Math.min(1, activeDays / eligibleDays);
  const consistencyScore = Math.min(
    100,
    Math.max(0, Math.round(avgPct * 0.7 + participationRatio * 100 * 0.3))
  );

  return {
    completionPct: Math.min(100, Math.max(0, avgPct)),
    consistencyScore,
    totalCompleted,
    activeDays,
  };
}

export function formatReminderMessage(
  template: string | undefined,
  stats: { total: number; completed: number; pending: number; pct: number }
): string {
  const base =
    template && template.trim()
      ? template
      : 'DailyTrack reminder: {completed}/{total} habits completed ({pct}%). {pending} pending.';
  return base
    .replace(/\{total\}/g, String(stats.total))
    .replace(/\{completed\}/g, String(stats.completed))
    .replace(/\{pending\}/g, String(stats.pending))
    .replace(/\{pct\}/g, String(stats.pct));
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
}

export function getBestHabitStat(
  habits: Habit[],
  logs: DailyLog[]
): { title: string; count: number } | null {
  if (habits.length === 0 || logs.length === 0) return null;
  const counts: Record<string, number> = {};
  for (const log of logs) {
    for (const id of log.completedHabitIds) {
      counts[id] = (counts[id] || 0) + 1;
    }
  }
  let bestId = '';
  let bestCount = 0;
  for (const h of habits) {
    const c = counts[h.id] || 0;
    if (c > bestCount) {
      bestCount = c;
      bestId = h.id;
    }
  }
  if (!bestId || bestCount === 0) return null;
  const found = habits.find((h) => h.id === bestId);
  return found ? { title: found.title, count: bestCount } : null;
}

export function getMostConsistentWeekday(logs: DailyLog[]): { day: string; avgPct: number } | null {
  const valid = logs.filter((l) => l.totalCount > 0 && l.completedCount > 0);
  if (valid.length === 0) return null;
  const buckets: Record<number, { sum: number; count: number }> = {};
  for (const log of valid) {
    const d = new Date(log.dateKey + 'T12:00:00');
    const dow = d.getDay();
    if (!buckets[dow]) buckets[dow] = { sum: 0, count: 0 };
    buckets[dow].sum += log.completionPct;
    buckets[dow].count += 1;
  }
  const names = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  let bestDay = '';
  let bestAvg = -1;
  for (const [dowStr, val] of Object.entries(buckets)) {
    const avg = Math.round(val.sum / val.count);
    if (avg > bestAvg) {
      bestAvg = avg;
      bestDay = names[Number(dowStr)];
    }
  }
  return bestDay ? { day: bestDay, avgPct: bestAvg } : null;
}
