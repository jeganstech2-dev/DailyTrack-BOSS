import React, { useEffect, useState } from 'react';
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { Trophy, Info } from 'lucide-react';
import type { LeaderboardEntry, PublicUser } from '../types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { formatMonthLabel, getMonthKey, getRecentMonthKeys } from '../lib/dateUtils';
import { SAMPLE_DEMO_BENCHMARKS } from '../lib/defaults';
import { Avatar } from './Avatar';

interface LeaderboardViewProps {
  currentUser: PublicUser;
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({ currentUser }) => {
  const monthOptions = getRecentMonthKeys(6);
  const [selectedMonth, setSelectedMonth] = useState(getMonthKey());
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSampleBenchmarks, setShowSampleBenchmarks] = useState(false);

  useEffect(() => {
    setLoading(true);
    const path = `monthlyLeaderboard/${selectedMonth}/entries`;
    const q = query(
      collection(db, 'monthlyLeaderboard', selectedMonth, 'entries'),
      where('visible', '==', true),
      orderBy('completionPct', 'desc'),
      limit(100)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as LeaderboardEntry)
          .sort((a, b) => {
            if (b.completionPct !== a.completionPct) return b.completionPct - a.completionPct;
            if (b.consistencyScore !== a.consistencyScore) return b.consistencyScore - a.consistencyScore;
            return b.totalCompleted - a.totalCompleted;
          });
        setEntries(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );

    return () => unsub();
  }, [selectedMonth]);

  const myRankIndex = entries.findIndex((e) => e.uid === currentUser.uid);
  const myEntry = myRankIndex >= 0 ? entries[myRankIndex] : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Monthly Leaderboard
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Rankings calculated from verified non-future daily logs, archived automatically each month.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            aria-label="Select month"
            className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-200"
          >
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* User's Own Monthly Rank Card */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Avatar src={currentUser.photoURL} name={currentUser.fullName} size="lg" />
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Your {formatMonthLabel(selectedMonth)} Standing
              </div>
              <div className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                @{currentUser.username} ·{' '}
                {myRankIndex >= 0 ? `Rank #${myRankIndex + 1}` : 'Not ranked yet this month'}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-6 text-right">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Monthly %</div>
              <div className="font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400">
                {myEntry ? `${myEntry.completionPct}%` : '0%'}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Consistency</div>
              <div className="font-mono-num text-xl font-bold text-slate-900 dark:text-slate-100">
                {myEntry ? myEntry.consistencyScore : 0}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Completed</div>
              <div className="font-mono-num text-xl font-bold text-slate-900 dark:text-slate-100">
                {myEntry ? myEntry.totalCompleted : 0}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Live Rankings Table */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-500" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Live User Standings — {formatMonthLabel(selectedMonth)}
            </h2>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={showSampleBenchmarks}
              onChange={(e) => setShowSampleBenchmarks(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            />
            Show sample demo benchmarks
          </label>
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            Loading monthly rankings...
          </div>
        ) : entries.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No real user rankings recorded for {formatMonthLabel(selectedMonth)} yet. Complete a habit today to enter the leaderboard.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-6 font-medium">Rank</th>
                  <th className="py-3 px-4 font-medium">Member</th>
                  <th className="py-3 px-4 font-medium text-right">Monthly %</th>
                  <th className="py-3 px-4 font-medium text-right">Consistency</th>
                  <th className="py-3 px-4 font-medium text-right">Active Days</th>
                  <th className="py-3 px-6 font-medium text-right">Completed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {entries.map((entry, idx) => {
                  const isMe = entry.uid === currentUser.uid;
                  return (
                    <tr
                      key={entry.uid}
                      className={
                        isMe
                          ? 'bg-emerald-50/60 dark:bg-emerald-950/20'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/30'
                      }
                    >
                      <td className="py-3.5 px-6 font-mono-num font-bold text-slate-900 dark:text-slate-100">
                        #{idx + 1}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <Avatar src={entry.photoURL} name={entry.fullName} size="sm" />
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {entry.fullName} {isMe && '(You)'}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              @{entry.username}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num font-bold text-emerald-700 dark:text-emerald-400">
                        {entry.completionPct}%
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-slate-700 dark:text-slate-300">
                        {entry.consistencyScore}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono-num text-slate-700 dark:text-slate-300">
                        {entry.activeDays}d
                      </td>
                      <td className="py-3.5 px-6 text-right font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                        {entry.totalCompleted}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Clearly Separated Sample Demonstration Data (Only when toggled) */}
      {showSampleBenchmarks && (
        <section className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 overflow-hidden">
          <div className="px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Sample Benchmark Demonstration (Illustrative Non-User Data)
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800 text-sm">
                {SAMPLE_DEMO_BENCHMARKS.map((sample, idx) => (
                  <tr key={sample.uid}>
                    <td className="py-3 px-6 font-mono-num font-semibold text-slate-500">
                      #{idx + 1}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <Avatar src={sample.photoURL} name={sample.fullName} size="sm" />
                        <div>
                          <div className="font-medium text-slate-800 dark:text-slate-200">
                            {sample.fullName}
                          </div>
                          <div className="text-xs text-slate-500">@{sample.username}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-semibold text-slate-700 dark:text-slate-300">
                      {sample.completionPct}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-slate-500">
                      {sample.consistencyScore}
                    </td>
                    <td className="py-3 px-6 text-right font-mono-num text-slate-500">
                      {sample.totalCompleted}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Fair Calculation Note */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-400">
        <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
        <p>
          <strong>Fair Monthly Calculation:</strong> Ranks order users by verified monthly completion
          percentage (only non-future logged days), breaking ties with Consistency Score (70% average
          completion + 30% active-day participation over elapsed days in the month) and total habits completed.
        </p>
      </div>
    </div>
  );
};
