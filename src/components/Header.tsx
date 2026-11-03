import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors } from '@/constants/theme';
import { FontFamily } from '@/constants/fonts';

interface HeaderProps {
  title: string;
  subtitle?: string;
  rightElement?: React.ReactNode;
}

export const Header: React.FC<HeaderProps> = ({ title, subtitle, rightElement }) => {
  const isHome = title === 'STASH';

  return (
    <View style={styles.container}>
      <View style={styles.textContainer}>
        {isHome ? (
          <View style={styles.homeBrandRow} accessibilityLabel="Stash">
            <Text style={styles.homeBrandTitle}>
              <Text style={styles.homeBrandWhite}>ST</Text>
              <Text style={styles.homeBrandAccent}>A</Text>
              <Text style={styles.homeBrandWhite}>SH</Text>
            </Text>
          </View>
        ) : (
          <Text style={styles.title}>{title}</Text>
        )}
        {subtitle ? (
          <Text style={[styles.subtitle, isHome && styles.homeSubtitle]}>{subtitle}</Text>
        ) : null}
      </View>
      {rightElement}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
  },
  textContainer: {
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  homeBrandRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  homeBrandTitle: {
    fontFamily: FontFamily.extraBold,
    fontSize: 36,
    lineHeight: 35,
    letterSpacing: -2,
    fontWeight: '800',
  },
  homeBrandWhite: {
    color: '#FFFFFF',
  },
  homeBrandAccent: {
    color: Colors.accent,
  },
  title: {
    fontFamily: FontFamily.extraBold,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: 'normal',
    color: Colors.accent,
  },
  subtitle: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    lineHeight: 15,
    fontWeight: 'normal',
    color: Colors.textPrimary,
    marginTop: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  homeSubtitle: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    lineHeight: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
    marginTop: 0,
    letterSpacing: 0,
    textTransform: 'uppercase',
  },
});
