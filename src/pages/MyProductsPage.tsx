import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Edit3, Loader2, PlusCircle, Trash2 } from 'lucide-react';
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
          {items.map((item) => (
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
                  <p className="text-xs font-bold text-teal-600">
                    {Number(item.price).toLocaleString()} {t('market.currency')} ·{' '}
                    <span className="uppercase">{item.status}</span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void updateProduct(item.id, {
                      status: item.status === 'sold' ? 'active' : 'sold',
                    }).then(load)
                  }
                  className="uni-btn-secondary px-3 py-1.5 text-xs"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>{item.status === 'sold' ? t('market.markActive') : t('market.markSold')}</span>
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
          ))}
        </div>
      )}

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
