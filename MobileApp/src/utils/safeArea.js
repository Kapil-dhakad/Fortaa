import { Platform, StatusBar } from 'react-native';

/**
 * Compute consistent top safe padding across Android (notch / punch-hole),
 * iOS (Dynamic Island / notch), and Web using OS WindowInsets.
 */
export function getSafeTopPadding(insets, extra = 8) {
  if (Platform.OS === 'web') return 14;
  const osTop = insets?.top || 0;
  const androidStatus = StatusBar.currentHeight || 0;
  const baseTop = Math.max(osTop, androidStatus, Platform.OS === 'ios' ? 44 : 24);
  return baseTop + extra;
}

/**
 * Compute exact bottom safe padding from OS WindowInsets so bottom nav bars,
 * chat input bars, and bottom sheets never collide with Android 3-button / gesture nav
 * or iOS home indicator, while collapsing cleanly when keyboard is open.
 */
export function getSafeBottomPadding(insets, extra = 6, keyboardVisible = false) {
  if (keyboardVisible) return 8;
  if (Platform.OS === 'web') return 10;
  const osBottom = insets?.bottom || 0;
  if (osBottom > 0) {
    return osBottom + extra;
  }
  return Platform.OS === 'ios' ? 24 : 14;
}
