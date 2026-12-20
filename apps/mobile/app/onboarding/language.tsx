import { useRouter } from 'expo-router';
import { Check, Volume2 } from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AudioGuideButton } from '@/src/components';
import { useUpdateShop } from '@/src/hooks/useMobileAuth';
import type { VoiceLanguage } from '@/src/lib/audioManifest';
import { colors, radii, spacing } from '@/src/theme/tokens';

export default function OnboardingLanguageScreen() {
  const router = useRouter();
  const updateShop = useUpdateShop();
  const [language, setLanguage] = useState<VoiceLanguage>('en');
  const [muted, setMuted] = useState(false);

  async function handleContinue() {
    await updateShop.mutateAsync({ language, voiceGuide: !muted });
    router.push('/onboarding/shop');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.body}>
        <View style={styles.titles}>
          <Text style={styles.title}>Which language should Ka Book speak?</Text>
          <Text style={styles.subtitle}>
            A voice will guide you through setup. You can switch or mute anytime.
          </Text>
        </View>

        <AudioGuideButton
          clipId="welcome"
          language={language}
          muted={muted}
          onMuteChange={setMuted}
        />

        <View style={styles.options}>
          {(
            [
              {
                key: 'en',
                title: 'English',
                sample: "Welcome! Let's set up your book.",
              },
              {
                key: 'tw',
                title: 'Twi',
                sample: 'Akwaaba! Ma yɛnhyehyɛ wo nwoma no.',
              },
            ] as const
          ).map((opt) => {
            const active = language === opt.key;
            return (
              <Pressable
                key={opt.key}
                onPress={() => setLanguage(opt.key)}
                style={[styles.card, active && styles.cardActive]}
              >
                <View style={styles.playCircle}>
                  <Volume2 size={22} color="#F6F0E4" />
                </View>
                <View style={styles.cardText}>
                  <Text style={styles.cardTitle}>{opt.title}</Text>
                  <Text style={styles.cardSample}>{opt.sample}</Text>
                </View>
                <View style={[styles.radio, active && styles.radioActive]}>
                  {active && <Check size={15} color="#F6F0E4" />}
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.spacer} />

        <Pressable
          style={[
            styles.primaryBtn,
            updateShop.isPending && styles.btnDisabled,
          ]}
          disabled={updateShop.isPending}
          onPress={() => void handleContinue()}
        >
          {updateShop.isPending ? (
            <ActivityIndicator color="#F6F0E4" />
          ) : (
            <Text style={styles.primaryBtnText}>Continue</Text>
          )}
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgCanvas },
  body: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
    gap: 18,
  },
  titles: { gap: 8 },
  title: {
    fontSize: 26,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 15,
    fontFamily: 'Manrope_400Regular',
    lineHeight: 22,
    color: colors.textSecondary,
  },
  options: { gap: 12 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  cardActive: {
    backgroundColor: '#EAF3EE',
    borderWidth: 2,
    borderColor: colors.bgBrand,
  },
  playCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardText: { flex: 1, gap: 2 },
  cardTitle: {
    fontSize: 17,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  cardSample: {
    fontSize: 14,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  radio: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: '#A39C8C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    backgroundColor: colors.bgBrand,
    borderColor: colors.bgBrand,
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
