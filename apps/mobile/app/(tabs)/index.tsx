import { formatMoney } from '@ka-book/shared';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Check,
  Clock,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShoppingBag,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react-native';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionSheet, CustomerRow } from '@/src/components';
import { useMobileLogout, useMobileMe } from '@/src/hooks/useMobileAuth';
import {
  useAcceptOrder,
  useDeclineOrder,
  useMobileCustomers,
  useMobileDashboard,
  useMobileOrders,
  useOutboxSync,
  useSyncStatus,
} from '@/src/hooks/useMobileShop';
import { isPinLockExpired, touchLastActiveAt } from '@/src/lib/auth';
import { colors, radii, spacing } from '@/src/theme/tokens';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function getShopInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'KB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function HomeScreen() {
  const router = useRouter();
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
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
  const { data: pendingOrders = [], refetch: refetchOrders } = useMobileOrders(
    Boolean(me?.shop),
    'new',
  );
  const acceptOrder = useAcceptOrder();
  const declineOrder = useDeclineOrder();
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

  const attentionList =
    dashboard?.overdueCustomers && dashboard.overdueCustomers.length > 0
      ? dashboard.overdueCustomers
      : (customersData?.items ?? [])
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
        {/* App Bar — Figma 28:7 (12:321) */}
        <View style={styles.appBar}>
          <View style={styles.appBarTitles}>
            <Text style={styles.greeting}>{getGreeting()}</Text>
            <Text style={styles.shopName} numberOfLines={1}>
              {me.shop?.name ?? 'My Shop'}
            </Text>
          </View>

          <View style={styles.appBarRight}>
            <Pressable
              onPress={() => {
                void refetchDash();
                void refetchCustomers();
                void syncOutbox.mutateAsync();
              }}
              style={styles.notifBtn}
              accessibilityLabel="Notifications"
            >
              <Bell size={22} color={colors.textPrimary} />
              {(dashboard?.overdueCount ?? 0) > 0 && (
                <View style={styles.notifDot} />
              )}
            </Pressable>

            <Pressable
              onPress={() => setAccountSheetOpen(true)}
              style={styles.avatarBtn}
              accessibilityLabel="Shop account menu"
            >
              <Text style={styles.avatarText}>
                {getShopInitials(me.shop?.name ?? 'Ka Book')}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Only show offline / pending sync banner when needed */}
        {(isOffline || queuedCount > 0) && (
          <Pressable
            onPress={() => void syncOutbox.mutateAsync()}
            style={styles.offlineBanner}
          >
            {isOffline ? (
              <WifiOff size={15} color={colors.textWarning} />
            ) : (
              <RefreshCw size={15} color={colors.textWarning} />
            )}
            <Text style={styles.offlineBannerText}>
              {isOffline
                ? `Offline · ${queuedCount} change${queuedCount === 1 ? '' : 's'} saved on phone`
                : `${queuedCount} pending change${queuedCount === 1 ? '' : 's'} — tap to sync`}
            </Text>
          </Pressable>
        )}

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
            {dashboard?.activeCustomerCount ??
              customersData?.items.length ??
              0}{' '}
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
              <Clock size={15} color={colors.textWarning} />
              <Text style={styles.statLabel}>Due soon</Text>
            </View>
            <Text style={styles.statValue}>
              {formatMoney(dashboard?.dueSoonTotalPesewas ?? 0)}
            </Text>
            <Text style={styles.statSub}>
              {dashboard?.dueSoonCount ?? 0} customers
            </Text>
          </View>

          <View style={styles.statTile}>
            <View style={styles.statHead}>
              <ArrowDownLeft size={15} color={colors.bgBrand} />
              <Text style={styles.statLabel}>Paid this week</Text>
            </View>
            <Text style={styles.statValue}>
              {formatMoney(dashboard?.paidThisWeekPesewas ?? 0)}
            </Text>
            <Text style={styles.statSub}>This week (GMT)</Text>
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

          {attentionList.length === 0 ? (
            <Text style={styles.emptyText}>
              No outstanding customer balances yet.
            </Text>
          ) : (
            <>
              {attentionList.map((c) => (
                <CustomerRow
                  key={c.id}
                  name={c.name}
                  subtitle={c.phone}
                  balancePesewas={c.balancePesewas}
                  statusLabel={
                    c.status === 'overdue'
                      ? 'Overdue'
                      : c.status === 'due_soon'
                        ? 'Due soon'
                        : undefined
                  }
                  statusVariant={
                    c.status === 'overdue'
                      ? 'overdue'
                      : c.status === 'due_soon'
                        ? 'due-soon'
                        : 'neutral'
                  }
                  tone={c.status === 'overdue' ? 'clay' : 'gold'}
                  onPress={() => router.push(`/customers/${c.id}`)}
                />
              ))}

              {/* Bulk Remind Action — Figma 28:161 */}
              {(dashboard?.overdueCount ?? 0) > 0 && (
                <View style={styles.bulkActionWrap}>
                  <Pressable
                    onPress={() => router.push('/reminders')}
                    style={styles.bulkRemindBtn}
                  >
                    <Send size={16} color={colors.bgBrand} />
                    <Text style={styles.bulkRemindText}>
                      Send reminders to {dashboard?.overdueCount} overdue
                    </Text>
                  </Pressable>
                </View>
              )}
            </>
          )}
        </View>

        {/* Pending Order — Figma 28:169 */}
        {pendingOrders[0] && (
          <View style={styles.attentionCard}>
            <View style={styles.attentionHead}>
              <Text style={styles.attentionTitle}>Pending order</Text>
              <Pressable onPress={() => router.push('/(tabs)/orders')}>
                <Text style={styles.seeAll}>See all</Text>
              </Pressable>
            </View>

            <View style={styles.orderRow}>
              <View style={styles.orderIcon}>
                <ShoppingBag size={18} color={colors.textWarning} />
              </View>
              <View style={styles.orderMain}>
                <Text style={styles.orderTitle}>
                  {pendingOrders[0].customer.name}
                </Text>
                <Text style={styles.orderSub} numberOfLines={1}>
                  {pendingOrders[0].lines
                    .map((l) => `${l.quantity}× ${l.name}`)
                    .join(', ')}
                </Text>
              </View>
              <Text style={styles.orderAmt}>
                {formatMoney(pendingOrders[0].totalPesewas)}
              </Text>
            </View>

            <View style={styles.orderActions}>
              <Pressable
                style={styles.orderDeclineBtn}
                disabled={declineOrder.isPending}
                onPress={async () => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  await declineOrder.mutateAsync({
                    orderId: pendingOrders[0].id,
                  });
                  void refetchOrders();
                }}
              >
                <X size={15} color={colors.textDanger} />
                <Text style={styles.orderDeclineText}>Decline</Text>
              </Pressable>

              <Pressable
                style={styles.orderAcceptBtn}
                disabled={acceptOrder.isPending}
                onPress={async () => {
                  void Haptics.notificationAsync(
                    Haptics.NotificationFeedbackType.Success,
                  );
                  await acceptOrder.mutateAsync(pendingOrders[0].id);
                  void refetchOrders();
                  void refetchDash();
                }}
              >
                <Check size={15} color="#F6F0E4" />
                <Text style={styles.orderAcceptText}>Accept</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* Recent Activity — Figma 28:204 */}
        {(dashboard?.recentEntries?.length ?? 0) > 0 && (
          <View style={styles.attentionCard}>
            <View style={styles.attentionHead}>
              <Text style={styles.attentionTitle}>Recent activity</Text>
              <Pressable onPress={() => router.push('/(tabs)/two')}>
                <Text style={styles.seeAll}>See all</Text>
              </Pressable>
            </View>

            {(dashboard?.recentEntries ?? []).map((entry) => {
              const isCredit = entry.type === 'CREDIT';
              const isReversal = entry.type === 'REVERSAL';
              return (
                <Pressable
                  key={entry.id}
                  onPress={() => router.push(`/customers/${entry.customerId}`)}
                  style={styles.activityRow}
                >
                  <View
                    style={[
                      styles.activityIcon,
                      {
                        backgroundColor: isReversal
                          ? colors.bgSubtle
                          : isCredit
                            ? colors.bgAccentSubtle
                            : colors.bgBrandSubtle,
                      },
                    ]}
                  >
                    {isReversal ? (
                      <RotateCcw size={16} color={colors.textSecondary} />
                    ) : isCredit ? (
                      <ArrowUpRight size={17} color={colors.textWarning} />
                    ) : (
                      <ArrowDownLeft size={17} color={colors.bgBrand} />
                    )}
                  </View>
                  <View style={styles.activityMain}>
                    <Text style={styles.activityTitle} numberOfLines={1}>
                      {entry.customerName}
                    </Text>
                    <Text style={styles.activitySub} numberOfLines={1}>
                      {isCredit
                        ? entry.note || 'Took goods on credit'
                        : isReversal
                          ? 'Undone entry'
                          : entry.type === 'PAYMENT_MOMO'
                            ? 'Paid by MoMo'
                            : 'Paid cash'}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.activityAmt,
                      !isCredit && !isReversal && { color: colors.bgBrand },
                    ]}
                  >
                    {entry.amount >= 0 ? '+' : '-'}{' '}
                    {formatMoney(Math.abs(entry.amount))}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </ScrollView>

      <ActionSheet
        visible={accountSheetOpen}
        title={me.shop?.name ?? 'My Shop'}
        description={
          isOffline
            ? `Offline · ${queuedCount} queued`
            : queuedCount > 0
              ? `${queuedCount} pending sync`
              : 'All records synced'
        }
        onClose={() => setAccountSheetOpen(false)}
      >
        <View style={styles.sheetActions}>
          <Pressable
            style={styles.sheetRow}
            onPress={async () => {
              setAccountSheetOpen(false);
              await syncOutbox.mutateAsync();
              await refetchDash();
            }}
          >
            <RefreshCw size={18} color={colors.bgBrand} />
            <Text style={styles.sheetRowText}>Sync book now</Text>
          </Pressable>

          <Pressable
            style={[styles.sheetRow, styles.sheetRowDanger]}
            onPress={async () => {
              setAccountSheetOpen(false);
              await logout.mutateAsync();
              router.replace('/auth/welcome');
            }}
          >
            <LogOut size={18} color={colors.textDanger} />
            <Text style={[styles.sheetRowText, styles.sheetRowDangerText]}>
              Sign out
            </Text>
          </Pressable>
        </View>
      </ActionSheet>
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
    fontFamily: 'Manrope_600SemiBold',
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
    gap: 12,
    minHeight: 48,
  },
  appBarTitles: {
    flex: 1,
  },
  greeting: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
  shopName: {
    fontSize: 18,
    lineHeight: 24,
    fontFamily: 'Manrope_600SemiBold',
    letterSpacing: -0.1,
    color: colors.textPrimary,
  },
  appBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  notifBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifDot: {
    position: 'absolute',
    top: 10,
    right: 11,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.bgAccent,
  },
  avatarBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: colors.bgAccentSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: 'Manrope_700Bold',
    color: colors.textWarning,
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.bgAccentSubtle,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  offlineBannerText: {
    fontSize: 13,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textWarning,
    flex: 1,
  },
  sheetActions: {
    gap: 10,
  },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 50,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  sheetRowDanger: {
    backgroundColor: colors.bgDangerSubtle,
    borderColor: 'transparent',
  },
  sheetRowText: {
    fontSize: 15,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  sheetRowDangerText: {
    color: colors.textDanger,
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
    fontFamily: 'Manrope_600SemiBold',
    color: '#F6F0E4',
  },
  balanceAmount: {
    fontSize: 34,
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: -0.7,
    color: colors.bgAccent,
  },
  balanceMeta: {
    fontSize: 13,
    fontFamily: 'Manrope_500Medium',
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
    fontFamily: 'Manrope_700Bold',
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
    fontFamily: 'Manrope_700Bold',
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
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textSecondary,
  },
  statValue: {
    fontSize: 18,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
    marginTop: 2,
  },
  statSub: {
    fontSize: 12,
    fontFamily: 'Manrope_400Regular',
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
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  seeAll: {
    fontSize: 14,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  emptyText: {
    padding: 20,
    fontFamily: 'Manrope_400Regular',
    textAlign: 'center',
    fontSize: 14,
    color: colors.textSecondary,
  },
  bulkActionWrap: {
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  bulkRemindBtn: {
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrandSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  bulkRemindText: {
    fontSize: 14,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  orderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  orderIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.bgAccentSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderMain: { flex: 1, gap: 2 },
  orderTitle: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  orderSub: {
    fontSize: 13,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  orderAmt: {
    fontSize: 15,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  orderActions: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  orderDeclineBtn: {
    flex: 1,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.bgDangerSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  orderDeclineText: {
    fontSize: 14,
    fontFamily: 'Manrope_700Bold',
    color: colors.textDanger,
  },
  orderAcceptBtn: {
    flex: 1,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  orderAcceptText: {
    fontSize: 14,
    fontFamily: 'Manrope_700Bold',
    color: '#F6F0E4',
  },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
  },
  activityIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityMain: { flex: 1, gap: 2 },
  activityTitle: {
    fontSize: 14.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  activitySub: {
    fontSize: 13,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  activityAmt: {
    fontSize: 14.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
});
