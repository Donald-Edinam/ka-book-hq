import { useRouter } from 'expo-router';
import { ArrowLeft } from 'lucide-react-native';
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
import { useRequestOtp } from '@/src/hooks/useMobileAuth';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

export default function PhoneScreen() {
  const router = useRouter();
  const requestOtp = useRequestOtp();
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit() {
    setError(null);
    const cleaned = phone.trim();
    if (!cleaned) {
      setError('Enter your Ghana phone number (e.g. 024 555 0100).');
      return;
    }
    try {
      await requestOtp.mutateAsync(cleaned);
      router.push({ pathname: '/auth/code', params: { phone: cleaned } });
    } catch (err) {
      setError(
        err instanceof MobileApiError
          ? err.message
          : 'Could not send verification code.',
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
          <Text style={styles.title}>What is your phone number?</Text>
          <Text style={styles.subtitle}>
            We send you a code by SMS to check it is you. No password to
            remember.
          </Text>

          <View style={styles.inputRow}>
            <View style={styles.prefix}>
              <Text style={styles.prefixText}>+233</Text>
            </View>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              placeholder="024 555 0100"
              placeholderTextColor="#9CA39B"
              keyboardType="phone-pad"
              autoFocus
            />
          </View>

          {error && <Text style={styles.errorText}>{error}</Text>}

          <View style={styles.spacer} />

          <Pressable
            style={[
              styles.primaryBtn,
              requestOtp.isPending && styles.btnDisabled,
            ]}
            disabled={requestOtp.isPending}
            onPress={() => void handleSubmit()}
          >
            {requestOtp.isPending ? (
              <ActivityIndicator color="#F6F0E4" />
            ) : (
              <Text style={styles.primaryBtnText}>Send code</Text>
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
  inputRow: {
    marginTop: 28,
    flexDirection: 'row',
    gap: 10,
  },
  prefix: {
    height: 54,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.bgSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prefixText: {
    fontSize: 16,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  input: {
    flex: 1,
    height: 54,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: colors.borderFocus,
    backgroundColor: colors.bgSurface,
    fontSize: 18,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  errorText: {
    marginTop: 12,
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
  btnDisabled: { opacity: 0.6 },
  primaryBtnText: {
    color: '#F6F0E4',
    fontSize: 16,
    fontFamily: 'Manrope_700Bold',
  },
});
