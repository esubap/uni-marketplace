import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Ban,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eye,
  EyeOff,
  FolderTree,
  Loader2,
  Megaphone,
  MessageSquare,
  Package,
  PlusCircle,
  Power,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AdminBadge } from '@/components/common/AdminBadge';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { PasswordInput } from '@/components/common/PasswordInput';
import { useAuth } from '@/contexts/AuthContext';
import {
  adminCreateAnnouncement,
  adminCreateCategory,
  adminDeleteAnnouncement,
  adminDeleteProduct,
  adminDeleteUser,
  adminFetchAllCategories,
  adminFetchAllPurchaseRequests,
  adminFetchAllUsers,
  adminFetchAnnouncements,
  adminFetchLogs,
  adminFetchReports,
  adminToggleAnnouncement,
  adminToggleCategory,
  adminUpdateProductStatus,
  adminUpdatePurchaseRequestStatus,
  adminUpdateReportStatus,
  adminUpdateUserRoleStatus,
  adminVerifyPasswordAndSetMaintenanceMode,
} from '@/services/adminService';
import { fetchProducts, fetchSiteSettings } from '@/services/marketplaceService';
import type {
  AccountStatus,
  AdminLogItem,
  AnnouncementItem,
  CategoryItem,
  ProductItem,
  ProductStatus,
  PurchaseRequestItem,
  ReportItem,
  UserProfile,
  UserRole,
} from '@/types';
import { getLocalizedCategoryName } from '@/utils/category';
import { cn } from '@/utils/cn';
import { isSuperAdminEmail } from '@/utils/profile';

type Tab =
  | 'overview'
  | 'users'
  | 'products'
  | 'categories'
  | 'requests'
  | 'reports'
  | 'announcements'
  | 'logs';

