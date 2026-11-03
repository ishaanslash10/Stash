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
import { router } from 'expo-router';
import { Colors, MaxContentWidth } from '@/constants/theme';
import { useFinancial } from '@/context/FinancialContext';
import { AccountType } from '@/domain/models';
import { parseCurrencyInput } from '@/domain/money';
import { Ionicons } from '@expo/vector-icons';

const ACCOUNT_TYPES: { type: AccountType; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { type: 'BANK', label: 'Bank Account', icon: 'business-outline' },
  { type: 'CASH', label: 'Cash / Wallet', icon: 'cash-outline' },
  { type: 'SAVINGS', label: 'Savings', icon: 'shield-checkmark-outline' },
  { type: 'CREDIT', label: 'Credit Card', icon: 'card-outline' },
  { type: 'OTHER', label: 'Other', icon: 'wallet-outline' },
];

export default function AddAccountScreen() {
  const { createAccount } = useFinancial();

  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('BANK');
  const [openingBalance, setOpeningBalance] = useState('');
  const [description, setDescription] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Required', 'Please enter an account name.');
      return;
    }
    const paise = parseCurrencyInput(openingBalance || '0');

    try {
      setIsSubmitting(true);
      await createAccount({
        name: name.trim(),
        type,
        openingBalancePaise: paise,
        description: description.trim() || undefined,
      });
      router.back();
    } catch (err: any) {
      Alert.alert('Error', err.message);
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
              <Text style={styles.headerTitle}>New Account</Text>
              <Text style={styles.headerSubtitle}>ADD FINANCIAL SOURCE</Text>
            </View>
            <View style={{ width: 40 }} />
          </View>

          <ScrollView
            contentContainerStyle={styles.formContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Account Name */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>ACCOUNT NAME</Text>
              <TextInput
                style={styles.textInput}
                placeholder="e.g. HDFC Salary, Cash in Pocket"
                placeholderTextColor={Colors.textSecondary}
                value={name}
                onChangeText={setName}
                autoFocus
              />
            </View>

            {/* Account Type Selector */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>ACCOUNT TYPE</Text>
              <View style={styles.typeGrid}>
                {ACCOUNT_TYPES.map((t) => {
                  const isSelected = type === t.type;
                  return (
                    <TouchableOpacity
                      key={t.type}
                      style={[styles.typeTile, isSelected && styles.typeTileSelected]}
                      onPress={() => setType(t.type)}
                      activeOpacity={0.8}
                    >
                      <View style={[styles.typeIconBox, isSelected && styles.typeIconBoxSelected]}>
                        <Ionicons
                          name={t.icon}
                          size={18}
                          color={isSelected ? Colors.background : Colors.accent}
                        />
                      </View>
                      <Text style={[styles.typeTileText, isSelected && styles.typeTileTextSelected]}>
                        {t.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Opening Balance */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>STARTING BALANCE (₹)</Text>
              <View style={styles.amountInputRow}>
                <Text style={styles.currencyPrefix}>₹</Text>
                <TextInput
                  style={styles.amountInput}
                  keyboardType="numeric"
                  placeholder="0.00"
                  placeholderTextColor={Colors.textSecondary}
                  value={openingBalance}
                  onChangeText={setOpeningBalance}
                />
              </View>
            </View>

            {/* Description */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>NOTE / DESCRIPTION (OPTIONAL)</Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                placeholder="Brief note about this account..."
                placeholderTextColor={Colors.textSecondary}
                value={description}
                onChangeText={setDescription}
                multiline
              />
            </View>

            {/* Save Button */}
            <TouchableOpacity
              style={[styles.saveButton, isSubmitting && styles.buttonDisabled]}
              onPress={handleSave}
              disabled={isSubmitting}
              activeOpacity={0.85}
            >
              <Text style={styles.saveButtonText}>
                {isSubmitting ? 'Creating...' : 'Create Account'}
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
    alignItems: 'center',
    justifyContent: 'space-between',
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
    height: 80,
    textAlignVertical: 'top',
  },
  typeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  typeTile: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.cardBackground,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 8,
  },
  typeTileSelected: {
    backgroundColor: Colors.accent,
  },
  typeIconBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: '#23232C',
    justifyContent: 'center',
    alignItems: 'center',
  },
  typeIconBoxSelected: {
    backgroundColor: '#95C93D',
  },
  typeTileText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  typeTileTextSelected: {
    color: Colors.background,
    fontWeight: '700',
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
