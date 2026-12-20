import { formatMoney } from '@ka-book/shared';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  MessageCircle,
  Phone,
  RotateCcw,
  Send,
  Share2,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionSheet, StatusBadge, Toast } from '@/src/components';
import {
  type MobileLedgerEntry,
  useMobileCustomerDetail,
  useMobileCustomerEntries,
  usePortalLink,
  useReverseLedgerEntry,
  useSendCustomerReminder,
} from '@/src/hooks/useMobileShop';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return 'CU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function CustomerDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const customerId = id ?? '';

  const { data: customer, isLoading } = useMobileCustomerDetail(customerId);
  const { data: entries } = useMobileCustomerEntries(customerId);
  const sendReminder = useSendCustomerReminder();
  const portalLink = usePortalLink();
  const reverseEntry = useReverseLedgerEntry();

  const [selectedEntry, setSelectedEntry] = useState<MobileLedgerEntry | null>(
    null,
  );
  const [reverseReason, setReverseReason] = useState('');

  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    tone: 'ok' | 'error';
  }>({ visible: false, message: '', tone: 'ok' });

  async function handleConfirmReverse() {
    if (!selectedEntry || !customer) return;
    try {
      await reverseEntry.mutateAsync({
        entryId: selectedEntry.id,
        customerId: customer.id,
        reason: reverseReason,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSelectedEntry(null);
      setReverseReason('');
      setToast({
        visible: true,
        message: 'Entry undone and balance updated.',
        tone: 'ok',
      });
    } catch (err) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setToast({
        visible: true,
        message:
          err instanceof MobileApiError
            ? err.message
            : 'Could not undo this entry.',
        tone: 'error',
      });
    }
  }

  async function handleSharePortal(via: 'whatsapp' | 'share') {
    if (!customer) return;
    try {
      const url = await portalLink.mutateAsync(customer.id);
      const message = `Hello ${customer.name}, check your Ka Book balance (${formatMoney(customer.balancePesewas)}) or pay by MoMo here: ${url}`;

      if (via === 'whatsapp') {
        const digits = customer.phone.replace(/[^\d]/g, '');
        const intl = digits.startsWith('0') ? `233${digits.slice(1)}` : digits;
        await Linking.openURL(
          `https://wa.me/${intl}?text=${encodeURIComponent(message)}`,
        );
      } else {
        await Share.share({ message });
      }
    } catch (err) {
      setToast({
        visible: true,
        message:
          err instanceof MobileApiError
            ? err.message
            : 'Could not open customer portal link.',
        tone: 'error',
      });
    }
  }

  async function handleSendSms() {
    if (!customer) return;
    try {
      await sendReminder.mutateAsync(customer.id);
      setToast({
        visible: true,
        message: `SMS reminder queued for ${customer.name}.`,
        tone: 'ok',
      });
    } catch (err) {
      setToast({
        visible: true,
        message:
          err instanceof MobileApiError
            ? err.message
            : 'Could not send SMS reminder.',
        tone: 'error',
      });
    }
  }

  if (isLoading || !customer) {
    return (
      <SafeAreaView style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={colors.bgBrand} />
      </SafeAreaView>
    );
  }

  const isOverdue = customer.status === 'overdue';
  const creditLimit = customer.creditLimit ?? 0;
  const usedPct =
    creditLimit > 0
      ? Math.min(100, Math.round((customer.balancePesewas / creditLimit) * 100))
      : 0;

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top Bar — Figma 32:1021 */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backRow}
          accessibilityLabel="Back to Customers"
        >
          <ArrowLeft size={20} color={colors.bgBrand} />
          <Text style={styles.backText}>Customers</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Profile Header — Figma 32:1032 */}
        <View style={styles.profileHead}>
          <View
            style={[
              styles.avatar,
              { backgroundColor: isOverdue ? '#FBEAE8' : '#EAF3EE' },
            ]}
          >
            <Text
              style={[
                styles.avatarText,
                { color: isOverdue ? colors.textDanger : colors.bgBrand },
              ]}
            >
              {getInitials(customer.name)}
            </Text>
          </View>
          <Text style={styles.name}>{customer.name}</Text>
          <Text style={styles.phone}>{customer.phone}</Text>
        </View>

        {/* Balance Card — Figma 32:1038 */}
        <View
          style={[
            styles.balanceCard,
            { backgroundColor: isOverdue ? '#FBEAE8' : '#EAF3EE' },
          ]}
        >
          <Text style={styles.balanceLabel}>Balance owed</Text>
          <Text
            style={[
              styles.balanceAmount,
              { color: isOverdue ? colors.textDanger : colors.bgBrand },
            ]}
          >
            {formatMoney(customer.balancePesewas)}
          </Text>

          <StatusBadge
            label={
              isOverdue
                ? 'Overdue'
                : customer.status === 'due_soon'
                  ? 'Due soon'
                  : customer.status === 'settled'
                    ? 'Settled'
                    : 'Current'
            }
            variant={
              isOverdue
                ? 'overdue'
                : customer.status === 'due_soon'
                  ? 'due-soon'
                  : 'paid'
            }
          />

          {creditLimit > 0 && (
            <View style={styles.limitWrap}>
              <View style={styles.limitTrack}>
                <View
                  style={[
                    styles.limitFill,
                    {
                      width: `${usedPct}%`,
                      backgroundColor: isOverdue
                        ? colors.textDanger
                        : colors.bgBrand,
                    },
                  ]}
                />
              </View>
              <View style={styles.limitLabels}>
                <Text style={styles.limitText}>
                  {usedPct}% of {formatMoney(creditLimit)} limit
                </Text>
                {customer.oldestUnpaidDays ? (
                  <Text
                    style={[
                      styles.limitText,
                      isOverdue && { color: colors.textDanger },
                    ]}
                  >
                    Oldest debt: {customer.oldestUnpaidDays} days
                  </Text>
                ) : null}
              </View>
            </View>
          )}
        </View>

        {/* 4 Quick Actions — Figma 32:1053 */}
        <View style={styles.actionsRow}>
          <Pressable
            style={styles.actionCircleItem}
            onPress={() => void handleSharePortal('whatsapp')}
          >
            <View style={styles.circle}>
              <MessageCircle size={20} color={colors.textPrimary} />
            </View>
            <Text style={styles.actionLabel}>WhatsApp</Text>
          </Pressable>

          <Pressable
            style={styles.actionCircleItem}
            onPress={() => void handleSendSms()}
          >
            <View style={styles.circle}>
              <Send size={20} color={colors.textPrimary} />
            </View>
            <Text style={styles.actionLabel}>SMS</Text>
          </Pressable>

          <Pressable
            style={styles.actionCircleItem}
            onPress={() => void Linking.openURL(`tel:${customer.phone}`)}
          >
            <View style={styles.circle}>
              <Phone size={20} color={colors.textPrimary} />
            </View>
            <Text style={styles.actionLabel}>Call</Text>
          </Pressable>

          <Pressable
            style={styles.actionCircleItem}
            onPress={() => void handleSharePortal('share')}
          >
            <View style={styles.circle}>
              <Share2 size={20} color={colors.textPrimary} />
            </View>
            <Text style={styles.actionLabel}>Portal link</Text>
          </Pressable>
        </View>

        {/* History — Figma 32:1078 */}
        <View style={styles.historySection}>
          <View style={styles.historyHead}>
            <Text style={styles.historyTitle}>History</Text>
            <Text style={styles.historyCount}>
              {(entries ?? []).length} entries
            </Text>
          </View>

          <View style={styles.historyCard}>
            {(entries ?? []).length === 0 ? (
              <Text style={styles.emptyHistory}>No entries recorded yet.</Text>
            ) : (
              (entries ?? []).map((entry) => {
                const isCredit = entry.type === 'CREDIT';
                const isReversal = entry.type === 'REVERSAL';
                const isReversed = Boolean(entry.reversedBy);
                const canUndo =
                  !isReversal &&
                  !isReversed &&
                  (entry.type === 'CREDIT' || entry.type === 'PAYMENT_CASH');
                return (
                  <Pressable
                    key={entry.id}
                    disabled={!canUndo}
                    onPress={() => {
                      void Haptics.impactAsync(
                        Haptics.ImpactFeedbackStyle.Light,
                      );
                      setReverseReason('');
                      setSelectedEntry(entry);
                    }}
                    style={[
                      styles.entryRow,
                      isReversed && styles.entryRowReversed,
                    ]}
                  >
                    <View
                      style={[
                        styles.entryIcon,
                        {
                          backgroundColor: isReversal
                            ? colors.bgSubtle
                            : isCredit
                              ? '#FEF5E4'
                              : '#EAF3EE',
                        },
                      ]}
                    >
                      {isReversal ? (
                        <RotateCcw size={17} color={colors.textSecondary} />
                      ) : isCredit ? (
                        <ArrowUpRight size={18} color={colors.textWarning} />
                      ) : (
                        <ArrowDownLeft size={18} color={colors.bgBrand} />
                      )}
                    </View>
                    <View style={styles.entryMain}>
                      <View style={styles.entryTitleRow}>
                        <Text style={styles.entryTitle}>
                          {isCredit
                            ? 'Credit sale'
                            : entry.type === 'PAYMENT_MOMO'
                              ? 'Paid by MoMo'
                              : isReversal
                                ? 'Undone entry'
                                : 'Paid cash'}
                        </Text>
                        {isReversed && (
                          <View style={styles.undonePill}>
                            <Text style={styles.undonePillText}>Undone</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.entrySub} numberOfLines={1}>
                        {entry.note ||
                          new Date(entry.createdAt).toLocaleDateString('en-GH')}
                        {canUndo ? ' · Tap to undo' : ''}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.entryAmount,
                        !isCredit && !isReversal && { color: colors.bgBrand },
                        isReversed && styles.entryAmountReversed,
                      ]}
                    >
                      {entry.amount >= 0 ? '+' : '-'}{' '}
                      {formatMoney(Math.abs(entry.amount))}
                    </Text>
                  </Pressable>
                );
              })
            )}
          </View>
        </View>
      </ScrollView>

      {/* Bottom Sticky Action Bar — Figma 32:1130 */}
      <View style={styles.bottomBar}>
        <Pressable
          style={styles.creditBtn}
          onPress={() =>
            router.push({
              pathname: '/quick-entry',
              params: {
                mode: 'CREDIT',
                customerId: customer.id,
                customerName: customer.name,
              },
            })
          }
        >
          <Text style={styles.creditBtnText}>Add credit</Text>
        </Pressable>

        <Pressable
          style={styles.payBtn}
          onPress={() =>
            router.push({
              pathname: '/quick-entry',
              params: {
                mode: 'PAYMENT_CASH',
                customerId: customer.id,
                customerName: customer.name,
              },
            })
          }
        >
          <Text style={styles.payBtnText}>Record payment</Text>
        </Pressable>
      </View>

      <ActionSheet
        visible={Boolean(selectedEntry)}
        title="Undo this entry?"
        description={
          selectedEntry
            ? `This adds a reversal for ${formatMoney(Math.abs(selectedEntry.amount))} (${selectedEntry.type === 'CREDIT' ? 'credit sale' : 'cash payment'}) so your audit trail stays intact.`
            : undefined
        }
        onClose={() => setSelectedEntry(null)}
      >
        <View style={styles.reverseSheet}>
          <TextInput
            style={styles.reverseInput}
            value={reverseReason}
            onChangeText={setReverseReason}
            placeholder="Reason (optional, e.g. wrong amount)"
            placeholderTextColor="#9CA39B"
          />
          <Pressable
            style={[
              styles.reverseBtn,
              reverseEntry.isPending && { opacity: 0.6 },
            ]}
            disabled={reverseEntry.isPending}
            onPress={() => void handleConfirmReverse()}
          >
            {reverseEntry.isPending ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.reverseBtnText}>Undo entry</Text>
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
  scrollContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: 110,
    gap: 18,
  },
  profileHead: {
    alignItems: 'center',
    gap: 4,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  avatarText: {
    fontSize: 22,
    fontFamily: 'Manrope_800ExtraBold',
  },
  name: {
    fontSize: 22,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
  },
  phone: {
    fontSize: 14,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  balanceCard: {
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  balanceLabel: {
    fontSize: 14.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textSecondary,
  },
  balanceAmount: {
    fontSize: 34,
    fontFamily: 'Manrope_800ExtraBold',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  limitWrap: {
    width: '100%',
    gap: 6,
    marginTop: 6,
  },
  limitTrack: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.white,
    overflow: 'hidden',
  },
  limitFill: {
    height: 8,
    borderRadius: 4,
  },
  limitLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  limitText: {
    fontSize: 12.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textSecondary,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  actionCircleItem: {
    alignItems: 'center',
    gap: 6,
  },
  circle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: {
    fontSize: 12.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textSecondary,
  },
  historySection: {
    gap: 8,
  },
  historyHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  historyTitle: {
    fontSize: 18,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  historyCount: {
    fontSize: 13,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textSecondary,
  },
  historyCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    overflow: 'hidden',
  },
  emptyHistory: {
    padding: 20,
    fontFamily: 'Manrope_400Regular',
    textAlign: 'center',
    color: colors.textSecondary,
    fontSize: 14,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
  },
  entryRowReversed: {
    opacity: 0.6,
  },
  entryTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  undonePill: {
    backgroundColor: colors.bgSubtle,
    borderRadius: radii.pill,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  undonePillText: {
    fontSize: 11,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textSecondary,
  },
  entryAmountReversed: {
    textDecorationLine: 'line-through',
    color: colors.textSecondary,
  },
  reverseSheet: {
    gap: 12,
  },
  reverseInput: {
    height: 48,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    fontSize: 15,
    fontFamily: 'Manrope_400Regular',
    color: colors.textPrimary,
  },
  reverseBtn: {
    height: 50,
    borderRadius: radii.md,
    backgroundColor: colors.textDanger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reverseBtnText: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: '#FFFFFF',
  },
  entryIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  entryMain: { flex: 1 },
  entryTitle: {
    fontSize: 15,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  entrySub: {
    fontSize: 13,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  entryAmount: {
    fontSize: 15.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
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
  creditBtn: {
    flex: 1,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.bgAccent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  creditBtnText: {
    fontSize: 15,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.bgBrandStrong,
  },
  payBtn: {
    flex: 1,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payBtnText: {
    fontSize: 15,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#F6F0E4',
  },
});
