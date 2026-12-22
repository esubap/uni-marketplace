import { supabase } from '@/services/supabase';
import type {
  AnnouncementItem,
  CategoryItem,
  ChatMessageItem,
  ConversationItem,
  NotificationItem,
  ProductCondition,
  ProductItem,
  ProductStatus,
  PurchaseRequestItem,
  PurchaseRequestStatus,
  UserProfile,
} from '@/types';
import { blobToDataUrl } from '@/utils/chatMedia';
import { sortCategoriesWithOtherLast } from '@/utils/category';
import { compressImageToWebp, validateImageFile } from '@/utils/image';

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured in uni-marketplace/.env yet.');
  }
  return supabase;
}

export async function fetchCategories(): Promise<CategoryItem[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('categories')
    .select('*')
    .eq('status', 'active')
    .order('id', { ascending: true });
  return sortCategoriesWithOtherLast((data ?? []) as CategoryItem[]);
}

export async function fetchSiteSettings(): Promise<Record<string, string>> {
  if (!supabase) return {};
  const { data } = await supabase.from('site_settings').select('key, value');
  const map: Record<string, string> = {};
  for (const row of (data ?? []) as Array<{ key: string; value: string }>) {
    map[row.key] = row.value;
  }
  return map;
}

export async function fetchActiveAnnouncements(): Promise<AnnouncementItem[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('announcements')
    .select('*')
    .eq('is_active', true)
    .order('created_at', { ascending: false })
    .limit(3);
  return (data ?? []) as AnnouncementItem[];
}

export async function fetchProducts(filters?: {
  search?: string;
  categoryId?: number;
  condition?: string;
  location?: string;
  sort?: 'newest' | 'price_low' | 'price_high';
  userId?: string;
  includeAllStatuses?: boolean;
  limit?: number;
}): Promise<ProductItem[]> {
  if (!supabase) return [];

  let query = supabase
    .from('products')
    .select('*, seller:profiles(*), category:categories(*)');

  if (!filters?.includeAllStatuses) {
    query = query.in('status', ['active', 'sold']);
  }
  if (filters?.userId) {
    query = query.eq('user_id', filters.userId);
  }
  if (filters?.categoryId && filters.categoryId > 0) {
    query = query.eq('category_id', filters.categoryId);
  }
  if (filters?.condition) {
    query = query.eq('condition', filters.condition);
  }
  if (filters?.location?.trim()) {
    query = query.ilike('location', `%${filters.location.trim()}%`);
  }
  if (filters?.search?.trim()) {
    const q = filters.search.trim();
    query = query.or(`title.ilike.%${q}%,description.ilike.%${q}%,location.ilike.%${q}%`);
  }

  if (filters?.sort === 'price_low') {
    query = query.order('price', { ascending: true });
  } else if (filters?.sort === 'price_high') {
    query = query.order('price', { ascending: false });
  } else {
    query = query.order('created_at', { ascending: false });
  }

  query = query.limit(filters?.limit ?? 60);
  const { data, error } = await query;
  if (error || !data) return [];
  return data as ProductItem[];
}

export async function fetchProductById(productId: string): Promise<ProductItem | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('products')
    .select('*, seller:profiles(*), category:categories(*)')
    .eq('id', productId)
    .maybeSingle();
  if (error || !data) return null;
  return data as ProductItem;
}

export async function incrementProductViews(productId: string): Promise<void> {
  if (!supabase) return;
  await supabase.rpc('increment_product_views', { p_product_id: productId });
}

export async function uploadProductImages(userId: string, files: File[]): Promise<string[]> {
  const client = requireClient();
  const urls: string[] = [];

  for (const file of files.slice(0, 4)) {
    const check = validateImageFile(file, 5);
    if (!check.valid) throw new Error(check.error ?? 'Invalid image');
    const compressed = await compressImageToWebp(file, 1080);
    const path = `${userId}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}.webp`;

    const { error } = await client.storage
      .from('product-images')
      .upload(path, compressed, { contentType: 'image/webp' });
    if (error) throw new Error(error.message);
    urls.push(client.storage.from('product-images').getPublicUrl(path).data.publicUrl);
  }

  return urls;
}

