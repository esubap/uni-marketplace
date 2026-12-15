import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { ProductCard } from '@/components/common/ProductCard';
import { useAuth } from '@/contexts/AuthContext';
import { fetchFavoriteProducts, toggleFavorite } from '@/services/marketplaceService';
import type { ProductItem } from '@/types';

export function FavoritesPage() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [items, setItems] = useState<ProductItem[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const list = await fetchFavoriteProducts(user.id);
    setItems(list);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageBackHeader title={t('nav.favorites')} backTo="/dashboard" />
      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
        </div>
      ) : items.length === 0 ? (
        <div className="uni-card p-10 text-center text-sm text-slate-500">{t('market.empty')}</div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((p) => (
            <ProductCard
              key={p.id}
              product={p}
              isFavorite
              onToggleFavorite={(pid) =>
                user ? void toggleFavorite(user.id, pid, true).then(load) : undefined
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
