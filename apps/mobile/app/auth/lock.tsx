import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PinPad } from '@/src/components';
import {
  useMobileLogout,
  useMobileMe,
  useUnlockPin,
} from '@/src/hooks/useMobileAuth';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || !parts[0]) return 'KB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function LockScreen() {
  const router = useRouter();
  const { data: me } = useMobileMe();
  const unlockPin = useUnlockPin();
  const logout = useMobileLogout();

  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (pin.length !== 4) return;
    void unlockPin
      .mutateAsync(pin)
      .then(() => {
        void Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        );
        router.replace('/(tabs)');
      })
      .catch((err) => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setPin('');
        if (err instanceof MobileApiError && err.status === 401) {
          void logout.mutateAsync().then(() => {
            router.replace('/auth/welcome');
          });
          return;
        }
        setError(
          err instanceof MobileApiError ? err.message : 'Incorrect PIN.',
        );
      });
  }, [pin, unlockPin, logout, router]);

  const shopName = me?.shop?.name || 'Your Shop';

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topRow}>
        <Pressable
          onPress={async () => {
            await logout.mutateAsync();
            router.replace('/auth/welcome');
          }}
        >
          <Text style={styles.signOutText}>Switch account</Text>
        </Pressable>
      </View>

      <View style={styles.body}>
        {/* Avatar + Welcome back — Figma 80:240 */}
        <View style={styles.header}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{getInitials(shopName)}</Text>
          </View>
          <Text style={styles.title}>Welcome back</Text>
          <Text style={styles.subtitle}>{shopName} · Enter your PIN</Text>
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {unlockPin.isPending ? (
          <ActivityIndicator size="large" color={colors.bgBrand} />
        ) : (
          <PinPad
            value={pin}
            onChange={(val) => {
              setError(null);
              setPin(val);
            }}
            error={Boolean(error)}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgCanvas },
  topRow: {
    alignItems: 'flex-end',
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
  },
  signOutText: {
    fontSize: 14,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  body: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  header: {
    alignItems: 'center',
    gap: 6,
    marginTop: 12,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: radii.pill,
    backgroundColor: '#FEF5E4',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  avatarText: {
    fontSize: 22,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textWarning,
  },
  title: {
    fontSize: 22,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 15,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  errorText: {
    color: colors.textDanger,
    fontSize: 14,
    fontFamily: 'Manrope_700Bold',
  },
});
