import { formatMoney } from '@ka-book/shared';
import { hapticSelect, hapticSuccess } from '@/src/lib/haptics';
import { useRouter } from 'expo-router';
import {
  BookUser,
  Camera,
  Check,
  ChevronRight,
  MessageCircle,
  Pencil,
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
import {
  ActionSheet,
  AudioGuideButton,
  ContactPickerSheet,
  loadGhanaPhonebookContacts,
  type PhonebookContact,
  Toast,
} from '@/src/components';
import {
  useCreateMobileCustomer,
  useImportContacts,
  useRecordQuickEntry,
} from '@/src/hooks/useMobileShop';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

export default function OnboardingFirstCustomersScreen() {
  const router = useRouter();
  const importContacts = useImportContacts();
  const createCustomer = useCreateMobileCustomer();
  const recordEntry = useRecordQuickEntry();

  const [addedCount, setAddedCount] = useState(0);
  const [addedTotalPesewas, setAddedTotalPesewas] = useState(0);

  const [manualOpen, setManualOpen] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [amountGhs, setAmountGhs] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);

  const [paperOpen, setPaperOpen] = useState(false);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [phonebookContacts, setPhonebookContacts] = useState<
    PhonebookContact[]
  >([]);
  const [skippedPhonebookCount, setSkippedPhonebookCount] = useState(0);

  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    tone: 'ok' | 'error';
  }>({ visible: false, message: '', tone: 'ok' });

  async function handlePickContacts() {
    hapticSelect();
    setLoadingContacts(true);
    try {
      const result = await loadGhanaPhonebookContacts();
      if (!result.permissionGranted) {
        setToast({
          visible: true,
          message: 'Contacts permission is needed to import from your phonebook.',
          tone: 'error',
        });
        return;
      }

      if (result.contacts.length === 0) {
        setToast({
          visible: true,
          message: 'No contacts with Ghana phone numbers found on this phone.',
          tone: 'error',
        });
        return;
      }

      setPhonebookContacts(result.contacts);
      setSkippedPhonebookCount(result.skippedCount);
      setPickerOpen(true);
    } catch {
      setToast({
        visible: true,
        message: 'Could not read your phonebook contacts.',
        tone: 'error',
      });
    } finally {
      setLoadingContacts(false);
    }
  }

  async function handleConfirmImport(
    selected: Array<{ name: string; phone: string }>,
  ) {
    try {
      const res = await importContacts.mutateAsync(selected);
      setPickerOpen(false);
      setAddedCount((prev) => prev + res.importedCount);
      hapticSuccess();
      setToast({
        visible: true,
        message: `Imported ${res.importedCount} customer${res.importedCount === 1 ? '' : 's'} from contacts.`,
        tone: 'ok',
      });
    } catch (err) {
      setToast({
        visible: true,
        message:
          err instanceof MobileApiError
            ? err.message
            : 'Could not import contacts right now.',
        tone: 'error',
      });
    }
  }

  async function handleSaveManual() {
    setManualError(null);
    if (!name.trim() || !phone.trim()) {
      setManualError('Enter customer name and phone number.');
      return;
    }

    const parsedGhs = amountGhs.trim() ? Number.parseFloat(amountGhs.trim()) : 0;
    if (Number.isNaN(parsedGhs) || parsedGhs < 0) {
      setManualError('Enter a valid amount owed (or leave blank).');
      return;
    }
    const amountPesewas = Math.round(parsedGhs * 100);

    try {
      const res = await createCustomer.mutateAsync({
        name: name.trim(),
        phone: phone.trim(),
      });

      if (amountPesewas > 0 && res.customer?.id) {
        await recordEntry.mutateAsync({
          customerId: res.customer.id,
          type: 'CREDIT',
          amountPesewas,
          note: 'Opening balance from paper book',
        });
      }

      setAddedCount((prev) => prev + 1);
      setAddedTotalPesewas((prev) => prev + amountPesewas);
      setName('');
      setPhone('');
      setAmountGhs('');
      setManualOpen(false);
      hapticSuccess();
      setToast({
        visible: true,
        message: 'Customer added to your book.',
        tone: 'ok',
      });
    } catch (err) {
      setManualError(
        err instanceof MobileApiError
          ? err.message
          : 'Could not add customer.',
      );
    }
  }

  async function handleWhatsAppPaperBook() {
    const text =
      'Hello Ka Book team, I want to send a photo of my paper credit book so you can help copy my customers in.';
    await Linking.openURL(
      `https://wa.me/233302900000?text=${encodeURIComponent(text)}`,
    );
    setPaperOpen(false);
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Progress — Figma 198:184 */}
      <View style={styles.progressWrap}>
        <View style={styles.progressHead}>
          <Text style={styles.progressLabel}>Step 3 of 3</Text>
          <Pressable onPress={() => router.push('/onboarding/ready')}>
            <Text style={styles.skipText}>Do this later</Text>
          </Pressable>
        </View>
        <View style={styles.progressBar}>
          <View style={[styles.barSeg, styles.barActive]} />
          <View style={[styles.barSeg, styles.barActive]} />
          <View style={[styles.barSeg, styles.barActive]} />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {/* Audio Guide — Figma 198:192 */}
        <AudioGuideButton clipId="customers" autoPlay />

        {/* Titles — Figma 198:193 */}
        <View style={styles.titles}>
          <Text style={styles.title}>Who owes you now?</Text>
          <Text style={styles.subtitle}>
            Bring in the people in your paper book. Pick the easiest way.
          </Text>
        </View>

        {/* Running summary pill when customers are added */}
        {addedCount > 0 && (
          <View style={styles.addedBanner}>
            <Check size={16} color={colors.bgBrand} />
            <Text style={styles.addedBannerText}>
              {addedCount} customer{addedCount === 1 ? '' : 's'} added
              {addedTotalPesewas > 0
                ? ` · ${formatMoney(addedTotalPesewas)} owed`
                : ''}
            </Text>
          </View>
        )}

        {/* Option 1: Pick from my contacts — Figma 198:196 */}
        <Pressable
          onPress={() => void handlePickContacts()}
          disabled={loadingContacts || importContacts.isPending}
          style={[styles.optionCard, styles.optionCardPrimary]}
        >
          <View style={[styles.iconBox, styles.iconBoxPrimary]}>
            {loadingContacts ? (
              <ActivityIndicator size="small" color={colors.bgBrand} />
            ) : (
              <BookUser size={22} color={colors.bgBrand} strokeWidth={1.9} />
            )}
          </View>
          <View style={styles.optionText}>
            <View style={styles.optionTitleRow}>
              <Text style={styles.optionTitle}>Pick from my contacts</Text>
              <View style={styles.easiestPill}>
                <Text style={styles.easiestPillText}>Easiest</Text>
              </View>
            </View>
            <Text style={styles.optionSub}>
              Choose names, then type what each person owes
            </Text>
          </View>
          <ChevronRight size={20} color={colors.textSecondary} />
        </Pressable>

        {/* Option 2: Type them in — Figma 198:206 */}
        <Pressable
          onPress={() => {
            hapticSelect();
            setManualOpen(true);
          }}
          style={styles.optionCard}
        >
          <View style={styles.iconBox}>
            <Pencil size={22} color={colors.textPrimary} strokeWidth={1.9} />
          </View>
          <View style={styles.optionText}>
            <Text style={styles.optionTitle}>Type them in</Text>
            <Text style={styles.optionSub}>
              Name, phone number and amount
            </Text>
          </View>
          <ChevronRight size={20} color={colors.textSecondary} />
        </Pressable>

        {/* Option 3: Photo of my paper book — Figma 198:214 */}
        <Pressable
          onPress={() => {
            hapticSelect();
            setPaperOpen(true);
          }}
          style={styles.optionCard}
        >
          <View style={styles.iconBox}>
            <Camera size={22} color={colors.textPrimary} strokeWidth={1.9} />
          </View>
          <View style={styles.optionText}>
            <Text style={styles.optionTitle}>Photo of my paper book</Text>
            <Text style={styles.optionSub}>
              We help you copy it in. Takes about a day.
            </Text>
          </View>
          <ChevronRight size={20} color={colors.textSecondary} />
        </Pressable>

        {/* Privacy reassurance — Figma 198:222 */}
        <View style={styles.privacyStrip}>
          <Check size={18} color={colors.bgBrand} />
          <Text style={styles.privacyText}>
            Customers are not sent anything until you choose to.
          </Text>
        </View>

        <Pressable
          style={styles.primaryBtn}
          onPress={() => router.push('/onboarding/ready')}
        >
          <Text style={styles.primaryBtnText}>
            {addedCount > 0 ? 'Continue to my book' : 'Continue'}
          </Text>
        </Pressable>
      </ScrollView>

      {/* Manual Add Customer Sheet */}
      <ActionSheet
        visible={manualOpen}
        title="Add a customer"
        description="Enter their name, phone number, and what they owe today (optional)."
        onClose={() => setManualOpen(false)}
      >
        <View style={styles.sheetForm}>
          <TextInput
            style={styles.sheetInput}
            value={name}
            onChangeText={setName}
            placeholder="Customer name (e.g. Kwame Mensah)"
            placeholderTextColor="#9CA39B"
          />
          <TextInput
            style={styles.sheetInput}
            value={phone}
            onChangeText={setPhone}
            placeholder="Phone number (e.g. 024 555 0199)"
            placeholderTextColor="#9CA39B"
            keyboardType="phone-pad"
          />
          <TextInput
            style={styles.sheetInput}
            value={amountGhs}
            onChangeText={setAmountGhs}
            placeholder="Amount owed now in GH₵ (optional)"
            placeholderTextColor="#9CA39B"
            keyboardType="decimal-pad"
          />
          {manualError && <Text style={styles.errorText}>{manualError}</Text>}
          <Pressable
            style={[
              styles.primaryBtn,
              (createCustomer.isPending || recordEntry.isPending) &&
                styles.btnDisabled,
            ]}
            disabled={createCustomer.isPending || recordEntry.isPending}
            onPress={() => void handleSaveManual()}
          >
            {createCustomer.isPending || recordEntry.isPending ? (
              <ActivityIndicator color="#F6F0E4" />
            ) : (
              <Text style={styles.primaryBtnText}>Save customer</Text>
            )}
          </Pressable>
        </View>
      </ActionSheet>

      {/* Paper Book Assisted Import Sheet */}
      <ActionSheet
        visible={paperOpen}
        title="Photo of your paper book"
        description="Snap clear photos of your paper book pages and send them to our WhatsApp desk. We copy them into your Ka Book within 24 hours."
        onClose={() => setPaperOpen(false)}
      >
        <View style={styles.sheetForm}>
          <Pressable
            style={styles.primaryBtn}
            onPress={() => void handleWhatsAppPaperBook()}
          >
            <View style={styles.btnInnerRow}>
              <MessageCircle size={18} color="#F6F0E4" />
              <Text style={styles.primaryBtnText}>
                Send photo on WhatsApp
              </Text>
            </View>
          </Pressable>
        </View>
      </ActionSheet>

      <ContactPickerSheet
        visible={pickerOpen}
        contacts={phonebookContacts}
        skippedCount={skippedPhonebookCount}
        importing={importContacts.isPending}
        onClose={() => setPickerOpen(false)}
        onImport={(selected) => void handleConfirmImport(selected)}
      />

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
  progressWrap: {
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
  },
  progressHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    fontSize: 15,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textSecondary,
  },
  skipText: {
    fontSize: 15,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.bgBrand,
  },
  progressBar: {
    flexDirection: 'row',
    gap: 6,
  },
  barSeg: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.bgSubtle,
  },
  barActive: {
    backgroundColor: colors.bgBrand,
  },
  body: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 16,
    gap: 16,
    paddingBottom: 32,
  },
  titles: { gap: 6 },
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  addedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.bgBrandSubtle,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  addedBannerText: {
    fontSize: 13.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.bgBrand,
  },
  optionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  optionCardPrimary: {
    backgroundColor: colors.bgBrandSubtle,
    borderWidth: 2,
    borderColor: colors.bgBrand,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: colors.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBoxPrimary: {
    backgroundColor: colors.bgSurface,
  },
  emoji: {
    fontSize: 24,
    fontFamily: 'Manrope_400Regular',
  },
  optionText: {
    flex: 1,
    gap: 4,
  },
  optionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  optionTitle: {
    fontSize: 15,
    lineHeight: 22,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  easiestPill: {
    backgroundColor: colors.bgBrand,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  easiestPillText: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: 'Manrope_500Medium',
    color: '#F6F0E4',
  },
  optionSub: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
  privacyStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.bgSubtle,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  privacyText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
  primaryBtn: {
    height: 52,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: { opacity: 0.6 },
  btnInnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryBtnText: {
    color: '#F6F0E4',
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
  },
  sheetForm: {
    gap: 12,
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
  errorText: {
    fontSize: 13.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textDanger,
  },
});
