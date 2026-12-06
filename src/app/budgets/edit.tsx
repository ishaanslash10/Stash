import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Colors, getFloatingNavBottomOffset, MaxContentWidth } from '@/constants/theme';
import { ScreenHeader } from '@/components/ScreenHeader';
import { FloatingBottomNav } from '@/components/FloatingBottomNav';
import { AmountInputCard } from '@/components/AmountInputCard';
import { CategoryChipGroup } from '@/components/CategoryChipGroup';
import { useFinancial } from '@/context/FinancialContext';

export default function EditBudgetScreen() {
  const insets = useSafeAreaInsets();
  const navBottom = getFloatingNavBottomOffset(insets.bottom);
  const params = useLocalSearchParams<{
    categoryId?: string;
    limit?: string;
    rollover?: string;
  }>();

  const { categories, setBudget, toBasePaise, t } = useFinancial();

  const expenseCategories = categories.filter((c) => c.type !== 'INCOME');

  const initialCatId = params.categoryId || (expenseCategories[0] ? expenseCategories[0].id : '');
  const initialLimit = params.limit || '';
  const initialRollover = params.rollover ? params.rollover === '1' : true;

  const [categoryId, setCategoryId] = useState(initialCatId);
  const [limitInput, setLimitInput] = useState(initialLimit);
  const [rolloverEnabled, setRolloverEnabled] = useState(initialRollover);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSaveBudget = async () => {
    if (!categoryId) {
      Alert.alert(t('budgetEdit.categoryRequiredTitle'), t('budgetEdit.categoryRequiredMsg'));
      return;
    }
    const paise = toBasePaise(limitInput);
    if (paise <= 0) {
      Alert.alert(t('budgetEdit.invalidLimitTitle'), t('budgetEdit.invalidLimitMsg'));
      return;
    }

    try {
      setIsSubmitting(true);
      await setBudget(categoryId, paise, rolloverEnabled);
      router.push('/budgets');
    } catch (err: any) {
      Alert.alert(t('budgets.saveFailed'), err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.screenWrapper}>
      <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
        <View style={styles.centerContainer}>
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(112, navBottom + 72) }]}
            showsVerticalScrollIndicator={false}
          >
            {/* Header */}
            <ScreenHeader
              title={params.categoryId ? t('budgetEdit.editTitle') : t('tx.addBudget')}
              onBack={() => router.push('/budgets')}
            />

            {/* Select Category */}
            <CategoryChipGroup
              label={t('budgetEdit.selectCategory')}
              categories={expenseCategories}
              selectedCategoryId={categoryId}
              onSelectCategory={setCategoryId}
            />

            {/* Add Budget Amount */}
            <AmountInputCard
              label={t('budgetEdit.monthlyLimit')}
              value={limitInput}
              onChangeText={setLimitInput}
            />

            {/* Monthly Rollover Card */}
            <View style={styles.rolloverCard}>
              <View style={styles.rolloverTopRow}>
                <Text style={styles.rolloverTitle}>{t('tx.monthlyRollover')}</Text>
                <Switch
                  value={rolloverEnabled}
                  onValueChange={setRolloverEnabled}
                  thumbColor={rolloverEnabled ? Colors.accent : '#555'}
                  trackColor={{ false: '#33333B', true: 'rgba(197, 242, 119, 0.4)' }}
                />
              </View>
              <Text style={styles.rolloverDescription}>
                {t('tx.monthlyRolloverDesc')}
              </Text>
            </View>

            {/* CTA Button */}
            <TouchableOpacity
              style={[styles.ctaButton, isSubmitting && styles.ctaDisabled]}
              activeOpacity={0.8}
              onPress={handleSaveBudget}
              disabled={isSubmitting}
            >
              <Text style={styles.ctaText}>
                {isSubmitting ? t('common.saving') : t('budgetEdit.saveButton')}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>

        {/* Floating Bottom Navigation */}
        <FloatingBottomNav activeTab="Budgets" />
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screenWrapper: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centerContainer: {
    flex: 1,
    alignItems: 'center',
    width: '100%',
  },
  scrollView: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  scrollContent: {
    paddingHorizontal: 23,
    paddingTop: 60,
    paddingBottom: 112,
  },
  rolloverCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 20,
    padding: 20,
    marginBottom: 28,
    borderWidth: 1,
    borderColor: Colors.cardBorder,
  },
  rolloverTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  rolloverTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.accent,
  },
  rolloverDescription: {
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textSecondary,
  },
  ctaButton: {
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    maxWidth: 240,
    alignSelf: 'center',
    marginBottom: 20,
    elevation: 4,
    shadowColor: Colors.black,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
  },
  ctaDisabled: {
    opacity: 0.6,
  },
  ctaText: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.black,
  },
});
