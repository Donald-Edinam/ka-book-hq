import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import * as Speech from 'expo-speech';
import { Check, Play, Volume2 } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnimatedWaveform, KaBookMark } from '@/src/components';
import { useUpdateShop } from '@/src/hooks/useMobileAuth';
import { VOICE_CLIPS, type VoiceLanguage } from '@/src/lib/audioManifest';
import {
  getOnboardingVoicePrefs,
  setOnboardingVoicePrefs,
} from '@/src/lib/onboardingVoice';
import { colors, radii, spacing } from '@/src/theme/tokens';

const LANGUAGE_OPTIONS: Array<{
  key: VoiceLanguage;
  title: string;
  sample: string;
  previewHint: string;
}> = [
  {
    key: 'en',
    title: 'English',
    sample: "Welcome! Let's set up your book.",
    previewHint: 'Hear a short welcome',
  },
  {
    key: 'tw',
    title: 'Twi',
    sample: 'Akwaaba!',
    previewHint: 'Hear a short welcome',
  },
  {
    key: 'ee',
    title: 'Ewe',
    sample: 'Woezɔ!',
    previewHint: 'Hear a short welcome',
  },
  {
    key: 'gaa',
    title: 'Ga',
    sample: 'Ojekoo!',
    previewHint: 'Hear a short welcome',
  },
];

const CTA_LABEL: Record<VoiceLanguage, string> = {
  en: 'Continue in English',
  tw: 'Continue in Twi',
  ee: 'Continue in Ewe',
  gaa: 'Continue in Ga',
};

