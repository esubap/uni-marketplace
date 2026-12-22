import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  formatChatPreview,
  localizePurchaseInquiryText,
  parseChatMessage,
  parsePurchaseInquiry,
} from '@/utils/chatMedia';
import { useAutoTranslate } from '@/utils/translateText';

/** Renders dynamic database text translated into the active UI language (`en`, `am`, `om`). */
export function TranslatedText({
  text,
  fallback = '',
}: {
  text: string | null | undefined;
  fallback?: string;
}) {
  const { i18n } = useTranslation();
  const translated = useAutoTranslate(text, i18n.language);
  return <>{translated || fallback}</>;
}

/** Localizes a chat message or purchase inquiry and auto-translates the embedded product title. */
export function LocalizedInquiryText({
  text,
  highlightQuery,
  renderHighlighted,
}: {
  text: string;
  highlightQuery?: string;
  renderHighlighted?: (value: string, query: string) => ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const inquiry = parsePurchaseInquiry(text);
  const translatedTitle = useAutoTranslate(inquiry?.title, i18n.language);
  const displayText = inquiry
    ? localizePurchaseInquiryText(text, t, translatedTitle || inquiry.title)
    : text;

  if (highlightQuery && renderHighlighted) {
    return <>{renderHighlighted(displayText, highlightQuery)}</>;
  }
  return <>{displayText}</>;
}

/** Formats a chat preview or notification snippet while auto-translating embedded inquiry titles. */
export function LocalizedChatPreview({ content }: { content: string | null | undefined }) {
  const { t, i18n } = useTranslation();
  const parsed = content ? parseChatMessage(content) : null;
  const inquiry = parsed?.kind === 'text' ? parsePurchaseInquiry(parsed.text) : null;
  const translatedTitle = useAutoTranslate(inquiry?.title, i18n.language);

  if (!content) return null;
  if (inquiry) {
    const localized = t('market.purchaseInquiryMsg', {
      title: translatedTitle || inquiry.title,
      price: inquiry.price,
    });
    return <>{parsed?.forwardedFrom ? `↪️ ${localized}` : localized}</>;
  }
  return <>{formatChatPreview(content, t)}</>;
}
