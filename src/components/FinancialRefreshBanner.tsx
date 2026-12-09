import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { FontFamily } from '@/constants/fonts';
import { useFinancial } from '@/context/FinancialContext';
import { ScalePressable } from '@/components/ScalePressable';
import { MOTION_TIMINGS } from '@/utils/animations';

export function FinancialRefreshBanner() {
  const { refreshError, isLoading, retry, t } = useFinancial();
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(-8));

  useEffect(() => {
    if (!refreshError) return;
    opacity.setValue(0);
    translateY.setValue(-8);
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: MOTION_TIMINGS.inlineRevealMs,
        easing: MOTION_TIMINGS.easingOut,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: MOTION_TIMINGS.inlineRevealMs,
        easing: MOTION_TIMINGS.easingOut,
        useNativeDriver: true,
      }),
    ]).start();
  }, [opacity, refreshError, translateY]);

  if (!refreshError) return null;

  return (
    <Animated.View
      style={[styles.position, { opacity, transform: [{ translateY }] }]}
      pointerEvents="box-none"
    >
      <View style={styles.banner} accessibilityRole="alert">
        <Text style={styles.message}>
          {isLoading ? t('banner.updating') : t('banner.stale', { error: refreshError })}
        </Text>
        <ScalePressable
          activeScale={0.95}
          onPress={() => { void retry().catch(() => undefined); }}
          disabled={isLoading}
          accessibilityRole="button"
          accessibilityLabel={t('banner.retryA11y')}
          style={[styles.retry, isLoading && styles.pressed]}
        >
          <Text style={styles.retryText}>{isLoading ? t('banner.retrying') : t('banner.retry')}</Text>
        </ScalePressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  position: { position: 'absolute', top: 46, left: 12, right: 12, zIndex: 100 },
  banner: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: '#19191f',
    borderWidth: 1,
    borderColor: '#c5f277',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  message: { flex: 1, color: '#fff', fontFamily: FontFamily.medium, fontSize: 12 },
  retry: { minWidth: 48, alignItems: 'center', paddingVertical: 5 },
  retryText: { color: '#c5f277', fontFamily: FontFamily.bold, fontSize: 12 },
  pressed: { opacity: 0.7 },
});
