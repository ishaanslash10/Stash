import React, { useCallback, useEffect, useState } from 'react';
import { Animated, StyleProp, ViewStyle } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  consumeTabTransitionDirection,
  MOTION_TIMINGS,
  NavTabId,
  peekTabTransitionDirection,
} from '@/utils/animations';

interface TabTransitionContainerProps {
  tabId: NavTabId;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Lightweight GPU-accelerated fade + directional horizontal glide (220ms)
 * triggered inside useFocusEffect whenever a main bottom-navigation tab gains focus.
 */
export const TabTransitionContainer: React.FC<TabTransitionContainerProps> = ({
  tabId,
  children,
  style,
}) => {
  const [opacity] = useState(
    () => new Animated.Value(peekTabTransitionDirection(tabId) === 0 ? 1 : 0)
  );
  const [translateX] = useState(
    () => new Animated.Value(peekTabTransitionDirection(tabId) * 20)
  );

  useFocusEffect(
    useCallback(() => {
      const direction = consumeTabTransitionDirection(tabId);
      if (direction === 0) {
        opacity.setValue(1);
        translateX.setValue(0);
        return;
      }

      opacity.setValue(0);
      translateX.setValue(direction * 20);

      let cancelled = false;
      let activeAnim: Animated.CompositeAnimation | null = null;
      const frameId = requestAnimationFrame(() => {
        if (cancelled) return;
        activeAnim = Animated.parallel([
          Animated.timing(opacity, {
            toValue: 1,
            duration: MOTION_TIMINGS.tabDurationMs,
            easing: MOTION_TIMINGS.easingOut,
            useNativeDriver: true,
          }),
          Animated.timing(translateX, {
            toValue: 0,
            duration: MOTION_TIMINGS.tabDurationMs,
            easing: MOTION_TIMINGS.easingOut,
            useNativeDriver: true,
          }),
        ]);
        activeAnim.start();
      });

      return () => {
        cancelled = true;
        cancelAnimationFrame(frameId);
        activeAnim?.stop();
      };
    }, [opacity, tabId, translateX])
  );

  return (
    <Animated.View
      collapsable={false}
      style={[style, { opacity, transform: [{ translateX }] }]}
    >
      {children}
    </Animated.View>
  );
};

interface ScreenEntranceContainerProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Cohesive ~200ms fade + subtle vertical rise for pushed forms, sub-views, and cards. */
export const ScreenEntranceContainer: React.FC<ScreenEntranceContainerProps> = ({
  children,
  style,
}) => {
  const [opacity] = useState(() => new Animated.Value(0.4));
  const [translateY] = useState(() => new Animated.Value(10));

  useEffect(() => {
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: MOTION_TIMINGS.screenEnterMs,
        easing: MOTION_TIMINGS.easingOut,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: MOTION_TIMINGS.screenEnterMs,
        easing: MOTION_TIMINGS.easingOut,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [opacity, translateY]);

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
};
