import { useRouter } from 'expo-router';
import { Plus, Search, UserPlus, WifiOff } from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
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
  ContactPickerSheet,
  CustomerRow,
  loadGhanaPhonebookContacts,
  type PhonebookContact,
  Toast,
} from '@/src/components';
import { useMobileMe } from '@/src/hooks/useMobileAuth';
import {
  useCreateMobileCustomer,
  useImportContacts,
  useMobileCustomers,
} from '@/src/hooks/useMobileShop';
import { MobileApiError } from '@/src/lib/axios';
import { hapticSelect, hapticSuccess } from '@/src/lib/haptics';
import { colors, radii, spacing } from '@/src/theme/tokens';

type FilterChip = 'all' | 'overdue' | 'due_soon' | 'settled';

const FILTERS: Array<{ key: FilterChip; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'due_soon', label: 'Due soon' },
  { key: 'settled', label: 'Settled' },
];

export default function CustomersScreen() {
  const router = useRouter();
  const { data: me } = useMobileMe();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FilterChip>('all');
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [phonebookContacts, setPhonebookContacts] = useState<
    PhonebookContact[]
  >([]);
  const [skippedPhonebookCount, setSkippedPhonebookCount] = useState(0);
  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    tone: 'ok' | 'error';
  }>({ visible: false, message: '', tone: 'ok' });

  const { data, isLoading } = useMobileCustomers(
    search,
    Boolean(me?.shop),
    filter === 'all' ? undefined : filter,
  );
  const createCustomer = useCreateMobileCustomer();
  const importContacts = useImportContacts();

  const items = data?.items ?? [];

  async function handleOpenContactsPicker() {
    hapticSelect();
    setLoadingContacts(true);
    try {
      const result = await loadGhanaPhonebookContacts();
      if (!result.permissionGranted) {
        Alert.alert(
          'Contacts permission needed',
          'Allow Ka Book to read your phonebook to import customers in one tap.',
        );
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
      hapticSuccess();
      setToast({
        visible: true,
        message: `Imported ${res.importedCount} contact${res.importedCount === 1 ? '' : 's'}${res.skippedCount > 0 ? ` (${res.skippedCount} already in book)` : ''}.`,
        tone: 'ok',
      });
    } catch (err) {
      setToast({
        visible: true,
        message:
          err instanceof MobileApiError
            ? err.message
            : 'Could not import contacts.',
        tone: 'error',
      });
    }
  }

  async function handleAddCustomer() {
    if (!newName.trim() || !newPhone.trim()) {
      setToast({
        visible: true,
        message: 'Enter both customer name and phone.',
        tone: 'error',
      });
      return;
    }
    try {
      const res = await createCustomer.mutateAsync({
        name: newName.trim(),
        phone: newPhone.trim(),
      });
      setAddOpen(false);
      setNewName('');
      setNewPhone('');
      setToast({
        visible: true,
        message: res.queuedOffline
          ? 'Customer saved offline. Will sync when online.'
          : 'Customer added.',
        tone: 'ok',
      });
    } catch (err) {
      setToast({
        visible: true,
        message:
          err instanceof MobileApiError
            ? err.message
            : 'Could not add customer.',
        tone: 'error',
      });
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text style={styles.title}>Customers</Text>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => void handleOpenContactsPicker()}
              disabled={loadingContacts || importContacts.isPending}
              style={styles.importBtn}
            >
              <UserPlus size={16} color={colors.bgBrand} />
              <Text style={styles.importText}>
                {loadingContacts
                  ? 'Loading...'
                  : importContacts.isPending
                    ? 'Importing...'
                    : 'Contacts'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setAddOpen(true)}
              style={styles.addBtn}
              accessibilityLabel="Add customer"
            >
              <Plus size={18} color="#F6F0E4" />
            </Pressable>
          </View>
        </View>

        <View style={styles.searchBox}>
          <Search size={18} color="#8E887A" />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search by name or phone"
            placeholderTextColor="#9CA39B"
          />
        </View>

        {/* Filter Chips — Figma 32:856 */}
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
                onPress={() => setFilter(f.key)}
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

        {data?.fromCache && (
          <View style={styles.offlineBanner}>
            <WifiOff size={14} color={colors.textWarning} />
            <Text style={styles.offlineText}>
              Showing cached customer book (offline)
            </Text>
          </View>
        )}
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.bgBrand} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <Text style={styles.empty}>No customers found.</Text>
          }
          renderItem={({ item }) => (
            <CustomerRow
              name={item.name}
              subtitle={item.phone}
              balancePesewas={item.balancePesewas}
              statusLabel={
                item.status === 'overdue'
                  ? 'Overdue'
                  : item.status === 'due_soon'
                    ? 'Due soon'
                    : item.status === 'settled'
                      ? 'Settled'
                      : undefined
              }
              statusVariant={
                item.status === 'overdue'
                  ? 'overdue'
                  : item.status === 'due_soon'
                    ? 'due-soon'
                    : item.status === 'settled'
                      ? 'paid'
                      : 'neutral'
              }
              tone={
                item.status === 'overdue'
                  ? 'clay'
                  : item.status === 'due_soon'
                    ? 'gold'
                    : 'green'
              }
              onPress={() => router.push(`/customers/${item.id}`)}
            />
          )}
        />
      )}

      <ActionSheet
        visible={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add customer"
        description="Save a customer to your credit book."
      >
        <TextInput
          style={styles.sheetInput}
          value={newName}
          onChangeText={setNewName}
          placeholder="Customer full name (e.g. Ama Serwaa)"
          placeholderTextColor="#9CA39B"
        />
        <TextInput
          style={styles.sheetInput}
          value={newPhone}
          onChangeText={setNewPhone}
          placeholder="Phone (e.g. 024 555 0142)"
          placeholderTextColor="#9CA39B"
          keyboardType="phone-pad"
        />
        <Pressable
          style={[
            styles.saveBtn,
            createCustomer.isPending && styles.btnDisabled,
          ]}
          disabled={createCustomer.isPending}
          onPress={() => void handleAddCustomer()}
        >
          {createCustomer.isPending ? (
            <ActivityIndicator color="#F6F0E4" />
          ) : (
            <Text style={styles.saveBtnText}>Save customer</Text>
          )}
        </Pressable>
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
  header: {
    padding: spacing.md,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 26,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: radii.pill,
    backgroundColor: '#EAF3EE',
  },
  importText: {
    fontSize: 13.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: radii.pill,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    paddingHorizontal: 14,
    borderRadius: radii.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Manrope_400Regular',
    color: colors.textPrimary,
  },
  chipsRow: {
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.pill,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  chipActive: {
    backgroundColor: colors.bgBrand,
    borderColor: colors.bgBrand,
  },
  chipText: {
    fontSize: 14,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  chipTextActive: {
    color: '#F6F0E4',
  },
  offlineBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF5E4',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.sm,
  },
  offlineText: {
    fontSize: 12.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textWarning,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { paddingBottom: 32 },
  empty: {
    padding: 32,
    fontFamily: 'Manrope_400Regular',
    textAlign: 'center',
    color: colors.textSecondary,
    fontSize: 14.5,
  },
  sheetInput: {
    height: 50,
    fontFamily: 'Manrope_400Regular',
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    fontSize: 15.5,
    color: colors.textPrimary,
  },
  saveBtn: {
    height: 50,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  btnDisabled: { opacity: 0.6 },
  saveBtnText: {
    color: '#F6F0E4',
    fontSize: 16,
    fontFamily: 'Manrope_700Bold',
  },
});
