import React, { useState } from 'react';
import {
  Search,
  UserPlus,
  UserCheck,
  UserX,
  MessageSquare,
  ShieldBan,
  Check,
  X,
  Eye,
  Flame,
} from 'lucide-react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import type { Friendship, PublicUser } from '../types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  blockFriendship,
  getPairId,
  removeFriendship,
  respondToFriendRequest,
  searchUsersByUsername,
  sendFriendRequest,
  unblockFriendship,
} from '../lib/dataService';
import { Avatar } from './Avatar';

interface FriendsViewProps {
  currentUser: PublicUser;
  friendships: Friendship[];
  profilesByUid: Record<string, PublicUser>;
  onOpenChatWith: (friendUid: string) => void;
}

export const FriendsView: React.FC<FriendsViewProps> = ({
  currentUser,
  friendships,
  profilesByUid,
  onOpenChatWith,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<PublicUser[] | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<PublicUser | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setFeedback('');
    if (!searchTerm.trim()) return;
    setSearching(true);
    try {
      const results = await searchUsersByUsername(searchTerm);
      setSearchResults(results.filter((u) => u.uid !== currentUser.uid));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to search users.');
    } finally {
      setSearching(false);
    }
  };

  const handleToggleShareCompletion = async () => {
    try {
      await updateDoc(doc(db, 'publicUsers', currentUser.uid), {
        shareCompletion: !currentUser.shareCompletion,
        updatedAt: serverTimestamp(),
        lastActiveAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `publicUsers/${currentUser.uid}`);
    }
  };

  const incomingRequests = friendships.filter(
    (f) => f.status === 'pending' && f.recipientId === currentUser.uid
  );
  const outgoingRequests = friendships.filter(
    (f) => f.status === 'pending' && f.requesterId === currentUser.uid
  );
  const acceptedFriends = friendships.filter((f) => f.status === 'accepted');
  const blockedRelationships = friendships.filter(
    (f) => f.status === 'blocked' && f.blockedBy === currentUser.uid
  );

  const getOtherUid = (f: Friendship) => (f.userA === currentUser.uid ? f.userB : f.userA);

  const getRelationshipWith = (targetUid: string): Friendship | undefined => {
    const pairId = getPairId(currentUser.uid, targetUid);
    return friendships.find((f) => f.id === pairId);
  };

  const handleSendRequest = async (targetUid: string) => {
    setErrorMsg('');
    setFeedback('');
    try {
      await sendFriendRequest(currentUser.uid, targetUid);
      setFeedback('Friend request sent.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send friend request.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Quick Share Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
            Friends &amp; Accountability
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Find friends by unique username, view daily progress, and stay motivated together.
          </p>
        </div>
        <button
          type="button"
          onClick={handleToggleShareCompletion}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Eye className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          Sharing completion: {currentUser.shareCompletion ? 'Visible to friends' : 'Hidden'}
        </button>
      </div>

      {/* Search by Username */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
          Find People by Username
        </h2>
        <form onSubmit={handleSearch} className="flex gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search exact or prefix username (e.g., arun)"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-emerald-600 text-white text-sm font-medium whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            {searching ? 'Searching...' : 'Search'}
          </button>
        </form>

        {feedback && (
          <p className="mt-3 text-xs font-medium text-emerald-700 dark:text-emerald-400">{feedback}</p>
        )}
        {errorMsg && (
          <p className="mt-3 text-xs font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
        )}

        {searchResults !== null && (
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            {searchResults.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No users found matching &ldquo;{searchTerm}&rdquo;.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {searchResults.map((user) => {
                  const rel = getRelationshipWith(user.uid);
                  return (
                    <li key={user.uid} className="py-3 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar
                          src={user.photoURL}
                          name={user.fullName}
                          showPresence={user.showOnlineStatus}
                          online={user.onlineStatus === 'online'}
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {user.fullName}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            @{user.username}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {!rel || rel.status === 'rejected' ? (
                          <button
                            type="button"
                            onClick={() => handleSendRequest(user.uid)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Add Friend
                          </button>
                        ) : rel.status === 'pending' ? (
                          <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                            Request Pending
                          </span>
                        ) : rel.status === 'accepted' ? (
                          <button
                            type="button"
                            onClick={() => onOpenChatWith(user.uid)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            Message
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Blocked</span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* Pending Friend Requests */}
      {(incomingRequests.length > 0 || outgoingRequests.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {incomingRequests.length > 0 && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Incoming Requests ({incomingRequests.length})
              </h2>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {incomingRequests.map((req) => {
                  const sender = profilesByUid[req.requesterId];
                  return (
                    <li key={req.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={sender?.photoURL} name={sender?.fullName || 'User'} size="sm" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {sender?.fullName || 'User'}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            @{sender?.username || req.requesterId.slice(0, 8)}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => respondToFriendRequest(req.id, 'accepted')}
                          className="p-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                          aria-label="Accept request"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => respondToFriendRequest(req.id, 'rejected')}
                          className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          aria-label="Reject request"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {outgoingRequests.length > 0 && (
            <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Sent Requests ({outgoingRequests.length})
              </h2>
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {outgoingRequests.map((req) => {
                  const recipient = profilesByUid[req.recipientId];
                  return (
                    <li key={req.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar src={recipient?.photoURL} name={recipient?.fullName || 'User'} size="sm" />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                            {recipient?.fullName || 'User'}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            @{recipient?.username || req.recipientId.slice(0, 8)}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFriendship(req.id)}
                        className="text-xs font-medium text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      )}

      {/* Friends List */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            Your Friends ({acceptedFriends.length})
          </h2>
        </div>

        {acceptedFriends.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
            No friends added yet. Search by username above to connect with friends.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {acceptedFriends.map((f) => {
              const otherUid = getOtherUid(f);
              const friend = profilesByUid[otherUid];
              if (!friend) return null;
              return (
                <div
                  key={f.id}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedProfile(friend)}
                      className="flex items-center gap-3 text-left min-w-0 cursor-pointer group"
                    >
                      <Avatar
                        src={friend.photoURL}
                        name={friend.fullName}
                        size="lg"
                        showPresence={friend.showOnlineStatus}
                        online={friend.onlineStatus === 'online'}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-emerald-600 truncate">
                          {friend.fullName}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          @{friend.username}
                          {friend.showOnlineStatus && (
                            <> · {friend.onlineStatus === 'online' ? 'Online' : 'Offline'}</>
                          )}
                        </div>
                      </div>
                    </button>

                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-lg font-bold text-emerald-700 dark:text-emerald-400">
                        {friend.shareCompletion ? `${friend.todayCompletionPct}%` : '—'}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {friend.shareCompletion ? 'Today' : 'Private'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <button
                      type="button"
                      onClick={() => onOpenChatWith(friend.uid)}
                      className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      Message
                    </button>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setSelectedProfile(friend)}
                        className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                      >
                        Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => blockFriendship(f.id, currentUser.uid)}
                        className="text-slate-500 hover:text-amber-600 cursor-pointer"
                        title="Block user"
                      >
                        Block
                      </button>
                      <button
                        type="button"
                        onClick={() => removeFriendship(f.id)}
                        className="text-slate-500 hover:text-rose-600 cursor-pointer"
                        title="Remove friend"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Blocked Users */}
      {blockedRelationships.length > 0 && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h2 className="font-display text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
            <ShieldBan className="w-4 h-4 text-slate-400" />
            Blocked Contacts ({blockedRelationships.length})
          </h2>
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {blockedRelationships.map((rel) => {
              const other = profilesByUid[getOtherUid(rel)];
              return (
                <li key={rel.id} className="py-2.5 flex items-center justify-between text-xs">
                  <span className="text-slate-700 dark:text-slate-300">
                    {other ? `${other.fullName} (@${other.username})` : getOtherUid(rel)}
                  </span>
                  <button
                    type="button"
                    onClick={() => unblockFriendship(rel.id)}
                    className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                  >
                    Unblock
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Friend Profile Modal */}
      {selectedProfile && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3.5">
                <Avatar
                  src={selectedProfile.photoURL}
                  name={selectedProfile.fullName}
                  size="xl"
                  showPresence={selectedProfile.showOnlineStatus}
                  online={selectedProfile.onlineStatus === 'online'}
                />
                <div>
                  <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    {selectedProfile.fullName}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    @{selectedProfile.username}
                    {selectedProfile.showOnlineStatus && (
                      <> · {selectedProfile.onlineStatus === 'online' ? 'Online' : 'Offline'}</>
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProfile(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedProfile.bio && (
              <p className="text-sm text-slate-600 dark:text-slate-400 mb-5">{selectedProfile.bio}</p>
            )}

            <div className="grid grid-cols-2 gap-4 py-4 border-y border-slate-100 dark:border-slate-800 mb-5">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Today&apos;s Progress</div>
                <div className="font-mono-num text-xl font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
                  {selectedProfile.shareCompletion
                    ? `${selectedProfile.todayCompletionPct}% (${selectedProfile.todayCompletedCount}/${selectedProfile.todayTotalCount})`
                    : 'Hidden by user'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Streak</div>
                <div className="font-mono-num text-xl font-bold text-slate-900 dark:text-slate-100 mt-0.5 inline-flex items-center gap-1">
                  <Flame className="w-4 h-4 text-amber-500" />
                  {selectedProfile.shareCompletion ? `${selectedProfile.currentStreak} days` : 'Hidden'}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const uid = selectedProfile.uid;
                  setSelectedProfile(null);
                  onOpenChatWith(uid);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium cursor-pointer"
              >
                <MessageSquare className="w-4 h-4" />
                Send Message
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
