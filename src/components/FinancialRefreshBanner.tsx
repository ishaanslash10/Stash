import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FontFamily } from '@/constants/fonts';
import { useFinancial } from '@/context/FinancialContext';

export function FinancialRefreshBanner() {
  const { refreshError, isLoading, retry, t } = useFinancial();
  if (!refreshError) return null;

  return (
    <View style={styles.position} pointerEvents="box-none">
      <View style={styles.banner} accessibilityRole="alert">
        <Text style={styles.message}>
          {isLoading ? t('banner.updating') : t('banner.stale', { error: refreshError })}
        </Text>
        <Pressable
          onPress={() => { void retry().catch(() => undefined); }}
          disabled={isLoading}
          accessibilityRole="button"
          accessibilityLabel={t('banner.retryA11y')}
          style={({ pressed }) => [styles.retry, pressed && !isLoading && styles.pressed]}
        >
          <Text style={styles.retryText}>{isLoading ? t('banner.retrying') : t('banner.retry')}</Text>
        </Pressable>
      </View>
    </View>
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
