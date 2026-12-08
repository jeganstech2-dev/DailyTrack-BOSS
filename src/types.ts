export type HabitCategory = 'health' | 'focus' | 'learning' | 'wellness' | 'productivity';

export type NavTab =
  | 'dashboard'
  | 'habits'
  | 'friends'
  | 'messages'
  | 'leaderboard'
  | 'analytics'
  | 'assistant'
  | 'settings';

export interface PublicUser {
  uid: string;
  username: string;
  fullName: string;
  photoURL?: string;
  bio?: string;
  onlineStatus: 'online' | 'offline';
  lastActiveAt?: unknown;
  shareCompletion: boolean;
  showOnlineStatus: boolean;
  showOnLeaderboard: boolean;
  todayCompletionPct: number;
  todayCompletedCount: number;
  todayTotalCount: number;
  currentStreak: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateUserInfo {
  uid: string;
  email: string;
  personalGoals?: string;
  dailyWaterTargetLiters?: number;
  screenTimeLimitHours?: number;
  wakeUpTime?: string;
  sleepTime?: string;
  theme: 'light' | 'dark';
  fcmToken?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Habit {
  id: string;
  uid: string;
  title: string;
  description?: string;
  category: HabitCategory;
  targetValue: number;
  targetUnit: string;
  scheduledTime?: string;
  sortOrder: number;
  isActive: boolean;
  isDefault: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DailyLog {
  id: string;
  uid: string;
  dateKey: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  completedHabitIds: string[];
  completedCount: number;
  totalCount: number;
  completionPct: number;
  notes?: string;
  updatedAt?: unknown;
}

export type ReminderPeriod = 'morning' | 'afternoon' | 'night';

export interface Reminder {
  id: string;
  uid: string;
  label: string;
  time: string; // HH:MM
  period: ReminderPeriod;
  enabled: boolean;
  messageTemplate?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationConfig {
  uid: string;
  pushEnabled: boolean;
  soundEnabled: boolean;
  updatedAt?: unknown;
}

export type FriendshipStatus = 'pending' | 'accepted' | 'rejected' | 'blocked';

export interface Friendship {
  id: string;
  users: [string, string];
  userA: string;
  userB: string;
  requesterId: string;
  recipientId: string;
  status: FriendshipStatus;
  blockedBy?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatThread {
  id: string;
  participants: [string, string];
  userA: string;
  userB: string;
  lastMessageText?: string;
  lastMessageSenderId?: string;
  lastMessageAt?: unknown;
  unreadCountA: number;
  unreadCountB: number;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  recipientId: string;
  text: string;
  read: boolean;
  createdAt?: unknown;
}

export interface LeaderboardEntry {
  uid: string;
  username: string;
  fullName: string;
  photoURL?: string;
  monthKey: string;
  completionPct: number;
  consistencyScore: number;
  totalCompleted: number;
  activeDays: number;
  visible: boolean;
  updatedAt?: unknown;
  isSampleDemo?: boolean;
}

export interface InAppNotification {
  id: string;
  title: string;
  body: string;
  time: string;
  read: boolean;
}
