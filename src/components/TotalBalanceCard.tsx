import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors } from '@/constants/theme';
import { FontFamily } from '@/constants/fonts';

interface TotalBalanceCardProps {
  totalBalance: string;
  monthlySpending: string;
}

export const TotalBalanceCard: React.FC<TotalBalanceCardProps> = ({
  totalBalance,
  monthlySpending,
}) => {
  return (
    <View style={styles.card}>
      <Text style={styles.label}>TOTAL BALANCE</Text>
      <Text style={styles.balance}>{totalBalance}</Text>
      <Text style={styles.spendingRow}>{`Spent this month  ${monthlySpending}`}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 20,
    width: '100%',
    maxWidth: 347,
    paddingHorizontal: 22,
    paddingTop: 25,
    paddingBottom: 20,
  },
  label: {
    fontFamily: FontFamily.bold,
    fontSize: 15,
    lineHeight: 18,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  balance: {
    fontFamily: FontFamily.bold,
    fontSize: 32,
    lineHeight: 39,
    fontWeight: '700',
    color: Colors.accent,
    marginTop: 15,
  },
  spendingRow: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 41,
  },
});