export async function uploadChatImage(userId: string, file: File): Promise<string> {
  const client = requireClient();
  const isImage =
    file.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|gif)$/i.test(file.name);
  if (!isImage) {
    throw new Error('Please choose a valid image file.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image must be under 10 MB.');
  }
  const compressed = await compressImageToWebp(file, 1080);
  const path = `${userId}/chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.webp`;

  const { error } = await client.storage
    .from('product-images')
    .upload(path, compressed, { contentType: 'image/webp' });
  if (error) throw new Error(error.message);
  return client.storage.from('product-images').getPublicUrl(path).data.publicUrl;
}

export async function uploadChatVoice(
  userId: string,
  blob: Blob,
  mimeType: string
): Promise<string> {
  const client = requireClient();
  const cleanType = (mimeType || blob.type || 'audio/webm').split(';')[0].trim();
  const ext = cleanType.includes('mp4') || cleanType.includes('m4a')
    ? 'm4a'
    : cleanType.includes('ogg')
      ? 'ogg'
      : cleanType.includes('wav')
        ? 'wav'
        : 'webm';
  const path = `${userId}/voice_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;

  const { error } = await client.storage
    .from('chat-media')
    .upload(path, blob, { contentType: cleanType || 'audio/webm' });

  if (!error) {
    return client.storage.from('chat-media').getPublicUrl(path).data.publicUrl;
  }

  // Fallback for setups where chat-media bucket has not been created yet
  if (blob.size <= 650 * 1024) {
    return blobToDataUrl(blob);
  }
  throw new Error(error.message);
}

export async function uploadChatVideo(
  userId: string,
  blob: Blob,
  mimeType: string
): Promise<string> {
  const client = requireClient();
  const cleanType = (mimeType || blob.type || 'video/webm').split(';')[0].trim();
  const ext = cleanType.includes('mp4') ? 'mp4' : 'webm';
  const path = `${userId}/video_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;

  const { error } = await client.storage
    .from('chat-media')
    .upload(path, blob, { contentType: cleanType || 'video/webm' });

  if (!error) {
    return client.storage.from('chat-media').getPublicUrl(path).data.publicUrl;
  }

  // Short-clip fallback when chat-media bucket is not yet created
  if (blob.size <= 900 * 1024) {
    return blobToDataUrl(blob);
  }
  throw new Error(error.message);
}

export async function uploadChatDocument(
  userId: string,
  file: File
): Promise<{ url: string; fileName: string; sizeBytes: number }> {
  const client = requireClient();
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Document must be under 15 MB.');
  }
  const safeBase = file.name.replace(/[^A-Za-z0-9._-]+/g, '_') || 'document';
  const path = `${userId}/doc_${Date.now()}_${safeBase}`;
  const mime = file.type || 'application/octet-stream';

  const { error } = await client.storage
    .from('chat-media')
    .upload(path, file, { contentType: mime });

  if (!error) {
    const publicUrl = client.storage.from('chat-media').getPublicUrl(path).data.publicUrl;
    return { url: publicUrl, fileName: file.name, sizeBytes: file.size };
  }

  // Fallback for compact PDF/Word docs when chat-media bucket or document MIME hasn't been enabled yet
  if (file.size <= 800 * 1024) {
    const dataUrl = await blobToDataUrl(file);
    return { url: dataUrl, fileName: file.name, sizeBytes: file.size };
  }
  throw new Error(error.message);
}

