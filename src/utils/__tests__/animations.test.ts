import {
  consumeTabTransitionDirection,
  MOTION_TIMINGS,
  peekTabTransitionDirection,
} from '@/utils/animations';

jest.mock('react-native', () => ({
  Easing: {
    cubic: (t: number) => t * t * t,
    out: (fn: (t: number) => number) => fn,
  },
  LayoutAnimation: {
    Presets: { easeInEaseOut: {} },
    configureNext: jest.fn(),
  },
  Platform: { OS: 'android' },
  UIManager: {
    setLayoutAnimationEnabledExperimental: jest.fn(),
  },
}));

describe('tab switching transition direction helpers', () => {
  it('uses 220ms tab transition timing with easingOut curve', () => {
    expect(MOTION_TIMINGS.tabDurationMs).toBe(220);
    expect(typeof MOTION_TIMINGS.easingOut).toBe('function');
  });

  it('computes +1 when moving right, -1 when moving left, and 0 on same/initial tab', () => {
    // First tab focus has no prior tab -> 0
    expect(peekTabTransitionDirection('Home')).toBe(0);
    expect(consumeTabTransitionDirection('Home')).toBe(0);

    // Moving right: Home -> Budgets (+1)
    expect(peekTabTransitionDirection('Budgets')).toBe(1);
    expect(peekTabTransitionDirection('Budgets')).toBe(1);
    expect(consumeTabTransitionDirection('Budgets')).toBe(1);

    // Returning / re-focusing same tab -> 0
    expect(peekTabTransitionDirection('Budgets')).toBe(0);
    expect(consumeTabTransitionDirection('Budgets')).toBe(0);

    // Moving right: Budgets -> Settings (+1)
    expect(consumeTabTransitionDirection('Settings')).toBe(1);

    // Moving left: Settings -> Activity (-1)
    expect(peekTabTransitionDirection('Activity')).toBe(-1);
    expect(consumeTabTransitionDirection('Activity')).toBe(-1);

    // Moving left: Activity -> Home (-1)
    expect(consumeTabTransitionDirection('Home')).toBe(-1);
  });
});
