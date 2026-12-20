import { useRouter } from 'expo-router';
import { CheckCircle2 } from 'lucide-react-native';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AudioGuideButton } from '@/src/components';
import { useMobileMe } from '@/src/hooks/useMobileAuth';
import type { VoiceLanguage } from '@/src/lib/audioManifest';
import { colors, radii, spacing } from '@/src/theme/tokens';

export default function OnboardingReadyScreen() {
  const router = useRouter();
  const { data: me } = useMobileMe();

  const language: VoiceLanguage =
    me?.shop?.language === 'tw' ? 'tw' : 'en';

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.body}>
        <AudioGuideButton
          clipId="ready"
          language={language}
          muted={me?.shop?.voiceGuide === false}
        />

        <View style={styles.center}>
          <View style={styles.badge}>
            <CheckCircle2 size={44} color={colors.bgBrand} />
          </View>
          <Text style={styles.title}>Your book is ready!</Text>
          <Text style={styles.subtitle}>
            {me?.shop?.name || 'Your shop'} is set up. Start recording who owes
            you, even when the network is slow.
          </Text>
        </View>

        <Pressable
          style={styles.primaryBtn}
          onPress={() => router.replace('/(tabs)')}
        >
          <Text style={styles.primaryBtnText}>Open my book</Text>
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
    justifyContent: 'space-between',
  },
  center: {
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
  },
  badge: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#EAF3EE',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 28,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15.5,
    fontFamily: 'Manrope_400Regular',
    lineHeight: 22,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  primaryBtn: {
    height: 52,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#F6F0E4',
    fontSize: 16,
    fontFamily: 'Manrope_700Bold',
  },
});
