import React, { useState } from 'react';
import {
  Bell,
  Plus,
  Trash2,
  Upload,
  Sun,
  Moon,
  Shield,
  KeyRound,
  AlertTriangle,
  CheckCircle2,
  Send,
} from 'lucide-react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType, requestFcmToken } from '../lib/firebase';
import { AVATAR_PRESETS } from '../lib/defaults';
import { formatReminderMessage, formatTime12h, getMonthKey } from '../lib/dateUtils';
import {
  deleteAccountAndData,
  deleteReminderItem,
  isUsernameAvailable,
  normalizeUsername,
  saveReminder,
  toggleReminderEnabled,
  updateUsernameAtomic,
  uploadProfilePicture,
} from '../lib/dataService';
import type {
  NotificationConfig,
  PrivateUserInfo,
  PublicUser,
  Reminder,
  ReminderPeriod,
} from '../types';
import { Avatar } from './Avatar';

interface SettingsViewProps {
  publicUser: PublicUser;
  privateInfo: PrivateUserInfo | null;
  reminders: Reminder[];
  notificationConfig: NotificationConfig | null;
  todayStats: { total: number; completed: number; pending: number; pct: number };
  theme: 'light' | 'dark';
  onSetTheme: (next: 'light' | 'dark') => void;
  onTriggerBrowserNotification: (title: string, body: string) => void;
  onLogout: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  publicUser,
  privateInfo,
  reminders,
  notificationConfig,
  todayStats,
  theme,
  onSetTheme,
  onTriggerBrowserNotification,
  onLogout,
}) => {
  const [section, setSection] = useState<'profile' | 'notifications' | 'privacy' | 'security'>('profile');

  // Profile & Goals State
  const [fullName, setFullName] = useState(publicUser.fullName);
  const [usernameInput, setUsernameInput] = useState(publicUser.username);
  const [bio, setBio] = useState(publicUser.bio || '');
  const [photoURL, setPhotoURL] = useState(publicUser.photoURL || '');
  const [personalGoals, setPersonalGoals] = useState(privateInfo?.personalGoals || '');
  const [waterTarget, setWaterTarget] = useState(privateInfo?.dailyWaterTargetLiters ?? 3);
  const [screenLimit, setScreenLimit] = useState(privateInfo?.screenTimeLimitHours ?? 3);
  const [wakeUpTime, setWakeUpTime] = useState(privateInfo?.wakeUpTime || '06:30');
  const [sleepTime, setSleepTime] = useState(privateInfo?.sleepTime || '22:30');

  // Privacy State
  const [shareCompletion, setShareCompletion] = useState(publicUser.shareCompletion);
  const [showOnlineStatus, setShowOnlineStatus] = useState(publicUser.showOnlineStatus);
  const [showOnLeaderboard, setShowOnLeaderboard] = useState(publicUser.showOnLeaderboard);

  // Notifications State
  const [newRemLabel, setNewRemLabel] = useState('');
  const [newRemTime, setNewRemTime] = useState('15:00');
  const [newRemPeriod, setNewRemPeriod] = useState<ReminderPeriod>('afternoon');
  const [fcmStatusMsg, setFcmStatusMsg] = useState('');
  const [browserPerm, setBrowserPerm] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  // Security State
  const [currentPw, setCurrentPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const clearAlerts = () => {
    setFeedback('');
    setErrorMsg('');
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    clearAlerts();
    setSaving(true);
    try {
      const url = await uploadProfilePicture(publicUser.uid, file);
      setPhotoURL(url);
      await updateDoc(doc(db, 'publicUsers', publicUser.uid), {
        photoURL: url,
        updatedAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
      setFeedback('Profile picture updated.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to upload profile picture.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    const cleanNewUser = normalizeUsername(usernameInput);
    if (cleanNewUser.length < 3) {
      setErrorMsg('Username must be at least 3 characters (letters, numbers, underscores).');
      return;
    }
    if (!fullName.trim()) {
      setErrorMsg('Full name is required.');
      return;
    }
    setSaving(true);
    try {
      const monthKey = getMonthKey();
      if (cleanNewUser !== publicUser.username) {
        const available = await isUsernameAvailable(cleanNewUser);
        if (!available) {
          setErrorMsg(`Username "@${cleanNewUser}" is already taken.`);
          setSaving(false);
          return;
        }
        await updateUsernameAtomic({
          uid: publicUser.uid,
          oldUsername: publicUser.username,
          newUsername: cleanNewUser,
          monthKey,
        });
      }

      await updateDoc(doc(db, 'publicUsers', publicUser.uid), {
        fullName: fullName.trim().slice(0, 80),
        bio: bio.trim().slice(0, 240),
        photoURL: photoURL.slice(0, 80000),
        updatedAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'users', publicUser.uid, 'private', 'info'), {
        personalGoals: personalGoals.trim().slice(0, 500),
        dailyWaterTargetLiters: Math.max(0.5, Math.min(10, Number(waterTarget) || 3)),
        screenTimeLimitHours: Math.max(0.5, Math.min(16, Number(screenLimit) || 3)),
        wakeUpTime,
        sleepTime,
        updatedAt: serverTimestamp(),
      });

      setFeedback('Profile and personal goals saved.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePrivacy = async () => {
    clearAlerts();
    setSaving(true);
    try {
      await updateDoc(doc(db, 'publicUsers', publicUser.uid), {
        shareCompletion,
        showOnlineStatus,
        showOnLeaderboard,
        updatedAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
      // Sync leaderboard visibility for current month
      const monthKey = getMonthKey();
      await updateDoc(doc(db, 'monthlyLeaderboard', monthKey, 'entries', publicUser.uid), {
        visible: showOnLeaderboard,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
      setFeedback('Privacy preferences saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `publicUsers/${publicUser.uid}`);
    } finally {
      setSaving(false);
    }
  };

  const handleRequestPermission = async () => {
    clearAlerts();
    if (typeof Notification === 'undefined') {
      setFcmStatusMsg('Browser notifications are not supported on this device/browser.');
      return;
    }
    const perm = await Notification.requestPermission();
    setBrowserPerm(perm);
    if (perm === 'granted') {
      const fcmRes = await requestFcmToken();
      if (fcmRes.token) {
        await updateDoc(doc(db, 'users', publicUser.uid, 'private', 'info'), {
          fcmToken: fcmRes.token,
          updatedAt: serverTimestamp(),
        });
        setFcmStatusMsg('Browser permission granted and FCM push token registered.');
      } else {
        setFcmStatusMsg(
          fcmRes.reason ||
            'Browser notifications granted. Background push requires a VAPID key & Cloud Function.'
        );
      }
    } else {
      setFcmStatusMsg('Notification permission was denied in browser settings.');
    }
  };

  const handleToggleGlobalPush = async () => {
    if (!notificationConfig) return;
    await updateDoc(doc(db, 'users', publicUser.uid, 'notificationSettings', 'config'), {
      pushEnabled: !notificationConfig.pushEnabled,
      updatedAt: serverTimestamp(),
    });
  };

  const handleAddReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRemLabel.trim()) return;
    clearAlerts();
    await saveReminder(publicUser.uid, null, {
      label: newRemLabel.trim(),
      time: newRemTime,
      period: newRemPeriod,
      enabled: true,
      messageTemplate:
        'Reminder: {completed}/{total} habits complete ({pct}%). {pending} remaining.',
    });
    setNewRemLabel('');
    setFeedback('Custom reminder added.');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    clearAlerts();
    const user = auth.currentUser;
    if (!user || !user.email) {
      setErrorMsg('Password changes apply to email/password accounts.');
      return;
    }
    if (newPw.length < 6) {
      setErrorMsg('New password must be at least 6 characters.');
      return;
    }
    if (newPw !== confirmPw) {
      setErrorMsg('New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const cred = EmailAuthProvider.credential(user.email, currentPw);
      await reauthenticateWithCredential(user, cred);
      await updatePassword(user, newPw);
      setCurrentPw('');
      setNewPw('');
      setConfirmPw('');
      setFeedback('Password updated securely.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to update password. Check your current password.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    clearAlerts();
    const user = auth.currentUser;
    if (!user) return;
    if (deleteConfirmText !== publicUser.username) {
      setErrorMsg(`Type "${publicUser.username}" exactly to confirm account deletion.`);
      return;
    }
    setSaving(true);
    try {
      await deleteAccountAndData(user, publicUser.username);
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message.includes('requires-recent-login')
          ? 'Please sign out and sign back in before deleting your account.'
          : err instanceof Error
          ? err.message
          : 'Unable to delete account.'
      );
      setSaving(false);
    }
  };

  const groupedReminders: Record<ReminderPeriod, Reminder[]> = {
    morning: reminders.filter((r) => r.period === 'morning').sort((a, b) => a.time.localeCompare(b.time)),
    afternoon: reminders.filter((r) => r.period === 'afternoon').sort((a, b) => a.time.localeCompare(b.time)),
    night: reminders.filter((r) => r.period === 'night').sort((a, b) => a.time.localeCompare(b.time)),
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Profile &amp; Settings
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Manage your profile, goals, smart notification schedule, privacy controls, and account security.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onSetTheme(theme === 'dark' ? 'light' : 'dark')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-rose-600 dark:text-rose-400 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Log Out
          </button>
        </div>
      </div>

      {/* Section Tabs */}
      <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 rounded-xl overflow-x-auto">
        {(
          [
            { id: 'profile', label: 'Profile & Goals' },
            { id: 'notifications', label: 'Smart Notifications' },
            { id: 'privacy', label: 'Privacy Controls' },
            { id: 'security', label: 'Security & Account' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSection(tab.id);
              clearAlerts();
            }}
            className={`px-4 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              section === tab.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* PROFILE & GOALS */}
      {section === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6"
        >
          {/* Avatar Section */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-slate-100 dark:border-slate-800">
            <Avatar src={photoURL} name={fullName} size="xl" />
            <div className="space-y-2">
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Profile Picture
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {AVATAR_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPhotoURL(p.url)}
                    className={`w-9 h-9 rounded-full overflow-hidden border-2 cursor-pointer ${
                      photoURL === p.url ? 'border-emerald-600' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={p.url} alt={p.label} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  Upload Photo
                  <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
                </label>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Unique Username
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-2.5 text-slate-400 text-sm">@</span>
                <input
                  type="text"
                  required
                  maxLength={30}
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(normalizeUsername(e.target.value))}
                  className="w-full pl-8 pr-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Short Bio
            </label>
            <input
              type="text"
              maxLength={240}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Personal Focus &amp; Goals
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={personalGoals}
              onChange={(e) => setPersonalGoals(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Water Target (L)
              </label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={10}
                value={waterTarget}
                onChange={(e) => setWaterTarget(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Screen Limit (hrs)
              </label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={16}
                value={screenLimit}
                onChange={(e) => setScreenLimit(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Wake Up Time
              </label>
              <input
                type="time"
                value={wakeUpTime}
                onChange={(e) => setWakeUpTime(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Sleep Time
              </label>
              <input
                type="time"
                value={sleepTime}
                onChange={(e) => setSleepTime(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono-num"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Profile & Goals'}
            </button>
          </div>
        </form>
      )}

      {/* SMART NOTIFICATIONS */}
      {section === 'notifications' && (
        <div className="space-y-6">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Bell className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Notification Permissions &amp; Delivery
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Browser status: <span className="font-semibold">{browserPerm}</span> · Dynamic
                  alerts display live completion ({todayStats.completed}/{todayStats.total} ·{' '}
                  {todayStats.pct}%).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRequestPermission}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-xs font-medium cursor-pointer"
                >
                  Enable Browser Push
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onTriggerBrowserNotification(
                      'DailyTrack AI Progress Update',
                      formatReminderMessage(undefined, todayStats)
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send Test Notification
                </button>
              </div>
            </div>

            {fcmStatusMsg && (
              <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-950 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                {fcmStatusMsg}
              </p>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <div className="font-medium text-slate-800 dark:text-slate-200">
                  Enable Scheduled Daily Reminders
                </div>
                <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                  Active reminders fire automatically while DailyTrack AI is open. Background push
                  when closed requires Firebase Cloud Functions + VAPID setup (not yet verified on
                  an external mobile device).
                </div>
              </div>
              <input
                type="checkbox"
                checked={notificationConfig?.pushEnabled ?? true}
                onChange={handleToggleGlobalPush}
                className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0 ml-4"
              />
            </div>
          </section>

          {/* Morning / Afternoon / Night Reminder Schedule */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
            {(['morning', 'afternoon', 'night'] as ReminderPeriod[]).map((period) => (
              <div key={period}>
                <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3 capitalize">
                  {period} Reminders
                </h3>
                {groupedReminders[period].length === 0 ? (
                  <p className="text-xs text-slate-400 mb-2">No reminders in this period.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border-y border-slate-100 dark:border-slate-800">
                    {groupedReminders[period].map((rem) => (
                      <div key={rem.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            {rem.label}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            Preview: {formatReminderMessage(rem.messageTemplate, todayStats)}
                          </div>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <input
                            type="time"
                            value={rem.time}
                            onChange={(e) =>
                              saveReminder(publicUser.uid, rem.id, {
                                label: rem.label,
                                time: e.target.value,
                                period: rem.period,
                                enabled: rem.enabled,
                                messageTemplate: rem.messageTemplate || '',
                              })
                            }
                            aria-label={`Time for ${rem.label}`}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs font-mono-num"
                          />
                          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={rem.enabled}
                              onChange={() => toggleReminderEnabled(publicUser.uid, rem)}
                              className="w-4 h-4 accent-emerald-600 cursor-pointer"
                            />
                            {rem.enabled ? 'On' : 'Off'}
                          </label>
                          <button
                            type="button"
                            onClick={() => deleteReminderItem(publicUser.uid, rem.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                            aria-label={`Delete ${rem.label}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {/* Add Custom Reminder */}
            <form onSubmit={handleAddReminder} className="pt-2 flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                required
                maxLength={100}
                value={newRemLabel}
                onChange={(e) => setNewRemLabel(e.target.value)}
                placeholder="New reminder label (e.g., Afternoon hydration check)"
                className="flex-1 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <input
                type="time"
                value={newRemTime}
                onChange={(e) => setNewRemTime(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm font-mono-num"
              />
              <select
                value={newRemPeriod}
                onChange={(e) => setNewRemPeriod(e.target.value as ReminderPeriod)}
                className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              >
                <option value="morning">Morning</option>
                <option value="afternoon">Afternoon</option>
                <option value="night">Night</option>
              </select>
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-sm font-medium whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </form>
          </section>
        </div>
      )}

      {/* PRIVACY CONTROLS */}
      {section === 'privacy' && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex items-center gap-2 mb-2">
            <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              What Friends &amp; Community Can See
            </h2>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            <label className="py-3.5 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Share Daily Habit Completion Percentage
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Allow accepted friends to see your daily completion % and current streak.
                </div>
              </div>
              <input
                type="checkbox"
                checked={shareCompletion}
                onChange={(e) => setShareCompletion(e.target.checked)}
                className="w-4 h-4 accent-emerald-600"
              />
            </label>

            <label className="py-3.5 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Show Online Presence Status
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Display when you are actively online in Friends and Messages.
                </div>
              </div>
              <input
                type="checkbox"
                checked={showOnlineStatus}
                onChange={(e) => setShowOnlineStatus(e.target.checked)}
                className="w-4 h-4 accent-emerald-600"
              />
            </label>

            <label className="py-3.5 flex items-center justify-between gap-4 cursor-pointer">
              <div>
                <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Appear on Monthly Leaderboard
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Include your monthly completion rank in the public leaderboard.
                </div>
              </div>
              <input
                type="checkbox"
                checked={showOnLeaderboard}
                onChange={(e) => setShowOnLeaderboard(e.target.checked)}
                className="w-4 h-4 accent-emerald-600"
              />
            </label>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={handleSavePrivacy}
              className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Privacy Settings'}
            </button>
          </div>
        </section>
      )}

      {/* SECURITY & ACCOUNT */}
      {section === 'security' && (
        <div className="space-y-6">
          <form
            onSubmit={handleChangePassword}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Change Password
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              For email/password accounts, re-enter your current password to set a new one.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="password"
                required
                value={currentPw}
                onChange={(e) => setCurrentPw(e.target.value)}
                placeholder="Current password"
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <input
                type="password"
                required
                value={newPw}
                onChange={(e) => setNewPw(e.target.value)}
                placeholder="New password (min 6)"
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
              <input
                type="password"
                required
                value={confirmPw}
                onChange={(e) => setConfirmPw(e.target.value)}
                placeholder="Confirm new password"
                className="px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-sm font-medium cursor-pointer disabled:opacity-50"
              >
                Update Password
              </button>
            </div>
          </form>

          <section className="rounded-2xl border border-rose-200 dark:border-rose-900 bg-rose-50/40 dark:bg-rose-950/20 p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-rose-700 dark:text-rose-400">
              Delete Account Permanently
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              This permanently removes your habits, daily logs, reminders, profile, and leaderboard
              standing. Type <strong>{publicUser.username}</strong> to confirm.
            </p>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder={`Type ${publicUser.username}`}
                className="flex-1 px-3.5 py-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-950 text-sm"
              />
              <button
                type="button"
                disabled={saving}
                onClick={handleDeleteAccount}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-medium cursor-pointer disabled:opacity-50 shrink-0"
              >
                Delete My Account
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
