import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Colors, MaxContentWidth } from '@/constants/theme';
import { useFinancial } from '@/context/FinancialContext';
import { ScreenEntranceContainer } from '@/components/AnimatedContainers';
import { OthersDetailsCard } from '@/components/OthersDetailsCard';
import { ScalePressable } from '@/components/ScalePressable';
import { SplitExpenseCard } from '@/components/SplitExpenseCard';
import { getSelectableAccounts } from '@/domain/accountAvailability';
import {
  buildSelectableCategoryOptions,
  resolveCategorySelectionForSave,
  SelectableCategoryOption,
} from '@/domain/categoryOptions';
import { isValidCalendarDate } from '@/domain/dates';
import { ExpenseSplitMode } from '@/domain/models';
import { computeSplitShares, validateSplitInput } from '@/domain/splitMatching';
import { triggerEaseInOutLayout } from '@/utils/animations';
import { Ionicons } from '@expo/vector-icons';

export default function EditTransactionScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const txId = params.id;

  const {
    transactions,
    accounts,
    categories,
    customCategories,
    expenseSplits,
    splitPeopleHistory,
    updateTransaction,
    deleteCustomCategory,
    currencySymbol,
    toBasePaise,
    toInputAmount,
    t,
  } = useFinancial();
  const tx = transactions.find((item) => item.id === txId);
  const existingSplit = tx
    ? expenseSplits.find((item) => item.expenseTransactionId === tx.id)
    : undefined;

  const txMode: 'expense' | 'income' = tx?.type === 'INCOME' ? 'income' : 'expense';
  const categoryOptions = buildSelectableCategoryOptions({
    categories,
    customCategories,
    mode: txMode,
  });

  const [amountInput, setAmountInput] = useState(() =>
    tx ? toInputAmount(tx.amountPaise) : ''
  );
  const [description, setDescription] = useState(() => tx?.description || '');
  const [date, setDate] = useState(() => tx?.date || '');
  const [accountId, setAccountId] = useState(() => tx?.accountId || '');
  const [toAccountId, setToAccountId] = useState(() => tx?.toAccountId || '');
  const [selectedCategoryKey, setSelectedCategoryKey] = useState(() => {
    if (!tx) return '';
    if (tx.customCategoryId && categoryOptions.some((o) => o.key === tx.customCategoryId)) {
      return tx.customCategoryId;
    }
    if (tx.customCategoryName) {
      const matched = categoryOptions.find(
        (o) => o.isCustom && o.label.toLowerCase() === tx.customCategoryName!.toLowerCase()
      );
      if (matched) return matched.key;
      return tx.categoryId || 'cat-other';
    }
    return tx.categoryId || '';
  });
  const [customCategoryName, setCustomCategoryName] = useState(() => {
    if (!tx?.customCategoryName) return '';
    const existsInChips = categoryOptions.some(
      (o) =>
        o.key === tx.customCategoryId ||
        (o.isCustom && o.label.toLowerCase() === tx.customCategoryName!.toLowerCase())
    );
    return existsInChips ? '' : tx.customCategoryName;
  });
  const [specificLabel, setSpecificLabel] = useState(() => tx?.specificLabel || '');
  const [note, setNote] = useState(() => tx?.note || '');
  const [splitEnabled, setSplitEnabled] = useState(() => Boolean(existingSplit));
  const [splitPersonName, setSplitPersonName] = useState(() => existingSplit?.personName || '');
  const [splitPersonContactId, setSplitPersonContactId] = useState<string | undefined>(
    () => existingSplit?.personContactId
  );
  const [splitMode, setSplitMode] = useState<ExpenseSplitMode>(() => {
    if (!existingSplit) return 'equal';
    const eq = computeSplitShares({
      totalAmountPaise: existingSplit.totalAmountPaise,
      mode: 'equal',
    });
    return eq.friendShareAmountPaise === existingSplit.friendShareAmountPaise ? 'equal' : 'custom';
  });
  const [splitFriendShareInput, setSplitFriendShareInput] = useState(() =>
    existingSplit ? toInputAmount(existingSplit.friendShareAmountPaise) : ''
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!tx) {
    return (
      <View style={[styles.screenWrapper, { justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: Colors.textSecondary, fontSize: 16 }}>{t('txEdit.notFound')}</Text>
        <ScalePressable onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={{ color: Colors.accent, fontWeight: '700' }}>{t('common.goBack')}</Text>
        </ScalePressable>
      </View>
    );
  }

  const activeAccounts = getSelectableAccounts(accounts);
  const selectedOption =
    categoryOptions.find((opt) => opt.key === selectedCategoryKey) ??
    categoryOptions.find((opt) => opt.categoryId === selectedCategoryKey);
  const txTypeLabel =
    tx.type === 'INCOME'
      ? t('common.income')
      : tx.type === 'TRANSFER'
      ? t('common.transfer')
      : t('common.expense');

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

  const handleUpdate = async () => {
    const paise = toBasePaise(amountInput);
    if (paise <= 0) {
      Alert.alert(t('txEdit.invalidAmountTitle'), t('txEdit.invalidAmountMsg'));
      return;
    }
    if (!description.trim()) {
      Alert.alert(t('txEdit.requiredField'), t('txEdit.enterDescription'));
      return;
    }
    if (!isValidCalendarDate(date)) {
      Alert.alert(t('tx.invalidDateTitle'), t('tx.invalidDateMsg'));
      return;
    }
    if (!accountId) {
      Alert.alert(t('txEdit.requiredAccount'), t('txEdit.selectAccount'));
      return;
    }
    if (tx.type === 'TRANSFER' && accountId === toAccountId) {
      Alert.alert(t('txEdit.invalidTransfer'), t('txEdit.sameAccount'));
      return;
    }

    const resolvedCategory =
      tx.type !== 'TRANSFER'
        ? resolveCategorySelectionForSave({
            selectedOptionKey: selectedCategoryKey,
            options: categoryOptions,
            customCategoryInput: customCategoryName,
            specificLabelInput: specificLabel,
            mode: txMode,
          })
        : undefined;

    let splitPayload:
      | {
          personName: string;
          personContactId?: string;
          mode: ExpenseSplitMode;
          friendShareAmountPaise?: number;
        }
      | null
      | undefined;

    if (tx.type === 'EXPENSE') {
      if (splitEnabled) {
        const customFriendPaise =
          splitMode === 'custom' ? toBasePaise(splitFriendShareInput) : undefined;
        const validation = validateSplitInput({
          personName: splitPersonName,
          totalAmountPaise: paise,
          mode: splitMode,
          customFriendSharePaise: customFriendPaise,
        });
        if (!validation.valid) {
          Alert.alert(
            t('txEdit.updateFailed'),
            t(
              validation.errorCode === 'MISSING_PERSON'
                ? 'split.validationPersonRequired'
                : 'split.validationShareInvalid'
            )
          );
          return;
        }
        splitPayload = {
          personName: splitPersonName,
          personContactId: splitPersonContactId,
          mode: splitMode,
          friendShareAmountPaise: customFriendPaise,
        };
      } else if (existingSplit) {
        splitPayload = null;
      }
    }

    try {
      setIsSubmitting(true);
      await updateTransaction(tx.id, {
        amountPaise: paise,
        description: description.trim(),
        date,
        accountId,
        toAccountId: tx.type === 'TRANSFER' ? toAccountId : undefined,
        categoryId: resolvedCategory ? resolvedCategory.categoryId || undefined : undefined,
        customCategoryId: resolvedCategory?.customCategoryId,
        customCategoryName:
          resolvedCategory?.customCategoryNameToPersist ?? resolvedCategory?.customCategoryName,
        specificLabel: resolvedCategory?.specificLabel,
        note: note.trim() || undefined,
        split: splitPayload,
      });
      router.back();
    } catch (err: any) {
      Alert.alert(t('txEdit.updateFailed'), err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.screenWrapper}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <ScreenEntranceContainer style={styles.centerContainer}>
          {/* Header */}
          <View style={styles.header}>
            <ScalePressable activeScale={0.92} onPress={() => router.back()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={22} color={Colors.textPrimary} />
            </ScalePressable>
            <View>
              <Text style={styles.headerTitle}>{t('txEdit.title')}</Text>
              <Text style={styles.headerSubtitle}>
                {t('txEdit.subtitleDetails', { type: txTypeLabel.toUpperCase() })}
              </Text>
            </View>
            <View style={{ width: 40 }} />
          </View>

          <ScrollView
            contentContainerStyle={styles.formContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Amount input */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('txEdit.amountLabel', { symbol: currencySymbol })}</Text>
              <View style={styles.amountInputRow}>
                <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                <TextInput
                  style={styles.amountInput}
                  keyboardType="numeric"
                  value={amountInput}
                  onChangeText={setAmountInput}
                />
              </View>
            </View>

            {/* Description */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('txEdit.descriptionLabel')}</Text>
              <TextInput
                style={styles.textInput}
                value={description}
                onChangeText={setDescription}
              />
            </View>

            {/* Date */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('txEdit.dateLabel')}</Text>
              <TextInput
                style={styles.textInput}
                value={date}
                onChangeText={setDate}
              />
            </View>

            {/* Account */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>
                {tx.type === 'INCOME'
                  ? t('txEdit.destAccountLabel')
                  : tx.type === 'TRANSFER'
                  ? t('txEdit.sourceAccountLabel')
                  : t('txEdit.paidFromLabel')}
              </Text>
              <View style={styles.pillList}>
                {activeAccounts.map((acc) => {
                  const isSelected = accountId === acc.id;
                  return (
                    <ScalePressable
                      key={acc.id}
                      activeScale={0.96}
                      style={[styles.pill, isSelected && styles.pillSelected]}
                      onPress={() => setAccountId(acc.id)}
                    >
                      <View style={[styles.pillIconBox, isSelected && styles.pillIconBoxSelected]}>
                        <Ionicons
                          name="wallet-outline"
                          size={16}
                          color={isSelected ? Colors.background : Colors.accent}
                        />
                      </View>
                      <Text
                        style={[styles.pillText, isSelected && styles.pillTextSelected]}
                      >
                        {acc.name}
                      </Text>
                    </ScalePressable>
                  );
                })}
              </View>
            </View>

            {/* Transfer Destination */}
            {tx.type === 'TRANSFER' && (
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>{t('txEdit.toAccountLabel')}</Text>
                <View style={styles.pillList}>
                  {activeAccounts
                    .filter((acc) => acc.id !== accountId)
                    .map((acc) => {
                      const isSelected = toAccountId === acc.id;
                      return (
                        <ScalePressable
                          key={acc.id}
                          activeScale={0.96}
                          style={[styles.pill, isSelected && styles.pillSelected]}
                          onPress={() => setToAccountId(acc.id)}
                        >
                          <View style={[styles.pillIconBox, isSelected && styles.pillIconBoxSelected]}>
                            <Ionicons
                              name="arrow-forward-outline"
                              size={16}
                              color={isSelected ? Colors.background : Colors.accent}
                            />
                          </View>
                          <Text
                            style={[
                              styles.pillText,
                              isSelected && styles.pillTextSelected,
                            ]}
                          >
                            {acc.name}
                          </Text>
                        </ScalePressable>
                      );
                    })}
                </View>
              </View>
            )}

            {/* Category */}
            {tx.type !== 'TRANSFER' && (
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>{t('txEdit.categoryLabel')}</Text>
                <View style={styles.pillList}>
                  {categoryOptions.map((opt) => {
                    const isSelected = selectedCategoryKey === opt.key;
                    return (
                      <ScalePressable
                        key={opt.key}
                        activeScale={0.96}
                        style={[styles.pill, isSelected && styles.pillSelected]}
                        onPress={() => handleSelectCategory(opt.key)}
                        onLongPress={
                          opt.isCustom ? () => handleDeleteCustomCategory(opt) : undefined
                        }
                      >
                        <View style={[styles.pillIconBox, isSelected && styles.pillIconBoxSelected]}>
                          <Ionicons
                            name={opt.isCustom ? 'pricetag-outline' : ((opt.iconName as any) || 'pricetag-outline')}
                            size={16}
                            color={isSelected ? Colors.background : Colors.accent}
                          />
                        </View>
                        <Text
                          style={[
                            styles.pillText,
                            isSelected && styles.pillTextSelected,
                          ]}
                        >
                          {opt.label}
                        </Text>
                        {opt.isCustom ? (
                          <ScalePressable
                            activeScale={0.9}
                            hitSlop={6}
                            onPress={(e) => {
                              e.stopPropagation();
                              handleDeleteCustomCategory(opt);
                            }}
                            style={styles.removePillBtn}
                            accessibilityRole="button"
                            accessibilityLabel={`Delete ${opt.label}`}
                          >
                            <Ionicons
                              name="close"
                              size={14}
                              color={isSelected ? Colors.background : Colors.textSecondary}
                            />
                          </ScalePressable>
                        ) : null}
                      </ScalePressable>
                    );
                  })}
                </View>
                <OthersDetailsCard
                  showCustomCategoryInput={Boolean(selectedOption?.isOther)}
                  showSpecificLabelInput={Boolean(selectedOption?.isOther || selectedOption?.isCustom)}
                  customCategoryName={customCategoryName}
                  onChangeCustomCategoryName={setCustomCategoryName}
                  specificLabel={specificLabel}
                  onChangeSpecificLabel={setSpecificLabel}
                />
              </View>
            )}

            {tx.type === 'EXPENSE' && (
              <SplitExpenseCard
                enabled={splitEnabled}
                onToggleEnabled={setSplitEnabled}
                totalAmountPaise={toBasePaise(amountInput)}
                personName={splitPersonName}
                onChangePersonName={setSplitPersonName}
                personContactId={splitPersonContactId}
                onChangePersonContactId={setSplitPersonContactId}
                mode={splitMode}
                onChangeMode={setSplitMode}
                friendShareInput={splitFriendShareInput}
                onChangeFriendShareInput={setSplitFriendShareInput}
                recentPeople={splitPeopleHistory}
                containerStyle={{ marginBottom: 24 }}
              />
            )}

            {/* Note */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('txEdit.noteLabel')}</Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                value={note}
                onChangeText={setNote}
                multiline
              />
            </View>

            {/* Submit */}
            <ScalePressable
              style={[styles.saveButton, isSubmitting && styles.buttonDisabled]}
              onPress={handleUpdate}
              disabled={isSubmitting}
            >
              <Text style={styles.saveButtonText}>
                {isSubmitting ? t('common.saving') : t('txEdit.saveChanges')}
              </Text>
            </ScalePressable>
          </ScrollView>
        </ScreenEntranceContainer>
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
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 23,
    paddingTop: 16,
    paddingBottom: 16,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.cardBackground,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  headerSubtitle: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
    textAlign: 'center',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  formContent: {
    paddingHorizontal: 23,
    paddingBottom: 40,
    gap: 20,
  },
  fieldGroup: {
    gap: 8,
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
  amountInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    paddingHorizontal: 18,
    height: 60,
  },
  currencyPrefix: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.accent,
    marginRight: 8,
  },
  amountInput: {
    flex: 1,
    fontSize: 26,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  textInput: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '500',
  },
  textArea: {
    height: 70,
    textAlignVertical: 'top',
  },
  pillList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.cardBackground,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    gap: 8,
  },
  pillSelected: {
    backgroundColor: Colors.accent,
  },
  pillIconBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#23232C',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pillIconBoxSelected: {
    backgroundColor: '#95C93D',
  },
  pillText: {
    fontSize: 13,
    color: Colors.textPrimary,
    fontWeight: '600',
  },
  pillTextSelected: {
    color: Colors.background,
    fontWeight: '700',
  },
  removePillBtn: {
    marginLeft: 2,
    padding: 2,
    borderRadius: 9999,
  },
  saveButton: {
    backgroundColor: Colors.accent,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 10,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.background,
  },
});
