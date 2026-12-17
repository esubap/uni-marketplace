import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Edit3, Loader2, PlusCircle, Tag, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { useAuth } from '@/contexts/AuthContext';
import { deleteProduct, fetchProducts, updateProduct } from '@/services/marketplaceService';
import type { ProductItem } from '@/types';

export function MyProductsPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [items, setItems] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Single-position status toggle confirmation (Available <-> Sold)
  const [statusTarget, setStatusTarget] = useState<ProductItem | null>(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const list = await fetchProducts({ userId: user.id, includeAllStatuses: true });
    setItems(list);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    setDeleting(true);
    try {
      await deleteProduct(deleteTargetId);
      setDeleteTargetId(null);
      await load();
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!statusTarget) return;
    setUpdatingStatus(true);
    try {
      const nextStatus = statusTarget.status === 'sold' ? 'active' : 'sold';
      await updateProduct(statusTarget.id, { status: nextStatus });
      setStatusTarget(null);
      await load();
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageBackHeader title={t('nav.myProducts')} backTo="/dashboard" />

      <div className="flex justify-end">
        <Link to="/sell" className="uni-btn-primary text-xs">
          <PlusCircle className="h-4 w-4" />
          <span>{t('nav.sell')}</span>
        </Link>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
        </div>
      ) : items.length === 0 ? (
        <div className="uni-card p-10 text-center text-sm text-slate-500">
          {t('market.empty')}
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const isSold = item.status === 'sold';
            return (
              <div
                key={item.id}
                className="uni-card flex flex-wrap items-center justify-between gap-4 p-4"
              >
                <div className="flex items-center gap-3">
                  {item.image_urls[0] && (
                    <img
                      src={item.image_urls[0]}
                      alt={item.title}
                      className="h-16 w-16 rounded-xl object-cover"
                    />
                  )}
                  <div>
                    <Link to={`/products/${item.id}`} className="text-sm font-extrabold hover:text-teal-600">
                      {item.title}
                    </Link>
                    <p className="mt-0.5 text-xs font-bold text-teal-600 dark:text-teal-400">
                      {Number(item.price).toLocaleString()} {t('market.currency')}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* Single interchanging status button: Available (green) <-> Sold (red) */}
                  <button
                    type="button"
                    onClick={() => setStatusTarget(item)}
                    title={isSold ? t('market.markAvailableConfirmTitle') : t('market.markSoldConfirmTitle')}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-extrabold transition-colors ${
                      isSold
                        ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                    }`}
                  >
                    {isSold ? <Tag className="h-3.5 w-3.5" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                    <span>{isSold ? t('market.statusSold') : t('market.statusAvailable')}</span>
                  </button>

                  <Link to={`/edit-product/${item.id}`} className="uni-btn-secondary px-3 py-1.5 text-xs">
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>Edit</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeleteTargetId(item.id)}
                    className="inline-flex items-center gap-1 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{t('market.deleteItemBtn')}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Yes/No Confirmation for Available <-> Sold */}
      <ConfirmModal
        open={Boolean(statusTarget)}
        title={
          statusTarget?.status === 'sold'
            ? t('market.markAvailableConfirmTitle')
            : t('market.markSoldConfirmTitle')
        }
        message={
          statusTarget?.status === 'sold'
            ? t('market.markAvailableConfirmDesc')
            : t('market.markSoldConfirmDesc')
        }
        confirmLabel={t('common.yes')}
        cancelLabel={t('common.no')}
        variant={statusTarget?.status === 'sold' ? 'primary' : 'danger'}
        busy={updatingStatus}
        onConfirm={() => void handleConfirmStatusChange()}
        onCancel={() => setStatusTarget(null)}
      />

      {/* Yes/No Confirmation for Delete Item */}
      <ConfirmModal
        open={Boolean(deleteTargetId)}
        title={t('market.deleteConfirmTitle')}
        message={t('market.deleteConfirmDesc')}
        confirmLabel={t('common.yes')}
        cancelLabel={t('common.no')}
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTargetId(null)}
      />
    </div>
  );
}
