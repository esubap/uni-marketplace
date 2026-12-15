import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, MessageSquare, Send } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchConversationsForUser,
  fetchMessages,
  markConversationMessagesRead,
  sendMessage,
} from '@/services/marketplaceService';
import { supabase } from '@/services/supabase';
import type { ChatMessageItem, ConversationItem } from '@/types';
import { cn } from '@/utils/cn';

export function MessagesPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const initialConvId = searchParams.get('conv');

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeId, setActiveId] = useState<string | null>(initialConvId);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadConversations = useCallback(async () => {
    if (!user) return;
    const list = await fetchConversationsForUser(user.id);
    setConversations(list);
    if (!activeId && list[0]) {
      setActiveId(list[0].id);
    }
    setLoading(false);
  }, [activeId, user]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!activeId || !user) return;
    let active = true;

    const loadMsgs = async () => {
      const list = await fetchMessages(activeId);
      if (active) setMessages(list);
      await markConversationMessagesRead(activeId, user.id);
    };
    void loadMsgs();

    const uniqueTopic = `market_chat_${activeId}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    try {
      if (supabase) {
        channel = supabase
          .channel(uniqueTopic)
          .on(
            'postgres_changes',
            {
              event: 'INSERT',
              schema: 'public',
              table: 'messages',
              filter: `conversation_id=eq.${activeId}`,
            },
            (payload) => {
              if (!active || !payload.new || typeof payload.new !== 'object') return;
              const incoming = payload.new as ChatMessageItem;
              setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]));
              if (incoming.sender_id !== user.id) {
                void markConversationMessagesRead(activeId, user.id);
              }
            }
          )
          .subscribe();
      }
    } catch (err) {
      console.warn('Chat realtime subscription skipped:', err);
    }

    const poll = window.setInterval(() => void loadMsgs(), 4000);
    return () => {
      active = false;
      window.clearInterval(poll);
      if (channel && supabase) void supabase.removeChannel(channel);
    };
  }, [activeId, user]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeId || !user || !draft.trim()) return;
    setSending(true);
    try {
      const created = await sendMessage(activeId, user.id, draft);
      setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  const activeConv = conversations.find((c) => c.id === activeId);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageBackHeader title={t('nav.messages')} backTo="/dashboard" />

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
        </div>
      ) : conversations.length === 0 ? (
        <div className="uni-card p-10 text-center text-sm text-slate-500">
          No conversations yet. Open any product and tap Chat with Seller!
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          <div className="uni-card space-y-2 p-4 lg:col-span-4">
            {conversations.map((conv) => (
              <button
                key={conv.id}
                type="button"
                onClick={() => setActiveId(conv.id)}
                className={cn(
                  'w-full rounded-xl p-3 text-left transition-colors',
                  activeId === conv.id
                    ? 'bg-teal-50 ring-1 ring-teal-500 dark:bg-teal-500/15'
                    : 'bg-slate-50 hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-xs font-extrabold">
                    {conv.other_user?.full_name ?? 'Student'}
                  </p>
                  {conv.unread_count > 0 && (
                    <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                      {conv.unread_count}
                    </span>
                  )}
                </div>
                <p className="truncate text-[11px] font-semibold text-teal-600 dark:text-teal-400">
                  {conv.product?.title ?? 'Direct Chat'}
                </p>
              </button>
            ))}
          </div>

          <div className="uni-card flex h-[30rem] flex-col overflow-hidden lg:col-span-8">
            <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3 dark:border-navy-700">
              <MessageSquare className="h-4 w-4 text-teal-600" />
              <span className="text-sm font-extrabold">
                {activeConv?.other_user?.full_name ?? 'Conversation'}
              </span>
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto p-4">
              {messages.map((msg) => {
                const isMine = msg.sender_id === user?.id;
                return (
                  <div key={msg.id} className={cn('flex', isMine ? 'justify-end' : 'justify-start')}>
                    <div
                      className={cn(
                        'max-w-[75%] rounded-2xl px-3.5 py-2 text-xs',
                        isMine
                          ? 'bg-gradient-to-r from-teal-600 to-blue-600 text-white'
                          : 'bg-slate-100 text-slate-900 dark:bg-navy-800 dark:text-slate-100'
                      )}
                    >
                      {msg.content}
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={handleSend}
              className="flex gap-2 border-t border-slate-200 p-3 dark:border-navy-700"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                placeholder="Write a message..."
                className="uni-input"
              />
              <button type="submit" disabled={sending || !draft.trim()} className="uni-btn-primary px-4">
                <Send className="h-4 w-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
