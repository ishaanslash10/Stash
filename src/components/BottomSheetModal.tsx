import React, { useCallback, useEffect, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, MaxContentWidth } from '@/constants/theme';
import { MOTION_TIMINGS } from '@/utils/animations';

interface BottomSheetModalProps {
  visible: boolean;
  onClose: () => void;
  sheetStyle?: StyleProp<ViewStyle>;
  children: React.ReactNode | ((requestClose: () => void) => React.ReactNode);
}

/**
 * Standardized bottom-sheet modal with cohesive backdrop fade and spring entrance/exit motion.
 * Passes `requestClose` when `children` is a render function so inner buttons trigger the exit animation.
 */
export const BottomSheetModal: React.FC<BottomSheetModalProps> = ({
  visible,
  onClose,
  sheetStyle,
  children,
}) => {
  if (!visible) {
    return null;
  }

  return (
    <BottomSheetContent onClose={onClose} sheetStyle={sheetStyle}>
      {children}
    </BottomSheetContent>
  );
};

const BottomSheetContent: React.FC<Omit<BottomSheetModalProps, 'visible'>> = ({
  onClose,
  sheetStyle,
  children,
}) => {
  const [backdropOpacity] = useState(() => new Animated.Value(0));
  const [sheetTranslateY] = useState(() => new Animated.Value(420));
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (closing) return;
    const anim = Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: MOTION_TIMINGS.backdropInMs,
        useNativeDriver: true,
      }),
      Animated.spring(sheetTranslateY, {
        toValue: 0,
        ...MOTION_TIMINGS.sheetSpring,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [backdropOpacity, closing, sheetTranslateY]);

  useEffect(() => {
    if (!closing) return;
    let finished = false;
    const anim = Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: MOTION_TIMINGS.backdropOutMs,
        useNativeDriver: true,
      }),
      Animated.timing(sheetTranslateY, {
        toValue: 420,
        duration: MOTION_TIMINGS.sheetOutMs,
        useNativeDriver: true,
      }),
    ]);
    anim.start(() => {
      if (!finished) {
        finished = true;
        onClose();
      }
    });
    return () => {
      finished = true;
      anim.stop();
    };
  }, [backdropOpacity, closing, onClose, sheetTranslateY]);

  const requestClose = useCallback(() => {
    setClosing(true);
  }, []);

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={requestClose}
    >
      <View style={styles.modalRoot}>
        <Animated.View
          style={[StyleSheet.absoluteFill, styles.backdropLayer, { opacity: backdropOpacity }]}
        >
          <Pressable style={styles.scrimDismiss} onPress={requestClose} />
        </Animated.View>
        <SafeAreaView
          style={styles.backdrop}
          edges={['bottom', 'left', 'right']}
          pointerEvents="box-none"
        >
          <Animated.View
            style={[
              styles.sheetContainer,
              sheetStyle,
              { transform: [{ translateY: sheetTranslateY }] },
            ]}
          >
            {typeof children === 'function' ? children(requestClose) : children}
          </Animated.View>
        </SafeAreaView>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
  },
  backdropLayer: {
    backgroundColor: 'rgba(11, 11, 15, 0.82)',
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  scrimDismiss: {
    flex: 1,
    width: '100%',
  },
  sheetContainer: {
    width: '100%',
    maxWidth: MaxContentWidth,
    maxHeight: '88%',
    backgroundColor: Colors.background,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderTopWidth: 1,
    borderColor: Colors.divider,
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: 22,
  },
});
