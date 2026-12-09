import React, { useEffect, useState } from 'react';
import {
  Alert,
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { FontFamily } from '@/constants/fonts';
import { BottomSheetModal } from '@/components/BottomSheetModal';
import { OthersDetailsCard } from '@/components/OthersDetailsCard';
import { RepaymentMatchBanner } from '@/components/RepaymentMatchBanner';
import { ScalePressable } from '@/components/ScalePressable';
import { getSelectableAccounts } from '@/domain/accountAvailability';
import {
  buildSelectableCategoryOptions,
  resolveCategorySelectionForSave,
  SelectableCategoryOption,
} from '@/domain/categoryOptions';
import { PendingTransaction } from '@/domain/models';
import { matchOpenSplitForPerson } from '@/domain/splitMatching';
import { useFinancial } from '@/context/FinancialContext';
import { resolveCategoryIcon } from './StashNativeScreens';
import { TablerIcon } from './TablerIcon';
import { triggerEaseInOutLayout } from '@/utils/animations';

const lime = '#c5f277';
const dark = '#0b0b0f';
const card = '#19191f';
const muted = '#747480';
const divider = '#33333b';
const danger = '#ff7474';

interface QuickCategorizeFormProps {
  item: PendingTransaction;
  queueIndex: number;
  queueTotal: number;
  slideDirection: 1 | -1;
  onSelectSibling: (pendingId: string, direction: 1 | -1) => void;
  onWillAdvance: () => void;
  onClose: () => void;
}

const QuickCategorizeForm: React.FC<QuickCategorizeFormProps> = ({
  item,
  queueIndex,
  queueTotal,
  slideDirection,
  onSelectSibling,
  onWillAdvance,
  onClose,
}) => {
  const {
    accounts,
    categories,
    customCategories,
    openSplitSummaries,
    formatMoney,
    approvePendingTransaction,
    dismissPendingTransaction,
    deleteCustomCategory,
    pendingTransactions,
    t,
  } = useFinancial();

  const txMode = item.parsedType === 'INCOME' ? 'income' : 'expense';
  const selectableAccounts = getSelectableAccounts(accounts);
  const categoryOptions = buildSelectableCategoryOptions({
    categories,
    customCategories,
    mode: txMode,
  });

  const [description, setDescription] = useState(item.parsedMerchant);
  const [selectedAccountId, setSelectedAccountId] = useState(() => {
    if (
      item.suggestedAccountId &&
      selectableAccounts.some((acc) => acc.id === item.suggestedAccountId)
    ) {
      return item.suggestedAccountId;
    }
    return selectableAccounts.find((a) => a.type === 'BANK')?.id ?? selectableAccounts[0]?.id ?? '';
  });
  const [selectedCategoryKey, setSelectedCategoryKey] = useState(() => {
    if (
      item.suggestedCategoryId &&
      categoryOptions.some((opt) => opt.key === item.suggestedCategoryId)
    ) {
      return item.suggestedCategoryId;
    }
    return categoryOptions[0]?.key ?? '';
  });
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [specificLabel, setSpecificLabel] = useState('');
  const [settledSplitPersonKey, setSettledSplitPersonKey] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [itemOpacity] = useState(() => new Animated.Value(0));
  const [itemTranslateX] = useState(() => new Animated.Value(slideDirection * 24));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(itemOpacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(itemTranslateX, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ]).start();
  }, [itemOpacity, itemTranslateX]);

  const selectedOption =
    categoryOptions.find((opt) => opt.key === selectedCategoryKey) ??
    categoryOptions.find((opt) => opt.categoryId === selectedCategoryKey);

  const repaymentMatch =
    item.parsedType === 'INCOME'
      ? matchOpenSplitForPerson(
          [specificLabel, description, item.parsedMerchant, item.rawText],
          openSplitSummaries
        )
      : null;
  const isSettlingMatch = Boolean(
    repaymentMatch && settledSplitPersonKey === repaymentMatch.summary.personKey
  );

  const handleSelectCategory = (key: string) => {
    triggerEaseInOutLayout();
    setSelectedCategoryKey(key);
  };

  const handleDeleteCustomCategory = (opt: SelectableCategoryOption) => {
    if (!opt.customCategoryId) return;
    Alert.alert(
      t('tx.deleteCustomCategoryTitle', { name: opt.label }),
      t('tx.deleteCustomCategoryMsg', { name: opt.label }),
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: () => {
            void deleteCustomCategory(opt.customCategoryId!)
              .then(() => {
                if (selectedCategoryKey === opt.key) {
                  setSelectedCategoryKey('cat-other');
                }
              })
              .catch((err: any) =>
                Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'))
              );
          },
        },
      ]
    );
  };

  const handleApprove = async () => {
    if (busy) return;
    if (!selectedAccountId) {
      Alert.alert(t('pending.missingAccountTitle'), t('pending.missingAccountMsg'));
      return;
    }
    const resolvedSelection = resolveCategorySelectionForSave({
      selectedOptionKey: selectedCategoryKey,
      options: categoryOptions,
      customCategoryInput: customCategoryName,
      specificLabelInput: specificLabel,
      mode: txMode,
    });
    if (item.parsedType === 'EXPENSE' && !resolvedSelection.categoryId) {
      Alert.alert(t('pending.missingCategoryTitle'), t('pending.missingCategoryMsg'));
      return;
    }

    try {
      setBusy(true);
      onWillAdvance();
      await approvePendingTransaction({
        pendingId: item.id,
        accountId: selectedAccountId,
        categoryId: resolvedSelection.categoryId || undefined,
        customCategoryId: resolvedSelection.customCategoryId,
        customCategoryName:
          resolvedSelection.customCategoryNameToPersist ?? resolvedSelection.customCategoryName,
        specificLabel: resolvedSelection.specificLabel,
        description:
          description.trim() ||
          resolvedSelection.specificLabel ||
          item.parsedMerchant,
        settleSplitPersonName:
          isSettlingMatch && repaymentMatch ? repaymentMatch.summary.personName : undefined,
      });
    } catch (err: any) {
      Alert.alert(t('pending.actionFailed'), err?.message || t('common.tryAgainLater'));
    } finally {
      setBusy(false);
    }
  };

  const handleDismiss = async () => {
    if (busy) return;
    try {
      setBusy(true);
      onWillAdvance();
      await dismissPendingTransaction(item.id);
    } catch (err: any) {
      Alert.alert(t('pending.actionFailed'), err?.message || t('common.tryAgainLater'));
    } finally {
      setBusy(false);
    }
  };

  const cycleQueue = (delta: -1 | 1) => {
    if (queueTotal <= 1) return;
    const nextIdx = (queueIndex + delta + queueTotal) % queueTotal;
    const target = pendingTransactions[nextIdx];
    if (target) onSelectSibling(target.id, delta);
  };

  return (
    <View style={styles.sheetBody}>
      {/* Modal Header */}
      <View style={styles.headerRow}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={styles.modalTitle}>
          {t('pending.modalTitle')}
        </Text>
        <View style={styles.headerActions}>
          {queueTotal > 1 && (
            <View style={styles.queueNav}>
              <ScalePressable
                activeScale={0.9}
                onPress={() => cycleQueue(-1)}
                hitSlop={8}
                accessibilityRole="button"
              >
                <TablerIcon name="chevron-left" size={16} color={lime} />
              </ScalePressable>
              <Text style={styles.queueCounter}>
                {t('pending.queueProgress', { current: queueIndex + 1, total: queueTotal })}
              </Text>
              <ScalePressable
                activeScale={0.9}
                onPress={() => cycleQueue(1)}
                hitSlop={8}
                accessibilityRole="button"
              >
                <TablerIcon name="chevron-right" size={16} color={lime} />
              </ScalePressable>
            </View>
          )}
          <ScalePressable onPress={onClose} hitSlop={8} style={styles.closeBtn}>
            <Text style={styles.closeBtnText}>{t('common.close')}</Text>
          </ScalePressable>
        </View>
      </View>

      <Animated.View
        style={{
          flexShrink: 1,
          opacity: itemOpacity,
          transform: [{ translateX: itemTranslateX }],
        }}
      >
        <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Summary Card */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTopRow}>
            <Text numberOfLines={1} style={styles.sourceText}>
              {t('pending.sourceFrom', { source: item.sourceApp })} · {item.detectedDate}
            </Text>
            <View style={styles.typePill}>
              <Text style={styles.typePillText}>
                {t(item.parsedType === 'INCOME' ? 'common.income' : 'common.expense')}
              </Text>
            </View>
          </View>
          <Text style={styles.amountText}>{formatMoney(item.parsedAmountPaise)}</Text>

          <ScalePressable
            activeScale={0.96}
            onPress={() => {
              triggerEaseInOutLayout();
              setShowRaw((prev) => !prev);
            }}
            style={styles.rawToggle}
          >
            <Text style={styles.rawToggleText}>
              {showRaw ? t('pending.rawPreviewHide') : t('pending.rawPreviewShow')}
            </Text>
          </ScalePressable>

          {showRaw && (
            <View style={styles.rawBox}>
              {item.rawTitle ? <Text style={styles.rawTitle}>{item.rawTitle}</Text> : null}
              <Text style={styles.rawBody}>{item.rawText}</Text>
            </View>
          )}
        </View>

        {/* Merchant / Description */}
        <View style={styles.section}>
          <Text style={styles.fieldLabel}>{t('pending.merchantLabel')}</Text>
          <TextInput
            value={description}
            onChangeText={setDescription}
            style={styles.textInput}
            placeholder={item.parsedMerchant}
            placeholderTextColor={muted}
          />
        </View>

        {/* Category One-Tap Chips */}
        <View style={styles.section}>
          <Text style={styles.fieldLabel}>{t('pending.categoryLabel')}</Text>
          <View style={styles.chipsWrap}>
            {categoryOptions.map((opt) => {
              const selected = selectedCategoryKey === opt.key;
              return (
                <ScalePressable
                  key={opt.key}
                  activeScale={0.96}
                  onPress={() => handleSelectCategory(opt.key)}
                  onLongPress={
                    opt.isCustom ? () => handleDeleteCustomCategory(opt) : undefined
                  }
                  style={[styles.chip, selected && styles.chipSelected]}
                >
                  <TablerIcon
                    name={opt.isCustom ? 'tag' : resolveCategoryIcon(opt.iconName, opt.label, 'receipt')}
                    size={16}
                    color={selected ? card : lime}
                    stroke={2}
                  />
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {opt.label}
                  </Text>
                  {opt.isCustom ? (
                    <ScalePressable
                      activeScale={0.9}
                      hitSlop={6}
                      onPress={(e) => {
                        e.stopPropagation();
                        handleDeleteCustomCategory(opt);
                      }}
                      style={styles.chipRemoveBtn}
                    >
                      <TablerIcon
                        name="x"
                        size={12}
                        color={selected ? card : muted}
                        stroke={2.5}
                      />
                    </ScalePressable>
                  ) : null}
                </ScalePressable>
              );
            })}
          </View>
          <OthersDetailsCard
            showCustomCategoryInput={Boolean(selectedOption?.isOther)}
            showSpecificLabelInput={Boolean(selectedOption?.isOther || selectedOption?.isCustom)}
            customCategoryName={customCategoryName}
            onChangeCustomCategoryName={setCustomCategoryName}
            specificLabel={specificLabel}
            onChangeSpecificLabel={setSpecificLabel}
          />
        </View>

        {/* Account One-Tap Chips */}
        <View style={styles.section}>
          <Text style={styles.fieldLabel}>{t('pending.accountLabel')}</Text>
          <View style={styles.chipsWrap}>
            {selectableAccounts.map((acc) => {
              const selected = selectedAccountId === acc.id;
              return (
                <ScalePressable
                  key={acc.id}
                  activeScale={0.96}
                  onPress={() => setSelectedAccountId(acc.id)}
                  style={[styles.chip, selected && styles.chipSelected]}
                >
                  <TablerIcon
                    name={acc.type === 'CASH' ? 'pig-money' : 'building-bank'}
                    size={16}
                    color={selected ? card : lime}
                    stroke={2}
                  />
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {acc.name}
                  </Text>
                </ScalePressable>
              );
            })}
          </View>
        </View>
        </ScrollView>
      </Animated.View>

      {item.parsedType === 'INCOME' && (
        <RepaymentMatchBanner
          match={repaymentMatch}
          incomeAmountPaise={item.parsedAmountPaise}
          settled={isSettlingMatch}
          onToggleSettle={() => {
            if (!repaymentMatch) return;
            triggerEaseInOutLayout();
            setSettledSplitPersonKey((prev) =>
              prev === repaymentMatch.summary.personKey ? null : repaymentMatch.summary.personKey
            );
          }}
          containerStyle={{ marginTop: 10 }}
        />
      )}

      {/* Primary / Secondary Actions */}
      <View style={styles.footerRow}>
        <ScalePressable
          disabled={busy}
          onPress={() => void handleDismiss()}
          style={[styles.dismissBtn, busy && styles.disabled]}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
            style={styles.dismissBtnText}
          >
            {t('pending.dismissButton')}
          </Text>
        </ScalePressable>
        <ScalePressable
          disabled={busy}
          onPress={() => void handleApprove()}
          style={[styles.approveBtn, busy && styles.disabled]}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.78}
            style={styles.approveBtnText}
          >
            {busy ? t('common.saving') : t('pending.approveButton')}
          </Text>
        </ScalePressable>
      </View>
    </View>
  );
};

