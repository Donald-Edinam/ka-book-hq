import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { ArrowLeft, Check, Home, Phone } from 'lucide-react-native';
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
import { Toast } from '@/src/components';
import {
  useCheckMomoName,
  useMobileMe,
  useSetShopMomo,
  useUpdateShop,
} from '@/src/hooks/useMobileAuth';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

type NetworkKey = 'MTN' | 'TELECEL' | 'AIRTELTIGO';

const NETWORKS: Array<{ key: NetworkKey; label: string }> = [
  { key: 'MTN', label: 'MTN' },
  { key: 'TELECEL', label: 'Telecel' },
  { key: 'AIRTELTIGO', label: 'AirtelTigo' },
];

const CREDIT_TERMS = [7, 14, 30] as const;

export default function ShopSettingsScreen() {
  const router = useRouter();
  const { data: me } = useMobileMe();
  const updateShop = useUpdateShop();
  const setMomo = useSetShopMomo();
  const checkName = useCheckMomoName();

  const [shopName, setShopName] = useState(me?.shop?.name || '');
  const [area, setArea] = useState(me?.shop?.area || '');
  const [creditTermsDays, setCreditTermsDays] = useState<number>(
    me?.shop?.creditTermsDays || 14,
  );

  const [momoNumber, setMomoNumber] = useState(me?.shop?.momoNumber || '');
  const [momoNetwork, setMomoNetwork] = useState<NetworkKey>(
    me?.shop?.momoNetwork || 'MTN',
  );
  const [verifiedName, setVerifiedName] = useState<string | null>(null);

  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    tone: 'ok' | 'error';
  }>({ visible: false, message: '', tone: 'ok' });

  async function handleSaveShopDetails() {
    if (!shopName.trim()) {
      setToast({
        visible: true,
        message: 'Shop name cannot be empty.',
        tone: 'error',
      });
      return;
    }
    try {
      await updateShop.mutateAsync({
        name: shopName.trim(),
        area: area.trim() || undefined,
        creditTermsDays,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setToast({
        visible: true,
        message: 'Shop details updated.',
        tone: 'ok',
      });
    } catch (err) {
      setToast({
        visible: true,
        message:
          err instanceof MobileApiError
            ? err.message
            : 'Could not update shop details.',
        tone: 'error',
      });
    }
  }

  async function handleVerifyMomo() {
    if (!momoNumber.trim()) return;
    try {
      const res = await checkName.mutateAsync({
        momoNumber: momoNumber.trim(),
        momoNetwork,
      });
      setVerifiedName(res.accountName);
    } catch (err) {
      setToast({
        visible: true,
        message:
          err instanceof MobileApiError
            ? err.message
            : 'Could not verify MoMo name.',
        tone: 'error',
      });
    }
  }

  async function handleSaveMomo() {
    if (!momoNumber.trim()) {
      setToast({
        visible: true,
        message: 'Enter a MoMo number first.',
        tone: 'error',
      });
      return;
    }
    try {
      await setMomo.mutateAsync({
        momoNumber: momoNumber.trim(),
        momoNetwork,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setToast({
        visible: true,
        message: 'MoMo payment number saved.',
        tone: 'ok',
      });
    } catch (err) {
      setToast({
        visible: true,
        message:
          err instanceof MobileApiError
            ? err.message
            : 'Could not save MoMo number.',
        tone: 'error',
      });
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backRow}
          accessibilityLabel="Back"
        >
          <ArrowLeft size={20} color={colors.bgBrand} />
          <Text style={styles.backText}>More</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.title}>Shop & MoMo settings</Text>

        {/* Shop Details Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Shop details</Text>

          <View style={styles.field}>
            <Text style={styles.label}>Shop name</Text>
            <TextInput
              style={styles.input}
              value={shopName}
              onChangeText={setShopName}
              placeholder="Ama Provisions"
              placeholderTextColor="#9CA39B"
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Area / town</Text>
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
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Credit due after</Text>
            <View style={styles.chipRow}>
              {CREDIT_TERMS.map((days) => {
                const active = creditTermsDays === days;
                return (
                  <Pressable
                    key={days}
                    onPress={() => setCreditTermsDays(days)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        active && styles.chipTextActive,
                      ]}
                    >
                      {days} days
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Pressable
            onPress={() => void handleSaveShopDetails()}
            disabled={updateShop.isPending}
            style={[styles.primaryBtn, updateShop.isPending && { opacity: 0.6 }]}
          >
            {updateShop.isPending ? (
              <ActivityIndicator color="#F6F0E4" />
            ) : (
              <Text style={styles.primaryBtnText}>Save shop details</Text>
            )}
          </Pressable>
        </View>

        {/* MoMo Number Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Mobile Money number</Text>
          <Text style={styles.cardSub}>
            Customer MoMo payments settle directly to this number.
          </Text>

          <View style={styles.inputWithIcon}>
            <Phone size={18} color={colors.textSecondary} />
            <TextInput
              style={styles.flexInput}
              value={momoNumber}
              onChangeText={(v) => {
                setMomoNumber(v);
                setVerifiedName(null);
              }}
              onBlur={() => void handleVerifyMomo()}
              placeholder="024 555 0199"
              placeholderTextColor="#9CA39B"
              keyboardType="phone-pad"
            />
          </View>

          <View style={styles.chipRow}>
            {NETWORKS.map((net) => {
              const active = momoNetwork === net.key;
              return (
                <Pressable
                  key={net.key}
                  onPress={() => {
                    setMomoNetwork(net.key);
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
            <View style={styles.nameCheck}>
              <Check size={18} color={colors.bgBrand} />
              <View>
                <Text style={styles.nameCheckLabel}>Name on this MoMo</Text>
                <Text style={styles.nameCheckVal}>{verifiedName}</Text>
              </View>
            </View>
          )}

          <Pressable
            onPress={() => void handleSaveMomo()}
            disabled={setMomo.isPending}
            style={[styles.primaryBtn, setMomo.isPending && { opacity: 0.6 }]}
          >
            {setMomo.isPending ? (
              <ActivityIndicator color="#F6F0E4" />
            ) : (
              <Text style={styles.primaryBtnText}>Save MoMo number</Text>
            )}
          </Pressable>
        </View>
      </ScrollView>

      <Toast
        visible={toast.visible}
        message={toast.message}
        tone={toast.tone}
        onDismiss={() => setToast((t) => ({ ...t, visible: false }))}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgCanvas },
  topBar: {
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  backText: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  body: {
    paddingHorizontal: spacing.md,
    paddingBottom: 32,
    gap: 18,
  },
  title: {
    fontSize: 22,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    padding: 16,
    gap: 14,
  },
  cardTitle: {
    fontSize: 16.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  cardSub: {
    fontSize: 13.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
    marginTop: -8,
  },
  field: { gap: 6 },
  label: {
    fontSize: 14,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  input: {
    height: 48,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 14,
    fontSize: 15.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textPrimary,
  },
  inputWithIcon: {
    height: 48,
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
    fontSize: 15.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textPrimary,
  },
  chipRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    flex: 1,
    height: 42,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.bgSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: colors.bgBrand,
    borderColor: colors.bgBrand,
  },
  chipText: {
    fontSize: 14,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  chipTextActive: {
    color: '#F6F0E4',
  },
  nameCheck: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.bgBrandSubtle,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  nameCheckLabel: {
    fontSize: 12,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  nameCheckVal: {
    fontSize: 14.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  primaryBtn: {
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: '#F6F0E4',
  },
});
