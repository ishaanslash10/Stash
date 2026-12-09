import { FontFamily } from '@/constants/fonts';
import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { Colors } from '@/constants/theme';
import { Category } from '@/domain/models';
import { SelectableCategoryOption } from '@/domain/categoryOptions';
import { FigmaIcon, FigmaIconName } from '@/components/FigmaIcon';
import { ScalePressable } from '@/components/ScalePressable';
import { TablerIcon } from '@/components/TablerIcon';

interface CategoryChipGroupProps {
  label?: string;
  categories?: Category[];
  options?: SelectableCategoryOption[];
  selectedCategoryId: string;
  onSelectCategory: (id: string) => void;
  onDeleteCustomCategory?: (option: SelectableCategoryOption) => void;
  containerStyle?: StyleProp<ViewStyle>;
}

export const CategoryChipGroup: React.FC<CategoryChipGroupProps> = ({
  label = 'Category',
  categories = [],
  options,
  selectedCategoryId,
  onSelectCategory,
  onDeleteCustomCategory,
  containerStyle,
}) => {
  const resolvedOptions: SelectableCategoryOption[] =
    options ??
    categories.map((cat) => ({
      key: cat.id,
      label: cat.name,
      iconName: cat.iconName,
      categoryId: cat.id,
      isOther: cat.id === 'cat-other' || /^others?$/i.test(cat.name.trim()),
      isCustom: false,
    }));

  const categoryTypeById = new Map(categories.map((c) => [c.id, c.type]));

  const renderCategoryIcon = (opt: SelectableCategoryOption, isSelected: boolean) => {
    const iconColor = isSelected ? '#19191f' : Colors.accent;
    if (opt.isCustom) {
      return <TablerIcon name="tag" size={18} color={iconColor} stroke={2} />;
    }
    const lower = opt.label.toLowerCase();
    const catType = categoryTypeById.get(opt.categoryId);
    let icon: FigmaIconName | undefined;
    if (lower.includes('salary')) icon = 'categorySalary';
    else if (lower.includes('pocket')) icon = 'categoryPocket';
    else if (lower === 'rent' || lower.includes('home')) icon = 'categoryRent';
    else if (lower.includes('lunch') || lower === 'food') icon = 'categoryFood';
    else if (lower.includes('travel')) icon = 'categoryTravel';
    else if (lower.includes('entertainment')) icon = 'budgetEntertainment';
    else if (lower.includes('friend')) icon = catType === 'INCOME' ? 'categoryFriend' : 'categoryExpenseFriend';
    else if (lower === 'other' || lower.startsWith('other')) icon = catType === 'INCOME' ? 'categoryOther' : 'categoryExpenseOther';
    return icon ? (
      <FigmaIcon name={icon} size={24} color={iconColor} />
    ) : (
      <TablerIcon name="receipt" size={18} color={iconColor} stroke={2} />
    );
  };

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.chipRow}>
        {resolvedOptions.map((opt) => {
          const isSelected = opt.key === selectedCategoryId;
          return (
            <ScalePressable
              key={opt.key}
              activeScale={0.96}
              style={[
                styles.chip,
                isSelected ? styles.chipSelected : styles.chipUnselected,
              ]}
              onPress={() => onSelectCategory(opt.key)}
              onLongPress={
                opt.isCustom && onDeleteCustomCategory
                  ? () => onDeleteCustomCategory(opt)
                  : undefined
              }
            >
              <View style={styles.chipIcon}>
                {renderCategoryIcon(opt, isSelected)}
              </View>
              <Text
                style={[
                  styles.chipText,
                  isSelected ? styles.textSelected : styles.textUnselected,
                ]}
              >
                {opt.label}
              </Text>
              {opt.isCustom && onDeleteCustomCategory ? (
                <ScalePressable
                  activeScale={0.9}
                  hitSlop={6}
                  onPress={(e) => {
                    e.stopPropagation();
                    onDeleteCustomCategory(opt);
                  }}
                  style={[
                    styles.removeChipBtn,
                    isSelected ? styles.removeChipBtnSelected : styles.removeChipBtnUnselected,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${opt.label}`}
                >
                  <TablerIcon
                    name="x"
                    size={12}
                    color={isSelected ? '#19191f' : Colors.textSecondary}
                    stroke={2.5}
                  />
                </ScalePressable>
              ) : null}
            </ScalePressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: 24,
  },
  label: {
    fontSize: 18,
    fontFamily: FontFamily.bold,
    fontWeight: 'normal',
    color: Colors.textSecondary,
    lineHeight: 18,
    marginBottom: 8,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 12,
    rowGap: 15,
    width: '100%',
  },
  chip: {
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 13,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 0,
  },
  chipSelected: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  chipUnselected: {
    backgroundColor: Colors.cardBackground,
    borderColor: Colors.cardBorder,
  },
  chipIcon: {
    marginRight: 9,
  },
  chipText: {
    fontSize: 16,
    fontFamily: FontFamily.bold,
    fontWeight: 'normal',
  },
  textSelected: {
    color: '#19191f',
  },
  textUnselected: {
    color: Colors.accent,
  },
  removeChipBtn: {
    marginLeft: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeChipBtnSelected: {
    backgroundColor: 'rgba(25, 25, 31, 0.14)',
  },
  removeChipBtnUnselected: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
});
