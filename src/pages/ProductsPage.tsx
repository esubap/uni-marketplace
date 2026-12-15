import { useEffect, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { ProductCard } from '@/components/common/ProductCard';
import { useAuth } from '@/contexts/AuthContext';
import {
  fetchCategories,
  fetchFavoriteProductIds,
  fetchProducts,
  toggleFavorite,
} from '@/services/marketplaceService';
import type { CategoryItem, ProductItem } from '@/types';
import { translateCondition } from '@/utils/translateText';

export function ProductsPage() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('q') ?? '');
  const [categoryId, setCategoryId] = useState<number>(Number(searchParams.get('cat') ?? '0'));
  const [condition, setCondition] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [sort, setSort] = useState<'newest' | 'price_low' | 'price_high'>('newest');

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [favIds, setFavIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void fetchCategories().then(setCategories);
  }, []);

  useEffect(() => {
    if (!user) {
      setProducts([]);
      setFavIds([]);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    void fetchProducts({
      search,
      categoryId,
      condition,
      location: locationFilter,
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
  }, [categoryId, condition, locationFilter, search, sort, user]);

  useEffect(() => {
    if (!user) {
      setFavIds([]);
      return;
    }
    void fetchFavoriteProductIds(user.id).then(setFavIds);
  }, [user]);

  const handleToggleFav = async (productId: string) => {
    if (!user) {
      navigate('/auth?mode=login');
      return;
    }
    const saved = favIds.includes(productId);
    setFavIds((prev) => (saved ? prev.filter((id) => id !== productId) : [...prev, productId]));
    await toggleFavorite(user.id, productId, saved);
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageBackHeader title={t('nav.browse')} subtitle={t('app.tagline')} backTo="/" />

      {/* Filters Bar */}
      <div className="uni-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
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

        <select
          value={categoryId}
          onChange={(e) => setCategoryId(Number(e.target.value))}
          className="uni-input"
        >
          <option value={0}>{t('market.allCategories')}</option>
          {categories.map((cat) => (
            <option key={cat.id} value={cat.id}>
              {i18n.language === 'am' ? cat.name_am : i18n.language === 'om' ? cat.name_om : cat.name_en}
            </option>
          ))}
        </select>

        <select value={condition} onChange={(e) => setCondition(e.target.value)} className="uni-input">
          <option value="">{t('market.allConditions')}</option>
          <option value="Brand New">{translateCondition('Brand New', t)}</option>
          <option value="Like New">{translateCondition('Like New', t)}</option>
          <option value="Good">{translateCondition('Good', t)}</option>
          <option value="Used">{translateCondition('Used', t)}</option>
          <option value="Needs Repair">{translateCondition('Needs Repair', t)}</option>
        </select>

        <select
          value={sort}
          onChange={(e) => setSort(e.target.value as 'newest' | 'price_low' | 'price_high')}
          className="uni-input"
        >
          <option value="newest">{t('market.sortNewest')}</option>
          <option value="price_low">{t('market.sortPriceLow')}</option>
          <option value="price_high">{t('market.sortPriceHigh')}</option>
        </select>

        <input
          type="text"
          value={locationFilter}
          onChange={(e) => setLocationFilter(e.target.value)}
          placeholder={t('market.locationFilterPlaceholder')}
          className="uni-input sm:col-span-2 lg:col-span-5"
        />
      </div>

      {!user ? (
        <div className="uni-card p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            {t('market.signInToBrowse')}
          </p>
          <div className="flex justify-center gap-2.5">
            <Link to="/auth?mode=login" className="uni-btn-secondary text-xs">
              {t('nav.login')}
            </Link>
            <Link to="/auth?mode=register" className="uni-btn-primary text-xs">
              {t('nav.register')}
            </Link>
          </div>
        </div>
      ) : loading ? (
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
