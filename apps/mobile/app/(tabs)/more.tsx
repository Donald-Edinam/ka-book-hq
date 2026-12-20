import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import {
  Bell,
  ChevronRight,
  LogOut,
  Package,
  RefreshCw,
  Settings,
  Volume2,
  WifiOff,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Toast } from '@/src/components';
import { useMobileLogout, useMobileMe } from '@/src/hooks/useMobileAuth';
import { useOutboxSync, useSyncStatus } from '@/src/hooks/useMobileShop';
import { colors, radii, spacing } from '@/src/theme/tokens';

export default function MoreTabScreen() {
  const router = useRouter();
  const { data: me } = useMobileMe();
  const logout = useMobileLogout();
  const syncOutbox = useOutboxSync();
  const syncStatus = useSyncStatus();
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    tone: 'ok' | 'error';
  }>({ visible: false, message: '', tone: 'ok' });

  async function handleSyncNow() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const res = await syncOutbox.mutateAsync();
    setToast({
      visible: true,
      message:
        res.applied > 0
          ? `Synced ${res.applied} pending change${res.applied === 1 ? '' : 's'}.`
          : 'Your book is up to date.',
      tone: 'ok',
    });
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.header}>
          <Text style={styles.title}>More</Text>
          <Text style={styles.subtitle}>
            {me?.shop?.name || 'Your shop'} · {me?.owner.phone || ''}
          </Text>
        </View>

        {/* Shop tools */}
        <View style={styles.card}>
          <Pressable
            onPress={() => router.push('/products')}
            style={styles.row}
          >
            <View style={[styles.iconWrap, { backgroundColor: colors.bgBrandSubtle }]}>
              <Package size={20} color={colors.bgBrand} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Products & prices</Text>
              <Text style={styles.rowSub}>
                Add items with photos so customers can order on credit
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/reminders')}
            style={styles.row}
          >
            <View style={[styles.iconWrap, { backgroundColor: colors.bgAccentSubtle }]}>
              <Bell size={20} color={colors.textWarning} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>SMS reminders</Text>
              <Text style={styles.rowSub}>
                Preview and send polite overdue balance reminders
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/settings')}
            style={styles.row}
          >
            <View style={[styles.iconWrap, { backgroundColor: colors.bgSubtle }]}>
              <Settings size={20} color={colors.textPrimary} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Shop & MoMo settings</Text>
              <Text style={styles.rowSub}>
                Shop name, credit terms, and MoMo payout number
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </Pressable>

          <Pressable
            onPress={() => router.push('/onboarding/language')}
            style={[styles.row, styles.rowLast]}
          >
            <View style={[styles.iconWrap, { backgroundColor: colors.bgSubtle }]}>
              <Volume2 size={20} color={colors.textPrimary} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Voice guide & language</Text>
              <Text style={styles.rowSub}>
                English, Twi, Ewe, or Ga voice guidance
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </Pressable>
        </View>

        {/* Sync & Account */}
        <View style={styles.card}>
          <Pressable
            onPress={() => void handleSyncNow()}
            style={styles.row}
          >
            <View style={[styles.iconWrap, { backgroundColor: colors.bgBrandSubtle }]}>
              {syncStatus.isOnline ? (
                <RefreshCw size={20} color={colors.bgBrand} />
              ) : (
                <WifiOff size={20} color={colors.textWarning} />
              )}
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Sync book now</Text>
              <Text style={styles.rowSub}>
                {syncStatus.isOnline
                  ? syncStatus.pendingCount > 0
                    ? `${syncStatus.pendingCount} pending change(s) ready to sync`
                    : 'Online · All records synced'
                  : `Offline · ${syncStatus.pendingCount} saved on phone`}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textSecondary} />
          </Pressable>

          <Pressable
            onPress={async () => {
              await logout.mutateAsync();
              router.replace('/auth/welcome');
            }}
            style={[styles.row, styles.rowLast]}
          >
            <View style={[styles.iconWrap, { backgroundColor: colors.bgDangerSubtle }]}>
              <LogOut size={20} color={colors.textDanger} />
            </View>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: colors.textDanger }]}>
                Sign out
              </Text>
              <Text style={styles.rowSub}>
                Lock this phone and return to welcome screen
              </Text>
            </View>
            <ChevronRight size={18} color={colors.textDanger} />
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
  body: {
    padding: spacing.md,
    gap: 18,
    paddingBottom: 32,
  },
  header: { gap: 4 },
  title: {
    fontSize: 24,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
  },
  rowLast: {
    borderBottomWidth: 0,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: {
    fontSize: 15.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  rowSub: {
    fontSize: 13,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
});
