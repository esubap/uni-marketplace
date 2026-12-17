import { useEffect, useState } from 'react';
import {
  ClipboardList,
  Heart,
  MessageSquare,
  Package,
  PlusCircle,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchFavoriteProductIds,
  fetchProducts,
  fetchPurchaseRequestsForUser,
} from '@/services/marketplaceService';

export function DashboardPage() {
  const { t } = useTranslation();
  const { user, profile } = useAuth();

  const [myCount, setMyCount] = useState(0);
  const [favCount, setFavCount] = useState(0);
  const [reqCount, setReqCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    void Promise.all([
      fetchProducts({ userId: user.id, includeAllStatuses: true }),
      fetchFavoriteProductIds(user.id),
      fetchPurchaseRequestsForUser(user.id),
    ]).then(([mine, favs, reqs]) => {
      setMyCount(mine.length);
      setFavCount(favs.length);
      setReqCount(reqs.incoming.length + reqs.outgoing.length);
    });
  }, [user]);

  const isStaff = Boolean(profile && ['admin', 'moderator'].includes(profile.role));

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageBackHeader
        title={t('nav.dashboard')}
        subtitle={
          profile
            ? `${profile.full_name} (@${profile.username}) · ${profile.department}`
            : ''
        }
        backTo="/"
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <Link to="/my-products" className="uni-card p-5 hover:border-teal-500">
          <Package className="h-6 w-6 text-teal-600" />
          <p className="mt-3 text-2xl font-extrabold">{myCount}</p>
          <p className="text-xs font-bold text-slate-500">{t('nav.myProducts')}</p>
        </Link>
        <Link to="/requests" className="uni-card p-5 hover:border-teal-500">
          <ClipboardList className="h-6 w-6 text-amber-500" />
          <p className="mt-3 text-2xl font-extrabold">{reqCount}</p>
          <p className="text-xs font-bold text-slate-500">{t('nav.requests')}</p>
        </Link>
        <Link to="/favorites" className="uni-card p-5 hover:border-teal-500">
          <Heart className="h-6 w-6 text-rose-500" />
          <p className="mt-3 text-2xl font-extrabold">{favCount}</p>
          <p className="text-xs font-bold text-slate-500">{t('nav.favorites')}</p>
        </Link>
      </div>

      <div className="uni-card grid grid-cols-2 gap-3 p-5 sm:grid-cols-3">
        <Link to="/sell" className="uni-btn-primary text-xs">
          <PlusCircle className="h-4 w-4" />
          <span>{t('nav.sell')}</span>
        </Link>
        <Link to="/messages" className="uni-btn-secondary text-xs">
          <MessageSquare className="h-4 w-4" />
          <span>{t('nav.messages')}</span>
        </Link>
        <Link to="/profile" className="uni-btn-secondary text-xs">
          <User className="h-4 w-4" />
          <span>{t('nav.profile')}</span>
        </Link>
        <Link to="/settings" className="uni-btn-secondary text-xs">
          <Settings className="h-4 w-4" />
          <span>{t('nav.settings')}</span>
        </Link>
        {isStaff && (
          <Link to="/admin" className="uni-btn-admin col-span-2 sm:col-span-2">
            <ShieldCheck className="h-5 w-5" />
            <span>{t('nav.admin')}</span>
          </Link>
        )}
      </div>
    </div>
  );
}
