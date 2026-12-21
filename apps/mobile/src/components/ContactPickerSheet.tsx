import { normalizeGhanaPhone } from '@ka-book/shared';
import * as Contacts from 'expo-contacts';
import { Check, Search } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ActionSheet } from '@/src/components/ActionSheet';
import { hapticSelect } from '@/src/lib/haptics';
import { colors, radii } from '@/src/theme/tokens';

export interface PhonebookContact {
  name: string;
  phone: string;
  displayPhone: string;
}

export interface LoadPhonebookResult {
  permissionGranted: boolean;
  contacts: PhonebookContact[];
  skippedCount: number;
}

function normalizeCandidatePhone(raw: string | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/^00233/, '+233')
    .replace(/[^\d+]/g, '');
  if (!cleaned) return null;
  return normalizeGhanaPhone(cleaned);
}

function formatDisplayPhone(e164: string): string {
  // +233241234567 -> 024 123 4567
  if (/^\+233\d{9}$/.test(e164)) {
    const local = `0${e164.slice(4)}`;
    return `${local.slice(0, 3)} ${local.slice(3, 6)} ${local.slice(6)}`;
  }
  return e164;
}

export async function loadGhanaPhonebookContacts(): Promise<LoadPhonebookResult> {
  const { status } = await Contacts.requestPermissionsAsync();
  if (status !== 'granted') {
    return { permissionGranted: false, contacts: [], skippedCount: 0 };
  }

  const rawList = await Contacts.Contact.getAllDetails(
    [
      Contacts.ContactField.FULL_NAME,
      Contacts.ContactField.GIVEN_NAME,
      Contacts.ContactField.FAMILY_NAME,
      Contacts.ContactField.PHONES,
    ],
    { limit: 500 },
  );

  const byPhone = new Map<string, PhonebookContact>();
  let skippedCount = 0;

  for (const c of rawList) {
    const cleanName = (
      c.fullName ||
      [c.givenName, c.familyName].filter(Boolean).join(' ')
    )
      .trim()
      .slice(0, 120);

    if (!cleanName || !c.phones?.length) {
      skippedCount += 1;
      continue;
    }

    let matchedPhone: string | null = null;
    for (const p of c.phones) {
      const normalized = normalizeCandidatePhone(p?.number);
      if (normalized) {
        matchedPhone = normalized;
        break;
      }
    }

    if (!matchedPhone) {
      skippedCount += 1;
      continue;
    }

    if (!byPhone.has(matchedPhone)) {
      byPhone.set(matchedPhone, {
        name: cleanName,
        phone: matchedPhone,
        displayPhone: formatDisplayPhone(matchedPhone),
      });
    }
  }

  const contacts = Array.from(byPhone.values()).sort((a, b) =>
    a.name.localeCompare(b.name),
  );

  return { permissionGranted: true, contacts, skippedCount };
}

export interface ContactPickerSheetProps {
  visible: boolean;
  contacts: PhonebookContact[];
  skippedCount?: number;
  importing?: boolean;
  onClose: () => void;
  onImport: (selected: Array<{ name: string; phone: string }>) => void;
}

const MAX_IMPORT_BATCH = 200;

