# DailyTrack AI Security Specification

## 1. Data Invariants
1. **PII Isolation**: Email addresses, FCM tokens, and personal sleep/water goals live strictly in `/users/{uid}/private/info` and are readable/writable only by `request.auth.uid == uid`.
2. **Unique Usernames**: Every user's lowercase username is claimed in `/usernames/{username}` with `uid == request.auth.uid`, preventing hijacking or collisions.
3. **Owner-Isolated Habits & Logs**: Habits, daily logs, reminders, and notification configs live under `/users/{uid}/...` and cannot be read, listed, modified, or deleted by any other user.
4. **Accepted-Friend Messaging Gate**: Messages in `/chats/{chatId}/messages/{messageId}` and thread metadata in `/chats/{chatId}` require `/friendships/{chatId}` to exist with `status == 'accepted'` and `request.auth.uid` as a participant. Blocked or rejected users are denied immediately.
5. **Bounded Payloads & Server Timestamps**: Every string has strict length limits, IDs match `^[a-zA-Z0-9_\\-]+$`, arrays are strictly bounded, and `createdAt`/`updatedAt` must match `request.time`.
6. **Leaderboard Bounds**: Users can only write their own `/monthlyLeaderboard/{monthKey}/entries/{uid}` document with bounded values (`0 <= completionPct <= 100`, `0 <= consistencyScore <= 100`, `0 <= activeDays <= 31`).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Field Injection on Public Profile**: `{ uid, username, ..., isAdmin: true }` -> Rejected by `keys().hasOnly(...)`.
2. **Identity Spoofing on Habit Create**: User A attempts to create `/users/{userB}/habits/h1` with `uid: userB` -> Rejected by `isOwner(uid)`.
3. **PII Cross-Read**: User A attempts `get` on `/users/{userB}/private/info` -> Rejected by `isOwner(uid)`.
4. **Blanket List Scraping**: Unauthenticated user or User A attempts `list` on `/friendships` without `users` array-contains filter -> Rejected by `request.auth.uid in resource.data.users`.
5. **Username Hijacking**: User A attempts to overwrite `/usernames/arun` owned by User B -> Rejected by `!exists(...)` on create and `existing().uid == request.auth.uid` on delete/update.
6. **Chat Bypass (Non-Friend)**: User A attempts to create a message in `/chats/{userA_userC}/messages/m1` when no accepted friendship exists -> Rejected by `get(/databases/$(database)/documents/friendships/$(chatId)).data.status == 'accepted'`.
7. **Chat Bypass (Blocked)**: User A attempts to send a message after User B set friendship status to `'blocked'` -> Rejected by `status == 'accepted'`.
8. **Self-Accepting Friend Request**: Requester A sends a `pending` request to B, then A tries to update `status` to `'accepted'` -> Rejected because `accept/reject` requires `existing().recipientId == request.auth.uid`.
9. **Score Poisoning on Leaderboard**: User A submits `completionPct: 999` or writes to `/monthlyLeaderboard/2026-12/entries/{userB}` -> Rejected by `isOwner(uid)` and `0..100` bounds.
10. **Path Variable Poisoning**: Document ID > 128 chars or containing invalid symbols -> Rejected by `isValidId()`.
11. **Timestamp Forgery**: Payload supplies `createdAt` in the past or future instead of `serverTimestamp()` -> Rejected by `incoming().createdAt == request.time`.
12. **Giant String DoS**: Habit title or chat message > max length (e.g. 5000 chars) -> Rejected by `.size() <= max`.
