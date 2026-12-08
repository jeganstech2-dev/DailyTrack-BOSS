import React from 'react';
import { Check, ArrowUpRight, Bell, Users, Flame } from 'lucide-react';
import type {
  DailyLog,
  Habit,
  NavTab,
  PublicUser,
  Reminder,
} from '../types';
import { CATEGORY_LABELS } from '../lib/defaults';
import { formatTime12h } from '../lib/dateUtils';
import { ProgressRing } from './ProgressRing';
import { Avatar } from './Avatar';

interface DashboardViewProps {
  publicUser: PublicUser;
  todayKey: string;
  activeHabits: Habit[];
  todayLog?: DailyLog;
  currentStreak: number;
  friends: PublicUser[];
  reminders: Reminder[];
  unreadMessagesCount: number;
  pendingRequestsCount: number;
  onToggleHabit: (habitId: string) => void;
  onNavigate: (tab: NavTab) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  publicUser,
  todayKey,
  activeHabits,
  todayLog,
  currentStreak,
  friends,
  reminders,
  unreadMessagesCount,
  pendingRequestsCount,
  onToggleHabit,
  onNavigate,
}) => {
  const completedIds = new Set(todayLog?.completedHabitIds || []);
  const totalCount = activeHabits.length;
  const completedCount = activeHabits.filter((h) => completedIds.has(h.id)).length;
  const pendingCount = Math.max(0, totalCount - completedCount);
  const completionPct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const formattedDate = new Date(todayKey + 'T12:00:00').toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  const enabledReminders = reminders
    .filter((r) => r.enabled)
    .sort((a, b) => a.time.localeCompare(b.time))
    .slice(0, 4);

  return (
    <div className="space-y-8">
      {/* Header Greeting & Primary Progress Summary */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {formattedDate}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 mt-1 [text-wrap:balance]">
              Welcome back, @{publicUser.username}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-2 max-w-xl">
              {completionPct === 100 && totalCount > 0
                ? 'Every daily habit is checked off for today. Keep your momentum steady.'
                : pendingCount > 0
                ? `You have ${pendingCount} pending habit${pendingCount === 1 ? '' : 's'} remaining today. Focus on the next small win.`
                : 'Add your first habit to begin tracking daily progress.'}
            </p>

            {/* Linear Progress Bar */}
            <div className="mt-6 max-w-lg">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Daily Progress
                </span>
                <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-400">
                  {completedCount} / {totalCount} habits · {completionPct}%
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-[width] duration-300 ease-out"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            </div>

            {/* 4-Metric Strip with Hairline Dividers */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8 pt-6 border-t border-slate-100 dark:border-slate-800">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Total Habits</div>
                <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {totalCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Completed</div>
                <div className="font-mono-num text-2xl font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {completedCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Pending</div>
                <div className="font-mono-num text-2xl font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                  {pendingCount}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Current Streak</div>
                <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100 mt-0.5 inline-flex items-center gap-1.5">
                  <Flame className="w-5 h-5 text-amber-500" />
                  {currentStreak}d
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center shrink-0 lg:pl-8 lg:border-l lg:border-slate-100 lg:dark:border-slate-800">
            <ProgressRing percentage={completionPct} size={168} strokeWidth={13} label="Today" />
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              Ask AI Coach for today&apos;s plan
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </section>

      {/* Main Two-Column Grid: Today's Checklist + Quick Social & Reminders */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Today's Checklist */}
        <section className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Today&apos;s Habit Checklist
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Check off completed habits to update your streak and monthly rank.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('habits')}
              className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage Habits
            </button>
          </div>

          {activeHabits.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
                You don&apos;t have any active habits configured yet.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('habits')}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium cursor-pointer"
              >
                Create Your First Habit
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800 mt-2">
              {activeHabits.map((habit) => {
                const done = completedIds.has(habit.id);
                return (
                  <li key={habit.id}>
                    <button
                      type="button"
                      onClick={() => onToggleHabit(habit.id)}
                      className="w-full py-3.5 px-2 flex items-center gap-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 rounded-xl transition-colors cursor-pointer"
                    >
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center border shrink-0 transition-colors ${
                          done
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950'
                        }`}
                      >
                        {done && <Check className="w-4 h-4 stroke-[2.5]" />}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div
                          className={`text-sm font-medium truncate ${
                            done
                              ? 'line-through text-slate-400 dark:text-slate-500'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {habit.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                          <span>{CATEGORY_LABELS[habit.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">
                            {habit.targetValue} {habit.targetUnit}
                          </span>
                          {habit.scheduledTime && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num">{formatTime12h(habit.scheduledTime)}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          done
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {done ? 'Done' : 'Pending'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Right Column: Quick Access to Friends & Smart Reminders */}
        <div className="space-y-6">
          {/* Friends Quick Access */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Friends &amp; Messages
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('friends')}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
              >
                Open Friends
              </button>
            </div>

            {(pendingRequestsCount > 0 || unreadMessagesCount > 0) && (
              <div className="mb-4 pb-3 border-b border-slate-100 dark:border-slate-800 flex flex-wrap gap-4 text-xs">
                {pendingRequestsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('friends')}
                    className="font-medium text-amber-700 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    {pendingRequestsCount} pending friend request{pendingRequestsCount === 1 ? '' : 's'}
                  </button>
                )}
                {unreadMessagesCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('messages')}
                    className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    {unreadMessagesCount} unread message{unreadMessagesCount === 1 ? '' : 's'}
                  </button>
                )}
              </div>
            )}

            {friends.length === 0 ? (
              <div className="py-4 text-xs text-slate-500 dark:text-slate-400">
                <p className="mb-3">
                  Connect with friends by username to share daily consistency and motivate each other.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('friends')}
                  className="w-full py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Find Friends
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {friends.slice(0, 4).map((friend) => (
                  <li key={friend.uid} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Avatar
                        src={friend.photoURL}
                        name={friend.fullName}
                        size="sm"
                        showPresence={friend.showOnlineStatus}
                        online={friend.onlineStatus === 'online'}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {friend.fullName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          @{friend.username}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {friend.shareCompletion ? `${friend.todayCompletionPct}%` : 'Private'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Upcoming Reminders Quick Access */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Smart Reminders
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
              >
                Configure
              </button>
            </div>

            {enabledReminders.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                All daily reminders are currently paused. Enable them in Settings.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {enabledReminders.map((rem) => (
                  <li key={rem.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <span className="text-slate-700 dark:text-slate-300 truncate">{rem.label}</span>
                    <span className="font-mono-num text-slate-500 dark:text-slate-400 shrink-0">
                      {formatTime12h(rem.time)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
