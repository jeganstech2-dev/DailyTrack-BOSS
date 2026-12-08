import type { HabitCategory, LeaderboardEntry, ReminderPeriod } from '../types';

export const AUTH_HERO_IMAGE = '/src/assets/images/auth_workspace_calm_1796752239684.jpg';

export const AVATAR_PRESETS = [
  {
    id: 'sunrise',
    label: 'Sunrise',
    url: '/src/assets/images/avatar_preset_sunrise_1796752241335.jpg',
  },
  {
    id: 'ocean',
    label: 'Ocean',
    url: '/src/assets/images/avatar_preset_ocean_1796752241490.jpg',
  },
  {
    id: 'forest',
    label: 'Forest',
    url: '/src/assets/images/avatar_preset_forest_1796752242565.jpg',
  },
];

export interface DefaultHabitTemplate {
  title: string;
  description: string;
  category: HabitCategory;
  targetValue: number;
  targetUnit: string;
  scheduledTime: string;
  sortOrder: number;
}

export const DEFAULT_HABITS: DefaultHabitTemplate[] = [
  {
    title: 'Drink 3 litres of water',
    description: 'Stay hydrated consistently from morning through early evening.',
    category: 'health',
    targetValue: 3,
    targetUnit: 'litres',
    scheduledTime: '08:00',
    sortOrder: 1,
  },
  {
    title: 'Limit screen time to 3 hours',
    description: 'Keep recreational phone and social screen usage under your daily cap.',
    category: 'focus',
    targetValue: 3,
    targetUnit: 'hours',
    scheduledTime: '21:00',
    sortOrder: 2,
  },
  {
    title: 'Wake up at the scheduled time',
    description: 'Start the morning cleanly without hitting snooze.',
    category: 'wellness',
    targetValue: 1,
    targetUnit: 'check-in',
    scheduledTime: '06:30',
    sortOrder: 3,
  },
  {
    title: 'Exercise or walk for 30 minutes',
    description: 'Get moving with brisk walking, strength training, or cardio.',
    category: 'health',
    targetValue: 30,
    targetUnit: 'minutes',
    scheduledTime: '07:15',
    sortOrder: 4,
  },
  {
    title: 'Read a book for 20 minutes',
    description: 'Focused reading away from notifications.',
    category: 'learning',
    targetValue: 20,
    targetUnit: 'minutes',
    scheduledTime: '20:30',
    sortOrder: 5,
  },
  {
    title: 'Learn something new for 30 minutes',
    description: 'Practice a skill, course module, or technical concept.',
    category: 'learning',
    targetValue: 30,
    targetUnit: 'minutes',
    scheduledTime: '18:00',
    sortOrder: 6,
  },
  {
    title: 'Practice English for 15 minutes',
    description: 'Active speaking, vocabulary, or writing practice.',
    category: 'learning',
    targetValue: 15,
    targetUnit: 'minutes',
    scheduledTime: '12:30',
    sortOrder: 7,
  },
  {
    title: 'Complete three important daily tasks',
    description: 'Finish your top 3 priority outcomes before wrapping up work.',
    category: 'productivity',
    targetValue: 3,
    targetUnit: 'tasks',
    scheduledTime: '16:00',
    sortOrder: 8,
  },
  {
    title: 'Maintain balanced eating habits',
    description: 'Whole foods, balanced protein, and mindful meal timing.',
    category: 'health',
    targetValue: 3,
    targetUnit: 'meals',
    scheduledTime: '13:00',
    sortOrder: 9,
  },
  {
    title: 'Sleep at the scheduled time',
    description: 'Wind down screens 30 minutes before your target bedtime.',
    category: 'wellness',
    targetValue: 1,
    targetUnit: 'check-in',
    scheduledTime: '22:30',
    sortOrder: 10,
  },
];

export interface DefaultReminderTemplate {
  label: string;
  time: string;
  period: ReminderPeriod;
  enabled: boolean;
  messageTemplate: string;
}

export const DEFAULT_REMINDERS: DefaultReminderTemplate[] = [
  {
    label: 'Good morning & daily habit reminder',
    time: '07:00',
    period: 'morning',
    enabled: true,
    messageTemplate: 'Good morning! You have {total} habits lined up today ({completed}/{total} done · {pct}%).',
  },
  {
    label: 'Morning progress check',
    time: '09:00',
    period: 'morning',
    enabled: true,
    messageTemplate: 'Morning check-in: {completed} of {total} habits completed ({pct}%). {pending} remaining.',
  },
  {
    label: 'Pending habits reminder',
    time: '11:00',
    period: 'morning',
    enabled: true,
    messageTemplate: 'Mid-morning nudge: {pending} habits left today. Current progress: {pct}%.',
  },
  {
    label: 'Lunch-time progress update',
    time: '13:00',
    period: 'afternoon',
    enabled: true,
    messageTemplate: 'Afternoon update: {completed}/{total} habits complete ({pct}%). Keep the momentum going!',
  },
  {
    label: 'Daily completion summary',
    time: '21:00',
    period: 'night',
    enabled: true,
    messageTemplate: 'Evening summary: {completed} of {total} habits completed today ({pct}%). {pending} pending.',
  },
  {
    label: 'Gentle reminder for pending habits',
    time: '21:30',
    period: 'night',
    enabled: true,
    messageTemplate: 'Before bed: {pending} habit(s) still open today ({pct}% complete). Wrap up strong!',
  },
];

export const CATEGORY_LABELS: Record<HabitCategory, string> = {
  health: 'Health',
  focus: 'Focus',
  learning: 'Learning',
  wellness: 'Wellness',
  productivity: 'Productivity',
};

// Clearly separated sample demonstration entries (only shown when user opts into sample benchmark preview)
export const SAMPLE_DEMO_BENCHMARKS: LeaderboardEntry[] = [
  {
    uid: 'demo_arun',
    username: 'arun_sample',
    fullName: 'Arun (Sample)',
    photoURL: AVATAR_PRESETS[2].url,
    monthKey: 'demo',
    completionPct: 96,
    consistencyScore: 95,
    totalCompleted: 240,
    activeDays: 25,
    visible: true,
    isSampleDemo: true,
  },
  {
    uid: 'demo_jegan',
    username: 'jegan_sample',
    fullName: 'Jegan (Sample)',
    photoURL: AVATAR_PRESETS[0].url,
    monthKey: 'demo',
    completionPct: 92,
    consistencyScore: 90,
    totalCompleted: 221,
    activeDays: 24,
    visible: true,
    isSampleDemo: true,
  },
  {
    uid: 'demo_priya',
    username: 'priya_sample',
    fullName: 'Priya (Sample)',
    photoURL: AVATAR_PRESETS[1].url,
    monthKey: 'demo',
    completionPct: 89,
    consistencyScore: 88,
    totalCompleted: 205,
    activeDays: 23,
    visible: true,
    isSampleDemo: true,
  },
  {
    uid: 'demo_karthik',
    username: 'karthik_sample',
    fullName: 'Karthik (Sample)',
    photoURL: AVATAR_PRESETS[2].url,
    monthKey: 'demo',
    completionPct: 85,
    consistencyScore: 84,
    totalCompleted: 187,
    activeDays: 22,
    visible: true,
    isSampleDemo: true,
  },
  {
    uid: 'demo_divya',
    username: 'divya_sample',
    fullName: 'Divya (Sample)',
    photoURL: AVATAR_PRESETS[0].url,
    monthKey: 'demo',
    completionPct: 81,
    consistencyScore: 80,
    totalCompleted: 170,
    activeDays: 21,
    visible: true,
    isSampleDemo: true,
  },
];
