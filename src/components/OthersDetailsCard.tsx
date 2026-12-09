import React, { useEffect, useState } from 'react';
import { Animated, StyleSheet, Text, TextInput, View } from 'react-native';
import { FontFamily } from '@/constants/fonts';
import { BorderRadius, Colors, Spacing } from '@/constants/theme';
import { useFinancial } from '@/context/FinancialContext';
import { MOTION_TIMINGS } from '@/utils/animations';

interface OthersDetailsCardProps {
  showCustomCategoryInput: boolean;
  showSpecificLabelInput: boolean;
  customCategoryName: string;
  onChangeCustomCategoryName: (value: string) => void;
  specificLabel: string;
  onChangeSpecificLabel: (value: string) => void;
}

/**
 * Inline dark/lime optional fields revealed smoothly when "Other" (or a saved custom category)
 * is selected in transaction or budget forms.
 */
export const OthersDetailsCard: React.FC<OthersDetailsCardProps> = ({
  showCustomCategoryInput,
  showSpecificLabelInput,
  customCategoryName,
  onChangeCustomCategoryName,
  specificLabel,
  onChangeSpecificLabel,
}) => {
  const { t } = useFinancial();
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(8));

  useEffect(() => {
    opacity.setValue(0);
    translateY.setValue(8);
    const anim = Animated.parallel([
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
    ]);
    anim.start();
    return () => anim.stop();
  }, [opacity, showCustomCategoryInput, translateY]);

  if (!showCustomCategoryInput && !showSpecificLabelInput) {
    return null;
  }

  return (
    <Animated.View style={[styles.card, { opacity, transform: [{ translateY }] }]}>
      <View style={styles.badgeRow}>
        <View style={styles.dot} />
        <Text style={styles.badgeText}>{t('tx.customDetailsBadge')}</Text>
      </View>

      {showCustomCategoryInput ? (
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>{t('tx.customCategoryLabel')}</Text>
          <TextInput
            value={customCategoryName}
            onChangeText={onChangeCustomCategoryName}
            placeholder={t('tx.customCategoryPlaceholder')}
            placeholderTextColor={Colors.textSecondary}
            maxLength={40}
            style={styles.input}
          />
          <Text style={styles.hint}>{t('tx.customCategoryHint')}</Text>
        </View>
      ) : null}

      {showSpecificLabelInput ? (
        <View style={styles.fieldGroup}>
          <Text style={styles.label}>{t('tx.specificLabel')}</Text>
          <TextInput
            value={specificLabel}
            onChangeText={onChangeSpecificLabel}
            placeholder={t('tx.specificLabelPlaceholder')}
            placeholderTextColor={Colors.textSecondary}
            maxLength={50}
            style={styles.input}
          />
        </View>
      ) : null}
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  card: {
    marginTop: Spacing.md + 2,
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: 'rgba(197, 242, 119, 0.28)',
    padding: Spacing.md + 2,
    gap: Spacing.md,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.accent,
  },
  badgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: Colors.accent,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: Colors.textSecondary,
    letterSpacing: 0.4,
  },
  input: {
    height: 46,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.divider,
    paddingHorizontal: Spacing.md + 2,
    color: Colors.textPrimary,
    fontFamily: FontFamily.semiBold,
    fontSize: 14,
  },
  hint: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: Colors.textSecondary,
    lineHeight: 15,
  },
});
