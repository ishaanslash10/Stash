import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors } from '@/constants/theme';
import { Image } from 'expo-image';
import { QuickActionItem } from '@/data/mockHomeData';
import { FontFamily } from '@/constants/fonts';
import { ScalePressable } from '@/components/ScalePressable';

interface QuickActionsProps {
  actions: QuickActionItem[];
  onActionPress?: (actionId: string) => void;
}

export const QuickActions: React.FC<QuickActionsProps> = ({ actions, onActionPress }) => {
  const renderIcon = (action: QuickActionItem) => {
    const normId = action.id.toUpperCase();
    const assets: Record<string, number> = {
      INCOME: require('@/assets/images/home/action-income.svg'),
      EXPENSE: require('@/assets/images/home/action-expense.svg'),
      TRANSFER: require('@/assets/images/home/action-transfer.svg'),
    };
    return (
      <Image
        source={assets[normId]}
        style={[
          normId === 'TRANSFER' ? styles.transferIcon : styles.actionIcon,
          normId === 'EXPENSE' && styles.expenseIcon,
          { tintColor: '#111114' },
        ]}
        contentFit="contain"
      />
    );
  };

  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Quick Actions</Text>
      <View style={styles.container}>
        {actions.map((action) => (
          <ScalePressable
            key={action.id}
            activeScale={0.96}
            style={styles.actionCard}
            onPress={() => onActionPress?.(action.id)}
            accessibilityRole="button"
            accessibilityLabel={action.label}
          >
            <View style={styles.iconSquircle}>
              {renderIcon(action)}
            </View>
            <Text style={styles.label}>{action.label}</Text>
          </ScalePressable>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  section: {
    width: '100%',
    maxWidth: 347,
  },
  sectionTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 18,
    lineHeight: 22,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginBottom: 18,
  },
  container: {
    flexDirection: 'row',
    gap: 30,
    width: '100%',
  },
  actionCard: {
    flex: 1,
    height: 100,
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  iconSquircle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIcon: {
    width: 24,
    height: 24,
  },
  expenseIcon: {
    transform: [{ rotate: '180deg' }],
  },
  transferIcon: {
    width: 24,
    height: 24,
  },
  label: {
    fontFamily: FontFamily.bold,
    fontSize: 14,
    lineHeight: 17,
    fontWeight: '700',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
});
