import React from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { TabTransitionContainer } from '@/components/AnimatedContainers';
import { TablerIcon, TablerIconName } from '@/components/TablerIcon';
import { resolveCategoryIcon } from '@/components/StashNativeScreens';
import { BorderRadius, Colors, getFloatingNavBottomOffset, MaxContentWidth } from '@/constants/theme';
import { FontFamily } from '@/constants/fonts';
import { TranslationKey } from '@/constants/i18n';
import { enableAndroidLayoutAnimation, NavTabId } from '@/utils/animations';
import { ScalePressable } from '@/components/ScalePressable';
import { useFinancial } from '@/context/FinancialContext';

enableAndroidLayoutAnimation();

const QUICK_ACTIONS: { id: string; labelKey: TranslationKey; icon: 'arrow-down-left' | 'arrow-up-right' | 'arrow-left-right' }[] = [
  { id: 'INCOME', labelKey: 'common.income', icon: 'arrow-down-left' },
  { id: 'EXPENSE', labelKey: 'common.expense', icon: 'arrow-up-right' },
  { id: 'TRANSFER', labelKey: 'common.transfer', icon: 'arrow-left-right' },
];

const NAV_ITEMS: { id: NavTabId; labelKey: TranslationKey; icon: TablerIconName; route: string }[] = [
  { id: 'Home', labelKey: 'nav.home', icon: 'home', route: '/' },
  { id: 'Budgets', labelKey: 'nav.budgets', icon: 'chart-pie', route: '/budgets' },
  { id: 'Activity', labelKey: 'nav.activity', icon: 'arrow-left-right', route: '/activity' },
  { id: 'Settings', labelKey: 'nav.settings', icon: 'adjustments', route: '/settings' },
];

