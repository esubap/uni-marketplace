import { useEffect, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { ProductCard } from '@/components/common/ProductCard';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  fetchCategories,
  fetchFavoriteProductIds,
  fetchProducts,
  toggleFavorite,
} from '@/services/marketplaceService';
import type { CategoryItem, ProductItem } from '@/types';
import { getLocalizedCategoryName } from '@/utils/category';
import { translateCondition } from '@/utils/translateText';

export function ProductsPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [categoryId, setCategoryId] = useState<number>(Number(searchParams.get('cat') ?? '0'));
  const [condition, setCondition] = useState('');
  const [sort, setSort] = useState<'newest' | 'price_low' | 'price_high'>('newest');

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [favIds, setFavIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetchCategories().then(setCategories);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void fetchProducts({
      search,
      categoryId,
      condition,
      sort,
    })
      .then((list) => {
        if (active) setProducts(list);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [categoryId, condition, search, sort]);

  useEffect(() => {
    if (!user) {
      setFavIds([]);
      return;
    }
    void fetchFavoriteProductIds(user.id).then(setFavIds);
  }, [user]);

  const handleToggleFav = async (productId: string) => {
    if (!user) {
      const nextUrl = encodeURIComponent('/products');
      showToast(t('auth.signInRequiredFavorite'), {
        variant: 'warning',
        durationMs: 4500,
        actions: [
          { label: t('nav.login'), to: `/auth?mode=login&reason=favorite&next=${nextUrl}` },
          {
            label: t('nav.register'),
            to: `/auth?mode=register&reason=favorite&next=${nextUrl}`,
            primary: true,
          },
        ],
      });
      return;
    }
    const saved = favIds.includes(productId);
    setFavIds((prev) => (saved ? prev.filter((id) => id !== productId) : [...prev, productId]));
    await toggleFavorite(user.id, productId, saved);
    showToast(saved ? t('market.removedFavorite') : t('market.addedFavorite'), {
      variant: saved ? 'info' : 'success',
      durationMs: 2500,
    });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageBackHeader title={t('nav.browse')} subtitle={t('app.tagline')} backTo="/" />

      {/* Filters Bar */}
      <div className="uni-card space-y-2.5 p-3 sm:p-4 lg:grid lg:grid-cols-5 lg:gap-3 lg:space-y-0">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('home.searchPlaceholder')}
            className="uni-input pl-10"
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5 lg:col-span-3">
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(Number(e.target.value))}
            className="uni-input min-w-0 truncate px-2 py-2 text-[11px] sm:px-3 sm:text-xs"
          >
            <option value={0}>{t('market.allCategories')}</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {getLocalizedCategoryName(cat, i18n.language)}
              </option>
            ))}
          </select>

          <select
            value={condition}
            onChange={(e) => setCondition(e.target.value)}
            className="uni-input min-w-0 truncate px-2 py-2 text-[11px] sm:px-3 sm:text-xs"
          >
            <option value="">{t('market.allConditions')}</option>
            <option value="Brand New">{translateCondition('Brand New', t)}</option>
            <option value="Like New">{translateCondition('Like New', t)}</option>
            <option value="Used">{translateCondition('Used', t)}</option>
            <option value="Needs Repair">{translateCondition('Needs Repair', t)}</option>
          </select>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as 'newest' | 'price_low' | 'price_high')}
            className="uni-input min-w-0 truncate px-2 py-2 text-[11px] sm:px-3 sm:text-xs"
          >
            <option value="newest">{t('market.sortNewest')}</option>
            <option value="price_low">{t('market.sortPriceLow')}</option>
            <option value="price_high">{t('market.sortPriceHigh')}</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
        </div>
      ) : products.length === 0 ? (
        <div className="uni-card p-10 text-center text-sm text-slate-500">
          {t('market.empty')}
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
    </div>
  );
}