export async function createProduct(payload: {
  userId: string;
  categoryId: number;
  title: string;
  description: string;
  price: number;
  condition: ProductCondition;
  location: string;
  imageUrls: string[];
}): Promise<ProductItem> {
  const client = requireClient();
  const { data, error } = await client
    .from('products')
    .insert({
      user_id: payload.userId,
      category_id: payload.categoryId,
      title: payload.title.trim(),
      description: payload.description.trim(),
      price: payload.price,
      condition: payload.condition,
      location: payload.location.trim(),
      image_urls: payload.imageUrls,
      status: 'active',
    })
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message ?? 'Could not create listing.');
  return data as ProductItem;
}

export async function updateProduct(
  productId: string,
  updates: Partial<{
    category_id: number;
    title: string;
    description: string;
    price: number;
    condition: ProductCondition;
    location: string;
    image_urls: string[];
    status: ProductStatus;
  }>
): Promise<ProductItem> {
  const client = requireClient();
  const { data, error } = await client
    .from('products')
    .update(updates)
    .eq('id', productId)
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message ?? 'Could not update listing.');
  return data as ProductItem;
}

export async function deleteProduct(productId: string): Promise<void> {
  const client = requireClient();
  const { data: existing } = await client
    .from('products')
    .select('image_urls')
    .eq('id', productId)
    .maybeSingle();

  const { error } = await client.from('products').delete().eq('id', productId);
  if (error) throw new Error(error.message);

  // Best-effort cleanup of stored images belonging to this deleted product
  const urls = Array.isArray((existing as { image_urls?: string[] } | null)?.image_urls)
    ? ((existing as { image_urls: string[] }).image_urls)
    : [];
  const paths = urls
    .map((url) => url.split('/product-images/')[1]?.split('?')[0])
    .filter((p): p is string => Boolean(p));
  if (paths.length > 0) {
    await client.storage.from('product-images').remove(paths).catch(() => undefined);
  }
}

// Favorites
export async function fetchFavoriteProductIds(userId: string): Promise<string[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('favorites')
    .select('product_id')
    .eq('user_id', userId);
  return (data ?? []).map((r) => r.product_id as string);
}

export async function fetchFavoriteProducts(userId: string): Promise<ProductItem[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('favorites')
    .select('product:products(*, seller:profiles(*), category:categories(*))')
    .eq('user_id', userId)
    .order('created_at', { ascending: false });

  return ((data ?? []) as unknown as Array<{ product: ProductItem | null }>)
    .map((r) => r.product)
    .filter((p): p is ProductItem => Boolean(p));
}

export async function toggleFavorite(userId: string, productId: string, currentlySaved: boolean) {
  const client = requireClient();
  if (currentlySaved) {
    await client.from('favorites').delete().eq('user_id', userId).eq('product_id', productId);
    return false;
  }
  await client.from('favorites').upsert(
    { user_id: userId, product_id: productId },
    { onConflict: 'user_id,product_id' }
  );
  return true;
}

// Purchase Requests
export async function createPurchaseRequest(payload: {
  productId: string;
  buyerId: string;
  sellerId: string;
  offeredPrice: number;
  meetingLocation: string;
  preferredDate?: string;
  message?: string;
}): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('purchase_requests').insert({
    product_id: payload.productId,
    buyer_id: payload.buyerId,
    seller_id: payload.sellerId,
    offered_price: payload.offeredPrice,
    meeting_location: payload.meetingLocation.trim() || null,
    preferred_date: payload.preferredDate || null,
    message: payload.message?.trim() || null,
    status: 'pending',
  });
  if (error) throw new Error(error.message);
}

export async function fetchPurchaseRequestsForUser(userId: string): Promise<{
  incoming: PurchaseRequestItem[];
  outgoing: PurchaseRequestItem[];
}> {
  if (!supabase) return { incoming: [], outgoing: [] };
  const { data, error } = await supabase
    .from('purchase_requests')
    .select(
      '*, product:products(*), buyer:profiles!purchase_requests_buyer_id_fkey(*), seller:profiles!purchase_requests_seller_id_fkey(*)'
    )
    .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
    .order('created_at', { ascending: false });

  if (error || !data) return { incoming: [], outgoing: [] };
  const rows = data as PurchaseRequestItem[];
  return {
    incoming: rows.filter((r) => r.seller_id === userId),
    outgoing: rows.filter((r) => r.buyer_id === userId),
  };
}

