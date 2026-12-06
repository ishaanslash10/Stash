import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FontFamily } from '@/constants/fonts';
import { MaxContentWidth } from '@/constants/theme';
import { ScalePressable } from '@/components/ScalePressable';
import { getSelectableAccounts } from '@/domain/accountAvailability';
import { isCategoryCompatibleWithTransaction } from '@/domain/categoryCompatibility';
import { PendingTransaction } from '@/domain/models';
import { useFinancial } from '@/context/FinancialContext';
import { resolveCategoryIcon } from './StashNativeScreens';
import { TablerIcon } from './TablerIcon';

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
    formatMoney,
    approvePendingTransaction,
    dismissPendingTransaction,
    pendingTransactions,
    t,
  } = useFinancial();

  const selectableAccounts = getSelectableAccounts(accounts);
  const compatibleCategories = categories.filter((c) =>
    isCategoryCompatibleWithTransaction(c.type, item.parsedType)
  );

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
  const [selectedCategoryId, setSelectedCategoryId] = useState(() => {
    if (
      item.suggestedCategoryId &&
      compatibleCategories.some((cat) => cat.id === item.suggestedCategoryId)
    ) {
      return item.suggestedCategoryId;
    }
    return compatibleCategories[0]?.id ?? '';
  });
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

  const handleApprove = async () => {
    if (busy) return;
    if (!selectedAccountId) {
      Alert.alert(t('pending.missingAccountTitle'), t('pending.missingAccountMsg'));
      return;
    }
    if (item.parsedType === 'EXPENSE' && !selectedCategoryId) {
      Alert.alert(t('pending.missingCategoryTitle'), t('pending.missingCategoryMsg'));
      return;
    }

    try {
      setBusy(true);
      onWillAdvance();
      await approvePendingTransaction({
        pendingId: item.id,
        accountId: selectedAccountId,
        categoryId: selectedCategoryId || undefined,
        description: description.trim() || item.parsedMerchant,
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
              <TouchableOpacity
                onPress={() => cycleQueue(-1)}
                hitSlop={8}
                accessibilityRole="button"
              >
                <TablerIcon name="chevron-left" size={16} color={lime} />
              </TouchableOpacity>
              <Text style={styles.queueCounter}>
                {t('pending.queueProgress', { current: queueIndex + 1, total: queueTotal })}
              </Text>
              <TouchableOpacity
                onPress={() => cycleQueue(1)}
                hitSlop={8}
                accessibilityRole="button"
              >
                <TablerIcon name="chevron-right" size={16} color={lime} />
              </TouchableOpacity>
            </View>
          )}
          <TouchableOpacity onPress={onClose} hitSlop={8} style={styles.closeBtn}>
            <Text style={styles.closeBtnText}>{t('common.close')}</Text>
          </TouchableOpacity>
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

          <TouchableOpacity
            onPress={() => setShowRaw((prev) => !prev)}
            style={styles.rawToggle}
          >
            <Text style={styles.rawToggleText}>
              {showRaw ? t('pending.rawPreviewHide') : t('pending.rawPreviewShow')}
            </Text>
          </TouchableOpacity>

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
            {compatibleCategories.map((cat) => {
              const selected = selectedCategoryId === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => setSelectedCategoryId(cat.id)}
                  style={[styles.chip, selected && styles.chipSelected]}
                >
                  <TablerIcon
                    name={resolveCategoryIcon(cat.iconName, cat.name, 'receipt')}
                    size={16}
                    color={selected ? card : lime}
                    stroke={2}
                  />
                  <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Account One-Tap Chips */}
        <View style={styles.section}>
          <Text style={styles.fieldLabel}>{t('pending.accountLabel')}</Text>
          <View style={styles.chipsWrap}>
            {selectableAccounts.map((acc) => {
              const selected = selectedAccountId === acc.id;
              return (
                <TouchableOpacity
                  key={acc.id}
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
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
        </ScrollView>
      </Animated.View>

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

  const [backdropOpacity] = useState(() => new Animated.Value(0));
  const [sheetTranslateY] = useState(() => new Animated.Value(420));
  const [navDirection, setNavDirection] = useState<1 | -1>(1);
  const isClosingRef = useRef(false);

  const matchedIndex = activePendingId
    ? pendingTransactions.findIndex((item) => item.id === activePendingId)
    : 0;
  const safeIndex = matchedIndex >= 0 ? matchedIndex : 0;
  const activeItem = pendingTransactions[safeIndex];
  const visible = isQuickCategorizeOpen && Boolean(activeItem);

  useEffect(() => {
    if (!visible) return;
    isClosingRef.current = false;
    backdropOpacity.setValue(0);
    sheetTranslateY.setValue(420);

    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.spring(sheetTranslateY, {
        toValue: 0,
        damping: 22,
        stiffness: 240,
        mass: 0.9,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, backdropOpacity, sheetTranslateY]);

  const handleAnimatedClose = () => {
    if (isClosingRef.current) return;
    isClosingRef.current = true;
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 150,
        useNativeDriver: true,
      }),
      Animated.timing(sheetTranslateY, {
        toValue: 420,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      isClosingRef.current = false;
      closeQuickCategorize();
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={handleAnimatedClose}
    >
      <View style={styles.modalRoot}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.backdropLayer, { opacity: backdropOpacity }]}>
          <Pressable style={styles.scrimDismiss} onPress={handleAnimatedClose} />
        </Animated.View>
        <SafeAreaView style={styles.backdrop} edges={['bottom', 'left', 'right']} pointerEvents="box-none">
          {activeItem ? (
            <Animated.View
              style={[
                styles.sheetContainer,
                { transform: [{ translateY: sheetTranslateY }] },
              ]}
            >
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
                onClose={handleAnimatedClose}
              />
            </Animated.View>
          ) : null}
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  backdropLayer: {
    backgroundColor: 'rgba(11, 11, 15, 0.82)',
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  scrimDismiss: {
    flex: 1,
    width: '100%',
  },
  sheetContainer: {
    width: '100%',
    maxWidth: MaxContentWidth,
    maxHeight: '86%',
    backgroundColor: dark,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    borderColor: divider,
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: 22,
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
