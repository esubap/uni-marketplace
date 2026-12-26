import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, ImagePlus, Loader2, Tag, Trash2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ConfirmModal } from '@/components/common/ConfirmModal';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import {
  createProduct,
  deleteProduct,
  fetchCategories,
  fetchProductById,
  updateProduct,
  uploadProductImages,
} from '@/services/marketplaceService';
import type { CategoryItem, ProductCondition, ProductStatus } from '@/types';
import { getLocalizedCategoryName } from '@/utils/category';
import { translateCondition } from '@/utils/translateText';

const CONDITIONS: ProductCondition[] = ['Brand New', 'Like New', 'Used', 'Needs Repair'];

export function SellProductPage() {
  const { id } = useParams();
  const isEditing = Boolean(id);
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [title, setTitle] = useState('');
  const [categoryId, setCategoryId] = useState(1);
  const [price, setPrice] = useState('');
  const [condition, setCondition] = useState<ProductCondition>('Brand New');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');
  const [existingUrls, setExistingUrls] = useState<string[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [itemStatus, setItemStatus] = useState<ProductStatus>('active');
  const [busy, setBusy] = useState(false);
  const [confirmStatusOpen, setConfirmStatusOpen] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    void fetchCategories().then((cats) => {
      setCategories(cats);
      if (cats[0] && !isEditing) setCategoryId(cats[0].id);
    });
  }, [isEditing]);

  useEffect(() => {
    if (!id) return;
    void fetchProductById(id).then((item) => {
      if (!item) return;
      setTitle(item.title);
      setCategoryId(item.category_id);
      setPrice(String(item.price));
      setCondition(CONDITIONS.includes(item.condition) ? item.condition : 'Used');
      setLocation(item.location);
      setDescription(item.description);
      setExistingUrls(item.image_urls ?? []);
      setItemStatus(item.status);
    });
  }, [id]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    try {
      const uploaded = files.length > 0 ? await uploadProductImages(user.id, files) : [];
      const finalImages = [...existingUrls, ...uploaded].slice(0, 4);

      if (isEditing && id) {
        await updateProduct(id, {
          category_id: categoryId,
          title,
          description,
          price: Number(price) || 0,
          condition,
          location,
          image_urls: finalImages,
        });
        showToast(t('common.saved'), { variant: 'success', durationMs: 3000 });
        navigate(`/products/${id}`);
      } else {
        const created = await createProduct({
          userId: user.id,
          categoryId,
          title,
          description,
          price: Number(price) || 0,
          condition,
          location,
          imageUrls: finalImages,
        });
        showToast('Item published!', { variant: 'success', durationMs: 3200 });
        navigate(`/products/${created.id}`);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : t('common.errorGeneric'), {
        variant: 'error',
        durationMs: 4000,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!id || !user) return;
    setDeleting(true);
    try {
      await deleteProduct(id);
      setConfirmDeleteOpen(false);
      showToast('Item deleted.', { variant: 'info', durationMs: 3000 });
      navigate('/products', { replace: true });
    } catch (err) {
      setConfirmDeleteOpen(false);
      showToast(err instanceof Error ? err.message : t('common.errorGeneric'), {
        variant: 'error',
        durationMs: 4000,
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmStatusToggle = async () => {
    if (!id || !user) return;
    setUpdatingStatus(true);
    try {
      const nextStatus: ProductStatus = itemStatus === 'sold' ? 'active' : 'sold';
      await updateProduct(id, { status: nextStatus });
      setItemStatus(nextStatus);
      setConfirmStatusOpen(false);
      showToast(nextStatus === 'sold' ? t('market.statusSold') : t('market.statusAvailable'), {
        variant: 'success',
        durationMs: 2800,
      });
    } catch (err) {
      setConfirmStatusOpen(false);
      showToast(err instanceof Error ? err.message : t('common.errorGeneric'), {
        variant: 'error',
        durationMs: 4000,
      });
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
      <PageBackHeader
        title={isEditing ? t('market.editTitle') : t('market.addTitle')}
        backTo={isEditing ? '/my-products' : '/'}
      />

      <form onSubmit={handleSubmit} className="uni-card space-y-4 p-6">

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold">{t('market.titleLabel')} *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t('market.titlePlaceholder')}
              className="uni-input"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold">{t('market.categoryLabel')} *</label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(Number(e.target.value))}
              className="uni-input"
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {getLocalizedCategoryName(cat, i18n.language)}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold">{t('market.priceLabel')} *</label>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder={t('market.pricePlaceholder')}
              className="uni-input"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold">{t('market.conditionLabel')} *</label>
            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as ProductCondition)}
              className="uni-input"
            >
              {CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {translateCondition(c, t)}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold">{t('market.locationLabel')} *</label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={t('market.locationPlaceholder')}
              className="uni-input"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold">{t('market.descLabel')} *</label>
            <textarea
              rows={4}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe specs, condition, and included accessories..."
              className="uni-input"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-bold">{t('market.photosLabel')}</label>
            {existingUrls.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {existingUrls.map((url) => (
                  <div key={url} className="relative h-20 w-24 overflow-hidden rounded-xl border">
                    <img src={url} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setExistingUrls((prev) => prev.filter((u) => u !== url))}
                      className="absolute right-1 top-1 rounded-full bg-rose-600 p-1 text-white"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-xs font-bold text-slate-600 hover:border-teal-500 dark:border-navy-700 dark:bg-navy-800 dark:text-slate-300">
              <ImagePlus className="h-5 w-5 text-teal-600" />
              <span>
                {files.length > 0
                  ? `${files.length} image(s) selected`
                  : 'Select JPG / PNG / WebP photos'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                className="hidden"
                onChange={(e) => setFiles(Array.from(e.target.files ?? []).slice(0, 4))}
              />
            </label>
          </div>
        </div>

        <button type="submit" disabled={busy || deleting || updatingStatus} className="uni-btn-primary w-full py-3">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{isEditing ? t('market.saveBtn') : t('market.publishBtn')}</span>
        </button>

        {isEditing && id && (
          <div className="grid gap-3 sm:grid-cols-2">
            {/* Single interchanging Available <-> Sold status button inside Edit Listing */}
            <button
              type="button"
              disabled={busy || deleting || updatingStatus}
              onClick={() => setConfirmStatusOpen(true)}
              className={`inline-flex w-full items-center justify-center gap-2 rounded-xl border px-5 py-3 text-sm font-extrabold transition-colors disabled:opacity-60 ${
                itemStatus === 'sold'
                  ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-300 dark:hover:bg-emerald-500/25'
              }`}
            >
              {itemStatus === 'sold' ? <Tag className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
              <span>{itemStatus === 'sold' ? t('market.statusSold') : t('market.statusAvailable')}</span>
            </button>

            <button
              type="button"
              disabled={busy || deleting || updatingStatus}
              onClick={() => setConfirmDeleteOpen(true)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-5 py-3 text-sm font-extrabold text-rose-700 transition-colors hover:bg-rose-100 disabled:opacity-60 dark:border-rose-500/40 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25"
            >
              <Trash2 className="h-4 w-4" />
              <span>{t('market.deleteItemBtn')}</span>
            </button>
          </div>
        )}
      </form>

      <ConfirmModal
        open={confirmStatusOpen}
        title={
          itemStatus === 'sold'
            ? t('market.markAvailableConfirmTitle')
            : t('market.markSoldConfirmTitle')
        }
        message={
          itemStatus === 'sold'
            ? t('market.markAvailableConfirmDesc')
            : t('market.markSoldConfirmDesc')
        }
        confirmLabel={t('common.yes')}
        cancelLabel={t('common.no')}
        variant={itemStatus === 'sold' ? 'primary' : 'danger'}
        busy={updatingStatus}
        onConfirm={() => void handleConfirmStatusToggle()}
        onCancel={() => setConfirmStatusOpen(false)}
      />

      <ConfirmModal
        open={confirmDeleteOpen}
        title={t('market.deleteConfirmTitle')}
        message={t('market.deleteConfirmDesc')}
        confirmLabel={t('common.yes')}
        cancelLabel={t('common.no')}
        busy={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setConfirmDeleteOpen(false)}
      />
    </div>
  );
}
