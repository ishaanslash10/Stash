import React, { ReactNode, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontFamily } from '@/constants/fonts';
import { SHOW_DEV_TOOLS } from '@/constants/featureFlags';
import { getLanguageConfig, SUPPORTED_LANGUAGES, TranslationKey, TranslationParams } from '@/constants/i18n';
import { CAPTURE_SOURCE_PRESETS, normalizePackageList } from '@/constants/notificationSources';
import {
  JsIngestDiagnosticOutcome,
  mergeCaptureDiagnostics,
  NativeCaptureDecision,
} from '@/application/nativeNotificationBridge';
import { BorderRadius, Colors, getFloatingNavBottomOffset, MaxContentWidth, Spacing } from '@/constants/theme';
import { enableAndroidLayoutAnimation, NavTabId, triggerEaseInOutLayout } from '@/utils/animations';
import { ScreenEntranceContainer, TabTransitionContainer } from '@/components/AnimatedContainers';
import { AutoCaptureSetupModal } from '@/components/AutoCaptureSetupModal';
import { OthersDetailsCard } from '@/components/OthersDetailsCard';
import { RepaymentMatchBanner } from '@/components/RepaymentMatchBanner';
import { ScalePressable } from '@/components/ScalePressable';
import { SplitExpenseCard } from '@/components/SplitExpenseCard';
import { SplitSettlementSheet } from '@/components/SplitSettlementSheet';
import { isTablerIconName, TablerIcon, TablerIconName } from '@/components/TablerIcon';
import { useFinancial } from '@/context/FinancialContext';
import { ExpenseSplitMode, NotificationCapturePayload, Transaction } from '@/domain/models';
import {
  getRemainingSplitAmountPaise,
  matchOpenSplitForPerson,
  validateSplitInput,
} from '@/domain/splitMatching';
import {
  buildSelectableCategoryOptions,
  resolveCategorySelectionForSave,
  SelectableCategoryOption,
} from '@/domain/categoryOptions';
import { formatCurrencyFromBase, SUPPORTED_CURRENCIES } from '@/domain/money';
import { calculateMaxRefundAllowed } from '@/domain/calculations';
import { getSelectableAccounts } from '@/domain/accountAvailability';
import { isValidCalendarDate } from '../domain/dates';

enableAndroidLayoutAnimation();

const lime = '#c5f277';
const dark = '#0b0b0f';
const card = '#19191f';
const muted = '#747480';
const divider = '#33333b';

function Page({
  children,
  active,
  top = 0,
  floatingTo,
  isMainTab = false,
}: {
  children: ReactNode;
  active: NavTabId;
  top?: number;
  floatingTo?: string;
  isMainTab?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const navBottom = getFloatingNavBottomOffset(insets.bottom);
  const contentBottom = Math.max(140, navBottom + (floatingTo ? 132 : 90));
  const body = (
    <>
      <ScrollView
        style={s.pageScroll}
        contentContainerStyle={[s.content, { paddingTop: top, paddingBottom: contentBottom }]}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      {floatingTo && <AddButton to={floatingTo} bottomOffset={Math.max(108, navBottom + 66)} />}
    </>
  );

  return (
    <View style={s.screen}>
      <View style={s.canvas}>
        {isMainTab ? (
          <TabTransitionContainer tabId={active} style={s.animatedCanvas}>
            {body}
          </TabTransitionContainer>
        ) : (
          <ScreenEntranceContainer style={s.animatedCanvas}>
            {body}
          </ScreenEntranceContainer>
        )}
        <BottomNav active={active} bottomOffset={navBottom} />
      </View>
    </View>
  );
}

function BottomNav({ active, bottomOffset }: { active: NavTabId; bottomOffset: number }) {
  const { t } = useFinancial();
  const items: [NavTabId, string, TablerIconName, TranslationKey][] = [
    ['Home', '/', 'home', 'nav.home'],
    ['Budgets', '/budgets', 'chart-pie', 'nav.budgets'],
    ['Activity', '/activity', 'arrow-left-right', 'nav.activity'],
    ['Settings', '/settings', 'adjustments', 'nav.settings'],
  ];
  return (
    <View style={[s.nav, { bottom: bottomOffset }]}>
      {items.map(([id, route, icon, labelKey]) => {
        const selected = active === id;
        const label = t(labelKey);
        return (
          <ScalePressable
            key={id}
            activeScale={0.94}
            style={s.navItem}
            onPress={() => {
              if (!selected) router.replace(route as never);
            }}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected }}
          >
            <TablerIcon name={icon} size={22} stroke={1.8} color={selected ? lime : muted} />
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
              style={[s.navLabel, selected ? s.navActive : s.navInactive]}
            >
              {label}
            </Text>
          </ScalePressable>
        );
      })}
    </View>
  );
}

function PillHeader({ title, back }: { title: string; back: string }) {
  return (
    <View style={s.pillHeader}>
      <ScalePressable
        activeScale={0.92}
        onPress={() => router.replace(back as never)}
        style={s.back}
      >
        <TablerIcon name="arrow-left" size={17} color={dark} stroke={2.5} />
      </ScalePressable>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={s.pillTitle}>
        {title}
      </Text>
    </View>
  );
}

function PageTitle({ title, subtitle }: { title: string; subtitle?: string }) {
  return <View style={s.pageTitle}><Text style={s.pageTitleText}>{title}</Text>{subtitle ? <Text style={s.pageSubtitle}>{subtitle}</Text> : null}</View>;
}

function AddButton({ to, bottomOffset }: { to: string; bottomOffset: number }) {
  return (
    <ScalePressable
      activeScale={0.93}
      accessibilityLabel="Add"
      style={[s.fab, { bottom: bottomOffset }]}
      onPress={() => router.push(to as never)}
    >
      <TablerIcon name="plus" size={44} stroke={2.2} color={dark} />
    </ScalePressable>
  );
}

const IONICON_TO_TABLER: Record<string, TablerIconName> = {
  'restaurant-outline': 'tools-kitchen-2',
  'fast-food-outline': 'pizza',
  'car-outline': 'car',
  'airplane-outline': 'train',
  'home-outline': 'home',
  'film-outline': 'device-gamepad-2',
  'cash-outline': 'moneybag',
  'briefcase-outline': 'wallet',
  'gift-outline': 'coin',
  'receipt-outline': 'receipt',
};

const CATEGORY_NAME_ICONS: Record<string, TablerIconName> = {
  Food: 'tools-kitchen-2',
  Travel: 'car',
  Shopping: 'tools-kitchen-2',
  Bills: 'receipt',
};

/** Resolves a category/budget icon name to a valid `TablerIconName`, falling back cleanly. */
export function resolveCategoryIcon(
  iconName?: string,
  categoryName?: string,
  fallback: TablerIconName = 'receipt'
): TablerIconName {
  if (isTablerIconName(iconName)) {
    return iconName;
  }
  if (iconName && Object.prototype.hasOwnProperty.call(IONICON_TO_TABLER, iconName)) {
    return IONICON_TO_TABLER[iconName];
  }
  if (categoryName && Object.prototype.hasOwnProperty.call(CATEGORY_NAME_ICONS, categoryName)) {
    return CATEGORY_NAME_ICONS[categoryName];
  }
  return fallback;
}

function getTransactionTypeLabel(
  type: Transaction['type'],
  translateFn: (key: TranslationKey, params?: TranslationParams) => string
): string {
  if (type === 'INCOME') return translateFn('common.income');
  if (type === 'TRANSFER') return translateFn('common.transfer');
  return translateFn('common.expense');
}

/** Formats transaction details for the Activity row tap alert. */
function formatTransactionDetails(
  tx: Transaction,
  accountMap: Map<string, string>,
  categoryMap: Map<string, string>,
  formatMoney: (basePaise: number, showFraction?: boolean) => string,
  translateFn: (key: TranslationKey, params?: TranslationParams) => string
): string {
  const fallbackAccount = translateFn('common.account');
  const lines = [
    translateFn('activity.detailType', { type: getTransactionTypeLabel(tx.type, translateFn) }),
    translateFn('activity.detailDate', { date: tx.date }),
    translateFn('activity.detailAmount', { amount: formatMoney(tx.amountPaise) }),
  ];

  const categoryName = tx.customCategoryName || (tx.categoryId ? categoryMap.get(tx.categoryId) : undefined);
  if (categoryName) {
    lines.push(translateFn('activity.detailCategory', { category: categoryName }));
  }

  const trimmedSpecific = tx.specificLabel?.trim();
  if (trimmedSpecific) {
    lines.push(translateFn('activity.detailSpecificLabel', { label: trimmedSpecific }));
  }

  if (tx.type === 'TRANSFER') {
    lines.push(translateFn('activity.detailFromAccount', { account: accountMap.get(tx.accountId) || fallbackAccount }));
    lines.push(
      translateFn('activity.detailToAccount', {
        account: (tx.toAccountId && accountMap.get(tx.toAccountId)) || fallbackAccount,
      })
    );
  } else {
    lines.push(translateFn('activity.detailAccount', { account: accountMap.get(tx.accountId) || fallbackAccount }));
  }

  const trimmedNote = tx.note?.trim();
  if (trimmedNote) {
    lines.push(translateFn('activity.detailNote', { note: trimmedNote }));
  }

  return lines.join('\n');
}

