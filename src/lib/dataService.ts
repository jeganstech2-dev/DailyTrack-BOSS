import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  deleteDoc,
  writeBatch,
  where,
  limit,
  addDoc,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { deleteUser, User } from 'firebase/auth';
import { db, storage, handleFirestoreError, OperationType } from './firebase';
import { DEFAULT_HABITS, DEFAULT_REMINDERS } from './defaults';
import { computeMonthlyMetrics, computeStreak, getDateKey, getMonthKey } from './dateUtils';
import type {
  DailyLog,
  Habit,
  HabitCategory,
  PublicUser,
  Reminder,
  ReminderPeriod,
} from '../types';

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const clean = normalizeUsername(username);
  if (clean.length < 3 || clean.length > 30) return false;
  const path = `usernames/${clean}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', clean));
    return !snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function compressImageToDataUrl(file: File, maxSize = 160): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context unavailable'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load image file.'));
    };
    img.src = objectUrl;
  });
}

export async function uploadProfilePicture(uid: string, file: File): Promise<string> {
  const compressedDataUrl = await compressImageToDataUrl(file, 192);
  try {
    const res = await fetch(compressedDataUrl);
    const blob = await res.blob();
    const storageRef = ref(storage, `avatars/${uid}/profile.jpg`);
    await uploadBytes(storageRef, blob, { contentType: 'image/jpeg' });
    const downloadUrl = await getDownloadURL(storageRef);
    return downloadUrl;
  } catch {
    // Fallback to compact compressed JPEG (< 30KB) if Firebase Storage rules are not yet enabled
    return compressedDataUrl;
  }
}

export async function provisionNewUserAccount(params: {
  user: User;
  fullName: string;
  username: string;
  photoURL?: string;
}): Promise<void> {
  const { user, fullName, photoURL } = params;
  const username = normalizeUsername(params.username);
  const uid = user.uid;
  const cleanName = fullName.trim().slice(0, 80) || username;
  const todayKey = getDateKey();
  const monthKey = getMonthKey();

  try {
    const batch = writeBatch(db);

    // 1. Atomic username claim + public profile
    batch.set(doc(db, 'usernames', username), {
      uid,
      createdAt: serverTimestamp(),
    });

    batch.set(doc(db, 'publicUsers', uid), {
      uid,
      username,
      fullName: cleanName,
      photoURL: (photoURL || '').slice(0, 80000),
      bio: 'Building steady daily habits with DailyTrack AI.',
      onlineStatus: 'online',
      lastActiveAt: serverTimestamp(),
      shareCompletion: true,
      showOnlineStatus: true,
      showOnLeaderboard: true,
      todayCompletionPct: 0,
      todayCompletedCount: 0,
      todayTotalCount: DEFAULT_HABITS.length,
      currentStreak: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 2. Private PII & personal goals
    batch.set(doc(db, 'users', uid, 'private', 'info'), {
      uid,
      email: (user.email || `${username}@dailytrack.local`).slice(0, 160),
      personalGoals: 'Stay consistent with hydration, movement, learning, and mindful screen time.',
      dailyWaterTargetLiters: 3,
      screenTimeLimitHours: 3,
      wakeUpTime: '06:30',
      sleepTime: '22:30',
      theme: 'light',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // 3. Notification config
    batch.set(doc(db, 'users', uid, 'notificationSettings', 'config'), {
      uid,
      pushEnabled: true,
      soundEnabled: true,
      updatedAt: serverTimestamp(),
    });

    // 4. Initial leaderboard entry for current month
    batch.set(doc(db, 'monthlyLeaderboard', monthKey, 'entries', uid), {
      uid,
      username,
      fullName: cleanName,
      photoURL: (photoURL || '').slice(0, 80000),
      monthKey,
      completionPct: 0,
      consistencyScore: 0,
      totalCompleted: 0,
      activeDays: 0,
      visible: true,
      updatedAt: serverTimestamp(),
    });

    // 5. Seed 10 default daily habits
    DEFAULT_HABITS.forEach((h, idx) => {
      const habitRef = doc(db, 'users', uid, 'habits', `default_${idx + 1}`);
      batch.set(habitRef, {
        uid,
        title: h.title,
        description: h.description,
        category: h.category,
        targetValue: h.targetValue,
        targetUnit: h.targetUnit,
        scheduledTime: h.scheduledTime,
        sortOrder: h.sortOrder,
        isActive: true,
        isDefault: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // 6. Seed 6 default smart reminders
    DEFAULT_REMINDERS.forEach((r, idx) => {
      const remRef = doc(db, 'users', uid, 'reminders', `default_rem_${idx + 1}`);
      batch.set(remRef, {
        uid,
        label: r.label,
        time: r.time,
        period: r.period,
        enabled: r.enabled,
        messageTemplate: r.messageTemplate,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    // 7. Create today's initial daily log
    batch.set(doc(db, 'users', uid, 'dailyLogs', todayKey), {
      uid,
      dateKey: todayKey,
      monthKey,
      completedHabitIds: [],
      completedCount: 0,
      totalCount: DEFAULT_HABITS.length,
      completionPct: 0,
      notes: '',
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function toggleHabitCompletion(params: {
  uid: string;
  dateKey: string;
  habitId: string;
  activeHabits: Habit[];
  existingLog?: DailyLog;
  allLogs: DailyLog[];
  publicUser: PublicUser;
}): Promise<void> {
  const { uid, dateKey, habitId, activeHabits, existingLog, allLogs, publicUser } = params;
  const monthKey = dateKey.slice(0, 7);
  const currentIds = new Set(existingLog?.completedHabitIds || []);

  if (currentIds.has(habitId)) {
    currentIds.delete(habitId);
  } else {
    currentIds.add(habitId);
  }

  const activeIds = new Set(activeHabits.map((h) => h.id));
  const validCompletedIds = Array.from(currentIds).filter((id) => activeIds.has(id));
  const totalCount = activeHabits.length;
  const completedCount = validCompletedIds.length;
  const completionPct = totalCount > 0 ? Math.min(100, Math.round((completedCount / totalCount) * 100)) : 0;

  const updatedLog: DailyLog = {
    id: dateKey,
    uid,
    dateKey,
    monthKey,
    completedHabitIds: validCompletedIds,
    completedCount,
    totalCount,
    completionPct,
    notes: existingLog?.notes || '',
  };

  const mergedLogsMap: Record<string, DailyLog> = {};
  for (const l of allLogs) {
    mergedLogsMap[l.dateKey] = l;
  }
  mergedLogsMap[dateKey] = updatedLog;
  const mergedLogs = Object.values(mergedLogsMap);

  const todayKey = getDateKey();
  const currentStreak = computeStreak(mergedLogsMap, todayKey);
  const monthlyMetrics = computeMonthlyMetrics(mergedLogs, monthKey, todayKey);

  try {
    const logRef = doc(db, 'users', uid, 'dailyLogs', dateKey);
    if (existingLog) {
      await updateDoc(logRef, {
        completedHabitIds: validCompletedIds,
        completedCount,
        totalCount,
        completionPct,
        notes: existingLog.notes || '',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(logRef, {
        uid,
        dateKey,
        monthKey,
        completedHabitIds: validCompletedIds,
        completedCount,
        totalCount,
        completionPct,
        notes: '',
        updatedAt: serverTimestamp(),
      });
    }

    if (dateKey === todayKey) {
      await updateDoc(doc(db, 'publicUsers', uid), {
        todayCompletionPct: completionPct,
        todayCompletedCount: completedCount,
        todayTotalCount: totalCount,
        currentStreak,
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const lbRef = doc(db, 'monthlyLeaderboard', monthKey, 'entries', uid);
    const lbSnap = await getDoc(lbRef);
    const lbPayload = {
      uid,
      username: publicUser.username,
      fullName: publicUser.fullName,
      photoURL: publicUser.photoURL || '',
      monthKey,
      completionPct: monthlyMetrics.completionPct,
      consistencyScore: monthlyMetrics.consistencyScore,
      totalCompleted: monthlyMetrics.totalCompleted,
      activeDays: monthlyMetrics.activeDays,
      visible: publicUser.showOnLeaderboard,
      updatedAt: serverTimestamp(),
    };
    if (lbSnap.exists()) {
      await updateDoc(lbRef, {
        username: lbPayload.username,
        fullName: lbPayload.fullName,
        photoURL: lbPayload.photoURL,
        completionPct: lbPayload.completionPct,
        consistencyScore: lbPayload.consistencyScore,
        totalCompleted: lbPayload.totalCompleted,
        activeDays: lbPayload.activeDays,
        visible: lbPayload.visible,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(lbRef, lbPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/dailyLogs/${dateKey}`);
  }
}

