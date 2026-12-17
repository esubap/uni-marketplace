import type { CategoryItem } from '@/types';

/**
 * Normalizes legacy "Laboratory & Department Gear" category into "Other"
 * so existing database rows render and categorize cleanly as Other.
 */
export function normalizeCategory(cat: CategoryItem): CategoryItem {
  if (
    cat.slug === 'lab-gear' ||
    cat.name_en.trim().toLowerCase() === 'laboratory & department gear'
  ) {
    return {
      ...cat,
      name_en: 'Other',
      name_am: 'ሌሎች',
      name_om: 'Kan Biraa',
    };
  }
  return cat;
}

export function getLocalizedCategoryName(
  cat: CategoryItem | null | undefined,
  lang: string
): string {
  if (!cat) return '';
  const normalized = normalizeCategory(cat);
  if (lang === 'am') return normalized.name_am || normalized.name_en;
  if (lang === 'om') return normalized.name_om || normalized.name_en;
  return normalized.name_en;
}
