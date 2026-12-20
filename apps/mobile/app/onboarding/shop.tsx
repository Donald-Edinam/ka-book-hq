import { useRouter } from 'expo-router';
import {
  Home,
  Package,
  Pill,
  Plus,
  ShoppingCart,
  Sparkles,
  UtensilsCrossed,
} from 'lucide-react-native';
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
import { useMobileMe, useUpdateShop } from '@/src/hooks/useMobileAuth';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

const SHOP_KINDS = [
  { key: 'provisions', label: 'Provisions', Icon: ShoppingCart },
  { key: 'chop_bar', label: 'Chop bar', Icon: UtensilsCrossed },
  { key: 'chemist', label: 'Chemist', Icon: Pill },
  { key: 'wholesale', label: 'Wholesale', Icon: Package },
  { key: 'beauty', label: 'Beauty', Icon: Sparkles },
  { key: 'other', label: 'Other', Icon: Plus },
] as const;

export default function OnboardingShopScreen() {
  const router = useRouter();
  const { data: me } = useMobileMe();
  const updateShop = useUpdateShop();

  const [name, setName] = useState(me?.shop?.name || '');
  const [area, setArea] = useState(me?.shop?.area || '');
  const [kind, setKind] = useState(me?.shop?.kind || 'provisions');
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    setError(null);
    if (!name.trim()) {
      setError('Enter your shop name.');
      return;
    }
    try {
      await updateShop.mutateAsync({
        name: name.trim(),
        area: area.trim() || undefined,
        kind,
      });
      router.push('/onboarding/momo');
    } catch (err) {
      setError(
        err instanceof MobileApiError
          ? err.message
          : 'Could not save shop details.',
      );
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Progress — Figma 82:43 */}
      <View style={styles.progressWrap}>
        <Text style={styles.progressLabel}>Step 1 of 3</Text>
        <View style={styles.progressBar}>
          <View style={[styles.barSeg, styles.barActive]} />
          <View style={styles.barSeg} />
          <View style={styles.barSeg} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <AudioGuideButton clipId="shop" autoPlay />

        <View style={styles.titles}>
          <Text style={styles.title}>Tell us about your shop</Text>
          <Text style={styles.subtitle}>
            Customers see this name in SMS and on their page.
          </Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Shop name</Text>
          <TextInput
            style={styles.inputFocused}
            value={name}
            onChangeText={setName}
            placeholder="Ama Provisions"
            placeholderTextColor="#9CA39B"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Where is it?</Text>
          <View style={styles.inputWithIcon}>
            <Home size={18} color={colors.textSecondary} />
            <TextInput
              style={styles.flexInput}
              value={area}
              onChangeText={setArea}
              placeholder="Madina, Accra"
              placeholderTextColor="#9CA39B"
            />
          </View>
          <Text style={styles.helper}>Area and town is enough.</Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>What do you sell?</Text>
          <View style={styles.tiles}>
            {SHOP_KINDS.map((item) => {
              const active = kind === item.key;
              const Icon = item.Icon;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => setKind(item.key)}
                  style={[styles.tile, active && styles.tileActive]}
                >
                  <Icon
                    size={22}
                    color={active ? colors.bgBrand : colors.textPrimary}
                    strokeWidth={1.9}
                  />
                  <Text style={styles.tileLabel}>{item.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {error && <Text style={styles.errorText}>{error}</Text>}

        <Pressable
          style={[
            styles.primaryBtn,
            updateShop.isPending && styles.btnDisabled,
          ]}
          disabled={updateShop.isPending}
          onPress={() => void handleSave()}
        >
          {updateShop.isPending ? (
            <ActivityIndicator color="#F6F0E4" />
          ) : (
            <Text style={styles.primaryBtnText}>Next</Text>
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
  progressLabel: {
    fontSize: 14.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textSecondary,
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
    color: colors.textSecondary,
  },
  field: { gap: 6 },
  label: {
    fontSize: 14.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  inputFocused: {
    height: 52,
    fontFamily: 'Manrope_500Medium',
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: colors.borderFocus,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 16,
    fontSize: 16,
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
  helper: {
    fontSize: 12.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tile: {
    width: '31.5%',
    height: 82,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.bgSurface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  tileActive: {
    backgroundColor: '#EAF3EE',
    borderWidth: 2,
    borderColor: colors.bgBrand,
  },
  tileEmoji: { fontSize: 22, fontFamily: 'Manrope_400Regular' },
  tileLabel: {
    fontSize: 13.5,
    fontFamily: 'Manrope_600SemiBold',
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
