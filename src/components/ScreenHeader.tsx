import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useFinancial } from '@/context/FinancialContext';
import { ScalePressable } from '@/components/ScalePressable';

interface ScreenHeaderProps {
  title: string;
  onBack?: () => void;
  bottomSpacing?: number;
  frameReference?: boolean;
}

export const ScreenHeader: React.FC<ScreenHeaderProps> = ({ title, onBack, bottomSpacing = 0 }) => {
  const { t } = useFinancial();
  const handleBack = () => {
    if (onBack) {
      onBack();
    } else {
      router.back();
    }
  };

  return (
    <View style={[styles.container, { marginBottom: bottomSpacing }]}>
      <ScalePressable
        style={styles.backButton}
        activeScale={0.92}
        onPress={handleBack}
        hitSlop={{ top: 22, bottom: 22, left: 23, right: 23 }}
        accessibilityRole="button"
        accessibilityLabel={t('common.goBack')}
      >
        <Feather name="arrow-left" size={17} color="#0b0b0f" />
      </ScalePressable>

      <View style={styles.titlePill}>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={styles.titleText}>{title}</Text>
      </View>

      {/* Spacer to balance the layout horizontally */}
      <View style={styles.spacer} />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    height: 48,
  },
  backButton: {
    position: 'absolute',
    left: 0,
    top: 10.5,
    width: 27,
    height: 27,
    borderRadius: 25,
    backgroundColor: '#c5f277',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titlePill: {
    height: 48,
    borderRadius: 38,
    backgroundColor: '#19191f',
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: '74%',
    paddingHorizontal: 25,
  },
  titleText: {
    fontSize: 28,
    fontFamily: 'Inter-ExtraBold',
    fontWeight: '800',
    color: '#c5f277',
    lineHeight: 34,
    textAlign: 'center',
  },
  spacer: {
    display: 'none',
  },
});
