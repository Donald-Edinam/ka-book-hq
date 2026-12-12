import { useRouter } from 'expo-router';
import { BookOpen, MessageSquare, Smartphone } from 'lucide-react-native';
import {
  Image,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors, radii, spacing } from '@/src/theme/tokens';

export default function WelcomeScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Hero Card — Figma 80:3 */}
        <View style={styles.heroCard}>
          <Image
            source={require('../../assets/images/welcome-hero.png')}
            style={styles.heroImage}
            resizeMode="cover"
          />
          <View style={styles.heroOverlay} />
          <View style={styles.heroContent}>
            <View style={styles.brandBadge}>
              <Text style={styles.brandBadgeText}>KA BOOK · SHOP OWNER</Text>
            </View>
            <View>
              <Text style={styles.heroTitle}>Ka Book</Text>
              <Text style={styles.heroSubtitle}>
                Your shop&apos;s credit book, on your phone.
              </Text>
            </View>
          </View>
        </View>

        {/* Benefits */}
        <View style={styles.benefits}>
          <View style={styles.benefitRow}>
            <View style={styles.benefitIcon}>
              <BookOpen size={18} color={colors.bgBrand} />
            </View>
            <Text style={styles.benefitText}>
              Write who owes you, in seconds — even offline
            </Text>
          </View>
          <View style={styles.benefitRow}>
            <View style={styles.benefitIcon}>
              <Smartphone size={18} color={colors.bgBrand} />
            </View>
            <Text style={styles.benefitText}>
              Customers pay you back by MoMo
            </Text>
          </View>
          <View style={styles.benefitRow}>
            <View style={styles.benefitIcon}>
              <MessageSquare size={18} color={colors.bgBrand} />
            </View>
            <Text style={styles.benefitText}>
              Polite SMS reminders, sent for you
            </Text>
          </View>
        </View>

        {/* CTAs */}
        <View style={styles.buttons}>
          <Pressable
            style={styles.primaryBtn}
            onPress={() => router.push('/auth/phone')}
          >
            <Text style={styles.primaryBtnText}>Start my book, it&apos;s free</Text>
          </Pressable>
          <Pressable
            style={styles.ghostBtn}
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
  safe: { flex: 1, backgroundColor: colors.bgCanvas },
  container: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    justifyContent: 'space-between',
    gap: 16,
  },
  heroCard: {
    flex: 1,
    minHeight: 280,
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
  heroOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(14, 31, 23, 0.52)',
  },
  heroContent: {
    flex: 1,
    padding: 22,
    justifyContent: 'space-between',
  },
  brandBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 250, 240, 0.14)',
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  brandBadgeText: {
    color: colors.bgAccent,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  heroTitle: {
    color: '#FFFAF0',
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.6,
  },
  heroSubtitle: {
    color: 'rgba(255, 250, 240, 0.9)',
    fontSize: 16,
    marginTop: 4,
  },
  benefits: {
    gap: 12,
    paddingVertical: 4,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  benefitIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EAF3EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  buttons: {
    gap: 10,
    paddingBottom: 6,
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
    fontWeight: '700',
  },
  ghostBtn: {
    height: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ghostBtnText: {
    color: colors.bgBrand,
    fontSize: 15,
    fontWeight: '700',
  },
});
