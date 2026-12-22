import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AdminBadge } from '@/components/common/AdminBadge';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { TranslatedText } from '@/components/common/TranslatedText';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchPurchaseRequestsForUser,
  updatePurchaseRequestStatus,
} from '@/services/marketplaceService';
import type { PurchaseRequestItem } from '@/types';

export function RequestsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [incoming, setIncoming] = useState<PurchaseRequestItem[]>([]);
  const [outgoing, setOutgoing] = useState<PurchaseRequestItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const data = await fetchPurchaseRequestsForUser(user.id);
    setIncoming(data.incoming);
    setOutgoing(data.outgoing);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const renderRow = (req: PurchaseRequestItem, isSeller: boolean) => (
    <div key={req.id} className="uni-card flex flex-wrap items-center justify-between gap-4 p-4">
      <div className="space-y-1 text-xs">
        <Link to={`/products/${req.product_id}`} className="text-sm font-extrabold hover:text-teal-600">
          <TranslatedText text={req.product?.title} fallback="Product" />
        </Link>
        <p className="font-bold text-teal-600">
          Offer: {Number(req.offered_price).toLocaleString()} {t('market.currency')} · Status:{' '}
          <span className="uppercase">{req.status}</span>
        </p>
        <p className="flex flex-wrap items-center gap-1.5 text-slate-500">
          <span>
            {isSeller ? `Buyer: ${req.buyer?.full_name ?? 'Student'}` : `Seller: ${req.seller?.full_name ?? 'Seller'}`}
          </span>
          <AdminBadge email={isSeller ? req.buyer?.email : req.seller?.email} />
          {req.meeting_location ? <span>· Spot: {req.meeting_location}</span> : null}
        </p>
        {req.message && <p className="italic text-slate-600 dark:text-slate-300">"{req.message}"</p>}
      </div>

      <div className="flex flex-wrap gap-2">
        {isSeller && req.status === 'pending' && (
          <>
            <button
              type="button"
              onClick={() => void updatePurchaseRequestStatus(req.id, 'accepted').then(load)}
              className="uni-btn-primary px-3 py-1.5 text-xs"
            >
              {t('market.accept')}
            </button>
            <button
              type="button"
              onClick={() => void updatePurchaseRequestStatus(req.id, 'declined').then(load)}
              className="uni-btn-secondary px-3 py-1.5 text-xs text-rose-600"
            >
              {t('market.decline')}
            </button>
          </>
        )}
        {isSeller && req.status === 'accepted' && (
          <button
            type="button"
            onClick={() => void updatePurchaseRequestStatus(req.id, 'completed').then(load)}
            className="uni-btn-primary px-3 py-1.5 text-xs"
          >
            {t('market.complete')}
          </button>
        )}
        {!isSeller && req.status === 'pending' && (
          <button
            type="button"
            onClick={() => void updatePurchaseRequestStatus(req.id, 'cancelled').then(load)}
            className="uni-btn-secondary px-3 py-1.5 text-xs"
          >
            {t('market.cancel')}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <PageBackHeader title={t('nav.requests')} backTo="/" />
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
        </div>
      ) : (
        <div className="space-y-6">
          <section className="space-y-3">
            <h2 className="text-base font-extrabold">Incoming Buyer Offers</h2>
            {incoming.length === 0 ? (
              <p className="uni-card p-6 text-xs text-slate-500">No incoming purchase offers yet.</p>
            ) : (
              incoming.map((r) => renderRow(r, true))
            )}
          </section>
          <section className="space-y-3">
            <h2 className="text-base font-extrabold">My Sent Offers</h2>
            {outgoing.length === 0 ? (
              <p className="uni-card p-6 text-xs text-slate-500">You have not sent any purchase offers yet.</p>
            ) : (
              outgoing.map((r) => renderRow(r, false))
            )}
          </section>
        </div>
      )}
    </div>
  );
}