export default function OnboardingLanguageScreen() {
  const router = useRouter();
  const updateShop = useUpdateShop();
  const initial = getOnboardingVoicePrefs();
  const [language, setLanguage] = useState<VoiceLanguage>(initial.language);
  const [voiceGuideOn, setVoiceGuideOn] = useState(!initial.muted);
  const [previewing, setPreviewing] = useState<VoiceLanguage | null>(null);

  const enPlayer = useAudioPlayer(VOICE_CLIPS.welcome.source.en);
  const twPlayer = useAudioPlayer(VOICE_CLIPS.welcome.source.tw);
  const eePlayer = useAudioPlayer(VOICE_CLIPS.welcome.source.ee);
  const gaaPlayer = useAudioPlayer(VOICE_CLIPS.welcome.source.gaa);

  const enStatus = useAudioPlayerStatus(enPlayer);
  const twStatus = useAudioPlayerStatus(twPlayer);
  const eeStatus = useAudioPlayerStatus(eePlayer);
  const gaaStatus = useAudioPlayerStatus(gaaPlayer);

  const playingMap: Record<VoiceLanguage, boolean> = {
    en: enStatus.playing || previewing === 'en',
    tw: twStatus.playing || previewing === 'tw',
    ee: eeStatus.playing || previewing === 'ee',
    gaa: gaaStatus.playing || previewing === 'gaa',
  };

  const players: Record<VoiceLanguage, ReturnType<typeof useAudioPlayer>> = {
    en: enPlayer,
    tw: twPlayer,
    ee: eePlayer,
    gaa: gaaPlayer,
  };

  function pauseAllBundled() {
    if (VOICE_CLIPS.welcome.source.en) enPlayer.pause();
    if (VOICE_CLIPS.welcome.source.tw) twPlayer.pause();
    if (VOICE_CLIPS.welcome.source.ee) eePlayer.pause();
    if (VOICE_CLIPS.welcome.source.gaa) gaaPlayer.pause();
  }

  useEffect(() => {
    return () => {
      Speech.stop();
      if (VOICE_CLIPS.welcome.source.en) enPlayer.pause();
      if (VOICE_CLIPS.welcome.source.tw) twPlayer.pause();
      if (VOICE_CLIPS.welcome.source.ee) eePlayer.pause();
      if (VOICE_CLIPS.welcome.source.gaa) gaaPlayer.pause();
    };
  }, [enPlayer, twPlayer, eePlayer, gaaPlayer]);

  function handleSelect(lang: VoiceLanguage) {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setLanguage(lang);
    setOnboardingVoicePrefs({ language: lang });
  }

  function handlePreview(lang: VoiceLanguage) {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setLanguage(lang);
    setOnboardingVoicePrefs({ language: lang, muted: false });
    setVoiceGuideOn(true);

    Speech.stop();
    pauseAllBundled();

    const bundled = VOICE_CLIPS.welcome.source[lang];
    if (bundled) {
      setPreviewing(null);
      const player = players[lang];
      void player.seekTo(0);
      player.play();
      return;
    }

    setPreviewing(lang);
    Speech.speak(VOICE_CLIPS.welcome.caption[lang], {
      language: lang === 'en' ? 'en-GH' : 'en-GB',
      rate: 0.94,
      onDone: () => setPreviewing((cur) => (cur === lang ? null : cur)),
      onStopped: () => setPreviewing((cur) => (cur === lang ? null : cur)),
      onError: () => setPreviewing((cur) => (cur === lang ? null : cur)),
    });
  }

  function handleToggleVoice(value: boolean) {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setVoiceGuideOn(value);
    setOnboardingVoicePrefs({ muted: !value });
    if (!value) {
      Speech.stop();
      pauseAllBundled();
      setPreviewing(null);
    }
  }

  async function handleContinue() {
    Speech.stop();
    pauseAllBundled();
    setOnboardingVoicePrefs({ language, muted: !voiceGuideOn });
    try {
      // Backend shop schema currently persists 'en' | 'tw'; device voice prefs keep full en/tw/ee/gaa
      const apiLanguage: 'en' | 'tw' = language === 'tw' ? 'tw' : 'en';
      await updateShop.mutateAsync({
        language: apiLanguage,
        voiceGuide: voiceGuideOn,
      });
    } catch {
      // Allow proceeding even if shop record is finalized on Step 1
    }
    router.push('/onboarding/shop');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.body}>
        {/* App icon — Figma 196:99 */}
        <KaBookMark size={56} />

        {/* Titles — Figma 196:103 */}
        <View style={styles.titles}>
          <Text style={styles.title}>
            Which language should Ka Book speak?
          </Text>
          <Text style={styles.subtitle}>
            A voice will guide you through setup. Tap a green play button to
            hear each one.
          </Text>
        </View>

        {/* Language Options — Figma 196:106 */}
        <View style={styles.options}>
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = language === opt.key;
            const isPlaying = playingMap[opt.key];
            return (
              <Pressable
                key={opt.key}
                onPress={() => handleSelect(opt.key)}
                style={[styles.card, active && styles.cardActive]}
              >
                <Pressable
                  onPress={() => handlePreview(opt.key)}
                  accessibilityLabel={`Hear ${opt.title} welcome`}
                  style={[
                    styles.playCircle,
                    isPlaying && styles.playCirclePlaying,
                  ]}
                >
                  {isPlaying ? (
                    <AnimatedWaveform
                      playing
                      color="#F6F0E4"
                      barWidth={3}
                      maxHeight={18}
                    />
                  ) : (
                    <Play size={22} color="#F6F0E4" fill="#F6F0E4" />
                  )}
                </Pressable>

                <View style={styles.cardText}>
                  <Text style={styles.cardTitle}>{opt.title}</Text>
                  <Text style={styles.cardSample}>{opt.sample}</Text>
                  <Text style={styles.cardHint}>
                    {isPlaying ? 'Playing welcome...' : opt.previewHint}
                  </Text>
                </View>

                <View style={[styles.radio, active && styles.radioActive]}>
                  {active && <Check size={15} color="#F6F0E4" />}
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Voice guide toggle card — Figma 196:127 */}
        <View style={styles.voiceToggleCard}>
          <View style={styles.voiceIconWrap}>
            <Volume2 size={18} color={colors.textWarning} />
          </View>
          <View style={styles.voiceTextWrap}>
            <Text style={styles.voiceTitle}>Voice guide</Text>
            <Text style={styles.voiceSub}>
              Turn your volume up. Switch it off any time.
            </Text>
          </View>
          <Switch
            value={voiceGuideOn}
            onValueChange={handleToggleVoice}
            trackColor={{ false: '#D6CEBE', true: colors.bgBrand }}
            thumbColor="#FFFFFF"
          />
        </View>

        {/* Primary CTA + Footer — Figma 196:138 */}
        <View style={styles.footer}>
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
              <Text style={styles.primaryBtnText}>{CTA_LABEL[language]}</Text>
            )}
          </Pressable>

          <Text style={styles.footerNote}>
            You can change the language later in Settings.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgCanvas },
  body: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    paddingBottom: 32,
    gap: 18,
  },
  titles: { gap: 8 },
  title: {
    fontSize: 28,
    lineHeight: 34,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: 'Manrope_400Regular',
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
    backgroundColor: colors.bgBrandSubtle,
    borderWidth: 2,
    borderColor: colors.bgBrand,
  },
  playCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playCirclePlaying: {
    backgroundColor: colors.bgBrandStrong,
  },
  cardText: { flex: 1, gap: 2 },
  cardTitle: {
    fontSize: 17,
    lineHeight: 24,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  cardSample: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  cardHint: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: 'Manrope_500Medium',
    color: colors.bgBrand,
  },
  radio: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: {
    backgroundColor: colors.bgBrand,
    borderColor: colors.bgBrand,
  },
  voiceToggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  voiceIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.bgAccentSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceTextWrap: {
    flex: 1,
    gap: 2,
  },
  voiceTitle: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  voiceSub: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
  footer: {
    gap: 12,
    marginTop: 4,
  },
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
    fontSize: 15,
    lineHeight: 20,
    fontFamily: 'Manrope_700Bold',
  },
  footerNote: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: 'Manrope_500Medium',
    color: colors.textTertiary,
    textAlign: 'center',
  },
});
