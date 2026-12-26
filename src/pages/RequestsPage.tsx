import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AdminBadge } from '@/components/common/AdminBadge';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { TranslatedText } from '@/components/common/TranslatedText';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  fetchPurchaseRequestsForUser,
  updatePurchaseRequestStatus,
} from '@/services/marketplaceService';
import type { PurchaseRequestItem } from '@/types';

export function RequestsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [incoming, setIncoming] = useState<PurchaseRequestItem[]>([]);
  const [outgoing, setOutgoing] = useState<PurchaseRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const data = await fetchPurchaseRequestsForUser(user.id);
    setIncoming(data.incoming);
    setOutgoing(data.outgoing);
    setLoading(false);
  }, [user]);

  const handleStatusChange = async (
    requestId: string,
    status: 'accepted' | 'declined' | 'completed' | 'cancelled'
  ) => {
    setBusyId(requestId);
    try {
      await updatePurchaseRequestStatus(requestId, status);
      await load();
      const statusToast =
        status === 'accepted'
          ? 'Purchase request accepted! Buyer notified.'
          : status === 'declined'
            ? 'Purchase request declined. Buyer notified.'
            : status === 'completed'
              ? 'Purchase marked as completed!'
              : 'Purchase request cancelled.';
      showToast(statusToast, {
        variant: status === 'declined' || status === 'cancelled' ? 'info' : 'success',
        durationMs: 3400,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.errorGeneric'), {
        variant: 'error',
        durationMs: 4000,
      });
    } finally {
      setBusyId(null);
    }
  };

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
              disabled={busyId === req.id}
              onClick={() => void handleStatusChange(req.id, 'accepted')}
              className="uni-btn-primary px-3 py-1.5 text-xs disabled:opacity-60"
            >
              {busyId === req.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t('market.accept')}
            </button>
            <button
              type="button"
              disabled={busyId === req.id}
              onClick={() => void handleStatusChange(req.id, 'declined')}
              className="uni-btn-secondary px-3 py-1.5 text-xs text-rose-600 disabled:opacity-60"
            >
              {t('market.decline')}
            </button>
          </>
        )}
        {isSeller && req.status === 'accepted' && (
          <button
            type="button"
            disabled={busyId === req.id}
            onClick={() => void handleStatusChange(req.id, 'completed')}
            className="uni-btn-primary px-3 py-1.5 text-xs disabled:opacity-60"
          >
            {busyId === req.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : t('market.complete')}
          </button>
        )}
        {!isSeller && req.status === 'pending' && (
          <button
            type="button"
            disabled={busyId === req.id}
            onClick={() => void handleStatusChange(req.id, 'cancelled')}
            className="uni-btn-secondary px-3 py-1.5 text-xs disabled:opacity-60"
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