export function ContactPickerSheet({
  visible,
  contacts,
  skippedCount = 0,
  importing = false,
  onClose,
  onImport,
}: ContactPickerSheetProps) {
  const [query, setQuery] = useState('');
  const [selectedPhones, setSelectedPhones] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!visible) {
      setQuery('');
      setSelectedPhones(new Set());
    }
  }, [visible]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.displayPhone.toLowerCase().includes(q) ||
        c.phone.includes(q),
    );
  }, [contacts, query]);

  const allFilteredSelected =
    filtered.length > 0 &&
    filtered.every((c) => selectedPhones.has(c.phone));

  function togglePhone(phone: string) {
    hapticSelect();
    setSelectedPhones((prev) => {
      const next = new Set(prev);
      if (next.has(phone)) {
        next.delete(phone);
      } else if (next.size < MAX_IMPORT_BATCH) {
        next.add(phone);
      }
      return next;
    });
  }

  function toggleSelectAll() {
    hapticSelect();
    setSelectedPhones((prev) => {
      if (allFilteredSelected) {
        const next = new Set(prev);
        for (const c of filtered) next.delete(c.phone);
        return next;
      }
      const next = new Set(prev);
      for (const c of filtered) {
        if (next.size >= MAX_IMPORT_BATCH) break;
        next.add(c.phone);
      }
      return next;
    });
  }

  function handleConfirm() {
    const chosen = contacts
      .filter((c) => selectedPhones.has(c.phone))
      .slice(0, MAX_IMPORT_BATCH)
      .map((c) => ({ name: c.name, phone: c.phone }));
    if (chosen.length === 0) return;
    onImport(chosen);
  }

  return (
    <ActionSheet
      visible={visible}
      onClose={onClose}
      title="Pick contacts to import"
      description={
        skippedCount > 0
          ? `Showing ${contacts.length} Ghana phone number${contacts.length === 1 ? '' : 's'} (${skippedCount} non-Ghana or incomplete skipped).`
          : `Select the customers you want to add to your credit book.`
      }
    >
      <View style={styles.searchRow}>
        <Search size={17} color="#8E887A" />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder="Search contacts..."
          placeholderTextColor="#9CA39B"
        />
      </View>

      <View style={styles.metaRow}>
        <Text style={styles.metaCount}>
          {selectedPhones.size} selected
        </Text>
        {filtered.length > 0 && (
          <Pressable onPress={toggleSelectAll} hitSlop={8}>
            <Text style={styles.selectAllText}>
              {allFilteredSelected ? 'Clear shown' : 'Select all shown'}
            </Text>
          </Pressable>
        )}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.phone}
        style={styles.list}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          <Text style={styles.emptyText}>No matching Ghana contacts.</Text>
        }
        renderItem={({ item }) => {
          const checked = selectedPhones.has(item.phone);
          return (
            <Pressable
              onPress={() => togglePhone(item.phone)}
              style={[styles.row, checked && styles.rowChecked]}
            >
              <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                {checked && <Check size={14} color="#F6F0E4" strokeWidth={2.5} />}
              </View>
              <View style={styles.rowText}>
                <Text style={styles.rowName} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.rowPhone}>{item.displayPhone}</Text>
              </View>
            </Pressable>
          );
        }}
      />

      <Pressable
        style={[
          styles.importBtn,
          (selectedPhones.size === 0 || importing) && styles.btnDisabled,
        ]}
        disabled={selectedPhones.size === 0 || importing}
        onPress={handleConfirm}
      >
        {importing ? (
          <ActivityIndicator color="#F6F0E4" />
        ) : (
          <Text style={styles.importBtnText}>
            {selectedPhones.size === 0
              ? 'Select contacts to import'
              : `Import ${selectedPhones.size} customer${selectedPhones.size === 1 ? '' : 's'}`}
          </Text>
        )}
      </Pressable>
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: radii.md,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textPrimary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metaCount: {
    fontSize: 13,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textSecondary,
  },
  selectAllText: {
    fontSize: 13,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  list: {
    maxHeight: 300,
  },
  emptyText: {
    paddingVertical: 24,
    textAlign: 'center',
    fontSize: 14,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: radii.md,
    marginBottom: 4,
  },
  rowChecked: {
    backgroundColor: colors.bgBrandSubtle,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.borderDefault,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: colors.bgBrand,
    borderColor: colors.bgBrand,
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  rowName: {
    fontSize: 15,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  rowPhone: {
    fontSize: 13,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  importBtn: {
    height: 50,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.55,
  },
  importBtnText: {
    color: '#F6F0E4',
    fontSize: 15.5,
    fontFamily: 'Manrope_700Bold',
  },
});
