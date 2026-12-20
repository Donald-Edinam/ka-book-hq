import { formatMoney } from '@ka-book/shared';
import { useRouter } from 'expo-router';
import { Check, Phone } from 'lucide-react-native';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AudioGuideButton } from '@/src/components';
import { useMobileMe } from '@/src/hooks/useMobileAuth';
import { useMobileDashboard } from '@/src/hooks/useMobileShop';
import { colors, radii, spacing } from '@/src/theme/tokens';

const TIPS = [
  'Tap the yellow + to write new credit',
  'Tap a customer, then Got paid when they pay',
  'Turn on reminders so you don\u2019t have to ask',
];

export default function OnboardingReadyScreen() {
  const router = useRouter();
  const { data: me } = useMobileMe();
  const { data: dashboard } = useMobileDashboard(Boolean(me?.shop));

  const firstName =
    me?.shop?.name?.trim().split(/\s+/)[0] || 'friend';
  const customerCount = dashboard?.activeCustomerCount ?? 0;
  const totalOwed = dashboard?.totalOwedPesewas ?? 0;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.body}>
        {/* Audio Guide — Figma 198:256 */}
        <AudioGuideButton clipId="ready" autoPlay />

        {/* Check Ring — Figma 198:257 */}
        <View style={styles.ring}>
          <Check size={48} color={colors.bgBrand} strokeWidth={2.5} />
        </View>

        {/* Titles — Figma 198:259 */}
        <View style={styles.titles}>
          <Text style={styles.title}>Your book is ready, {firstName}</Text>
          <Text style={styles.subtitle}>
            {customerCount > 0
              ? `${customerCount} customer${customerCount === 1 ? '' : 's'} added. They owe you ${formatMoney(totalOwed)} in total.`
              : `${me?.shop?.name || 'Your shop'} is set up and ready for your first credit entry.`}
          </Text>
        </View>

        {/* 3 Things To Try — Figma 198:262 */}
        <View style={styles.tipsCard}>
          <Text style={styles.tipsOverline}>3 THINGS TO TRY</Text>
          {TIPS.map((tip, idx) => (
            <View key={tip} style={styles.tipRow}>
              <View style={styles.tipNum}>
                <Text style={styles.tipNumText}>{idx + 1}</Text>
              </View>
              <Text style={styles.tipText}>{tip}</Text>
            </View>
          ))}
        </View>

        {/* Help Strip — Figma 198:276 */}
        <Pressable
          style={styles.helpStrip}
          onPress={() => void Linking.openURL('tel:0302900000')}
        >
          <Phone size={18} color={colors.textSecondary} />
          <Text style={styles.helpText}>
            Need help? Call or WhatsApp us: 030 290 0000
          </Text>
        </Pressable>

        {/* Primary CTA — Figma 198:279 */}
        <Pressable
          style={styles.primaryBtn}
          onPress={() => router.replace('/(tabs)')}
        >
          <Text style={styles.primaryBtnText}>Open my book</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgCanvas },
  body: {
    paddingHorizontal: spacing.lg,
    paddingTop: 24,
    paddingBottom: 32,
    alignItems: 'center',
    gap: 20,
  },
  ring: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.bgBrandSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titles: {
    alignItems: 'center',
    gap: 6,
    width: '100%',
  },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
    textAlign: 'center',
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  tipsCard: {
    width: '100%',
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderRadius: 16,
    padding: 18,
    gap: 14,
  },
  tipsOverline: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: 'Manrope_700Bold',
    letterSpacing: 0.7,
    color: colors.textSecondary,
  },
  tipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  tipNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.bgAccentSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipNumText: {
    fontSize: 15,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textWarning,
  },
  tipText: {
    flex: 1,
    fontSize: 15,
    lineHeight: 22,
    fontFamily: 'Manrope_400Regular',
    color: colors.textPrimary,
  },
  helpStrip: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.bgSubtle,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  helpText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
  primaryBtn: {
    width: '100%',
    height: 52,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#F6F0E4',
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
  },
});