export function ActivityScreen() {
  const {
    transactions,
    accounts,
    categories,
    refunds,
    dashboard,
    expenseSplits,
    openSplitSummaries,
    markPersonSplitsSettled,
    deleteTransaction,
    deleteRefund,
    formatMoney,
    t,
  } = useFinancial();
  const [filter, setFilter] = useState<'All' | 'Expenses' | 'Income' | 'Transfers'>('All');
  const [search, setSearch] = useState('');
  const [selectedSplitPersonKey, setSelectedSplitPersonKey] = useState<string | null>(null);
  const activeSplitSummary =
    openSplitSummaries.find((sum) => sum.personKey === selectedSplitPersonKey) ?? null;
  const splitByTxId = new Map(expenseSplits.map((sp) => [sp.expenseTransactionId, sp]));
  const accountMap = new Map(accounts.map(x=>[x.id,x.name])); const categoryMap = new Map(categories.map(x=>[x.id,x.name])); const categoryById = new Map(categories.map(x=>[x.id,x]));
  const filterOptions: { id: 'All' | 'Expenses' | 'Income' | 'Transfers'; labelKey: TranslationKey }[] = [
    { id: 'All', labelKey: 'activity.filterAll' },
    { id: 'Expenses', labelKey: 'activity.filterExpenses' },
    { id: 'Income', labelKey: 'activity.filterIncome' },
    { id: 'Transfers', labelKey: 'activity.filterTransfers' },
  ];
  const list = transactions.filter(tx => (filter==='All'||filter==='Income'&&tx.type==='INCOME'||filter==='Expenses'&&tx.type==='EXPENSE'||filter==='Transfers'&&tx.type==='TRANSFER') && `${tx.description} ${tx.note||''} ${tx.customCategoryName||''} ${tx.specificLabel||''} ${categoryMap.get(tx.categoryId||'')||''} ${accountMap.get(tx.accountId)||''}`.toLowerCase().includes(search.toLowerCase()));
  const open = (tx: Transaction) => Alert.alert(tx.description, formatTransactionDetails(tx, accountMap, categoryMap, formatMoney, t), [
    {text:t('common.close')}, {text:t('common.edit'),onPress:()=>router.push({pathname:'/transaction/edit',params:{id:tx.id}} as never)},
    ...(refunds.some(r=>r.originalExpenseId===tx.id)?[{text:t('activity.manageRefunds'),onPress:()=>{const linked=refunds.filter(r=>r.originalExpenseId===tx.id);Alert.alert(t('activity.refundsTitle'),linked.map(r=>`${r.date}: ${formatMoney(r.amountPaise)}`).join('\n'),[{text:t('common.close')},...linked.map((r,i)=>({text:t('activity.deleteRefund',{index:i+1}),style:'destructive' as const,onPress:()=>Alert.alert(t('activity.deleteRefundTitle'),t('activity.deleteRefundMsg',{amount:formatMoney(r.amountPaise)}),[{text:t('common.cancel'),style:'cancel'},{text:t('common.delete'),style:'destructive',onPress:()=>deleteRefund(r.id).catch(e=>Alert.alert(t('activity.cannotDelete'),e.message))}])}))])}}]:[]),
    ...(tx.type==='EXPENSE'&&calculateMaxRefundAllowed(tx.amountPaise,refunds.filter(r=>r.originalExpenseId===tx.id))>0?[{text:t('activity.addRefund'),onPress:()=>router.push({pathname:'/refund/add',params:{expenseId:tx.id}} as never)}]:[]),
    {text:t('common.delete'),style:'destructive',onPress:()=>Alert.alert(t('activity.deleteTxTitle'),t('activity.deleteTxMsg'),[{text:t('common.cancel'),style:'cancel'},{text:t('common.delete'),style:'destructive',onPress:()=>deleteTransaction(tx.id).catch(e=>Alert.alert(t('activity.cannotDelete'),e.message))}])}
  ]);
  return <Page active="Activity" top={30} floatingTo="/transaction/add" isMainTab><PageTitle title={t('activity.title')} subtitle={t('activity.subtitle')} />
    <View style={s.stats}>{[['in',t('activity.moneyIn'),formatMoney(dashboard?.monthlyIncomePaise||0),lime],['out',t('activity.moneyOut'),formatMoney(dashboard?.monthlySpendingPaise||0),'#fff']].map(([k,a,b,c])=><View key={k} style={s.stat}><Text style={s.statLabel}>{a}</Text><Text style={[s.statValue,{color:c}]}>{b}</Text></View>)}</View>
    <View style={s.search}><TablerIcon name="search" size={22} color={lime}/><TextInput value={search} onChangeText={setSearch} placeholder={t('activity.searchPlaceholder')} placeholderTextColor={muted} style={s.searchInput}/></View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.filtersScroll} contentContainerStyle={s.filters}>{filterOptions.map(opt=><ScalePressable key={opt.id} activeScale={0.96} onPress={()=>{triggerEaseInOutLayout();setFilter(opt.id);}} style={[s.filter,filter===opt.id&&s.filterOn]}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[s.filterText,filter===opt.id&&s.filterTextOn]}>{t(opt.labelKey)}</Text></ScalePressable>)}</ScrollView>
    {openSplitSummaries.length > 0 && (
      <View style={s.owedStripSection}>
        <Text style={s.owedStripTitle}>{t('split.owedStripTitle')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.owedStripScroll}>
          {openSplitSummaries.map((personSummary) => (
            <ScalePressable
              key={personSummary.personKey}
              activeScale={0.95}
              onPress={() => setSelectedSplitPersonKey(personSummary.personKey)}
              style={s.owedPill}
            >
              <TablerIcon name="users" size={14} color={lime} />
              <Text numberOfLines={1} style={s.owedPillText}>
                {t('split.owedPill', {
                  person: personSummary.personName,
                  amount: formatMoney(
                    personSummary.totalOwedPaise,
                    personSummary.totalOwedPaise % 100 !== 0
                  ),
                })}
              </Text>
            </ScalePressable>
          ))}
        </ScrollView>
      </View>
    )}
    <View style={s.today}><Text style={s.todayTitle}>{t('activity.history')}</Text><Text style={s.todayDate}>{t('activity.itemsCount',{count:list.length})}</Text></View>
    <View style={s.activityList}>{list.map((x,i)=>{const cat=x.categoryId?categoryById.get(x.categoryId):undefined;const iconName:TablerIconName=x.type==='TRANSFER'?'arrow-left-right':x.customCategoryName?'tag':resolveCategoryIcon(cat?.iconName,cat?.name,x.type==='INCOME'?'receipt':'tools-kitchen-2');const catDisplay=x.customCategoryName||categoryMap.get(x.categoryId||'')||getTransactionTypeLabel(x.type,t);const showSpecific=Boolean(x.specificLabel)&&x.specificLabel!.trim().toLowerCase()!==x.description.trim().toLowerCase();const linkedSplit=x.type==='EXPENSE'?splitByTxId.get(x.id):undefined;const splitRemaining=linkedSplit?getRemainingSplitAmountPaise(linkedSplit):0;return <ScalePressable key={x.id} activeScale={0.985} onPress={()=>open(x)} style={[s.activityRow,i<list.length-1&&s.activityDivider]}><View style={s.activityIcon}><TablerIcon name={iconName} size={30} color={lime}/></View><View style={{flex:1,minWidth:0}}><Text numberOfLines={1} style={s.activityName}>{x.description}</Text><View style={s.metaBadgesRow}>{x.customCategoryName?<View style={s.customBadge}><Text numberOfLines={1} style={s.customBadgeText}>{catDisplay}</Text></View>:<Text numberOfLines={1} style={s.activitySubInline}>{catDisplay}</Text>}{showSpecific?<View style={s.specificBadge}><Text numberOfLines={1} style={s.specificBadgeText}>{x.specificLabel}</Text></View>:null}{linkedSplit?<View style={splitRemaining>0?s.customBadge:s.specificBadge}><Text numberOfLines={1} style={splitRemaining>0?s.customBadgeText:s.specificBadgeText}>{splitRemaining>0?t('activity.splitOwedBadge',{person:linkedSplit.personName,remaining:formatMoney(splitRemaining,splitRemaining%100!==0)}):t('activity.splitSettledBadge',{person:linkedSplit.personName})}</Text></View>:null}<Text numberOfLines={1} style={s.activitySubInline}>· {x.date} · {accountMap.get(x.accountId)||t('common.account')}</Text></View></View><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[s.activityAmount,x.type==='INCOME'&&{color:lime}]}>{x.type==='INCOME'?'+':x.type==='EXPENSE'?'-':''}{formatMoney(x.amountPaise)}</Text></ScalePressable>;})}</View>
    <SplitSettlementSheet
      summary={activeSplitSummary}
      visible={Boolean(activeSplitSummary)}
      onClose={() => setSelectedSplitPersonKey(null)}
      onMarkSettled={markPersonSplitsSettled}
    />
  </Page>;
}