/** Global Quick Categorize modal rendered in RootLayout for reviewing auto-captured transactions. */
export function QuickCategorizeModal() {
  const {
    pendingTransactions,
    isQuickCategorizeOpen,
    activePendingId,
    openQuickCategorize,
    closeQuickCategorize,
  } = useFinancial();

  const [navDirection, setNavDirection] = useState<1 | -1>(1);

  const matchedIndex = activePendingId
    ? pendingTransactions.findIndex((item) => item.id === activePendingId)
    : 0;
  const safeIndex = matchedIndex >= 0 ? matchedIndex : 0;
  const activeItem = pendingTransactions[safeIndex];
  const visible = isQuickCategorizeOpen && Boolean(activeItem);

  return (
    <BottomSheetModal visible={visible} onClose={closeQuickCategorize} sheetStyle={styles.sheetContainer}>
      {(requestClose) =>
        activeItem ? (
          <QuickCategorizeForm
            key={activeItem.id}
            item={activeItem}
            queueIndex={safeIndex}
            queueTotal={pendingTransactions.length}
            slideDirection={navDirection}
            onSelectSibling={(id, dir) => {
              setNavDirection(dir);
              openQuickCategorize(id);
            }}
            onWillAdvance={() => setNavDirection(1)}
            onClose={requestClose}
          />
        ) : null
      }
    </BottomSheetModal>
  );
}

