import React, { useState } from 'react';
import {
  AccessibilityRole,
  AccessibilityState,
  Animated,
  Insets,
  Pressable,
  StyleProp,
  ViewStyle,
} from 'react-native';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface ScalePressableProps {
  children: React.ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  hitSlop?: number | Insets;
  activeScale?: number;
  accessibilityRole?: AccessibilityRole;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
}

/** Pressable with lightweight native-driver spring scale feedback (0.97 on press-in, 1.0 on press-out). */
export const ScalePressable: React.FC<ScalePressableProps> = ({
  children,
  onPress,
  disabled = false,
  style,
  hitSlop,
  activeScale = 0.97,
  accessibilityRole,
  accessibilityLabel,
  accessibilityState,
}) => {
  const [scaleAnim] = useState(() => new Animated.Value(1));

  const animateTo = (toValue: number) => {
    Animated.spring(scaleAnim, {
      toValue,
      damping: 18,
      stiffness: 320,
      mass: 0.6,
      useNativeDriver: true,
    }).start();
  };

  return (
    <AnimatedPressable
      disabled={disabled}
      hitSlop={hitSlop}
      onPress={onPress}
      onPressIn={() => {
        if (!disabled) animateTo(activeScale);
      }}
      onPressOut={() => {
        animateTo(1);
      }}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      style={[style, { transform: [{ scale: scaleAnim }] }]}
    >
      {children}
    </AnimatedPressable>
  );
};