function BudgetCard({ item, divided, onToggleRollover }: { item: {name:string;amount:string;percent:number;saved:string;overBudget:boolean;icon:TablerIconName;rollover:boolean;isCustom?:boolean}; divided: boolean; onToggleRollover?: () => Promise<void> | void }) {
  const { t } = useFinancial();
  const markerPosition = Math.max(0, Math.min(item.percent, 100));
  const [trackWidth, setTrackWidth] = useState(0);
  const [labelWidth, setLabelWidth] = useState(0);
  const [isToggling, setIsToggling] = useState(false);
  const ratio = markerPosition / 100;
  const arrowWidth = 10;

  const percentStyle =
    trackWidth > 0 && labelWidth > 0
      ? { left: Math.max(0, Math.min(ratio * trackWidth - labelWidth / 2, trackWidth - labelWidth)) }
      : markerPosition <= 5
        ? { left: 0 }
        : markerPosition >= 95
          ? { right: 0 }
          : { left: `${markerPosition}%` as never, transform: [{ translateX: -14 }] };

  const markerStyle =
    trackWidth > 0
      ? { left: Math.max(0, Math.min(ratio * trackWidth - arrowWidth / 2, trackWidth - arrowWidth)) }
      : markerPosition <= 3
        ? { left: 0 }
        : markerPosition >= 97
          ? { right: 0 }
          : { left: `${markerPosition}%` as never, transform: [{ translateX: -(arrowWidth / 2) }] };

  return (
    <View style={[s.budgetCard, divided && s.budgetDivided]}>
      {divided && <View style={s.budgetDividerLine} />}
      <View style={s.budgetHead}>
        <View style={s.budgetIcon}>
          <TablerIcon name={item.icon} size={24} color={card} />
        </View>
        <View style={{ flex: 1, paddingTop: 2 }}>
          <View style={s.budgetNameRow}>
            <Text numberOfLines={1} style={s.budgetName}>{item.name}</Text>
            {item.isCustom ? (
              <View style={s.customBadge}>
                <Text style={s.customBadgeText}>{t('tx.customBadge')}</Text>
              </View>
            ) : null}
          </View>
          <Text style={s.budgetAmount}>{item.amount}</Text>
        </View>
        <ScalePressable
          activeScale={0.94}
          style={s.rolloverInfo}
          hitSlop={8}
          disabled={isToggling}
          accessibilityRole="switch"
          accessibilityLabel={`${item.name} ${t('budgets.rollover')}`}
          accessibilityState={{ checked: item.rollover }}
          onPress={async (e) => {
            e.stopPropagation();
            if (isToggling || !onToggleRollover) return;
            try {
              setIsToggling(true);
              await onToggleRollover();
            } finally {
              setIsToggling(false);
            }
          }}
        >
          <View style={[s.rollover, !item.rollover && s.rolloverOff]}>
            <View style={[s.rollDot, item.rollover ? s.rollDotOn : s.rollDotOff]} />
          </View>
          <Text style={s.rollText}>{t('budgets.rollover')}</Text>
        </ScalePressable>
      </View>
      <View style={s.progressSection}>
        <View style={s.progressIndicatorRow}>
          <Text
            onLayout={(e) => setLabelWidth(e.nativeEvent.layout.width)}
            style={[s.percent, percentStyle]}
          >
            {item.percent}%
          </Text>
          <Text style={[s.marker, markerStyle]}>▼</Text>
        </View>
        <View
          style={s.progress}
          onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
        >
          <View style={[s.progressFill, { width: `${markerPosition}%` as never }]} />
        </View>
      </View>
      <Text style={s.stashedLabel}>
        {item.overBudget ? t('budgets.overBudget') : t('budgets.stashed')}
      </Text>
      <Text style={s.stashedAmount}>{item.saved}</Text>
    </View>
  );
}
export function BudgetsScreen() {
  const { currentMonth,setCurrentMonth,dashboard,toggleBudgetRollover,formatMoney,toInputAmount,t }=useFinancial();
  const progress=dashboard?.budgets||[]; const shift=(delta:number)=>{triggerEaseInOutLayout();const [y,m]=currentMonth.split('-').map(Number);const d=new Date(y,m-1+delta,1);setCurrentMonth(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`)};
  const handleToggleRollover=async(b:typeof progress[number],nextRollover:boolean)=>{try{await toggleBudgetRollover(b.categoryId,nextRollover,{customCategoryId:b.customCategoryId,customCategoryName:b.customCategoryName})}catch(err:any){Alert.alert(t('budgets.saveFailed'),err?.message||t('budgets.rolloverUpdateFailed'))}};
  const rows=progress.map(b=>({key:b.customCategoryId?`custom:${b.customCategoryId}`:b.customCategoryName?`custom-name:${b.customCategoryName}`:b.categoryId,name:b.categoryName,isCustom:Boolean(b.customCategoryName),icon:b.customCategoryName?'tag' as TablerIconName:resolveCategoryIcon(b.categoryIcon,b.categoryName,'receipt'),amount:t('home.budgetProgress',{spent:formatMoney(b.spentPaise,false),allocated:formatMoney(b.effectiveLimitPaise,false)}),percent:b.percentage,saved:formatMoney(b.remainingPaise,false),overBudget:b.remainingPaise<0,rollover:b.rolloverEnabled}));
  return <Page active="Budgets" top={30} floatingTo="/budgets/add" isMainTab><PageTitle title={t('budgets.title')} subtitle={t('budgets.subtitle')}/><View style={s.month}><ScalePressable activeScale={0.9} hitSlop={8} onPress={()=>shift(-1)}><TablerIcon name="chevron-left" size={24} color={lime} fill={lime}/></ScalePressable><View style={s.monthCenter}><TablerIcon name="calendar-event" size={25} color={lime}/><Text style={s.monthText}>{currentMonth}</Text></View><ScalePressable activeScale={0.9} hitSlop={8} onPress={()=>shift(1)}><TablerIcon name="chevron-right" size={24} color={lime} fill={lime}/></ScalePressable></View><View style={s.budgetList}>{rows.map((item,i)=><ScalePressable key={item.key} activeScale={0.985} onPress={()=>router.push({pathname:'/budgets/edit',params:{categoryId:progress[i].categoryId,customCategoryId:progress[i].customCategoryId||'',customCategoryName:progress[i].customCategoryName||'',limit:toInputAmount(progress[i].monthlyLimitPaise),rollover:progress[i].rolloverEnabled?'1':'0'}} as never)}><BudgetCard item={item} divided={i>0} onToggleRollover={()=>handleToggleRollover(progress[i],!progress[i].rolloverEnabled)}/></ScalePressable>)}</View></Page>;
}

function Accounts({compact=false, selected='', onSelect}: {compact?:boolean;selected?:string;onSelect?:(x:string)=>void}) {
  const {accounts,formatMoney,t}=useFinancial(); const data=getSelectableAccounts(accounts);
  return <View style={compact?s.compactAccounts:s.accountGrid}>{data.map(a=><ScalePressable key={a.id} activeScale={0.96} onPress={()=>onSelect?.(a.id)} style={[compact?s.compactAccount:s.accountCard,selected===a.id?s.selectedAccount:s.unselectedAccount]}><View style={s.accountHeading}><TablerIcon name={a.type==='CASH'?'pig-money':'building-bank'} size={25} color={selected===a.id?card:muted}/><Text numberOfLines={1} style={[s.accountName,{color:selected===a.id?card:muted}]}>{a.name}</Text></View>{!compact&&<View style={s.accountTotals}><Text style={[s.totalLabel,{color:selected===a.id?card:muted}]}>{t('overview.totalMoney')}</Text><Text style={[s.totalValue,{color:selected===a.id?card:muted}]}>{formatMoney(a.currentBalancePaise||0)}</Text></View>}</ScalePressable>)}</View>;
}
function TransactionList({type, accountId}:{type:'income'|'expenses'; accountId?:string}) {
  const {transactions,accounts,categories,formatMoney,t}=useFinancial();
  const names=new Map(accounts.map(a=>[a.id,a.name]));
  const categoryById=new Map(categories.map(c=>[c.id,c]));
  const fallback:TablerIconName=type==='income'?'receipt':'tools-kitchen-2';
  const rows=transactions.filter(x=>x.type===(type==='income'?'INCOME':'EXPENSE')&&(!accountId||x.accountId===accountId));
  const selectedAccountName=accountId?names.get(accountId):undefined;
  const emptySubtitle=selectedAccountName
    ?t(type==='income'?'overview.noIncomeForAccount':'overview.noExpenseForAccount',{account:selectedAccountName})
    :t(type==='income'?'overview.addIncomeHint':'overview.addExpenseHint');
  return <View style={s.txList}>{rows.length===0?<View style={{paddingVertical:24,paddingHorizontal:12,alignItems:'center'}}><Text style={s.txTitle}>{t(type==='income'?'overview.noIncomeTitle':'overview.noExpensesTitle')}</Text><Text style={[s.txDate,{marginTop:7,textAlign:'center'}]}>{emptySubtitle}</Text></View>:rows.map((x,i)=>{const cat=x.categoryId?categoryById.get(x.categoryId):undefined;const catDisplay=x.customCategoryName||cat?.name;const showSpecific=Boolean(x.specificLabel)&&x.specificLabel!.trim().toLowerCase()!==x.description.trim().toLowerCase();return <ScalePressable key={x.id} activeScale={0.985} onPress={()=>router.push({pathname:'/transaction/edit',params:{id:x.id}} as never)} style={[s.txItem,i<rows.length-1&&s.txDivider]}><View style={s.txIcon}><TablerIcon name={x.customCategoryName?'tag':resolveCategoryIcon(cat?.iconName,cat?.name,fallback)} size={27} stroke={1.8} color={card}/></View><View style={{flex:1,minWidth:0,gap:3}}><Text numberOfLines={1} style={s.txTitle}>{x.description}</Text><View style={s.metaBadgesRow}>{x.customCategoryName?<View style={s.customBadge}><Text numberOfLines={1} style={s.customBadgeText}>{catDisplay}</Text></View>:catDisplay?<Text numberOfLines={1} style={s.txDate}>{catDisplay} ·</Text>:null}{showSpecific?<View style={s.specificBadge}><Text numberOfLines={1} style={s.specificBadgeText}>{x.specificLabel}</Text></View>:null}<Text numberOfLines={1} style={s.txDate}>{x.date} · {names.get(x.accountId)}</Text></View></View><Text style={[s.txValue,type==='income'&&{color:lime}]}>{type==='income'?'+':'-'}{formatMoney(x.amountPaise)}</Text></ScalePressable>;})}</View>;
}
export function OverviewScreen({type}:{type:'income'|'expenses'}) {
  const {accounts,t}=useFinancial();
  const selectableAccounts=getSelectableAccounts(accounts);
  const [selectedAccountId,setSelectedAccountId]=useState(()=>selectableAccounts[0]?.id||'');
  const activeAccountId=selectedAccountId&&selectableAccounts.some(a=>a.id===selectedAccountId)?selectedAccountId:selectableAccounts[0]?.id||'';
  return <Page active="Activity" top={60} floatingTo={`/transaction/add?type=${type==='income'?'INCOME':'EXPENSE'}&accountId=${encodeURIComponent(activeAccountId)}`}><PillHeader title={t(type==='income'?'common.income':'common.expense')} back="/activity"/><View style={{marginTop:35}}><Accounts selected={activeAccountId} onSelect={setSelectedAccountId}/></View><Text style={s.overviewHeading}>{t(type==='income'?'overview.yourStash':'overview.yourSpend')}</Text><View style={{marginTop:15}}><TransactionList type={type==='income'?'income':'expenses'} accountId={activeAccountId}/></View></Page>;
}

function CategoryButtons({options,selected,onSelect,onDeleteCustom}:{options:SelectableCategoryOption[];selected:string;onSelect:(x:string)=>void;onDeleteCustom:(opt:SelectableCategoryOption)=>void}) {
  return (
    <View style={s.categoryWrap}>
      {options.map((opt) => {
        const isSelected = selected === opt.key;
        return (
          <ScalePressable
            key={opt.key}
            activeScale={0.96}
            onPress={() => onSelect(opt.key)}
            onLongPress={opt.isCustom ? () => onDeleteCustom(opt) : undefined}
            style={[s.categoryButton, isSelected && s.categorySelected]}
          >
            <TablerIcon
              name={opt.isCustom ? 'tag' : resolveCategoryIcon(opt.iconName, opt.label, 'receipt')}
              size={22}
              stroke={1.8}
              color={isSelected ? card : lime}
            />
            <Text style={[s.categoryText, isSelected && { color: card }]}>{opt.label}</Text>
            {opt.isCustom ? (
              <ScalePressable
                activeScale={0.9}
                hitSlop={6}
                onPress={(e) => {
                  e.stopPropagation();
                  onDeleteCustom(opt);
                }}
                style={[
                  s.removeChipBtn,
                  isSelected ? s.removeChipBtnSelected : s.removeChipBtnUnselected,
                ]}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${opt.label}`}
              >
                <TablerIcon name="x" size={12} color={isSelected ? card : muted} stroke={2.5} />
              </ScalePressable>
            ) : null}
          </ScalePressable>
        );
      })}
    </View>
  );
}
function AmountField({label,value,onChange}:{label:string;value:string;onChange:(x:string)=>void}) { const {currency,currencySymbol}=useFinancial(); return <View><Text style={s.fieldLabel}>{label}</Text><View style={s.amountField}><Text style={s.rupee}>{currencySymbol}</Text><TextInput value={value} onChangeText={onChange} keyboardType="decimal-pad" placeholder={currency==='JPY'?'0':'0.00'} placeholderTextColor={muted} style={s.amountInput}/></View></View>; }
/** Single-line text field matching StashNativeScreens card surface and label styling. */
function TextField({
  label,
  value,
  onChange,
  placeholder,
  autoCapitalize,
  autoCorrect,
  maxLength,
}: {
  label: string;
  value: string;
  onChange: (x: string) => void;
  placeholder?: string;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
  autoCorrect?: boolean;
  maxLength?: number;
}) {
  return (
    <View>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChange}
        placeholder={placeholder}
        placeholderTextColor={muted}
        autoCapitalize={autoCapitalize}
        autoCorrect={autoCorrect}
        maxLength={maxLength}
        style={s.textField}
      />
    </View>
  );
}
function NoteField({note,onChange}:{note:string;onChange:(x:string)=>void}) { const {t}=useFinancial(); return <View style={s.noteBox}><Text style={s.noteLabel}>{t('tx.addNote')}</Text><TextInput multiline value={note} onChangeText={onChange} style={s.noteInput}/></View>; }
export function AddTransactionScreen({mode,initialAccountId}:{mode:'income'|'expense'|'transfer'|'transaction'|'budget';initialAccountId?:string}) {
 const {accounts:allAccounts,categories:allCategories,customCategories,openSplitSummaries,splitPeopleHistory,createIncome,createIncomeWithAllocation,createExpense,createTransfer,setBudget,deleteCustomCategory,formatMoney,toBasePaise,t}=useFinancial(); const params=useLocalSearchParams<{type?:string;accountId?:string}>();
 const allocationSubmitting=useRef(false);
 const activeAccounts=getSelectableAccounts(allAccounts); const requestedAccountId=initialAccountId||params.accountId; const validRequestedAccountId=requestedAccountId&&activeAccounts.some(a=>a.id===requestedAccountId)?requestedAccountId:undefined; const initialKind=mode==='expense'||params.type==='EXPENSE'?'expense':'income'; const categoryFor=(name:string)=>allCategories.find(x=>x.name.toLowerCase()===name.toLowerCase())?.id||''; const [kind,setKind]=useState<'income'|'expense'>(initialKind); const [category,setCategory]=useState(()=>categoryFor(mode==='budget'?'Food':initialKind==='income'?'Salary':'Rent')); const [customCategoryName,setCustomCategoryName]=useState(''); const [specificLabel,setSpecificLabel]=useState(''); const [selectedAccount,setAccount]=useState(validRequestedAccountId||activeAccounts[0]?.id||''); const account=selectedAccount&&activeAccounts.some(a=>a.id===selectedAccount)?selectedAccount:validRequestedAccountId||activeAccounts[0]?.id||''; const [destination,setDestination]=useState(activeAccounts[1]?.id||''); const [amount,setAmount]=useState(''); const [date,setDate]=useState(localDate); const [rollover,setRollover]=useState(true); const [note,setNote]=useState(''); const [description,setDescription]=useState(''); const [splitEnabled,setSplitEnabled]=useState(false); const [splitPersonName,setSplitPersonName]=useState(''); const [splitPersonContactId,setSplitPersonContactId]=useState<string|undefined>(undefined); const [splitMode,setSplitMode]=useState<ExpenseSplitMode>('equal'); const [splitFriendShareInput,setSplitFriendShareInput]=useState(''); const [settledSplitPersonKey,setSettledSplitPersonKey]=useState<string|null>(null); const [busy,setBusy]=useState(false);
 const formMode=mode==='transaction'?kind:mode==='transfer'?'transfer':mode;
 const categoryPickerMode:'income'|'expense'|'budget'=formMode==='budget'?'budget':formMode==='income'?'income':'expense';
 const categoryOptions=buildSelectableCategoryOptions({categories:allCategories,customCategories,mode:categoryPickerMode});
 const selectedOption=categoryOptions.find(opt=>opt.key===category)||categoryOptions.find(opt=>opt.categoryId===category);
 const resolvedCategorySave=resolveCategorySelectionForSave({selectedOptionKey:category,options:categoryOptions,customCategoryInput:customCategoryName,specificLabelInput:specificLabel,mode:categoryPickerMode});
 const transactionDescription=description.trim()||resolvedCategorySave.specificLabel||resolvedCategorySave.customCategoryNameToPersist||resolvedCategorySave.customCategoryName||selectedOption?.label||allCategories.find(x=>x.id===category)?.name||t(formMode==='transfer'?'common.transfer':formMode==='income'?'common.income':'common.expense');
 const parsedAmountPaise=toBasePaise(amount);
 const repaymentMatch=formMode==='income'?matchOpenSplitForPerson([specificLabel,description,note],openSplitSummaries):null;
 const isSettlingMatch=Boolean(repaymentMatch&&settledSplitPersonKey===repaymentMatch.summary.personKey);
 const title=mode==='transaction'?t('tx.addTransactions'):mode==='budget'?t('tx.addBudget'):formMode==='income'?t('common.income'):formMode==='expense'?t('common.expense'):t('common.transfer'); const submit=mode==='transfer'?t('tx.recordTransfer'):mode==='transaction'?t('tx.addTransaction'):mode==='income'?t('common.stashAction'):t('tx.addSpend');
 const trimmedNote=note.trim()||undefined;
 const handleSelectCategory=(key:string)=>{triggerEaseInOutLayout();setCategory(key);};
 const handleDeleteCustom=(opt:SelectableCategoryOption)=>{if(!opt.customCategoryId)return;Alert.alert(t('tx.deleteCustomCategoryTitle',{name:opt.label}),t('tx.deleteCustomCategoryMsg',{name:opt.label}),[{text:t('common.cancel'),style:'cancel'},{text:t('common.delete'),style:'destructive',onPress:()=>{void deleteCustomCategory(opt.customCategoryId!).then(()=>{if(category===opt.key){setCategory('cat-other');}}).catch((err:any)=>Alert.alert(t('common.error'),err?.message||t('common.tryAgainLater')));}}]);};
 const ensureValidDate=()=>{if(!isValidCalendarDate(date)){Alert.alert(t('tx.invalidDateTitle'),t('tx.invalidDateMsg'));return false;}return true;};
 const resolveSplitPayload=()=>{if(!splitEnabled||formMode!=='expense')return undefined;const customFriendPaise=splitMode==='custom'?toBasePaise(splitFriendShareInput):undefined;const validation=validateSplitInput({personName:splitPersonName,totalAmountPaise:parsedAmountPaise,mode:splitMode,customFriendSharePaise:customFriendPaise});if(!validation.valid){if(validation.errorCode==='MISSING_PERSON'){throw Error(t('split.validationPersonRequired'));}if(validation.errorCode==='INVALID_FRIEND_SHARE'){throw Error(t('split.validationShareInvalid'));}}return {personName:splitPersonName,personContactId:splitPersonContactId,mode:splitMode,friendShareAmountPaise:customFriendPaise};};
 const handleSubmit=async()=>{if(!ensureValidDate())return;try{setBusy(true);const amountPaise=toBasePaise(amount);if(mode==='transfer'){await createTransfer({amountPaise,description:transactionDescription,date,fromAccountId:account,toAccountId:destination,note:trimmedNote})}else if(formMode==='income'){await createIncome({amountPaise,description:transactionDescription,date,accountId:account,categoryId:resolvedCategorySave.categoryId||undefined,customCategoryId:resolvedCategorySave.customCategoryId,customCategoryName:resolvedCategorySave.customCategoryNameToPersist??resolvedCategorySave.customCategoryName,specificLabel:resolvedCategorySave.specificLabel,note:trimmedNote,settleSplitPersonName:isSettlingMatch&&repaymentMatch?repaymentMatch.summary.personName:undefined})}else{const split=resolveSplitPayload();await createExpense({amountPaise,description:transactionDescription,date,accountId:account,categoryId:resolvedCategorySave.categoryId,customCategoryId:resolvedCategorySave.customCategoryId,customCategoryName:resolvedCategorySave.customCategoryNameToPersist??resolvedCategorySave.customCategoryName,specificLabel:resolvedCategorySave.specificLabel,note:trimmedNote,split})}router.replace('/activity')}catch(e:any){Alert.alert(t('tx.couldNotSave'),e.message)}finally{setBusy(false)}};
 const handleAllocationSuggestion=()=>{if(!ensureValidDate())return;const target=activeAccounts.find(a=>a.type==='SAVINGS'&&a.id!==account);if(!target){Alert.alert(t('tx.noSavingsTitle'),t('tx.noSavingsMsg'));return;}const incomePaise=toBasePaise(amount);const proposed=Math.floor(incomePaise*20/100);if(proposed<=0){Alert.alert(t('tx.enterIncomeTitle'),t('tx.enterIncomeMsg'));return;}Alert.alert(t('tx.suggestedAllocationTitle'),t('tx.suggestedAllocationMsg',{amount:formatMoney(proposed),account:target.name}),[{text:t('common.cancel'),style:'cancel'},{text:t('tx.reviewAndConfirm'),onPress:()=>Alert.alert(t('tx.confirmTransferTitle'),t('tx.confirmTransferMsg',{amount:formatMoney(proposed),account:target.name}),[{text:t('common.goBack'),style:'cancel'},{text:t('common.confirm'),onPress:async()=>{if(allocationSubmitting.current)return;allocationSubmitting.current=true;try{await createIncomeWithAllocation({amountPaise:incomePaise,description:transactionDescription,date,accountId:account,categoryId:resolvedCategorySave.categoryId||undefined,customCategoryId:resolvedCategorySave.customCategoryId,customCategoryName:resolvedCategorySave.customCategoryNameToPersist??resolvedCategorySave.customCategoryName,specificLabel:resolvedCategorySave.specificLabel,note:trimmedNote,allocationAmountPaise:proposed,toAccountId:target.id,settleSplitPersonName:isSettlingMatch&&repaymentMatch?repaymentMatch.summary.personName:undefined});router.replace('/activity')}catch(e:any){Alert.alert(t('tx.couldNotSave'),e.message)}finally{allocationSubmitting.current=false}}}])}])};
 return <Page active={mode==='budget'?'Budgets':'Activity'} top={60}><PillHeader title={title} back={mode==='budget'?'/budgets':'/activity'}/>
 {mode==='transaction'&&<View style={s.toggleRow}>{(['income','expense'] as const).map(x=><ScalePressable key={x} activeScale={0.96} onPress={()=>{triggerEaseInOutLayout();setKind(x);setCategory(categoryFor(x==='income'?'Salary':'Rent'));setCustomCategoryName('');setSpecificLabel('');setSplitEnabled(false);setSettledSplitPersonKey(null);}} style={[s.typeToggle,kind===x&&s.typeToggleOn]}><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[s.typeToggleText,kind===x&&{color:card}]}>{t(x==='income'?'common.income':'common.expense')}</Text></ScalePressable>)}</View>}
 {mode!=='budget'&&<View style={{marginTop:mode==='transaction'?24:35}}><AmountField label={t('tx.addAmount')} value={amount} onChange={setAmount}/></View>}
 {mode==='budget'&&<View style={{marginTop:51}}><Text style={s.selectLabel}>{t('tx.selectCategory')}</Text><CategoryButtons options={categoryOptions} selected={category} onSelect={handleSelectCategory} onDeleteCustom={handleDeleteCustom}/><OthersDetailsCard showCustomCategoryInput={Boolean(selectedOption?.isOther)} showSpecificLabelInput={false} customCategoryName={customCategoryName} onChangeCustomCategoryName={setCustomCategoryName} specificLabel={specificLabel} onChangeSpecificLabel={setSpecificLabel}/></View>}
 {mode==='budget'&&<View style={{marginTop:33}}><AmountField label={t('tx.addBudgetLabel')} value={amount} onChange={setAmount}/></View>}
 {mode==='budget'?<><ScalePressable activeScale={0.985} onPress={()=>setRollover(!rollover)} style={s.rollCard}><View style={{flex:1}}><Text style={s.rollTitle}>{t('tx.monthlyRollover')}</Text><Text style={s.rollDesc}>{t('tx.monthlyRolloverDesc')}</Text></View><View style={s.switch}><View style={[s.switchDot,rollover&&{alignSelf:'flex-end'}]}/></View></ScalePressable><ScalePressable onPress={async()=>{try{if(!category)throw Error(t('tx.chooseCategory'));await setBudget(resolvedCategorySave.categoryId,toBasePaise(amount),rollover,{customCategoryId:resolvedCategorySave.customCategoryId,customCategoryName:resolvedCategorySave.customCategoryNameToPersist??resolvedCategorySave.customCategoryName});router.replace('/budgets')}catch(e:any){Alert.alert(t('tx.couldNotSave'),e.message)}}} style={s.submit}><Text style={s.submitText}>{submit}</Text></ScalePressable></>:<>
 {mode==='transfer'?<><View style={{marginTop:45}}><Text style={s.selectLabel}>{t('tx.selectStash')}</Text><Accounts compact selected={account} onSelect={setAccount}/></View><View style={{marginTop:39}}><Text style={s.selectLabel}>{t('tx.transferTo')}</Text><Accounts compact selected={destination} onSelect={setDestination}/></View></>:<><View style={{marginTop:mode==='transaction'?24:45}}><Text style={s.selectLabel}>{t('tx.selectStash')}</Text><Accounts compact selected={account} onSelect={setAccount}/></View><View style={{marginTop:mode==='transaction'?24:45}}><Text style={s.selectLabel}>{t('tx.selectCategory')}</Text><CategoryButtons options={categoryOptions} selected={category} onSelect={handleSelectCategory} onDeleteCustom={handleDeleteCustom}/><OthersDetailsCard showCustomCategoryInput={Boolean(selectedOption?.isOther)} showSpecificLabelInput={Boolean(selectedOption?.isOther||selectedOption?.isCustom)} customCategoryName={customCategoryName} onChangeCustomCategoryName={setCustomCategoryName} specificLabel={specificLabel} onChangeSpecificLabel={setSpecificLabel}/></View>{formMode==='expense'&&<SplitExpenseCard enabled={splitEnabled} onToggleEnabled={setSplitEnabled} totalAmountPaise={parsedAmountPaise} personName={splitPersonName} onChangePersonName={setSplitPersonName} personContactId={splitPersonContactId} onChangePersonContactId={setSplitPersonContactId} mode={splitMode} onChangeMode={setSplitMode} friendShareInput={splitFriendShareInput} onChangeFriendShareInput={setSplitFriendShareInput} recentPeople={splitPeopleHistory} containerStyle={{marginTop:20}}/>}</>}
 <View style={{marginTop:24}}><TextField label={t('tx.description')} value={description} onChange={setDescription} placeholder={t('tx.optionalDescription')}/></View>
 <View style={{marginTop:24}}><TextField label={t('tx.dateLabel')} value={date} onChange={setDate} placeholder="YYYY-MM-DD" autoCapitalize="none" autoCorrect={false} maxLength={10}/></View>
 <View style={{marginTop:24}}><NoteField note={note} onChange={setNote}/></View>
 {formMode==='income'&&<RepaymentMatchBanner match={repaymentMatch} incomeAmountPaise={parsedAmountPaise} settled={isSettlingMatch} onToggleSettle={()=>{if(!repaymentMatch)return;triggerEaseInOutLayout();setSettledSplitPersonKey(prev=>prev===repaymentMatch.summary.personKey?null:repaymentMatch.summary.personKey);}} containerStyle={{marginTop:24}}/>}
 <ScalePressable disabled={busy} onPress={handleSubmit} style={[s.submit,mode==='transaction'&&s.submitWide,repaymentMatch&&{marginTop:20}]}><Text style={s.submitText}>{busy?t('common.saving'):submit}</Text></ScalePressable>
 {formMode==='income'&&<ScalePressable activeScale={0.96} onPress={handleAllocationSuggestion} style={{padding:12,alignItems:'center'}}><Text style={{color:lime}}>{t('tx.reviewAllocation')}</Text></ScalePressable>}</>}
 </Page>;
}

