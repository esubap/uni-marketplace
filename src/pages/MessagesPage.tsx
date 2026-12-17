import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertCircle,
  Camera,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Mic,
  Paperclip,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchConversationsForUser,
  fetchMessages,
  markConversationMessagesRead,
  sendMessage,
  uploadChatImage,
  uploadChatVoice,
} from '@/services/marketplaceService';
import { supabase } from '@/services/supabase';
import type { ChatMessageItem, ConversationItem } from '@/types';
import {
  encodeChatImageMessage,
  encodeChatVoiceMessage,
  formatChatPreview,
  parseChatMessage,
} from '@/utils/chatMedia';
import { cn } from '@/utils/cn';

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
}

function formatSeconds(total: number): string {
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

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
  const [errMsg, setErrMsg] = useState<string | null>(null);

  const [attachOpen, setAttachOpen] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const endRef = useRef<HTMLDivElement | null>(null);
  const attachRef = useRef<HTMLDivElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const sendOnStopRef = useRef(false);

  const stopRecordingTracks = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
    setIsRecording(false);
    setRecordSeconds(0);
  }, []);

  useEffect(() => {
    return () => {
      sendOnStopRef.current = false;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore cleanup stop errors
        }
      }
      stopRecordingTracks();
    };
  }, [stopRecordingTracks]);

  useEffect(() => {
    if (!attachOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (attachRef.current && !attachRef.current.contains(e.target as Node)) {
        setAttachOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [attachOpen]);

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
              setMessages((prev) =>
                prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
              );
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

  const appendSentMessage = (created: ChatMessageItem) => {
    setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
  };

  const handleSendText = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeId || !user || !draft.trim()) return;
    setErrMsg(null);
    setSending(true);
    try {
      const created = await sendMessage(activeId, user.id, draft);
      appendSentMessage(created);
      setDraft('');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : t('common.errorGeneric'));
    } finally {
      setSending(false);
    }
  };

  const handleImageFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setAttachOpen(false);
    if (!file || !activeId || !user) return;

    setErrMsg(null);
    setSending(true);
    try {
      const publicUrl = await uploadChatImage(user.id, file);
      const created = await sendMessage(activeId, user.id, encodeChatImageMessage(publicUrl));
      appendSentMessage(created);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not send image.');
    } finally {
      setSending(false);
    }
  };

  const startRecording = async () => {
    if (!activeId || !user || isRecording || sending) return;
    setErrMsg(null);
    setAttachOpen(false);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrMsg('Voice recording is not supported on this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];
      sendOnStopRef.current = false;

      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 24000 });
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const shouldSend = sendOnStopRef.current;
        const recordedType = recorder.mimeType || mimeType || 'audio/webm';
        const recordedBlob = new Blob(chunksRef.current, { type: recordedType });
        chunksRef.current = [];
        stopRecordingTracks();

        if (!shouldSend || recordedBlob.size === 0 || !activeId || !user) return;

        setSending(true);
        void uploadChatVoice(user.id, recordedBlob, recordedType)
          .then((voiceSrc) => sendMessage(activeId, user.id, encodeChatVoiceMessage(voiceSrc)))
          .then((created) => appendSentMessage(created))
          .catch((err) => {
            setErrMsg(err instanceof Error ? err.message : 'Could not send voice message.');
          })
          .finally(() => setSending(false));
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordSeconds(0);

      timerRef.current = window.setInterval(() => {
        setRecordSeconds((prev) => {
          if (prev + 1 >= 60) {
            // Auto-send at 60 seconds
            sendOnStopRef.current = true;
            if (recorderRef.current && recorderRef.current.state !== 'inactive') {
              recorderRef.current.stop();
            }
            return 60;
          }
          return prev + 1;
        });
      }, 1000);
    } catch {
      stopRecordingTracks();
      setErrMsg('Please allow microphone access to send voice messages.');
    }
  };

  const handleStopAndSendVoice = () => {
    if (!recorderRef.current) return;
    sendOnStopRef.current = true;
    if (recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleCancelVoice = () => {
    sendOnStopRef.current = false;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      stopRecordingTracks();
    }
  };

  const activeConv = conversations.find((c) => c.id === activeId);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageBackHeader title={t('nav.messages')} backTo="/dashboard" />

      {errMsg && (
        <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errMsg}</span>
          </span>
          <button type="button" onClick={() => setErrMsg(null)} aria-label="Dismiss error">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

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
          {/* Conversation List */}
          <div className="uni-card space-y-2 p-4 lg:col-span-4">
            {conversations.map((conv) => (
              <button
                key={conv.id}
                type="button"
                onClick={() => {
                  if (isRecording) handleCancelVoice();
                  setActiveId(conv.id);
                }}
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
                {conv.last_message && (
                  <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {formatChatPreview(conv.last_message.content)}
                  </p>
                )}
              </button>
            ))}
          </div>

          {/* Active Chat Panel */}
          <div className="uni-card flex h-[31rem] flex-col overflow-hidden lg:col-span-8">
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-navy-700">
              <div className="flex items-center gap-2 min-w-0">
                <MessageSquare className="h-4 w-4 shrink-0 text-teal-600" />
                <span className="truncate text-sm font-extrabold">
                  {activeConv?.other_user?.full_name ?? 'Conversation'}
                </span>
              </div>
              {activeConv?.other_user?.username && (
                <span className="shrink-0 text-xs font-bold text-teal-600 dark:text-teal-400">
                  @{activeConv.other_user.username}
                </span>
              )}
            </div>

            <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
              {messages.map((msg) => {
                const isMine = msg.sender_id === user?.id;
                const parsed = parseChatMessage(msg.content);
                return (
                  <div key={msg.id} className={cn('flex', isMine ? 'justify-end' : 'justify-start')}>
                    <div
                      className={cn(
                        'max-w-[80%] rounded-2xl text-xs',
                        parsed.kind === 'image' ? 'p-1.5' : 'px-3.5 py-2',
                        isMine
                          ? 'bg-gradient-to-r from-teal-600 to-blue-600 text-white'
                          : 'bg-slate-100 text-slate-900 dark:bg-navy-800 dark:text-slate-100'
                      )}
                    >
                      {parsed.kind === 'image' ? (
                        <div className="space-y-1">
                          <img
                            src={parsed.src}
                            alt="Shared item photo"
                            onClick={() => setLightboxSrc(parsed.src)}
                            className="max-h-60 w-auto cursor-pointer rounded-xl object-cover"
                          />
                          {parsed.caption && <p className="px-1.5 pb-1">{parsed.caption}</p>}
                        </div>
                      ) : parsed.kind === 'voice' ? (
                        <div className="flex items-center gap-2">
                          <Mic className="h-3.5 w-3.5 shrink-0 opacity-80" />
                          <audio
                            controls
                            preload="metadata"
                            src={parsed.src}
                            className="h-8 w-48 max-w-full sm:w-56"
                          />
                        </div>
                      ) : (
                        <p className="whitespace-pre-wrap break-words">{parsed.text}</p>
                      )}
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            {/* Social-Media Style Composer Bar: Attachment (Gallery & Camera) + Text / Voice Recorder + Mic / Send */}
            <form
              onSubmit={handleSendText}
              className="relative flex items-center gap-2 border-t border-slate-200 p-3 dark:border-navy-700"
            >
              {/* Hidden file inputs */}
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleImageFileSelected}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={handleImageFileSelected}
              />

              {/* Attachment Icon Button + Popover Menu */}
              {!isRecording && (
                <div ref={attachRef} className="relative shrink-0">
                  <button
                    type="button"
                    disabled={sending || !activeId}
                    onClick={() => setAttachOpen((p) => !p)}
                    aria-label="Attach photo or take picture"
                    title="Attach Photo"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-slate-700 transition-colors hover:bg-slate-200 disabled:opacity-50 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200 dark:hover:bg-navy-700"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>

                  {attachOpen && (
                    <div className="absolute bottom-12 left-0 z-30 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-navy-700 dark:bg-navy-900">
                      <button
                        type="button"
                        onClick={() => {
                          setAttachOpen(false);
                          galleryInputRef.current?.click();
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-bold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-navy-800"
                      >
                        <ImageIcon className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                        <span>Gallery / File</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAttachOpen(false);
                          cameraInputRef.current?.click();
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-bold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-navy-800"
                      >
                        <Camera className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        <span>Take Photo</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Middle: Either live Voice Recorder bar OR text input */}
              {isRecording ? (
                <>
                  <div className="flex flex-1 items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-bold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300">
                    <span className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" />
                      <span>Recording {formatSeconds(recordSeconds)}</span>
                    </span>
                    <button
                      type="button"
                      onClick={handleCancelVoice}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-extrabold text-rose-700 hover:bg-rose-100 dark:text-rose-200 dark:hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Cancel</span>
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleStopAndSendVoice}
                    disabled={sending}
                    aria-label="Send voice message"
                    className="uni-btn-primary h-10 px-4"
                  >
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </button>
                </>
              ) : (
                <>
                  <input
                    type="text"
                    value={draft}
                    disabled={sending}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Write a message..."
                    className="uni-input flex-1"
                  />
                  {draft.trim() ? (
                    <button
                      type="submit"
                      disabled={sending}
                      aria-label="Send message"
                      className="uni-btn-primary h-10 px-4"
                    >
                      {sending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={sending || !activeId}
                      onClick={() => void startRecording()}
                      aria-label="Record voice message"
                      title="Record Voice Message"
                      className="uni-btn-primary h-10 px-4"
                    >
                      {sending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Mic className="h-4 w-4" />
                      )}
                    </button>
                  )}
                </>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Full-size Image Lightbox */}
      {lightboxSrc && (
        <div
          onClick={() => setLightboxSrc(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxSrc(null)}
            aria-label="Close image preview"
            className="absolute right-4 top-4 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxSrc}
            alt="Full preview"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[88vh] max-w-full rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
