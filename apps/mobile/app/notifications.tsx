import { useRouter } from 'expo-router';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  CheckCheck,
  ChevronRight,
  ShoppingBag,
  Smartphone,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Toast } from '@/src/components';
import { useMobileMe } from '@/src/hooks/useMobileAuth';
import {
  type MobileNotificationItem,
  useMarkNotificationsRead,
  useMobileNotifications,
} from '@/src/hooks/useMobileShop';
import { hapticSelect, hapticSuccess } from '@/src/lib/haptics';
import { colors, radii, spacing } from '@/src/theme/tokens';

type FilterTab = 'all' | 'unread' | 'NEW_ORDER' | 'MOMO_PAYMENT' | 'FAILED_SMS';

const FILTERS: Array<{ key: FilterTab; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'NEW_ORDER', label: 'Orders' },
  { key: 'MOMO_PAYMENT', label: 'Payments' },
  { key: 'FAILED_SMS', label: 'SMS' },
];

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - Date.parse(iso);
  if (Number.isNaN(diffMs) || diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString('en-GH', {
    day: 'numeric',
    month: 'short',
  });
}

export default function NotificationsScreen() {
  const router = useRouter();
  const { data: me } = useMobileMe();
  const [filter, setFilter] = useState<FilterTab>('all');
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    tone: 'ok' | 'error';
  }>({ visible: false, message: '', tone: 'ok' });

  const { data, isLoading, isRefetching, refetch } = useMobileNotifications(
    Boolean(me?.shop),
  );
  const markRead = useMarkNotificationsRead();

  const notifications = data?.notifications ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  const filtered = useMemo(() => {
    if (filter === 'all') return notifications;
    if (filter === 'unread') return notifications.filter((n) => !n.read);
    return notifications.filter((n) => n.type === filter);
  }, [notifications, filter]);

  async function handleMarkAllRead() {
    if (unreadCount === 0 || markRead.isPending) return;
    hapticSelect();
    try {
      await markRead.mutateAsync({ all: true });
      hapticSuccess();
      setToast({
        visible: true,
        message: 'All notifications marked as read.',
        tone: 'ok',
      });
    } catch {
      setToast({
        visible: true,
        message: 'Could not update notifications right now.',
        tone: 'error',
      });
    }
  }

  function handleOpenNotification(item: MobileNotificationItem) {
    hapticSelect();
    if (!item.read) {
      markRead.mutate({ ids: [item.id] });
    }
    if (item.type === 'NEW_ORDER') {
      router.push(`/orders/${item.targetId}`);
      return;
    }
    if (item.type === 'MOMO_PAYMENT' && item.customerId) {
      router.push(`/customers/${item.customerId}`);
      return;
    }
    if (item.type === 'FAILED_SMS') {
      router.push('/reminders');
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.topRow}>
          <Pressable
            onPress={() => {
              hapticSelect();
              router.back();
            }}
            style={styles.backBtn}
            accessibilityLabel="Back"
          >
            <ArrowLeft size={20} color={colors.textPrimary} />
          </Pressable>
          <View style={styles.headerTitles}>
            <Text style={styles.title}>Notifications</Text>
            {unreadCount > 0 && (
              <Text style={styles.unreadSub}>
                {unreadCount} unread
              </Text>
            )}
          </View>
          {unreadCount > 0 ? (
            <Pressable
              onPress={() => void handleMarkAllRead()}
              disabled={markRead.isPending}
              style={styles.markAllBtn}
            >
              <CheckCheck size={16} color={colors.bgBrand} />
              <Text style={styles.markAllText}>Mark read</Text>
            </Pressable>
          ) : (
            <View style={styles.spacer} />
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          {FILTERS.map((f) => {
            const active = filter === f.key;
            return (
              <Pressable
                key={f.key}
                onPress={() => {
                  hapticSelect();
                  setFilter(f.key);
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.bgBrand} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={
            filtered.length === 0 ? styles.emptyContainer : styles.listContent
          }
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => void refetch()}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <View style={styles.emptyIconWrap}>
                <Bell size={24} color={colors.bgBrand} />
              </View>
              <Text style={styles.emptyTitle}>You&apos;re all caught up</Text>
              <Text style={styles.emptyBody}>
                {filter === 'unread'
                  ? 'No unread notifications right now.'
                  : 'New credit orders, MoMo payments, and SMS delivery alerts will appear here.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const iconBg =
              item.type === 'NEW_ORDER'
                ? '#FFF3DB'
                : item.type === 'MOMO_PAYMENT'
                  ? '#E6F3EC'
                  : '#FCECE8';

            return (
              <Pressable
                onPress={() => handleOpenNotification(item)}
                style={[styles.card, !item.read && styles.cardUnread]}
              >
                <View style={[styles.iconBox, { backgroundColor: iconBg }]}>
                  {item.type === 'NEW_ORDER' ? (
                    <ShoppingBag size={20} color="#A6650A" />
                  ) : item.type === 'MOMO_PAYMENT' ? (
                    <Smartphone size={20} color={colors.bgBrand} />
                  ) : (
                    <AlertTriangle size={20} color={colors.textDanger} />
                  )}
                </View>

                <View style={styles.cardBody}>
                  <View style={styles.cardTitleRow}>
                    <Text
                      style={[
                        styles.cardTitle,
                        !item.read && styles.cardTitleUnread,
                      ]}
                      numberOfLines={1}
                    >
                      {item.title}
                    </Text>
                    {!item.read && <View style={styles.unreadDot} />}
                  </View>
                  <Text style={styles.cardText} numberOfLines={2}>
                    {item.body}
                  </Text>
                  <Text style={styles.cardTime}>
                    {formatRelativeTime(item.createdAt)}
                  </Text>
                </View>

                <ChevronRight size={18} color={colors.textSecondary} />
              </Pressable>
            );
          }}
        />
      )}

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
  safe: {
    flex: 1,
    backgroundColor: colors.bgCanvas,
  },
  header: {
    paddingHorizontal: spacing.md,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitles: {
    flex: 1,
  },
  title: {
    fontSize: 22,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
  },
  unreadSub: {
    fontSize: 12.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.bgBrand,
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EAF3EE',
  },
  markAllText: {
    fontSize: 13,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  spacer: {
    width: 40,
  },
  chipsRow: {
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  chipActive: {
    backgroundColor: colors.bgBrand,
    borderColor: colors.bgBrand,
  },
  chipText: {
    fontSize: 13.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  chipTextActive: {
    color: '#F6F0E4',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    padding: spacing.md,
    gap: 10,
    paddingBottom: 32,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: colors.bgSurface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    paddingVertical: 28,
    paddingHorizontal: 20,
    gap: 10,
  },
  emptyIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.bgBrandSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontSize: 17,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radii.lg,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  cardUnread: {
    backgroundColor: colors.white,
    borderColor: '#C9DFD2',
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardBody: {
    flex: 1,
    gap: 3,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  cardTitleUnread: {
    fontFamily: 'Manrope_700Bold',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.bgBrand,
  },
  cardText: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  cardTime: {
    fontSize: 12,
    fontFamily: 'Manrope_500Medium',
    color: '#8E887A',
    marginTop: 2,
  },
});
