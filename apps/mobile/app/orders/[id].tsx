import { formatMoney } from '@ka-book/shared';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Phone,
  X,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionSheet, StatusBadge, Toast } from '@/src/components';
import {
  useAcceptOrder,
  useDeclineOrder,
  useMobileOrderDetail,
} from '@/src/hooks/useMobileShop';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

const QUICK_DECLINE_REASONS = [
  'Out of stock today',
  'Please clear old balance first',
  'Come to the shop to discuss',
];

export default function OrderDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderId = id ?? '';

  const { data, isLoading } = useMobileOrderDetail(orderId);
  const acceptOrder = useAcceptOrder();
  const declineOrder = useDeclineOrder();

  const [declineOpen, setDeclineOpen] = useState(false);
  const [declineReason, setDeclineReason] = useState('');
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    tone: 'ok' | 'error';
  }>({ visible: false, message: '', tone: 'ok' });

  if (isLoading || !data) {
    return (
      <SafeAreaView style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.bgBrand} />
      </SafeAreaView>
    );
  }

  const { order, customerBalancePesewas, customerCreditLeftPesewas } = data;
  const isNew = order.status === 'NEW';
  const projectedBalance = customerBalancePesewas + order.totalPesewas;
  const exceedsLimit =
    customerCreditLeftPesewas !== null &&
    order.totalPesewas > customerCreditLeftPesewas;

  async function handleAccept() {
    try {
      await acceptOrder.mutateAsync(order.id);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setToast({
        visible: true,
        message: `Order accepted and ${formatMoney(order.totalPesewas)} added to ${order.customer.name}\u2019s book.`,
        tone: 'ok',
      });
      setTimeout(() => router.back(), 900);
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

  async function handleDecline() {
    try {
      await declineOrder.mutateAsync({
        orderId: order.id,
        reason: declineReason,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setDeclineOpen(false);
      setToast({
        visible: true,
        message: 'Order declined and customer notified.',
        tone: 'ok',
      });
      setTimeout(() => router.back(), 900);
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
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} style={styles.backRow}>
          <ArrowLeft size={20} color={colors.bgBrand} />
          <Text style={styles.backText}>Orders</Text>
        </Pressable>

        <StatusBadge
          label={
            order.status === 'NEW'
              ? 'New'
              : order.status === 'ACCEPTED'
                ? 'Accepted'
                : 'Declined'
          }
          variant={
            order.status === 'NEW'
              ? 'due-soon'
              : order.status === 'ACCEPTED'
                ? 'paid'
                : 'overdue'
          }
        />
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {/* Customer Summary */}
        <View style={styles.card}>
          <View style={styles.custHead}>
            <View style={styles.custInfo}>
              <Text style={styles.custName}>{order.customer.name}</Text>
              <Text style={styles.custPhone}>{order.customer.phone}</Text>
            </View>
            <Pressable
              onPress={() => void Linking.openURL(`tel:${order.customer.phone}`)}
              style={styles.callBtn}
              accessibilityLabel="Call customer"
            >
              <Phone size={18} color={colors.bgBrand} />
            </Pressable>
          </View>

          <View style={styles.creditCheckGrid}>
            <View style={styles.creditBox}>
              <Text style={styles.creditLabel}>Currently owes</Text>
              <Text style={styles.creditVal}>
                {formatMoney(customerBalancePesewas)}
              </Text>
            </View>
            <View style={styles.creditBox}>
              <Text style={styles.creditLabel}>After this order</Text>
              <Text style={styles.creditVal}>
                {formatMoney(projectedBalance)}
              </Text>
            </View>
          </View>

          {customerCreditLeftPesewas !== null && (
            <View
              style={[
                styles.limitBanner,
                exceedsLimit && styles.limitBannerWarn,
              ]}
            >
              <AlertCircle
                size={16}
                color={exceedsLimit ? colors.textDanger : colors.bgBrand}
              />
              <Text
                style={[
                  styles.limitBannerText,
                  exceedsLimit && { color: colors.textDanger },
                ]}
              >
                {exceedsLimit
                  ? `Exceeds remaining credit limit (${formatMoney(customerCreditLeftPesewas)} left).`
                  : `${formatMoney(customerCreditLeftPesewas)} credit limit remaining.`}
              </Text>
            </View>
          )}
        </View>

        {/* Order Items — Figma 67:2535 */}
        <View style={styles.card}>
          <Text style={styles.sectionOverline}>ITEMS REQUESTED</Text>
          {order.lines.map((line, idx) => (
            <View key={`${line.productId}-${idx}`} style={styles.lineRow}>
              <View style={styles.lineLeft}>
                <Text style={styles.lineName}>
                  {line.quantity}× {line.name}
                </Text>
                <Text style={styles.lineUnit}>
                  {formatMoney(line.pricePesewas)} each
                </Text>
              </View>
              <Text style={styles.lineTotal}>
                {formatMoney(line.lineTotalPesewas)}
              </Text>
            </View>
          ))}
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Order total</Text>
            <Text style={styles.totalAmt}>
              {formatMoney(order.totalPesewas)}
            </Text>
          </View>
        </View>

        {order.declineReason ? (
          <View style={styles.declineNoteBox}>
            <Text style={styles.declineNoteText}>
              Declined reason: {order.declineReason}
            </Text>
          </View>
        ) : null}
      </ScrollView>

      {/* Bottom Sticky Accept / Say No Bar */}
      {isNew && (
        <View style={styles.bottomBar}>
          <Pressable
            onPress={() => {
              setDeclineReason('');
              setDeclineOpen(true);
            }}
            style={styles.declineBtn}
          >
            <X size={18} color={colors.textDanger} />
            <Text style={styles.declineBtnText}>Say no</Text>
          </Pressable>

          <Pressable
            onPress={() => void handleAccept()}
            disabled={acceptOrder.isPending}
            style={[
              styles.acceptBtn,
              acceptOrder.isPending && { opacity: 0.6 },
            ]}
          >
            {acceptOrder.isPending ? (
              <ActivityIndicator color="#F6F0E4" />
            ) : (
              <>
                <Check size={18} color="#F6F0E4" />
                <Text style={styles.acceptBtnText}>Accept credit</Text>
              </>
            )}
          </Pressable>
        </View>
      )}

      {/* Say No Sheet — Figma 67:2617 */}
      <ActionSheet
        visible={declineOpen}
        title="Say no to this order?"
        description={`Pick a quick reason or type a short note for ${order.customer.name}.`}
        onClose={() => setDeclineOpen(false)}
      >
        <View style={styles.sheetForm}>
          <View style={styles.quickReasons}>
            {QUICK_DECLINE_REASONS.map((r) => {
              const active = declineReason === r;
              return (
                <Pressable
                  key={r}
                  onPress={() => setDeclineReason(r)}
                  style={[
                    styles.reasonChip,
                    active && styles.reasonChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.reasonChipText,
                      active && styles.reasonChipTextActive,
                    ]}
                  >
                    {r}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            style={styles.sheetInput}
            value={declineReason}
            onChangeText={setDeclineReason}
            placeholder="Optional note to customer..."
            placeholderTextColor="#9CA39B"
          />

          <Pressable
            style={[
              styles.confirmDeclineBtn,
              declineOrder.isPending && { opacity: 0.6 },
            ]}
            disabled={declineOrder.isPending}
            onPress={() => void handleDecline()}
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
  loadingWrap: {
    flex: 1,
    backgroundColor: colors.bgCanvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backText: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  body: {
    paddingHorizontal: spacing.md,
    paddingBottom: 110,
    gap: 16,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    padding: 16,
    gap: 12,
  },
  custHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  custInfo: { flex: 1, gap: 2 },
  custName: {
    fontSize: 18,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
  },
  custPhone: {
    fontSize: 13.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  callBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.bgBrandSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  creditCheckGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  creditBox: {
    flex: 1,
    backgroundColor: colors.bgSurface,
    borderRadius: 12,
    padding: 12,
    gap: 2,
  },
  creditLabel: {
    fontSize: 12.5,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
  creditVal: {
    fontSize: 16,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  limitBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.bgBrandSubtle,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  limitBannerWarn: {
    backgroundColor: colors.bgDangerSubtle,
  },
  limitBannerText: {
    flex: 1,
    fontSize: 13,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.bgBrand,
  },
  sectionOverline: {
    fontSize: 11.5,
    fontFamily: 'Manrope_700Bold',
    letterSpacing: 0.7,
    color: colors.textSecondary,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
  },
  lineLeft: { flex: 1, gap: 2 },
  lineName: {
    fontSize: 15,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  lineUnit: {
    fontSize: 12.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  lineTotal: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 4,
  },
  totalLabel: {
    fontSize: 15.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  totalAmt: {
    fontSize: 18,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  declineNoteBox: {
    backgroundColor: colors.bgDangerSubtle,
    borderRadius: 12,
    padding: 14,
  },
  declineNoteText: {
    fontSize: 13.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textDanger,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: spacing.md,
    paddingTop: 12,
    paddingBottom: 24,
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.borderDefault,
  },
  declineBtn: {
    flex: 1,
    height: 50,
    borderRadius: radii.md,
    backgroundColor: colors.bgDangerSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  declineBtnText: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: colors.textDanger,
  },
  acceptBtn: {
    flex: 1.4,
    height: 50,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  acceptBtnText: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: '#F6F0E4',
  },
  sheetForm: { gap: 12 },
  quickReasons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  reasonChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.bgSubtle,
  },
  reasonChipActive: {
    backgroundColor: colors.bgBrand,
  },
  reasonChipText: {
    fontSize: 13,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  reasonChipTextActive: {
    color: '#F6F0E4',
  },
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
