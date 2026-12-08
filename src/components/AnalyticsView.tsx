import React, { useMemo, useState } from 'react';
import { Award, CalendarCheck, Flame, TrendingUp, TrendingDown } from 'lucide-react';
import type { DailyLog, Habit } from '../types';
import {
  computeMonthlyMetrics,
  formatMonthLabel,
  getBestHabitStat,
  getLastNDaysKeys,
  getMonthKey,
  getMostConsistentWeekday,
  getPreviousMonthKey,
} from '../lib/dateUtils';
import { InteractiveBarChart, ChartPoint } from './Charts';

interface AnalyticsViewProps {
  habits: Habit[];
  logs: DailyLog[];
  logsByDate: Record<string, DailyLog>;
  todayKey: string;
  currentStreak: number;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  habits,
  logs,
  logsByDate,
  todayKey,
  currentStreak,
}) => {
  const [chartMode, setChartMode] = useState<'weekly' | 'monthly'>('weekly');
  const currentMonthKey = getMonthKey();
  const prevMonthKey = getPreviousMonthKey(currentMonthKey);

  const todayLog = logsByDate[todayKey];
  const todayPct = todayLog?.completionPct ?? 0;

  const totalCompletedAllTime = useMemo(
    () => logs.reduce((acc, l) => acc + l.completedCount, 0),
    [logs]
  );

  const bestHabit = useMemo(() => getBestHabitStat(habits, logs), [habits, logs]);
  const mostConsistentDay = useMemo(() => getMostConsistentWeekday(logs), [logs]);

  const currentMonthStats = useMemo(
    () => computeMonthlyMetrics(logs, currentMonthKey, todayKey),
    [logs, currentMonthKey, todayKey]
  );
  const prevMonthStats = useMemo(
    () => computeMonthlyMetrics(logs, prevMonthKey, todayKey),
    [logs, prevMonthKey, todayKey]
  );

  const monthDelta = currentMonthStats.completionPct - prevMonthStats.completionPct;

  const weeklyChartData: ChartPoint[] = useMemo(() => {
    const keys = getLastNDaysKeys(7, new Date(todayKey + 'T12:00:00'));
    return keys.map((k) => {
      const d = new Date(k + 'T12:00:00');
      const log = logsByDate[k];
      return {
        label: d.toLocaleDateString(undefined, { weekday: 'short' }),
        fullLabel: d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' }),
        value: log?.completionPct ?? 0,
        subtitle: log ? `${log.completedCount}/${log.totalCount} habits` : 'No log',
      };
    });
  }, [logsByDate, todayKey]);

  const monthlyChartData: ChartPoint[] = useMemo(() => {
    const keys = getLastNDaysKeys(30, new Date(todayKey + 'T12:00:00'));
    return keys.map((k) => {
      const d = new Date(k + 'T12:00:00');
      const log = logsByDate[k];
      return {
        label: String(d.getDate()),
        fullLabel: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
        value: log?.completionPct ?? 0,
        subtitle: log ? `${log.completedCount}/${log.totalCount} habits` : 'No log',
      };
    });
  }, [logsByDate, todayKey]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Weekly &amp; Monthly Analytics
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Performance insights computed directly from your preserved daily habit logs.
          </p>
        </div>
      </div>

      {/* 4 Key KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Today&apos;s Completion</div>
          <div className="font-mono-num text-3xl font-bold text-emerald-700 dark:text-emerald-400 mt-1">
            {todayPct}%
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {todayLog ? `${todayLog.completedCount}/${todayLog.totalCount} habits` : 'No habits checked yet'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Completed Habits</div>
          <div className="font-mono-num text-3xl font-bold text-slate-900 dark:text-slate-100 mt-1">
            {totalCompletedAllTime}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Across {logs.length} recorded day{logs.length === 1 ? '' : 's'}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Current Streak</div>
          <div className="font-mono-num text-3xl font-bold text-slate-900 dark:text-slate-100 mt-1 inline-flex items-center gap-1.5">
            <Flame className="w-6 h-6 text-amber-500" />
            {currentStreak}d
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Consecutive active days
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">vs. Previous Month</div>
          <div className="font-mono-num text-3xl font-bold text-slate-900 dark:text-slate-100 mt-1 inline-flex items-center gap-1.5">
            {prevMonthStats.activeDays === 0 ? (
              <span className="text-slate-400">—</span>
            ) : monthDelta >= 0 ? (
              <>
                <TrendingUp className="w-5 h-5 text-emerald-600" />
                <span className="text-emerald-700 dark:text-emerald-400">+{monthDelta}%</span>
              </>
            ) : (
              <>
                <TrendingDown className="w-5 h-5 text-rose-600" />
                <span className="text-rose-600 dark:text-rose-400">{monthDelta}%</span>
              </>
            )}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {prevMonthStats.activeDays === 0
              ? `No ${formatMonthLabel(prevMonthKey)} baseline yet`
              : `${formatMonthLabel(prevMonthKey)}: ${prevMonthStats.completionPct}%`}
          </div>
        </div>
      </div>

      {/* Interactive Performance Chart */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              {chartMode === 'weekly' ? 'Last 7 Days Performance' : 'Last 30 Days Performance'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Daily completion percentage across your active habit schedule.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl self-start">
            <button
              type="button"
              onClick={() => setChartMode('weekly')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                chartMode === 'weekly'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Weekly (7d)
            </button>
            <button
              type="button"
              onClick={() => setChartMode('monthly')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                chartMode === 'monthly'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Monthly (30d)
            </button>
          </div>
        </div>

        <InteractiveBarChart
          data={chartMode === 'weekly' ? weeklyChartData : monthlyChartData}
          height={230}
        />
      </section>

      {/* Best Habit & Most Consistent Day + Month Comparison */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center gap-2.5 mb-3">
            <Award className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Best-Performing Habit
            </h3>
          </div>
          {bestHabit ? (
            <div>
              <div className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {bestHabit.title}
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Completed <span className="font-mono-num font-semibold">{bestHabit.count}</span>{' '}
                time{bestHabit.count === 1 ? '' : 's'} across your logged history.
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Complete habits over one or more days to identify your top performer.
            </p>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center gap-2.5 mb-3">
            <CalendarCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Most Consistent Day
            </h3>
          </div>
          {mostConsistentDay ? (
            <div>
              <div className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {mostConsistentDay.day}
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                Averaging{' '}
                <span className="font-mono-num font-semibold">{mostConsistentDay.avgPct}%</span>{' '}
                completion on {mostConsistentDay.day}s.
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Keep logging daily completions to discover your strongest day of the week.
            </p>
          )}
        </section>
      </div>
    </div>
  );
};
