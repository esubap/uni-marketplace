import { ArrowRight, Eye, Heart, MapPin, Tag } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AdminBadge } from '@/components/common/AdminBadge';
import type { ProductItem } from '@/types';
import { getLocalizedCategoryName } from '@/utils/category';
import { translateCondition, useAutoTranslate } from '@/utils/translateText';

interface ProductCardProps {
  product: ProductItem;
  isFavorite?: boolean;
  onToggleFavorite?: (productId: string) => void;
}

export function ProductCard({ product, isFavorite = false, onToggleFavorite }: ProductCardProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const catName = getLocalizedCategoryName(product.category, lang);

  const translatedTitle = useAutoTranslate(product.title, lang);
  const translatedDescription = useAutoTranslate(product.description, lang);
  const translatedLocation = useAutoTranslate(product.location, lang);
  const conditionLabel = translateCondition(product.condition, t);

  const coverUrl = product.image_urls?.[0];

  return (
    <div className="uni-card flex flex-col overflow-hidden">
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-navy-800">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={product.title}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-slate-400">
            <Tag className="h-8 w-8" />
            <span className="text-xs font-semibold">Uni Marketplace</span>
          </div>
        )}
        <span className="absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[10px] font-extrabold text-slate-800 shadow-sm dark:bg-navy-900/90 dark:text-slate-100">
          {conditionLabel}
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="space-y-1.5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="line-clamp-1 text-sm font-extrabold text-slate-900 dark:text-white">
              {translatedTitle}
            </h3>
            {onToggleFavorite && (
              <button
                type="button"
                onClick={() => onToggleFavorite(product.id)}
                aria-label="Toggle favorite"
                className="shrink-0 rounded-lg p-1 text-slate-400 transition-colors hover:text-rose-500"
              >
                <Heart className={`h-4 w-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
              </button>
            )}
          </div>

          <p className="text-lg font-extrabold text-teal-600 dark:text-teal-400">
            {Number(product.price).toLocaleString()} {t('market.currency')}
          </p>

          <p className="line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
            {translatedDescription}
          </p>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-[11px] text-slate-500 dark:border-navy-800 dark:text-slate-400">
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <MapPin className="h-3 w-3 shrink-0 text-teal-600" />
              <span className="truncate">
                {translatedLocation ||
                  (product.seller?.username ? `@${product.seller.username}` : t('market.campusMeetup'))}
              </span>
              <AdminBadge email={product.seller?.email} />
            </span>
            <span className="inline-flex shrink-0 items-center gap-1">
              <Eye className="h-3 w-3" />
              <span>{product.views_count}</span>
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            {catName ? (
              <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {catName}
              </p>
            ) : (
              <span />
            )}
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold ${
                product.status === 'sold'
                  ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  product.status === 'sold' ? 'bg-rose-500' : 'bg-emerald-500'
                }`}
              />
              <span>
                {product.status === 'sold' ? t('market.statusSold') : t('market.statusAvailable')}
              </span>
            </span>
          </div>

          <Link
            to={`/products/${product.id}`}
            className="uni-btn-primary w-full justify-center py-2 text-xs"
          >
            <span>{t('market.viewDetails')}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
