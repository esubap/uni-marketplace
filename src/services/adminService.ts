import { supabase } from '@/services/supabase';
import type {
  AccountStatus,
  AdminLogItem,
  AnnouncementItem,
  CategoryItem,
  ProductStatus,
  PurchaseRequestItem,
  PurchaseRequestStatus,
  ReportItem,
  ReportStatus,
  UserProfile,
  UserRole,
} from '@/types';
import { sortCategoriesWithOtherLast } from '@/utils/category';
import { isSuperAdminEmail } from '@/utils/profile';

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase is not configured in uni-marketplace/.env yet.');
  }
  return supabase;
}

export async function adminFetchAllUsers(): Promise<UserProfile[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });
  return (data ?? []) as UserProfile[];
}

async function assertCanManageTargetUser(
  targetUserId: string,
  nextRole?: UserRole
): Promise<void> {
  const client = requireClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) throw new Error('Please sign in first.');

  const { data: rows } = await client
    .from('profiles')
    .select('id, email, role')
    .in('id', [user.id, targetUserId]);

  const actor = (rows ?? []).find((r) => r.id === user.id);
  const target = (rows ?? []).find((r) => r.id === targetUserId);
  const actorIsSuperAdmin = isSuperAdminEmail(actor?.email ?? user.email);

  if (actor?.role !== 'admin') {
    throw new Error('Only administrators can manage user accounts.');
  }
  if (isSuperAdminEmail(target?.email)) {
    throw new Error('The Super Admin account is protected and cannot be modified or deleted.');
  }
  if (!actorIsSuperAdmin) {
    if (target?.role === 'admin') {
      throw new Error('Only the Super Admin can modify or remove another Admin account.');
    }
    if (nextRole === 'admin') {
      throw new Error('Only the Super Admin can promote an account to Admin.');
    }
  }
}

export async function adminUpdateUserRoleStatus(
  targetUserId: string,
  role: UserRole,
  status: AccountStatus
): Promise<void> {
  const client = requireClient();
  await assertCanManageTargetUser(targetUserId, role);
  const { error } = await client.rpc('admin_update_user', {
    p_target_id: targetUserId,
    p_role: role,
    p_status: status,
  });
  if (error) throw new Error(error.message);
}

export async function adminUpdateProductStatus(
  productId: string,
  status: ProductStatus,
  actorId?: string
): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('products').update({ status }).eq('id', productId);
  if (error) throw new Error(error.message);
  if (actorId) {
    await client.from('admin_logs').insert({
      actor_id: actorId,
      action: 'ADMIN_PRODUCT_STATUS',
      description: `Changed listing ${productId} status to ${status}`,
    });
  }
}

export async function adminDeleteProduct(productId: string, actorId?: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('products').delete().eq('id', productId);
  if (error) throw new Error(error.message);
  if (actorId) {
    await client.from('admin_logs').insert({
      actor_id: actorId,
      action: 'ADMIN_DELETE_PRODUCT',
      description: `Permanently removed listing ${productId}`,
    });
  }
}

export async function adminFetchReports(): Promise<ReportItem[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('reports')
    .select('*, reporter:profiles!reports_reporter_id_fkey(*), product:products(*)')
    .order('created_at', { ascending: false });
  return (data ?? []) as ReportItem[];
}

