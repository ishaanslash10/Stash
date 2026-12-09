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
import { ScreenEntranceContainer } from '@/components/AnimatedContainers';
import { ScalePressable } from '@/components/ScalePressable';
import { useFinancial } from '@/context/FinancialContext';
import { calculateMaxRefundAllowed } from '@/domain/calculations';
import { getSelectableAccounts } from '@/domain/accountAvailability';
import { isValidCalendarDate } from '@/domain/dates';
import { Ionicons } from '@expo/vector-icons';

export default function AddRefundScreen() {
  const params = useLocalSearchParams<{ expenseId?: string }>();
  const expenseId = params.expenseId;

  const { transactions, refunds, accounts, createRefund, currencySymbol, formatMoney, toBasePaise, toInputAmount, t } = useFinancial();

  const expense = transactions.find((item) => item.id === expenseId);
  const existingRefunds = refunds.filter((r) => r.originalExpenseId === expenseId);
  const maxRefundAllowedPaise = expense
    ? calculateMaxRefundAllowed(expense.amountPaise, existingRefunds)
    : 0;

  const [amountInput, setAmountInput] = useState(() =>
    maxRefundAllowedPaise > 0 ? toInputAmount(maxRefundAllowedPaise) : ''
  );
  const [destinationAccountId, setDestinationAccountId] = useState(() => {
    const selectable = getSelectableAccounts(accounts);
    return (expense && selectable.some((account) => account.id === expense.accountId)
      ? expense.accountId
      : selectable[0]?.id) || '';
  });
  const [date, setDate] = useState(() => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; });
  const [note, setNote] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!expense) {
    return (
      <View style={[styles.screenWrapper, { justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: Colors.textSecondary, fontSize: 16 }}>{t('refund.notFound')}</Text>
        <ScalePressable onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={{ color: Colors.accent, fontWeight: '700' }}>{t('common.goBack')}</Text>
        </ScalePressable>
      </View>
    );
  }

  const activeAccounts = getSelectableAccounts(accounts);

  const handleSubmit = async () => {
    if (!isValidCalendarDate(date)) {
      Alert.alert(t('tx.invalidDateTitle'), t('tx.invalidDateMsg'));
      return;
    }
    const paise =
      maxRefundAllowedPaise > 0 && amountInput.trim() === toInputAmount(maxRefundAllowedPaise)
        ? maxRefundAllowedPaise
        : toBasePaise(amountInput);
    if (paise <= 0) {
      Alert.alert(t('txEdit.invalidAmountTitle'), t('refund.invalidAmountMsg'));
      return;
    }
    if (paise > maxRefundAllowedPaise) {
      Alert.alert(
        t('refund.limitExceeded'),
        t('refund.maxRefundMsg', { amount: formatMoney(maxRefundAllowedPaise) })
      );
      return;
    }
    if (!destinationAccountId) {
      Alert.alert(t('refund.accountRequired'), t('refund.selectDestAccount'));
      return;
    }

    try {
      setIsSubmitting(true);
      await createRefund({
        originalExpenseId: expense.id,
        amountPaise: paise,
        destinationAccountId,
        date,
        note: note.trim() || undefined,
      });
      router.back();
    } catch (err: any) {
      Alert.alert(t('refund.failed'), err.message);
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
              <Text style={styles.headerTitle}>{t('refund.title')}</Text>
              <Text style={styles.headerSubtitle}>{t('refund.subtitle')}</Text>
            </View>
            <View style={{ width: 40 }} />
          </View>

          <ScrollView
            contentContainerStyle={styles.formContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Original Expense Summary Banner */}
            <View style={styles.expenseSummaryCard}>
              <Text style={styles.summaryLabel}>{t('refund.originalExpense')}</Text>
              <Text style={styles.expenseTitle}>{expense.description}</Text>
              <Text style={styles.expenseMeta}>
                {t('refund.totalMeta', { date: expense.date, amount: formatMoney(expense.amountPaise) })}
              </Text>
              <View style={styles.divider} />
              <View style={styles.summaryRow}>
                <Text style={styles.summarySubLabel}>{t('refund.maxRefundable')}</Text>
                <Text style={styles.maxRefundValue}>
                  {formatMoney(maxRefundAllowedPaise)}
                </Text>
              </View>
            </View>

            {/* Refund Amount */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('refund.amountLabel', { symbol: currencySymbol })}</Text>
              <View style={styles.amountInputRow}>
                <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                <TextInput
                  style={styles.amountInput}
                  keyboardType="numeric"
                  value={amountInput}
                  onChangeText={setAmountInput}
                  autoFocus
                />
              </View>
            </View>

            {/* Destination Account */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('refund.depositAccount')}</Text>
              <View style={styles.pillList}>
                {activeAccounts.map((acc) => {
                  const isSelected = destinationAccountId === acc.id;
                  return (
                    <ScalePressable
                      key={acc.id}
                      activeScale={0.96}
                      style={[styles.pill, isSelected && styles.pillSelected]}
                      onPress={() => setDestinationAccountId(acc.id)}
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

            {/* Date */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('refund.dateLabel')}</Text>
              <TextInput
                style={styles.textInput}
                value={date}
                onChangeText={setDate}
              />
            </View>

            {/* Note */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('refund.noteLabel')}</Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                placeholder={t('refund.notePlaceholder')}
                placeholderTextColor={Colors.textSecondary}
                value={note}
                onChangeText={setNote}
                multiline
              />
            </View>

            {/* Submit */}
            <ScalePressable
              style={[styles.saveButton, isSubmitting && styles.buttonDisabled]}
              onPress={handleSubmit}
              disabled={isSubmitting}
            >
              <Text style={styles.saveButtonText}>
                {isSubmitting ? t('refund.recording') : t('refund.submit')}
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
  expenseSummaryCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 20,
    padding: 18,
  },
  summaryLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
  expenseTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 6,
  },
  expenseMeta: {
    fontSize: 13,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  divider: {
    height: 1,
    backgroundColor: Colors.progressTrack,
    marginVertical: 14,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summarySubLabel: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  maxRefundValue: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.accent,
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