export async function createCustomHabit(params: {
  uid: string;
  title: string;
  description: string;
  category: HabitCategory;
  targetValue: number;
  targetUnit: string;
  scheduledTime: string;
  sortOrder: number;
}): Promise<void> {
  const { uid } = params;
  try {
    await addDoc(collection(db, 'users', uid, 'habits'), {
      uid,
      title: params.title.trim().slice(0, 100),
      description: params.description.trim().slice(0, 240),
      category: params.category,
      targetValue: Math.max(1, Math.min(1000, Number(params.targetValue) || 1)),
      targetUnit: params.targetUnit.trim().slice(0, 30) || 'times',
      scheduledTime: params.scheduledTime.slice(0, 10),
      sortOrder: params.sortOrder,
      isActive: true,
      isDefault: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/habits`);
  }
}

export async function updateHabitItem(
  uid: string,
  habitId: string,
  patch: Partial<Pick<Habit, 'title' | 'description' | 'category' | 'targetValue' | 'targetUnit' | 'scheduledTime' | 'isActive' | 'sortOrder'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'habits', habitId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/habits/${habitId}`);
  }
}

export async function deleteHabitItem(uid: string, habitId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'habits', habitId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/habits/${habitId}`);
  }
}

export async function saveReminder(
  uid: string,
  reminderId: string | null,
  data: {
    label: string;
    time: string;
    period: ReminderPeriod;
    enabled: boolean;
    messageTemplate: string;
  }
): Promise<void> {
  try {
    if (reminderId) {
      await updateDoc(doc(db, 'users', uid, 'reminders', reminderId), {
        label: data.label.trim().slice(0, 100),
        time: data.time,
        period: data.period,
        enabled: data.enabled,
        messageTemplate: data.messageTemplate.trim().slice(0, 240),
        updatedAt: serverTimestamp(),
      });
    } else {
      await addDoc(collection(db, 'users', uid, 'reminders'), {
        uid,
        label: data.label.trim().slice(0, 100),
        time: data.time,
        period: data.period,
        enabled: data.enabled,
        messageTemplate: data.messageTemplate.trim().slice(0, 240),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/reminders`);
  }
}

