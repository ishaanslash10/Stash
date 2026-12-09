import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors } from '@/constants/theme';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { BudgetCategoryItem } from '@/data/mockHomeData';
import { FontFamily } from '@/constants/fonts';
import { ScalePressable } from '@/components/ScalePressable';

interface MonthlyBudgetCardProps {
  categories: BudgetCategoryItem[];
  onViewAll?: () => void;
}

export const MonthlyBudgetCard: React.FC<MonthlyBudgetCardProps> = ({
  categories,
  onViewAll,
}) => {
  const handleViewAll = () => {
    if (onViewAll) {
      onViewAll();
    } else {
      router.push('/budgets');
    }
  };

  const renderCategoryIcon = (item: BudgetCategoryItem) => {
    const lowerName = item.name.toLowerCase();
    if (lowerName.includes('food')) {
      return (
        <Image
          source={require('@/assets/images/home/budget-food.svg')}
          style={[styles.budgetIcon, { tintColor: '#111114' }]}
          contentFit="contain"
        />
      );
    }
    if (lowerName.includes('travel') || lowerName.includes('car')) {
      return (
        <Image
          source={require('@/assets/images/home/budget-travel.svg')}
          style={[styles.travelIcon, { tintColor: '#111114' }]}
          contentFit="contain"
        />
      );
    }
    return (
      <Image
        source={require('@/assets/images/home/budget-entertainment.svg')}
        style={[styles.budgetIcon, { tintColor: '#111114' }]}
        contentFit="contain"
      />
    );
  };

  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Monthly Budget</Text>
        <ScalePressable
          activeScale={0.95}
          onPress={handleViewAll}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.viewAllText}>View all↗</Text>
        </ScalePressable>
      </View>

      <View style={styles.card}>
        {categories.length === 0 ? (
          <Text style={styles.emptyText}>No budgets set for this month.</Text>
        ) : (
          categories.slice(0, 2).map((item, index) => {
            const hasMultiple = categories.length > 1;
            const spentFormatted = Math.round(item.spent).toLocaleString('en-IN');
            const allocatedFormatted = Math.round(item.allocated).toLocaleString('en-IN');

            return (
              <View
                key={item.id}
                style={[
                  index === 0 && hasMultiple && styles.firstItemPadding,
                  index > 0 && styles.nextItemPadding,
                ]}
              >
                {index > 0 && <View style={styles.divider} />}
                <View style={styles.topRow}>
                  <View style={styles.iconSquircle}>
                    {renderCategoryIcon(item)}
                  </View>
                  <View style={styles.textCol}>
                    <Text style={styles.categoryName}>{item.name}</Text>
                    <Text style={styles.spendingDetail}>
                      ₹{spentFormatted} of ₹{allocatedFormatted}
                    </Text>
                  </View>
                  <Text style={styles.percentageText}>
                    {Math.round(item.percentage)}%
                  </Text>
                </View>

                {/* Progress Bar */}
                <View style={styles.progressBarTrack}>
                  <View
                    style={[
                      styles.progressBarFill,
                      { width: `${Math.min(Math.max(item.percentage, 0), 100)}%` },
                    ]}
                  />
                </View>
              </View>
            );
          })
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  section: {
    width: '100%',
    maxWidth: 347,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 7,
  },
  sectionTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  viewAllText: {
    fontFamily: FontFamily.regular,
    fontSize: 14,
    lineHeight: 17,
    fontWeight: 'normal',
    color: Colors.accent,
  },
  card: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 20,
    paddingHorizontal: 22,
    paddingVertical: 22,
  },
  emptyText: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    paddingVertical: 16,
  },
  firstItemPadding: {
    paddingBottom: 20,
  },
  nextItemPadding: {
    paddingTop: 20,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.divider,
    marginHorizontal: -13,
    marginBottom: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  iconSquircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  budgetIcon: {
    width: 20,
    height: 20,
  },
  travelIcon: {
    width: 20,
    height: 20,
  },
  textCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  categoryName: {
    fontFamily: FontFamily.bold,
    fontSize: 14,
    lineHeight: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  spendingDetail: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    lineHeight: 15,
    fontWeight: 'normal',
    color: Colors.textPrimary,
    marginTop: 2,
  },
  percentageText: {
    fontFamily: FontFamily.bold,
    fontSize: 16,
    lineHeight: 19,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  progressBarTrack: {
    height: 9,
    backgroundColor: Colors.progressTrack,
    borderRadius: 9999,
    overflow: 'hidden',
    marginTop: 24,
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: Colors.accent,
    borderRadius: 9999,
  },
});


