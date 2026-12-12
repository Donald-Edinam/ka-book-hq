import { formatMoney } from '@ka-book/shared';
import { useRouter } from 'expo-router';
import { Search, WifiOff } from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMobileMe } from '@/src/hooks/useMobileAuth';
import { useMobileCustomers } from '@/src/hooks/useMobileShop';
import { colors, radii, spacing } from '@/src/theme/tokens';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return 'CU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export default function CustomersScreen() {
  const router = useRouter();
  const { data: me } = useMobileMe();
  const [search, setSearch] = useState('');
  const { data, isLoading } = useMobileCustomers(search, Boolean(me?.shop));

  const items = data?.items ?? [];

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Customers</Text>
        <Text style={styles.subtitle}>
          Tap any customer to add credit or record a payment
        </Text>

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
            <Pressable
              style={styles.row}
              onPress={() =>
                router.push({
                  pathname: '/quick-entry',
                  params: {
                    mode: 'CREDIT',
                    customerId: item.id,
                    customerName: item.name,
                  },
                })
              }
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{getInitials(item.name)}</Text>
              </View>
              <View style={styles.rowMain}>
                <Text style={styles.rowName}>{item.name}</Text>
                <Text style={styles.rowPhone}>{item.phone}</Text>
              </View>
              <Text style={styles.rowAmount}>
                {formatMoney(item.balancePesewas)}
              </Text>
            </Pressable>
          )}
        />
      )}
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
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 13.5,
    color: colors.textSecondary,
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
    color: colors.textPrimary,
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
    fontWeight: '600',
    color: colors.textWarning,
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  listContent: { paddingBottom: 32 },
  empty: {
    padding: 32,
    textAlign: 'center',
    color: colors.textSecondary,
    fontSize: 14.5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: radii.pill,
    backgroundColor: '#EAF3EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.bgBrand,
  },
  rowMain: { flex: 1 },
  rowName: {
    fontSize: 15.5,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  rowPhone: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  rowAmount: {
    fontSize: 15.5,
    fontWeight: '800',
    color: colors.textPrimary,
  },
});
