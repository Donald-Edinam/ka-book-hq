import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/**
 * Platform-native haptic feedback helper.
 *
 * On Android, `Haptics.impactAsync` falls back to legacy `Vibrator.vibrate()`,
 * which feels like a dull buzz. `performAndroidHapticsAsync` invokes Android's
 * hardware haptic engine (`View.performHapticFeedback`) for crisp, tactile clicks.
 */

/** Crisp key tap for MoneyKeypad & PinPad digits */
export function hapticKey(): void {
  if (Platform.OS === 'android') {
    void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Keyboard_Tap);
    return;
  }
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

/** Subtle tick for tab switches, chips, switches, and list selections */
export function hapticSelect(): void {
  if (Platform.OS === 'android') {
    void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick);
    return;
  }
  void Haptics.selectionAsync();
}

/** Tactile click for primary actions & FAB (+ Add credit, Play voice) */
export function hapticClick(): void {
  if (Platform.OS === 'android') {
    void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click);
    return;
  }
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
}

/** Hardware confirmation haptic (credit/payment saved, order accepted, PIN set) */
export function hapticSuccess(): void {
  if (Platform.OS === 'android') {
    void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm);
    return;
  }
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

/** Hardware rejection haptic (wrong PIN, validation/API error) */
export function hapticError(): void {
  if (Platform.OS === 'android') {
    void Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Reject);
    return;
  }
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
}