export async function updatePurchaseRequestStatus(
  requestId: string,
  status: PurchaseRequestStatus
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('purchase_requests')
    .update({ status })
    .eq('id', requestId);
  if (error) throw new Error(error.message);
}

// Chat & Messaging
export async function getOrCreateConversation(
  productId: string | null,
  sellerId: string
): Promise<string> {
  const client = requireClient();
  const { data, error } = await client.rpc('get_or_create_marketplace_conversation', {
    p_product_id: productId,
    p_seller_id: sellerId,
  });
  if (error || !data) throw new Error(error?.message ?? 'Could not open conversation.');
  return data as string;
}

function getLocalHiddenMessageIds(userId?: string): Set<string> {
  if (!userId) return new Set();
  try {
    const raw = localStorage.getItem(`uni-hidden-msgs-${userId}`);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function addLocalHiddenMessageId(userId: string, messageId: string): void {
  try {
    const set = getLocalHiddenMessageIds(userId);
    set.add(messageId);
    localStorage.setItem(`uni-hidden-msgs-${userId}`, JSON.stringify([...set].slice(-500)));
  } catch {
    // Ignore storage errors
  }
}

export async function fetchConversationsForUser(userId: string): Promise<ConversationItem[]> {
  if (!supabase) return [];
  const { data: convData, error } = await supabase
    .from('conversations')
    .select(
      '*, product:products(*), buyer:profiles!conversations_buyer_id_fkey(*), seller:profiles!conversations_seller_id_fkey(*)'
    )
    .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
    .order('updated_at', { ascending: false });

  if (error || !convData || convData.length === 0) return [];

  const convIds = convData.map((c) => c.id as string);
  const { data: msgsData } = await supabase
    .from('messages')
    .select('*')
    .in('conversation_id', convIds)
    .order('created_at', { ascending: false })
    .limit(400);

  const hiddenLocal = getLocalHiddenMessageIds(userId);
  const msgs = ((msgsData ?? []) as ChatMessageItem[]).filter(
    (m) => !hiddenLocal.has(m.id) && !(Array.isArray(m.deleted_for) && m.deleted_for.includes(userId))
  );

  const mapped = (
    convData as Array<
      ConversationItem & { buyer?: UserProfile | null; seller?: UserProfile | null }
    >
  )
    .map((c) => {
      const convMsgs = msgs
        .filter((m) => m.conversation_id === c.id)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
      const otherUser = c.buyer_id === userId ? c.seller ?? null : c.buyer ?? null;
      const unread = convMsgs.filter((m) => m.sender_id !== userId && !m.is_read).length;
      return {
        ...c,
        other_user: otherUser,
        last_message: convMsgs[0] ?? null,
        unread_count: unread,
      };
    })
    .filter((c) => c.last_message !== null)
    .sort((a, b) => {
      const aTime = a.last_message?.created_at ?? a.updated_at;
      const bTime = b.last_message?.created_at ?? b.updated_at;
      return bTime.localeCompare(aTime);
    });

  // Deduplicate contact rows defensively when pre-existing duplicate conversations share other_user.id
  const byPeer = new Map<string, ConversationItem>();
  for (const conv of mapped) {
    const peerKey = conv.other_user?.id ?? conv.id;
    const existing = byPeer.get(peerKey);
    if (!existing) {
      byPeer.set(peerKey, conv);
    } else {
      existing.unread_count += conv.unread_count;
    }
  }
  return [...byPeer.values()];
}

export async function fetchConversationById(
  conversationId: string,
  userId: string
): Promise<ConversationItem | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('conversations')
    .select(
      '*, product:products(*), buyer:profiles!conversations_buyer_id_fkey(*), seller:profiles!conversations_seller_id_fkey(*)'
    )
    .eq('id', conversationId)
    .maybeSingle();

  if (error || !data) return null;
  const row = data as ConversationItem & { buyer?: UserProfile | null; seller?: UserProfile | null };
  const otherUser = row.buyer_id === userId ? row.seller ?? null : row.buyer ?? null;
  return {
    ...row,
    other_user: otherUser,
    last_message: null,
    unread_count: 0,
  };
}

export async function fetchMessages(
  conversationId: string,
  userId?: string
): Promise<ChatMessageItem[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('messages')
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true })
    .limit(120);
  const hiddenLocal = getLocalHiddenMessageIds(userId);
  return ((data ?? []) as ChatMessageItem[]).filter(
    (m) =>
      !hiddenLocal.has(m.id) &&
      !(userId && Array.isArray(m.deleted_for) && m.deleted_for.includes(userId))
  );
}

