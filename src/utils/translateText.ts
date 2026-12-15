import { useEffect, useState } from 'react';
import type { TFunction } from 'i18next';

const memoryCache = new Map<string, string>();
const STORAGE_PREFIX = 'uni_tr_v1_';

function readCached(key: string): string | null {
  const mem = memoryCache.get(key);
  if (mem) return mem;
  try {
    const stored = localStorage.getItem(STORAGE_PREFIX + key);
    if (stored) {
      memoryCache.set(key, stored);
      return stored;
    }
  } catch {
    // Ignore storage read errors
  }
  return null;
}

function writeCached(key: string, value: string): void {
  memoryCache.set(key, value);
  try {
    localStorage.setItem(STORAGE_PREFIX + key, value);
  } catch {
    // Ignore storage quota errors
  }
}

export function translateCondition(condition: string, t: TFunction): string {
  switch (condition) {
    case 'Brand New':
      return t('market.conditions.brandNew');
    case 'Like New':
      return t('market.conditions.likeNew');
    case 'Good':
      return t('market.conditions.good');
    case 'Used':
      return t('market.conditions.used');
    case 'Needs Repair':
      return t('market.conditions.needsRepair');
    default:
      return condition;
  }
}

export function useAutoTranslate(text: string | null | undefined, targetLang: string): string {
  const clean = (text ?? '').trim();
  const [translated, setTranslated] = useState(clean);

  useEffect(() => {
    if (!clean) {
      setTranslated('');
      return;
    }

    const lang = targetLang === 'am' || targetLang === 'om' ? targetLang : 'en';
    const isAsciiOnly = /^[\x00-\x7F]+$/.test(clean);

    // Most student listings are written in English; avoid redundant calls when viewing in English
    if (lang === 'en' && isAsciiOnly) {
      setTranslated(clean);
      return;
    }

    const cacheKey = `${lang}_${clean}`;
    const cached = readCached(cacheKey);
    if (cached) {
      setTranslated(cached);
      return;
    }

    setTranslated(clean);
    let active = true;
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 4500);

    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(
      lang
    )}&dt=t&q=${encodeURIComponent(clean)}`;

    void fetch(url, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !Array.isArray(data) || !Array.isArray(data[0])) return;
        const joined = (data[0] as unknown[])
          .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
          .join('')
          .trim();
        if (joined) {
          writeCached(cacheKey, joined);
          setTranslated(joined);
        }
      })
      .catch(() => {
        // Keep original text gracefully when offline or blocked
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
      });

    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeoutId);
    };
  }, [clean, targetLang]);

  return translated;
}
