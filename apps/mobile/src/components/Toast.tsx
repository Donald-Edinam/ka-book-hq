import * as Haptics from 'expo-haptics';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

export type ToastTone = 'ok' | 'error' | 'warn';

export interface ToastProps {
  visible: boolean;
  message: string;
  tone?: ToastTone;
  durationMs?: number;
  onDismiss: () => void;
}

const TONE_MAP = {
  ok: { bg: '#0E1F17', text: '#F6F0E4', icon: '#2FB675' },
  error: { bg: '#B8342A', text: '#FFFFFF', icon: '#FFFFFF' },
  warn: { bg: '#7A4F0E', text: '#FFFAF0', icon: '#F2A93B' },
} as const;

export function Toast({
  visible,
  message,
  tone = 'ok',
  durationMs = 3200,
  onDismiss,
}: ToastProps) {
  useEffect(() => {
    if (!visible) return;
    if (tone === 'error') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } else if (tone === 'ok') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
    const timer = setTimeout(onDismiss, durationMs);
    return () => clearTimeout(timer);
  }, [visible, tone, durationMs, onDismiss]);

  if (!visible) return null;
  const palette = TONE_MAP[tone];

  return (
    <View style={styles.anchor} pointerEvents="box-none">
      <View style={[styles.toast, { backgroundColor: palette.bg }]}>
        {tone === 'ok' ? (
          <CheckCircle2 size={18} color={palette.icon} />
        ) : tone === 'error' ? (
          <AlertCircle size={18} color={palette.icon} />
        ) : (
          <Info size={18} color={palette.icon} />
        )}
        <Text style={[styles.text, { color: palette.text }]} numberOfLines={2}>
          {message}
        </Text>
        <Pressable onPress={onDismiss} accessibilityLabel="Dismiss">
          <X size={16} color={palette.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 24,
    zIndex: 100,
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: '#0E1F17',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 6,
  },
  text: {
    flex: 1,
    fontSize: 14,
    fontFamily: 'Manrope_600SemiBold',
  },
});
