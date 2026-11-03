import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Colors, MaxContentWidth } from '@/constants/theme';
import { useFinancial } from '@/context/FinancialContext';
import { formatCurrency, parseCurrencyInput, toRupees } from '@/domain/money';
import { calculateMaxRefundAllowed } from '@/domain/calculations';
import { getSelectableAccounts } from '@/domain/accountAvailability';
import { isValidCalendarDate } from '@/domain/dates';
import { Ionicons } from '@expo/vector-icons';

export default function AddRefundScreen() {
  const params = useLocalSearchParams<{ expenseId?: string }>();
  const expenseId = params.expenseId;

  const { transactions, refunds, accounts, createRefund } = useFinancial();

  const expense = transactions.find((t) => t.id === expenseId);
  const existingRefunds = refunds.filter((r) => r.originalExpenseId === expenseId);
  const maxRefundAllowedPaise = expense
    ? calculateMaxRefundAllowed(expense.amountPaise, existingRefunds)
    : 0;

  const [amountInput, setAmountInput] = useState(() =>
    maxRefundAllowedPaise > 0 ? toRupees(maxRefundAllowedPaise).toString() : ''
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
        <Text style={{ color: Colors.textSecondary, fontSize: 16 }}>Expense transaction not found.</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={{ color: Colors.accent, fontWeight: '700' }}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const activeAccounts = getSelectableAccounts(accounts);

  const handleSubmit = async () => {
    if (!isValidCalendarDate(date)) {
      Alert.alert('Invalid Date', 'Date must be a valid calendar date in YYYY-MM-DD format.');
      return;
    }
    const paise = parseCurrencyInput(amountInput);
    if (paise <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid refund amount.');
      return;
    }
    if (paise > maxRefundAllowedPaise) {
      Alert.alert(
        'Limit Exceeded',
        `Maximum refundable amount is ${formatCurrency(maxRefundAllowedPaise)}.`
      );
      return;
    }
    if (!destinationAccountId) {
      Alert.alert('Account Required', 'Please select a destination account for the refund.');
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
      Alert.alert('Refund Failed', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={styles.screenWrapper}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <View style={styles.centerContainer}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={22} color={Colors.textPrimary} />
            </TouchableOpacity>
            <View>
              <Text style={styles.headerTitle}>Record Refund</Text>
              <Text style={styles.headerSubtitle}>CREDIT EXPENSE RETURN</Text>
            </View>
            <View style={{ width: 40 }} />
          </View>

          <ScrollView
            contentContainerStyle={styles.formContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Original Expense Summary Banner */}
            <View style={styles.expenseSummaryCard}>
              <Text style={styles.summaryLabel}>ORIGINAL EXPENSE</Text>
              <Text style={styles.expenseTitle}>{expense.description}</Text>
              <Text style={styles.expenseMeta}>
                {expense.date} • Total: {formatCurrency(expense.amountPaise)}
              </Text>
              <View style={styles.divider} />
              <View style={styles.summaryRow}>
                <Text style={styles.summarySubLabel}>Maximum Refundable:</Text>
                <Text style={styles.maxRefundValue}>
                  {formatCurrency(maxRefundAllowedPaise)}
                </Text>
              </View>
            </View>

            {/* Refund Amount */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>REFUND AMOUNT (₹)</Text>
              <View style={styles.amountInputRow}>
                <Text style={styles.currencyPrefix}>₹</Text>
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
              <Text style={styles.fieldLabel}>DEPOSIT REFUND INTO ACCOUNT</Text>
              <View style={styles.pillList}>
                {activeAccounts.map((acc) => {
                  const isSelected = destinationAccountId === acc.id;
                  return (
                    <TouchableOpacity
                      key={acc.id}
                      style={[styles.pill, isSelected && styles.pillSelected]}
                      onPress={() => setDestinationAccountId(acc.id)}
                      activeOpacity={0.8}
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
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Date */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>REFUND DATE (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.textInput}
                value={date}
                onChangeText={setDate}
              />
            </View>

            {/* Note */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>NOTE / REASON (OPTIONAL)</Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                placeholder="e.g. Returned item, order cancelled"
                placeholderTextColor={Colors.textSecondary}
                value={note}
                onChangeText={setNote}
                multiline
              />
            </View>

            {/* Submit */}
            <TouchableOpacity
              style={[styles.saveButton, isSubmitting && styles.buttonDisabled]}
              onPress={handleSubmit}
              disabled={isSubmitting}
              activeOpacity={0.85}
            >
              <Text style={styles.saveButtonText}>
                {isSubmitting ? 'Recording...' : 'Record Refund'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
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
