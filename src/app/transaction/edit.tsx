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
import { parseCurrencyInput, toRupees } from '@/domain/money';
import { getSelectableAccounts } from '@/domain/accountAvailability';
import { isValidCalendarDate } from '@/domain/dates';
import { Ionicons } from '@expo/vector-icons';

export default function EditTransactionScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const txId = params.id;

  const { transactions, accounts, categories, updateTransaction } = useFinancial();
  const tx = transactions.find((t) => t.id === txId);

  const [amountInput, setAmountInput] = useState(() =>
    tx ? toRupees(tx.amountPaise).toString() : ''
  );
  const [description, setDescription] = useState(() => tx?.description || '');
  const [date, setDate] = useState(() => tx?.date || '');
  const [accountId, setAccountId] = useState(() => tx?.accountId || '');
  const [toAccountId, setToAccountId] = useState(() => tx?.toAccountId || '');
  const [categoryId, setCategoryId] = useState(() => tx?.categoryId || '');
  const [note, setNote] = useState(() => tx?.note || '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!tx) {
    return (
      <View style={[styles.screenWrapper, { justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: Colors.textSecondary, fontSize: 16 }}>Transaction not found.</Text>
        <TouchableOpacity onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={{ color: Colors.accent, fontWeight: '700' }}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const activeAccounts = getSelectableAccounts(accounts);
  const relevantCategories = categories.filter(
    (c) => tx.type === 'EXPENSE' ? c.type !== 'INCOME' : c.type !== 'EXPENSE'
  );

  const handleUpdate = async () => {
    const paise = parseCurrencyInput(amountInput);
    if (paise <= 0) {
      Alert.alert('Invalid Amount', 'Please enter a valid amount greater than zero.');
      return;
    }
    if (!description.trim()) {
      Alert.alert('Required Field', 'Please enter a description.');
      return;
    }
    if (!isValidCalendarDate(date)) {
      Alert.alert('Invalid Date', 'Date must be a valid calendar date in YYYY-MM-DD format.');
      return;
    }
    if (!accountId) {
      Alert.alert('Required Account', 'Please select an account.');
      return;
    }
    if (tx.type === 'TRANSFER' && accountId === toAccountId) {
      Alert.alert('Invalid Transfer', 'Source and Destination accounts must be different.');
      return;
    }

    try {
      setIsSubmitting(true);
      await updateTransaction(tx.id, {
        amountPaise: paise,
        description: description.trim(),
        date,
        accountId,
        toAccountId: tx.type === 'TRANSFER' ? toAccountId : undefined,
        categoryId: tx.type !== 'TRANSFER' ? categoryId || undefined : undefined,
        note: note.trim() || undefined,
      });
      router.back();
    } catch (err: any) {
      Alert.alert('Update Failed', err.message);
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
              <Text style={styles.headerTitle}>Edit Transaction</Text>
              <Text style={styles.headerSubtitle}>{tx.type} DETAILS</Text>
            </View>
            <View style={{ width: 40 }} />
          </View>

          <ScrollView
            contentContainerStyle={styles.formContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Amount input */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>AMOUNT (₹)</Text>
              <View style={styles.amountInputRow}>
                <Text style={styles.currencyPrefix}>₹</Text>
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
              <Text style={styles.fieldLabel}>DESCRIPTION</Text>
              <TextInput
                style={styles.textInput}
                value={description}
                onChangeText={setDescription}
              />
            </View>

            {/* Date */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>TRANSACTION DATE (YYYY-MM-DD)</Text>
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
                  ? 'DESTINATION ACCOUNT'
                  : tx.type === 'TRANSFER'
                  ? 'SOURCE ACCOUNT (FROM)'
                  : 'ACCOUNT (PAID FROM)'}
              </Text>
              <View style={styles.pillList}>
                {activeAccounts.map((acc) => {
                  const isSelected = accountId === acc.id;
                  return (
                    <TouchableOpacity
                      key={acc.id}
                      style={[styles.pill, isSelected && styles.pillSelected]}
                      onPress={() => setAccountId(acc.id)}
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

            {/* Transfer Destination */}
            {tx.type === 'TRANSFER' && (
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>DESTINATION ACCOUNT (TO)</Text>
                <View style={styles.pillList}>
                  {activeAccounts
                    .filter((acc) => acc.id !== accountId)
                    .map((acc) => {
                      const isSelected = toAccountId === acc.id;
                      return (
                        <TouchableOpacity
                          key={acc.id}
                          style={[styles.pill, isSelected && styles.pillSelected]}
                          onPress={() => setToAccountId(acc.id)}
                          activeOpacity={0.8}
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
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </View>
            )}

            {/* Category */}
            {tx.type !== 'TRANSFER' && (
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>CATEGORY</Text>
                <View style={styles.pillList}>
                  {relevantCategories.map((cat) => {
                    const isSelected = categoryId === cat.id;
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        style={[styles.pill, isSelected && styles.pillSelected]}
                        onPress={() => setCategoryId(cat.id)}
                        activeOpacity={0.8}
                      >
                        <View style={[styles.pillIconBox, isSelected && styles.pillIconBoxSelected]}>
                          <Ionicons
                            name={(cat.iconName as any) || 'pricetag-outline'}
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
                          {cat.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Note */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>NOTE (OPTIONAL)</Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                value={note}
                onChangeText={setNote}
                multiline
              />
            </View>

            {/* Submit */}
            <TouchableOpacity
              style={[styles.saveButton, isSubmitting && styles.buttonDisabled]}
              onPress={handleUpdate}
              disabled={isSubmitting}
              activeOpacity={0.85}
            >
              <Text style={styles.saveButtonText}>
                {isSubmitting ? 'Saving...' : 'Save Changes'}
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
