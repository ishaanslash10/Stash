import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, getFloatingNavBottomOffset } from '@/constants/theme';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontFamily } from '@/constants/fonts';
import { TranslationKey } from '@/constants/i18n';
import { useFinancial } from '@/context/FinancialContext';
import { ScalePressable } from '@/components/ScalePressable';
import { NavTabId } from '@/utils/animations';

export type { NavTabId };

interface FloatingBottomNavProps {
  activeTab?: NavTabId;
  homeReference?: boolean;
  activeLabel?: boolean;
  frameIconSizing?: boolean;
}

interface NavItemConfig {
  id: NavTabId;
  labelKey: TranslationKey;
  route: string;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'Home', labelKey: 'nav.home', route: '/' },
  { id: 'Budgets', labelKey: 'nav.budgets', route: '/budgets' },
  { id: 'Activity', labelKey: 'nav.activity', route: '/activity' },
  { id: 'Settings', labelKey: 'nav.settings', route: '/settings' },
];

const NAV_ASSETS: Record<NavTabId, number> = {
  Home: require('@/assets/images/home/nav-home.svg'),
  Budgets: require('@/assets/images/home/nav-budgets.svg'),
  Activity: require('@/assets/images/home/nav-activity.svg'),
  Settings: require('@/assets/images/home/nav-settings.svg'),
};

export const FloatingBottomNav: React.FC<FloatingBottomNavProps> = ({
  activeTab = 'Home',
  activeLabel = true,
}) => {
  const { t } = useFinancial();
  const insets = useSafeAreaInsets();
  const bottomOffset = getFloatingNavBottomOffset(insets.bottom);

  const handleTabPress = (tab: NavItemConfig) => {
    if (tab.id !== activeTab) router.replace(tab.route as any);
  };

  return (
    <View style={[styles.floatingWrapper, { bottom: bottomOffset }]} pointerEvents="box-none">
      <View style={styles.navBar} accessibilityRole="tablist">
        {NAV_ITEMS.map((item) => {
          const isActive = item.id === activeTab;
          const label = t(item.labelKey);
          return (
            <ScalePressable
              key={item.id}
              activeScale={0.94}
              style={styles.navButton}
              onPress={() => handleTabPress(item)}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: isActive }}
            >
              <Image
                source={NAV_ASSETS[item.id]}
                style={[
                  styles.navIcon,
                  { tintColor: isActive ? Colors.accent : Colors.navInactive },
                ]}
                contentFit="contain"
              />
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.78}
                style={[
                  styles.navLabel,
                  isActive && activeLabel ? styles.activeNavLabel : styles.inactiveNavLabel,
                ]}
              >
                {label}
              </Text>
            </ScalePressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  floatingWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 100,
  },
  navBar: {
    flexDirection: 'row',
    backgroundColor: Colors.navBackground,
    borderRadius: 9999,
    height: 50,
    width: '100%',
    maxWidth: 347,
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  navButton: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    width: 63,
    minWidth: 63,
    height: 50,
    gap: 2,
  },
  navIcon: {
    width: 22,
    height: 22,
  },
  navLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 8,
    lineHeight: 10,
  },
  activeNavLabel: {
    color: Colors.white,
    fontFamily: FontFamily.bold,
  },
  inactiveNavLabel: {
    color: Colors.navInactive,
    fontFamily: FontFamily.medium,
  },
});
