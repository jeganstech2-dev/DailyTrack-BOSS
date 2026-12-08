import React, { useState } from 'react';
import { Plus, Pencil, Trash2, Check, Calendar, Search, X } from 'lucide-react';
import type { DailyLog, Habit, HabitCategory } from '../types';
import { CATEGORY_LABELS } from '../lib/defaults';
import { formatTime12h, getDateKey } from '../lib/dateUtils';
import { createCustomHabit, deleteHabitItem, updateHabitItem } from '../lib/dataService';

interface HabitsViewProps {
  uid: string;
  habits: Habit[];
  logsByDate: Record<string, DailyLog>;
  todayKey: string;
  onToggleHabitForDate: (habitId: string, dateKey: string) => void;
}

const CATEGORIES: Array<'all' | HabitCategory> = [
  'all',
  'health',
  'focus',
  'learning',
  'wellness',
  'productivity',
];

export const HabitsView: React.FC<HabitsViewProps> = ({
  uid,
  habits,
  logsByDate,
  todayKey,
  onToggleHabitForDate,
}) => {
  const [selectedDateKey, setSelectedDateKey] = useState(todayKey);
  const [categoryFilter, setCategoryFilter] = useState<'all' | HabitCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<HabitCategory>('health');
  const [targetValue, setTargetValue] = useState(1);
  const [targetUnit, setTargetUnit] = useState('times');
  const [scheduledTime, setScheduledTime] = useState('08:00');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const selectedLog = logsByDate[selectedDateKey];
  const completedSet = new Set(selectedLog?.completedHabitIds || []);
  const activeHabits = habits.filter((h) => h.isActive);

  const filteredHabits = habits.filter((h) => {
    if (categoryFilter !== 'all' && h.category !== categoryFilter) return false;
    if (searchQuery.trim() && !h.title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  // Build last 10 days selector (never future dates)
  const pastDays: string[] = [];
  for (let i = 0; i < 10; i++) {
    const d = new Date(todayKey + 'T12:00:00');
    d.setDate(d.getDate() - i);
    pastDays.push(getDateKey(d));
  }

  const openCreateModal = () => {
    setEditingHabit(null);
    setTitle('');
    setDescription('');
    setCategory('health');
    setTargetValue(1);
    setTargetUnit('minutes');
    setScheduledTime('08:00');
    setErrorMsg('');
    setModalOpen(true);
  };

  const openEditModal = (h: Habit) => {
    setEditingHabit(h);
    setTitle(h.title);
    setDescription(h.description || '');
    setCategory(h.category);
    setTargetValue(h.targetValue);
    setTargetUnit(h.targetUnit);
    setScheduledTime(h.scheduledTime || '08:00');
    setErrorMsg('');
    setModalOpen(true);
  };

  const handleSaveHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Habit title is required.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      if (editingHabit) {
        await updateHabitItem(uid, editingHabit.id, {
          title: title.trim(),
          description: description.trim(),
          category,
          targetValue: Math.max(1, Number(targetValue) || 1),
          targetUnit: targetUnit.trim() || 'times',
          scheduledTime,
        });
      } else {
        await createCustomHabit({
          uid,
          title,
          description,
          category,
          targetValue,
          targetUnit,
          scheduledTime,
          sortOrder: habits.length + 1,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save habit.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (habitId: string) => {
    await deleteHabitItem(uid, habitId);
  };

  const selectedCompletedCount = activeHabits.filter((h) => completedSet.has(h.id)).length;
  const selectedPct =
    activeHabits.length > 0 ? Math.round((selectedCompletedCount / activeHabits.length) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            My Daily Habits
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Customize targets, add new routines, and inspect preserved daily logs across previous days.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Custom Habit
        </button>
      </div>

      {/* Date History Selector (Daily reset preserves all past days) */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200">
            <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              {selectedDateKey === todayKey
                ? `Today (${selectedDateKey})`
                : `Historical Log (${selectedDateKey})`}
            </span>
          </div>
          <span className="font-mono-num text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            {selectedCompletedCount}/{activeHabits.length} completed · {selectedPct}%
          </span>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {pastDays.map((dKey) => {
            const dObj = new Date(dKey + 'T12:00:00');
            const dayName = dObj.toLocaleDateString(undefined, { weekday: 'short' });
            const dayNum = dObj.getDate();
            const log = logsByDate[dKey];
            const isSelected = dKey === selectedDateKey;
            return (
              <button
                key={dKey}
                type="button"
                onClick={() => setSelectedDateKey(dKey)}
                className={`min-w-[66px] px-3 py-2 rounded-xl border text-center transition-colors shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 dark:bg-emerald-600 border-slate-900 dark:border-emerald-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="text-[11px] opacity-80">{dKey === todayKey ? 'Today' : dayName}</div>
                <div className="font-mono-num text-sm font-bold mt-0.5">{dayNum}</div>
                <div className="font-mono-num text-[10px] opacity-75 mt-0.5">
                  {log ? `${log.completionPct}%` : '0%'}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 rounded-xl overflow-x-auto">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {cat === 'all' ? 'All Categories' : CATEGORY_LABELS[cat]}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search habits..."
            className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
        </div>
      </div>

      {/* Habit List */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
        {filteredHabits.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            No habits match your current filter.
          </div>
        ) : (
          filteredHabits.map((habit) => {
            const done = completedSet.has(habit.id);
            return (
              <div
                key={habit.id}
                className="p-4 sm:px-6 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onToggleHabitForDate(habit.id, selectedDateKey)}
                    aria-label={`Mark ${habit.title} as ${done ? 'pending' : 'completed'}`}
                    className={`w-7 h-7 rounded-lg flex items-center justify-center border shrink-0 transition-colors cursor-pointer ${
                      done
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-emerald-500'
                    }`}
                  >
                    {done && <Check className="w-4 h-4 stroke-[2.5]" />}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div
                      className={`text-sm font-semibold truncate ${
                        done
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {habit.title}
                    </div>
                    {habit.description && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {habit.description}
                      </p>
                    )}
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2 mt-1">
                      <span>{CATEGORY_LABELS[habit.category]}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num font-medium text-slate-700 dark:text-slate-300">
                        Target: {habit.targetValue} {habit.targetUnit}
                      </span>
                      {habit.scheduledTime && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{formatTime12h(habit.scheduledTime)}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditModal(habit)}
                    className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label={`Edit ${habit.title}`}
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(habit.id)}
                    className="p-2 rounded-lg text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    aria-label={`Delete ${habit.title}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Add / Edit Habit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                {editingHabit ? 'Edit Habit & Target' : 'Add Custom Habit'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <div className="mb-3 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSaveHabit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Habit Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Meditate for 15 minutes"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Description (Optional)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief note about how you complete this habit"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as HabitCategory)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="health">Health</option>
                    <option value="focus">Focus</option>
                    <option value="learning">Learning</option>
                    <option value="wellness">Wellness</option>
                    <option value="productivity">Productivity</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Scheduled Time
                  </label>
                  <input
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target Amount
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    step="any"
                    required
                    value={targetValue}
                    onChange={(e) => setTargetValue(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Unit
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={30}
                    value={targetUnit}
                    onChange={(e) => setTargetUnit(e.target.value)}
                    placeholder="minutes, litres, tasks"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingHabit ? 'Save Changes' : 'Add Habit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
