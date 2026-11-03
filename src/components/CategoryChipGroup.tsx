import { FontFamily } from '@/constants/fonts';
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, StyleProp, ViewStyle } from 'react-native';
import { Colors } from '@/constants/theme';
import { Category } from '@/domain/models';
import { FigmaIcon, FigmaIconName } from '@/components/FigmaIcon';

interface CategoryChipGroupProps {
  label?: string;
  categories: Category[];
  selectedCategoryId: string;
  onSelectCategory: (id: string) => void;
  containerStyle?: StyleProp<ViewStyle>;
}

export const CategoryChipGroup: React.FC<CategoryChipGroupProps> = ({
  label = 'Category',
  categories,
  selectedCategoryId,
  onSelectCategory,
  containerStyle,
}) => {
  const renderCategoryIcon = (cat: Category, isSelected: boolean) => {
    const iconColor = isSelected ? '#19191f' : Colors.accent;
    const lower = cat.name.toLowerCase();
    let icon: FigmaIconName | undefined;
    if (lower.includes('salary')) icon = 'categorySalary';
    else if (lower.includes('pocket')) icon = 'categoryPocket';
    else if (lower === 'rent' || lower.includes('home')) icon = 'categoryRent';
    else if (lower.includes('lunch') || lower === 'food') icon = 'categoryFood';
    else if (lower.includes('travel')) icon = 'categoryTravel';
    else if (lower.includes('entertainment')) icon = 'budgetEntertainment';
    else if (lower.includes('friend')) icon = cat.type === 'INCOME' ? 'categoryFriend' : 'categoryExpenseFriend';
    else if (lower === 'other' || lower.startsWith('other')) icon = cat.type === 'INCOME' ? 'categoryOther' : 'categoryExpenseOther';
    return icon ? <FigmaIcon name={icon} size={24} color={iconColor} /> : null;
  };

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={styles.chipRow}>
        {categories.map((cat) => {
          const isSelected = cat.id === selectedCategoryId;
          return (
            <TouchableOpacity
              key={cat.id}
              style={[
                styles.chip,
                isSelected ? styles.chipSelected : styles.chipUnselected,
              ]}
              activeOpacity={0.7}
              onPress={() => onSelectCategory(cat.id)}
            >
              <View style={styles.chipIcon}>
                {renderCategoryIcon(cat, isSelected)}
              </View>
              <Text
                style={[
                  styles.chipText,
                  isSelected ? styles.textSelected : styles.textUnselected,
                ]}
              >
                {cat.name}
              </Text>
            </TouchableOpacity>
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
    marginBottom: 2,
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
});
