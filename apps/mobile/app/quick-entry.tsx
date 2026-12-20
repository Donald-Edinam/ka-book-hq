import { useLocalSearchParams, useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMobileMe } from '@/src/hooks/useMobileAuth';
import {
  useMobileCustomers,
  useRecordQuickEntry,
} from '@/src/hooks/useMobileShop';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

const QUICK_AMOUNTS = [10, 20, 50, 100];

export default function QuickEntryModal() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    mode?: 'CREDIT' | 'PAYMENT_CASH';
    customerId?: string;
    customerName?: string;
  }>();

  const { data: me } = useMobileMe();
  const { data: customersData } = useMobileCustomers('', Boolean(me?.shop));
  const recordEntry = useRecordQuickEntry();

  const [mode, setMode] = useState<'CREDIT' | 'PAYMENT_CASH'>(
    params.mode === 'PAYMENT_CASH' ? 'PAYMENT_CASH' : 'CREDIT',
  );
  const [customerId, setCustomerId] = useState(params.customerId ?? '');
  const [amountGhs, setAmountGhs] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const customers = customersData?.items ?? [];

  async function handleSave() {
    setError(null);
    const parsed = Number.parseFloat(amountGhs);
    if (!customerId) {
      setError('Select a customer first.');
      return;
    }
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Enter a valid amount in GH₵.');
      return;
    }

    try {
      const res = await recordEntry.mutateAsync({
        customerId,
        type: mode,
        amountPesewas: Math.round(parsed * 100),
        note: note.trim() || undefined,
      });

      if (res.queuedOffline) {
        Alert.alert(
          'Saved offline',
          'No internet right now. This entry is queued and will sync automatically.',
        );
      }
      router.back();
    } catch (err) {
      setError(
        err instanceof MobileApiError
          ? err.message
          : 'Could not save entry.',
      );
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>
          {mode === 'CREDIT' ? 'Add credit' : 'Record cash payment'}
        </Text>
        <Pressable onPress={() => router.back()} style={styles.closeBtn}>
          <X size={22} color={colors.textPrimary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {/* Mode Switch */}
        <View style={styles.segment}>
          <Pressable
            style={[styles.segBtn, mode === 'CREDIT' && styles.segBtnActive]}
            onPress={() => setMode('CREDIT')}
          >
            <Text
              style={[
                styles.segText,
                mode === 'CREDIT' && styles.segTextActive,
              ]}
            >
              Add credit
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.segBtn,
              mode === 'PAYMENT_CASH' && styles.segBtnActive,
            ]}
            onPress={() => setMode('PAYMENT_CASH')}
          >
            <Text
              style={[
                styles.segText,
                mode === 'PAYMENT_CASH' && styles.segTextActive,
              ]}
            >
              Record payment
            </Text>
          </Pressable>
        </View>

        {/* Amount Input */}
        <Text style={styles.label}>Amount (GH₵)</Text>
        <TextInput
          style={styles.amountInput}
          value={amountGhs}
          onChangeText={setAmountGhs}
          placeholder="0.00"
          placeholderTextColor="#9CA39B"
          keyboardType="decimal-pad"
          autoFocus
        />

        <View style={styles.chips}>
          {QUICK_AMOUNTS.map((amt) => (
            <Pressable
              key={amt}
              style={styles.chip}
              onPress={() => setAmountGhs(String(amt))}
            >
              <Text style={styles.chipText}>GH₵ {amt}</Text>
            </Pressable>
          ))}
        </View>

        {/* Customer picker */}
        <Text style={styles.label}>Customer</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.customerPills}
        >
          {customers.map((c) => {
            const active = customerId === c.id;
            return (
              <Pressable
                key={c.id}
                style={[styles.custPill, active && styles.custPillActive]}
                onPress={() => setCustomerId(c.id)}
              >
                <Text
                  style={[
                    styles.custPillText,
                    active && styles.custPillTextActive,
                  ]}
                >
                  {c.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Note */}
        <Text style={styles.label}>Note (optional)</Text>
        <TextInput
          style={styles.noteInput}
          value={note}
          onChangeText={setNote}
          placeholder="e.g. 2 bags rice, cooking oil"
          placeholderTextColor="#9CA39B"
        />

        {error && <Text style={styles.errorText}>{error}</Text>}

        <Pressable
          style={[
            styles.saveBtn,
            mode === 'CREDIT' ? styles.saveCredit : styles.savePay,
            recordEntry.isPending && styles.btnDisabled,
          ]}
          disabled={recordEntry.isPending}
          onPress={() => void handleSave()}
        >
          {recordEntry.isPending ? (
            <ActivityIndicator color={colors.bgBrandStrong} />
          ) : (
            <Text
              style={[
                styles.saveBtnText,
                mode === 'PAYMENT_CASH' && { color: '#F6F0E4' },
              ]}
            >
              {mode === 'CREDIT' ? 'Save credit' : 'Save payment'}
            </Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgCanvas },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
  },
  title: {
    fontSize: 20,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
  },
  closeBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: spacing.md,
    gap: 14,
  },
  segment: {
    flexDirection: 'row',
    backgroundColor: '#ECE4D3',
    borderRadius: radii.md,
    padding: 4,
    gap: 4,
  },
  segBtn: {
    flex: 1,
    height: 40,
    borderRadius: radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segBtnActive: {
    backgroundColor: colors.white,
  },
  segText: {
    fontSize: 14,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textSecondary,
  },
  segTextActive: {
    color: colors.textPrimary,
    fontFamily: 'Manrope_700Bold',
  },
  label: {
    fontSize: 13.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
    marginTop: 4,
  },
  amountInput: {
    height: 62,
    borderRadius: radii.md,
    borderWidth: 2,
    borderColor: colors.borderFocus,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    fontSize: 28,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
  },
  chips: {
    flexDirection: 'row',
    gap: 8,
  },
  chip: {
    flex: 1,
    height: 38,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: {
    fontSize: 13,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  customerPills: {
    gap: 8,
    paddingVertical: 4,
  },
  custPill: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  custPillActive: {
    backgroundColor: colors.bgBrand,
    borderColor: colors.bgBrand,
  },
  custPillText: {
    fontSize: 14,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  custPillTextActive: {
    color: '#F6F0E4',
  },
  noteInput: {
    height: 48,
    fontFamily: 'Manrope_400Regular',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.textPrimary,
  },
  errorText: {
    color: colors.textDanger,
    fontSize: 13.5,
    fontFamily: 'Manrope_600SemiBold',
  },
  saveBtn: {
    marginTop: 12,
    height: 52,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveCredit: {
    backgroundColor: colors.bgAccent,
  },
  savePay: {
    backgroundColor: colors.bgBrand,
  },
  btnDisabled: { opacity: 0.6 },
  saveBtnText: {
    fontSize: 16,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.bgBrandStrong,
  },
});
