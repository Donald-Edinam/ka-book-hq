import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import {
  BookText,
  ChevronDown,
  MessageCircle,
  Smartphone,
} from 'lucide-react-native';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { KaBookMark } from '@/src/components';
import { colors, fonts, radii } from '@/src/theme/tokens';

export default function WelcomeScreen() {
  const router = useRouter();
  const [lang, setLang] = useState<'en' | 'tw'>('en');

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.container}>
        {/* Hero illustration card — Figma 80:3 */}
        <View style={styles.heroCard}>
          <Image
            source={require('../../assets/images/welcome-hero.png')}
            style={styles.heroImage}
            resizeMode="cover"
          />
          <LinearGradient
            colors={[
              'rgba(19, 40, 30, 0.25)',
              'rgba(19, 40, 30, 0)',
              'rgba(19, 40, 30, 0)',
              'rgba(19, 40, 30, 0.92)',
            ]}
            locations={[0, 0.2, 0.55, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          <View style={styles.heroContent}>
            {/* Top-right Language pill */}
            <View style={styles.topRow}>
              <Pressable
                onPress={() => setLang((prev) => (prev === 'en' ? 'tw' : 'en'))}
                style={styles.langPill}
              >
                <Text style={styles.langText}>
                  {lang === 'en' ? 'English' : 'Twi'}
                </Text>
                <ChevronDown size={16} color={colors.textPrimary} />
              </Pressable>
            </View>

            {/* Bottom Logo lockup + tagline */}
            <View style={styles.caption}>
              <View style={styles.logoLockup}>
                <KaBookMark size={40} />
                <Text style={styles.heroTitle}>Ka Book</Text>
              </View>
              <Text style={styles.heroSubtitle}>
                {lang === 'en'
                  ? 'Your shop’s credit book, on your phone.'
                  : 'Wo sotɔɔ ka nwoma, wɔ wo fon so.'}
              </Text>
            </View>
          </View>
        </View>

        {/* Benefits — Figma 80:24 */}
        <View style={styles.benefits}>
          <View style={styles.benefitRow}>
            <View style={styles.benefitIcon}>
              <BookText size={17} color={colors.textPrimary} />
            </View>
            <Text style={styles.benefitText}>
              Write who owes you, in seconds
            </Text>
          </View>
          <View style={styles.benefitRow}>
            <View style={styles.benefitIcon}>
              <Smartphone size={17} color={colors.textPrimary} />
            </View>
            <Text style={styles.benefitText}>
              Customers pay you back by MoMo
            </Text>
          </View>
          <View style={styles.benefitRow}>
            <View style={styles.benefitIcon}>
              <MessageCircle size={17} color={colors.textPrimary} />
            </View>
            <Text style={styles.benefitText}>
              Polite SMS reminders, sent for you
            </Text>
          </View>
        </View>

        {/* Buttons — Figma 80:38 */}
        <View style={styles.buttons}>
          <Pressable
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && styles.primaryBtnPressed,
            ]}
            onPress={() => router.push('/auth/phone')}
          >
            <Text style={styles.primaryBtnText}>Start my book, it’s free</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [
              styles.ghostBtn,
              pressed && styles.ghostBtnPressed,
            ]}
            onPress={() => router.push('/auth/phone')}
          >
            <Text style={styles.ghostBtnText}>I already have Ka Book</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.bgCanvas,
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 16,
    gap: 20,
  },
  heroCard: {
    flex: 1,
    minHeight: 340,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: colors.bgBrandStrong,
  },
  heroImage: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  heroContent: {
    flex: 1,
    padding: 20,
    justifyContent: 'space-between',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  langText: {
    fontFamily: fonts.semiBold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.textPrimary,
  },
  caption: {
    gap: 8,
  },
  logoLockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  heroTitle: {
    fontFamily: fonts.extraBold,
    color: '#FFFAF0',
    fontSize: 28,
    lineHeight: 32,
    letterSpacing: -0.56,
  },
  heroSubtitle: {
    fontFamily: fonts.regular,
    color: 'rgba(255, 250, 240, 0.92)',
    fontSize: 16,
    lineHeight: 24,
  },
  benefits: {
    gap: 12,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  benefitIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.bgBrandSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitText: {
    flex: 1,
    fontFamily: fonts.semiBold,
    fontSize: 15,
    lineHeight: 22,
    color: colors.textPrimary,
  },
  buttons: {
    gap: 10,
  },
  primaryBtn: {
    height: 52,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnPressed: {
    opacity: 0.9,
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    color: colors.textOnBrand,
    fontSize: 15,
    lineHeight: 20,
  },
  ghostBtn: {
    height: 52,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostBtnPressed: {
    backgroundColor: 'rgba(31, 107, 74, 0.08)',
  },
  ghostBtnText: {
    fontFamily: fonts.bold,
    color: colors.bgBrand,
    fontSize: 15,
    lineHeight: 20,
  },
});