export async function toggleReminderEnabled(
  uid: string,
  reminder: Reminder
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid, 'reminders', reminder.id), {
      enabled: !reminder.enabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/reminders/${reminder.id}`);
  }
}

export async function deleteReminderItem(uid: string, reminderId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', uid, 'reminders', reminderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}/reminders/${reminderId}`);
  }
}

export function getPairId(uid1: string, uid2: string): string {
  return [uid1, uid2].sort().join('_');
}

export async function searchUsersByUsername(searchTerm: string): Promise<PublicUser[]> {
  const clean = normalizeUsername(searchTerm);
  if (!clean) return [];
  try {
    const q = query(
      collection(db, 'publicUsers'),
      where('username', '>=', clean),
      where('username', '<=', clean + '\uf8ff'),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PublicUser);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'publicUsers');
  }
}

export async function sendFriendRequest(currentUid: string, targetUid: string): Promise<void> {
  if (currentUid === targetUid) throw new Error('You cannot add yourself as a friend.');
  const pairId = getPairId(currentUid, targetUid);
  const [userA, userB] = [currentUid, targetUid].sort();
  try {
    const fRef = doc(db, 'friendships', pairId);
    const existingSnap = await getDoc(fRef);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (existingData.status === 'accepted') throw new Error('You are already friends.');
      if (existingData.status === 'pending') throw new Error('A friend request is already pending.');
      if (existingData.status === 'blocked') throw new Error('This relationship is currently blocked.');
      if (existingData.status === 'rejected') {
        await updateDoc(fRef, {
          status: 'pending',
          requesterId: currentUid,
          recipientId: targetUid,
          updatedAt: serverTimestamp(),
        });
        return;
      }
    }
    await setDoc(fRef, {
      users: [userA, userB],
      userA,
      userB,
      requesterId: currentUid,
      recipientId: targetUid,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already') || error.message.includes('blocked'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `friendships/${pairId}`);
  }
}

export async function respondToFriendRequest(
  friendshipId: string,
  status: 'accepted' | 'rejected'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendships', friendshipId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `friendships/${friendshipId}`);
  }
}

export async function blockFriendship(friendshipId: string, blockerUid: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendships', friendshipId), {
      status: 'blocked',
      blockedBy: blockerUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `friendships/${friendshipId}`);
  }
}

export async function unblockFriendship(friendshipId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendships', friendshipId), {
      status: 'accepted',
      blockedBy: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `friendships/${friendshipId}`);
  }
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `friendships/${friendshipId}`);
  }
}