export async function deleteMessageForMe(messageId: string, userId: string): Promise<void> {
  addLocalHiddenMessageId(userId, messageId);
  if (!supabase) return;
  await supabase.rpc('delete_message_for_me', { p_message_id: messageId }).then(
    () => undefined,
    () => undefined
  );
}

export async function deleteMessageForEveryone(messageId: string): Promise<void> {
  const client = requireClient();
  const rpcRes = await client.rpc('delete_message_for_everyone', { p_message_id: messageId });
  if (!rpcRes.error) return;

  // Fallback to direct delete when DELETE RLS policy exists but RPC isn't installed yet
  const { data, error } = await client
    .from('messages')
    .delete()
    .eq('id', messageId)
    .select('id');
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) {
    throw new Error('Could not delete for everyone yet. Please run the chat SQL update in Supabase.');
  }
}

export async function deleteMessagesBatch(
  messageIds: string[],
  userId: string,
  forEveryone: boolean
): Promise<void> {
  if (messageIds.length === 0) return;
  if (forEveryone) {
    await Promise.all(messageIds.map((id) => deleteMessageForEveryone(id)));
  } else {
    await Promise.all(messageIds.map((id) => deleteMessageForMe(id, userId)));
  }
}

export async function fetchPublicProfilesByIds(
  userIds: string[]
): Promise<Record<string, UserProfile>> {
  if (!supabase || userIds.length === 0) return {};
  const uniqueIds = [...new Set(userIds.filter(Boolean))];
  if (uniqueIds.length === 0) return {};
  const { data } = await supabase.from('profiles').select('*').in('id', uniqueIds);
  const map: Record<string, UserProfile> = {};
  for (const row of (data ?? []) as UserProfile[]) {
    map[row.id] = row;
  }
  return map;
}

export async function editMessage(
  messageId: string,
  senderId: string,
  content: string
): Promise<ChatMessageItem> {
  const client = requireClient();
  const trimmed = content.trim();
  if (!trimmed) throw new Error('Message cannot be empty.');

  const rpcRes = await client.rpc('edit_message', {
    p_message_id: messageId,
    p_content: trimmed,
  });
  if (!rpcRes.error && rpcRes.data) {
    return rpcRes.data as ChatMessageItem;
  }

  const { data, error } = await client
    .from('messages')
    .update({ content: trimmed, edited_at: new Date().toISOString() })
    .eq('id', messageId)
    .eq('sender_id', senderId)
    .select('*')
    .single();
  if (error || !data) {
    throw new Error(error?.message ?? rpcRes.error?.message ?? 'Could not edit message.');
  }
  return data as ChatMessageItem;
}

