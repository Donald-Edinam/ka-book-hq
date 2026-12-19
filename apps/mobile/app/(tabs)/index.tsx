import { formatMoney } from '@ka-book/shared';
import { useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  LogOut,
  Plus,
  RefreshCw,
  Wallet,
  WifiOff,
} from 'lucide-react-native';
import { useEffect } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  RefreshControl,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useMobileLogout, useMobileMe } from '@/src/hooks/useMobileAuth';
import {
  useMobileCustomers,
  useMobileDashboard,
  useOutboxSync,
  useSyncStatus,
} from '@/src/hooks/useMobileShop';
import { isPinLockExpired, touchLastActiveAt } from '@/src/lib/auth';
import { colors, radii, spacing } from '@/src/theme/tokens';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return 'CU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function HomeScreen() {
  const router = useRouter();
  const syncStatus = useSyncStatus();
  const isOffline = !syncStatus.isOnline;
  const queuedCount = syncStatus.pendingCount;

  const { data: me, isLoading: loadingMe } = useMobileMe();
  const logout = useMobileLogout();
  const {
    data: dashboard,
    refetch: refetchDash,
    isRefetching,
  } = useMobileDashboard(Boolean(me?.shop));
  const { data: customersData, refetch: refetchCustomers } = useMobileCustomers(
    '',
    Boolean(me?.shop),
  );
  const syncOutbox = useOutboxSync();

  useEffect(() => {
    if (!loadingMe && !me) {
      router.replace('/auth/welcome');
      return;
    }
    if (me && me.owner.hasPin === false) {
      router.replace('/auth/pin-setup');
      return;
    }
    if (me && me.owner.pinUnlocked === false) {
      router.replace('/auth/lock');
      return;
    }
    if (me && !me.shop?.name?.trim()) {
      router.replace('/onboarding/language');
    }
  }, [loadingMe, me, router]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        void touchLastActiveAt();
      } else if (nextState === 'active') {
        void isPinLockExpired().then((expired) => {
          if (expired) {
            router.replace('/auth/lock');
          }
        });
      }
    });
    return () => sub.remove();
  }, [router]);

  if (loadingMe || !me) {
    return (
      <SafeAreaView style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.bgBrand} />
        <Text style={styles.loadingText}>Loading Ka Book...</Text>
      </SafeAreaView>
    );
  }

  const topCustomers = (customersData?.items ?? [])
    .filter((c) => c.balancePesewas > 0)
    .slice(0, 5);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void refetchDash();
              void refetchCustomers();
              void syncOutbox.mutateAsync();
            }}
          />
        }
      >
        {/* App Bar — Figma 28:7 */}
        <View style={styles.appBar}>
          <View>
            <Text style={styles.shopOverline}>KA BOOK OWNER</Text>
            <Text style={styles.shopName}>
              {me.shop?.name ?? 'My Shop'}
            </Text>
          </View>

          <View style={styles.appBarRight}>
            <Pressable
              onPress={() => {
                void syncOutbox.mutateAsync();
              }}
              style={[
                styles.syncPill,
                isOffline || queuedCount > 0 ? styles.syncPillWarn : null,
              ]}
            >
              {isOffline ? (
                <WifiOff size={14} color={colors.textWarning} />
              ) : (
                <RefreshCw size={14} color={colors.bgBrand} />
              )}
              <Text
                style={[
                  styles.syncText,
                  isOffline || queuedCount > 0 ? styles.syncTextWarn : null,
                ]}
              >
                {isOffline
                  ? `Offline · ${queuedCount} queued`
                  : queuedCount > 0
                    ? `Sync ${queuedCount}`
                    : 'Synced'}
              </Text>
            </Pressable>

            <Pressable
              onPress={async () => {
                await logout.mutateAsync();
                router.replace('/auth/welcome');
              }}
              style={styles.logoutBtn}
              accessibilityLabel="Sign out"
            >
              <LogOut size={18} color={colors.textSecondary} />
            </Pressable>
          </View>
        </View>

        {/* Balance Card — Figma 28:21 */}
        <View style={styles.balanceCard}>
          <View style={styles.balanceTop}>
            <Text style={styles.balanceLabel}>Owed to you</Text>
            <Wallet size={20} color="#F6F0E4" />
          </View>

          <Text style={styles.balanceAmount}>
            {formatMoney(dashboard?.totalOwedPesewas ?? 0)}
          </Text>

          <Text style={styles.balanceMeta}>
            {dashboard?.customerCount ?? customersData?.items.length ?? 0}{' '}
            customers · {dashboard?.overdueCount ?? 0} overdue
          </Text>

          <View style={styles.balanceActions}>
            <Pressable
              style={styles.addCreditBtn}
              onPress={() =>
                router.push({
                  pathname: '/quick-entry',
                  params: { mode: 'CREDIT' },
                })
              }
            >
              <Plus size={18} color={colors.bgBrandStrong} />
              <Text style={styles.addCreditText}>Add credit</Text>
            </Pressable>

            <Pressable
              style={styles.recordPayBtn}
              onPress={() =>
                router.push({
                  pathname: '/quick-entry',
                  params: { mode: 'PAYMENT_CASH' },
                })
              }
            >
              <Text style={styles.recordPayText}>Record payment</Text>
            </Pressable>
          </View>
        </View>

        {/* Horizontal Stat Tiles — Figma 28:54 */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.statsRow}
        >
          <View style={styles.statTile}>
            <View style={styles.statHead}>
              <AlertCircle size={15} color={colors.textDanger} />
              <Text style={styles.statLabel}>Overdue</Text>
            </View>
            <Text style={styles.statValue}>
              {formatMoney(dashboard?.overdueTotalPesewas ?? 0)}
            </Text>
            <Text style={styles.statSub}>
              {dashboard?.overdueCount ?? 0} customers
            </Text>
          </View>

          <View style={styles.statTile}>
            <View style={styles.statHead}>
              <ArrowDownLeft size={15} color={colors.bgBrand} />
              <Text style={styles.statLabel}>Collected this week</Text>
            </View>
            <Text style={styles.statValue}>
              {formatMoney(dashboard?.collectedThisWeekPesewas ?? 0)}
            </Text>
            <Text style={styles.statSub}>
              {dashboard?.collectedCountThisWeek ?? 0} payments
            </Text>
          </View>

          <View style={styles.statTile}>
            <View style={styles.statHead}>
              <ArrowUpRight size={15} color={colors.textWarning} />
              <Text style={styles.statLabel}>Credit given</Text>
            </View>
            <Text style={styles.statValue}>
              {formatMoney(dashboard?.creditGivenThisWeekPesewas ?? 0)}
            </Text>
            <Text style={styles.statSub}>
              {dashboard?.creditCountThisWeek ?? 0} sales this week
            </Text>
          </View>
        </ScrollView>

        {/* Needs Attention — Figma 28:92 */}
        <View style={styles.attentionCard}>
          <View style={styles.attentionHead}>
            <Text style={styles.attentionTitle}>Needs attention</Text>
            <Pressable onPress={() => router.push('/(tabs)/two')}>
              <Text style={styles.seeAll}>See all</Text>
            </Pressable>
          </View>

          {topCustomers.length === 0 ? (
            <Text style={styles.emptyText}>
              No outstanding customer balances yet.
            </Text>
          ) : (
            topCustomers.map((c) => (
              <Pressable
                key={c.id}
                style={styles.customerRow}
                onPress={() =>
                  router.push({
                    pathname: '/quick-entry',
                    params: {
                      mode: 'PAYMENT_CASH',
                      customerId: c.id,
                      customerName: c.name,
                    },
                  })
                }
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{getInitials(c.name)}</Text>
                </View>
                <View style={styles.rowMain}>
                  <Text style={styles.rowName}>{c.name}</Text>
                  <Text style={styles.rowPhone}>{c.phone}</Text>
                </View>
                <Text style={styles.rowAmount}>
                  {formatMoney(c.balancePesewas)}
                </Text>
              </Pressable>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgCanvas },
  loadingWrap: {
    flex: 1,
    backgroundColor: colors.bgCanvas,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  scrollContent: {
    padding: spacing.md,
    gap: 20,
    paddingBottom: 32,
  },
  appBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  shopOverline: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    color: colors.bgBrand,
  },
  shopName: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  appBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EAF3EE',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  syncPillWarn: {
    backgroundColor: '#FEF5E4',
  },
  syncText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.bgBrand,
  },
  syncTextWarn: {
    color: colors.textWarning,
  },
  logoutBtn: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    alignItems: 'center',
    justifyContent: 'center',
  },
  balanceCard: {
    backgroundColor: colors.bgBrandStrong,
    borderRadius: 24,
    padding: 22,
    gap: 12,
  },
  balanceTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  balanceLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: '#F6F0E4',
  },
  balanceAmount: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: -0.7,
    color: colors.bgAccent,
  },
  balanceMeta: {
    fontSize: 13,
    fontWeight: '500',
    color: 'rgba(246, 240, 228, 0.8)',
  },
  balanceActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  addCreditBtn: {
    flex: 1,
    height: 46,
    borderRadius: radii.md,
    backgroundColor: colors.bgAccent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  addCreditText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.bgBrandStrong,
  },
  recordPayBtn: {
    flex: 1,
    height: 46,
    borderRadius: radii.md,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordPayText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  statsRow: {
    gap: 12,
  },
  statTile: {
    width: 164,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderRadius: radii.lg,
    padding: 14,
    gap: 4,
  },
  statHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.textPrimary,
    marginTop: 2,
  },
  statSub: {
    fontSize: 12,
    color: '#8E887A',
  },
  attentionCard: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderRadius: radii.lg,
    overflow: 'hidden',
  },
  attentionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
  },
  attentionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  seeAll: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.bgBrand,
  },
  emptyText: {
    padding: 20,
    textAlign: 'center',
    fontSize: 14,
    color: colors.textSecondary,
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: radii.pill,
    backgroundColor: '#FBEAE8',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textDanger,
  },
  rowMain: { flex: 1 },
  rowName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  rowPhone: {
    fontSize: 12.5,
    color: colors.textSecondary,
  },
  rowAmount: {
    fontSize: 15.5,
    fontWeight: '800',
    color: colors.textPrimary,
  },
});
