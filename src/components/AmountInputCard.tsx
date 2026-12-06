import { FontFamily } from '@/constants/fonts';
import React from 'react';
import { View, Text, StyleSheet, TextInput, StyleProp, ViewStyle } from 'react-native';
import { Colors } from '@/constants/theme';
import { useFinancial } from '@/context/FinancialContext';

interface AmountInputCardProps {
  label?: string;
  value: string;
  onChangeText: (val: string) => void;
  placeholder?: string;
  currencySymbol?: string;
  containerStyle?: StyleProp<ViewStyle>;
  frameReference?: boolean;
}

export const AmountInputCard: React.FC<AmountInputCardProps> = ({
  label,
  value,
  onChangeText,
  placeholder = '0.00',
  currencySymbol,
  containerStyle,
  frameReference = false,
}) => {
  const { currencySymbol: activeCurrencySymbol, t } = useFinancial();
  const displaySymbol = currencySymbol ?? activeCurrencySymbol;
  const displayLabel = label === undefined ? t('tx.addAmount') : label;
  return (
    <View style={[styles.container, containerStyle]}>
      {displayLabel ? <Text style={styles.label}>{displayLabel}</Text> : null}
      <View style={[styles.card, frameReference && styles.frameCard]}>
        <Text style={[styles.currencySymbol, frameReference && styles.frameCurrencySymbol]}>{displaySymbol}</Text>
        <TextInput
          style={[styles.input, frameReference && styles.frameInput]}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={Colors.textSecondary}
          keyboardType="decimal-pad"
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: 45,
  },
  label: {
    fontSize: 15,
    fontFamily: FontFamily.bold,
    fontWeight: 'normal',
    color: Colors.textSecondary,
    marginBottom: 2,
  },
  card: {
    height: 74,
    backgroundColor: Colors.cardBackground,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  frameCard: {
    paddingHorizontal: 24,
  },
  currencySymbol: {
    fontSize: 48,
    fontFamily: FontFamily.extraBold,
    fontWeight: 'normal',
    color: Colors.accent,
    marginRight: 20,
  },
  frameCurrencySymbol: {
    fontFamily: FontFamily.extraBold,
    marginRight: 20,
  },
  input: {
    flex: 1,
    fontSize: 48,
    fontFamily: FontFamily.extraBold,
    fontWeight: 'normal',
    color: Colors.white,
    paddingVertical: 0,
  },
  frameInput: {
    fontFamily: FontFamily.extraBold,
  },
});
