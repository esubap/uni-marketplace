import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  AtSign,
  Ban,
  BookOpen,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  CornerUpRight,
  Download,
  ExternalLink,
  FileText,
  Flag,
  GraduationCap,
  Image as ImageIcon,
  Loader2,
  MapPin,
  MessageSquare,
  Mic,
  MoreVertical,
  Package,
  Paperclip,
  Pencil,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Smile,
  Tag,
  Trash2,
  User,
  Video,
  X,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AdminBadge } from '@/components/common/AdminBadge';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import {
  LocalizedChatPreview,
  LocalizedInquiryText,
  TranslatedText,
} from '@/components/common/TranslatedText';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  blockUser,
  deleteMessagesBatch,
  editMessage,
  fetchBlockStatus,
  fetchConversationById,
  fetchConversationsForUser,
  fetchMessages,
  fetchProducts,
  fetchPublicProfilesByIds,
  getOrCreateConversation,
  markConversationMessagesRead,
  sendMessage,
  submitReport,
  unblockUser,
  uploadChatDocument,
  uploadChatImage,
  uploadChatVideo,
  uploadChatVoice,
} from '@/services/marketplaceService';
import { supabase } from '@/services/supabase';
import type { ChatMessageItem, ConversationItem, ProductItem, UserProfile } from '@/types';
import {
  encodeChatFileMessage,
  encodeChatImageMessage,
  encodeChatVideoMessage,
  encodeChatVoiceMessage,
  encodeForwardedChatMessage,
  parseChatMessage,
} from '@/utils/chatMedia';
import { getLocalizedCategoryName } from '@/utils/category';
import { cn } from '@/utils/cn';
import { isSuperAdminEmail } from '@/utils/profile';
import { hasMeaningfulBio } from '@/utils/profile';
import { translateCondition } from '@/utils/translateText';

type RecordMode = 'audio' | 'video';

interface StagedRecording {
  mode: RecordMode;
  blob: Blob;
  mimeType: string;
  previewUrl: string;
  durationSec: number;
}

function pickSupportedMediaMime(mode: RecordMode): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates =
    mode === 'video'
      ? ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
      : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
}

