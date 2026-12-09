import { FontFamily } from '@/constants/fonts';
import React from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { Colors } from '@/constants/theme';
import { Account } from '@/domain/models';
import { getSelectableAccounts } from '@/domain/accountAvailability';
import { FigmaIcon } from '@/components/FigmaIcon';
import { ScalePressable } from '@/components/ScalePressable';

interface AccountSelectGridProps {
  label?: string;
  accounts: Account[];
  selectedAccountId: string;
  onSelectAccount: (id: string) => void;
  excludeAccountId?: string;
  containerStyle?: StyleProp<ViewStyle>;
  frameReference?: boolean;
}

export const AccountSelectGrid: React.FC<AccountSelectGridProps> = ({
  label = 'Select Stash',
  accounts,
  selectedAccountId,
  onSelectAccount,
  excludeAccountId,
  containerStyle,
  frameReference = false,
}) => {
  const displayAccounts = getSelectableAccounts(accounts)
    .filter((a) => a.id !== excludeAccountId)
    .slice()
    .sort((a, b) => Number(b.type === 'BANK') - Number(a.type === 'BANK'))
    .slice(0, 2);

  const renderIcon = (type: Account['type'], isSelected: boolean) => {
    const iconColor = isSelected ? '#19191f' : Colors.accent;
    if (type === 'BANK') {
      return <FigmaIcon name="bank" size={25} color={iconColor} />;
    }
    return <FigmaIcon name="wallet" size={25} color={iconColor} />;
  };

  return (
    <View style={[styles.container, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      <View style={[styles.grid, frameReference && styles.frameGrid]}>
        {displayAccounts.map((acc) => {
          const isSelected = acc.id === selectedAccountId;
          return (
            <ScalePressable
              key={acc.id}
              activeScale={0.96}
              style={[
                styles.accountCard,
                frameReference && styles.frameAccountCard,
                isSelected ? styles.cardSelected : styles.cardUnselected,
              ]}
              onPress={() => onSelectAccount(acc.id)}
            >
              <View style={[styles.iconWrapper, frameReference && acc.type !== 'BANK' && styles.frameWalletIconWrapper]}>
                {renderIcon(acc.type, isSelected)}
              </View>
              <Text
                style={[
                  styles.accountName,
                  isSelected ? styles.nameSelected : styles.nameUnselected,
                ]}
                numberOfLines={1}
              >
                {acc.name}
              </Text>
            </ScalePressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    marginBottom: 46,
  },
  label: {
    fontSize: 18,
    fontFamily: FontFamily.bold,
    fontWeight: 'normal',
    color: Colors.textSecondary,
    lineHeight: 18,
    marginBottom: 2,
  },
  grid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
    width: '100%',
  },
  frameGrid: {
    minHeight: 50,
  },
  accountCard: {
    flex: 1,
    height: 50,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderWidth: 0,
  },
  frameAccountCard: {
    paddingHorizontal: 12,
  },
  cardSelected: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  cardUnselected: {
    backgroundColor: Colors.cardBackground,
    borderColor: Colors.cardBorder,
  },
  iconWrapper: {
    marginRight: 8,
  },
  frameWalletIconWrapper: {
    marginRight: 8,
  },
  accountName: {
    fontSize: 16,
    fontFamily: FontFamily.bold,
    fontWeight: 'normal',
    flex: 1,
  },
  nameSelected: {
    color: '#19191f',
  },
  nameUnselected: {
    color: Colors.textSecondary,
  },
});
