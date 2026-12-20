import { useRouter } from 'expo-router';
import { AlertCircle, Check, Phone } from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AudioGuideButton } from '@/src/components';
import {
  useCheckMomoName,
  useMobileMe,
  useSetShopMomo,
} from '@/src/hooks/useMobileAuth';
import type { VoiceLanguage } from '@/src/lib/audioManifest';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

type NetworkKey = 'MTN' | 'TELECEL' | 'AIRTELTIGO';

const NETWORKS: Array<{ key: NetworkKey; label: string }> = [
  { key: 'MTN', label: 'MTN' },
  { key: 'TELECEL', label: 'Telecel' },
  { key: 'AIRTELTIGO', label: 'AirtelTigo' },
];

export default function OnboardingMomoScreen() {
  const router = useRouter();
  const { data: me } = useMobileMe();
  const setMomo = useSetShopMomo();
  const checkName = useCheckMomoName();

  const [momoNumber, setMomoNumber] = useState(me?.shop?.momoNumber || '');
  const [network, setNetwork] = useState<NetworkKey>(
    me?.shop?.momoNetwork || 'MTN',
  );
  const [verifiedName, setVerifiedName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const language: VoiceLanguage =
    me?.shop?.language === 'tw' ? 'tw' : 'en';

  async function handleVerifyName() {
    setError(null);
    if (!momoNumber.trim()) return;
    try {
      const res = await checkName.mutateAsync({
        momoNumber: momoNumber.trim(),
        momoNetwork: network,
      });
      setVerifiedName(res.accountName);
    } catch (err) {
      setError(
        err instanceof MobileApiError
          ? err.message
          : 'Could not verify MoMo name.',
      );
    }
  }

  async function handleSave() {
    setError(null);
    if (!momoNumber.trim()) {
      setError('Enter your MoMo number or tap "Do this later".');
      return;
    }
    try {
      await setMomo.mutateAsync({
        momoNumber: momoNumber.trim(),
        momoNetwork: network,
      });
      router.push('/onboarding/customers');
    } catch (err) {
      setError(
        err instanceof MobileApiError
          ? err.message
          : 'Could not save MoMo number.',
      );
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Progress — Figma 82:97 */}
      <View style={styles.progressWrap}>
        <View style={styles.progressHead}>
          <Text style={styles.progressLabel}>Step 2 of 3</Text>
          <Pressable onPress={() => router.push('/onboarding/customers')}>
            <Text style={styles.skipText}>Do this later</Text>
          </Pressable>
        </View>
        <View style={styles.progressBar}>
          <View style={[styles.barSeg, styles.barActive]} />
          <View style={[styles.barSeg, styles.barActive]} />
          <View style={styles.barSeg} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <AudioGuideButton clipId="momo" autoPlay />

        <View style={styles.titles}>
          <Text style={styles.title}>Where should customer payments go?</Text>
          <Text style={styles.subtitle}>
            When customers pay you back by MoMo, the money goes straight to this
            number.
          </Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>MoMo number</Text>
          <View style={styles.inputWithIcon}>
            <Phone size={18} color={colors.textSecondary} />
            <TextInput
              style={styles.flexInput}
              value={momoNumber}
              onChangeText={(v) => {
                setMomoNumber(v);
                setVerifiedName(null);
              }}
              onBlur={() => void handleVerifyName()}
              placeholder="024 555 0199"
              placeholderTextColor="#9CA39B"
              keyboardType="phone-pad"
            />
          </View>
        </View>

        <View style={styles.networkRow}>
          {NETWORKS.map((net) => {
            const active = network === net.key;
            return (
              <Pressable
                key={net.key}
                onPress={() => {
                  setNetwork(net.key);
                  setVerifiedName(null);
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {net.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {verifiedName && (
          <View style={styles.nameCheckWrap}>
            <View style={styles.nameCheck}>
              <Check size={18} color={colors.bgBrand} />
              <View>
                <Text style={styles.nameCheckLabel}>Name on this MoMo</Text>
                <Text style={styles.nameCheckValue}>{verifiedName}</Text>
              </View>
            </View>
            <Text style={styles.nameCheckHint}>
              Is this you? If the name is wrong, check the number.
            </Text>
          </View>
        )}

        {/* Safety reassurance — Figma 198:148 */}
        <View style={styles.safetyStrip}>
          <AlertCircle size={18} color={colors.textSecondary} />
          <Text style={styles.safetyText}>
            Ka Book never asks for your MoMo PIN.
          </Text>
        </View>

        {error && <Text style={styles.errorText}>{error}</Text>}

        <Pressable
          style={[styles.primaryBtn, setMomo.isPending && styles.btnDisabled]}
          disabled={setMomo.isPending}
          onPress={() => void handleSave()}
        >
          {setMomo.isPending ? (
            <ActivityIndicator color="#F6F0E4" />
          ) : (
            <Text style={styles.primaryBtnText}>Save & continue</Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgCanvas },
  progressWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 8,
  },
  progressHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    fontSize: 14.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textSecondary,
  },
  skipText: {
    fontSize: 14.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  progressBar: {
    flexDirection: 'row',
    gap: 6,
  },
  barSeg: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#ECE4D3',
  },
  barActive: {
    backgroundColor: colors.bgBrand,
  },
  body: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 16,
    gap: 18,
    paddingBottom: 32,
  },
  titles: { gap: 4 },
  title: {
    fontSize: 23,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 14.5,
    fontFamily: 'Manrope_400Regular',
    lineHeight: 21,
    color: colors.textSecondary,
  },
  field: { gap: 6 },
  label: {
    fontSize: 14.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  inputWithIcon: {
    height: 52,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  flexInput: {
    flex: 1,
    fontSize: 16,
    fontFamily: 'Manrope_500Medium',
    color: colors.textPrimary,
  },
  networkRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.bgSurface,
    alignItems: 'center',
  },
  chipActive: {
    backgroundColor: colors.bgBrand,
    borderColor: colors.bgBrand,
  },
  chipText: {
    fontSize: 14.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  chipTextActive: {
    color: '#F6F0E4',
  },
  nameCheckWrap: {
    gap: 6,
  },
  nameCheck: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#EAF3EE',
    borderRadius: radii.md,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  nameCheckHint: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
  safetyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.bgSubtle,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  safetyText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
  nameCheckLabel: {
    fontSize: 12.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  nameCheckValue: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  errorText: {
    color: colors.textDanger,
    fontSize: 13.5,
    fontFamily: 'Manrope_600SemiBold',
  },
  primaryBtn: {
    marginTop: 6,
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
