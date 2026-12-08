import React, { useState } from 'react';
import { Send, Bot, User as UserIcon, Calendar, AlertTriangle, Clock, Smartphone } from 'lucide-react';
import { auth } from '../lib/firebase';
import type { DailyLog, Habit, PrivateUserInfo, PublicUser } from '../types';

interface AssistantViewProps {
  publicUser: PublicUser;
  privateInfo: PrivateUserInfo | null;
  habits: Habit[];
  logs: DailyLog[];
  todayKey: string;
  currentStreak: number;
}

interface ChatItem {
  role: 'user' | 'model';
  text: string;
}

export const AssistantView: React.FC<AssistantViewProps> = ({
  publicUser,
  privateInfo,
  habits,
  logs,
  todayKey,
  currentStreak,
}) => {
  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const activeHabits = habits.filter((h) => h.isActive);
  const todayLog = logs.find((l) => l.dateKey === todayKey);
  const completedIds = new Set(todayLog?.completedHabitIds || []);
  const completedTodayTitles = activeHabits
    .filter((h) => completedIds.has(h.id))
    .map((h) => h.title);
  const pendingTodayTitles = activeHabits
    .filter((h) => !completedIds.has(h.id))
    .map((h) => h.title);

  const buildHabitContext = () => {
    const habitNameMap: Record<string, string> = {};
    for (const h of habits) habitNameMap[h.id] = h.title;

    const recentLogs = logs
      .filter((l) => l.dateKey <= todayKey)
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey))
      .slice(0, 14)
      .map((l) => {
        const compSet = new Set(l.completedHabitIds);
        return {
          dateKey: l.dateKey,
          completionPct: l.completionPct,
          completedCount: l.completedCount,
          totalCount: l.totalCount,
          completedTitles: activeHabits.filter((h) => compSet.has(h.id)).map((h) => h.title),
          missedTitles: activeHabits.filter((h) => !compSet.has(h.id)).map((h) => h.title),
        };
      });

    return {
      fullName: publicUser.fullName,
      username: publicUser.username,
      currentDateKey: todayKey,
      currentStreak,
      todayCompletionPct: todayLog?.completionPct ?? 0,
      todayCompletedCount: completedTodayTitles.length,
      todayTotalCount: activeHabits.length,
      completedTodayTitles,
      pendingTodayTitles,
      habits: activeHabits.map((h) => ({
        title: h.title,
        category: h.category,
        targetValue: h.targetValue,
        targetUnit: h.targetUnit,
        scheduledTime: h.scheduledTime,
      })),
      recentLogs,
      goals: {
        personalGoals: privateInfo?.personalGoals || '',
        dailyWaterTargetLiters: privateInfo?.dailyWaterTargetLiters ?? 3,
        screenTimeLimitHours: privateInfo?.screenTimeLimitHours ?? 3,
        wakeUpTime: privateInfo?.wakeUpTime || '06:30',
        sleepTime: privateInfo?.sleepTime || '22:30',
      },
    };
  };

  const askCoach = async (
    mode: 'chat' | 'weekly_summary' | 'missed_habits' | 'routine_builder' | 'screen_time',
    displayPrompt: string
  ) => {
    if (loading) return;
    setErrorMsg('');
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setErrorMsg('Please sign in to consult the AI Personal Assistant.');
      return;
    }

    const updatedMessages: ChatItem[] = [...messages, { role: 'user', text: displayPrompt }];
    setMessages(updatedMessages);
    setLoading(true);

    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          mode,
          message: displayPrompt,
          history: messages,
          habitContext: buildHabitContext(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Assistant request failed.');
      }
      setMessages([...updatedMessages, { role: 'model', text: data.reply }]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach AI coach.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    const msg = input.trim();
    setInput('');
    askCoach('chat', msg);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          AI Personal Assistant
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Grounded coaching powered strictly by your real saved habits, completion logs, and personal goals.
        </p>
      </div>

      {/* Quick Analysis Actions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          disabled={loading}
          onClick={() => askCoach('weekly_summary', 'Give me a weekly progress summary based on my logged history.')}
          className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-500 text-left transition-colors cursor-pointer disabled:opacity-50"
        >
          <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mb-2" />
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Weekly Summary
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Review real logged trends &amp; wins
          </div>
        </button>

        <button
          type="button"
          disabled={loading}
          onClick={() => askCoach('missed_habits', 'Which habits am I missing most often, and how can I fix them?')}
          className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-500 text-left transition-colors cursor-pointer disabled:opacity-50"
        >
          <AlertTriangle className="w-4 h-4 text-amber-500 mb-2" />
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Missed Habits Fix
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Spot bottlenecks &amp; realistic tweaks
          </div>
        </button>

        <button
          type="button"
          disabled={loading}
          onClick={() => askCoach('routine_builder', 'Build an achievable daily routine around my scheduled habits and wake/sleep times.')}
          className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-500 text-left transition-colors cursor-pointer disabled:opacity-50"
        >
          <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mb-2" />
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Routine Builder
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Time-block your daily schedule
          </div>
        </button>

        <button
          type="button"
          disabled={loading}
          onClick={() => askCoach('screen_time', 'Suggest practical strategies to stay under my daily screen time limit.')}
          className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-emerald-500 text-left transition-colors cursor-pointer disabled:opacity-50"
        >
          <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mb-2" />
          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Screen Time Plan
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Actionable digital focus tactics
          </div>
        </button>
      </div>

      {/* Grounded Data Snapshot Strip */}
      <div className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-400 flex flex-wrap items-center gap-3">
        <span className="font-semibold text-slate-800 dark:text-slate-200">Grounded Context:</span>
        <span className="font-mono-num">{activeHabits.length} active habits</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono-num">{logs.length} saved day log(s)</span>
        <span aria-hidden="true">·</span>
        <span className="font-mono-num">
          Today {completedTodayTitles.length}/{activeHabits.length} ({todayLog?.completionPct ?? 0}%)
        </span>
        <span aria-hidden="true">·</span>
        <span className="font-mono-num">{currentStreak}d streak</span>
      </div>

      {/* Conversation Area */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col min-h-[420px] max-h-[60vh]">
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-10 max-w-md mx-auto">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center mb-3">
                <Bot className="w-5 h-5" />
              </div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Ask anything about your habits or productivity
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                Choose one of the quick reports above or ask a specific question below. All insights
                use only your actual stored Firestore records.
              </p>
            </div>
          ) : (
            messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex items-start gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                {m.role === 'model' && (
                  <div className="w-8 h-8 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4" />
                  </div>
                )}
                <div
                  className={`max-w-[82%] rounded-2xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-slate-900 dark:bg-emerald-600 text-white rounded-br-sm'
                      : 'bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-800 rounded-bl-sm'
                  }`}
                >
                  {m.text}
                </div>
                {m.role === 'user' && (
                  <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0 mt-0.5">
                    <UserIcon className="w-4 h-4" />
                  </div>
                )}
              </div>
            ))
          )}

          {loading && (
            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <div className="w-8 h-8 rounded-xl bg-emerald-600/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                <Bot className="w-4 h-4" />
              </div>
              <span>Analyzing your habit history...</span>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="px-6 py-2.5 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs border-t border-rose-200 dark:border-rose-800">
            {errorMsg}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="p-4 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5"
        >
          <input
            type="text"
            maxLength={1500}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask your habit coach (e.g., How can I finish my evening reading consistently?)"
            className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <button
            type="submit"
            disabled={!input.trim() || loading}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            Ask
          </button>
        </form>
      </section>
    </div>
  );
};
