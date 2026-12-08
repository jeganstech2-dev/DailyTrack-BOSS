import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  LayoutDashboard,
  CheckSquare,
  Users,
  MessageSquare,
  Trophy,
  BarChart3,
  Bot,
  Settings,
  LogOut,
  Sun,
  Moon,
  Bell,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  computeStreak,
  formatReminderMessage,
  getDateKey,
  getMonthKey,
} from './lib/dateUtils';
import { toggleHabitCompletion } from './lib/dataService';
import type {
  ChatThread,
  DailyLog,
  Friendship,
  Habit,
  InAppNotification,
  NavTab,
  NotificationConfig,
  PrivateUserInfo,
  PublicUser,
  Reminder,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthView } from './components/AuthView';
import { Avatar } from './components/Avatar';
import { DashboardView } from './components/DashboardView';
import { HabitsView } from './components/HabitsView';
import { FriendsView } from './components/FriendsView';
import { MessagesView } from './components/MessagesView';
import { LeaderboardView } from './components/LeaderboardView';
import { AnalyticsView } from './components/AnalyticsView';
import { AssistantView } from './components/AssistantView';
import { SettingsView } from './components/SettingsView';

const NAV_ITEMS: Array<{ id: NavTab; label: string; shortLabel: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'habits', label: 'My Habits', shortLabel: 'Habits', icon: CheckSquare },
  { id: 'friends', label: 'Friends', shortLabel: 'Friends', icon: Users },
  { id: 'messages', label: 'Messages', shortLabel: 'Chat', icon: MessageSquare },
  { id: 'leaderboard', label: 'Leaderboard', shortLabel: 'Ranks', icon: Trophy },
  { id: 'analytics', label: 'Analytics', shortLabel: 'Stats', icon: BarChart3 },
  { id: 'assistant', label: 'AI Assistant', shortLabel: 'Coach', icon: Bot },
  { id: 'settings', label: 'Profile & Settings', shortLabel: 'Settings', icon: Settings },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [publicUser, setPublicUser] = useState<PublicUser | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [privateInfo, setPrivateInfo] = useState<PrivateUserInfo | null>(null);

  const [habits, setHabits] = useState<Habit[]>([]);
  const [logs, setLogs] = useState<DailyLog[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [notificationConfig, setNotificationConfig] = useState<NotificationConfig | null>(null);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [profilesByUid, setProfilesByUid] = useState<Record<string, PublicUser>>({});

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [chatFriendUid, setChatFriendUid] = useState<string | null>(null);
  const [todayKey, setTodayKey] = useState(() => getDateKey());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem('dailytrack_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [inAppNotifications, setInAppNotifications] = useState<InAppNotification[]>([]);
  const [notifTrayOpen, setNotifTrayOpen] = useState(false);

  // Sync theme to <html class="dark">
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('dailytrack_theme', theme);
  }, [theme]);

  const handleSetTheme = (next: 'light' | 'dark') => {
    setTheme(next);
    if (authUser && publicUser) {
      updateDoc(doc(db, 'users', authUser.uid, 'private', 'info'), {
        theme: next,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
  };

  // Automatic new-day checklist rollover check every 60s (never deletes previous days' logs)
  useEffect(() => {
    const interval = setInterval(() => {
      const current = getDateKey();
      if (current !== todayKey) {
        setTodayKey(current);
      }
    }, 60000);
    return () => clearInterval(interval);
  }, [todayKey]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (!user) {
        setPublicUser(null);
        setPrivateInfo(null);
        setHabits([]);
        setLogs([]);
        setReminders([]);
        setFriendships([]);
        setThreads([]);
        setProfilesByUid({});
      }
    });
    return () => unsub();
  }, []);

  // Load user's core collections once authenticated
  useEffect(() => {
    if (!authReady || !authUser) return;
    const uid = authUser.uid;
    setProfileLoading(true);

    const unsubPublic = onSnapshot(
      doc(db, 'publicUsers', uid),
      (snap) => {
        if (snap.exists()) {
          setPublicUser(snap.data() as PublicUser);
        } else {
          setPublicUser(null);
        }
        setProfileLoading(false);
      },
      (err) => {
        setProfileLoading(false);
        handleFirestoreError(err, OperationType.GET, `publicUsers/${uid}`);
      }
    );

    const unsubPrivate = onSnapshot(
      doc(db, 'users', uid, 'private', 'info'),
      (snap) => {
        if (snap.exists()) {
          const info = snap.data() as PrivateUserInfo;
          setPrivateInfo(info);
          if (info.theme === 'dark' || info.theme === 'light') {
            setTheme(info.theme);
          }
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/private/info`)
    );

    const unsubHabits = onSnapshot(
      query(collection(db, 'users', uid, 'habits'), where('uid', '==', uid), orderBy('sortOrder', 'asc'), limit(60)),
      (snap) => {
        setHabits(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Habit, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/habits`)
    );

    const unsubLogs = onSnapshot(
      query(collection(db, 'users', uid, 'dailyLogs'), where('uid', '==', uid), orderBy('dateKey', 'desc'), limit(90)),
      (snap) => {
        setLogs(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DailyLog, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/dailyLogs`)
    );

    const unsubReminders = onSnapshot(
      query(collection(db, 'users', uid, 'reminders'), where('uid', '==', uid), limit(30)),
      (snap) => {
        setReminders(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Reminder, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/reminders`)
    );

    const unsubNotifConfig = onSnapshot(
      doc(db, 'users', uid, 'notificationSettings', 'config'),
      (snap) => {
        if (snap.exists()) setNotificationConfig(snap.data() as NotificationConfig);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/notificationSettings/config`)
    );

    const unsubFriendships = onSnapshot(
      query(collection(db, 'friendships'), where('users', 'array-contains', uid), limit(100)),
      (snap) => {
        setFriendships(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Friendship, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'friendships')
    );

    const unsubThreads = onSnapshot(
      query(collection(db, 'chats'), where('participants', 'array-contains', uid), limit(100)),
      (snap) => {
        setThreads(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatThread, 'id'>) })));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'chats')
    );

    return () => {
      unsubPublic();
      unsubPrivate();
      unsubHabits();
      unsubLogs();
      unsubReminders();
      unsubNotifConfig();
      unsubFriendships();
      unsubThreads();
    };
  }, [authReady, authUser]);

  // Listen to friend public profiles when friendships list updates
  const friendUidsKey = useMemo(() => {
    if (!authUser) return '';
    const ids = new Set<string>();
    for (const f of friendships) {
      ids.add(f.userA === authUser.uid ? f.userB : f.userA);
    }
    return Array.from(ids).sort().join(',');
  }, [friendships, authUser]);

  useEffect(() => {
    if (!authReady || !authUser || !friendUidsKey) return;
    const uids = friendUidsKey.split(',').filter(Boolean);
    const unsubs = uids.map((fUid) =>
      onSnapshot(
        doc(db, 'publicUsers', fUid),
        (snap) => {
          if (snap.exists()) {
            setProfilesByUid((prev) => ({ ...prev, [fUid]: snap.data() as PublicUser }));
          }
        },
        () => undefined
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [authReady, authUser, friendUidsKey]);

  // Online presence update on mount/visibility & sign-out
  useEffect(() => {
    if (!authUser || !publicUser) return;
    const uid = authUser.uid;
    updateDoc(doc(db, 'publicUsers', uid), {
      onlineStatus: 'online',
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);

    const handleVisibility = () => {
      updateDoc(doc(db, 'publicUsers', uid), {
        onlineStatus: document.visibilityState === 'visible' ? 'online' : 'offline',
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [authUser, publicUser?.uid]);

  // Derived stats
  const logsByDate = useMemo(() => {
    const map: Record<string, DailyLog> = {};
    for (const l of logs) map[l.dateKey] = l;
    return map;
  }, [logs]);

  const activeHabits = useMemo(() => habits.filter((h) => h.isActive), [habits]);
  const todayLog = logsByDate[todayKey];
  const currentStreak = useMemo(() => computeStreak(logsByDate, todayKey), [logsByDate, todayKey]);

  // Ensure a fresh empty log exists on a new day without altering any previous days' logs
  const initializedTodayRef = useRef<string>('');
  useEffect(() => {
    if (!authUser || !publicUser || activeHabits.length === 0) return;
    if (logsByDate[todayKey] || initializedTodayRef.current === todayKey) return;
    initializedTodayRef.current = todayKey;

    setDoc(doc(db, 'users', authUser.uid, 'dailyLogs', todayKey), {
      uid: authUser.uid,
      dateKey: todayKey,
      monthKey: getMonthKey(),
      completedHabitIds: [],
      completedCount: 0,
      totalCount: activeHabits.length,
      completionPct: 0,
      notes: '',
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);

    updateDoc(doc(db, 'publicUsers', authUser.uid), {
      todayCompletionPct: 0,
      todayCompletedCount: 0,
      todayTotalCount: activeHabits.length,
      currentStreak,
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  }, [authUser, publicUser, activeHabits.length, logsByDate, todayKey, currentStreak]);

  const todayStats = useMemo(() => {
    const completedSet = new Set(todayLog?.completedHabitIds || []);
    const total = activeHabits.length;
    const completed = activeHabits.filter((h) => completedSet.has(h.id)).length;
    const pending = Math.max(0, total - completed);
    const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
    return { total, completed, pending, pct };
  }, [activeHabits, todayLog]);

  const triggerBrowserNotification = (title: string, body: string) => {
    const item: InAppNotification = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title,
      body,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      read: false,
    };
    setInAppNotifications((prev) => [item, ...prev].slice(0, 20));
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        new Notification(title, { body });
      } catch {
        // Fallback handled by in-app tray
      }
    }
  };

  // In-browser smart reminder scheduler
  useEffect(() => {
    if (!publicUser || (notificationConfig && !notificationConfig.pushEnabled)) return;
    const checkReminders = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const dKey = getDateKey(now);
      for (const rem of reminders) {
        if (!rem.enabled || rem.time !== hhmm) continue;
        const firedKey = `dailytrack_rem_fired_${publicUser.uid}_${dKey}_${rem.id}`;
        if (localStorage.getItem(firedKey)) continue;
        localStorage.setItem(firedKey, '1');
        triggerBrowserNotification(
          rem.label,
          formatReminderMessage(rem.messageTemplate, todayStats)
        );
      }
    };
    const id = setInterval(checkReminders, 25000);
    return () => clearInterval(id);
  }, [publicUser, reminders, notificationConfig, todayStats]);

  const acceptedFriendships = useMemo(
    () => friendships.filter((f) => f.status === 'accepted'),
    [friendships]
  );

  const acceptedFriendsProfiles = useMemo(() => {
    if (!authUser) return [];
    return acceptedFriendships
      .map((f) => profilesByUid[f.userA === authUser.uid ? f.userB : f.userA])
      .filter((p): p is PublicUser => Boolean(p));
  }, [acceptedFriendships, profilesByUid, authUser]);

  const pendingRequestsCount = useMemo(() => {
    if (!authUser) return 0;
    return friendships.filter((f) => f.status === 'pending' && f.recipientId === authUser.uid).length;
  }, [friendships, authUser]);

  const threadsByPairId = useMemo(() => {
    const map: Record<string, ChatThread> = {};
    for (const t of threads) map[t.id] = t;
    return map;
  }, [threads]);

  const unreadMessagesCount = useMemo(() => {
    if (!authUser) return 0;
    return threads.reduce((sum, t) => {
      if (t.userA === authUser.uid) return sum + (t.unreadCountA || 0);
      if (t.userB === authUser.uid) return sum + (t.unreadCountB || 0);
      return sum;
    }, 0);
  }, [threads, authUser]);

  const unreadInAppNotifs = inAppNotifications.filter((n) => !n.read).length;

  const handleToggleHabitForDate = async (habitId: string, dateKey: string) => {
    if (!authUser || !publicUser) return;
    await toggleHabitCompletion({
      uid: authUser.uid,
      dateKey,
      habitId,
      activeHabits,
      existingLog: logsByDate[dateKey],
      allLogs: logs,
      publicUser,
    });
  };

  const handleLogout = async () => {
    if (authUser && publicUser) {
      await updateDoc(doc(db, 'publicUsers', authUser.uid), {
        onlineStatus: 'offline',
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
    await signOut(auth);
  };

  if (!authReady || (authUser && profileLoading && !publicUser)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 text-sm">
        Loading DailyTrack AI...
      </div>
    );
  }

  if (!authUser || !publicUser) {
    return (
      <ErrorBoundary>
        <AuthView
          pendingGoogleUser={authUser}
          onProfileReady={() => setActiveTab('dashboard')}
          theme={theme}
          onToggleTheme={() => handleSetTheme(theme === 'dark' ? 'light' : 'dark')}
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
        {/* Desktop Sidebar (248px) */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-30">
          <div className="h-16 px-6 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
            <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
              DailyTrack AI
            </span>
          </div>

          <nav className="flex-1 p-3.5 space-y-1 overflow-y-auto">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              const badge =
                item.id === 'friends'
                  ? pendingRequestsCount
                  : item.id === 'messages'
                  ? unreadMessagesCount
                  : 0;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  <span className="flex items-center gap-3 whitespace-nowrap">
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </span>
                  {badge > 0 && (
                    <span className="font-mono-num text-[11px] font-bold px-1.5 py-0.5 rounded-md bg-emerald-600 text-white">
                      {badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex items-center gap-3">
              <Avatar src={publicUser.photoURL} name={publicUser.fullName} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {publicUser.fullName}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  @{publicUser.username}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleSetTheme(theme === 'dark' ? 'light' : 'dark')}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Log Out
            </button>
          </div>
        </aside>

        {/* Main Viewport */}
        <div className="flex-1 lg:pl-64 flex flex-col min-w-0 pb-20 lg:pb-8">
          {/* Top Bar */}
          <header className="sticky top-0 z-20 h-12 lg:h-16 px-4 sm:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="lg:hidden font-display text-base font-bold tracking-tight whitespace-nowrap">
                DailyTrack AI
              </span>
              <span className="hidden lg:inline text-sm font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {NAV_ITEMS.find((i) => i.id === activeTab)?.label}
              </span>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setNotifTrayOpen(!notifTrayOpen);
                    setInAppNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
                  }}
                  className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 relative cursor-pointer"
                  aria-label="Open notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadInAppNotifs > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadInAppNotifs}
                    </span>
                  )}
                </button>

                {notifTrayOpen && (
                  <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-4 z-50">
                    <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Recent Reminders
                      </span>
                      <button
                        type="button"
                        onClick={() => setNotifTrayOpen(false)}
                        className="text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {inAppNotifications.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400 py-4 text-center">
                        No reminders triggered yet today. Configure times in Settings.
                      </p>
                    ) : (
                      <ul className="space-y-2.5 max-h-64 overflow-y-auto">
                        {inAppNotifications.map((n) => (
                          <li key={n.id} className="text-xs pb-2 border-b border-slate-100 dark:border-slate-800 last:border-0">
                            <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-200">
                              <span>{n.title}</span>
                              <span className="font-mono-num text-[10px] text-slate-400">{n.time}</span>
                            </div>
                            <p className="text-slate-600 dark:text-slate-400 mt-0.5">{n.body}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className="lg:hidden cursor-pointer"
                aria-label="Open profile settings"
              >
                <Avatar src={publicUser.photoURL} name={publicUser.fullName} size="sm" />
              </button>
            </div>
          </header>

          {/* Page Content */}
          <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 sm:py-8">
            {activeTab === 'dashboard' && (
              <DashboardView
                publicUser={publicUser}
                todayKey={todayKey}
                activeHabits={activeHabits}
                todayLog={todayLog}
                currentStreak={currentStreak}
                friends={acceptedFriendsProfiles}
                reminders={reminders}
                unreadMessagesCount={unreadMessagesCount}
                pendingRequestsCount={pendingRequestsCount}
                onToggleHabit={(habitId) => handleToggleHabitForDate(habitId, todayKey)}
                onNavigate={setActiveTab}
              />
            )}

            {activeTab === 'habits' && (
              <HabitsView
                uid={authUser.uid}
                habits={habits}
                logsByDate={logsByDate}
                todayKey={todayKey}
                onToggleHabitForDate={handleToggleHabitForDate}
              />
            )}

            {activeTab === 'friends' && (
              <FriendsView
                currentUser={publicUser}
                friendships={friendships}
                profilesByUid={profilesByUid}
                onOpenChatWith={(fUid) => {
                  setChatFriendUid(fUid);
                  setActiveTab('messages');
                }}
              />
            )}

            {activeTab === 'messages' && (
              <MessagesView
                currentUser={publicUser}
                acceptedFriendships={acceptedFriendships}
                profilesByUid={profilesByUid}
                threadsByPairId={threadsByPairId}
                selectedFriendUid={chatFriendUid}
                onSelectFriend={setChatFriendUid}
              />
            )}

            {activeTab === 'leaderboard' && <LeaderboardView currentUser={publicUser} />}

            {activeTab === 'analytics' && (
              <AnalyticsView
                habits={habits}
                logs={logs}
                logsByDate={logsByDate}
                todayKey={todayKey}
                currentStreak={currentStreak}
              />
            )}

            {activeTab === 'assistant' && (
              <AssistantView
                publicUser={publicUser}
                privateInfo={privateInfo}
                habits={habits}
                logs={logs}
                todayKey={todayKey}
                currentStreak={currentStreak}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsView
                publicUser={publicUser}
                privateInfo={privateInfo}
                reminders={reminders}
                notificationConfig={notificationConfig}
                todayStats={todayStats}
                theme={theme}
                onSetTheme={handleSetTheme}
                onTriggerBrowserNotification={triggerBrowserNotification}
                onLogout={handleLogout}
              />
            )}
          </main>
        </div>

        {/* Mobile Bottom Navigation Bar */}
        <nav
          aria-label="Mobile Navigation"
          className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 flex items-center overflow-x-auto px-1"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex-1 min-w-[54px] h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium cursor-pointer ${
                  isActive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span className="truncate">{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </ErrorBoundary>
  );
}
