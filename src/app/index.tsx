import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { TablerIcon, TablerIconName } from '@/components/TablerIcon';
import { Colors, MaxContentWidth } from '@/constants/theme';
import { FontFamily } from '@/constants/fonts';
import { useFinancial } from '@/context/FinancialContext';
import { formatCurrency, toRupees } from '@/domain/money';

const QUICK_ACTIONS = [
  { id: 'INCOME', label: 'Income', icon: 'arrow-down-left' as const },
  { id: 'EXPENSE', label: 'Expense', icon: 'arrow-up-right' as const },
  { id: 'TRANSFER', label: 'Transfer', icon: 'arrow-left-right' as const },
];

const NAV_ITEMS = [
  { label: 'Home', icon: 'home' as const, route: '/' },
  { label: 'Budgets', icon: 'chart-pie' as const, route: '/budgets' },
  { label: 'Activity', icon: 'arrow-left-right' as const, route: '/activity' },
  { label: 'Settings', icon: 'adjustments' as const, route: '/settings' },
];

export default function HomeScreen() {
  const { dashboard, isInitialized, isLoading, error, retry } = useFinancial();

  if (!isInitialized || !dashboard) {
    return (
      <View style={[styles.screen, styles.loading, { paddingHorizontal: 28 }]}>
        {isLoading ? (
          <ActivityIndicator size="large" color={Colors.accent} />
        ) : (
          <>
            <Text style={{ color: Colors.textPrimary, textAlign: 'center', marginBottom: 18 }}>
              {error || 'Financial data could not be loaded.'}
            </Text>
            <Pressable
              onPress={() => { void retry().catch(() => undefined); }}
              style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
              accessibilityRole="button"
              accessibilityLabel="Retry loading financial data"
            >
              <Text style={styles.retryButtonText}>Try again</Text>
            </Pressable>
          </>
        )}
      </View>
    );
  }

  const budgets = dashboard.budgets.slice(0, 2);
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
          <ScrollView
            style={styles.scrollView}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.header}>
              <Image source={require('@/assets/images/wordmark.svg')} style={styles.brand} contentFit="contain" accessibilityLabel="STASH" />
              <Text style={styles.tagline}>MONEY, IN YOUR CONTROL</Text>
            </View>

            <View style={styles.balanceCard}>
              <Text style={styles.balanceLabel}>TOTAL BALANCE</Text>
              <Text style={styles.balanceAmount}>
                {formatCurrency(dashboard.totalBalancePaise)}
              </Text>
              <Text style={styles.spending}>
                Spent this month  {formatCurrency(dashboard.monthlySpendingPaise, '₹', false)}
              </Text>
            </View>

            <View style={styles.quickSection}>
              <Text style={styles.quickTitle}>Quick Actions</Text>
              <View style={styles.quickGrid}>
                {QUICK_ACTIONS.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => pressAction(item.id)}
                    style={({ pressed }) => [styles.quickCard, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                  >
                    <View style={styles.iconTile}>
                      <TablerIcon name={item.icon} size={30} stroke={2.5} color="#111114" />
                    </View>
                    <Text style={styles.quickLabel}>{item.label}</Text>
                  </Pressable>
                ))}
              </View>
            </View>

            <View style={styles.budgetSection}>
              <View style={styles.budgetHeading}>
                <Text style={styles.budgetTitle}>Monthly Budget</Text>
                <Pressable
                  onPress={() => router.push('/budgets')}
                  hitSlop={10}
                  accessibilityRole="button"
                >
                  <Text style={styles.viewAll}>View all↗</Text>
                </Pressable>
              </View>
              <View style={styles.budgetCard}>
                {budgets.length === 0 ? (
                  <Text style={styles.emptyBudgets}>No budgets set for this month.</Text>
                ) : budgets.map((item, index) => {
                  const name = item.categoryName;
                  const spent = Math.round(toRupees(item.spentPaise)).toLocaleString('en-IN');
                  const allocated = Math.round(toRupees(item.effectiveLimitPaise)).toLocaleString('en-IN');
                  const percent = Math.min(Math.max(item.percentage, 0), 100);
                  return (
                    <View
                      key={item.categoryId}
                      style={index === 0 && budgets.length > 1 ? styles.firstBudget : index > 0 ? styles.nextBudget : undefined}
                    >
                      {index > 0 && <View style={styles.divider} />}
                      <View style={styles.budgetRow}>
                        <View style={styles.iconTile}>
                          <TablerIcon name={name.toLowerCase().includes('food') ? 'pizza' : 'train'} size={21} stroke={2.3} color="#111114" />
                        </View>
                        <View style={styles.budgetCopy}>
                          <Text style={styles.categoryName}>{name}</Text>
                          <Text style={styles.categoryAmount}>₹{spent} of ₹{allocated}</Text>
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
            </View>
          </ScrollView>
          <View style={styles.navPosition} pointerEvents="box-none">
            <View style={styles.navBar} accessibilityRole="tablist">
              {NAV_ITEMS.map((item) => {
                const selected = item.label === 'Home';
                return (
                  <Pressable
                    key={item.label}
                    onPress={() => !selected && router.push(item.route as any)}
                    style={styles.navButton}
                    accessibilityRole="tab"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected }}
                  >
                    <TablerIcon name={item.icon as TablerIconName} size={22} stroke={1.8} color={selected ? Colors.accent : Colors.navInactive} />
                    <Text style={[styles.navLabel, selected ? styles.activeNavLabel : styles.inactiveNavLabel]}>
                      {item.label}
                    </Text>
                  </Pressable>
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
  center: { width: '100%', maxWidth: 393, maxHeight: '100%', aspectRatio: 393 / 852, alignSelf: 'center', position: 'relative', alignItems: 'center' },
  scrollView: { flex: 1, width: '100%', maxWidth: MaxContentWidth },
  content: { paddingHorizontal: 23, paddingTop: 55, paddingBottom: 96 },
  header: { marginBottom: 35 },
  brand: { width: 120, height: 28 },
  tagline: { fontFamily: FontFamily.bold, color: '#fff', fontSize: 12, fontWeight: '700' },
  balanceCard: { width: '100%', borderRadius: 20, backgroundColor: '#19191f', paddingHorizontal: 22, paddingTop: 25, paddingBottom: 20 },
  balanceLabel: { fontFamily: FontFamily.bold, color: '#fff', fontSize: 15, fontWeight: '700' },
  balanceAmount: { marginTop: 15, fontFamily: FontFamily.bold, color: '#c5f277', fontSize: 32, fontWeight: '700' },
  spending: { marginTop: 41, fontFamily: FontFamily.bold, color: '#fff', fontSize: 12, fontWeight: '700' },
  quickSection: { marginTop: 35 },
  quickTitle: { marginBottom: 18, fontFamily: FontFamily.bold, color: '#fff', fontSize: 18, fontWeight: '700' },
  quickGrid: { flexDirection: 'row', gap: 30, width: '100%' },
  quickCard: { flex: 1, height: 100, borderRadius: 16, backgroundColor: '#19191f', alignItems: 'center', justifyContent: 'center', gap: 9 },
  pressed: { opacity: 0.78 },
  iconTile: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#c5f277', alignItems: 'center', justifyContent: 'center' },
  quickLabel: { fontFamily: FontFamily.bold, color: '#fff', fontSize: 14, fontWeight: '700', textAlign: 'center' },
  budgetSection: { marginTop: 20 },
  budgetHeading: { marginBottom: 7, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  budgetTitle: { fontFamily: FontFamily.bold, color: '#fff', fontSize: 20, fontWeight: '700' },
  viewAll: { fontFamily: FontFamily.regular, color: '#c5f277', fontSize: 14 },
  budgetCard: { borderRadius: 20, backgroundColor: '#19191f', paddingHorizontal: 22, paddingVertical: 22 },
  emptyBudgets: { paddingVertical: 16, textAlign: 'center', color: '#747480', fontFamily: FontFamily.regular, fontSize: 14 },
  firstBudget: { paddingBottom: 20 },
  nextBudget: { paddingTop: 20 },
  divider: { height: 1, backgroundColor: '#33333b', marginHorizontal: -13, marginBottom: 20 },
  budgetRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  budgetCopy: { flex: 1, minWidth: 0, justifyContent: 'center' },
  categoryName: { fontFamily: FontFamily.bold, color: '#fff', fontSize: 14, fontWeight: '700' },
  categoryAmount: { marginTop: 2, fontFamily: FontFamily.medium, color: '#fff', fontSize: 12 },
  percent: { fontFamily: FontFamily.bold, color: '#fff', fontSize: 16, fontWeight: '700' },
  progressTrack: { height: 9, marginTop: 24, borderRadius: 9999, overflow: 'hidden', backgroundColor: '#33333b' },
  progressFill: { height: '100%', borderRadius: 9999, backgroundColor: '#c5f277' },
  navPosition: { position: 'absolute', left: 0, right: 0, bottom: 14, alignItems: 'center', zIndex: 10 },
  navBar: { flexDirection: 'row', width: '100%', maxWidth: 347, height: 50, borderRadius: 9999, alignItems: 'center', justifyContent: 'space-around', backgroundColor: '#19191f' },
  navButton: { width: 63, minWidth: 63, height: 50, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 },
  navLabel: { fontFamily: FontFamily.medium, fontSize: 8 },
  activeNavLabel: { color: '#fff', fontFamily: FontFamily.bold },
  inactiveNavLabel: { color: '#747480', fontFamily: FontFamily.medium },
});
