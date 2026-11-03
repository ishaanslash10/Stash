import React from 'react';
import { Image } from 'expo-image';
import { ImageStyle, StyleProp } from 'react-native';

const ICONS = {
  back: { lime: require('@/assets/images/home/back-lime.svg'), dark: require('@/assets/images/home/back-dark.svg') },
  bank: { lime: require('@/assets/images/home/bank-lime.svg'), dark: require('@/assets/images/home/bank-dark.svg') },
  wallet: { lime: require('@/assets/images/home/wallet-inactive.svg'), dark: require('@/assets/images/home/wallet-active.svg') },
  bankLarge: { lime: require('@/assets/images/home/bank-large-lime.svg'), dark: require('@/assets/images/home/bank-large-dark.svg') },
  walletLarge: { lime: require('@/assets/images/home/wallet-large-inactive.svg'), dark: require('@/assets/images/home/wallet-large-active.svg') },
  accountPlus: { lime: require('@/assets/images/home/account-plus-lime.svg'), dark: require('@/assets/images/home/account-plus-dark.svg') },
  activityFood: { lime: require('@/assets/images/home/activity-food-lime.svg'), dark: require('@/assets/images/home/activity-food-dark.svg') },
  activitySearch: { lime: require('@/assets/images/home/activity-search-lime.svg'), dark: require('@/assets/images/home/activity-search-dark.svg') },
  activityFilter: { lime: require('@/assets/images/home/activity-filter-lime.svg'), dark: require('@/assets/images/home/activity-filter-dark.svg') },
  activityIncome: { lime: require('@/assets/images/home/activity-income-lime.svg'), dark: require('@/assets/images/home/activity-income-dark.svg') },
  activityTransfer: { lime: require('@/assets/images/home/activity-transfer-lime.svg'), dark: require('@/assets/images/home/activity-transfer-dark.svg') },
  categorySalary: { lime: require('@/assets/images/home/category-salary-lime.svg'), dark: require('@/assets/images/home/category-salary-dark.svg') },
  categoryPocket: { lime: require('@/assets/images/home/category-pocket-lime.svg'), dark: require('@/assets/images/home/category-pocket-dark.svg') },
  categoryFriend: { lime: require('@/assets/images/home/category-friend-lime.svg'), dark: require('@/assets/images/home/category-friend-dark.svg') },
  categoryOther: { lime: require('@/assets/images/home/category-other-lime.svg'), dark: require('@/assets/images/home/category-other-dark.svg') },
  categoryRent: { lime: require('@/assets/images/home/category-rent-lime.svg'), dark: require('@/assets/images/home/category-rent-dark.svg') },
  categoryFood: { lime: require('@/assets/images/home/category-food-lime.svg'), dark: require('@/assets/images/home/category-food-dark.svg') },
  categoryExpenseFriend: { lime: require('@/assets/images/home/category-expense-friend-lime.svg'), dark: require('@/assets/images/home/category-expense-friend-dark.svg') },
  categoryExpenseOther: { lime: require('@/assets/images/home/category-expense-other-lime.svg'), dark: require('@/assets/images/home/category-expense-other-dark.svg') },
  categoryTravel: { lime: require('@/assets/images/home/category-travel-lime.svg'), dark: require('@/assets/images/home/category-travel-dark.svg') },
  settingsAccounts: { lime: require('@/assets/images/home/settings-accounts-lime.svg'), dark: require('@/assets/images/home/settings-accounts-dark.svg') },
  settingsLanguage: { lime: require('@/assets/images/home/settings-language-lime.svg'), dark: require('@/assets/images/home/settings-language-dark.svg') },
  settingsCurrency: { lime: require('@/assets/images/home/settings-currency-lime.svg'), dark: require('@/assets/images/home/settings-currency-dark.svg') },
  budgetFood: { lime: require('@/assets/images/home/budget-food-lime.svg'), dark: require('@/assets/images/home/budget-food-dark.svg') },
  budgetTravel: { lime: require('@/assets/images/home/budget-travel-lime.svg'), dark: require('@/assets/images/home/budget-travel-dark.svg') },
  budgetEntertainment: { lime: require('@/assets/images/home/budget-entertainment-lime.svg'), dark: require('@/assets/images/home/budget-entertainment-dark.svg') },
  budgetMonthPrev: { lime: require('@/assets/images/home/budget-month-prev-lime.svg'), dark: require('@/assets/images/home/budget-month-prev-dark.svg') },
  budgetMonthNext: { lime: require('@/assets/images/home/budget-month-next-lime.svg'), dark: require('@/assets/images/home/budget-month-next-dark.svg') },
  budgetCalendar: { lime: require('@/assets/images/home/budget-calendar-lime.svg'), dark: require('@/assets/images/home/budget-calendar-dark.svg') },
  budgetSwitch: { lime: require('@/assets/images/home/budget-switch-lime.svg'), dark: require('@/assets/images/home/budget-switch-dark.svg') },
  budgetMarker: { lime: require('@/assets/images/home/budget-marker-lime.svg'), dark: require('@/assets/images/home/budget-marker-dark.svg') },
  plus: { lime: require('@/assets/images/home/fab-plus-lime.svg'), dark: require('@/assets/images/home/fab-plus-dark.svg') },
} as const;

export type FigmaIconName = keyof typeof ICONS;

export function FigmaIcon({
  name,
  size,
  color,
  style,
}: {
  name: FigmaIconName;
  size: number;
  color: string;
  style?: StyleProp<ImageStyle>;
}) {
  const palette = color.toUpperCase() === '#000000' || color.toUpperCase() === '#19191F' ? 'dark' : 'lime';
  return <Image source={ICONS[name][palette]} style={[{ width: size, height: size }, style]} contentFit="contain" />;
}