export function AdminPage() {
  const { t, i18n } = useTranslation();
  const { user, profile } = useAuth();
  const isAdmin = profile?.role === 'admin';
  const isSuperAdmin = isSuperAdminEmail(profile?.email ?? user?.email);

  const [tab, setTab] = useState<Tab>('overview');
  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [requests, setRequests] = useState<PurchaseRequestItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [logs, setLogs] = useState<AdminLogItem[]>([]);

  const [userSearch, setUserSearch] = useState('');
  const [prodSearch, setProdSearch] = useState('');
  const [prodStatusFilter, setProdStatusFilter] = useState<string>('all');

  const [catName, setCatName] = useState('');

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintStep, setMaintStep] = useState<'idle' | 'confirm' | 'password'>('idle');
  const [maintNextValue, setMaintNextValue] = useState(false);
  const [maintPassword, setMaintPassword] = useState('');
  const [maintPasswordErr, setMaintPasswordErr] = useState<string | null>(null);
  const [maintBusy, setMaintBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [u, p, c, reqs, r, a, l, settings] = await Promise.all([
        adminFetchAllUsers(),
        fetchProducts({ includeAllStatuses: true, limit: 150 }),
        adminFetchAllCategories(),
        adminFetchAllPurchaseRequests(),
        adminFetchReports(),
        adminFetchAnnouncements(),
        adminFetchLogs(),
        fetchSiteSettings(),
      ]);
      setUsers(u);
      setProducts(p);
      setCategories(c);
      setRequests(reqs);
      setReports(r);
      setAnnouncements(a);
      setLogs(l);
      setMaintenanceMode(settings.maintenance_mode === 'true');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.full_name.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.phone.toLowerCase().includes(q) ||
      u.department.toLowerCase().includes(q)
    );
  });

  const filteredProducts = products.filter((p) => {
    if (prodStatusFilter !== 'all' && p.status !== prodStatusFilter) return false;
    const q = prodSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      p.title.toLowerCase().includes(q) ||
      p.location.toLowerCase().includes(q) ||
      (p.category?.name_en ?? '').toLowerCase().includes(q) ||
      (p.seller?.full_name ?? '').toLowerCase().includes(q) ||
      (p.seller?.username ?? '').toLowerCase().includes(q)
    );
  });

  const handleDeleteUser = async (target: UserProfile) => {
    const confirmed = window.confirm(
      `Permanently delete user "${target.full_name}" (@${target.username} / ${target.email}) and all their listings and chats? This cannot be undone.`
    );
    if (!confirmed) return;
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminDeleteUser(target.id);
      await loadAll();
      setFeedback(`User @${target.username} was permanently deleted.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('common.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const handleAddCategory = async (e: FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setErrorMsg(null);
    setFeedback(null);
    setBusy(true);
    try {
      await adminCreateCategory({
        nameEn: catName,
        slug: catName,
      });
      setCatName('');
      await loadAll();
      setFeedback(t('admin.categories.created'));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('common.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const handlePublishAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !annTitle.trim() || !annBody.trim()) return;
    setBusy(true);
    try {
      await adminCreateAnnouncement(annTitle, annBody, user.id);
      setAnnTitle('');
      setAnnBody('');
      await loadAll();
      setFeedback('Announcement published.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : t('common.errorGeneric'));
    } finally {
      setBusy(false);
    }
  };

  const handleStartMaintenanceToggle = (nextEnabled: boolean) => {
    setMaintNextValue(nextEnabled);
    setMaintPassword('');
    setMaintPasswordErr(null);
    setMaintStep('confirm');
  };

  const handleSubmitMaintenancePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!maintPassword) return;
    setMaintBusy(true);
    setMaintPasswordErr(null);
    try {
      await adminVerifyPasswordAndSetMaintenanceMode(maintPassword, maintNextValue);
      setMaintenanceMode(maintNextValue);
      setMaintStep('idle');
      setMaintPassword('');
      setFeedback(
        maintNextValue
          ? 'Maintenance Mode is now ON. Public users see the maintenance page while you can still access everything.'
          : 'Maintenance Mode is now OFF. Uni Marketplace is live for all users.'
      );
      await loadAll();
    } catch (err) {
      // Clear password field back to blank on incorrect password
      setMaintPassword('');
      setMaintPasswordErr(
        err instanceof Error ? err.message : 'Incorrect password. Please try again.'
      );
    } finally {
      setMaintBusy(false);
    }
  };

  const tabs: Array<{ key: Tab; label: string }> = [
    { key: 'overview', label: t('admin.tabs.overview') },
    ...(isAdmin ? [{ key: 'users' as const, label: `${t('admin.tabs.users')} (${users.length})` }] : []),
    { key: 'products', label: `${t('admin.tabs.products')} (${products.length})` },
    ...(isAdmin
      ? [{ key: 'categories' as const, label: `${t('admin.tabs.categories')} (${categories.length})` }]
      : []),
    { key: 'requests', label: `${t('admin.tabs.requests')} (${requests.length})` },
    {
      key: 'reports',
      label: `${t('admin.tabs.reports')} (${reports.filter((r) => r.status === 'pending').length})`,
    },
    ...(isAdmin ? [{ key: 'announcements' as const, label: t('admin.tabs.announcements') }] : []),
    { key: 'logs', label: t('admin.tabs.logs') },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex-1">
          <PageBackHeader
            title={isAdmin ? t('admin.title') : t('admin.moderatorTitle')}
            subtitle={isAdmin ? t('admin.subtitle') : t('admin.moderatorSubtitle')}
            backTo="/"
          />
        </div>
        <Link to="/sell" className="uni-btn-primary text-xs">
          <PlusCircle className="h-4 w-4" />
          <span>{t('admin.postItem')}</span>
        </Link>
      </div>

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4" />
          <span>{feedback}</span>
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-800 dark:border-rose-500/40 dark:bg-rose-500/10 dark:text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Navigation Tabs (single scrollable strip on mobile, wrapped on desktop) */}
      <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              'shrink-0 whitespace-nowrap rounded-xl px-4 py-2 text-xs font-extrabold transition-colors',
              tab === item.key
                ? 'bg-gradient-to-r from-teal-600 to-blue-600 text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-navy-700 dark:bg-navy-850 dark:text-slate-200'
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-14">
          <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
        </div>
      ) : (
        <>
          {/* OVERVIEW */}
          {tab === 'overview' && (
            <div className="space-y-6">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <button
                  type="button"
                  onClick={() => isAdmin && setTab('users')}
                  className={cn('uni-card p-5 text-left', isAdmin ? 'hover:-translate-y-0.5' : 'cursor-default')}
                >
                  <Users className="h-6 w-6 text-teal-600" />
                  <p className="mt-3 text-2xl font-extrabold">{users.length}</p>
                  <p className="text-xs font-bold text-slate-500">Registered Users</p>
                </button>
                <button
                  type="button"
                  onClick={() => isAdmin && setTab('users')}
                  className={cn('uni-card p-5 text-left', isAdmin ? 'hover:-translate-y-0.5' : 'cursor-default')}
                >
                  <ShieldCheck className="h-6 w-6 text-emerald-600" />
                  <p className="mt-3 text-2xl font-extrabold">
                    {users.filter((u) => u.status === 'active').length}
                  </p>
                  <p className="text-xs font-bold text-slate-500">Active Accounts</p>
                </button>
                <button type="button" onClick={() => setTab('products')} className="uni-card p-5 text-left hover:-translate-y-0.5">
                  <Package className="h-6 w-6 text-blue-600" />
                  <p className="mt-3 text-2xl font-extrabold">{products.length}</p>
                  <p className="text-xs font-bold text-slate-500">Total Listings</p>
                </button>
                <button type="button" onClick={() => setTab('requests')} className="uni-card p-5 text-left hover:-translate-y-0.5">
                  <ClipboardList className="h-6 w-6 text-purple-600" />
                  <p className="mt-3 text-2xl font-extrabold">{requests.length}</p>
                  <p className="text-xs font-bold text-slate-500">Purchase Requests</p>
                </button>
                <button type="button" onClick={() => setTab('reports')} className="uni-card p-5 text-left hover:-translate-y-0.5">
                  <Megaphone className="h-6 w-6 text-amber-500" />
                  <p className="mt-3 text-2xl font-extrabold">
                    {reports.filter((r) => r.status === 'pending').length}
                  </p>
                  <p className="text-xs font-bold text-slate-500">Pending Reports</p>
                </button>
              </div>

              <div className="uni-card flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <h2 className="text-base font-extrabold">
                    {isSuperAdmin
                      ? 'Super Admin Full Control'
                      : isAdmin
                        ? 'Administrator Control'
                        : 'Moderator Workspace'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-300">
                    {isAdmin
                      ? 'Manage student and moderator accounts, approve/edit/delete listings, add item categories, review campus purchase offers, and publish announcements.'
                      : 'Review and moderate product listings, purchase requests, and user reports. Only Admins manage users, categories, and announcements.'}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {isAdmin && (
                    <>
                      <button type="button" onClick={() => setTab('users')} className="uni-btn-secondary text-xs">
                        <Users className="h-4 w-4 text-teal-600" />
                        <span>Control Users</span>
                      </button>
                      <button type="button" onClick={() => setTab('categories')} className="uni-btn-secondary text-xs">
                        <FolderTree className="h-4 w-4 text-blue-600" />
                        <span>Item Types</span>
                      </button>
                    </>
                  )}
                  <Link to="/sell" className="uni-btn-primary text-xs">
                    <PlusCircle className="h-4 w-4" />
                    <span>Add Item</span>
                  </Link>
                </div>
              </div>

              {isSuperAdmin && (
                <div
                  className={cn(
                    'uni-card flex flex-wrap items-center justify-between gap-4 border p-5',
                    maintenanceMode
                      ? 'border-amber-400/70 bg-amber-50/60 dark:border-amber-500/40 dark:bg-amber-500/10'
                      : 'border-slate-200/80 dark:border-navy-700/70'
                  )}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Wrench className="h-4 w-4 text-amber-500" />
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        Website Availability (Maintenance Mode)
                      </h3>
                      <span
                        className={cn(
                          'rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase',
                          maintenanceMode
                            ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        )}
                      >
                        {maintenanceMode ? 'Maintenance ON (Locked)' : 'Live (Public)'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {maintenanceMode
                        ? 'Public users currently see the maintenance notice. Only you (Super Admin) can access the marketplace.'
                        : 'Temporarily take Uni Marketplace offline during updates. Students see a maintenance page while you still have full access.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleStartMaintenanceToggle(!maintenanceMode)}
                    className={cn(
                      'inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition-all',
                      maintenanceMode
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-rose-600 hover:bg-rose-700'
                    )}
                  >
                    <Power className="h-4 w-4" />
                    <span>
                      {maintenanceMode ? 'Reopen Website Live' : 'Turn On Maintenance Mode'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ALL USERS (Admin Control: Super Admin > Admin > Moderator > Student) */}
          {tab === 'users' && isAdmin && (
            <div className="uni-card space-y-4 p-5">
              <div className="relative max-w-md">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by name, @username, email, phone, or department..."
                  className="uni-input pl-10"
                />
              </div>

              <div className="space-y-3">
                {filteredUsers.map((u) => {
                  const isSelf = u.id === profile?.id || u.id === user?.id;
                  const targetIsSuperAdmin = isSuperAdminEmail(u.email);
                  const targetIsAdmin = u.role === 'admin';
                  const canManageTarget =
                    !isSelf && !targetIsSuperAdmin && (isSuperAdmin || !targetIsAdmin);
                  return (
                    <div
                      key={u.id}
                      className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50 p-4 dark:border-navy-700/70 dark:bg-navy-800 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3 text-xs">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-teal-600 font-extrabold text-white">
                          {u.avatar_url ? (
                            <img src={u.avatar_url} alt={u.full_name} className="h-full w-full object-cover" />
                          ) : (
                            (u.full_name?.[0] ?? 'U').toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <p className="flex flex-wrap items-center gap-1.5 text-sm font-extrabold text-slate-900 dark:text-white">
                            <span className="truncate">{u.full_name}</span>
                            <span className="text-teal-600 dark:text-teal-400">@{u.username}</span>
                            {isSelf && <span className="text-xs text-slate-400">(You)</span>}
                            {targetIsSuperAdmin && <AdminBadge email={u.email} />}
                          </p>
                          <p className="truncate text-slate-600 dark:text-slate-300">
                            {u.email} · {u.phone || 'No phone'}
                          </p>
                          <p className="truncate text-slate-500 dark:text-slate-400">
                            {u.department || 'No department'} · {u.year_of_study}
                          </p>
                        </div>
                      </div>

                      <div
                        className={cn(
                          'grid items-center gap-1.5 sm:flex sm:flex-wrap sm:items-center',
                          isSelf ? 'grid-cols-2' : 'grid-cols-[1fr_auto_1fr]'
                        )}
                      >
                        <select
                          disabled={!canManageTarget || busy}
                          value={u.role}
                          onChange={(e) =>
                            void adminUpdateUserRoleStatus(u.id, e.target.value as UserRole, u.status)
                              .then(loadAll)
                              .then(() => setFeedback(`Updated @${u.username}'s role.`))
                              .catch((err) => setErrorMsg(err instanceof Error ? err.message : t('common.errorGeneric')))
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-900 disabled:cursor-not-allowed disabled:opacity-60 dark:border-navy-700 dark:bg-navy-900 dark:text-white sm:w-auto"
                        >
                          <option value="student">Student</option>
                          <option value="moderator">Moderator</option>
                          {(isSuperAdmin || u.role === 'admin') && (
                            <option value="admin">Admin</option>
                          )}
                        </select>

                        {!isSelf && (
                          <Link
                            to={`/messages?user=${u.id}`}
                            aria-label={`Message ${u.full_name}`}
                            title={`Message ${u.full_name}`}
                            className="inline-flex h-8 w-9 items-center justify-center rounded-lg border border-teal-500/40 bg-teal-50 text-teal-700 transition-colors hover:bg-teal-100 dark:border-teal-500/35 dark:bg-teal-500/15 dark:text-teal-300 dark:hover:bg-teal-500/25"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                          </Link>
                        )}

                        <select
                          disabled={!canManageTarget || busy}
                          value={u.status}
                          onChange={(e) =>
                            void adminUpdateUserRoleStatus(u.id, u.role, e.target.value as AccountStatus)
                              .then(loadAll)
                              .then(() => setFeedback(`Updated @${u.username}'s status.`))
                              .catch((err) => setErrorMsg(err instanceof Error ? err.message : t('common.errorGeneric')))
                          }
                          className={cn(
                            'w-full rounded-lg border px-2.5 py-1.5 text-[11px] font-bold disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto',
                            u.status === 'banned'
                              ? 'border-rose-400 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-navy-900 dark:text-rose-300'
                              : u.status === 'suspended'
                                ? 'border-amber-400 bg-amber-50 text-amber-700 dark:border-amber-500/40 dark:bg-navy-900 dark:text-amber-300'
                                : 'border-slate-300 bg-white text-slate-900 dark:border-navy-700 dark:bg-navy-900 dark:text-white'
                          )}
                        >
                          <option value="active">Active</option>
                          <option value="suspended">Suspended</option>
                          <option value="banned">Banned</option>
                        </select>

                        {canManageTarget ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDeleteUser(u)}
                            className={cn(
                              'inline-flex items-center justify-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300 sm:col-span-1',
                              isSelf ? 'col-span-2' : 'col-span-3'
                            )}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete User</span>
                          </button>
                        ) : targetIsSuperAdmin ? (
                          <span
                            className={cn(
                              'inline-flex items-center justify-center rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] font-extrabold text-amber-500 sm:col-span-1',
                              isSelf ? 'col-span-2' : 'col-span-3'
                            )}
                          >
                            Protected
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ALL LISTINGS (Approve, Hide, Edit, Delete, Post) */}
          {tab === 'products' && (
            <div className="uni-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-1 flex-wrap gap-2">
                  <div className="relative min-w-[220px] flex-1 max-w-md">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={prodSearch}
                      onChange={(e) => setProdSearch(e.target.value)}
                      placeholder="Search listings by title, category, location, or @seller..."
                      className="uni-input pl-10"
                    />
                  </div>
                  <select
                    value={prodStatusFilter}
                    onChange={(e) => setProdStatusFilter(e.target.value)}
                    className="uni-input w-auto"
                  >
                    <option value="all">All Statuses</option>
                    <option value="active">Active</option>
                    <option value="pending">Pending</option>
                    <option value="hidden">Hidden</option>
                    <option value="sold">Sold</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
                <Link to="/sell" className="uni-btn-primary text-xs">
                  <PlusCircle className="h-4 w-4" />
                  <span>Add New Listing</span>
                </Link>
              </div>

              <div className="space-y-3">
                {filteredProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-slate-50 p-4 dark:border-navy-700/70 dark:bg-navy-800 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-center gap-3 text-xs">
                      {p.image_urls[0] ? (
                        <img src={p.image_urls[0]} alt="" className="h-12 w-12 shrink-0 rounded-lg object-cover" />
                      ) : (
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-slate-200 dark:bg-navy-900">
                          <Package className="h-5 w-5 text-slate-400" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <Link to={`/products/${p.id}`} className="block truncate text-sm font-extrabold hover:text-teal-600">
                          {p.title}
                        </Link>
                        <p className="truncate text-slate-500 dark:text-slate-400">
                          @{p.seller?.username ?? p.seller?.full_name ?? 'seller'} ·{' '}
                          {getLocalizedCategoryName(p.category, i18n.language) || 'Item'} · {p.location || 'Campus'} ·{' '}
                          {Number(p.price).toLocaleString()} {t('common.etb')}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={p.status}
                        onChange={(e) =>
                          void adminUpdateProductStatus(p.id, e.target.value as ProductStatus, user?.id)
                            .then(loadAll)
                            .then(() => setFeedback(`Updated "${p.title}" status.`))
                        }
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 dark:border-navy-700 dark:bg-navy-900 dark:text-white"
                      >
                        <option value="active">Active</option>
                        <option value="pending">Pending</option>
                        <option value="hidden">Hidden</option>
                        <option value="sold">Sold</option>
                        <option value="rejected">Rejected</option>
                      </select>

                      <Link to={`/edit-product/${p.id}`} className="uni-btn-secondary px-3 py-1.5 text-xs">
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </Link>

                      <button
                        type="button"
                        onClick={() =>
                          void adminUpdateProductStatus(
                            p.id,
                            p.status === 'hidden' ? 'active' : 'hidden',
                            user?.id
                          ).then(loadAll)
                        }
                        className="uni-btn-secondary px-3 py-1.5 text-xs"
                      >
                        {p.status === 'hidden' ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                        <span>{p.status === 'hidden' ? 'Show' : 'Hide'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (!window.confirm(`Delete listing "${p.title}"?`)) return;
                          void adminDeleteProduct(p.id, user?.id).then(loadAll);
                        }}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ITEM CATEGORIES / TYPES */}
          {tab === 'categories' && isAdmin && (
            <div className="space-y-4">
              <form onSubmit={handleAddCategory} className="uni-card space-y-3 p-5">
                <h2 className="text-sm font-extrabold">{t('admin.categories.addTitle')}</h2>
                <div className="flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder={t('admin.categories.namePlaceholder')}
                    className="uni-input flex-1 min-w-[220px]"
                  />
                  <button type="submit" disabled={busy} className="uni-btn-primary text-xs">
                    <PlusCircle className="h-4 w-4" />
                    <span>{t('admin.categories.addBtn')}</span>
                  </button>
                </div>
              </form>

              <div className="uni-card space-y-2 p-5">
                {categories.map((c) => (
                  <div key={c.id} className="uni-surface flex flex-wrap items-center justify-between gap-3 p-3.5 text-xs">
                    <p className="font-extrabold text-slate-900 dark:text-white">
                      {getLocalizedCategoryName(c, i18n.language)}
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        void adminToggleCategory(c.id, c.status === 'active' ? 'inactive' : 'active').then(loadAll)
                      }
                      className={cn(
                        'rounded-xl px-3 py-1.5 text-xs font-bold',
                        c.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300'
                          : 'bg-slate-200 text-slate-700 dark:bg-navy-800 dark:text-slate-300'
                      )}
                    >
                      {c.status === 'active'
                        ? t('admin.categories.activeDisable')
                        : t('admin.categories.disabledEnable')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ALL PURCHASE REQUESTS */}
          {tab === 'requests' && (
            <div className="uni-card space-y-3 p-5">
              {requests.length === 0 ? (
                <p className="text-xs text-slate-500">No purchase requests submitted yet.</p>
              ) : (
                requests.map((req) => (
                  <div key={req.id} className="uni-surface flex flex-wrap items-center justify-between gap-4 p-4 text-xs">
                    <div>
                      <p className="text-sm font-extrabold">{req.product?.title ?? 'Product'}</p>
                      <p className="text-teal-600 dark:text-teal-400 font-bold">
                        Offer: {Number(req.offered_price).toLocaleString()} ETB · Status: {req.status.toUpperCase()}
                      </p>
                      <p className="text-slate-500">
                        Buyer: @{req.buyer?.username ?? req.buyer?.full_name ?? 'buyer'} -&gt; Seller: @
                        {req.seller?.username ?? req.seller?.full_name ?? 'seller'}
                        {req.meeting_location ? ` · Spot: ${req.meeting_location}` : ''}
                      </p>
                    </div>
                    {req.status === 'pending' && (
                      <button
                        type="button"
                        onClick={() =>
                          void adminUpdatePurchaseRequestStatus(req.id, 'cancelled', user?.id).then(loadAll)
                        }
                        className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
                      >
                        Cancel Request
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* REPORTS */}
          {tab === 'reports' && (
            <div className="uni-card space-y-3 p-5">
              {reports.length === 0 ? (
                <p className="text-xs text-slate-500">No reports submitted yet.</p>
              ) : (
                reports.map((rep) => (
                  <div key={rep.id} className="uni-surface flex flex-wrap items-center justify-between gap-4 p-4 text-xs">
                    <div>
                      <p className="font-extrabold">{rep.reason}</p>
                      {rep.description && <p className="text-slate-600 dark:text-slate-300">{rep.description}</p>}
                      <p className="text-slate-500">
                        Reported by @{rep.reporter?.username ?? rep.reporter?.full_name ?? 'Student'} · Status:{' '}
                        <span className="font-bold uppercase">{rep.status}</span>
                      </p>
                    </div>
                    {user && (
                      <div className="flex flex-wrap gap-2">
                        {rep.product_id && (
                          <button
                            type="button"
                            onClick={() =>
                              void adminUpdateProductStatus(rep.product_id!, 'hidden', user.id)
                                .then(() => adminUpdateReportStatus(rep.id, 'resolved', 'Product hidden', user.id))
                                .then(loadAll)
                            }
                            className="uni-btn-secondary px-3 py-1.5 text-xs text-amber-700"
                          >
                            <EyeOff className="h-3.5 w-3.5" />
                            <span>Hide Listing</span>
                          </button>
                        )}
                        {isAdmin &&
                          rep.reported_user_id &&
                          rep.reported_user_id !== user.id &&
                          !isSuperAdminEmail(
                            users.find((u) => u.id === rep.reported_user_id)?.email
                          ) && (
                            <button
                              type="button"
                              onClick={() =>
                                void adminUpdateUserRoleStatus(rep.reported_user_id!, 'student', 'banned')
                                  .then(() => adminUpdateReportStatus(rep.id, 'resolved', 'User banned', user.id))
                                  .then(loadAll)
                                  .catch((err) =>
                                    setErrorMsg(err instanceof Error ? err.message : t('common.errorGeneric'))
                                  )
                              }
                              className="uni-btn-secondary px-3 py-1.5 text-xs text-rose-700"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              <span>Ban Seller</span>
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() =>
                            void adminUpdateReportStatus(rep.id, 'resolved', 'Resolved by admin', user.id).then(loadAll)
                          }
                          className="uni-btn-primary px-3 py-1.5 text-xs"
                        >
                          Resolve
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void adminUpdateReportStatus(rep.id, 'dismissed', 'Dismissed', user.id).then(loadAll)
                          }
                          className="uni-btn-secondary px-3 py-1.5 text-xs"
                        >
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* ANNOUNCEMENTS */}
          {tab === 'announcements' && (
            <div className="space-y-4">
              <form onSubmit={handlePublishAnnouncement} className="uni-card space-y-3 p-5">
                <h2 className="text-sm font-extrabold">Publish Marketplace Announcement</h2>
                <input
                  type="text"
                  required
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  placeholder="Announcement title..."
                  className="uni-input"
                />
                <textarea
                  rows={3}
                  required
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  placeholder="Write message for all students..."
                  className="uni-input"
                />
                <button type="submit" disabled={busy} className="uni-btn-primary text-xs">
                  Publish Announcement
                </button>
              </form>

              <div className="uni-card space-y-3 p-5">
                {announcements.map((a) => (
                  <div key={a.id} className="uni-surface flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
                    <div>
                      <p className="font-extrabold">{a.title}</p>
                      <p className="text-slate-500">{a.body}</p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => void adminToggleAnnouncement(a.id, !a.is_active).then(loadAll)}
                        className="uni-btn-secondary px-3 py-1.5 text-xs"
                      >
                        {a.is_active ? 'Hide' : 'Show'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void adminDeleteAnnouncement(a.id).then(loadAll)}
                        className="rounded-xl bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LOGS */}
          {tab === 'logs' && (
            <div className="uni-card space-y-2 p-5 text-xs">
              {logs.length === 0 ? (
                <p className="text-slate-500">No admin actions recorded yet.</p>
              ) : (
                logs.map((l) => (
                  <div key={l.id} className="uni-surface flex flex-wrap justify-between gap-2 p-3">
                    <span className="font-bold">
                      {l.action}: {l.description}
                    </span>
                    <span className="text-slate-400">{new Date(l.created_at).toLocaleString()}</span>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}

      {/* Step 1: Yes/No Confirmation Modal for Maintenance Mode */}
      <ConfirmModal
        open={maintStep === 'confirm'}
        title={
          maintNextValue
            ? 'Take Website Offline for Maintenance?'
            : 'Reopen Uni Marketplace Live?'
        }
        message={
          maintNextValue
            ? 'Are you sure you want to enable Maintenance Mode? Normal users will see a maintenance notice until you reopen the website.'
            : 'Are you sure you want to bring Uni Marketplace back online for all students and users?'
        }
        confirmLabel={t('common.yes')}
        cancelLabel={t('common.no')}
        variant={maintNextValue ? 'danger' : 'primary'}
        onCancel={() => setMaintStep('idle')}
        onConfirm={() => {
          setMaintPassword('');
          setMaintPasswordErr(null);
          setMaintStep('password');
        }}
      />

      {/* Step 2: Admin Password Verification Modal */}
      {maintStep === 'password' && (
        <div
          onClick={() => {
            if (!maintBusy) {
              setMaintStep('idle');
              setMaintPassword('');
              setMaintPasswordErr(null);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSubmitMaintenancePassword}
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
            className="uni-card w-full max-w-sm space-y-4 p-6 shadow-2xl"
          >
            <div className="space-y-1">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Confirm Admin Password
              </h3>
              <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {maintNextValue
                  ? 'Enter your admin password to lock the website for maintenance.'
                  : 'Enter your admin password to reopen Uni Marketplace live.'}
              </p>
            </div>

            {maintPasswordErr && (
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-200">
                {maintPasswordErr}
              </div>
            )}

            <PasswordInput
              required
              autoFocus
              value={maintPassword}
              error={Boolean(maintPasswordErr)}
              disabled={maintBusy}
              onChange={(e) => {
                setMaintPassword(e.target.value);
                if (maintPasswordErr) setMaintPasswordErr(null);
              }}
              placeholder={t('auth.password')}
            />

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={maintBusy}
                onClick={() => {
                  setMaintStep('idle');
                  setMaintPassword('');
                  setMaintPasswordErr(null);
                }}
                className="uni-btn-secondary justify-center text-xs"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={maintBusy || !maintPassword}
                className={cn(
                  'inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold text-white transition-all disabled:opacity-60',
                  maintNextValue
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                )}
              >
                {maintBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{maintNextValue ? 'Lock Site' : 'Go Live'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
