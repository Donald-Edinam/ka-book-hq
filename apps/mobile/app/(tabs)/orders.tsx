import { formatMoney } from '@ka-book/shared';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { Check, ShoppingBag, X } from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionSheet, StatusBadge, Toast } from '@/src/components';
import { useMobileMe } from '@/src/hooks/useMobileAuth';
import {
  type MobileOrderItem,
  useAcceptOrder,
  useDeclineOrder,
  useMobileOrders,
} from '@/src/hooks/useMobileShop';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

type FilterKey = 'new' | 'accepted' | 'declined' | 'all';

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'new', label: 'New' },
  { key: 'accepted', label: 'Accepted' },
  { key: 'declined', label: 'Declined' },
  { key: 'all', label: 'All' },
];

export default function OrdersTabScreen() {
  const router = useRouter();
  const { data: me } = useMobileMe();
  const [filter, setFilter] = useState<FilterKey>('new');
  const [decliningOrder, setDecliningOrder] = useState<MobileOrderItem | null>(
    null,
  );
  const [declineReason, setDeclineReason] = useState('');
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    tone: 'ok' | 'error';
  }>({ visible: false, message: '', tone: 'ok' });

  const {
    data: orders = [],
    isLoading,
    refetch,
    isRefetching,
  } = useMobileOrders(
    Boolean(me?.shop),
    filter === 'all' ? undefined : filter,
  );

  const acceptOrder = useAcceptOrder();
  const declineOrder = useDeclineOrder();

  async function handleAccept(order: MobileOrderItem) {
    try {
      await acceptOrder.mutateAsync(order.id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setToast({
        visible: true,
        message: `Accepted ${order.customer.name}\u2019s order and added ${formatMoney(order.totalPesewas)} to their book.`,
        tone: 'ok',
      });
    } catch (err) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setToast({
        visible: true,
        message:
          err instanceof MobileApiError
            ? err.message
            : 'Could not accept order.',
        tone: 'error',
      });
    }
  }

  async function handleConfirmDecline() {
    if (!decliningOrder) return;
    try {
      await declineOrder.mutateAsync({
        orderId: decliningOrder.id,
        reason: declineReason,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setDecliningOrder(null);
      setDeclineReason('');
      setToast({
        visible: true,
        message: 'Order declined and customer notified by SMS.',
        tone: 'ok',
      });
    } catch (err) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setToast({
        visible: true,
        message:
          err instanceof MobileApiError
            ? err.message
            : 'Could not decline order.',
        tone: 'error',
      });
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Credit orders</Text>
        <Text style={styles.subtitle}>
          Approve or decline requests placed from your customer portal.
        </Text>
      </View>

      {/* Filter Pills */}
      <View style={styles.filterRow}>
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <Pressable
              key={f.key}
              onPress={() => setFilter(f.key)}
              style={[styles.filterChip, active && styles.filterChipActive]}
            >
              <Text
                style={[
                  styles.filterText,
                  active && styles.filterTextActive,
                ]}
              >
                {f.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.bgBrand} />
        </View>
      ) : (
        <FlatList
          data={orders}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => void refetch()}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <ShoppingBag size={28} color={colors.textTertiary} />
              <Text style={styles.emptyTitle}>No {filter === 'all' ? '' : `${filter} `}orders</Text>
              <Text style={styles.emptySub}>
                When customers order on credit from their portal link, requests
                appear here.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const isNew = item.status === 'NEW';
            return (
              <Pressable
                onPress={() => router.push(`/orders/${item.id}`)}
                style={styles.orderCard}
              >
                <View style={styles.cardTop}>
                  <View style={styles.cardCust}>
                    <Text style={styles.custName}>{item.customer.name}</Text>
                    <Text style={styles.custDate}>
                      {new Date(item.createdAt).toLocaleString('en-GH', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>
                  <StatusBadge
                    label={
                      item.status === 'NEW'
                        ? 'New'
                        : item.status === 'ACCEPTED'
                          ? 'Accepted'
                          : 'Declined'
                    }
                    variant={
                      item.status === 'NEW'
                        ? 'due-soon'
                        : item.status === 'ACCEPTED'
                          ? 'paid'
                          : 'overdue'
                    }
                  />
                </View>

                {/* Lines */}
                <View style={styles.linesBox}>
                  {item.lines.map((line, idx) => (
                    <View key={`${line.productId}-${idx}`} style={styles.lineRow}>
                      <Text style={styles.lineName}>
                        {line.quantity}× {line.name}
                      </Text>
                      <Text style={styles.linePrice}>
                        {formatMoney(line.lineTotalPesewas)}
                      </Text>
                    </View>
                  ))}
                  <View style={styles.totalRow}>
                    <Text style={styles.totalLabel}>Total</Text>
                    <Text style={styles.totalVal}>
                      {formatMoney(item.totalPesewas)}
                    </Text>
                  </View>
                </View>

                {item.declineReason ? (
                  <Text style={styles.declineNote}>
                    Reason: {item.declineReason}
                  </Text>
                ) : null}

                {isNew && (
                  <View style={styles.actionsRow}>
                    <Pressable
                      onPress={() => {
                        setDeclineReason('');
                        setDecliningOrder(item);
                      }}
                      style={styles.declineBtn}
                    >
                      <X size={16} color={colors.textDanger} />
                      <Text style={styles.declineBtnText}>Decline</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => void handleAccept(item)}
                      disabled={acceptOrder.isPending}
                      style={[
                        styles.acceptBtn,
                        acceptOrder.isPending && { opacity: 0.6 },
                      ]}
                    >
                      <Check size={16} color="#F6F0E4" />
                      <Text style={styles.acceptBtnText}>Accept credit</Text>
                    </Pressable>
                  </View>
                )}
              </Pressable>
            );
          }}
        />
      )}

      <ActionSheet
        visible={Boolean(decliningOrder)}
        title="Decline this order?"
        description={
          decliningOrder
            ? `Let ${decliningOrder.customer.name} know why (optional).`
            : undefined
        }
        onClose={() => setDecliningOrder(null)}
      >
        <View style={styles.sheetForm}>
          <TextInput
            style={styles.sheetInput}
            value={declineReason}
            onChangeText={setDeclineReason}
            placeholder="e.g. Out of stock today, or please clear old balance"
            placeholderTextColor="#9CA39B"
          />
          <Pressable
            style={[
              styles.confirmDeclineBtn,
              declineOrder.isPending && { opacity: 0.6 },
            ]}
            disabled={declineOrder.isPending}
            onPress={() => void handleConfirmDecline()}
          >
            {declineOrder.isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.confirmDeclineText}>Decline order</Text>
            )}
          </Pressable>
        </View>
      </ActionSheet>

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
  header: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    gap: 4,
  },
  title: {
    fontSize: 24,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  filterChipActive: {
    backgroundColor: colors.bgBrand,
    borderColor: colors.bgBrand,
  },
  filterText: {
    fontSize: 13.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  filterTextActive: {
    color: '#F6F0E4',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: 32,
    gap: 14,
  },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  emptySub: {
    fontSize: 13.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  orderCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    padding: 16,
    gap: 12,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardCust: { flex: 1, gap: 2 },
  custName: {
    fontSize: 16,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  custDate: {
    fontSize: 12.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  linesBox: {
    backgroundColor: colors.bgSurface,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  lineRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  lineName: {
    fontSize: 14,
    fontFamily: 'Manrope_500Medium',
    color: colors.textPrimary,
    flex: 1,
  },
  linePrice: {
    fontSize: 14,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.borderDefault,
    paddingTop: 8,
    marginTop: 4,
  },
  totalLabel: {
    fontSize: 14.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  totalVal: {
    fontSize: 16,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  declineNote: {
    fontSize: 13,
    fontFamily: 'Manrope_500Medium',
    color: colors.textDanger,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  declineBtn: {
    flex: 1,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.bgDangerSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  declineBtnText: {
    fontSize: 14,
    fontFamily: 'Manrope_700Bold',
    color: colors.textDanger,
  },
  acceptBtn: {
    flex: 1.4,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  acceptBtnText: {
    fontSize: 14,
    fontFamily: 'Manrope_700Bold',
    color: '#F6F0E4',
  },
  sheetForm: { gap: 12 },
  sheetInput: {
    height: 50,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    fontSize: 15,
    fontFamily: 'Manrope_400Regular',
    color: colors.textPrimary,
  },
  confirmDeclineBtn: {
    height: 50,
    borderRadius: radii.md,
    backgroundColor: colors.textDanger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDeclineText: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: '#FFFFFF',
  },
});
