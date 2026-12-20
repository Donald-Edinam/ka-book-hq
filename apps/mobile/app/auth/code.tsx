import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, PhoneCall } from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRequestOtpCall, useVerifyOtp } from '@/src/hooks/useMobileAuth';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

export default function CodeScreen() {
  const router = useRouter();
  const { phone } = useLocalSearchParams<{ phone?: string }>();
  const verifyOtp = useVerifyOtp();
  const requestCall = useRequestOtpCall();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function handleVerify() {
    setError(null);
    setInfo(null);
    if (!phone || code.trim().length !== 6) {
      setError('Enter the 6-digit SMS code.');
      return;
    }
    try {
      const res = await verifyOtp.mutateAsync({ phone, code: code.trim() });
      if (res.needsPinSetup) {
        router.replace('/auth/pin-setup');
      } else if (!res.shop.name?.trim()) {
        router.replace('/onboarding/language');
      } else {
        router.replace('/(tabs)');
      }
    } catch (err) {
      setError(
        err instanceof MobileApiError
          ? err.message
          : 'Invalid or expired verification code.',
      );
    }
  }

  async function handleCallMe() {
    if (!phone) return;
    setError(null);
    setInfo(null);
    try {
      await requestCall.mutateAsync(phone);
      setInfo('Voice call requested. Listen for your 6-digit code.');
    } catch (err) {
      setError(
        err instanceof MobileApiError
          ? err.message
          : 'Could not place voice call.',
      );
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <View style={styles.topBar}>
          <Pressable
            onPress={() => router.back()}
            style={styles.backBtn}
            accessibilityLabel="Back"
          >
            <ArrowLeft size={22} color={colors.textPrimary} />
          </Pressable>
        </View>

        <View style={styles.body}>
          <Text style={styles.title}>Enter your 6-digit code</Text>
          <Text style={styles.subtitle}>
            Sent to {phone ?? 'your phone'}. Check the API console in dev mode.
          </Text>

          <TextInput
            style={styles.codeInput}
            value={code}
            onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            placeholderTextColor="#9CA39B"
            keyboardType="number-pad"
            maxLength={6}
            autoFocus
          />

          <Pressable
            onPress={() => void handleCallMe()}
            disabled={requestCall.isPending}
            style={styles.callBtn}
          >
            <PhoneCall size={15} color={colors.bgBrand} />
            <Text style={styles.callText}>
              {requestCall.isPending
                ? 'Calling...'
                : "Didn't get SMS? Call me instead"}
            </Text>
          </Pressable>

          {info && <Text style={styles.infoText}>{info}</Text>}
          {error && <Text style={styles.errorText}>{error}</Text>}

          <View style={styles.spacer} />

          <Pressable
            style={[
              styles.primaryBtn,
              (code.length !== 6 || verifyOtp.isPending) && styles.btnDisabled,
            ]}
            disabled={code.length !== 6 || verifyOtp.isPending}
            onPress={() => void handleVerify()}
          >
            {verifyOtp.isPending ? (
              <ActivityIndicator color="#F6F0E4" />
            ) : (
              <Text style={styles.primaryBtnText}>Verify & enter</Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgCanvas },
  flex: { flex: 1 },
  topBar: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  title: {
    fontSize: 26,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
    letterSpacing: -0.4,
  },
  subtitle: {
    marginTop: 8,
    fontSize: 15,
    fontFamily: 'Manrope_400Regular',
    lineHeight: 22,
    color: colors.textSecondary,
  },
  codeInput: {
    marginTop: 28,
    height: 60,
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: colors.borderFocus,
    backgroundColor: colors.bgSurface,
    textAlign: 'center',
    fontSize: 26,
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: 10,
    color: colors.textPrimary,
  },
  callBtn: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  callText: {
    fontSize: 14,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  infoText: {
    marginTop: 10,
    color: colors.bgBrand,
    fontSize: 13.5,
    fontFamily: 'Manrope_600SemiBold',
  },
  errorText: {
    marginTop: 10,
    color: colors.textDanger,
    fontSize: 13.5,
    fontFamily: 'Manrope_600SemiBold',
  },
  spacer: { flex: 1 },
  primaryBtn: {
    height: 52,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.5 },
  primaryBtnText: {
    color: '#F6F0E4',
    fontSize: 16,
    fontFamily: 'Manrope_700Bold',
  },
});
