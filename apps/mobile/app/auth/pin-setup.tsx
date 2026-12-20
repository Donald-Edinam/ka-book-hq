import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PinPad } from '@/src/components';
import { useMobileMe, useSetPin } from '@/src/hooks/useMobileAuth';
import { MobileApiError } from '@/src/lib/axios';
import { colors, spacing } from '@/src/theme/tokens';

export default function PinSetupScreen() {
  const router = useRouter();
  const { data: me } = useMobileMe();
  const setPin = useSetPin();

  const [firstPin, setFirstPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [step, setStep] = useState<'create' | 'confirm'>('create');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (step === 'create' && firstPin.length === 4) {
      setStep('confirm');
      return;
    }
    if (step === 'confirm' && confirmPin.length === 4) {
      if (confirmPin !== firstPin) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setError('PINs did not match. Try again.');
        setConfirmPin('');
        setFirstPin('');
        setStep('create');
        return;
      }

      void setPin
        .mutateAsync(confirmPin)
        .then(() => {
          void Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Success,
          );
          if (!me?.shop?.name?.trim()) {
            router.replace('/onboarding/language');
          } else {
            router.replace('/(tabs)');
          }
        })
        .catch((err) => {
          void Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Error,
          );
          setError(
            err instanceof MobileApiError
              ? err.message
              : 'Could not save your PIN.',
          );
          setConfirmPin('');
          setFirstPin('');
          setStep('create');
        });
    }
  }, [step, firstPin, confirmPin, setPin, me?.shop?.name, router]);

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.body}>
        {/* Titles — Figma 80:188 */}
        <View style={styles.titles}>
          <Text style={styles.title}>
            {step === 'create' ? 'Make a 4-number PIN' : 'Enter your PIN again'}
          </Text>
          <Text style={styles.subtitle}>
            {step === 'create'
              ? 'It locks your book, so family or staff using this phone cannot see who owes you.'
              : 'Confirm your 4-number PIN to keep your shop book safe.'}
          </Text>
        </View>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        {setPin.isPending ? (
          <View style={styles.savingWrap}>
            <ActivityIndicator size="large" color={colors.bgBrand} />
            <Text style={styles.savingText}>Saving PIN...</Text>
          </View>
        ) : (
          <View style={styles.padWrap}>
            <PinPad
              value={step === 'create' ? firstPin : confirmPin}
              onChange={(val) => {
                setError(null);
                if (step === 'create') {
                  setFirstPin(val);
                } else {
                  setConfirmPin(val);
                }
              }}
              error={Boolean(error)}
            />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgCanvas },
  body: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingTop: 36,
    paddingBottom: spacing.lg,
    justifyContent: 'space-between',
  },
  titles: { gap: 8 },
  title: {
    fontSize: 24,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 15,
    fontFamily: 'Manrope_400Regular',
    lineHeight: 22,
    color: colors.textSecondary,
  },
  errorText: {
    textAlign: 'center',
    color: colors.textDanger,
    fontSize: 14,
    fontFamily: 'Manrope_700Bold',
  },
  savingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  savingText: {
    fontSize: 15,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textSecondary,
  },
  padWrap: {
    paddingBottom: 8,
  },
});
