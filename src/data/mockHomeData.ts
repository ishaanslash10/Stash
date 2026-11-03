export interface AccountSummary {
  totalBalance: string; // ₹25,000.00
  monthlySpending: string; // ₹8,450
}

export interface QuickActionItem {
  id: string;
  label: string;
  iconName: string;
  iconFamily: 'Ionicons' | 'MaterialCommunityIcons' | 'Feather';
}

export interface BudgetCategoryItem {
  id: string;
  name: string;
  spent: number;
  allocated: number;
  percentage: number;
  iconName: string;
}

export interface HomeData {
  header: {
    title: string;
    subtitle: string;
  };
  summary: AccountSummary;
  quickActions: QuickActionItem[];
  budgetItems: BudgetCategoryItem[];
  activeTab: 'Home' | 'Budgets' | 'Activity' | 'Settings';
}

export const MOCK_HOME_DATA: HomeData = {
  header: {
    title: 'STASH',
    subtitle: 'MONEY, IN YOUR CONTROL',
  },
  summary: {
    totalBalance: '₹25,000.00',
    monthlySpending: '₹8,450',
  },
  quickActions: [
    {
      id: 'income',
      label: 'Income',
      iconName: 'arrow-down-outline',
      iconFamily: 'Ionicons',
    },
    {
      id: 'expense',
      label: 'Expense',
      iconName: 'arrow-up-outline',
      iconFamily: 'Ionicons',
    },
    {
      id: 'transfer',
      label: 'Transfer',
      iconName: 'swap-horizontal-outline',
      iconFamily: 'Ionicons',
    },
  ],
  budgetItems: [
    {
      id: 'food',
      name: 'Food',
      spent: 3200,
      allocated: 5000,
      percentage: 64,
      iconName: 'restaurant-outline',
    },
    {
      id: 'travel',
      name: 'Travel',
      spent: 1200,
      allocated: 2000,
      percentage: 60,
      iconName: 'car-outline',
    },
  ],
  activeTab: 'Home',
};
