import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  Alert,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Colors, getFloatingNavBottomOffset, MaxContentWidth } from '@/constants/theme';
import { ScreenEntranceContainer } from '@/components/AnimatedContainers';
import { ScreenHeader } from '@/components/ScreenHeader';
import { FloatingBottomNav } from '@/components/FloatingBottomNav';
import { AmountInputCard } from '@/components/AmountInputCard';
import { CategoryChipGroup } from '@/components/CategoryChipGroup';
import { OthersDetailsCard } from '@/components/OthersDetailsCard';
import { ScalePressable } from '@/components/ScalePressable';
import { useFinancial } from '@/context/FinancialContext';
import {
  buildSelectableCategoryOptions,
  resolveCategorySelectionForSave,
  SelectableCategoryOption,
} from '@/domain/categoryOptions';
import { triggerEaseInOutLayout } from '@/utils/animations';

export default function EditBudgetScreen() {
  const insets = useSafeAreaInsets();
  const navBottom = getFloatingNavBottomOffset(insets.bottom);
  const params = useLocalSearchParams<{
    categoryId?: string;
    customCategoryId?: string;
    customCategoryName?: string;
    limit?: string;
    rollover?: string;
  }>();

  const { categories, customCategories, dashboard, setBudget, deleteCustomCategory, toBasePaise, t } = useFinancial();

  const categoryOptions = buildSelectableCategoryOptions({
    categories,
    customCategories,
    mode: 'budget',
  });

  const matchedExistingBudget = (dashboard?.budgets || []).find((b) => {
    if (params.customCategoryId) {
      return b.customCategoryId === params.customCategoryId;
    }
    if (params.customCategoryName) {
      return (
        b.customCategoryName?.toLowerCase() === params.customCategoryName.toLowerCase()
      );
    }
    return params.categoryId ? b.categoryId === params.categoryId && !b.customCategoryName : false;
  });

  const initialSelectedKey = (() => {
    if (params.customCategoryId && categoryOptions.some((o) => o.key === params.customCategoryId)) {
      return params.customCategoryId;
    }
    if (params.customCategoryName) {
      const matchedOpt = categoryOptions.find(
        (o) => o.isCustom && o.label.toLowerCase() === params.customCategoryName!.toLowerCase()
      );
      if (matchedOpt) return matchedOpt.key;
      return params.categoryId || 'cat-other';
    }
    return params.categoryId || categoryOptions[0]?.key || '';
  })();

  const [selectedCategoryKey, setSelectedCategoryKey] = useState(initialSelectedKey);
  const [customCategoryName, setCustomCategoryName] = useState(() => {
    if (!params.customCategoryName) return '';
    const existsInChips = categoryOptions.some(
      (o) =>
        o.key === params.customCategoryId ||
        (o.isCustom && o.label.toLowerCase() === params.customCategoryName!.toLowerCase())
    );
    return existsInChips ? '' : params.customCategoryName;
  });
  const [limitInput, setLimitInput] = useState(params.limit || '');
  const [rolloverEnabled, setRolloverEnabled] = useState(
    params.rollover ? params.rollover === '1' : true
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedOption =
    categoryOptions.find((opt) => opt.key === selectedCategoryKey) ??
    categoryOptions.find((opt) => opt.categoryId === selectedCategoryKey);

  const handleSelectCategory = (key: string) => {
    triggerEaseInOutLayout();
    setSelectedCategoryKey(key);
  };

  const handleDeleteCustomCategory = (opt: SelectableCategoryOption) => {
    if (!opt.customCategoryId) return;
    Alert.alert(
      t('tx.deleteCustomCategoryTitle', { name: opt.label }),
      t('tx.deleteCustomCategoryMsg', { name: opt.label }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            void deleteCustomCategory(opt.customCategoryId!)
              .then(() => {
                if (selectedCategoryKey === opt.key) {
                  setSelectedCategoryKey('cat-other');
                }
              })
              .catch((err: any) =>
                Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'))
              );
          },
        },
      ]
    );
  };

  const handleSaveBudget = async () => {
    const resolved = resolveCategorySelectionForSave({
      selectedOptionKey: selectedCategoryKey,
      options: categoryOptions,
      customCategoryInput: customCategoryName,
      mode: 'budget',
    });
    if (!resolved.categoryId) {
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
      await setBudget(resolved.categoryId, paise, rolloverEnabled, {
        customCategoryId: resolved.customCategoryId,
        customCategoryName:
          resolved.customCategoryNameToPersist ?? resolved.customCategoryName,
        budgetId: matchedExistingBudget?.budgetId,
      });
      router.replace('/budgets');
    } catch (err: any) {
      Alert.alert(t('budgets.saveFailed'), err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.screenWrapper}>
      <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
        <ScreenEntranceContainer style={styles.centerContainer}>
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(112, navBottom + 72) }]}
            showsVerticalScrollIndicator={false}
          >
            {/* Header */}
            <ScreenHeader
              title={params.categoryId ? t('budgetEdit.editTitle') : t('tx.addBudget')}
              onBack={() => router.replace('/budgets')}
            />

            {/* Select Category */}
            <View style={{ marginBottom: 24 }}>
              <CategoryChipGroup
                label={t('budgetEdit.selectCategory')}
                categories={categories}
                options={categoryOptions}
                selectedCategoryId={selectedCategoryKey}
                onSelectCategory={handleSelectCategory}
                onDeleteCustomCategory={handleDeleteCustomCategory}
                containerStyle={{ marginBottom: 0 }}
              />
              <OthersDetailsCard
                showCustomCategoryInput={Boolean(selectedOption?.isOther)}
                showSpecificLabelInput={false}
                customCategoryName={customCategoryName}
                onChangeCustomCategoryName={setCustomCategoryName}
                specificLabel=""
                onChangeSpecificLabel={() => undefined}
              />
            </View>

            {/* Add Budget Amount */}
            <AmountInputCard
              label={t('budgetEdit.monthlyLimit')}
              value={limitInput}
              onChangeText={setLimitInput}
            />

            {/* Monthly Rollover Card */}
            <ScalePressable
              activeScale={0.985}
              onPress={() => setRolloverEnabled((prev) => !prev)}
              style={styles.rolloverCard}
            >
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
            </ScalePressable>

            {/* CTA Button */}
            <ScalePressable
              style={[styles.ctaButton, isSubmitting && styles.ctaDisabled]}
              onPress={handleSaveBudget}
              disabled={isSubmitting}
            >
              <Text style={styles.ctaText}>
                {isSubmitting ? t('common.saving') : t('budgetEdit.saveButton')}
              </Text>
            </ScalePressable>
          </ScrollView>
        </ScreenEntranceContainer>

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