function getLocalBlockedIds(blockerId: string): string[] {
  try {
    const raw = localStorage.getItem(`uni-blocked-${blockerId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function setLocalBlockedIds(blockerId: string, ids: string[]): void {
  try {
    localStorage.setItem(`uni-blocked-${blockerId}`, JSON.stringify([...new Set(ids)]));
  } catch {
    // Ignore storage errors
  }
}

export async function fetchBlockStatus(
  otherUserId: string,
  currentUserId: string
): Promise<{ iBlockedThem: boolean; theyBlockedMe: boolean }> {
  const localBlocked = getLocalBlockedIds(currentUserId).includes(otherUserId);
  if (!supabase) {
    return { iBlockedThem: localBlocked, theyBlockedMe: false };
  }
  const { data, error } = await supabase
    .from('blocked_users')
    .select('blocker_id, blocked_id')
    .or(
      `and(blocker_id.eq.${currentUserId},blocked_id.eq.${otherUserId}),and(blocker_id.eq.${otherUserId},blocked_id.eq.${currentUserId})`
    );
  if (error) {
    return { iBlockedThem: localBlocked, theyBlockedMe: false };
  }
  const rows = (data ?? []) as Array<{ blocker_id: string; blocked_id: string }>;
  return {
    iBlockedThem: rows.some((r) => r.blocker_id === currentUserId) || localBlocked,
    theyBlockedMe: rows.some((r) => r.blocker_id === otherUserId),
  };
}

export async function blockUser(blockerId: string, blockedId: string): Promise<void> {
  const currentLocal = getLocalBlockedIds(blockerId);
  setLocalBlockedIds(blockerId, [...currentLocal, blockedId]);
  if (!supabase) return;
  const { error } = await supabase
    .from('blocked_users')
    .upsert({ blocker_id: blockerId, blocked_id: blockedId }, { onConflict: 'blocker_id,blocked_id' });
  if (error && error.code !== '42P01') {
    throw new Error(error.message);
  }
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<void> {
  const nextLocal = getLocalBlockedIds(blockerId).filter((id) => id !== blockedId);
  setLocalBlockedIds(blockerId, nextLocal);
  if (!supabase) return;
  const { error } = await supabase
    .from('blocked_users')
    .delete()
    .eq('blocker_id', blockerId)
    .eq('blocked_id', blockedId);
  if (error && error.code !== '42P01') {
    throw new Error(error.message);
  }
}

export async function sendMessage(
  conversationId: string,
  senderId: string,
  content: string
): Promise<ChatMessageItem> {
  const client = requireClient();
  const { data, error } = await client
    .from('messages')
    .insert({
      conversation_id: conversationId,
      sender_id: senderId,
      content: content.trim(),
    })
    .select('*')
    .single();
  if (error || !data) throw new Error(error?.message ?? 'Could not send message.');

  await client
    .from('conversations')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', conversationId);

  return data as ChatMessageItem;
}

export async function markConversationMessagesRead(conversationId: string, userId: string) {
  if (!supabase) return;
  await Promise.all([
    supabase
      .from('messages')
      .update({ is_read: true })
      .eq('conversation_id', conversationId)
      .neq('sender_id', userId)
      .eq('is_read', false),
    supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false)
      .eq('link', `/messages?conv=${conversationId}`),
  ]);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('uni-notifications-updated'));
  }
}

// Notifications & Reports
export async function fetchNotifications(userId: string): Promise<NotificationItem[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('notifications')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(30);
  return (data ?? []) as NotificationItem[];
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('notifications').update({ is_read: true }).eq('id', notificationId);
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  if (!supabase) return;
  await supabase
    .from('notifications')
    .update({ is_read: true })
    .eq('user_id', userId)
    .eq('is_read', false);
}

export async function deleteNotification(notificationId: string): Promise<void> {
  if (!supabase) return;
  await supabase.from('notifications').delete().eq('id', notificationId);
}

export async function submitReport(payload: {
  reporterId: string;
  reportedUserId?: string | null;
  productId?: string | null;
  reason: string;
  description?: string;
}): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('reports').insert({
    reporter_id: payload.reporterId,
    reported_user_id: payload.reportedUserId ?? null,
    product_id: payload.productId ?? null,
    reason: payload.reason.trim(),
    description: payload.description?.trim() || null,
    status: 'pending',
  });
  if (error) throw new Error(error.message);
}