function formatSeconds(total: number): string {
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function loadSavedDocIds(userId?: string): Set<string> {
  if (!userId) return new Set();
  try {
    const raw = localStorage.getItem(`uni-saved-docs-${userId}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((x): x is string => typeof x === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

function persistSavedDocIds(userId: string, ids: Set<string>): void {
  try {
    localStorage.setItem(`uni-saved-docs-${userId}`, JSON.stringify([...ids].slice(-500)));
  } catch {
    // Ignore storage errors
  }
}

function isPreviewableDocument(fileName: string): boolean {
  return /\.(pdf|txt|csv)$/i.test(fileName);
}

const COMMON_EMOJIS = [
  '😀', '😃', '😄', '😁', '😂', '🤣', '😊', '😍', '🥰',
  '😘', '😎', '🤔', '😮', '😢', '😭', '🙏', '👍', '👎',
  '👏', '🔥', '❤️', '💙', '💯', '✅', '✨', '🎉', '🤝',
  '📦', '📚', '💻', '📱', '🎧', '🎓', '🏫', '👋', '👌',
];

function renderHighlightedText(text: string, query: string) {
  const q = query.trim();
  if (!q) return text;
  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    part.toLowerCase() === q.toLowerCase() ? (
      <mark key={idx} className="rounded bg-amber-300 px-0.5 text-slate-900">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export function MessagesPage() {
  const { t, i18n } = useTranslation();
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialConvId = searchParams.get('conv');
  const initialUserId = searchParams.get('user');

  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [draftConv, setDraftConv] = useState<ConversationItem | null>(null);
  const [activeId, setActiveId] = useState<string | null>(initialConvId);
  // On mobile, show inbox list first unless opened with ?conv=... or ?user=...
  const [mobileShowChat, setMobileShowChat] = useState(Boolean(initialConvId || initialUserId));
  const handledUserParamRef = useRef<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const setErrMsg = useCallback(
    (value: string | null) => {
      if (value) showToast(value, { variant: 'error', durationMs: 4000 });
    },
    [showToast]
  );
  const setModeToast = useCallback(
    (value: string | null) => {
      if (value) showToast(value, { variant: 'info', durationMs: 2600 });
    },
    [showToast]
  );

  const [attachOpen, setAttachOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [blockStatus, setBlockStatus] = useState<{ iBlockedThem: boolean; theyBlockedMe: boolean }>({
    iBlockedThem: false,
    theyBlockedMe: false,
  });
  const [blockConfirmOpen, setBlockConfirmOpen] = useState(false);
  const [blockBusy, setBlockBusy] = useState(false);
  const [clearChatConfirmOpen, setClearChatConfirmOpen] = useState(false);
  const [clearChatBusy, setClearChatBusy] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reportBusy, setReportBusy] = useState(false);
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState('');
  const [chatResultsVisible, setChatResultsVisible] = useState(true);
  const [activeSearchMatchId, setActiveSearchMatchId] = useState<string | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [viewedUser, setViewedUser] = useState<UserProfile | null>(null);
  const [viewedProduct, setViewedProduct] = useState<ProductItem | null>(null);
  const [viewedProductPhotoIdx, setViewedProductPhotoIdx] = useState(0);
  const [viewedUserProducts, setViewedUserProducts] = useState<ProductItem[]>([]);
  const [loadingViewedProducts, setLoadingViewedProducts] = useState(false);
  const [docPreview, setDocPreview] = useState<{ src: string; fileName: string } | null>(null);
  const [savedDocIds, setSavedDocIds] = useState<Set<string>>(() => loadSavedDocIds(user?.id));
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);

  useEffect(() => {
    setSavedDocIds(loadSavedDocIds(user?.id));
  }, [user?.id]);

  useEffect(() => {
    setViewedProduct(null);
    setViewedProductPhotoIdx(0);
    if (!viewedUser) {
      setViewedUserProducts([]);
      return;
    }
    let cancelled = false;
    setLoadingViewedProducts(true);
    void fetchProducts({ userId: viewedUser.id, limit: 40 })
      .then((items) => {
        if (!cancelled) setViewedUserProducts(items);
      })
      .finally(() => {
        if (!cancelled) setLoadingViewedProducts(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewedUser]);

  // Telegram-style message selection, editing, forwarding, and delete state
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const isSelectionMode = selectedIds.size > 0;
  const [editingMsg, setEditingMsg] = useState<ChatMessageItem | null>(null);
  const [pendingDeleteIds, setPendingDeleteIds] = useState<string[] | null>(null);
  const [deleteAlsoForOther, setDeleteAlsoForOther] = useState(false);
  const [deletingMsg, setDeletingMsg] = useState(false);
  const [forwardMsgs, setForwardMsgs] = useState<ChatMessageItem[] | null>(null);
  const [forwardTargetConvIds, setForwardTargetConvIds] = useState<Set<string>>(new Set());
  const [forwarding, setForwarding] = useState(false);
  const [forwardedProfiles, setForwardedProfiles] = useState<Record<string, UserProfile>>({});

  const selectHoldTimerRef = useRef<number | null>(null);
  const holdStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const suppressBubbleClickRef = useRef(false);
  const draftInputRef = useRef<HTMLTextAreaElement | null>(null);

  // Hold-to-record state (Voice or Video toggleable)
  const [recordMode, setRecordMode] = useState<RecordMode>('audio');
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [stagedMedia, setStagedMedia] = useState<StagedRecording | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const scrollBoxRef = useRef<HTMLDivElement | null>(null);
  const initializedConvScrollRef = useRef<string | null>(null);
  const shouldScrollOnOwnSendRef = useRef(false);
  const [showScrollDown, setShowScrollDown] = useState(false);
  const attachRef = useRef<HTMLDivElement | null>(null);
  const emojiRef = useRef<HTMLDivElement | null>(null);
  const chatMenuRef = useRef<HTMLDivElement | null>(null);
  const messageRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const holdTimeoutRef = useRef<number | null>(null);
  const pointerDownTimeRef = useRef<number>(0);
  const activeHoldRef = useRef(false);
  const discardOnStopRef = useRef(false);
  const recordSecondsRef = useRef(0);

  const cleanupStreams = useCallback(() => {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    recorderRef.current = null;
    setIsRecording(false);
  }, []);

  useEffect(() => {
    return () => {
      discardOnStopRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          // Ignore cleanup errors
        }
      }
      cleanupStreams();
    };
  }, [cleanupStreams]);

  useEffect(() => {
    return () => {
      if (stagedMedia?.previewUrl) {
        URL.revokeObjectURL(stagedMedia.previewUrl);
      }
    };
  }, [stagedMedia]);

  useEffect(() => {
    if (!attachOpen && !emojiOpen && !chatMenuOpen) return;
    const onOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (attachOpen && attachRef.current && !attachRef.current.contains(target)) {
        setAttachOpen(false);
      }
      if (emojiOpen && emojiRef.current && !emojiRef.current.contains(target)) {
        setEmojiOpen(false);
      }
      if (chatMenuOpen && chatMenuRef.current && !chatMenuRef.current.contains(target)) {
        setChatMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('touchstart', onOutside);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('touchstart', onOutside);
    };
  }, [attachOpen, emojiOpen, chatMenuOpen]);

  const loadConversations = useCallback(async () => {
    if (!user) return;
    const list = await fetchConversationsForUser(user.id);
    setConversations(list);
    if (activeId && list.some((c) => c.id === activeId)) {
      setDraftConv(null);
    } else if (!activeId && !initialConvId && !initialUserId && list[0]) {
      setActiveId(list[0].id);
    }
    setLoading(false);
  }, [activeId, initialConvId, initialUserId, user]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!initialConvId || !user?.id) return;
    setActiveId(initialConvId);
    setMobileShowChat(true);
    let cancelled = false;
    void fetchConversationById(initialConvId, user.id).then((conv) => {
      if (!cancelled && conv) setDraftConv(conv);
    });
    if (searchParams.get('reply') === '1') {
      window.setTimeout(() => draftInputRef.current?.focus(), 180);
    }
    return () => {
      cancelled = true;
    };
  }, [initialConvId, searchParams, user?.id]);

  useEffect(() => {
    if (!user?.id || !initialUserId || initialUserId === user.id) return;
    if (handledUserParamRef.current === initialUserId) return;
    handledUserParamRef.current = initialUserId;

    let cancelled = false;
    void (async () => {
      try {
        const list = await fetchConversationsForUser(user.id);
        if (cancelled) return;
        const existing =
          list.find((c) => !c.product_id && c.other_user?.id === initialUserId) ??
          list.find((c) => c.other_user?.id === initialUserId);
        let targetConvId = existing?.id;
        if (!targetConvId) {
          targetConvId = await getOrCreateConversation(null, initialUserId);
          if (cancelled) return;
          const conv = await fetchConversationById(targetConvId, user.id);
          if (!cancelled && conv) setDraftConv(conv);
          setConversations(list);
        } else {
          setDraftConv(null);
          setConversations(list);
        }
        if (cancelled || !targetConvId) return;
        setActiveId(targetConvId);
        setMobileShowChat(true);
        setLoading(false);
        setSearchParams({ conv: targetConvId }, { replace: true });
      } catch (err) {
        if (!cancelled) {
          setErrMsg(err instanceof Error ? err.message : t('common.errorGeneric'));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialUserId, setSearchParams, t, user?.id]);

  const markActiveRead = useCallback(async () => {
    if (!activeId || !user) return;
    await markConversationMessagesRead(activeId, user.id);
    setMessages((prev) =>
      prev.map((m) => (m.sender_id !== user.id && !m.is_read ? { ...m, is_read: true } : m))
    );
    setConversations((prev) =>
      prev.map((c) => (c.id === activeId ? { ...c, unread_count: 0 } : c))
    );
  }, [activeId, user]);

  useEffect(() => {
    initializedConvScrollRef.current = null;
    setShowScrollDown(false);
    setSelectedIds(new Set());
    setEditingMsg(null);
    setPendingDeleteIds(null);
    setForwardMsgs(null);
    setEmojiOpen(false);
    setChatMenuOpen(false);
    setBlockConfirmOpen(false);
    setClearChatConfirmOpen(false);
    setReportModalOpen(false);
    setChatSearchOpen(false);
    setChatSearchQuery('');
    setChatResultsVisible(true);
    setActiveSearchMatchId(null);
  }, [activeId, mobileShowChat]);

  useEffect(() => {
    if (!activeId || !user) return;
    let active = true;
    setMessages((prev) => (prev[0]?.conversation_id === activeId ? prev : []));

    const loadMsgs = async () => {
      const list = await fetchMessages(activeId, user.id);
      if (active) setMessages(list);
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
              event: '*',
              schema: 'public',
              table: 'messages',
            },
            (payload) => {
              if (!active) return;
              if (payload.eventType === 'INSERT' && payload.new) {
                const incoming = payload.new as ChatMessageItem;
                void loadConversations();
                if (incoming.conversation_id !== activeId) return;
                setMessages((prev) =>
                  prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
                );
              } else if (payload.eventType === 'UPDATE' && payload.new) {
                const updated = payload.new as ChatMessageItem;
                void loadConversations();
                if (updated.conversation_id !== activeId) return;
                if (Array.isArray(updated.deleted_for) && updated.deleted_for.includes(user.id)) {
                  setMessages((prev) => prev.filter((m) => m.id !== updated.id));
                } else {
                  setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
                }
              } else if (payload.eventType === 'DELETE' && payload.old) {
                const removed = payload.old as { id?: string };
                void loadConversations();
                if (removed.id) {
                  setMessages((prev) => prev.filter((m) => m.id !== removed.id));
                }
              }
            }
          )
          .subscribe();
      }
    } catch (err) {
      console.warn('Chat realtime subscription skipped:', err);
    }

    const poll = window.setInterval(() => {
      void loadMsgs();
      void loadConversations();
    }, 4000);
    return () => {
      active = false;
      window.clearInterval(poll);
      if (channel && supabase) void supabase.removeChannel(channel);
    };
  }, [activeId, user, loadConversations]);

  useEffect(() => {
    const el = scrollBoxRef.current;
    if (!el || !activeId || !user) return;
    const isChatVisible =
      mobileShowChat || (typeof window !== 'undefined' && window.innerWidth >= 1024);
    if (!isChatVisible) return;

    const rafId = window.requestAnimationFrame(() => {
      const targetKey = `${activeId}:${mobileShowChat ? 1 : 0}`;
      const messagesBelongToActive =
        messages.length > 0 && messages[0]?.conversation_id === activeId;
      const hasUnreadIncoming =
        messagesBelongToActive && messages.some((m) => m.sender_id !== user.id && !m.is_read);

      if (initializedConvScrollRef.current !== targetKey && messagesBelongToActive) {
        // Always open a newly entered chat straight at the latest message at the bottom
        initializedConvScrollRef.current = targetKey;
        el.scrollTop = el.scrollHeight;
      } else if (shouldScrollOnOwnSendRef.current) {
        shouldScrollOnOwnSendRef.current = false;
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
      }

      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 24;
      setShowScrollDown(!atBottom);
      if (atBottom && hasUnreadIncoming) {
        void markActiveRead();
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [messages, activeId, mobileShowChat, user, markActiveRead]);

  useEffect(() => {
    if (stagedMedia) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [stagedMedia]);

  const handleMessagesScroll = () => {
    const el = scrollBoxRef.current;
    if (!el || !user) return;
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 24;
    setShowScrollDown(!atBottom);
    if (atBottom && messages.some((m) => m.sender_id !== user.id && !m.is_read)) {
      void markActiveRead();
    }
  };

  const scrollToBottomAndMarkRead = () => {
    const el = scrollBoxRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    } else {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    setShowScrollDown(false);
    if (user && messages.some((m) => m.sender_id !== user.id && !m.is_read)) {
      void markActiveRead();
    }
  };

  const appendSentMessage = (created: ChatMessageItem) => {
    shouldScrollOnOwnSendRef.current = true;
    setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
    void loadConversations();
  };

  const handleSendText = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeId || !user || !draft.trim()) return;
    setErrMsg(null);
    setSending(true);
    try {
      if (editingMsg) {
        const updated = await editMessage(editingMsg.id, user.id, draft);
        setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
        setEditingMsg(null);
        setDraft('');
        setModeToast('Message edited');
        void loadConversations();
      } else {
        const created = await sendMessage(activeId, user.id, draft);
        appendSentMessage(created);
        setDraft('');
      }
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

  const handleDocumentSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setAttachOpen(false);
    if (!file || !activeId || !user) return;

    setErrMsg(null);
    setSending(true);
    try {
      // If user picks a photo via document picker, compress & display as photo
      if (file.type.startsWith('image/')) {
        const publicUrl = await uploadChatImage(user.id, file);
        const created = await sendMessage(activeId, user.id, encodeChatImageMessage(publicUrl));
        appendSentMessage(created);
      } else {
        const uploaded = await uploadChatDocument(user.id, file);
        const created = await sendMessage(
          activeId,
          user.id,
          encodeChatFileMessage(uploaded.url, uploaded.fileName, uploaded.sizeBytes)
        );
        appendSentMessage(created);
      }
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not send document.');
    } finally {
      setSending(false);
    }
  };

  const beginRecording = async (mode: RecordMode) => {
    if (!activeId || !user || sending) return;
    setErrMsg(null);
    setAttachOpen(false);

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrMsg('Audio/video recording is not supported on this browser.');
      return;
    }

    try {
      const constraints: MediaStreamConstraints =
        mode === 'video'
          ? {
              audio: true,
              video: {
                facingMode: 'user',
                width: { ideal: 480 },
                height: { ideal: 480 },
              },
            }
          : { audio: true };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      // If user released button while permission prompt was open, stop immediately
      if (!activeHoldRef.current) {
        stream.getTracks().forEach((tr) => tr.stop());
        return;
      }

      streamRef.current = stream;
      chunksRef.current = [];
      discardOnStopRef.current = false;
      recordSecondsRef.current = 0;

      if (mode === 'video' && liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        void liveVideoRef.current.play().catch(() => undefined);
      }

      const mimeType = pickSupportedMediaMime(mode);
      const options: MediaRecorderOptions =
        mode === 'video'
          ? {
              ...(mimeType ? { mimeType } : {}),
              videoBitsPerSecond: 350000,
              audioBitsPerSecond: 32000,
            }
          : {
              ...(mimeType ? { mimeType } : {}),
              audioBitsPerSecond: 24000,
            };

      const recorder = new MediaRecorder(stream, options);
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const shouldDiscard = discardOnStopRef.current;
        const duration = Math.max(1, recordSecondsRef.current);
        const recMime = recorder.mimeType || mimeType || (mode === 'video' ? 'video/webm' : 'audio/webm');
        const blob = new Blob(chunksRef.current, { type: recMime });
        chunksRef.current = [];
        cleanupStreams();

        if (shouldDiscard || blob.size === 0) return;

        // Stage recorded voice/video in the composer waiting for Send tap!
        const previewUrl = URL.createObjectURL(blob);
        setStagedMedia((prev) => {
          if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
          return {
            mode,
            blob,
            mimeType: recMime,
            previewUrl,
            durationSec: duration,
          };
        });
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordSeconds(0);

      timerRef.current = window.setInterval(() => {
        recordSecondsRef.current += 1;
        setRecordSeconds(recordSecondsRef.current);
        if (recordSecondsRef.current >= 45) {
          if (recorderRef.current && recorderRef.current.state !== 'inactive') {
            recorderRef.current.stop();
          }
        }
      }, 1000);
    } catch {
      cleanupStreams();
      setErrMsg(
        mode === 'video'
          ? 'Please allow camera and microphone access to record video messages.'
          : 'Please allow microphone access to record voice messages.'
      );
    }
  };

  const handleRecordPointerDown = () => {
    if (sending || !activeId || stagedMedia) return;
    pointerDownTimeRef.current = Date.now();
    activeHoldRef.current = true;
    setAttachOpen(false);

    // Wait 240ms so quick taps toggle Audio <-> Video while holding starts recording
    holdTimeoutRef.current = window.setTimeout(() => {
      if (activeHoldRef.current) {
        void beginRecording(recordMode);
      }
    }, 240);
  };

  const handleRecordPointerEnd = () => {
    const heldMs = Date.now() - pointerDownTimeRef.current;
    activeHoldRef.current = false;

    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current);
      holdTimeoutRef.current = null;
    }

    if (isRecording && recorderRef.current && recorderRef.current.state !== 'inactive') {
      // Stop recording and keep staged preview waiting for user to tap Send
      recorderRef.current.stop();
      return;
    }

    // Quick tap (< 240ms): switch between Microphone (audio) and Video Camera (video)
    if (heldMs < 240 && !isRecording) {
      setRecordMode((prev) => {
        const next: RecordMode = prev === 'audio' ? 'video' : 'audio';
        setModeToast(
          next === 'video'
            ? 'Video mode: Hold button to record video'
            : 'Voice mode: Hold button to record audio'
        );
        return next;
      });
    }
  };

  const handleDiscardStaged = () => {
    if (stagedMedia?.previewUrl) {
      URL.revokeObjectURL(stagedMedia.previewUrl);
    }
    setStagedMedia(null);
  };

  const handleSendStagedMedia = async () => {
    if (!stagedMedia || !activeId || !user || sending) return;
    setErrMsg(null);
    setSending(true);
    try {
      const url =
        stagedMedia.mode === 'video'
          ? await uploadChatVideo(user.id, stagedMedia.blob, stagedMedia.mimeType)
          : await uploadChatVoice(user.id, stagedMedia.blob, stagedMedia.mimeType);
      const encoded =
        stagedMedia.mode === 'video'
          ? encodeChatVideoMessage(url)
          : encodeChatVoiceMessage(url);
      const created = await sendMessage(activeId, user.id, encoded);
      appendSentMessage(created);
      handleDiscardStaged();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not send recording.');
    } finally {
      setSending(false);
    }
  };

  const cancelSelectHoldTimer = () => {
    if (selectHoldTimerRef.current !== null) {
      window.clearTimeout(selectHoldTimerRef.current);
      selectHoldTimerRef.current = null;
    }
    holdStartPosRef.current = null;
  };

  const toggleSelectMessage = (msgId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(msgId)) {
        next.delete(msgId);
      } else {
        next.add(msgId);
      }
      return next;
    });
  };

  const handleMessagePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    msgId: string
  ) => {
    if (isSelectionMode) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'AUDIO' || tag === 'VIDEO' || tag === 'BUTTON' || tag === 'A') return;

    holdStartPosRef.current = { x: e.clientX, y: e.clientY };
    cancelSelectHoldTimer();
    holdStartPosRef.current = { x: e.clientX, y: e.clientY };
    selectHoldTimerRef.current = window.setTimeout(() => {
      suppressBubbleClickRef.current = true;
      setSelectedIds(new Set([msgId]));
    }, 380);
  };

  const handleMessagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!holdStartPosRef.current || selectHoldTimerRef.current === null) return;
    const dx = e.clientX - holdStartPosRef.current.x;
    const dy = e.clientY - holdStartPosRef.current.y;
    if (Math.hypot(dx, dy) > 10) {
      cancelSelectHoldTimer();
    }
  };

  const handleConfirmDelete = async () => {
    if (!canDeleteInCurrentChat) {
      setPendingDeleteIds(null);
      setErrMsg('Messages with the Super Admin cannot be deleted.');
      return;
    }
    if (!pendingDeleteIds || pendingDeleteIds.length === 0 || !user) return;
    setDeletingMsg(true);
    try {
      await deleteMessagesBatch(pendingDeleteIds, user.id, deleteAlsoForOther);
      const removedSet = new Set(pendingDeleteIds);
      setMessages((prev) => prev.filter((m) => !removedSet.has(m.id)));
      setSelectedIds(new Set());
      if (editingMsg && removedSet.has(editingMsg.id)) {
        setEditingMsg(null);
        setDraft('');
      }
      setPendingDeleteIds(null);
      void loadConversations();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : t('common.errorGeneric'));
      setPendingDeleteIds(null);
    } finally {
      setDeletingMsg(false);
    }
  };

  const handleCopySelected = async () => {
    const selected = messages.filter((m) => selectedIds.has(m.id));
    const lines = selected
      .map((m) => {
        const parsed = parseChatMessage(m.content);
        if (parsed.kind === 'text') return parsed.text;
        if (parsed.kind === 'image' && parsed.caption) return parsed.caption;
        if (parsed.kind === 'file') return parsed.fileName;
        return '';
      })
      .filter(Boolean);
    if (lines.length === 0) return;
    try {
      await navigator.clipboard.writeText(lines.join('\n\n'));
      setModeToast('Copied to clipboard!');
    } catch {
      setErrMsg('Could not copy to clipboard.');
    } finally {
      setSelectedIds(new Set());
    }
  };

  const handleStartEditSelected = () => {
    if (selectedIds.size !== 1 || !user) return;
    const target = messages.find((m) => selectedIds.has(m.id));
    if (!target || target.sender_id !== user.id) return;
    const parsed = parseChatMessage(target.content);
    if (parsed.kind !== 'text') return;
    setEditingMsg(target);
    setDraft(parsed.text);
    setSelectedIds(new Set());
    window.setTimeout(() => draftInputRef.current?.focus(), 60);
  };

  const activeConv =
    conversations.find((c) => c.id === activeId) ??
    (draftConv?.id === activeId ? draftConv : undefined);
  const isSuperAdminAccount = isSuperAdminEmail(profile?.email ?? user?.email);
  const isOtherSuperAdmin = Boolean(
    activeConv?.other_user && isSuperAdminEmail(activeConv.other_user.email)
  );
  // Normal users, moderators, and appointed admins cannot clear/delete chat history with the Super Admin.
  const canDeleteInCurrentChat = !(isOtherSuperAdmin && !isSuperAdminAccount);

  useEffect(() => {
    const otherUser = activeConv?.other_user;
    const otherId = otherUser?.id;
    if (!user?.id || !otherId) {
      setBlockStatus({ iBlockedThem: false, theyBlockedMe: false });
      return;
    }
    let cancelled = false;
    const otherIsSuperAdmin = isSuperAdminEmail(otherUser.email);
    void fetchBlockStatus(otherId, user.id).then((status) => {
      if (cancelled) return;
      if (otherIsSuperAdmin && status.iBlockedThem) {
        void unblockUser(user.id, otherId);
        setBlockStatus({ iBlockedThem: false, theyBlockedMe: status.theyBlockedMe });
        return;
      }
      setBlockStatus(status);
    });
    return () => {
      cancelled = true;
    };
  }, [activeConv?.other_user?.id, activeConv?.other_user?.email, user?.id, messages.length]);

  const handleToggleBlockConfirm = async () => {
    const otherUser = activeConv?.other_user;
    if (!user || !otherUser) return;
    if (!blockStatus.iBlockedThem && isSuperAdminEmail(otherUser.email)) {
      setBlockConfirmOpen(false);
      setErrMsg('You cannot block the platform administrator.');
      return;
    }
    setBlockBusy(true);
    setErrMsg(null);
    try {
      if (blockStatus.iBlockedThem) {
        await unblockUser(user.id, otherUser.id);
        setBlockStatus((prev) => ({ ...prev, iBlockedThem: false }));
        setModeToast(`Unblocked ${otherUser.full_name}`);
      } else {
        await blockUser(user.id, otherUser.id);
        setBlockStatus((prev) => ({ ...prev, iBlockedThem: true }));
        setModeToast(`Blocked ${otherUser.full_name}`);
      }
      setBlockConfirmOpen(false);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : t('common.errorGeneric'));
      setBlockConfirmOpen(false);
    } finally {
      setBlockBusy(false);
    }
  };

  const handleConfirmClearChat = async () => {
    if (!canDeleteInCurrentChat) {
      setClearChatConfirmOpen(false);
      setErrMsg('Chat history with the Super Admin cannot be cleared.');
      return;
    }
    if (!user || messages.length === 0) {
      setClearChatConfirmOpen(false);
      return;
    }
    setClearChatBusy(true);
    setErrMsg(null);
    try {
      await deleteMessagesBatch(
        messages.map((m) => m.id),
        user.id,
        false
      );
      setMessages([]);
      setSelectedIds(new Set());
      setEditingMsg(null);
      setClearChatConfirmOpen(false);
      setModeToast('Chat history cleared');
      void loadConversations();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : t('common.errorGeneric'));
      setClearChatConfirmOpen(false);
    } finally {
      setClearChatBusy(false);
    }
  };

  const handleSubmitChatReport = async (e: FormEvent) => {
    e.preventDefault();
    const otherUser = activeConv?.other_user;
    if (!user || !otherUser || reportReason.trim().length < 3) return;
    setReportBusy(true);
    setErrMsg(null);
    try {
      await submitReport({
        reporterId: user.id,
        reportedUserId: otherUser.id,
        productId: activeConv?.product_id ?? null,
        reason: reportReason.trim(),
      });
      setReportReason('');
      setReportModalOpen(false);
      setModeToast('Report submitted to Admin');
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : t('common.errorGeneric'));
    } finally {
      setReportBusy(false);
    }
  };

  useEffect(() => {
    const missingIds = [
      ...new Set(
        messages
          .map((m) => parseChatMessage(m.content).forwardedFrom?.userId)
          .filter(
            (id): id is string =>
              Boolean(id) &&
              id !== user?.id &&
              id !== activeConv?.other_user?.id &&
              !forwardedProfiles[id!]
          )
      ),
    ];
    if (missingIds.length === 0) return;
    let cancelled = false;
    void fetchPublicProfilesByIds(missingIds).then((map) => {
      if (cancelled || Object.keys(map).length === 0) return;
      setForwardedProfiles((prev) => ({ ...prev, ...map }));
    });
    return () => {
      cancelled = true;
    };
  }, [messages, user?.id, activeConv?.other_user?.id, forwardedProfiles]);

  const handleOpenForwardedProfile = async (
    senderId: string,
    fallbackName: string
  ) => {
    const known =
      (senderId === user?.id ? profile : null) ??
      (senderId === activeConv?.other_user?.id ? activeConv.other_user : null) ??
      forwardedProfiles[senderId];

    if (known) {
      setViewedUser(known);
      return;
    }

    const fetchedMap = await fetchPublicProfilesByIds([senderId]);
    const fetched = fetchedMap[senderId];
    if (fetched) {
      setForwardedProfiles((prev) => ({ ...prev, [senderId]: fetched }));
      setViewedUser(fetched);
      return;
    }

    setViewedUser({
      id: senderId,
      full_name: fallbackName,
      username: fallbackName.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'student',
      department: '',
      year_of_study: '',
      email: '',
      phone: '',
      avatar_url: null,
      bio: null,
      role: 'student',
      status: 'active',
      preferred_language: 'en',
      preferred_theme: 'dark',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  };

  const handleConfirmForward = async () => {
    if (!forwardMsgs || forwardMsgs.length === 0 || forwardTargetConvIds.size === 0 || !user) {
      return;
    }
    setForwarding(true);
    setErrMsg(null);
    try {
      const targetIds = [...forwardTargetConvIds];
      const ownName = profile?.full_name || user.email?.split('@')[0] || 'Student';
      for (const convId of targetIds) {
        for (const msg of forwardMsgs) {
          const parsed = parseChatMessage(msg.content);
          const fromMeta = parsed.forwardedFrom ?? {
            userId: msg.sender_id,
            name:
              msg.sender_id === user.id
                ? ownName
                : activeConv?.other_user?.full_name ?? 'Student',
          };
          const encoded = encodeForwardedChatMessage(fromMeta, msg.content);
          const created = await sendMessage(convId, user.id, encoded);
          if (convId === activeId) {
            appendSentMessage(created);
          }
        }
      }
      setModeToast(
        `Forwarded ${forwardMsgs.length} message${forwardMsgs.length > 1 ? 's' : ''} to ${targetIds.length} chat${targetIds.length > 1 ? 's' : ''}`
      );
      setForwardMsgs(null);
      setForwardTargetConvIds(new Set());
      void loadConversations();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Could not forward message.');
    } finally {
      setForwarding(false);
    }
  };

  const handleDownloadDocument = async (
    msgId: string,
    src: string,
    fileName: string
  ) => {
    if (!user || downloadingDocId === msgId) return;
    setDownloadingDocId(msgId);
    setErrMsg(null);
    try {
      const response = await fetch(src);
      if (!response.ok) throw new Error('Could not fetch document.');
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = fileName;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);

      setSavedDocIds((prev) => {
        const next = new Set(prev);
        next.add(msgId);
        persistSavedDocIds(user.id, next);
        return next;
      });
    } catch {
      // Fallback: open directly if CORS blocks blob fetch
      window.open(src, '_blank', 'noopener,noreferrer');
      setSavedDocIds((prev) => {
        const next = new Set(prev);
        next.add(msgId);
        persistSavedDocIds(user.id, next);
        return next;
      });
    } finally {
      setDownloadingDocId(null);
    }
  };

  const selectedMessages = messages.filter((m) => selectedIds.has(m.id));
  const canEditSelected = (() => {
    if (selectedMessages.length !== 1 || selectedMessages[0].sender_id !== user?.id) {
      return false;
    }
    const parsed = parseChatMessage(selectedMessages[0].content);
    return parsed.kind === 'text' && !parsed.forwardedFrom;
  })();
  const canCopySelected = selectedMessages.some((m) => {
    const p = parseChatMessage(m.content);
    return p.kind === 'text' || (p.kind === 'image' && Boolean(p.caption)) || p.kind === 'file';
  });

  const chatSearchMatches = (() => {
    const q = chatSearchQuery.trim().toLowerCase();
    if (!chatSearchOpen || !q) return [] as Array<{ msg: ChatMessageItem; preview: string }>;
    const hits: Array<{ msg: ChatMessageItem; preview: string }> = [];
    for (const m of messages) {
      const p = parseChatMessage(m.content);
      const text =
        p.kind === 'text'
          ? p.text
          : p.kind === 'image' && p.caption
            ? p.caption
            : p.kind === 'file'
              ? p.fileName
              : '';
      if (text && text.toLowerCase().includes(q)) {
        hits.push({ msg: m, preview: text });
      }
    }
    return hits.reverse();
  })();

  const jumpToChatMatch = (msgId: string) => {
    setActiveSearchMatchId(msgId);
    setChatResultsVisible(false);
    messageRowRefs.current[msgId]?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
  };

  const stepChatMatch = (dir: -1 | 1) => {
    if (chatSearchMatches.length === 0) return;
    const currentIdx = chatSearchMatches.findIndex((h) => h.msg.id === activeSearchMatchId);
    const nextIdx =
      currentIdx === -1
        ? 0
        : (currentIdx + dir + chatSearchMatches.length) % chatSearchMatches.length;
    jumpToChatMatch(chatSearchMatches[nextIdx].msg.id);
  };

  useEffect(() => {
    const el = draftInputRef.current;
    if (!el || isRecording) return;
    el.style.height = 'auto';
    const maxHeight = 124; // Expands up to ~5 lines, then scrolls inside box
    const nextHeight = Math.min(el.scrollHeight, maxHeight);
    el.style.height = `${Math.max(40, nextHeight)}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, [draft, isRecording]);

  const handleInsertEmoji = (emoji: string) => {
    const input = draftInputRef.current;
    if (input && typeof input.selectionStart === 'number' && typeof input.selectionEnd === 'number') {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      const next = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`;
      setDraft(next);
      window.setTimeout(() => {
        input.focus();
        const pos = start + emoji.length;
        input.setSelectionRange(pos, pos);
      }, 0);
    } else {
      setDraft((prev) => `${prev}${emoji}`);
      window.setTimeout(() => draftInputRef.current?.focus(), 0);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-3 py-5 sm:px-6 sm:py-8 lg:px-8">
      <div className={cn(mobileShowChat && (conversations.length > 0 || Boolean(draftConv)) && 'hidden lg:block')}>
        <PageBackHeader title={t('nav.messages')} backTo="/" />
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
        </div>
      ) : conversations.length === 0 && !draftConv ? (
        <div className="uni-card p-10 text-center text-sm text-slate-500">
          No conversations yet. Open any product and tap Chat with Seller!
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Conversation List: full-width inbox on mobile when not inside active chat */}
          <div
            className={cn(
              'uni-card min-w-0 space-y-2 p-3 sm:p-4 lg:col-span-4',
              mobileShowChat ? 'hidden lg:block' : 'block'
            )}
          >
            {conversations.length === 0 ? (
              <p className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                Send a message to add this chat to your history.
              </p>
            ) : (
            conversations.map((conv) => (
              <button
                key={conv.id}
                type="button"
                onClick={() => {
                  if (isRecording) {
                    discardOnStopRef.current = true;
                    recorderRef.current?.stop();
                  }
                  handleDiscardStaged();
                  setActiveId(conv.id);
                  setMobileShowChat(true);
                }}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl p-3 text-left transition-colors',
                  activeId === conv.id
                    ? 'bg-teal-50 ring-1 ring-teal-500 dark:bg-teal-500/15'
                    : 'bg-slate-50 hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700'
                )}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-teal-600 to-blue-600 text-sm font-extrabold text-white shadow-sm">
                  {conv.other_user?.avatar_url ? (
                    <img
                      src={conv.other_user.avatar_url}
                      alt={conv.other_user.full_name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    (conv.other_user?.full_name?.[0] ?? 'S').toUpperCase()
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <p className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                        {conv.other_user?.full_name ?? 'Student'}
                      </p>
                      <AdminBadge email={conv.other_user?.email} />
                    </div>
                    {conv.unread_count > 0 && (
                      <span className="shrink-0 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                        {conv.unread_count}
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs font-semibold text-teal-600 dark:text-teal-400">
                    <TranslatedText
                      text={conv.product?.title}
                      fallback={t('market.directChatLabel')}
                    />
                  </p>
                  {conv.last_message && (
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                      <LocalizedChatPreview content={conv.last_message.content} />
                    </p>
                  )}
                </div>
              </button>
            ))
            )}
          </div>

          {/* Active Chat Panel: full-width mobile view with Back arrow */}
          <div
            className={cn(
              'uni-card relative flex h-[calc(100dvh-11.5rem)] min-h-[25rem] min-w-0 flex-col overflow-hidden lg:col-span-8 lg:h-[34rem]',
              mobileShowChat ? 'flex' : 'hidden lg:flex'
            )}
          >
            {/* Chat Header OR Telegram Multi-Select Action Bar */}
            {isSelectionMode ? (
              <div className="flex items-center justify-between gap-2 border-b border-teal-500/30 bg-teal-50/80 px-3 py-2.5 dark:bg-navy-800 sm:px-4">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    aria-label="Cancel selection"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-slate-700 hover:bg-slate-100 dark:bg-navy-900 dark:text-slate-200 dark:hover:bg-navy-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <span className="text-sm font-extrabold text-slate-900 dark:text-white">
                    {selectedIds.size} Selected
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(
                        selectedIds.size === messages.length
                          ? new Set()
                          : new Set(messages.map((m) => m.id))
                      )
                    }
                    className="rounded-lg border border-teal-500/40 bg-white px-2.5 py-1 text-[11px] font-extrabold text-teal-700 transition-colors hover:bg-teal-50 dark:bg-navy-900 dark:text-teal-300"
                  >
                    {selectedIds.size === messages.length ? 'Unselect All' : 'Select All'}
                  </button>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {canEditSelected && (
                    <button
                      type="button"
                      onClick={handleStartEditSelected}
                      aria-label="Edit message"
                      title="Edit message"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white/80 dark:text-slate-200 dark:hover:bg-navy-700"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                  {canCopySelected && (
                    <button
                      type="button"
                      onClick={() => void handleCopySelected()}
                      aria-label="Copy message"
                      title="Copy"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white/80 dark:text-slate-200 dark:hover:bg-navy-700"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setForwardMsgs(selectedMessages);
                      setForwardTargetConvIds(new Set());
                      setSelectedIds(new Set());
                    }}
                    aria-label="Forward messages"
                    title="Forward"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-700 hover:bg-white/80 dark:text-slate-200 dark:hover:bg-navy-700"
                  >
                    <CornerUpRight className="h-4 w-4" />
                  </button>
                  {canDeleteInCurrentChat && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteAlsoForOther(false);
                        setPendingDeleteIds(selectedMessages.map((m) => m.id));
                      }}
                      aria-label="Delete selected messages"
                      title="Delete"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            ) : (
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-3 dark:border-navy-700 sm:px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    if (isRecording) {
                      discardOnStopRef.current = true;
                      recorderRef.current?.stop();
                    }
                    setMobileShowChat(false);
                    if (draftConv && !conversations.some((c) => c.id === draftConv.id)) {
                      setDraftConv(null);
                      setActiveId(conversations[0]?.id ?? null);
                      setSearchParams({}, { replace: true });
                    }
                  }}
                  aria-label="Back to conversations"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-slate-700 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-200 lg:hidden"
                >
                  <ArrowLeft className="h-4 w-4" />
                </button>
                {/* Circular user profile avatar (tap to expand full rectangular profile without email/phone) */}
                <button
                  type="button"
                  disabled={!activeConv?.other_user}
                  onClick={() => activeConv?.other_user && setViewedUser(activeConv.other_user)}
                  aria-label="View user profile"
                  className="flex items-center gap-2.5 min-w-0 text-left transition-opacity hover:opacity-90"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-teal-600 to-blue-600 text-xs font-extrabold text-white ring-2 ring-teal-500/30">
                    {activeConv?.other_user?.avatar_url ? (
                      <img
                        src={activeConv.other_user.avatar_url}
                        alt={activeConv.other_user.full_name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      (activeConv?.other_user?.full_name?.[0] ?? 'S').toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                        {activeConv?.other_user?.full_name ?? 'Conversation'}
                      </p>
                      <AdminBadge email={activeConv?.other_user?.email} />
                    </div>
                    {activeConv?.product?.title && (
                      <p className="truncate text-[11px] font-semibold text-teal-600 dark:text-teal-400">
                        <TranslatedText text={activeConv.product.title} />
                      </p>
                    )}
                  </div>
                </button>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setChatMenuOpen(false);
                    setChatSearchOpen((prev) => {
                      const next = !prev;
                      if (!next) {
                        setChatSearchQuery('');
                        setActiveSearchMatchId(null);
                        setChatResultsVisible(true);
                      } else {
                        setChatResultsVisible(true);
                      }
                      return next;
                    });
                  }}
                  aria-label="Search messages"
                  title={t('home.searchPlaceholder')}
                  className={cn(
                    'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors',
                    chatSearchOpen
                      ? 'border-teal-500 bg-teal-50 text-teal-600 dark:bg-teal-500/20 dark:text-teal-300'
                      : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700'
                  )}
                >
                  <Search className="h-4 w-4" />
                </button>

                {/* Telegram-Style Vertical 3-Dot Menu (Clear History, Report, Block User) */}
                {(() => {
                  const isCurrentUserAdmin = profile?.role === 'admin' || isSuperAdminAccount;
                  const canClearHistory = messages.length > 0 && canDeleteInCurrentChat;
                  const canReportOtherUser = Boolean(
                    activeConv?.other_user && !isCurrentUserAdmin && !isOtherSuperAdmin
                  );
                  const canBlockOtherUser = Boolean(activeConv?.other_user && !isOtherSuperAdmin);
                  const hasAnyMenuOption = canClearHistory || canReportOtherUser || canBlockOtherUser;
                  const hasTopSection = canClearHistory || canReportOtherUser;

                  if (!hasAnyMenuOption) return null;

                  return (
                    <div ref={chatMenuRef} className="relative">
                      <button
                        type="button"
                        onClick={() => setChatMenuOpen((prev) => !prev)}
                        aria-label="Chat options"
                        title="Options"
                        className={cn(
                          'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors',
                          chatMenuOpen
                            ? 'border-teal-500 bg-teal-50 text-teal-600 dark:bg-teal-500/20 dark:text-teal-300'
                            : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700'
                        )}
                      >
                        <MoreVertical className="h-4 w-4" />
                      </button>

                      {chatMenuOpen && (
                        <div className="absolute right-0 top-10 z-40 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-2xl dark:border-navy-700 dark:bg-navy-900">
                          {canClearHistory && (
                            <button
                              type="button"
                              onClick={() => {
                                setChatMenuOpen(false);
                                setClearChatConfirmOpen(true);
                              }}
                              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-bold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-navy-800"
                            >
                              <Trash2 className="h-4 w-4 text-amber-500" />
                              <span>Clear History</span>
                            </button>
                          )}
                          {canReportOtherUser && (
                            <button
                              type="button"
                              onClick={() => {
                                setChatMenuOpen(false);
                                setReportReason('');
                                setReportModalOpen(true);
                              }}
                              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-bold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-navy-800"
                            >
                              <Flag className="h-4 w-4 text-orange-500" />
                              <span>Report User</span>
                            </button>
                          )}
                          {canBlockOtherUser && (
                            <>
                              {hasTopSection && (
                                <div className="my-1 border-t border-slate-100 dark:border-navy-800" />
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setChatMenuOpen(false);
                                  setBlockConfirmOpen(true);
                                }}
                                className={cn(
                                  'flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-extrabold',
                                  blockStatus.iBlockedThem
                                    ? 'text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-500/10'
                                    : 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/15'
                                )}
                              >
                                {blockStatus.iBlockedThem ? (
                                  <ShieldCheck className="h-4 w-4" />
                                ) : (
                                  <Ban className="h-4 w-4" />
                                )}
                                <span>
                                  {blockStatus.iBlockedThem ? 'Unblock User' : 'Block User'}
                                </span>
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            </div>
            )}

            {/* Expandable In-Chat Message Search Bar + Top Results List (No jumping while typing) */}
            {chatSearchOpen && !isSelectionMode && (
              <div className="border-b border-slate-200 bg-slate-50/95 dark:border-navy-700 dark:bg-navy-850">
                <div className="flex items-center gap-2 px-3 py-2 sm:px-4">
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      autoFocus
                      value={chatSearchQuery}
                      onFocus={() => setChatResultsVisible(true)}
                      onChange={(e) => {
                        setChatSearchQuery(e.target.value);
                        setChatResultsVisible(true);
                        setActiveSearchMatchId(null);
                      }}
                      placeholder={t('home.searchPlaceholder')}
                      className="uni-input h-9 pl-9 pr-3 text-xs"
                    />
                  </div>
                  {chatSearchQuery.trim() && (
                    <button
                      type="button"
                      onClick={() => setChatResultsVisible((p) => !p)}
                      className="shrink-0 rounded-lg bg-slate-200/70 px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-200 dark:bg-navy-800 dark:text-slate-300"
                    >
                      {chatSearchMatches.length}{' '}
                      {chatSearchMatches.length === 1 ? 'match' : 'matches'}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={chatSearchMatches.length === 0}
                    onClick={() => stepChatMatch(-1)}
                    aria-label="Newer match"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-300"
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={chatSearchMatches.length === 0}
                    onClick={() => stepChatMatch(1)}
                    aria-label="Older match"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 disabled:opacity-40 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-300"
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setChatSearchOpen(false);
                      setChatSearchQuery('');
                      setActiveSearchMatchId(null);
                      setChatResultsVisible(true);
                    }}
                    aria-label="Close search"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 dark:text-slate-400 dark:hover:bg-navy-800"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {chatSearchQuery.trim() && chatResultsVisible && (
                  <div className="max-h-52 divide-y divide-slate-200/70 overflow-y-auto border-t border-slate-200/80 dark:divide-navy-700/70 dark:border-navy-700">
                    {chatSearchMatches.length === 0 ? (
                      <p className="px-4 py-3 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
                        No messages found.
                      </p>
                    ) : (
                      chatSearchMatches.map(({ msg, preview }) => {
                        const senderLabel =
                          msg.sender_id === user?.id
                            ? 'You'
                            : activeConv?.other_user?.full_name ?? 'Student';
                        const dateLabel = new Date(msg.created_at).toLocaleString([], {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        });
                        return (
                          <button
                            key={msg.id}
                            type="button"
                            onClick={() => jumpToChatMatch(msg.id)}
                            className={cn(
                              'flex w-full flex-col gap-0.5 px-3.5 py-2 text-left transition-colors hover:bg-teal-50/70 dark:hover:bg-navy-800 sm:px-4',
                              activeSearchMatchId === msg.id && 'bg-teal-50 dark:bg-teal-500/15'
                            )}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="truncate text-[11px] font-extrabold text-teal-700 dark:text-teal-300">
                                {senderLabel}
                              </span>
                              <span className="shrink-0 text-[10px] font-medium text-slate-400">
                                {dateLabel}
                              </span>
                            </div>
                            <p className="line-clamp-2 text-xs text-slate-700 dark:text-slate-200">
                              <LocalizedInquiryText
                                text={preview}
                                highlightQuery={chatSearchQuery}
                                renderHighlighted={renderHighlightedText}
                              />
                            </p>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Messages Scroll Area + Sleek Dark/Black Chat Wallpaper + Floating Scroll-to-End Arrow */}
            <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-slate-100 dark:bg-[#050608]">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_15%,rgba(148,163,184,0.12),transparent_55%)] dark:bg-[radial-gradient(circle_at_50%_0%,rgba(255,255,255,0.03),transparent_55%),linear-gradient(180deg,#040507_0%,#090b10_52%,#030406_100%)]"
              />
              <div
                ref={scrollBoxRef}
                onScroll={handleMessagesScroll}
                className="relative z-10 flex-1 space-y-3 overflow-y-auto overflow-x-hidden p-3 sm:p-4"
              >
              {messages.map((msg) => {
                const isMine = msg.sender_id === user?.id;
                const parsed = parseChatMessage(msg.content);
                const isSelected = selectedIds.has(msg.id);
                return (
                  <div
                    key={msg.id}
                    ref={(el) => {
                      messageRowRefs.current[msg.id] = el;
                    }}
                    onPointerDown={(e) => handleMessagePointerDown(e, msg.id)}
                    onPointerMove={handleMessagePointerMove}
                    onPointerUp={cancelSelectHoldTimer}
                    onPointerCancel={cancelSelectHoldTimer}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setSelectedIds((prev) => new Set(prev).add(msg.id));
                    }}
                    onClick={() => {
                      if (suppressBubbleClickRef.current) {
                        suppressBubbleClickRef.current = false;
                        return;
                      }
                      if (isSelectionMode) {
                        toggleSelectMessage(msg.id);
                      }
                    }}
                    className={cn(
                      'flex w-full items-center gap-2.5 rounded-xl transition-all select-none',
                      isSelectionMode && 'cursor-pointer px-1.5 py-0.5',
                      isSelected && 'bg-teal-500/12 dark:bg-teal-500/15',
                      activeSearchMatchId === msg.id && 'ring-2 ring-amber-400/80'
                    )}
                  >
                    {isSelectionMode && (
                      <span
                        aria-hidden="true"
                        className={cn(
                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                          isSelected
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-slate-400/75 bg-transparent'
                        )}
                      >
                        {isSelected && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                    )}

                    <div
                      className={cn(
                        'flex min-w-0 flex-1 flex-col gap-1',
                        isMine ? 'items-end' : 'items-start'
                      )}
                    >
                    <div
                      className={cn(
                        'min-w-0 max-w-[85%] overflow-hidden rounded-2xl text-sm shadow-sm sm:max-w-[75%] sm:text-xs',
                        parsed.kind === 'image' || parsed.kind === 'video' ? 'p-1.5' : 'px-3.5 py-2.5',
                        isMine
                          ? 'bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 text-white shadow-blue-950/20'
                          : 'border border-slate-200/80 bg-white text-slate-900 dark:border-white/10 dark:bg-[#1a1d24] dark:text-slate-100'
                      )}
                    >
                      {parsed.forwardedFrom && (() => {
                        const fwd = parsed.forwardedFrom;
                        const fwdProfile =
                          (fwd.userId === user?.id ? profile : null) ??
                          (fwd.userId === activeConv?.other_user?.id
                            ? activeConv.other_user
                            : null) ??
                          forwardedProfiles[fwd.userId];
                        const displayName = fwdProfile?.full_name || fwd.name;
                        const avatarUrl = fwdProfile?.avatar_url;
                        return (
                          <button
                            type="button"
                            onClick={(e) => {
                              if (isSelectionMode) return;
                              e.stopPropagation();
                              void handleOpenForwardedProfile(fwd.userId, displayName);
                            }}
                            className={cn(
                              'mb-1.5 flex w-full flex-col items-start rounded-lg px-2 py-1 text-left transition-colors',
                              isMine
                                ? 'bg-black/15 hover:bg-black/25'
                                : 'bg-slate-200/75 hover:bg-slate-200 dark:bg-navy-700/75 dark:hover:bg-navy-700'
                            )}
                          >
                            <span
                              className={cn(
                                'text-[10px] font-bold leading-tight',
                                isMine ? 'text-white/90' : 'text-teal-600 dark:text-teal-300'
                              )}
                            >
                              Forwarded from
                            </span>
                            <span className="mt-0.5 flex max-w-full items-center gap-1.5">
                              <span className="flex h-4 w-4 shrink-0 items-center justify-center overflow-hidden rounded-full bg-teal-600 text-[9px] font-extrabold text-white">
                                {avatarUrl ? (
                                  <img
                                    src={avatarUrl}
                                    alt={displayName}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  displayName[0]?.toUpperCase() ?? 'S'
                                )}
                              </span>
                              <span className="truncate text-[11px] font-extrabold underline decoration-dotted underline-offset-2">
                                {displayName}
                              </span>
                              <AdminBadge email={fwdProfile?.email} className="scale-90 origin-left" />
                            </span>
                          </button>
                        );
                      })()}
                      {parsed.kind === 'image' ? (
                        <div className="space-y-1">
                          <img
                            src={parsed.src}
                            alt="Shared item photo"
                            onClick={() => {
                              if (!isSelectionMode) setLightboxSrc(parsed.src);
                            }}
                            className="max-h-60 w-full max-w-[16rem] cursor-pointer rounded-xl object-cover"
                          />
                          {parsed.caption && (
                            <p className="break-words px-1.5 pb-1">{parsed.caption}</p>
                          )}
                        </div>
                      ) : parsed.kind === 'voice' ? (
                        <div className="flex items-center gap-2">
                          <Mic className="h-4 w-4 shrink-0 opacity-85" />
                          <audio
                            controls
                            preload="metadata"
                            src={parsed.src}
                            className="h-8 w-44 max-w-full sm:w-56"
                          />
                        </div>
                      ) : parsed.kind === 'video' ? (
                        <video
                          controls
                          playsInline
                          preload="metadata"
                          src={parsed.src}
                          className="max-h-64 w-full max-w-[16rem] rounded-xl bg-black"
                        />
                      ) : parsed.kind === 'file' ? (
                        (() => {
                          const isSaved = savedDocIds.has(msg.id);
                          const isBusy = downloadingDocId === msg.id;
                          const canPreview = isPreviewableDocument(parsed.fileName);
                          return (
                            <div className="space-y-1.5">
                              <div className="flex items-center gap-2.5 px-1 py-0.5">
                                <div
                                  className={cn(
                                    'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                                    isMine
                                      ? 'bg-white/20'
                                      : 'bg-teal-500/15 text-teal-600 dark:text-teal-400'
                                  )}
                                >
                                  <FileText className="h-4 w-4" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-bold">{parsed.fileName}</p>
                                  <p className="text-[10px] opacity-80">
                                    {parsed.sizeLabel ? `${parsed.sizeLabel} · ` : ''}
                                    {isSaved ? 'Saved to Downloads' : 'Ready to download'}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 px-1">
                                {!isSaved ? (
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleDownloadDocument(msg.id, parsed.src, parsed.fileName)
                                    }
                                    className={cn(
                                      'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors',
                                      isMine
                                        ? 'bg-white/20 text-white hover:bg-white/30'
                                        : 'bg-teal-600 text-white hover:bg-teal-700'
                                    )}
                                  >
                                    {isBusy ? (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    ) : (
                                      <Download className="h-3.5 w-3.5" />
                                    )}
                                    <span>{isBusy ? 'Saving...' : 'Download'}</span>
                                  </button>
                                ) : (
                                  <>
                                    <span
                                      className={cn(
                                        'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-extrabold',
                                        isMine
                                          ? 'bg-white/20 text-white'
                                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      )}
                                    >
                                      <CheckCircle2 className="h-3.5 w-3.5" />
                                      <span>Downloaded</span>
                                    </span>

                                    {canPreview && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDocPreview({
                                            src: parsed.src,
                                            fileName: parsed.fileName,
                                          })
                                        }
                                        className={cn(
                                          'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold',
                                          isMine
                                            ? 'bg-white/15 text-white hover:bg-white/25'
                                            : 'bg-slate-200 text-slate-800 hover:bg-slate-300 dark:bg-navy-700 dark:text-slate-100'
                                        )}
                                      >
                                        <ExternalLink className="h-3 w-3" />
                                        <span>View</span>
                                      </button>
                                    )}

                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      title="Download again"
                                      onClick={() =>
                                        void handleDownloadDocument(msg.id, parsed.src, parsed.fileName)
                                      }
                                      className={cn(
                                        'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-semibold opacity-80 hover:opacity-100',
                                        isMine ? 'bg-white/10 text-white' : 'bg-slate-200/70 dark:bg-navy-700'
                                      )}
                                    >
                                      {isBusy ? (
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                      ) : (
                                        <RotateCcw className="h-3 w-3" />
                                      )}
                                      <span>Again</span>
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>
                          );
                        })()
                      ) : (
                        <p className="whitespace-pre-wrap break-words">
                          <LocalizedInquiryText
                            text={parsed.text}
                            highlightQuery={
                              chatSearchOpen && chatSearchQuery.trim() ? chatSearchQuery : undefined
                            }
                            renderHighlighted={renderHighlightedText}
                          />
                        </p>
                      )}
                    </div>

                    {/* Message timestamp + "edited" label + Telegram 1/2 check receipts + Delete Trash icon */}
                    <div className="flex items-center gap-1.5 px-1 text-[10px] font-medium text-slate-600 dark:text-slate-300/85">
                      {Boolean(msg.edited_at) && <span className="italic">edited</span>}
                      <span>
                        {new Date(msg.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {isMine && (
                        <span
                          title={msg.is_read ? 'Seen' : 'Sent'}
                          aria-label={msg.is_read ? 'Seen' : 'Sent'}
                          className="inline-flex items-center"
                        >
                          {msg.is_read ? (
                            <CheckCheck className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />
                          ) : (
                            <Check className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                          )}
                        </span>
                      )}
                      {!isSelectionMode && canDeleteInCurrentChat && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteAlsoForOther(false);
                            setPendingDeleteIds([msg.id]);
                          }}
                          aria-label="Delete message"
                          title="Delete message"
                          className="ml-0.5 inline-flex items-center gap-0.5 text-rose-500 transition-colors hover:text-rose-600 dark:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
              </div>
              {showScrollDown && (
                <button
                  type="button"
                  onClick={scrollToBottomAndMarkRead}
                  aria-label="Go to latest message"
                  title="Go to latest message"
                  className="absolute bottom-3 right-3 z-20 flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/95 text-slate-700 shadow-lg md:backdrop-blur-xs transition-transform hover:scale-105 hover:bg-teal-50 dark:border-navy-600 dark:bg-navy-800/95 dark:text-slate-100 dark:hover:bg-navy-700"
                >
                  <ArrowDown className="h-4 w-4" />
                  {messages.filter((m) => m.sender_id !== user?.id && !m.is_read).length > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-extrabold text-white shadow-sm">
                      {messages.filter((m) => m.sender_id !== user?.id && !m.is_read).length > 9
                        ? '9+'
                        : messages.filter((m) => m.sender_id !== user?.id && !m.is_read).length}
                    </span>
                  )}
                </button>
              )}
            </div>

            {/* Live Self-Camera Preview while Holding Video Record */}
            {isRecording && recordMode === 'video' && (
              <div className="flex justify-center border-t border-slate-200 bg-navy-950/90 p-2 dark:border-navy-700">
                <video
                  ref={liveVideoRef}
                  muted
                  playsInline
                  className="h-36 w-36 rounded-2xl border-2 border-rose-500 object-cover"
                />
              </div>
            )}

            {/* Blocked Banner OR Staged Recording Preview OR Main Composer Bar */}
            {blockStatus.iBlockedThem ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-rose-50/70 px-4 py-3 text-xs dark:border-navy-700 dark:bg-rose-500/10">
                <span className="flex items-center gap-2 font-bold text-rose-700 dark:text-rose-300">
                  <Ban className="h-4 w-4 shrink-0" />
                  <span>
                    You blocked {activeConv?.other_user?.full_name ?? 'this user'}.
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setBlockConfirmOpen(true)}
                  className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-emerald-700"
                >
                  Unblock User
                </button>
              </div>
            ) : blockStatus.theyBlockedMe ? (
              <div className="border-t border-slate-200 bg-slate-100 px-4 py-3 text-center text-xs font-bold text-slate-500 dark:border-navy-700 dark:bg-navy-850 dark:text-slate-400">
                You cannot send messages to this user.
              </div>
            ) : stagedMedia ? (
              <div className="flex min-w-0 items-center gap-2 border-t border-slate-200 p-2.5 dark:border-navy-700 sm:p-3">
                <button
                  type="button"
                  disabled={sending}
                  onClick={handleDiscardStaged}
                  aria-label="Discard recording"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-rose-300 bg-rose-50 text-rose-600 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>

                <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-navy-700 dark:bg-navy-800">
                  {stagedMedia.mode === 'video' ? (
                    <video
                      controls
                      playsInline
                      src={stagedMedia.previewUrl}
                      className="h-12 w-20 shrink-0 rounded-lg bg-black object-cover"
                    />
                  ) : (
                    <audio
                      controls
                      src={stagedMedia.previewUrl}
                      className="h-8 min-w-0 flex-1"
                    />
                  )}
                  <span className="shrink-0 text-[11px] font-bold text-slate-500">
                    {formatSeconds(stagedMedia.durationSec)}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSendStagedMedia()}
                  aria-label="Send recording"
                  className="uni-btn-primary h-10 shrink-0 px-4"
                >
                  {sending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </button>
              </div>
            ) : (
              /* Editing Banner + Main Composer Bar */
              <div>
                {editingMsg && (
                  <div className="flex items-center justify-between gap-2 border-t border-teal-500/30 bg-teal-50/80 px-3 py-2 text-xs dark:bg-navy-800/90">
                    <div className="flex min-w-0 items-center gap-2">
                      <Pencil className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-extrabold text-teal-700 dark:text-teal-300">
                          Edit message
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {editingMsg.content}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingMsg(null);
                        setDraft('');
                      }}
                      aria-label="Cancel edit"
                      className="rounded-lg p-1 text-slate-500 hover:bg-white hover:text-slate-800 dark:text-slate-400 dark:hover:bg-navy-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

              <form
                onSubmit={handleSendText}
                className="relative flex min-w-0 items-end gap-1.5 border-t border-slate-200 p-2.5 dark:border-navy-700 sm:gap-2 sm:p-3"
              >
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
                <input
                  ref={docInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.txt,.ppt,.pptx,.xls,.xlsx,.csv,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,image/*"
                  className="hidden"
                  onChange={handleDocumentSelected}
                />

                {/* Left-side Emoji Picker inside/before Text Input */}
                {!isRecording && (
                  <div ref={emojiRef} className="relative shrink-0">
                    <button
                      type="button"
                      disabled={sending || !activeId}
                      onClick={() => {
                        setAttachOpen(false);
                        setEmojiOpen((prev) => !prev);
                      }}
                      aria-label="Emoji picker"
                      title="Emoji"
                      className={cn(
                        'inline-flex h-10 w-10 items-center justify-center rounded-xl border transition-colors disabled:opacity-50',
                        emojiOpen
                          ? 'border-teal-500 bg-teal-50 text-teal-600 dark:bg-teal-500/20 dark:text-teal-300'
                          : 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-300 dark:hover:bg-navy-700'
                      )}
                    >
                      <Smile className="h-4 w-4" />
                    </button>

                    {emojiOpen && (
                      <div className="absolute bottom-12 left-0 z-30 w-64 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-2xl dark:border-navy-700 dark:bg-navy-900">
                        <div className="grid grid-cols-6 gap-1">
                          {COMMON_EMOJIS.map((em) => (
                            <button
                              key={em}
                              type="button"
                              onClick={() => handleInsertEmoji(em)}
                              className="flex h-9 w-9 items-center justify-center rounded-lg text-lg transition-transform hover:scale-110 hover:bg-slate-100 dark:hover:bg-navy-800"
                            >
                              {em}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {isRecording ? (
                  <div className="flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300">
                    <span className="flex items-center gap-2 truncate">
                      <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-rose-600" />
                      <span className="truncate">
                        {recordMode === 'video' ? 'Recording video' : 'Recording voice'}{' '}
                        {formatSeconds(recordSeconds)}
                      </span>
                    </span>
                    <span className="shrink-0 text-[10px] opacity-80">Release to prepare</span>
                  </div>
                ) : (
                  <textarea
                    ref={draftInputRef}
                    rows={1}
                    value={draft}
                    disabled={sending}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                        const isTouch =
                          typeof window !== 'undefined' &&
                          window.matchMedia('(pointer: coarse)').matches;
                        if (!isTouch) {
                          e.preventDefault();
                          if (draft.trim() && !sending) {
                            e.currentTarget.form?.requestSubmit();
                          }
                        }
                      }
                    }}
                    placeholder={editingMsg ? 'Edit your message...' : 'Write a message...'}
                    className="uni-input min-h-[40px] min-w-0 flex-1 resize-none overflow-x-hidden break-words py-2 leading-5"
                    style={{ overflowWrap: 'anywhere' }}
                  />
                )}

                {/* Right-side Attachment icon FIRST */}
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
                      <div className="absolute bottom-12 right-0 z-30 w-52 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-navy-700 dark:bg-navy-900">
                        <button
                          type="button"
                          onClick={() => {
                            setAttachOpen(false);
                            galleryInputRef.current?.click();
                          }}
                          className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-bold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-navy-800"
                        >
                          <ImageIcon className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                          <span>Photo (Gallery)</span>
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
                        <button
                          type="button"
                          onClick={() => {
                            setAttachOpen(false);
                            docInputRef.current?.click();
                          }}
                          className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-bold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-navy-800"
                        >
                          <FileText className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                          <span>Document (PDF / Word)</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Right-side Send OR Hold-to-Record Mic / Video button */}
                {draft.trim() && !isRecording ? (
                  <button
                    type="submit"
                    disabled={sending}
                    aria-label="Send message"
                    className="uni-btn-primary h-10 shrink-0 px-3.5 sm:px-4"
                  >
                    {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={sending || !activeId}
                    onPointerDown={handleRecordPointerDown}
                    onPointerUp={handleRecordPointerEnd}
                    onPointerCancel={handleRecordPointerEnd}
                    onContextMenu={(e) => e.preventDefault()}
                    aria-label={
                      recordMode === 'video'
                        ? 'Hold to record video, tap to switch to voice'
                        : 'Hold to record voice, tap to switch to video'
                    }
                    title="Tap to switch Voice/Video · Hold to record"
                    className={cn(
                      'inline-flex h-10 w-10 shrink-0 select-none touch-none items-center justify-center rounded-xl text-white transition-all sm:w-11',
                      isRecording
                        ? 'scale-110 bg-rose-600 shadow-lg ring-4 ring-rose-500/30'
                        : 'bg-gradient-to-r from-teal-600 via-cyan-600 to-blue-600 shadow-glow hover:brightness-110'
                    )}
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : recordMode === 'video' ? (
                      <Video className="h-4 w-4" />
                    ) : (
                      <Mic className="h-4 w-4" />
                    )}
                  </button>
                )}
              </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Block / Unblock User Confirmation */}
      <ConfirmModal
        open={blockConfirmOpen}
        title={
          blockStatus.iBlockedThem
            ? `Unblock ${activeConv?.other_user?.full_name ?? 'User'}?`
            : `Block ${activeConv?.other_user?.full_name ?? 'User'}?`
        }
        message={
          blockStatus.iBlockedThem
            ? `Are you sure you want to unblock ${activeConv?.other_user?.full_name ?? 'this user'}? They will be able to message you again.`
            : `Are you sure you want to block ${activeConv?.other_user?.full_name ?? 'this user'}? You will no longer receive messages from this user until you unblock them.`
        }
        confirmLabel={t('common.yes')}
        cancelLabel={t('common.no')}
        variant={blockStatus.iBlockedThem ? 'primary' : 'danger'}
        busy={blockBusy}
        onCancel={() => setBlockConfirmOpen(false)}
        onConfirm={() => void handleToggleBlockConfirm()}
      />

      {/* Clear Chat History Confirmation */}
      <ConfirmModal
        open={clearChatConfirmOpen}
        title="Clear Chat History?"
        message="Are you sure you want to clear all messages in this chat for yourself?"
        confirmLabel={t('common.yes')}
        cancelLabel={t('common.no')}
        variant="danger"
        busy={clearChatBusy}
        onCancel={() => setClearChatConfirmOpen(false)}
        onConfirm={() => void handleConfirmClearChat()}
      />

      {/* Report User Modal */}
      {reportModalOpen && (
        <div
          onClick={() => {
            if (!reportBusy) setReportModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 md:backdrop-blur-xs"
        >
          <form
            onSubmit={handleSubmitChatReport}
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="uni-card w-full max-w-sm space-y-4 p-5 shadow-2xl"
          >
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Report {activeConv?.other_user?.full_name ?? 'User'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Tell the administrator why you are reporting this user.
              </p>
            </div>
            <textarea
              required
              minLength={3}
              rows={3}
              autoFocus
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Write the reason..."
              className="uni-input"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={reportBusy}
                onClick={() => setReportModalOpen(false)}
                className="uni-btn-secondary px-4 py-2 text-xs"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={reportBusy || reportReason.trim().length < 3}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {reportBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Submit Report</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Telegram-Style Delete Confirmation Modal ("Also delete for <Name>") */}
      {pendingDeleteIds && pendingDeleteIds.length > 0 && (
        <div
          onClick={() => {
            if (!deletingMsg) setPendingDeleteIds(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 md:backdrop-blur-xs"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="uni-card w-full max-w-sm space-y-4 p-5 shadow-2xl"
          >
            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {pendingDeleteIds.length > 1
                  ? `Delete ${pendingDeleteIds.length} messages`
                  : 'Delete message'}
              </h3>
              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {pendingDeleteIds.length > 1
                  ? `Are you sure you want to delete these ${pendingDeleteIds.length} messages?`
                  : 'Are you sure you want to delete this message?'}
              </p>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-slate-50 px-3 py-2.5 text-xs font-bold text-slate-800 dark:bg-navy-800 dark:text-slate-100">
              <input
                type="checkbox"
                checked={deleteAlsoForOther}
                onChange={(e) => setDeleteAlsoForOther(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
              />
              <span>
                Also delete for {activeConv?.other_user?.full_name ?? 'everyone'}
              </span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={deletingMsg}
                onClick={() => setPendingDeleteIds(null)}
                className="rounded-xl px-4 py-2 text-xs font-extrabold text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-800"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={deletingMsg}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white transition-colors hover:bg-rose-700 disabled:opacity-60"
              >
                {deletingMsg && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Forward Messages Modal */}
      {forwardMsgs && forwardMsgs.length > 0 && (
        <div
          onClick={() => {
            if (!forwarding) setForwardMsgs(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 md:backdrop-blur-xs"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="uni-card flex max-h-[82vh] w-full max-w-md flex-col overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-navy-700">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Forward {forwardMsgs.length} message{forwardMsgs.length > 1 ? 's' : ''}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Select one or more chats to forward to
                </p>
              </div>
              <button
                type="button"
                disabled={forwarding}
                onClick={() => setForwardMsgs(null)}
                aria-label="Close forward dialog"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-navy-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
              {conversations.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No conversations available.
                </p>
              ) : (
                conversations.map((conv) => {
                  const checked = forwardTargetConvIds.has(conv.id);
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() =>
                        setForwardTargetConvIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(conv.id)) next.delete(conv.id);
                          else next.add(conv.id);
                          return next;
                        })
                      }
                      className={cn(
                        'flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors',
                        checked
                          ? 'bg-teal-50 ring-1 ring-teal-500 dark:bg-teal-500/15'
                          : 'bg-slate-50 hover:bg-slate-100 dark:bg-navy-800 dark:hover:bg-navy-700'
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                          checked
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : 'border-slate-400/70'
                        )}
                      >
                        {checked && <Check className="h-3 w-3 stroke-[3]" />}
                      </span>
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-teal-600 to-blue-600 text-xs font-extrabold text-white">
                        {conv.other_user?.avatar_url ? (
                          <img
                            src={conv.other_user.avatar_url}
                            alt={conv.other_user.full_name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          (conv.other_user?.full_name?.[0] ?? 'S').toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                            {conv.other_user?.full_name ?? 'Student'}
                          </p>
                          <AdminBadge email={conv.other_user?.email} />
                        </div>
                        <p className="truncate text-[11px] font-semibold text-teal-600 dark:text-teal-400">
                          {conv.product?.title ?? 'Direct Chat'}
                        </p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-4 py-3 dark:border-navy-700">
              <button
                type="button"
                disabled={forwarding}
                onClick={() => setForwardMsgs(null)}
                className="uni-btn-secondary px-4 py-2 text-xs"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={forwarding || forwardTargetConvIds.size === 0}
                onClick={() => void handleConfirmForward()}
                className="uni-btn-primary px-4 py-2 text-xs disabled:opacity-50"
              >
                {forwarding ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CornerUpRight className="h-3.5 w-3.5" />
                )}
                <span>Forward ({forwardTargetConvIds.size})</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-app Document Preview Modal (PDF / Text / CSV) */}
      {docPreview && (
        <div
          onClick={() => setDocPreview(null)}
          className="fixed inset-0 z-50 flex flex-col bg-black/85 p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="mx-auto flex h-full w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white dark:bg-navy-900"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-navy-700">
              <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                {docPreview.fileName}
              </p>
              <button
                type="button"
                onClick={() => setDocPreview(null)}
                aria-label="Close document preview"
                className="rounded-lg bg-slate-100 p-1.5 text-slate-600 hover:bg-rose-50 hover:text-rose-600 dark:bg-navy-800 dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <iframe
              src={docPreview.src}
              title={docPreview.fileName}
              className="h-full w-full flex-1 border-0 bg-white"
            />
          </div>
        </div>
      )}

      {/* Expandable Rectangular User Profile Card + Inline Product Details (Never leaves Messages) */}
      {viewedUser && (
        <div
          onClick={() => {
            setViewedProduct(null);
            setViewedUser(null);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 md:backdrop-blur-xs"
        >
          <div
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="uni-card relative max-h-[90vh] w-full max-w-md overflow-y-auto shadow-2xl"
          >
            <button
              type="button"
              onClick={() => {
                setViewedProduct(null);
                setViewedUser(null);
              }}
              aria-label="Close profile"
              className="absolute right-3 top-3 z-20 rounded-full bg-black/55 p-2 text-white transition-colors hover:bg-black/75"
            >
              <X className="h-4 w-4" />
            </button>

            {viewedProduct ? (
              <div>
                {/* Inline Product Top Back Bar */}
                <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-slate-200/80 bg-white/95 px-4 py-3 pr-12 md:backdrop-blur-xs dark:border-navy-700/80 dark:bg-navy-900/95">
                  <button
                    type="button"
                    onClick={() => {
                      setViewedProduct(null);
                      setViewedProductPhotoIdx(0);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-slate-800 transition-colors hover:bg-slate-200 dark:bg-navy-800 dark:text-white dark:hover:bg-navy-700"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>{t('nav.back')}</span>
                  </button>
                  <span className="truncate text-xs font-bold text-slate-500 dark:text-slate-400">
                    @{viewedUser.username}
                  </span>
                </div>

                {/* Product Photo(s) */}
                <div className="bg-slate-900">
                  {viewedProduct.image_urls[viewedProductPhotoIdx] ? (
                    <img
                      src={viewedProduct.image_urls[viewedProductPhotoIdx]}
                      alt={viewedProduct.title}
                      onClick={() =>
                        setLightboxSrc(viewedProduct.image_urls[viewedProductPhotoIdx])
                      }
                      className="max-h-72 w-full cursor-pointer object-contain"
                    />
                  ) : (
                    <div className="flex h-48 w-full items-center justify-center text-slate-400">
                      <Package className="h-10 w-10" />
                    </div>
                  )}
                  {viewedProduct.image_urls.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto bg-slate-950/80 px-3 py-2">
                      {viewedProduct.image_urls.map((imgUrl, idx) => (
                        <button
                          key={imgUrl}
                          type="button"
                          onClick={() => setViewedProductPhotoIdx(idx)}
                          className={cn(
                            'h-12 w-12 shrink-0 overflow-hidden rounded-lg border-2 transition-all',
                            idx === viewedProductPhotoIdx
                              ? 'border-teal-400'
                              : 'border-transparent opacity-65 hover:opacity-100'
                          )}
                        >
                          <img src={imgUrl} alt="" className="h-full w-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Product Details Body */}
                <div className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                      <TranslatedText text={viewedProduct.title} />
                    </h3>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase',
                        viewedProduct.status === 'sold'
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      )}
                    >
                      {viewedProduct.status === 'sold' ? 'Sold' : 'Available'}
                    </span>
                  </div>

                  <p className="text-xl font-extrabold text-teal-600 dark:text-teal-400">
                    {Number(viewedProduct.price).toLocaleString()} {t('common.etb')}
                  </p>

                  <div className="uni-surface flex flex-wrap items-center gap-3 rounded-xl p-3 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                      <Tag className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                      <span>
                        {getLocalizedCategoryName(viewedProduct.category, i18n.language) || 'Item'} ·{' '}
                        {translateCondition(viewedProduct.condition, t)}
                      </span>
                    </span>
                    {viewedProduct.location && (
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                        <MapPin className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                        <span>{viewedProduct.location}</span>
                      </span>
                    )}
                  </div>

                  {viewedProduct.description && (
                    <div className="uni-surface rounded-xl p-3">
                      <p className="whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        {viewedProduct.description}
                      </p>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setViewedProduct(null);
                        setViewedProductPhotoIdx(0);
                      }}
                      className="uni-btn-secondary flex-1 justify-center text-xs"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>{t('nav.back')}</span>
                    </button>
                    {viewedProduct.status !== 'sold' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDraft(
                            t('market.purchaseInquiryMsg', {
                              title: viewedProduct.title,
                              price: Number(viewedProduct.price).toLocaleString(),
                            })
                          );
                          setViewedProduct(null);
                          setViewedUser(null);
                        }}
                        className="uni-btn-primary flex-1 justify-center text-xs"
                      >
                        <MessageSquare className="h-3.5 w-3.5" />
                        <span>Ask in Chat</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <>
                {/* Top Back-to-Chat Pill on Profile View */}
                <button
                  type="button"
                  onClick={() => {
                    setViewedProduct(null);
                    setViewedUser(null);
                  }}
                  aria-label="Back to chat"
                  className="absolute left-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-extrabold text-white transition-colors hover:bg-black/75"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>{t('nav.back')}</span>
                </button>

                {/* Full Rectangular Profile Image */}
                <div className="flex w-full items-center justify-center bg-slate-900">
                  {viewedUser.avatar_url ? (
                    <img
                      src={viewedUser.avatar_url}
                      alt={viewedUser.full_name}
                      className="max-h-80 w-full object-contain"
                    />
                  ) : (
                    <div className="flex h-52 w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-teal-600 via-cyan-600 to-blue-600 text-white">
                      <User className="h-12 w-12 opacity-90" />
                      <span className="text-3xl font-extrabold">
                        {(viewedUser.full_name?.[0] ?? 'S').toUpperCase()}
                      </span>
                    </div>
                  )}
                </div>

                {/* Public Profile Info + Uploaded Listings (email & phone hidden for privacy) */}
                <div className="space-y-3 p-5">
                  <div>
                    <h3 className="flex flex-wrap items-center gap-2 text-lg font-extrabold text-slate-900 dark:text-white">
                      <span>{viewedUser.full_name}</span>
                      <AdminBadge email={viewedUser.email} />
                    </h3>
                    <p className="mt-0.5 flex items-center gap-1 text-xs font-bold text-teal-600 dark:text-teal-400">
                      <AtSign className="h-3.5 w-3.5" />
                      <span>{viewedUser.username}</span>
                    </p>
                  </div>

                  {(viewedUser.department || viewedUser.year_of_study) && (
                    <div className="uni-surface flex flex-wrap items-center gap-3 rounded-xl p-3 text-xs">
                      {viewedUser.department && (
                        <span className="inline-flex items-center gap-1.5 font-bold text-slate-800 dark:text-slate-100">
                          <BookOpen className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                          <span>{viewedUser.department}</span>
                        </span>
                      )}
                      {viewedUser.year_of_study && (
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-600 dark:text-slate-300">
                          <GraduationCap className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                          <span>{viewedUser.year_of_study}</span>
                        </span>
                      )}
                    </div>
                  )}

                  {hasMeaningfulBio(viewedUser.bio) && (
                    <div className="uni-surface rounded-xl p-3">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        {t('profile.bioLabel')}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-slate-700 dark:text-slate-200">
                        {viewedUser.bio}
                      </p>
                    </div>
                  )}

                  {/* Seller's Uploaded Items (Opens inline inside modal so user never leaves chat) */}
                  <div className="border-t border-slate-200/80 pt-3 dark:border-navy-700/70">
                    <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <Package className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                      <span>
                        Items for Sale ({loadingViewedProducts ? '...' : viewedUserProducts.length})
                      </span>
                    </p>

                    {loadingViewedProducts ? (
                      <div className="flex items-center gap-2 py-4 text-xs text-slate-400">
                        <Loader2 className="h-4 w-4 animate-spin text-teal-500" />
                        <span>Loading items...</span>
                      </div>
                    ) : viewedUserProducts.length === 0 ? (
                      <p className="mt-2 rounded-xl bg-slate-100/70 p-3 text-xs text-slate-500 dark:bg-navy-800/70 dark:text-slate-400">
                        No active items listed right now.
                      </p>
                    ) : (
                      <div className="mt-2.5 space-y-2">
                        {viewedUserProducts.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => {
                              setViewedProduct(item);
                              setViewedProductPhotoIdx(0);
                            }}
                            className="uni-surface flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-colors hover:border-teal-500"
                          >
                            <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-slate-200 dark:bg-navy-900">
                              {item.image_urls[0] ? (
                                <img
                                  src={item.image_urls[0]}
                                  alt={item.title}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-slate-400">
                                  <Package className="h-4 w-4" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-extrabold text-slate-900 dark:text-white">
                                <TranslatedText text={item.title} />
                              </p>
                              <p className="mt-0.5 text-xs font-extrabold text-teal-600 dark:text-teal-400">
                                {Number(item.price).toLocaleString()} {t('common.etb')}
                              </p>
                            </div>
                            <span
                              className={cn(
                                'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase',
                                item.status === 'sold'
                                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              )}
                            >
                              {item.status === 'sold' ? 'Sold' : 'Available'}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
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
