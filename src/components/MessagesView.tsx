import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  Timestamp,
} from 'firebase/firestore';
import { Send, Search, ShieldBan, ArrowLeft } from 'lucide-react';
import type { ChatMessage, ChatThread, Friendship, PublicUser } from '../types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  blockFriendship,
  getPairId,
  markThreadAsRead,
  sendChatMessage,
} from '../lib/dataService';
import { Avatar } from './Avatar';

interface MessagesViewProps {
  currentUser: PublicUser;
  acceptedFriendships: Friendship[];
  profilesByUid: Record<string, PublicUser>;
  threadsByPairId: Record<string, ChatThread>;
  selectedFriendUid: string | null;
  onSelectFriend: (uid: string | null) => void;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  currentUser,
  acceptedFriendships,
  profilesByUid,
  threadsByPairId,
  selectedFriendUid,
  onSelectFriend,
}) => {
  const [friendSearch, setFriendSearch] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const friendsList = acceptedFriendships
    .map((f) => {
      const friendUid = f.userA === currentUser.uid ? f.userB : f.userA;
      return {
        friendship: f,
        friend: profilesByUid[friendUid],
        thread: threadsByPairId[f.id],
      };
    })
    .filter((item) => Boolean(item.friend))
    .filter((item) => {
      if (!friendSearch.trim()) return true;
      const q = friendSearch.toLowerCase();
      return (
        item.friend.username.toLowerCase().includes(q) ||
        item.friend.fullName.toLowerCase().includes(q)
      );
    });

  const activeChatId = selectedFriendUid ? getPairId(currentUser.uid, selectedFriendUid) : null;
  const activeFriendship = acceptedFriendships.find((f) => f.id === activeChatId);
  const activeFriend = selectedFriendUid ? profilesByUid[selectedFriendUid] : null;

  useEffect(() => {
    if (!activeChatId || !activeFriendship) {
      setMessages([]);
      return;
    }

    const q = query(
      collection(db, 'chats', activeChatId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(150)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }));
        setMessages(list);
        markThreadAsRead(activeChatId, currentUser.uid, activeFriendship.userA).catch(() => undefined);
      },
      (err) => {
        handleFirestoreError(err, OperationType.LIST, `chats/${activeChatId}/messages`);
      }
    );

    return () => unsub();
  }, [activeChatId, activeFriendship, currentUser.uid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFriendUid || !draft.trim() || sending) return;
    setSending(true);
    setErrorMsg('');
    const textToSend = draft;
    setDraft('');
    try {
      await sendChatMessage({
        senderUid: currentUser.uid,
        recipientUid: selectedFriendUid,
        text: textToSend,
      });
    } catch (err) {
      setDraft(textToSend);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const formatTs = (ts: unknown): string => {
    if (!ts) return '';
    if (ts instanceof Timestamp) {
      return ts.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    return '';
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
          Private Messages
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Real-time one-to-one messaging restricted to accepted friends.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden grid grid-cols-1 md:grid-cols-3 min-h-[560px] max-h-[72vh]">
        {/* Left Thread List */}
        <aside
          className={`border-r border-slate-200 dark:border-slate-800 flex flex-col ${
            selectedFriendUid ? 'hidden md:flex' : 'flex'
          }`}
        >
          <div className="p-3.5 border-b border-slate-100 dark:border-slate-800">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={friendSearch}
                onChange={(e) => setFriendSearch(e.target.value)}
                placeholder="Search friends by username..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {friendsList.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                No accepted friends found. Add friends first to start a private chat.
              </div>
            ) : (
              friendsList.map(({ friendship, friend, thread }) => {
                const isSelected = friend.uid === selectedFriendUid;
                const unread =
                  friendship.userA === currentUser.uid
                    ? thread?.unreadCountA || 0
                    : thread?.unreadCountB || 0;
                return (
                  <button
                    key={friendship.id}
                    type="button"
                    onClick={() => onSelectFriend(friend.uid)}
                    className={`w-full p-3.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <Avatar
                      src={friend.photoURL}
                      name={friend.fullName}
                      size="md"
                      showPresence={friend.showOnlineStatus}
                      online={friend.onlineStatus === 'online'}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          @{friend.username}
                        </span>
                        {unread > 0 && (
                          <span className="font-mono-num px-1.5 py-0.5 rounded-md bg-emerald-600 text-white text-[10px] font-bold shrink-0">
                            {unread}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {thread?.lastMessageText || 'Start a conversation'}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Chat Window */}
        <section
          className={`md:col-span-2 flex flex-col ${
            selectedFriendUid ? 'flex' : 'hidden md:flex'
          }`}
        >
          {activeFriend && activeFriendship ? (
            <>
              <header className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => onSelectFriend(null)}
                    className="md:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label="Back to conversations"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <Avatar
                    src={activeFriend.photoURL}
                    name={activeFriend.fullName}
                    size="sm"
                    showPresence={activeFriend.showOnlineStatus}
                    online={activeFriend.onlineStatus === 'online'}
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {activeFriend.fullName}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      @{activeFriend.username}
                      {activeFriend.showOnlineStatus && (
                        <> · {activeFriend.onlineStatus === 'online' ? 'Online' : 'Offline'}</>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={async () => {
                    await blockFriendship(activeFriendship.id, currentUser.uid);
                    onSelectFriend(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-rose-600 cursor-pointer shrink-0"
                >
                  <ShieldBan className="w-3.5 h-3.5" />
                  Block
                </button>
              </header>

              <div className="flex-1 overflow-y-auto p-5 space-y-3 bg-slate-50/50 dark:bg-slate-950/40">
                {messages.length === 0 ? (
                  <div className="h-full flex items-center justify-center text-xs text-slate-500 dark:text-slate-400">
                    Say hello to @{activeFriend.username} and share today&apos;s habit goal.
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.senderId === currentUser.uid;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[78%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed break-words ${
                            isMine
                              ? 'bg-slate-900 dark:bg-emerald-600 text-white rounded-br-sm'
                              : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-sm'
                          }`}
                        >
                          {m.text}
                        </div>
                        <span className="text-[10px] font-mono-num text-slate-400 mt-1 px-1">
                          {formatTs(m.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              {errorMsg && (
                <div className="px-4 py-2 text-xs text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30">
                  {errorMsg}
                </div>
              )}

              <form
                onSubmit={handleSend}
                className="p-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2.5 bg-white dark:bg-slate-900"
              >
                <input
                  type="text"
                  maxLength={1000}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Message @${activeFriend.username}...`}
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="submit"
                  disabled={!draft.trim() || sending}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                  Send
                </button>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-8 text-center">
              <div>
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  Select a friend to open your private chat
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Messages sync in real time and are restricted to accepted friends.
                </p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