const SIMULATOR_PRESETS: { id: string; labelKey: TranslationKey; payload: NotificationCapturePayload }[] = [
  {
    id: 'swiggy',
    labelKey: 'sim.presetSwiggy',
    payload: {
      sourcePackage: 'com.google.android.apps.nbu.paisa.user',
      title: 'Google Pay',
      text: 'Paid ₹250.00 to Swiggy',
    },
  },
  {
    id: 'bank-debit',
    labelKey: 'sim.presetBankDebit',
    payload: {
      sourcePackage: 'HDFCBK',
      title: 'HDFC Bank',
      text: 'Rs.450.00 debited from A/c **1234 on 06-12-26 to VPA zomato@okaxis',
    },
  },
  {
    id: 'salary',
    labelKey: 'sim.presetSalary',
    payload: {
      sourcePackage: 'ICICIB',
      title: 'ICICI Bank',
      text: 'INR 15,000.00 credited to A/c XX5678 Info: SALARY ACME CORP',
    },
  },
  {
    id: 'otp',
    labelKey: 'sim.presetOtp',
    payload: {
      sourcePackage: 'HDFCBK',
      title: 'HDFC Bank',
      text: 'Your OTP for transaction of Rs. 500 at Amazon is 482910',
    },
  },
];

export function SettingsScreen() {
  const {
    accounts,
    resetToDemo,
    clearAllData,
    currency,
    currencySymbol,
    language,
    formatMoney,
    pendingTransactions,
    openQuickCategorize,
    ingestNotification,
    nativeCaptureSupported,
    notificationPermissionGranted,
    autoCaptureEnabled,
    allowedCapturePackages,
    captureDiagnostics,
    recentJsIngestOutcomes,
    refreshNotificationPermission,
    refreshCaptureDiagnostics,
    openNotificationSettings,
    setAutoCaptureEnabled,
    setAllowedCapturePackages,
    t,
  } = useFinancial();
  const [customPackageInput, setCustomPackageInput] = useState('');
  const [customAlertText, setCustomAlertText] = useState('');
  const [simFeedback, setSimFeedback] = useState<string | null>(null);
  const [simBusy, setSimBusy] = useState(false);
  const [diagRefreshing, setDiagRefreshing] = useState(false);
  const [setupModalOpen, setSetupModalOpen] = useState(false);
  const hasOpenedSetupModalRef = useRef(false);

  useEffect(() => {
    if (nativeCaptureSupported) {
      void refreshCaptureDiagnostics().catch(() => undefined);
    }
  }, [nativeCaptureSupported, refreshCaptureDiagnostics]);

  const activeAccountsCount = accounts.filter((a) => !a.isArchived).length;
  const rows = [
    [t('settings.manageAccounts'), t('settings.accountsCount', { count: activeAccountsCount }), 'wallet', '/accounts'],
    [t('settings.language'), getLanguageConfig(language).nativeLabel, 'language', '/language'],
    [t('settings.currency'), `${currency} (${currencySymbol})`, 'coin', '/currency'],
  ] as const;

  const presetPackagesSet = new Set(CAPTURE_SOURCE_PRESETS.map((p) => p.packageName));
  const customPackages = allowedCapturePackages.filter((pkg) => !presetPackagesSet.has(pkg));

  const togglePackage = async (packageName: string) => {
    try {
      const next = allowedCapturePackages.includes(packageName)
        ? allowedCapturePackages.filter((pkg) => pkg !== packageName)
        : [...allowedCapturePackages, packageName];
      await setAllowedCapturePackages(next);
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'));
    }
  };

  const handleAddCustomPackage = async () => {
    const trimmed = customPackageInput.trim();
    if (!trimmed) return;
    try {
      await setAllowedCapturePackages(normalizePackageList([...allowedCapturePackages, trimmed]));
      setCustomPackageInput('');
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'));
    }
  };

  const handleAllowAppFromDiagnostic = async (packageName: string) => {
    const trimmed = packageName.trim();
    if (!trimmed) return;
    try {
      await setAllowedCapturePackages(normalizePackageList([...allowedCapturePackages, trimmed]));
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'));
    }
  };

  const handleRefreshDiagnostics = async () => {
    if (diagRefreshing) return;
    try {
      setDiagRefreshing(true);
      await refreshCaptureDiagnostics();
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'));
    } finally {
      setDiagRefreshing(false);
    }
  };

  const diagnosticRows = SHOW_DEV_TOOLS
    ? mergeCaptureDiagnostics(
        captureDiagnostics.recentNotifications,
        recentJsIngestOutcomes
      )
    : [];

  const handleToggleAutoCapture = async () => {
    const nextEnabled = !autoCaptureEnabled;
    try {
      await setAutoCaptureEnabled(nextEnabled);
      if (nextEnabled) {
        const granted = await refreshNotificationPermission().catch(
          () => notificationPermissionGranted
        );
        if (!granted || !hasOpenedSetupModalRef.current) {
          hasOpenedSetupModalRef.current = true;
          setSetupModalOpen(true);
        }
      }
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'));
    }
  };

  const runSimulatedAlert = async (payload: NotificationCapturePayload) => {
    if (simBusy || !payload.text.trim()) return;
    try {
      setSimBusy(true);
      const res = await ingestNotification(payload);
      if (res.outcome === 'queued' && res.item) {
        setSimFeedback(
          t('sim.queuedMsg', {
            merchant: res.item.parsedMerchant,
            amount: formatMoney(res.item.parsedAmountPaise),
          })
        );
        openQuickCategorize(res.item.id);
      } else if (res.outcome === 'duplicate' && res.item) {
        setSimFeedback(
          t('sim.duplicateMsg', {
            merchant: res.item.parsedMerchant,
            amount: formatMoney(res.item.parsedAmountPaise),
          })
        );
      } else {
        setSimFeedback(t('sim.ignoredMsg'));
      }
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'));
    } finally {
      setSimBusy(false);
    }
  };

  return (
    <Page active="Settings" top={30} isMainTab>
      <PageTitle title={t('settings.title')} subtitle={t('settings.subtitle')} />
      <View style={{ marginTop: 28 }}>
        {rows.map(([title, sub, icon, path], i) => (
          <ScalePressable
            key={path}
            activeScale={0.985}
            disabled={!path}
            onPress={path ? () => router.push(path as never) : undefined}
            style={[s.settingsRow, i < 2 && s.settingsDivider]}
          >
            <View style={s.settingsIcon}>
              <TablerIcon name={icon} size={32} color={lime} stroke={1.8} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.settingsTitle}>{title}</Text>
              <Text style={s.settingsSub}>{sub}</Text>
            </View>
          </ScalePressable>
        ))}
      </View>

      {/* Auto-Capture (Android) Card */}
      <View style={s.simCard}>
        <View style={s.simHeader}>
          <View style={{ flex: 1 }}>
            <Text style={s.simTitle}>{t('capture.sectionTitle')}</Text>
            <Text style={s.simSub}>{t('capture.sectionSubtitle')}</Text>
          </View>
          {nativeCaptureSupported ? (
            <View style={[s.captureStatusPill, notificationPermissionGranted ? s.captureStatusOn : s.captureStatusOff]}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[s.captureStatusText, notificationPermissionGranted ? s.captureStatusTextOn : s.captureStatusTextOff]}
              >
                {t(notificationPermissionGranted ? 'capture.statusGranted' : 'capture.statusRequired')}
              </Text>
            </View>
          ) : null}
        </View>

        {!nativeCaptureSupported ? (
          <View style={s.captureFallbackBox}>
            <Text style={s.captureFallbackTitle}>{t('capture.unavailableTitle')}</Text>
            <Text style={s.captureFallbackBody}>{t('capture.unavailableBody')}</Text>
          </View>
        ) : (
          <>
            <View style={s.captureActionRow}>
              <ScalePressable
                onPress={() => void openNotificationSettings()}
                style={[s.captureAccessBtn, { flex: 1.35 }]}
              >
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={s.captureAccessBtnText}>
                  {t('capture.openSettingsButton')}
                </Text>
              </ScalePressable>
              <ScalePressable
                onPress={() => {
                  hasOpenedSetupModalRef.current = true;
                  setSetupModalOpen(true);
                }}
                style={s.captureGuideBtn}
              >
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={s.captureGuideBtnText}>
                  {t('capture.setupGuideButton')}
                </Text>
              </ScalePressable>
            </View>

            <ScalePressable
              activeScale={0.985}
              onPress={() => void handleToggleAutoCapture()}
              accessibilityRole="switch"
              accessibilityState={{ checked: autoCaptureEnabled }}
              style={s.captureToggleRow}
            >
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={s.captureToggleTitle}>{t('capture.enableLabel')}</Text>
                <Text style={s.captureToggleHint}>{t('capture.enableHint')}</Text>
              </View>
              <View style={[s.rollover, !autoCaptureEnabled && s.rolloverOff]}>
                <View style={[s.rollDot, autoCaptureEnabled ? s.rollDotOn : s.rollDotOff]} />
              </View>
            </ScalePressable>

            <Text style={s.captureAppsLabel}>{t('capture.monitoredApps')}</Text>
            <View style={s.simPresetGrid}>
              {CAPTURE_SOURCE_PRESETS.map((preset) => {
                const active = allowedCapturePackages.includes(preset.packageName);
                return (
                  <ScalePressable
                    key={preset.id}
                    activeScale={0.96}
                    onPress={() => void togglePackage(preset.packageName)}
                    style={[s.captureAppChip, active && s.captureAppChipOn]}
                  >
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={[s.captureAppText, active && s.captureAppTextOn]}
                    >
                      {preset.label}
                    </Text>
                  </ScalePressable>
                );
              })}
              {customPackages.map((pkg) => (
                <ScalePressable
                  key={pkg}
                  activeScale={0.96}
                  onPress={() => void togglePackage(pkg)}
                  style={[s.captureAppChip, s.captureAppChipOn]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={[s.captureAppText, s.captureAppTextOn]}
                  >
                    {pkg} ×
                  </Text>
                </ScalePressable>
              ))}
            </View>

            <View style={s.captureCustomRow}>
              <TextInput
                value={customPackageInput}
                onChangeText={setCustomPackageInput}
                placeholder={t('capture.customPkgPlaceholder')}
                placeholderTextColor={Colors.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                style={s.captureCustomInput}
              />
              <ScalePressable
                disabled={!customPackageInput.trim()}
                onPress={() => void handleAddCustomPackage()}
                style={[s.captureAddBtn, !customPackageInput.trim() && s.simButtonDisabled]}
              >
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={s.captureAddBtnText}>
                  {t('capture.addPkgButton')}
                </Text>
              </ScalePressable>
            </View>

            {/* Capture Diagnostics */}
            <View style={s.diagContainer}>
              <View style={s.diagHeaderRow}>
                <Text style={s.diagTitle}>{t('capture.diagnosticsTitle')}</Text>
                <ScalePressable
                  disabled={diagRefreshing}
                  onPress={() => void handleRefreshDiagnostics()}
                  style={[s.diagRefreshBtn, diagRefreshing && s.simButtonDisabled]}
                >
                  <Text style={s.diagRefreshText}>{t('capture.diagnosticsRefresh')}</Text>
                </ScalePressable>
              </View>

              <View
                style={[
                  s.diagServiceBox,
                  captureDiagnostics.serviceConnected ? s.diagServiceBoxOn : s.diagServiceBoxOff,
                ]}
              >
                <View
                  style={[
                    s.diagStatusDot,
                    captureDiagnostics.serviceConnected ? s.diagStatusDotOn : s.diagStatusDotOff,
                  ]}
                />
                <Text style={s.diagServiceLabel}>{t('capture.serviceBoundLabel')}</Text>
                <Text
                  style={[
                    s.diagServiceValue,
                    captureDiagnostics.serviceConnected ? s.diagServiceValueOn : s.diagServiceValueOff,
                  ]}
                >
                  {t(
                    captureDiagnostics.serviceConnected
                      ? 'capture.serviceConnected'
                      : 'capture.serviceNotBound'
                  )}
                </Text>
              </View>

              {SHOW_DEV_TOOLS ? (
                diagnosticRows.length === 0 ? (
                  <Text style={s.diagEmpty}>{t('capture.diagnosticsEmpty')}</Text>
                ) : (
                  <View style={s.diagList}>
                    {diagnosticRows.map((row) => {
                      const displaySnippet =
                        row.title && row.textSnippet && !row.textSnippet.startsWith(row.title)
                          ? `${row.title}: ${row.textSnippet}`
                          : row.textSnippet || row.title || '';
                      const showAllowBtn =
                        row.nativeDecision === 'ignored_package_not_allowed' &&
                        Boolean(row.sourcePackage);
                      const alreadyAllowed =
                        showAllowBtn && allowedCapturePackages.includes(row.sourcePackage);

                      return (
                        <View key={row.id} style={s.diagRow}>
                          <View style={s.diagRowTop}>
                            <Text
                              numberOfLines={1}
                              ellipsizeMode="middle"
                              style={s.diagPkg}
                            >
                              {row.sourcePackage || 'unknown'}
                            </Text>
                            <Text style={s.diagTime}>{formatDiagnosticTime(row.timestampMs)}</Text>
                          </View>

                          {displaySnippet ? (
                            <Text numberOfLines={2} style={s.diagSnippet}>
                              {displaySnippet}
                            </Text>
                          ) : null}

                          <View style={s.diagMetaRow}>
                            <View style={s.diagBadges}>
                              {row.nativeDecision ? (
                                <View style={[s.diagPill, getNativeDecisionPillStyle(row.nativeDecision)]}>
                                  <Text
                                    style={[
                                      s.diagPillText,
                                      getNativeDecisionTextStyle(row.nativeDecision),
                                    ]}
                                  >
                                    {t('capture.kotlinDecisionLabel', { decision: row.nativeDecision })}
                                  </Text>
                                </View>
                              ) : null}

                              {row.jsOutcome ? (
                                <View style={[s.diagPill, getJsOutcomePillStyle(row.jsOutcome)]}>
                                  <Text style={[s.diagPillText, getJsOutcomeTextStyle(row.jsOutcome)]}>
                                    {t('capture.jsOutcomeLabel', { outcome: row.jsOutcome })}
                                  </Text>
                                </View>
                              ) : row.nativeDecision === 'staged' ? (
                                <View style={s.diagPillMuted}>
                                  <Text style={s.diagPillTextMuted}>
                                    {t('capture.jsOutcomeLabel', {
                                      outcome: t('capture.jsPendingFlush'),
                                    })}
                                  </Text>
                                </View>
                              ) : null}
                            </View>

                            {showAllowBtn ? (
                              alreadyAllowed ? (
                                <View style={s.diagAllowedPill}>
                                  <Text style={s.diagAllowedPillText}>{t('capture.allowedAppDone')}</Text>
                                </View>
                              ) : (
                                <ScalePressable
                                  onPress={() => void handleAllowAppFromDiagnostic(row.sourcePackage)}
                                  style={s.diagAllowBtn}
                                >
                                  <Text style={s.diagAllowBtnText}>{t('capture.allowAppButton')}</Text>
                                </ScalePressable>
                              )
                            ) : null}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )
              ) : null}
            </View>
          </>
        )}
      </View>

      {/* Notification Simulator Card (Dev Only) */}
      {SHOW_DEV_TOOLS && (
        <View style={s.simCard}>
          <View style={s.simHeader}>
            <View style={{ flex: 1 }}>
              <Text style={s.simTitle}>{t('sim.sectionTitle')}</Text>
              <Text style={s.simSub}>{t('sim.sectionSubtitle')}</Text>
            </View>
            {pendingTransactions.length > 0 && (
              <ScalePressable onPress={() => openQuickCategorize()} style={s.simPendingPill}>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={s.simPendingPillText}>
                  {t('pending.badgeLabel', { count: pendingTransactions.length })}
                </Text>
              </ScalePressable>
            )}
          </View>

          <View style={s.simPresetGrid}>
            {SIMULATOR_PRESETS.map((preset) => (
              <ScalePressable
                key={preset.id}
                disabled={simBusy}
                onPress={() => void runSimulatedAlert(preset.payload)}
                style={s.simPresetChip}
              >
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={s.simPresetText}>
                  {t(preset.labelKey)}
                </Text>
              </ScalePressable>
            ))}
          </View>

          <TextInput
            value={customAlertText}
            onChangeText={setCustomAlertText}
            placeholder={t('sim.customPlaceholder')}
            placeholderTextColor={Colors.textSecondary}
            multiline
            style={s.simInput}
          />
          <ScalePressable
            disabled={simBusy || !customAlertText.trim()}
            onPress={() => void runSimulatedAlert({ sourcePackage: 'HDFCBK', text: customAlertText })}
            style={[s.simButton, (simBusy || !customAlertText.trim()) && s.simButtonDisabled]}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={s.simButtonText}>
              {t('sim.simulateButton')}
            </Text>
          </ScalePressable>

          {simFeedback ? <Text style={s.simFeedback}>{simFeedback}</Text> : null}
        </View>
      )}

      <View style={{ marginTop: 20, gap: 12 }}>
        {SHOW_DEV_TOOLS && (
          <ScalePressable
            activeScale={0.98}
            style={s.dataAction}
            onPress={() =>
              Alert.alert(t('settings.resetSampleTitle'), t('settings.resetSampleMsg'), [
                { text: t('common.cancel'), style: 'cancel' },
                {
                  text: t('settings.reset'),
                  style: 'destructive',
                  onPress: () => resetToDemo().then(() => router.replace('/')),
                },
              ])
            }
          >
            <TablerIcon name="receipt" size={22} color={lime} />
            <Text style={s.dataActionText}>{t('settings.resetSample')}</Text>
          </ScalePressable>
        )}
        <ScalePressable
          activeScale={0.98}
          style={s.dataAction}
          onPress={() =>
            Alert.alert(t('settings.clearAllTitle'), t('settings.clearAllMsg'), [
              { text: t('common.cancel'), style: 'cancel' },
              {
                text: t('settings.clear'),
                style: 'destructive',
                onPress: () => clearAllData().then(() => router.replace('/')),
              },
            ])
          }
        >
          <TablerIcon name="filter" size={22} color="#ff7474" />
          <Text style={[s.dataActionText, { color: '#ff7474' }]}>{t('settings.clearAll')}</Text>
        </ScalePressable>
      </View>

      <AutoCaptureSetupModal
        visible={setupModalOpen}
        onClose={() => setSetupModalOpen(false)}
      />
    </Page>
  );
}
export function AccountsScreen() { const {accounts,deleteAccount,updateAccount,formatMoney,t}=useFinancial(); return <Page active="Settings" top={60}><PillHeader title={t('accounts.title')} back="/settings"/><View style={s.accountChoices}>{accounts.map(a=><ScalePressable key={a.id} activeScale={0.97} onPress={()=>Alert.alert(a.name,`${formatMoney(a.currentBalancePaise||0)} · ${a.type}`,[{text:t('common.close')},{text:t('common.edit'),onPress:()=>router.push({pathname:'/accounts/edit',params:{id:a.id}} as never)},{text:t(a.isArchived?'accounts.unarchive':'accounts.archive'),onPress:()=>updateAccount(a.id,{name:a.name,type:a.type,openingBalancePaise:a.openingBalancePaise,description:a.description,isArchived:!a.isArchived})},{text:t('common.delete'),style:'destructive',onPress:()=>deleteAccount(a.id).catch(e=>Alert.alert(t('activity.cannotDelete'),e.message))}])} style={a.isArchived?s.accountChoiceOff:s.accountChoiceOn}><TablerIcon name={a.type==='CASH'?'pig-money':'building-bank'} size={53} color={a.isArchived?muted:card} stroke={1.8}/><View style={{flex:1}}><Text style={a.isArchived?s.choiceOffText:s.choiceOnText}>{a.name}</Text><Text style={{color:a.isArchived?muted:card}}>{formatMoney(a.currentBalancePaise||0)}</Text></View></ScalePressable>)}<ScalePressable activeScale={0.97} onPress={()=>router.push('/accounts/add')} style={s.addAccount}><View style={s.addAccountCircle}><TablerIcon name="plus" size={40} color={lime} stroke={2}/></View></ScalePressable></View></Page>; }
/** Language selector screen matching the dark/lime card aesthetic of CurrencyScreen. */
export function LanguageScreen() {
  const { language, setLanguage, t } = useFinancial();
  const [savingCode, setSavingCode] = useState<string | null>(null);

  const handleSelectLanguage = async (code: (typeof SUPPORTED_LANGUAGES)[number]['code']) => {
    if (savingCode) return;
    try {
      setSavingCode(code);
      await setLanguage(code);
    } catch (err: any) {
      Alert.alert(t('language.updateErrorTitle'), err?.message || t('common.tryAgainLater'));
    } finally {
      setSavingCode(null);
    }
  };

  return (
    <Page active="Settings" top={60}>
      <PillHeader title={t('settings.language')} back="/settings" />
      <Text style={s.languagePrompt}>{t('language.selectPrompt')}</Text>
      <View style={s.currencyChoices}>
        {SUPPORTED_LANGUAGES.map((item) => {
          const isSelected = language === item.code;
          return (
            <ScalePressable
              key={item.code}
              activeScale={0.97}
              disabled={savingCode !== null}
              onPress={() => void handleSelectLanguage(item.code)}
              style={isSelected ? s.currencyChoiceOn : s.currencyChoiceOff}
            >
              <View style={{ flex: 1 }}>
                <Text style={isSelected ? s.currencyTitleOn : s.currencyTitleOff}>
                  {item.nativeLabel}
                </Text>
                <Text style={isSelected ? s.currencyPreviewOn : s.currencyPreviewOff}>
                  {item.englishLabel}
                </Text>
              </View>
            </ScalePressable>
          );
        })}
      </View>
    </Page>
  );
}
/** Currency selector screen matching the dark/lime card aesthetic of AccountsScreen and LanguageScreen. */
export function CurrencyScreen() {
  const { currency, setCurrency, t } = useFinancial();
  const [savingCode, setSavingCode] = useState<string | null>(null);

  const handleSelectCurrency = async (code: (typeof SUPPORTED_CURRENCIES)[number]['code']) => {
    if (savingCode) return;
    try {
      setSavingCode(code);
      await setCurrency(code);
    } catch (err: any) {
      Alert.alert(t('currency.updateErrorTitle'), err?.message || t('common.tryAgainLater'));
    } finally {
      setSavingCode(null);
    }
  };

  return (
    <Page active="Settings" top={60}>
      <PillHeader title={t('settings.currency')} back="/settings" />
      <Text style={s.languagePrompt}>{t('currency.selectPrompt')}</Text>
      <View style={s.currencyChoices}>
        {SUPPORTED_CURRENCIES.map((item) => {
          const isSelected = currency === item.code;
          const preview = `₹10,000 = ${formatCurrencyFromBase(1000000, item.code)}`;
          return (
            <ScalePressable
              key={item.code}
              activeScale={0.97}
              disabled={savingCode !== null}
              onPress={() => void handleSelectCurrency(item.code)}
              style={isSelected ? s.currencyChoiceOn : s.currencyChoiceOff}
            >
              <View style={s.currencyBadge}>
                <Text style={[s.currencyBadgeText, isSelected ? s.currencyBadgeTextOn : s.currencyBadgeTextOff]}>
                  {item.symbol}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={isSelected ? s.currencyTitleOn : s.currencyTitleOff}>
                  {t(`currency.name.${item.code}` as TranslationKey)} ({item.code})
                </Text>
                <Text style={isSelected ? s.currencyPreviewOn : s.currencyPreviewOff}>
                  {preview}
                </Text>
              </View>
            </ScalePressable>
          );
        })}
      </View>
    </Page>
  );
}

function localDate(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}

function formatDiagnosticTime(timestampMs: number): string {
  const d = new Date(timestampMs);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function getNativeDecisionPillStyle(decision: NativeCaptureDecision) {
  if (decision === 'staged') return s.diagPillLime;
  if (decision === 'ignored_package_not_allowed') return s.diagPillAmber;
  if (decision === 'ignored_disabled') return s.diagPillDanger;
  return s.diagPillMuted;
}

function getNativeDecisionTextStyle(decision: NativeCaptureDecision) {
  if (decision === 'staged') return s.diagPillTextLime;
  if (decision === 'ignored_package_not_allowed') return s.diagPillTextAmber;
  if (decision === 'ignored_disabled') return s.diagPillTextDanger;
  return s.diagPillTextMuted;
}

function getJsOutcomePillStyle(outcome: JsIngestDiagnosticOutcome) {
  if (outcome === 'queued') return s.diagPillLime;
  if (outcome === 'duplicate') return s.diagPillAmber;
  return s.diagPillDanger;
}

function getJsOutcomeTextStyle(outcome: JsIngestDiagnosticOutcome) {
  if (outcome === 'queued') return s.diagPillTextLime;
  if (outcome === 'duplicate') return s.diagPillTextAmber;
  return s.diagPillTextDanger;
}

const s=StyleSheet.create({
 screen:{flex:1,backgroundColor:dark},canvas:{flex:1,width:'100%',maxWidth:MaxContentWidth,alignSelf:'center',position:'relative'},animatedCanvas:{flex:1,width:'100%'},pageScroll:{flex:1},content:{width:'100%',maxWidth:MaxContentWidth,alignSelf:'center',paddingHorizontal:23,paddingBottom:140},
 nav:{position:'absolute',alignSelf:'center',width:'88.3%',maxWidth:347,height:50,borderRadius:30,backgroundColor:card,flexDirection:'row',alignItems:'center',justifyContent:'space-around'},navItem:{minWidth:63,paddingHorizontal:2,alignItems:'center',gap:2},navLabel:{fontSize:8},navActive:{fontFamily:FontFamily.bold,color:'#fff'},navInactive:{fontFamily:FontFamily.medium,color:muted},
 pillHeader:{minHeight:48,alignItems:'center',justifyContent:'center'},back:{position:'absolute',left:0,top:10.5,width:27,height:27,borderRadius:14,backgroundColor:lime,alignItems:'center',justifyContent:'center'},pillTitle:{marginHorizontal:35,maxWidth:'100%',overflow:'hidden',borderRadius:24,backgroundColor:card,paddingHorizontal:20,paddingVertical:7,color:lime,fontSize:28,fontFamily:FontFamily.extraBold,textAlign:'center'},
 pageTitle:{paddingTop:14},pageTitleText:{fontSize:28,lineHeight:32,includeFontPadding:false,color:lime,fontFamily:FontFamily.extraBold},pageSubtitle:{marginTop:0,fontSize:12,lineHeight:15,includeFontPadding:false,fontFamily:FontFamily.bold,color:'#fff'},fab:{position:'absolute',right:18,width:56,height:56,borderRadius:28,backgroundColor:lime,alignItems:'center',justifyContent:'center'},
  stats:{marginTop:15,flexDirection:'row',gap:7},stat:{flex:1,borderRadius:16,backgroundColor:card,paddingHorizontal:12,paddingVertical:18,gap:8},statLabel:{fontSize:10,lineHeight:13,includeFontPadding:false,fontFamily:FontFamily.semiBold,color:muted},statValue:{fontSize:15,lineHeight:19,includeFontPadding:false,fontFamily:FontFamily.semiBold},search:{marginTop:24,height:36,borderRadius:16,backgroundColor:card,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:10},searchInput:{flex:1,minWidth:0,color:'#fff',fontFamily:FontFamily.semiBold,fontSize:15,padding:0},filtersScroll:{marginTop:12,flexGrow:0},filters:{flexDirection:'row',alignItems:'center',gap:8,paddingRight:4},filter:{borderRadius:18,paddingHorizontal:14,paddingVertical:8,backgroundColor:card},filterOn:{backgroundColor:lime},filterText:{fontFamily:FontFamily.medium,fontSize:15,color:'#fff'},filterTextOn:{fontFamily:FontFamily.semiBold,color:card},owedStripSection:{marginTop:16,gap:8},owedStripTitle:{fontSize:12,fontFamily:FontFamily.bold,color:muted,textTransform:'uppercase',letterSpacing:0.5},owedStripScroll:{flexDirection:'row',alignItems:'center',gap:8,paddingRight:4},owedPill:{borderRadius:BorderRadius.full,backgroundColor:card,borderWidth:1,borderColor:'rgba(197, 242, 119, 0.32)',paddingHorizontal:12,paddingVertical:8,flexDirection:'row',alignItems:'center',gap:7},owedPillText:{fontSize:13,fontFamily:FontFamily.bold,color:'#fff'},today:{marginTop:24,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},todayTitle:{fontSize:20,fontFamily:FontFamily.bold,color:'#fff'},todayDate:{fontSize:14,fontFamily:FontFamily.semiBold,color:muted},activityList:{marginTop:16},activityRow:{minHeight:82,alignItems:'center',flexDirection:'row',gap:10},activityDivider:{borderBottomWidth:2,borderBottomColor:divider},activityIcon:{width:50,height:50,borderRadius:12,backgroundColor:card,alignItems:'center',justifyContent:'center'},activityName:{fontSize:16,fontFamily:FontFamily.bold,color:'#fff'},activitySub:{marginTop:3,fontSize:10,fontFamily:FontFamily.medium,color:'#fff'},activitySubInline:{fontSize:10,fontFamily:FontFamily.medium,color:'#fff',flexShrink:1},metaBadgesRow:{marginTop:4,flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:6},customBadge:{borderRadius:BorderRadius.full,backgroundColor:Colors.accentDim,borderWidth:1,borderColor:'rgba(197, 242, 119, 0.32)',paddingHorizontal:7,paddingVertical:2},customBadgeText:{fontSize:10,fontFamily:FontFamily.bold,color:lime},specificBadge:{borderRadius:BorderRadius.full,backgroundColor:dark,borderWidth:1,borderColor:divider,paddingHorizontal:7,paddingVertical:2,maxWidth:140},specificBadgeText:{fontSize:10,fontFamily:FontFamily.semiBold,color:'#fff'},activityAmount:{flexShrink:0,fontSize:15,fontFamily:FontFamily.bold,color:'#fff'},
  month:{marginTop:15,height:55,borderRadius:16,backgroundColor:card,paddingHorizontal:22,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},monthCenter:{flexDirection:'row',alignItems:'center',gap:17},monthText:{fontSize:24,fontFamily:FontFamily.bold,color:'#fff'},budgetList:{marginTop:24,gap:0},budgetCard:{borderRadius:24,backgroundColor:card,paddingHorizontal:22,paddingVertical:22,position:'relative'},budgetDivided:{marginTop:48},budgetDividerLine:{position:'absolute',top:-25,left:9,right:9,borderTopWidth:1,borderColor:divider},budgetHead:{minHeight:40,flexDirection:'row',alignItems:'flex-start',gap:11},budgetIcon:{width:40,height:40,borderRadius:12,backgroundColor:lime,alignItems:'center',justifyContent:'center'},budgetNameRow:{flexDirection:'row',alignItems:'center',gap:6,flexWrap:'wrap'},budgetName:{fontSize:14,fontFamily:FontFamily.bold,color:'#fff'},budgetAmount:{marginTop:2,fontSize:10,fontFamily:FontFamily.medium,color:'#fff'},rolloverInfo:{alignItems:'center',marginTop:0},rollover:{marginTop:0,width:32,height:16,borderRadius:9,borderWidth:2,borderColor:lime,justifyContent:'center',paddingHorizontal:1},rolloverOff:{opacity:0.5},rollDot:{width:10,height:10,borderRadius:5,backgroundColor:lime},rollDotOn:{alignSelf:'flex-end'},rollDotOff:{alignSelf:'flex-start'},rollText:{marginTop:3,fontSize:10,fontFamily:FontFamily.bold,color:muted},progressSection:{marginTop:14},progressIndicatorRow:{position:'relative',height:28,marginBottom:4},progress:{height:9,borderRadius:6,backgroundColor:divider,overflow:'hidden'},progressFill:{height:9,borderRadius:6,backgroundColor:lime},percent:{position:'absolute',top:0,fontSize:14,lineHeight:17,fontFamily:FontFamily.bold,color:'#fff'},marker:{position:'absolute',top:18,width:10,textAlign:'center',fontSize:9,lineHeight:10,color:lime},stashedLabel:{marginTop:14,fontSize:16,fontFamily:FontFamily.bold,color:muted},stashedAmount:{marginTop:2,fontSize:16,fontFamily:FontFamily.bold,color:lime},
 accountGrid:{flexDirection:'row',gap:10},accountCard:{flex:1,height:137,borderRadius:12,paddingHorizontal:15,paddingVertical:14,justifyContent:'space-between'},selectedAccount:{backgroundColor:lime},unselectedAccount:{backgroundColor:card},accountHeading:{flexDirection:'row',alignItems:'center',gap:8},accountName:{fontSize:16,fontFamily:FontFamily.bold,flexShrink:1},accountTotals:{alignItems:'center'},totalLabel:{fontSize:20,fontFamily:FontFamily.bold},totalValue:{marginTop:10,fontSize:20,fontFamily:FontFamily.bold},overviewHeading:{marginTop:49,fontSize:20,fontFamily:FontFamily.bold,color:lime},txList:{borderRadius:20,backgroundColor:card,paddingHorizontal:15,paddingVertical:3},txItem:{minHeight:81,flexDirection:'row',alignItems:'center',gap:10},txDivider:{borderBottomWidth:1,borderColor:divider},txIcon:{width:45,height:45,borderRadius:12,backgroundColor:lime,alignItems:'center',justifyContent:'center'},txTitle:{fontSize:16,fontFamily:FontFamily.bold,color:'#fff'},txDate:{marginTop:2,fontSize:10,fontFamily:FontFamily.medium,color:muted},txValue:{fontSize:20,fontFamily:FontFamily.bold,color:'#fff'},
  toggleRow:{marginTop:35,flexDirection:'row',gap:20},typeToggle:{flex:1,height:48,paddingHorizontal:10,borderRadius:24,backgroundColor:card,alignItems:'center',justifyContent:'center'},typeToggleOn:{backgroundColor:lime},typeToggleText:{fontSize:28,fontFamily:FontFamily.extraBold,textTransform:'capitalize',color:lime},fieldLabel:{fontSize:15,fontFamily:FontFamily.bold,color:muted},amountField:{marginTop:2,height:74,borderRadius:12,backgroundColor:card,paddingHorizontal:24,flexDirection:'row',alignItems:'center',gap:20},rupee:{fontSize:48,fontFamily:FontFamily.extraBold,color:lime},amountInput:{flex:1,minWidth:0,padding:0,fontSize:48,fontFamily:FontFamily.extraBold,color:'#fff'},textField:{marginTop:6,height:50,borderRadius:12,backgroundColor:card,paddingHorizontal:14,color:'#fff',fontFamily:FontFamily.semiBold,fontSize:15},selectLabel:{marginBottom:2,fontSize:15,fontFamily:FontFamily.bold,color:muted},compactAccounts:{flexDirection:'row',gap:10},compactAccount:{flex:1,height:50,borderRadius:12,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:8},categoryWrap:{flexDirection:'row',flexWrap:'wrap',columnGap:12,rowGap:15},categoryButton:{height:40,borderRadius:13,paddingHorizontal:12,flexDirection:'row',alignItems:'center',gap:9,backgroundColor:card},categorySelected:{backgroundColor:lime},categoryText:{fontSize:15,fontFamily:FontFamily.bold,color:lime},removeChipBtn:{marginLeft:2,width:20,height:20,borderRadius:10,alignItems:'center',justifyContent:'center'},removeChipBtnSelected:{backgroundColor:'rgba(25, 25, 31, 0.14)'},removeChipBtnUnselected:{backgroundColor:'rgba(255, 255, 255, 0.08)'},noteBox:{minHeight:93,borderRadius:12,backgroundColor:card,padding:10},noteLabel:{fontSize:15,fontFamily:FontFamily.bold,color:lime},noteInput:{marginTop:8,minHeight:47,color:'#fff',textAlignVertical:'top'},rollCard:{marginTop:35,minHeight:99,borderRadius:24,backgroundColor:card,padding:15,flexDirection:'row',alignItems:'flex-start',gap:10},rollTitle:{fontSize:20,fontFamily:FontFamily.bold,color:lime},rollDesc:{marginTop:2,fontSize:12,fontFamily:FontFamily.bold,color:muted},switch:{marginTop:8,width:48,height:26,borderRadius:14,borderWidth:3,borderColor:lime,padding:3,justifyContent:'center'},switchDot:{width:14,height:14,borderRadius:7,backgroundColor:lime},submit:{alignSelf:'center',marginTop:45,minHeight:48,paddingHorizontal:22,borderRadius:24,backgroundColor:lime,alignItems:'center',justifyContent:'center'},submitWide:{alignSelf:'stretch'},submitText:{fontSize:24,fontFamily:FontFamily.extraBold,color:card},
 settingsRow:{minHeight:82,flexDirection:'row',alignItems:'center',gap:14},settingsDivider:{borderBottomWidth:2,borderBottomColor:divider},settingsIcon:{width:50,height:50,borderRadius:14,backgroundColor:card,alignItems:'center',justifyContent:'center'},settingsTitle:{fontSize:16,fontFamily:FontFamily.bold,color:'#fff'},settingsSub:{marginTop:5,fontSize:10,fontFamily:FontFamily.medium,color:'#fff'},dataAction:{minHeight:56,borderRadius:14,paddingHorizontal:16,backgroundColor:card,flexDirection:'row',alignItems:'center',gap:12},dataActionText:{fontSize:16,fontFamily:FontFamily.bold,color:'#fff'},accountChoices:{marginTop:52,gap:50},accountChoiceOn:{height:112,borderRadius:15,paddingHorizontal:30,flexDirection:'row',alignItems:'center',gap:18,backgroundColor:lime},accountChoiceOff:{height:112,borderRadius:15,paddingHorizontal:30,flexDirection:'row',alignItems:'center',gap:18,backgroundColor:card},choiceOnText:{fontSize:32,fontFamily:FontFamily.bold,color:card},choiceOffText:{fontSize:32,fontFamily:FontFamily.bold,color:muted},addAccount:{height:112,borderRadius:15,backgroundColor:card,alignItems:'center',justifyContent:'center'},addAccountCircle:{width:54,height:54,borderWidth:3,borderColor:lime,borderRadius:27,alignItems:'center',justifyContent:'center'},languagePrompt:{marginTop:42,marginHorizontal:9,fontSize:15,fontFamily:FontFamily.bold,color:muted},languageChoices:{marginTop:45,gap:49},languageButton:{height:112,borderRadius:15,alignItems:'center',justifyContent:'center'},languageOn:{backgroundColor:lime},languageOff:{backgroundColor:card},languageText:{fontSize:32,fontFamily:FontFamily.bold},
 currencyChoices:{marginTop:32,gap:18},currencyChoiceOn:{minHeight:96,borderRadius:15,paddingHorizontal:22,paddingVertical:18,flexDirection:'row',alignItems:'center',gap:16,backgroundColor:lime},currencyChoiceOff:{minHeight:96,borderRadius:15,paddingHorizontal:22,paddingVertical:18,flexDirection:'row',alignItems:'center',gap:16,backgroundColor:card},currencyBadge:{width:52,height:52,borderRadius:14,backgroundColor:'transparent',alignItems:'center',justifyContent:'center'},currencyBadgeText:{fontSize:24,fontFamily:FontFamily.extraBold},currencyBadgeTextOn:{color:card},currencyBadgeTextOff:{color:lime},currencyTitleOn:{fontSize:18,fontFamily:FontFamily.bold,color:card},currencyTitleOff:{fontSize:18,fontFamily:FontFamily.bold,color:'#fff'},currencyPreviewOn:{marginTop:4,fontSize:13,fontFamily:FontFamily.semiBold,color:card},currencyPreviewOff:{marginTop:4,fontSize:13,fontFamily:FontFamily.medium,color:muted},
 simCard:{marginTop:Spacing.xl+2,borderRadius:BorderRadius.card,backgroundColor:Colors.cardBackground,padding:Spacing.lg,borderWidth:1,borderColor:Colors.cardBorderSubtle,gap:Spacing.md},simHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:Spacing.sm+2},simTitle:{fontSize:16,fontFamily:FontFamily.bold,color:Colors.textPrimary},simSub:{marginTop:2,fontSize:10,fontFamily:FontFamily.bold,color:Colors.textSecondary,letterSpacing:0.4},simPendingPill:{borderRadius:BorderRadius.full,borderWidth:1,borderColor:Colors.accent,paddingHorizontal:Spacing.sm+2,paddingVertical:5,backgroundColor:Colors.accentDim},simPendingPillText:{fontSize:11,fontFamily:FontFamily.bold,color:Colors.accent},simPresetGrid:{flexDirection:'row',flexWrap:'wrap',gap:Spacing.sm},simPresetChip:{borderRadius:BorderRadius.md,backgroundColor:Colors.background,borderWidth:1,borderColor:Colors.cardBorderSubtle,paddingHorizontal:Spacing.md,paddingVertical:Spacing.sm},simPresetText:{fontSize:12,fontFamily:FontFamily.bold,color:Colors.accent},simInput:{minHeight:62,borderRadius:BorderRadius.md,backgroundColor:Colors.background,borderWidth:1,borderColor:Colors.cardBorderSubtle,paddingHorizontal:Spacing.md,paddingVertical:Spacing.sm+2,color:Colors.textPrimary,fontFamily:FontFamily.medium,fontSize:13,textAlignVertical:'top'},simButton:{height:44,borderRadius:BorderRadius.full,backgroundColor:Colors.accent,alignItems:'center',justifyContent:'center',paddingHorizontal:Spacing.lg},simButtonDisabled:{opacity:0.45},simButtonText:{fontSize:14,fontFamily:FontFamily.extraBold,color:'#111114'},simFeedback:{fontSize:12,fontFamily:FontFamily.medium,color:Colors.accent},
 captureStatusPill:{borderRadius:BorderRadius.full,paddingHorizontal:Spacing.sm+2,paddingVertical:5,borderWidth:1,maxWidth:'48%'},captureStatusOn:{backgroundColor:Colors.accentDim,borderColor:Colors.accent},captureStatusOff:{backgroundColor:Colors.dangerDim,borderColor:Colors.danger},captureStatusText:{fontSize:11,fontFamily:FontFamily.bold},captureStatusTextOn:{color:Colors.accent},captureStatusTextOff:{color:Colors.danger},captureFallbackBox:{borderRadius:BorderRadius.lg,backgroundColor:Colors.background,borderWidth:1,borderColor:Colors.cardBorderSubtle,padding:Spacing.md,gap:Spacing.xs},captureFallbackTitle:{fontSize:13,fontFamily:FontFamily.bold,color:Colors.textPrimary},captureFallbackBody:{fontSize:12,fontFamily:FontFamily.regular,color:Colors.textSecondary,lineHeight:17},captureActionRow:{flexDirection:'row',alignItems:'center',gap:Spacing.sm},captureAccessBtn:{height:44,borderRadius:BorderRadius.full,backgroundColor:Colors.accent,alignItems:'center',justifyContent:'center',paddingHorizontal:Spacing.md+2},captureAccessBtnText:{fontSize:13,fontFamily:FontFamily.extraBold,color:'#111114'},captureGuideBtn:{flex:0.85,height:44,borderRadius:BorderRadius.full,backgroundColor:Colors.background,borderWidth:1,borderColor:Colors.accent,alignItems:'center',justifyContent:'center',paddingHorizontal:Spacing.md},captureGuideBtnText:{fontSize:12,fontFamily:FontFamily.bold,color:Colors.accent},captureToggleRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',borderRadius:BorderRadius.lg,backgroundColor:Colors.background,borderWidth:1,borderColor:Colors.cardBorderSubtle,paddingHorizontal:Spacing.md,paddingVertical:Spacing.sm+2},captureToggleTitle:{fontSize:14,fontFamily:FontFamily.bold,color:Colors.textPrimary},captureToggleHint:{marginTop:2,fontSize:11,fontFamily:FontFamily.regular,color:Colors.textSecondary,lineHeight:15},captureAppsLabel:{fontSize:12,fontFamily:FontFamily.bold,color:Colors.textSecondary},captureAppChip:{borderRadius:BorderRadius.md,backgroundColor:Colors.background,borderWidth:1,borderColor:Colors.cardBorderSubtle,paddingHorizontal:Spacing.md,paddingVertical:7},captureAppChipOn:{backgroundColor:Colors.accent,borderColor:Colors.accent},captureAppText:{fontSize:12,fontFamily:FontFamily.bold,color:Colors.textPrimary},captureAppTextOn:{color:'#111114'},captureCustomRow:{flexDirection:'row',alignItems:'center',gap:Spacing.sm},captureCustomInput:{flex:1,minWidth:0,height:44,borderRadius:BorderRadius.md,backgroundColor:Colors.background,borderWidth:1,borderColor:Colors.cardBorderSubtle,paddingHorizontal:Spacing.md,color:Colors.textPrimary,fontFamily:FontFamily.medium,fontSize:12},captureAddBtn:{height:44,borderRadius:BorderRadius.md,backgroundColor:Colors.background,borderWidth:1,borderColor:Colors.accent,paddingHorizontal:Spacing.md+2,alignItems:'center',justifyContent:'center'},captureAddBtnText:{fontSize:12,fontFamily:FontFamily.bold,color:Colors.accent},
 diagContainer:{marginTop:Spacing.xs,paddingTop:Spacing.md,borderTopWidth:1,borderTopColor:Colors.divider,gap:Spacing.sm},diagHeaderRow:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:Spacing.sm},diagTitle:{fontSize:12,fontFamily:FontFamily.bold,color:Colors.textSecondary},diagRefreshBtn:{borderRadius:BorderRadius.full,borderWidth:1,borderColor:Colors.cardBorderSubtle,backgroundColor:Colors.background,paddingHorizontal:Spacing.sm+2,paddingVertical:5},diagRefreshText:{fontSize:11,fontFamily:FontFamily.bold,color:Colors.accent},diagServiceBox:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6,borderRadius:BorderRadius.md,borderWidth:1,paddingHorizontal:Spacing.md,paddingVertical:Spacing.sm+1},diagServiceBoxOn:{backgroundColor:Colors.accentDim,borderColor:Colors.accent},diagServiceBoxOff:{backgroundColor:Colors.dangerDim,borderColor:Colors.danger},diagStatusDot:{width:7,height:7,borderRadius:BorderRadius.full},diagStatusDotOn:{backgroundColor:Colors.accent},diagStatusDotOff:{backgroundColor:Colors.danger},diagServiceLabel:{fontSize:11,fontFamily:FontFamily.bold,color:Colors.textPrimary},diagServiceValue:{fontSize:11,fontFamily:FontFamily.bold,flexShrink:1},diagServiceValueOn:{color:Colors.accent},diagServiceValueOff:{color:Colors.danger},diagEmpty:{fontSize:11,fontFamily:FontFamily.regular,color:Colors.textSecondary,lineHeight:16},diagList:{gap:Spacing.sm},diagRow:{borderRadius:BorderRadius.md,backgroundColor:Colors.background,borderWidth:1,borderColor:Colors.cardBorderSubtle,padding:Spacing.sm+2,gap:5},diagRowTop:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:Spacing.sm},diagPkg:{flex:1,minWidth:0,fontSize:11,fontFamily:FontFamily.bold,color:Colors.textPrimary},diagTime:{fontSize:10,fontFamily:FontFamily.medium,color:Colors.textSecondary},diagSnippet:{fontSize:11,fontFamily:FontFamily.regular,color:Colors.textSecondary,lineHeight:15},diagMetaRow:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:6,marginTop:2},diagBadges:{flexDirection:'row',flexWrap:'wrap',alignItems:'center',gap:6,flex:1,minWidth:0},diagPill:{borderRadius:BorderRadius.sm,borderWidth:1,paddingHorizontal:7,paddingVertical:3},diagPillLime:{borderColor:Colors.accent,backgroundColor:Colors.accentDim},diagPillAmber:{borderColor:'#f6c453',backgroundColor:'rgba(246, 196, 83, 0.14)'},diagPillDanger:{borderColor:Colors.danger,backgroundColor:Colors.dangerDim},diagPillMuted:{borderRadius:BorderRadius.sm,borderWidth:1,borderColor:Colors.divider,backgroundColor:Colors.cardBackground,paddingHorizontal:7,paddingVertical:3},diagPillText:{fontSize:10,fontFamily:FontFamily.bold},diagPillTextLime:{color:Colors.accent},diagPillTextAmber:{color:'#f6c453'},diagPillTextDanger:{color:Colors.danger},diagPillTextMuted:{fontSize:10,fontFamily:FontFamily.bold,color:Colors.textSecondary},diagAllowBtn:{borderRadius:BorderRadius.sm,borderWidth:1,borderColor:Colors.accent,backgroundColor:Colors.accentDim,paddingHorizontal:9,paddingVertical:4},diagAllowBtnText:{fontSize:10,fontFamily:FontFamily.extraBold,color:Colors.accent},diagAllowedPill:{borderRadius:BorderRadius.sm,borderWidth:1,borderColor:Colors.divider,backgroundColor:Colors.cardBackground,paddingHorizontal:Spacing.sm,paddingVertical:4},diagAllowedPillText:{fontSize:10,fontFamily:FontFamily.bold,color:Colors.accent},
});

export function TransactionRoute() { const params=useLocalSearchParams<{type?:string;accountId?:string}>(); return <AddTransactionScreen mode={params.type==='INCOME'?'income':params.type==='EXPENSE'?'expense':'transaction'} initialAccountId={params.accountId}/>; }
