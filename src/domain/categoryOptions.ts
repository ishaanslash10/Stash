import { Category, CustomCategory, CustomCategoryType } from './models';

export interface SelectableCategoryOption {
  key: string;
  label: string;
  iconName: string;
  categoryId: string;
  customCategoryId?: string;
  customCategoryName?: string;
  isOther: boolean;
  isCustom: boolean;
}

/** Returns true when a category represents the built-in Other / Others fallback bucket. */
export function isOtherCategory(cat: Pick<Category, 'id' | 'name'>): boolean {
  return cat.id === 'cat-other' || /^others?$/i.test(cat.name.trim());
}

/** Converts a transaction or budget screen mode into the corresponding custom category type filter. */
export function isCustomCategoryCompatibleWithMode(
  customType: CustomCategoryType,
  mode: 'expense' | 'income' | 'budget'
): boolean {
  if (customType === 'both') return true;
  if (mode === 'income') return customType === 'income';
  return customType === 'expense';
}

/** Builds ordered category chip options combining built-in categories, saved custom categories, and Other. */
export function buildSelectableCategoryOptions(params: {
  categories: Category[];
  customCategories: CustomCategory[];
  mode: 'expense' | 'income' | 'budget';
}): SelectableCategoryOption[] {
  const { categories, customCategories, mode } = params;
  const compatibleBuiltIns = categories.filter((c) =>
    mode === 'income' ? c.type !== 'EXPENSE' : c.type !== 'INCOME'
  );

  const otherCategory = compatibleBuiltIns.find(isOtherCategory);
  const otherCategoryId = otherCategory?.id ?? 'cat-other';
  const standardBuiltIns = compatibleBuiltIns.filter((c) => !isOtherCategory(c));

  const builtInOptions: SelectableCategoryOption[] = standardBuiltIns.map((cat) => ({
    key: cat.id,
    label: cat.name,
    iconName: cat.iconName,
    categoryId: cat.id,
    isOther: false,
    isCustom: false,
  }));

  const otherOption: SelectableCategoryOption[] = otherCategory
    ? [
        {
          key: otherCategory.id,
          label: otherCategory.name,
          iconName: otherCategory.iconName,
          categoryId: otherCategory.id,
          isOther: true,
          isCustom: false,
        },
      ]
    : [];

  const customOptions: SelectableCategoryOption[] = customCategories
    .filter((custom) => isCustomCategoryCompatibleWithMode(custom.type, mode))
    .map((custom) => ({
      key: custom.id,
      label: custom.name,
      iconName: 'pricetag-outline',
      categoryId: otherCategoryId,
      customCategoryId: custom.id,
      customCategoryName: custom.name,
      isOther: false,
      isCustom: true,
    }));

  return [...builtInOptions, ...otherOption, ...customOptions];
}

export interface ResolvedCategorySaveSelection {
  categoryId: string;
  customCategoryId?: string;
  customCategoryName?: string;
  customCategoryNameToPersist?: string;
  specificLabel?: string;
}

/**
 * Resolves chip selection plus optional "Other" custom category / specific label inputs
 * into normalized persistence values (falling back cleanly to standard "Other" when empty).
 */
export function resolveCategorySelectionForSave(params: {
  selectedOptionKey: string;
  options: SelectableCategoryOption[];
  customCategoryInput: string;
  specificLabelInput?: string;
  mode: 'expense' | 'income' | 'budget';
}): ResolvedCategorySaveSelection {
  const { selectedOptionKey, options, customCategoryInput, specificLabelInput = '', mode } = params;
  const selected =
    options.find((opt) => opt.key === selectedOptionKey) ??
    options.find((opt) => opt.categoryId === selectedOptionKey);

  if (!selected) {
    return { categoryId: selectedOptionKey };
  }

  const trimmedSpecific = mode === 'budget' ? '' : specificLabelInput.trim();
  const specificLabel = trimmedSpecific || undefined;

  if (selected.isCustom) {
    return {
      categoryId: selected.categoryId,
      customCategoryId: selected.customCategoryId,
      customCategoryName: selected.customCategoryName,
      specificLabel,
    };
  }

  if (!selected.isOther) {
    return {
      categoryId: selected.categoryId,
    };
  }

  const trimmedCustom = customCategoryInput.trim();
  if (!trimmedCustom || /^others?$/i.test(trimmedCustom)) {
    return {
      categoryId: selected.categoryId,
      specificLabel,
    };
  }

  const existingMatch = options.find(
    (opt) => !opt.isOther && opt.label.trim().toLowerCase() === trimmedCustom.toLowerCase()
  );
  if (existingMatch) {
    if (existingMatch.isCustom) {
      return {
        categoryId: existingMatch.categoryId,
        customCategoryId: existingMatch.customCategoryId,
        customCategoryName: existingMatch.customCategoryName,
        specificLabel,
      };
    }
    return {
      categoryId: existingMatch.categoryId,
      specificLabel,
    };
  }

  return {
    categoryId: selected.categoryId,
    customCategoryNameToPersist: trimmedCustom,
    specificLabel,
  };
}
