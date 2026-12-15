import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  BookOpen,
  ClipboardList,
  Heart,
  HelpCircle,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  Package,
  PlusCircle,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  User,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AdminSocialLinks } from '@/components/common/AdminSocialLinks';
import { ProductCard } from '@/components/common/ProductCard';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchActiveAnnouncements,
  fetchCategories,
  fetchFavoriteProductIds,
  fetchProducts,
  toggleFavorite,
} from '@/services/marketplaceService';
import type { AnnouncementItem, CategoryItem, ProductItem } from '@/types';

export function HomePage() {
  const { t, i18n } = useTranslation();
  const { user, profile } = useAuth();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [favIds, setFavIds] = useState<string[]>([]);

  const isStaff = Boolean(profile && ['admin', 'moderator'].includes(profile.role));

  useEffect(() => {
    void Promise.all([
      fetchCategories(),
      fetchActiveAnnouncements(),
    ]).then(([cats, anns]) => {
      setCategories(cats);
      setAnnouncements(anns);
    });
  }, []);

  useEffect(() => {
    if (!user) {
      setProducts([]);
      setFavIds([]);
      return;
    }
    void Promise.all([
      fetchProducts({ limit: 8 }),
      fetchFavoriteProductIds(user.id),
    ]).then(([prods, favs]) => {
      setProducts(prods);
      setFavIds(favs);
    });
  }, [user]);

  const handleSearch = (e: FormEvent) => {
    e.preventDefault();
    navigate(`/products?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const handleToggleFav = async (productId: string) => {
    if (!user) {
      navigate('/auth?mode=login');
      return;
    }
    const saved = favIds.includes(productId);
    setFavIds((prev) => (saved ? prev.filter((id) => id !== productId) : [...prev, productId]));
    await toggleFavorite(user.id, productId, saved);
  };

  const quickMenu = [
    { to: '/products', label: t('nav.browse'), icon: ShoppingBag, color: 'from-teal-600 to-cyan-600' },
    { to: '/sell', label: t('nav.sell'), icon: PlusCircle, color: 'from-emerald-600 to-teal-600' },
    { to: '/dashboard', label: t('nav.dashboard'), icon: LayoutDashboard, color: 'from-blue-600 to-indigo-600' },
    { to: '/my-products', label: t('nav.myProducts'), icon: Package, color: 'from-sky-600 to-blue-600' },
    { to: '/messages', label: t('nav.messages'), icon: MessageSquare, color: 'from-violet-600 to-purple-600' },
    { to: '/requests', label: t('nav.requests'), icon: ClipboardList, color: 'from-amber-500 to-orange-600' },
    { to: '/favorites', label: t('nav.favorites'), icon: Heart, color: 'from-rose-500 to-pink-600' },
    { to: '/profile', label: t('nav.profile'), icon: User, color: 'from-cyan-600 to-blue-600' },
    { to: '/settings', label: t('nav.settings'), icon: Settings, color: 'from-slate-600 to-slate-800' },
    { to: '/how-it-works', label: t('nav.howItWorks'), icon: HelpCircle, color: 'from-indigo-500 to-blue-600' },
    { to: '/safety-tips', label: t('nav.safetyTips'), icon: ShieldAlert, color: 'from-emerald-500 to-green-600' },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 lg:px-8">
      {/* Announcements */}
      {announcements.length > 0 && (
        <div className="space-y-2">
          {announcements.map((ann) => (
            <div
              key={ann.id}
              className="flex items-start gap-3 rounded-2xl border border-teal-200 bg-teal-50/80 p-4 dark:border-teal-500/30 dark:bg-teal-500/10"
            >
              <Megaphone className="mt-0.5 h-5 w-5 shrink-0 text-teal-600 dark:text-teal-400" />
              <div>
                <p className="text-sm font-extrabold text-slate-900 dark:text-white">{ann.title}</p>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{ann.body}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Hero + Front-Right Sign In / Register Box */}
      <section className="uni-card relative overflow-hidden bg-gradient-to-br from-white via-teal-50/40 to-blue-50/60 p-6 dark:from-navy-850 dark:via-navy-900 dark:to-navy-950 sm:p-8">
        <div className="grid items-center gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-7">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-100 px-3 py-1 text-xs font-extrabold text-teal-800 dark:bg-teal-500/20 dark:text-teal-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t('home.badge')}</span>
            </span>

            <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-4xl lg:text-5xl">
              {t('home.heroTitleStart')}{' '}
              <span className="bg-gradient-to-r from-teal-600 via-cyan-600 to-blue-600 bg-clip-text text-transparent dark:from-teal-300 dark:to-blue-400">
                {t('home.heroTitleHighlight')}
              </span>
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {t('home.heroDesc')}
            </p>

            <form onSubmit={handleSearch} className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('home.searchPlaceholder')}
                  className="uni-input pl-10"
                />
              </div>
              <button type="submit" className="uni-btn-primary px-6">
                <span>{t('home.searchBtn')}</span>
              </button>
            </form>
          </div>

          {/* Front-Right Action Card (Easy Sign In / Register OR Welcome Card) */}
          <div className="lg:col-span-5">
            {user ? (
              <div className="uni-surface space-y-4 p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold tracking-wide text-teal-600 dark:text-teal-400">
                      @{profile?.username || user.email?.split('@')[0] || 'member'}
                    </p>
                    <h2 className="mt-0.5 text-xl font-extrabold text-slate-900 dark:text-white">
                      {profile?.full_name || user.email}
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {profile ? `${profile.department || 'Uni Marketplace'} · ${profile.year_of_study}` : t('common.loading')}
                    </p>
                  </div>
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold uppercase text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                    {profile?.role || (user.email?.toLowerCase() === 'sesuba21@gmail.com' ? 'admin' : 'student')}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <Link to="/sell" className="uni-btn-primary text-xs">
                    <PlusCircle className="h-4 w-4" />
                    <span>{t('nav.sell')}</span>
                  </Link>
                  <Link
                    to={isStaff || user.email?.toLowerCase() === 'sesuba21@gmail.com' ? '/admin' : '/dashboard'}
                    className="uni-btn-secondary text-xs"
                  >
                    <LayoutDashboard className="h-4 w-4" />
                    <span>
                      {isStaff || user.email?.toLowerCase() === 'sesuba21@gmail.com'
                        ? t('nav.admin')
                        : t('nav.dashboard')}
                    </span>
                  </Link>
                </div>
              </div>
            ) : (
              <div className="uni-card border-teal-200 bg-white p-6 shadow-glow dark:border-teal-500/30 dark:bg-navy-850">
                <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {t('auth.studentLoginTitle')} & {t('nav.register')}
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  {t('auth.registerSub')} — verify quickly with Gmail OTP.
                </p>
                <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                  <Link to="/auth?mode=login" className="uni-btn-secondary justify-center text-xs">
                    <span>{t('nav.login')}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link to="/auth?mode=register" className="uni-btn-primary justify-center text-xs">
                    <span>{t('nav.register')}</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Simple Home Quick Menu Hub (All Menus in Home!) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
              {t('home.quickMenuTitle')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('home.quickMenuSub')}</p>
          </div>
          {isStaff && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-amber-600"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{t('nav.admin')}</span>
            </Link>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {quickMenu.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="uni-card flex items-center gap-3 p-3.5 transition-transform hover:-translate-y-0.5"
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${item.color} text-white shadow-sm`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <span className="truncate text-xs font-extrabold text-slate-900 dark:text-white sm:text-sm">
                  {item.label}
                </span>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Categories Strip */}
      {categories.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => {
              const name =
                i18n.language === 'am'
                  ? cat.name_am
                  : i18n.language === 'om'
                    ? cat.name_om
                    : cat.name_en;
              return (
                <Link
                  key={cat.id}
                  to={`/products?cat=${cat.id}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition-colors hover:border-teal-500 hover:text-teal-700 dark:border-navy-700 dark:bg-navy-850 dark:text-slate-200 dark:hover:border-teal-400"
                >
                  <BookOpen className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  <span>{name}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Latest Products */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">
            {t('home.latestTitle')}
          </h2>
          <Link to="/products" className="uni-btn-secondary px-3.5 py-2 text-xs">
            <span>{t('home.viewAll')}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {!user ? (
          <div className="uni-card p-10 text-center">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              Sign in or register to view student-uploaded marketplace listings and seller details.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <Link to="/auth?mode=login" className="uni-btn-secondary text-xs">
                <span>{t('nav.login')}</span>
              </Link>
              <Link to="/auth?mode=register" className="uni-btn-primary text-xs">
                <span>{t('nav.register')}</span>
              </Link>
            </div>
          </div>
        ) : products.length === 0 ? (
          <div className="uni-card p-10 text-center">
            <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
              {t('home.noListings')}
            </p>
            <Link to="/sell" className="uni-btn-primary mt-4 text-xs">
              <PlusCircle className="h-4 w-4" />
              <span>{t('nav.sell')}</span>
            </Link>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                isFavorite={favIds.includes(product.id)}
                onToggleFavorite={(pid) => void handleToggleFav(pid)}
              />
            ))}
          </div>
        )}
      </section>

      {/* Contact Admin Directly Before Login (Social Media Buttons) */}
      <section className="uni-card space-y-4 p-6">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
            {t('home.contactAdminTitle')}
          </h2>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
            {t('home.contactAdminSub')}
          </p>
        </div>
        <AdminSocialLinks />
      </section>
    </div>
  );
}
