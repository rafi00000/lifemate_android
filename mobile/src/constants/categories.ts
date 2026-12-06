import type { IconName } from '@/components/ui/icon';
import { categoryColors } from '@/theme/colors';
import { EXPENSE_CATEGORIES, type BuiltInExpenseCategory, type CustomCategory, type ExpenseCategory } from '@/types/api';

export interface CategoryMeta {
  label: string;
  icon: IconName;
  color: string;
  isCustom?: boolean;
}

export const CATEGORY_META: Record<BuiltInExpenseCategory, CategoryMeta> = {
  food: { label: 'Food', icon: 'coffee', color: categoryColors.food },
  transport: { label: 'Transport', icon: 'navigation', color: categoryColors.transport },
  shopping: { label: 'Shopping', icon: 'shopping-bag', color: categoryColors.shopping },
  bills: { label: 'Bills', icon: 'zap', color: categoryColors.bills },
  health: { label: 'Health', icon: 'heart', color: categoryColors.health },
  education: { label: 'Education', icon: 'book-open', color: categoryColors.education },
  entertainment: { label: 'Entertainment', icon: 'film', color: categoryColors.entertainment },
  housing: { label: 'Housing', icon: 'home', color: categoryColors.housing },
  other: { label: 'Other', icon: 'grid', color: categoryColors.other },
};

const FALLBACK_META: CategoryMeta = { label: 'Other', icon: 'tag', color: categoryColors.other };

/** Resolves metadata for both built-in and user-created custom categories safely. */
export function resolveCategoryMeta(
  category: ExpenseCategory,
  customCategories?: CustomCategory[] | Map<string, CategoryMeta>,
): CategoryMeta {
  if (category in CATEGORY_META) {
    return CATEGORY_META[category as BuiltInExpenseCategory];
  }
  if (customCategories instanceof Map) {
    return customCategories.get(category) ?? FALLBACK_META;
  }
  const found = customCategories?.find((c) => c.id === category);
  if (found) {
    return { label: found.name, icon: found.icon as IconName, color: found.color, isCustom: true };
  }
  return FALLBACK_META;
}

export const categoryOptions = EXPENSE_CATEGORIES.map((c) => ({
  value: c as ExpenseCategory,
  label: CATEGORY_META[c].label,
  icon: CATEGORY_META[c].icon,
  accent: CATEGORY_META[c].color,
}));

export const CUSTOM_CATEGORY_ICONS: IconName[] = [
  'tag',
  'gift',
  'smartphone',
  'wifi',
  'briefcase',
  'truck',
  'music',
  'camera',
  'tool',
  'umbrella',
  'award',
  'smile',
  'star',
  'sun',
  'book',
  'globe',
];

export const CUSTOM_CATEGORY_COLORS: string[] = [
  '#4F7A6F',
  '#5E9C86',
  '#6C8EB8',
  '#8F80BC',
  '#CF8CA6',
  '#C98A79',
  '#D2A55A',
  '#86AE6A',
  '#A88B6B',
  '#5D9B9B',
];
