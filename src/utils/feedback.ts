import * as Haptics from 'expo-haptics';

/**
 * Tiny wrapper so haptics can never crash a lesson.
 * Install once with:  npx expo install expo-haptics
 */
const safe = (run: () => Promise<unknown>) => {
  try {
    void run().catch(() => undefined);
  } catch {
    // Haptics are a nicety; ignore devices that do not support them.
  }
};

export const feedback = {
  tap: () => safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  success: () =>
    safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
  warning: () =>
    safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)),
  error: () =>
    safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)),
};
