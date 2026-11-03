import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Colors } from '@/constants/theme';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { FontFamily } from '@/constants/fonts';

export type NavTabId = 'Home' | 'Budgets' | 'Activity' | 'Settings';

interface FloatingBottomNavProps {
  activeTab?: NavTabId;
  homeReference?: boolean;
  activeLabel?: boolean;
  frameIconSizing?: boolean;
}

interface NavItemConfig {
  id: NavTabId;
  label: string;
  route: string;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'Home', label: 'Home', route: '/' },
  { id: 'Budgets', label: 'Budgets', route: '/budgets' },
  { id: 'Activity', label: 'Activity', route: '/activity' },
  { id: 'Settings', label: 'Settings', route: '/settings' },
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
  const handleTabPress = (tab: NavItemConfig) => {
    if (tab.id !== activeTab) router.push(tab.route as any);
  };

  return (
    <View style={styles.floatingWrapper} pointerEvents="box-none">
      <View style={styles.navBar} accessibilityRole="tablist">
        {NAV_ITEMS.map((item) => {
          const isActive = item.id === activeTab;
          return (
            <TouchableOpacity
              key={item.id}
              style={styles.navButton}
              activeOpacity={0.7}
              onPress={() => handleTabPress(item)}
              accessibilityRole="tab"
              accessibilityLabel={item.label}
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
                style={[
                  styles.navLabel,
                  isActive && activeLabel ? styles.activeNavLabel : styles.inactiveNavLabel,
                ]}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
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
    bottom: 14,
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
