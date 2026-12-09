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
import { TranslationKey } from '@/constants/i18n';
import { ScreenEntranceContainer } from '@/components/AnimatedContainers';
import { ScalePressable } from '@/components/ScalePressable';
import { useFinancial } from '@/context/FinancialContext';
import { AccountType } from '@/domain/models';
import { Ionicons } from '@expo/vector-icons';

const ACCOUNT_TYPES: { type: AccountType; labelKey: TranslationKey; icon: keyof typeof Ionicons.glyphMap }[] = [
  { type: 'BANK', labelKey: 'accounts.typeBank', icon: 'business-outline' },
  { type: 'CASH', labelKey: 'accounts.typeCash', icon: 'cash-outline' },
  { type: 'SAVINGS', labelKey: 'accounts.typeSavings', icon: 'shield-checkmark-outline' },
  { type: 'CREDIT', labelKey: 'accounts.typeCredit', icon: 'card-outline' },
  { type: 'OTHER', labelKey: 'accounts.typeOther', icon: 'wallet-outline' },
];

export default function EditAccountScreen() {
  const params = useLocalSearchParams<{ id?: string }>();
  const accountId = params.id;

  const { accounts, updateAccount, currencySymbol, toBasePaise, toInputAmount, t } = useFinancial();
  const account = accounts.find((a) => a.id === accountId);

  const [name, setName] = useState(() => account?.name || '');
  const [type, setType] = useState<AccountType>(() => account?.type || 'BANK');
  const [openingBalance, setOpeningBalance] = useState(() =>
    account ? toInputAmount(account.openingBalancePaise) : '0'
  );
  const [description, setDescription] = useState(() => account?.description || '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!account) {
    return (
      <View style={[styles.screenWrapper, { justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: Colors.textSecondary, fontSize: 16 }}>{t('accounts.notFound')}</Text>
        <ScalePressable onPress={() => router.back()} style={{ marginTop: 16 }}>
          <Text style={{ color: Colors.accent, fontWeight: '700' }}>{t('common.goBack')}</Text>
        </ScalePressable>
      </View>
    );
  }

  const handleUpdate = async () => {
    if (!name.trim()) {
      Alert.alert(t('common.required'), t('accounts.enterName'));
      return;
    }
    const paise = toBasePaise(openingBalance);

    try {
      setIsSubmitting(true);
      await updateAccount(account.id, {
        name: name.trim(),
        type,
        openingBalancePaise: paise,
        description: description.trim() || undefined,
        isArchived: account.isArchived,
      });
      router.back();
    } catch (err: any) {
      Alert.alert(t('common.error'), err.message);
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
              <Text style={styles.headerTitle}>{t('accounts.editTitle')}</Text>
              <Text style={styles.headerSubtitle}>{t('accounts.editSubtitle')}</Text>
            </View>
            <View style={{ width: 40 }} />
          </View>

          <ScrollView
            contentContainerStyle={styles.formContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Account Name */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('accounts.nameLabel')}</Text>
              <TextInput
                style={styles.textInput}
                value={name}
                onChangeText={setName}
              />
            </View>

            {/* Account Type Selector */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('accounts.typeLabel')}</Text>
              <View style={styles.typeGrid}>
                {ACCOUNT_TYPES.map((item) => {
                  const isSelected = type === item.type;
                  return (
                    <ScalePressable
                      key={item.type}
                      activeScale={0.96}
                      style={[styles.typeTile, isSelected && styles.typeTileSelected]}
                      onPress={() => setType(item.type)}
                    >
                      <View style={[styles.typeIconBox, isSelected && styles.typeIconBoxSelected]}>
                        <Ionicons
                          name={item.icon}
                          size={18}
                          color={isSelected ? Colors.background : Colors.accent}
                        />
                      </View>
                      <Text style={[styles.typeTileText, isSelected && styles.typeTileTextSelected]}>
                        {t(item.labelKey)}
                      </Text>
                    </ScalePressable>
                  );
                })}
              </View>
            </View>

            {/* Opening Balance */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('accounts.openingBalanceLabel', { symbol: currencySymbol })}</Text>
              <View style={styles.amountInputRow}>
                <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                <TextInput
                  style={styles.amountInput}
                  keyboardType="numeric"
                  value={openingBalance}
                  onChangeText={setOpeningBalance}
                />
              </View>
            </View>

            {/* Description */}
            <View style={styles.fieldGroup}>
              <Text style={styles.fieldLabel}>{t('accounts.noteLabel')}</Text>
              <TextInput
                style={[styles.textInput, styles.textArea]}
                value={description}
                onChangeText={setDescription}
                multiline
              />
            </View>

            {/* Save Button */}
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
