import { formatMoney } from '@ka-book/shared';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Clock,
  MessageSquare,
  RotateCcw,
  Send,
} from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBadge, Toast } from '@/src/components';
import { useMobileMe } from '@/src/hooks/useMobileAuth';
import {
  useBulkReminderPreview,
  useMobileSmsMessages,
  useRetrySmsMessage,
  useSendBulkReminders,
} from '@/src/hooks/useMobileShop';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

export default function RemindersScreen() {
  const router = useRouter();
  const { data: me } = useMobileMe();
  const {
    data: preview,
    isLoading,
    refetch,
    isRefetching,
  } = useBulkReminderPreview(Boolean(me?.shop));
  const { data: smsMessages = [], refetch: refetchSms } = useMobileSmsMessages(
    Boolean(me?.shop),
  );
  const sendBulk = useSendBulkReminders();
  const retrySms = useRetrySmsMessage();

  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    tone: 'ok' | 'error';
  }>({ visible: false, message: '', tone: 'ok' });

  async function handleSendAll() {
    try {
      const res = await sendBulk.mutateAsync();
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      const count = res.queuedCount ?? 0;
      setToast({
        visible: true,
        message:
          count > 0
            ? `Queued ${count} polite SMS reminder${count === 1 ? '' : 's'}.`
            : 'No customers needed a reminder right now.',
        tone: 'ok',
      });
    } catch (err) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setToast({
        visible: true,
        message:
          err instanceof MobileApiError
            ? err.message
            : 'Could not queue SMS reminders.',
        tone: 'error',
      });
    }
  }

  const willSend = preview?.willSendCount ?? 0;
  const samples = preview?.sampleMessages ?? [];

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

      <ScrollView
        contentContainerStyle={styles.body}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void refetch();
              void refetchSms();
            }}
          />
        }
      >
        <View style={styles.header}>
          <Text style={styles.title}>SMS reminders</Text>
          <Text style={styles.subtitle}>
            Polite messages sent to overdue customers with their balance and
            MoMo link.
          </Text>
        </View>

        {isLoading ? (
          <ActivityIndicator size="large" color={colors.bgBrand} />
        ) : (
          <>
            {/* Dark Hero Summary Card — Figma 73:2745 */}
            <View style={styles.heroCard}>
              <Text style={styles.heroOverline}>READY TO REMIND</Text>
              <Text style={styles.heroCount}>
                {willSend} overdue customer{willSend === 1 ? '' : 's'}
              </Text>
              <Text style={styles.heroMeta}>
                {preview?.skippedCooldownCount ?? 0} recently reminded ·{' '}
                {preview?.skippedCapCount ?? 0} capped today
              </Text>

              {preview?.delayedByQuietHours && (
                <View style={styles.quietStrip}>
                  <Clock size={15} color={colors.bgAccent} />
                  <Text style={styles.quietText}>
                    Quiet hours active — messages will deliver at 08:00 GMT.
                  </Text>
                </View>
              )}

              {samples[0] && (
                <View style={styles.sampleBox}>
                  <Text style={styles.sampleLabel}>SAMPLE SMS PREVIEW</Text>
                  <Text style={styles.sampleBody}>{samples[0].body}</Text>
                </View>
              )}

              <Pressable
                onPress={() => void handleSendAll()}
                disabled={willSend === 0 || sendBulk.isPending}
                style={[
                  styles.sendBtn,
                  (willSend === 0 || sendBulk.isPending) && { opacity: 0.5 },
                ]}
              >
                {sendBulk.isPending ? (
                  <ActivityIndicator color={colors.bgBrandStrong} />
                ) : (
                  <View style={styles.sendBtnInner}>
                    <Send size={16} color={colors.bgBrandStrong} />
                    <Text style={styles.sendBtnText}>
                      Send {willSend} reminder{willSend === 1 ? '' : 's'} now
                    </Text>
                  </View>
                )}
              </Pressable>
            </View>

            {/* Eligible Customers Preview List */}
            {samples.length > 0 && (
              <View style={styles.listCard}>
                <View style={styles.listHead}>
                  <MessageSquare size={16} color={colors.bgBrand} />
                  <Text style={styles.listTitle}>
                    Next customers in queue
                  </Text>
                </View>
                {samples.map((s) => (
                  <Pressable
                    key={s.customerId}
                    onPress={() => router.push(`/customers/${s.customerId}`)}
                    style={styles.sampleRow}
                  >
                    <View style={styles.sampleRowLeft}>
                      <Text style={styles.sampleCust}>{s.customerName}</Text>
                      <Text style={styles.samplePreviewLine} numberOfLines={1}>
                        {s.body}
                      </Text>
                    </View>
                    <Text style={styles.sampleAmt}>
                      {formatMoney(s.balancePesewas)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
            {/* Recent SMS Delivery Log — GET /api/v1/sms */}
            <View style={styles.listCard}>
              <View style={styles.listHead}>
                <Send size={16} color={colors.bgBrand} />
                <Text style={styles.listTitle}>Recent SMS delivery</Text>
              </View>
              {smsMessages.length === 0 ? (
                <Text style={styles.emptySms}>No SMS messages sent yet.</Text>
              ) : (
                smsMessages.slice(0, 10).map((msg) => {
                  const canRetry =
                    msg.status === 'FAILED' || msg.status === 'UNDELIVERED';
                  return (
                    <View key={msg.id} style={styles.smsRow}>
                      <View style={styles.smsRowTop}>
                        <Text style={styles.sampleCust}>{msg.toPhone}</Text>
                        <StatusBadge
                          label={msg.status}
                          variant={
                            msg.status === 'DELIVERED' || msg.status === 'SENT'
                              ? 'paid'
                              : canRetry
                                ? 'overdue'
                                : 'due-soon'
                          }
                        />
                      </View>
                      <Text style={styles.smsBodyText}>{msg.body}</Text>
                      <View style={styles.smsFoot}>
                        <Text style={styles.smsDate}>
                          {new Date(msg.createdAt).toLocaleString('en-GH', {
                            day: 'numeric',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </Text>
                        {canRetry && (
                          <Pressable
                            onPress={async () => {
                              try {
                                await retrySms.mutateAsync(msg.id);
                                setToast({
                                  visible: true,
                                  message: 'SMS queued for retry.',
                                  tone: 'ok',
                                });
                              } catch (err) {
                                setToast({
                                  visible: true,
                                  message:
                                    err instanceof MobileApiError
                                      ? err.message
                                      : 'Could not retry SMS.',
                                  tone: 'error',
                                });
                              }
                            }}
                            style={styles.retryPill}
                          >
                            <RotateCcw size={13} color={colors.bgBrand} />
                            <Text style={styles.retryPillText}>Retry</Text>
                          </Pressable>
                        )}
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </>
        )}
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
  header: { gap: 4 },
  title: {
    fontSize: 22,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
    lineHeight: 20,
  },
  heroCard: {
    backgroundColor: colors.bgBrandStrong,
    borderRadius: 20,
    padding: 20,
    gap: 12,
  },
  heroOverline: {
    fontSize: 11.5,
    fontFamily: 'Manrope_700Bold',
    letterSpacing: 0.7,
    color: colors.bgAccent,
  },
  heroCount: {
    fontSize: 28,
    fontFamily: 'Manrope_800ExtraBold',
    color: '#F6F0E4',
  },
  heroMeta: {
    fontSize: 13,
    fontFamily: 'Manrope_500Medium',
    color: 'rgba(246, 240, 228, 0.78)',
  },
  quietStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(242, 169, 59, 0.14)',
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  quietText: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.bgAccent,
  },
  sampleBox: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: radii.md,
    padding: 12,
    gap: 4,
  },
  sampleLabel: {
    fontSize: 11,
    fontFamily: 'Manrope_700Bold',
    letterSpacing: 0.6,
    color: colors.bgAccent,
  },
  sampleBody: {
    fontSize: 13.5,
    lineHeight: 19,
    fontFamily: 'Manrope_400Regular',
    color: '#F6F0E4',
  },
  sendBtn: {
    height: 50,
    borderRadius: radii.md,
    backgroundColor: colors.bgAccent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  sendBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sendBtnText: {
    fontSize: 15,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.bgBrandStrong,
  },
  listCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    overflow: 'hidden',
  },
  listHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
  },
  listTitle: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  sampleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
  },
  sampleRowLeft: { flex: 1, gap: 2 },
  sampleCust: {
    fontSize: 14.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  samplePreviewLine: {
    fontSize: 12.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  sampleAmt: {
    fontSize: 14,
    fontFamily: 'Manrope_700Bold',
    color: colors.textDanger,
    fontVariant: ['tabular-nums'],
  },
  emptySms: {
    padding: 18,
    textAlign: 'center',
    fontSize: 13.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  smsRow: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
    gap: 6,
  },
  smsRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  smsBodyText: {
    fontSize: 13.5,
    lineHeight: 19,
    fontFamily: 'Manrope_400Regular',
    color: colors.textPrimary,
  },
  smsFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  smsDate: {
    fontSize: 12,
    fontFamily: 'Manrope_400Regular',
    color: colors.textTertiary,
  },
  retryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.bgBrandSubtle,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  retryPillText: {
    fontSize: 12,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
});
