import React, { useCallback, useEffect, useState } from 'react';
import { Animated, StyleProp, ViewStyle } from 'react-native';
import { useFocusEffect } from 'expo-router';
import {
  consumeTabTransitionDirection,
  MOTION_TIMINGS,
  NavTabId,
} from '@/utils/animations';

interface TabTransitionContainerProps {
  tabId: NavTabId;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Lightweight GPU-accelerated fade + directional horizontal glide (~200ms)
 * triggered whenever a main bottom-navigation tab gains focus.
 */
export const TabTransitionContainer: React.FC<TabTransitionContainerProps> = ({
  tabId,
  children,
  style,
}) => {
  const [opacity] = useState(() => new Animated.Value(1));
  const [translateX] = useState(() => new Animated.Value(0));

  useFocusEffect(
    useCallback(() => {
      const direction = consumeTabTransitionDirection(tabId);
      if (direction === 0) {
        opacity.setValue(1);
        translateX.setValue(0);
        return;
      }

      opacity.setValue(0.32);
      translateX.setValue(direction * 14);

      const anim = Animated.parallel([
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
      anim.start();

      return () => {
        anim.stop();
      };
    }, [opacity, tabId, translateX])
  );

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateX }] }]}>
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
