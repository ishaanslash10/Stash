import { Easing, LayoutAnimation, Platform, UIManager } from 'react-native';

export type NavTabId = 'Home' | 'Budgets' | 'Activity' | 'Settings';

export const MOTION_TIMINGS = {
  tabDurationMs: 220,
  screenEnterMs: 200,
  backdropInMs: 180,
  backdropOutMs: 150,
  sheetOutMs: 180,
  inlineRevealMs: 200,
  easingOut: Easing.out(Easing.cubic),
  sheetSpring: {
    damping: 22,
    stiffness: 240,
    mass: 0.9,
  },
} as const;

const TAB_ORDER: Record<NavTabId, number> = {
  Home: 0,
  Budgets: 1,
  Activity: 2,
  Settings: 3,
};

let lastFocusedTab: NavTabId | null = null;

/**
 * Records the currently focused main tab and returns the directional slide multiplier
 * (-1 when moving left, +1 when moving right, 0 on initial mount or same tab).
 */
export function peekTabTransitionDirection(nextTab: NavTabId): -1 | 0 | 1 {
  if (!lastFocusedTab || lastFocusedTab === nextTab) {
    return 0;
  }
  return TAB_ORDER[nextTab] > TAB_ORDER[lastFocusedTab] ? 1 : -1;
}

/**
 * Records the currently focused main tab and returns the directional slide multiplier
 * (-1 when moving left, +1 when moving right, 0 on initial mount or same tab).
 */
export function consumeTabTransitionDirection(nextTab: NavTabId): -1 | 0 | 1 {
  const direction = peekTabTransitionDirection(nextTab);
  lastFocusedTab = nextTab;
  return direction;
}

let layoutAnimationInitialized = false;

/** Enables LayoutAnimation once on Android platforms cleanly. */
export function enableAndroidLayoutAnimation(): void {
  if (layoutAnimationInitialized) return;
  layoutAnimationInitialized = true;
  if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  }
}

/** Schedules an easeInEaseOut native LayoutAnimation before the next layout state change. */
export function triggerEaseInOutLayout(): void {
  enableAndroidLayoutAnimation();
  if (typeof LayoutAnimation?.configureNext === 'function') {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  }
}