export async function sendChatMessage(params: {
  senderUid: string;
  recipientUid: string;
  text: string;
}): Promise<void> {
  const { senderUid, recipientUid, text } = params;
  const trimmed = text.trim().slice(0, 1000);
  if (!trimmed) return;
  const chatId = getPairId(senderUid, recipientUid);
  const [userA, userB] = [senderUid, recipientUid].sort();
  const threadRef = doc(db, 'chats', chatId);

  try {
    const threadSnap = await getDoc(threadRef);
    let unreadA = 0;
    let unreadB = 0;
    if (threadSnap.exists()) {
      const data = threadSnap.data();
      unreadA = Number(data.unreadCountA || 0);
      unreadB = Number(data.unreadCountB || 0);
    }

    if (recipientUid === userA) unreadA += 1;
    if (recipientUid === userB) unreadB += 1;

    if (threadSnap.exists()) {
      await updateDoc(threadRef, {
        lastMessageText: trimmed.slice(0, 500),
        lastMessageSenderId: senderUid,
        lastMessageAt: serverTimestamp(),
        unreadCountA: Math.min(10000, unreadA),
        unreadCountB: Math.min(10000, unreadB),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(threadRef, {
        participants: [userA, userB],
        userA,
        userB,
        lastMessageText: trimmed.slice(0, 500),
        lastMessageSenderId: senderUid,
        lastMessageAt: serverTimestamp(),
        unreadCountA: Math.min(10000, unreadA),
        unreadCountB: Math.min(10000, unreadB),
        updatedAt: serverTimestamp(),
      });
    }

    await addDoc(collection(db, 'chats', chatId, 'messages'), {
      senderId: senderUid,
      recipientId: recipientUid,
      text: trimmed,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chats/${chatId}/messages`);
  }
}

export async function markThreadAsRead(chatId: string, currentUid: string, userA: string): Promise<void> {
  try {
    const threadRef = doc(db, 'chats', chatId);
    const snap = await getDoc(threadRef);
    if (!snap.exists()) return;
    if (currentUid === userA) {
      if ((snap.data().unreadCountA || 0) > 0) {
        await updateDoc(threadRef, { unreadCountA: 0, updatedAt: serverTimestamp() });
      }
    } else if ((snap.data().unreadCountB || 0) > 0) {
      await updateDoc(threadRef, { unreadCountB: 0, updatedAt: serverTimestamp() });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chats/${chatId}`);
  }
}

export async function updateUsernameAtomic(params: {
  uid: string;
  oldUsername: string;
  newUsername: string;
  monthKey: string;
}): Promise<void> {
  const { uid, oldUsername, monthKey } = params;
  const cleanNew = normalizeUsername(params.newUsername);
  if (cleanNew.length < 3) throw new Error('Username must be at least 3 characters (letters, numbers, underscores).');
  if (cleanNew === oldUsername) return;

  const available = await isUsernameAvailable(cleanNew);
  if (!available) throw new Error(`Username "@${cleanNew}" is already taken.`);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'usernames', cleanNew), {
      uid,
      createdAt: serverTimestamp(),
    });
    if (oldUsername) {
      batch.delete(doc(db, 'usernames', oldUsername));
    }
    batch.update(doc(db, 'publicUsers', uid), {
      username: cleanNew,
      updatedAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
    });
    const lbRef = doc(db, 'monthlyLeaderboard', monthKey, 'entries', uid);
    const lbSnap = await getDoc(lbRef);
    if (lbSnap.exists()) {
      batch.update(lbRef, {
        username: cleanNew,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `usernames/${cleanNew}`);
  }
}

export async function deleteAccountAndData(user: User, username: string): Promise<void> {
  const uid = user.uid;
  const monthKey = getMonthKey();
  try {
    const habitsSnap = await getDocs(collection(db, 'users', uid, 'habits'));
    const logsSnap = await getDocs(collection(db, 'users', uid, 'dailyLogs'));
    const remSnap = await getDocs(collection(db, 'users', uid, 'reminders'));

    const batch = writeBatch(db);
    habitsSnap.forEach((d) => batch.delete(d.ref));
    logsSnap.forEach((d) => batch.delete(d.ref));
    remSnap.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'users', uid, 'private', 'info'));
    batch.delete(doc(db, 'users', uid, 'notificationSettings', 'config'));
    batch.delete(doc(db, 'publicUsers', uid));
    if (username) batch.delete(doc(db, 'usernames', username));
    batch.delete(doc(db, 'monthlyLeaderboard', monthKey, 'entries', uid));

    await batch.commit();
    await deleteUser(user);
  } catch (error) {
    if (error instanceof Error && error.message.includes('auth/requires-recent-login')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
