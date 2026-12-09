import React from 'react';
import { StyleSheet, ViewStyle } from 'react-native';
import { Colors } from '@/constants/theme';
import { FigmaIcon } from '@/components/FigmaIcon';
import { ScalePressable } from '@/components/ScalePressable';

interface FloatingActionButtonProps {
  onPress: () => void;
  style?: ViewStyle;
}

export const FloatingActionButton: React.FC<FloatingActionButtonProps> = ({ onPress, style }) => {
  return (
    <ScalePressable
      style={[styles.fab, style]}
      activeScale={0.93}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel="Add"
    >
      <FigmaIcon name="plus" size={44} color="#19191f" />
    </ScalePressable>
  );
};

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    bottom: 108,
    right: 18,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 90,
  },
});
