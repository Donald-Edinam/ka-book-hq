import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useVerifyOtp } from '@/src/hooks/useMobileAuth';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

export default function CodeScreen() {
  const router = useRouter();
  const { phone } = useLocalSearchParams<{ phone?: string }>();
  const verifyOtp = useVerifyOtp();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleVerify() {
    setError(null);
    if (!phone || code.trim().length !== 6) {
      setError('Enter the 6-digit SMS code.');
      return;
    }
    try {
      await verifyOtp.mutateAsync({ phone, code: code.trim() });
      router.replace('/(tabs)');
    } catch (err) {
      setError(
        err instanceof MobileApiError
          ? err.message
          : 'Invalid or expired verification code.',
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
    fontWeight: '800',
    color: colors.textPrimary,
    letterSpacing: -0.4,
  },
  subtitle: {
    marginTop: 8,
    fontSize: 15,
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
    fontWeight: '800',
    letterSpacing: 10,
    color: colors.textPrimary,
  },
  errorText: {
    marginTop: 12,
    color: colors.textDanger,
    fontSize: 13.5,
    fontWeight: '600',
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
    fontWeight: '700',
  },
});