export default function HomeScreen() {
  const {
    dashboard,
    categories,
    isInitialized,
    isLoading,
    error,
    retry,
    formatMoney,
    pendingTransactions,
    openQuickCategorize,
    t,
  } = useFinancial();
  const insets = useSafeAreaInsets();
  const navBottom = getFloatingNavBottomOffset(insets.bottom);

  if (!isInitialized || !dashboard) {
    return (
      <View style={[styles.screen, styles.loading, { paddingHorizontal: 28 }]}>
        {isLoading ? (
          <ActivityIndicator size="large" color={Colors.accent} />
        ) : (
          <>
            <Text style={{ color: Colors.textPrimary, textAlign: 'center', marginBottom: 18 }}>
              {error || t('home.loadError')}
            </Text>
            <ScalePressable
              onPress={() => { void retry().catch(() => undefined); }}
              style={styles.retryButton}
              accessibilityRole="button"
              accessibilityLabel={t('home.retryA11y')}
            >
              <Text style={styles.retryButtonText}>{t('common.tryAgain')}</Text>
            </ScalePressable>
          </>
        )}
      </View>
    );
  }

  const budgets = dashboard.budgets;
  const recentTransactions = dashboard.recentTransactions.slice(0, 4);
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const pressAction = (id: string) => {
    if (id === 'INCOME') router.push('/income' as any);
    else if (id === 'EXPENSE') router.push('/expense' as any);
    else if (id === 'TRANSFER') router.push('/transfer' as any);
    else router.push(`/transaction/add?type=${id}` as any);
  };

  return (
    <View style={styles.screen}>
      <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
        <View style={styles.center}>
          <TabTransitionContainer tabId="Home" style={styles.tabBody}>
            <ScrollView
              style={styles.scrollView}
              contentContainerStyle={[styles.content, { paddingBottom: Math.max(96, navBottom + 72) }]}
              showsVerticalScrollIndicator={false}
            >
            <View style={styles.header}>
              <View style={styles.brandGroup}>
                <Image source={require('@/assets/images/wordmark.svg')} style={styles.brand} contentFit="contain" accessibilityLabel="STASH" />
                <Text style={styles.tagline}>{t('home.tagline')}</Text>
              </View>
              {pendingTransactions.length > 0 && (
                <ScalePressable
                  onPress={() => openQuickCategorize()}
                  style={styles.pendingBadge}
                  accessibilityRole="button"
                  accessibilityLabel={t('pending.badgeLabel', { count: pendingTransactions.length })}
                >
                  <View style={styles.pendingDot} />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={styles.pendingBadgeText}
                  >
                    {t('pending.badgeLabel', { count: pendingTransactions.length })}
                  </Text>
                </ScalePressable>
              )}
            </View>

            <View style={styles.balanceCard}>
              <Text style={styles.balanceLabel}>{t('home.totalBalance')}</Text>
              <Text style={styles.balanceAmount}>
                {formatMoney(dashboard.totalBalancePaise)}
              </Text>
              <Text style={styles.spending}>
                {t('home.spentThisMonth')}  {formatMoney(dashboard.monthlySpendingPaise, false)}
              </Text>
            </View>

            <View style={styles.quickSection}>
              <Text style={styles.quickTitle}>{t('home.quickActions')}</Text>
              <View style={styles.quickGrid}>
                {QUICK_ACTIONS.map((item) => {
                  const actionLabel = t(item.labelKey);
                  return (
                    <ScalePressable
                      key={item.id}
                      onPress={() => pressAction(item.id)}
                      style={styles.quickCard}
                      accessibilityRole="button"
                      accessibilityLabel={actionLabel}
                    >
                      <View style={styles.iconTile}>
                        <TablerIcon name={item.icon} size={30} stroke={2.5} color="#111114" />
                      </View>
                      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={styles.quickLabel}>
                        {actionLabel}
                      </Text>
                    </ScalePressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.budgetSection}>
              <View style={styles.budgetHeading}>
                <Text style={styles.budgetTitle}>{t('home.monthlyBudget')}</Text>
                <ScalePressable
                  activeScale={0.95}
                  onPress={() => router.replace('/budgets' as any)}
                  hitSlop={10}
                  accessibilityRole="button"
                >
                  <Text style={styles.viewAll}>{t('home.viewAll')}</Text>
                </ScalePressable>
              </View>
              {budgets.length === 0 ? (
                <ScalePressable
                  onPress={() => router.push('/budgets/add')}
                  style={styles.addBudgetCard}
                  accessibilityRole="button"
                  accessibilityLabel={t('home.addBudgetTitle')}
                >
                  <View style={styles.addBudgetCircle}>
                    <TablerIcon name="plus" size={28} stroke={2.4} color="#c5f277" />
                  </View>
                  <Text style={styles.addBudgetTitle}>{t('home.addBudgetTitle')}</Text>
                  <Text style={styles.addBudgetSubtitle}>{t('home.addBudgetSubtitle')}</Text>
                </ScalePressable>
              ) : (
                <View style={styles.budgetCard}>
                  {budgets.map((item, index) => {
                    const name = item.categoryName;
                    const percent = Math.min(Math.max(item.percentage, 0), 100);
                    const budgetKey = item.customCategoryId
                      ? `custom:${item.customCategoryId}`
                      : item.customCategoryName
                        ? `custom-name:${item.customCategoryName}`
                        : item.categoryId;
                    return (
                      <View
                        key={budgetKey}
                        style={index > 0 ? styles.budgetItemDivided : undefined}
                      >
                        <View style={styles.budgetRow}>
                          <View style={styles.iconTile}>
                            <TablerIcon
                              name={item.customCategoryName ? 'tag' : resolveCategoryIcon(item.categoryIcon, name, 'receipt')}
                              size={21}
                              stroke={2.3}
                              color="#111114"
                            />
                          </View>
                          <View style={styles.budgetCopy}>
                            <View style={styles.nameBadgeRow}>
                              <Text numberOfLines={1} style={styles.categoryName}>{name}</Text>
                              {item.customCategoryName ? (
                                <View style={styles.customBadge}>
                                  <Text style={styles.customBadgeText}>{t('tx.customBadge')}</Text>
                                </View>
                              ) : null}
                            </View>
                            <Text style={styles.categoryAmount}>
                              {t('home.budgetProgress', {
                                spent: formatMoney(item.spentPaise, false),
                                allocated: formatMoney(item.effectiveLimitPaise, false),
                              })}
                            </Text>
                          </View>
                          <Text style={styles.percent}>{Math.round(item.percentage)}%</Text>
                        </View>
                        <View
                          style={styles.progressTrack}
                          accessibilityRole="progressbar"
                          accessibilityValue={{ min: 0, max: 100, now: percent }}
                        >
                          <View style={[styles.progressFill, { width: `${percent}%` }]} />
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            {recentTransactions.length > 0 && (
              <View style={styles.recentSection}>
                <View style={styles.budgetHeading}>
                  <Text style={styles.budgetTitle}>{t('home.recentTransactions')}</Text>
                  <ScalePressable
                    activeScale={0.95}
                    onPress={() => router.replace('/activity' as any)}
                    hitSlop={10}
                    accessibilityRole="button"
                  >
                    <Text style={styles.viewAll}>{t('home.viewAll')}</Text>
                  </ScalePressable>
                </View>
                <View style={styles.recentCard}>
                  {recentTransactions.map((tx, idx) => {
                    const cat = tx.categoryId ? categoryById.get(tx.categoryId) : undefined;
                    const iconName: TablerIconName =
                      tx.type === 'TRANSFER'
                        ? 'arrow-left-right'
                        : tx.customCategoryName
                          ? 'tag'
                          : resolveCategoryIcon(cat?.iconName, cat?.name, tx.type === 'INCOME' ? 'receipt' : 'tools-kitchen-2');
                    const catLabel =
                      tx.categoryName ||
                      (tx.type === 'TRANSFER'
                        ? t('common.transfer')
                        : tx.type === 'INCOME'
                          ? t('common.income')
                          : t('common.expense'));
                    const showSpecificBadge =
                      Boolean(tx.specificLabel) &&
                      tx.specificLabel!.trim().toLowerCase() !== tx.description.trim().toLowerCase();

                    return (
                      <ScalePressable
                        key={tx.id}
                        activeScale={0.98}
                        onPress={() =>
                          router.push({ pathname: '/transaction/edit', params: { id: tx.id } } as any)
                        }
                        style={[styles.recentRow, idx > 0 && styles.recentRowDivided]}
                      >
                        <View style={styles.recentIconTile}>
                          <TablerIcon name={iconName} size={20} stroke={2} color="#c5f277" />
                        </View>
                        <View style={styles.recentCopy}>
                          <Text numberOfLines={1} style={styles.recentDesc}>{tx.description}</Text>
                          <View style={styles.recentMetaRow}>
                            {tx.customCategoryName ? (
                              <View style={styles.customBadge}>
                                <Text numberOfLines={1} style={styles.customBadgeText}>{catLabel}</Text>
                              </View>
                            ) : (
                              <Text numberOfLines={1} style={styles.recentMetaText}>{catLabel}</Text>
                            )}
                            {showSpecificBadge ? (
                              <View style={styles.specificBadge}>
                                <Text numberOfLines={1} style={styles.specificBadgeText}>
                                  {tx.specificLabel}
                                </Text>
                              </View>
                            ) : null}
                            <Text numberOfLines={1} style={styles.recentMetaText}>
                              · {tx.date}
                            </Text>
                          </View>
                        </View>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.recentAmount,
                            tx.type === 'INCOME' && { color: Colors.accent },
                          ]}
                        >
                          {tx.type === 'INCOME' ? '+' : tx.type === 'EXPENSE' ? '-' : ''}
                          {formatMoney(tx.amountPaise)}
                        </Text>
                      </ScalePressable>
                    );
                  })}
                </View>
              </View>
            )}
          </ScrollView>
          </TabTransitionContainer>
          <View style={[styles.navPosition, { bottom: navBottom }]} pointerEvents="box-none">
            <View style={styles.navBar} accessibilityRole="tablist">
              {NAV_ITEMS.map((item) => {
                const selected = item.id === 'Home';
                const navLabel = t(item.labelKey);
                return (
                  <ScalePressable
                    key={item.id}
                    activeScale={0.94}
                    onPress={() => !selected && router.replace(item.route as any)}
                    style={styles.navButton}
                    accessibilityRole="tab"
                    accessibilityLabel={navLabel}
                    accessibilityState={{ selected }}
                  >
                    <TablerIcon name={item.icon} size={22} stroke={1.8} color={selected ? Colors.accent : Colors.navInactive} />
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={[styles.navLabel, selected ? styles.activeNavLabel : styles.inactiveNavLabel]}
                    >
                      {navLabel}
                    </Text>
                  </ScalePressable>
                );
              })}
            </View>
          </View>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0b0b0f' },
  loading: { alignItems: 'center', justifyContent: 'center' },
  retryButton: { minWidth: 120, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 9999, backgroundColor: Colors.accent, alignItems: 'center' },
  retryButtonText: { color: '#111114', fontFamily: FontFamily.bold, fontSize: 14, fontWeight: '700' },
  safeArea: { flex: 1, backgroundColor: '#0b0b0f' },
  center: { flex: 1, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', position: 'relative', alignItems: 'center' },
  tabBody: { flex: 1, width: '100%', alignItems: 'center' },
  scrollView: { flex: 1, width: '100%', maxWidth: MaxContentWidth },
  content: { paddingHorizontal: 23, paddingTop: 55, paddingBottom: 96 },
  header: { marginBottom: 35, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  brandGroup: { flexShrink: 1 },
  brand: { width: 120, height: 28 },
  tagline: { fontFamily: FontFamily.bold, color: '#fff', fontSize: 12, fontWeight: '700' },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#19191f',
    borderWidth: 1,
    borderColor: '#c5f277',
    borderRadius: 9999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    maxWidth: '48%',
  },
  pendingDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#c5f277' },
  pendingBadgeText: { color: '#c5f277', fontFamily: FontFamily.bold, fontSize: 12 },
  balanceCard: { width: '100%', borderRadius: 20, backgroundColor: '#19191f', paddingHorizontal: 22, paddingTop: 25, paddingBottom: 20 },
  balanceLabel: { fontFamily: FontFamily.bold, color: '#fff', fontSize: 15, fontWeight: '700' },
  balanceAmount: { marginTop: 15, fontFamily: FontFamily.bold, color: '#c5f277', fontSize: 32, fontWeight: '700' },
  spending: { marginTop: 41, fontFamily: FontFamily.bold, color: '#fff', fontSize: 12, fontWeight: '700' },
  quickSection: { marginTop: 35 },
  quickTitle: { marginBottom: 18, fontFamily: FontFamily.bold, color: '#fff', fontSize: 18, fontWeight: '700' },
  quickGrid: { flexDirection: 'row', gap: 30, width: '100%' },
  quickCard: { flex: 1, height: 100, borderRadius: 16, backgroundColor: '#19191f', alignItems: 'center', justifyContent: 'center', gap: 9, paddingHorizontal: 6 },
  iconTile: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#c5f277', alignItems: 'center', justifyContent: 'center' },
  quickLabel: { width: '100%', fontFamily: FontFamily.bold, color: '#fff', fontSize: 14, fontWeight: '700', textAlign: 'center' },
  budgetSection: { marginTop: 20 },
  budgetHeading: { marginBottom: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  budgetTitle: { fontFamily: FontFamily.bold, color: '#fff', fontSize: 20, fontWeight: '700' },
  viewAll: { fontFamily: FontFamily.regular, color: '#c5f277', fontSize: 14 },
  budgetCard: { borderRadius: 20, backgroundColor: '#19191f', paddingHorizontal: 22, paddingVertical: 20 },
  addBudgetCard: { borderRadius: 20, backgroundColor: '#19191f', paddingHorizontal: 22, paddingVertical: 24, alignItems: 'center', justifyContent: 'center', gap: 6 },
  addBudgetCircle: { width: 54, height: 54, borderWidth: 3, borderColor: '#c5f277', borderRadius: 27, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  addBudgetTitle: { fontFamily: FontFamily.bold, fontSize: 16, color: '#fff', textAlign: 'center' },
  addBudgetSubtitle: { fontFamily: FontFamily.regular, fontSize: 12, color: '#747480', textAlign: 'center' },
  budgetItemDivided: { marginTop: 20, paddingTop: 20, borderTopWidth: 1, borderTopColor: '#33333b' },
  budgetRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  budgetCopy: { flex: 1, minWidth: 0, justifyContent: 'center' },
  nameBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  categoryName: { fontFamily: FontFamily.bold, color: '#fff', fontSize: 14, fontWeight: '700' },
  customBadge: { borderRadius: BorderRadius.full, backgroundColor: Colors.accentDim, borderWidth: 1, borderColor: 'rgba(197, 242, 119, 0.32)', paddingHorizontal: 7, paddingVertical: 2 },
  customBadgeText: { fontFamily: FontFamily.bold, fontSize: 10, color: Colors.accent },
  specificBadge: { borderRadius: BorderRadius.full, backgroundColor: '#0b0b0f', borderWidth: 1, borderColor: '#33333b', paddingHorizontal: 7, paddingVertical: 2, maxWidth: 130 },
  specificBadgeText: { fontFamily: FontFamily.semiBold, fontSize: 10, color: '#fff' },
  recentSection: { marginTop: 22 },
  recentCard: { borderRadius: 20, backgroundColor: '#19191f', paddingHorizontal: 18, paddingVertical: 8 },
  recentRow: { flexDirection: 'row', alignItems: 'center', gap: 11, paddingVertical: 12 },
  recentRowDivided: { borderTopWidth: 1, borderTopColor: '#33333b' },
  recentIconTile: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#0b0b0f', alignItems: 'center', justifyContent: 'center' },
  recentCopy: { flex: 1, minWidth: 0, gap: 4 },
  recentDesc: { fontFamily: FontFamily.bold, color: '#fff', fontSize: 14 },
  recentMetaRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  recentMetaText: { fontFamily: FontFamily.medium, fontSize: 11, color: '#747480' },
  recentAmount: { fontFamily: FontFamily.bold, fontSize: 14, color: '#fff', flexShrink: 0 },
  categoryAmount: { marginTop: 2, fontFamily: FontFamily.medium, color: '#fff', fontSize: 12 },
  percent: { fontFamily: FontFamily.bold, color: '#fff', fontSize: 16, fontWeight: '700' },
  progressTrack: { height: 9, marginTop: 24, borderRadius: 9999, overflow: 'hidden', backgroundColor: '#33333b' },
  progressFill: { height: '100%', borderRadius: 9999, backgroundColor: '#c5f277' },
  navPosition: { position: 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 10 },
  navBar: { flexDirection: 'row', width: '100%', maxWidth: 347, height: 50, borderRadius: 9999, alignItems: 'center', justifyContent: 'space-around', backgroundColor: '#19191f' },
  navButton: { width: 63, minWidth: 63, paddingHorizontal: 2, height: 50, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 },
  navLabel: { fontFamily: FontFamily.medium, fontSize: 8 },
  activeNavLabel: { color: '#fff', fontFamily: FontFamily.bold },
  inactiveNavLabel: { color: '#747480', fontFamily: FontFamily.medium },
});
