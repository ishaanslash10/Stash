import { LayoutAnimation, Platform, UIManager } from 'react-native';

let layoutAnimationInitialized = false;

/** Enables LayoutAnimation once on Android platforms cleanly. */
export function enableAndroidLayoutAnimation(): void {
  if (layoutAnimationInitialized) return;
  layoutAnimationInitialized = true;
  if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
  }
}

/** Schedules an easeInEaseOut native LayoutAnimation before the next layout state change. */
export function triggerEaseInOutLayout(): void {
  enableAndroidLayoutAnimation();
  if (typeof LayoutAnimation?.configureNext === 'function') {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
  }
}