const styles = StyleSheet.create({
  sheetContainer: {
    maxHeight: '86%',
  },
  sheetBody: {
    width: '100%',
    maxHeight: '100%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  modalTitle: {
    flex: 1,
    fontFamily: FontFamily.extraBold,
    fontSize: 22,
    color: lime,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  queueNav: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: card,
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  queueCounter: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#fff',
  },
  closeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 9999,
    backgroundColor: card,
  },
  closeBtnText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 12,
    color: muted,
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    paddingBottom: 12,
  },
  summaryCard: {
    backgroundColor: card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: divider,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sourceText: {
    flex: 1,
    fontFamily: FontFamily.medium,
    fontSize: 12,
    color: muted,
  },
  typePill: {
    backgroundColor: 'rgba(197, 242, 119, 0.14)',
    borderRadius: 9999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  typePillText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: lime,
  },
  amountText: {
    marginTop: 8,
    fontFamily: FontFamily.extraBold,
    fontSize: 32,
    color: lime,
  },
  rawToggle: {
    marginTop: 10,
    alignSelf: 'flex-start',
  },
  rawToggleText: {
    fontFamily: FontFamily.medium,
    fontSize: 12,
    color: lime,
  },
  rawBox: {
    marginTop: 8,
    backgroundColor: dark,
    borderRadius: 10,
    padding: 10,
    gap: 4,
  },
  rawTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#fff',
  },
  rawBody: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: muted,
  },
  section: {
    marginTop: 16,
  },
  fieldLabel: {
    marginBottom: 8,
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: muted,
  },
  textInput: {
    height: 46,
    borderRadius: 12,
    backgroundColor: card,
    paddingHorizontal: 14,
    fontFamily: FontFamily.semiBold,
    fontSize: 15,
    color: '#fff',
    borderWidth: 1,
    borderColor: divider,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: card,
    borderWidth: 1,
    borderColor: divider,
  },
  chipSelected: {
    backgroundColor: lime,
    borderColor: lime,
  },
  chipText: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
    color: '#fff',
  },
  chipTextSelected: {
    color: card,
  },
  chipRemoveBtn: {
    marginLeft: 2,
    padding: 2,
    borderRadius: 9999,
  },
  footerRow: {
    marginTop: 14,
    flexDirection: 'row',
    gap: 12,
  },
  dismissBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: card,
    borderWidth: 1,
    borderColor: divider,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  dismissBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 15,
    color: danger,
  },
  approveBtn: {
    flex: 1.5,
    height: 48,
    borderRadius: 24,
    backgroundColor: lime,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  approveBtnText: {
    fontFamily: FontFamily.extraBold,
    fontSize: 15,
    color: card,
  },
  disabled: {
    opacity: 0.55,
  },
});
