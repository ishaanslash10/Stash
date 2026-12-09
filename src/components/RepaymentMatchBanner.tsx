import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FontFamily } from '@/constants/fonts';
import { BorderRadius, Colors, Spacing } from '@/constants/theme';
import { useFinancial } from '@/context/FinancialContext';
import { RepaymentMatch } from '@/domain/models';
import { ScalePressable } from './ScalePressable';
import { TablerIcon } from './TablerIcon';

interface RepaymentMatchBannerProps {
  match: RepaymentMatch | null;
  incomeAmountPaise: number;
  settled: boolean;
  onToggleSettle: () => void;
  containerStyle?: object;
}

/**
 * Conditional repayment matching banner displayed right above the primary Save button
 * on Add Income and Quick Categorize modal ONLY when the payer matches an open split.
 */
export const RepaymentMatchBanner: React.FC<RepaymentMatchBannerProps> = ({
  match,
  incomeAmountPaise,
  settled,
  onToggleSettle,
  containerStyle,
}) => {
  const { formatMoney, t } = useFinancial();

  if (!match) {
    return null;
  }

  const appliedAmountPaise =
    incomeAmountPaise > 0
      ? Math.min(incomeAmountPaise, match.summary.totalOwedPaise)
      : match.summary.totalOwedPaise;

  const message = settled
    ? t('split.repaymentApplied', {
        person: match.summary.personName,
        amount: formatMoney(appliedAmountPaise),
      })
    : t('split.repaymentBanner', {
        person: match.summary.personName,
        amount: formatMoney(match.summary.totalOwedPaise),
      });

  return (
    <View style={[styles.banner, settled && styles.bannerSettled, containerStyle]}>
      <View style={styles.leftRow}>
        <View style={styles.iconWrap}>
          <TablerIcon name="users" size={16} color={Colors.accent} />
        </View>
        <Text style={styles.bannerText}>{message}</Text>
      </View>
      <ScalePressable
        activeScale={0.94}
        onPress={onToggleSettle}
        style={[styles.settleBtn, settled && styles.settleBtnActive]}
        accessibilityRole="switch"
        accessibilityState={{ checked: settled }}
      >
        {settled ? <TablerIcon name="check" size={14} color={Colors.cardBackground} stroke={2.4} /> : null}
        <Text style={[styles.settleBtnText, settled && styles.settleBtnTextActive]}>
          {t(settled ? 'split.settlingAction' : 'split.settleAction')}
        </Text>
      </ScalePressable>
    </View>
  );
};

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: 'rgba(197, 242, 119, 0.35)',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  bannerSettled: {
    borderColor: Colors.accent,
    backgroundColor: '#1E2419',
  },
  leftRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconWrap: {
    width: 28,
    height: 28,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.accentDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: FontFamily.semiBold,
    color: Colors.textPrimary,
  },
  settleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.accent,
    backgroundColor: Colors.accentDim,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
  },
  settleBtnActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  settleBtnText: {
    fontSize: 13,
    fontFamily: FontFamily.bold,
    color: Colors.accent,
  },
  settleBtnTextActive: {
    color: Colors.cardBackground,
  },
});
