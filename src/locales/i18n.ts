import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import am from '@/locales/am/translation.json';
import en from '@/locales/en/translation.json';
import om from '@/locales/om/translation.json';
import type { LanguageCode } from '@/types';

const STORAGE_KEY = 'uni-marketplace-lang';

function getInitialLanguage(): LanguageCode {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'am' || saved === 'om') return saved;
  } catch {
    // Ignore storage errors
  }
  return 'en';
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    am: { translation: am },
    om: { translation: om },
  },
  lng: getInitialLanguage(),
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export function saveLanguagePreference(code: LanguageCode) {
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    // Ignore storage errors
  }
}

export default i18n;