export async function adminUpdateReportStatus(
  reportId: string,
  status: ReportStatus,
  adminNotes: string,
  reviewerId: string
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('reports')
    .update({
      status,
      admin_notes: adminNotes.trim() || null,
      reviewed_by: reviewerId,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', reportId);
  if (error) throw new Error(error.message);
}

export async function adminFetchAnnouncements(): Promise<AnnouncementItem[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('announcements')
    .select('*')
    .order('created_at', { ascending: false });
  return (data ?? []) as AnnouncementItem[];
}

export async function adminCreateAnnouncement(
  title: string,
  body: string,
  actorId: string
): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('announcements').insert({
    title: title.trim(),
    body: body.trim(),
    is_active: true,
    created_by: actorId,
  });
  if (error) throw new Error(error.message);
}

export async function adminToggleAnnouncement(id: string, isActive: boolean): Promise<void> {
  const client = requireClient();
  await client.from('announcements').update({ is_active: isActive }).eq('id', id);
}

export async function adminDeleteAnnouncement(id: string): Promise<void> {
  const client = requireClient();
  await client.from('announcements').delete().eq('id', id);
}

export async function adminUpdateSiteSettings(
  updates: Array<{ key: string; value: string }>,
  actorId?: string
): Promise<void> {
  const client = requireClient();
  for (const item of updates) {
    const { error } = await client
      .from('site_settings')
      .upsert({ key: item.key, value: item.value, updated_at: new Date().toISOString() });
    if (error) throw new Error(error.message);
  }
  if (actorId) {
    await client.from('admin_logs').insert({
      actor_id: actorId,
      action: 'ADMIN_SETTINGS_UPDATE',
      description: 'Updated marketplace contact and site settings',
    });
  }
}

export async function adminDeleteUser(targetUserId: string): Promise<void> {
  const client = requireClient();
  await assertCanManageTargetUser(targetUserId);
  const { error } = await client.rpc('admin_delete_user', {
    p_target_id: targetUserId,
  });
  if (error) throw new Error(error.message);
}

export async function adminFetchAllCategories(): Promise<CategoryItem[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('categories')
    .select('*')
    .order('id', { ascending: true });
  return sortCategoriesWithOtherLast((data ?? []) as CategoryItem[]);
}

export async function adminCreateCategory(payload: {
  nameEn: string;
  nameAm?: string;
  nameOm?: string;
  slug: string;
}): Promise<void> {
  const client = requireClient();
  const cleanSlug = payload.slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '');
  const { error } = await client.from('categories').insert({
    name_en: payload.nameEn.trim(),
    name_am: payload.nameAm?.trim() || payload.nameEn.trim(),
    name_om: payload.nameOm?.trim() || payload.nameEn.trim(),
    slug: cleanSlug || `cat-${Date.now()}`,
    icon: 'tag',
    status: 'active',
  });
  if (error) throw new Error(error.message);
}

export async function adminToggleCategory(
  categoryId: number,
  status: 'active' | 'inactive'
): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('categories').update({ status }).eq('id', categoryId);
  if (error) throw new Error(error.message);
}

export async function adminFetchAllPurchaseRequests(): Promise<PurchaseRequestItem[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('purchase_requests')
    .select(
      '*, product:products(*), buyer:profiles!purchase_requests_buyer_id_fkey(*), seller:profiles!purchase_requests_seller_id_fkey(*)'
    )
    .order('created_at', { ascending: false })
    .limit(80);
  return (data ?? []) as PurchaseRequestItem[];
}

export async function adminUpdatePurchaseRequestStatus(
  requestId: string,
  status: PurchaseRequestStatus,
  actorId?: string
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('purchase_requests')
    .update({ status })
    .eq('id', requestId);
  if (error) throw new Error(error.message);
  if (actorId) {
    await client.from('admin_logs').insert({
      actor_id: actorId,
      action: 'ADMIN_REQUEST_STATUS',
      description: `Set purchase request ${requestId} status to ${status}`,
    });
  }
}

export async function adminFetchLogs(): Promise<AdminLogItem[]> {
  if (!supabase) return [];
  const { data } = await supabase
    .from('admin_logs')
    .select('*, actor:profiles!admin_logs_actor_id_fkey(*)')
    .order('created_at', { ascending: false })
    .limit(50);
  return (data ?? []) as AdminLogItem[];
}

export async function adminVerifyPasswordAndSetMaintenanceMode(
  password: string,
  enabled: boolean
): Promise<void> {
  const client = requireClient();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user?.email) {
    throw new Error('Please sign in first.');
  }
  if (!isSuperAdminEmail(user.email)) {
    throw new Error('Only the Super Admin can change Maintenance Mode.');
  }

  const { error: authErr } = await client.auth.signInWithPassword({
    email: user.email,
    password,
  });
  if (authErr) {
    throw new Error('Incorrect password. Please try again.');
  }

  const { error: upsertErr } = await client
    .from('site_settings')
    .upsert(
      {
        key: 'maintenance_mode',
        value: enabled ? 'true' : 'false',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'key' }
    );
  if (upsertErr) throw new Error(upsertErr.message);

  await client.from('admin_logs').insert({
    actor_id: user.id,
    action: enabled ? 'MAINTENANCE_MODE_ON' : 'MAINTENANCE_MODE_OFF',
    description: enabled
      ? 'Enabled Maintenance Mode (website temporarily locked for updates)'
      : 'Disabled Maintenance Mode (website reopened live)',
  });

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('uni-site-settings-updated'));
  }
}
