import { useEffect, useState, type FormEvent } from 'react';
import {
  AtSign,
  CheckCircle2,
  Eye,
  Flag,
  Heart,
  Loader2,
  MapPin,
  MessageSquare,
  Send,
  ShoppingBag,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { PageBackHeader } from '@/components/common/PageBackHeader';
import { useAuth } from '@/contexts/AuthContext';
import {
  createPurchaseRequest,
  fetchFavoriteProductIds,
  fetchProductById,
  getOrCreateConversation,
  incrementProductViews,
  submitReport,
  toggleFavorite,
} from '@/services/marketplaceService';
import type { ProductItem } from '@/types';
import { translateCondition, useAutoTranslate } from '@/utils/translateText';

export function ProductDetailsPage() {
  const { id = '' } = useParams();
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [product, setProduct] = useState<ProductItem | null>(null);
  const translatedTitle = useAutoTranslate(product?.title, i18n.language);
  const translatedDesc = useAutoTranslate(product?.description, i18n.language);
  const translatedLocation = useAutoTranslate(product?.location, i18n.language);
  const [selectedImg, setSelectedImg] = useState(0);
  const [isFav, setIsFav] = useState(false);
  const [loading, setLoading] = useState(true);

  const [offeredPrice, setOfferedPrice] = useState('');
  const [meetingSpot, setMeetingSpot] = useState('');
  const [preferredDate, setPreferredDate] = useState('');
  const [note, setNote] = useState('');
  const [busyRequest, setBusyRequest] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [showReport, setShowReport] = useState(false);

  useEffect(() => {
    if (!user) {
      setProduct(null);
      setLoading(false);
      return;
    }
    let active = true;
    setLoading(true);
    void fetchProductById(id)
      .then((item) => {
        if (!active) return;
        setProduct(item);
        if (item) {
          setOfferedPrice(String(item.price));
          setMeetingSpot(item.location);
          void incrementProductViews(item.id);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, user]);

  useEffect(() => {
    if (!user || !id) return;
    void fetchFavoriteProductIds(user.id).then((ids) => setIsFav(ids.includes(id)));
  }, [id, user]);

  if (!user) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-12 text-center">
        <PageBackHeader title={t('nav.browse')} backTo="/" />
        <div className="uni-card space-y-4 p-8">
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            {t('market.signInToViewDetails')}
          </p>
          <Link to="/auth?mode=login" className="uni-btn-primary text-xs">
            {t('nav.login')}
          </Link>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-teal-600" />
      </div>
    );
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-xl space-y-4 px-4 py-12 text-center">
        <PageBackHeader title="Listing not found" backTo="/products" />
      </div>
    );
  }

  const isOwner = user?.id === product.user_id;

  const handleChat = async () => {
    if (!user) {
      navigate('/auth?mode=login');
      return;
    }
    const convId = await getOrCreateConversation(product.id, product.user_id);
    navigate(`/messages?conv=${convId}`);
  };

  const handleSendOffer = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/auth?mode=login');
      return;
    }
    setBusyRequest(true);
    setFeedback(null);
    try {
      await createPurchaseRequest({
        productId: product.id,
        buyerId: user.id,
        sellerId: product.user_id,
        offeredPrice: Number(offeredPrice) || product.price,
        meetingLocation: meetingSpot,
        preferredDate: preferredDate || undefined,
        message: note,
      });
      setFeedback('Purchase request sent to the seller!');
      setNote('');
    } finally {
      setBusyRequest(false);
    }
  };

  const handleReport = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || reportReason.trim().length < 3) return;
    await submitReport({
      reporterId: user.id,
      reportedUserId: product.user_id,
      productId: product.id,
      reason: reportReason,
    });
    setReportReason('');
    setShowReport(false);
    setFeedback('Report submitted for admin review.');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <PageBackHeader title={translatedTitle || product.title} backTo="/products" />

      {feedback && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/15 dark:text-emerald-200">
          <CheckCircle2 className="h-4 w-4" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Photos */}
        <div className="space-y-3 lg:col-span-7">
          <div className="uni-card aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-navy-800">
            {product.image_urls[selectedImg] ? (
              <img
                src={product.image_urls[selectedImg]}
                alt={product.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-slate-400">
                <ShoppingBag className="h-12 w-12" />
              </div>
            )}
          </div>
          {product.image_urls.length > 1 && (
            <div className="flex gap-2 overflow-x-auto">
              {product.image_urls.map((url, idx) => (
                <button
                  key={url}
                  type="button"
                  onClick={() => setSelectedImg(idx)}
                  className={`h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 ${
                    selectedImg === idx ? 'border-teal-600' : 'border-transparent opacity-70'
                  }`}
                >
                  <img src={url} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}

          <div className="uni-card space-y-3 p-5">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-500">
              {t('market.descLabel')}
            </h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              {translatedDesc || product.description}
            </p>
          </div>
        </div>

        {/* Details & Actions */}
        <div className="space-y-5 lg:col-span-5">
          <div className="uni-card space-y-4 p-6">
            <div className="flex items-start justify-between gap-2">
              <p className="text-3xl font-extrabold text-teal-600 dark:text-teal-400">
                {Number(product.price).toLocaleString()} {t('market.currency')}
              </p>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold dark:bg-navy-800">
                {translateCondition(product.condition, t)}
              </span>
            </div>

            <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
              {product.seller?.username && (
                <p className="flex items-center gap-2 font-bold text-teal-600 dark:text-teal-400">
                  <AtSign className="h-4 w-4" />
                  <span>@{product.seller.username}</span>
                </p>
              )}
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-teal-600" />
                <span>{translatedLocation || product.location || t('market.campusMeetup')}</span>
              </p>
              <p className="flex items-center gap-2">
                <Eye className="h-4 w-4 text-slate-400" />
                <span>
                  {product.views_count} {t('market.views')}
                </span>
              </p>
            </div>

            {product.seller && (
              <div className="uni-surface space-y-1 p-3.5 text-xs">
                <p className="font-extrabold text-slate-900 dark:text-white">
                  {product.seller.full_name}
                </p>
                <p className="text-slate-500">
                  @{product.seller.username} · {product.seller.department}
                </p>
              </div>
            )}

            {isOwner ? (
              <Link to={`/edit-product/${product.id}`} className="uni-btn-primary w-full justify-center text-xs">
                {t('market.editTitle')}
              </Link>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button type="button" onClick={() => void handleChat()} className="uni-btn-primary text-xs">
                  <MessageSquare className="h-4 w-4" />
                  <span>{t('market.messageSeller')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      navigate('/auth?mode=login');
                      return;
                    }
                    void toggleFavorite(user.id, product.id, isFav).then(setIsFav);
                  }}
                  className="uni-btn-secondary text-xs"
                >
                  <Heart className={`h-4 w-4 ${isFav ? 'fill-rose-500 text-rose-500' : ''}`} />
                  <span>{isFav ? t('market.savedFavorite') : t('market.saveFavorite')}</span>
                </button>
              </div>
            )}
          </div>

          {!isOwner && (
            <form onSubmit={handleSendOffer} className="uni-card space-y-3 p-5">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                {t('market.sendRequest')}
              </h3>
              <input
                type="number"
                required
                value={offeredPrice}
                onChange={(e) => setOfferedPrice(e.target.value)}
                placeholder={t('market.offerPrice')}
                className="uni-input"
              />
              <input
                type="text"
                required
                value={meetingSpot}
                onChange={(e) => setMeetingSpot(e.target.value)}
                placeholder={t('market.meetingPlace')}
                className="uni-input"
              />
              <input
                type="date"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="uni-input"
              />
              <textarea
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('market.noteOptional')}
                className="uni-input"
              />
              <button type="submit" disabled={busyRequest} className="uni-btn-primary w-full text-xs">
                {busyRequest ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                <span>{t('market.sendRequest')}</span>
              </button>
            </form>
          )}

          {!isOwner && user && (
            <div className="uni-card p-4">
              <button
                type="button"
                onClick={() => setShowReport((p) => !p)}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-600 hover:underline"
              >
                <Flag className="h-3.5 w-3.5" />
                <span>{t('market.reportListing')}</span>
              </button>
              {showReport && (
                <form onSubmit={handleReport} className="mt-3 space-y-2">
                  <input
                    type="text"
                    required
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Reason for reporting..."
                    className="uni-input text-xs"
                  />
                  <button type="submit" className="uni-btn-secondary px-3 py-1.5 text-xs">
                    Submit Report
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
