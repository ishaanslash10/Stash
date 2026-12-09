import React, { useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { FontFamily } from '@/constants/fonts';
import { BorderRadius, Colors, Spacing } from '@/constants/theme';
import { useFinancial } from '@/context/FinancialContext';
import { PersonOpenSplitSummary } from '@/domain/models';
import { BottomSheetModal } from './BottomSheetModal';
import { ScalePressable } from './ScalePressable';
import { TablerIcon } from './TablerIcon';

interface SplitSettlementSheetProps {
  summary: PersonOpenSplitSummary | null;
  visible: boolean;
  onClose: () => void;
  onMarkSettled: (personName: string) => Promise<void>;
}

/**
 * Bottom sheet opened from the Activity "Owed to you" strip showing linked open expenses
 * for a friend and a primary #C5F277 "Mark Settled" action.
 */
export const SplitSettlementSheet: React.FC<SplitSettlementSheetProps> = ({
  summary,
  visible,
  onClose,
  onMarkSettled,
}) => {
  const { formatMoney, t } = useFinancial();
  const [busy, setBusy] = useState(false);

  if (!summary) {
    return null;
  }

  const handleMarkSettled = async (requestClose: () => void) => {
    if (busy) return;
    try {
      setBusy(true);
      await onMarkSettled(summary.personName);
      requestClose();
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheetModal visible={visible} onClose={onClose} sheetStyle={{ maxWidth: 480 }}>
      {(requestClose) => (
        <View style={styles.container}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.headerTextWrap}>
              <Text style={styles.title}>
                {t('split.sheetTitle', { person: summary.personName })}
              </Text>
              <Text style={styles.totalOwedText}>
                {t('split.sheetTotalOwed', { amount: formatMoney(summary.totalOwedPaise) })}
              </Text>
            </View>
            <ScalePressable
              activeScale={0.9}
              onPress={requestClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
            >
              <TablerIcon name="x" size={18} color={Colors.textPrimary} />
            </ScalePressable>
          </View>

          {/* Linked Expenses */}
          <ScrollView
            style={styles.itemsScroll}
            contentContainerStyle={styles.itemsContent}
            showsVerticalScrollIndicator={false}
          >
            {summary.items.map((item) => (
              <View key={item.split.id} style={styles.expenseCard}>
                <View style={styles.expenseTopRow}>
                  <Text numberOfLines={1} style={styles.expenseDesc}>
                    {item.expenseDescription}
                  </Text>
                  <Text style={styles.expenseRemaining}>{formatMoney(item.remainingPaise)}</Text>
                </View>
                <Text style={styles.expenseMeta}>
                  {item.expenseCategoryName ? `${item.expenseCategoryName} · ` : ''}
                  {item.expenseDate}
                </Text>
                <Text style={styles.splitMeta}>
                  {t('split.sheetSplitMeta', {
                    total: formatMoney(item.split.totalAmountPaise),
                    share: formatMoney(item.split.friendShareAmountPaise),
                  })}
                </Text>
                {item.split.settledAmountPaise > 0 ? (
                  <Text style={styles.partialMeta}>
                    {t('split.sheetPartialMeta', {
                      settled: formatMoney(item.split.settledAmountPaise),
                      remaining: formatMoney(item.remainingPaise),
                    })}
                  </Text>
                ) : null}
              </View>
            ))}
          </ScrollView>

          {/* Primary Action */}
          <ScalePressable
            disabled={busy}
            activeScale={0.97}
            onPress={() => void handleMarkSettled(requestClose)}
            style={[styles.markSettledBtn, busy && styles.disabled]}
          >
            <TablerIcon name="check" size={18} color={Colors.cardBackground} stroke={2.4} />
            <Text style={styles.markSettledBtnText}>
              {busy ? t('common.saving') : t('split.markSettledBtn')}
            </Text>
          </ScalePressable>
        </View>
      )}
    </BottomSheetModal>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.cardBackground,
    borderTopLeftRadius: BorderRadius.card,
    borderTopRightRadius: BorderRadius.card,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xxxl,
    gap: Spacing.lg,
    maxHeight: '82%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  headerTextWrap: {
    flex: 1,
    gap: 4,
  },
  title: {
    fontSize: 20,
    fontFamily: FontFamily.bold,
    color: Colors.textPrimary,
  },
  totalOwedText: {
    fontSize: 15,
    fontFamily: FontFamily.bold,
    color: Colors.accent,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemsScroll: {
    maxHeight: 300,
  },
  itemsContent: {
    gap: Spacing.sm,
  },
  expenseCard: {
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    padding: Spacing.md,
    gap: 4,
  },
  expenseTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  expenseDesc: {
    flex: 1,
    fontSize: 15,
    fontFamily: FontFamily.bold,
    color: Colors.textPrimary,
  },
  expenseRemaining: {
    fontSize: 15,
    fontFamily: FontFamily.bold,
    color: Colors.accent,
  },
  expenseMeta: {
    fontSize: 12,
    fontFamily: FontFamily.medium,
    color: Colors.textSecondary,
  },
  splitMeta: {
    fontSize: 12,
    fontFamily: FontFamily.medium,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  partialMeta: {
    fontSize: 12,
    fontFamily: FontFamily.semiBold,
    color: Colors.accent,
  },
  markSettledBtn: {
    height: 52,
    borderRadius: BorderRadius.pill,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
  },
  markSettledBtnText: {
    fontSize: 16,
    fontFamily: FontFamily.extraBold,
    color: Colors.cardBackground,
  },
  disabled: {
    opacity: 0.6,
  },
});
