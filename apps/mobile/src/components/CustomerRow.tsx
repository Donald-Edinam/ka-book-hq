import { formatMoney } from '@ka-book/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '@/src/theme/tokens';
import { StatusBadge, type StatusBadgeVariant } from './StatusBadge';

export interface CustomerRowProps {
  name: string;
  subtitle?: string;
  balancePesewas: number;
  statusLabel?: string;
  statusVariant?: StatusBadgeVariant;
  tone?: 'green' | 'gold' | 'clay';
  onPress?: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return 'CU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

const TONE_MAP = {
  green: { bg: '#EAF3EE', text: '#1F6B4A' },
  gold: { bg: '#FEF5E4', text: '#7A4F0E' },
  clay: { bg: '#FBEAE8', text: '#B8342A' },
} as const;

export function CustomerRow({
  name,
  subtitle,
  balancePesewas,
  statusLabel,
  statusVariant = 'neutral',
  tone = 'green',
  onPress,
}: CustomerRowProps) {
  const avatarTone = TONE_MAP[tone];

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.row,
        pressed && onPress ? styles.rowPressed : null,
      ]}
    >
      <View style={[styles.avatar, { backgroundColor: avatarTone.bg }]}>
        <Text style={[styles.avatarText, { color: avatarTone.text }]}>
          {getInitials(name)}
        </Text>
      </View>

      <View style={styles.main}>
        <Text style={styles.name} numberOfLines={1}>
          {name}
        </Text>
        <View style={styles.metaRow}>
          {subtitle ? (
            <Text style={styles.subtitle} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
          {statusLabel ? (
            <StatusBadge label={statusLabel} variant={statusVariant} />
          ) : null}
        </View>
      </View>

      <Text style={styles.amount}>{formatMoney(balancePesewas)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
  },
  rowPressed: {
    backgroundColor: '#FAF3E6',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 14,
    fontFamily: 'Manrope_800ExtraBold',
  },
  main: {
    flex: 1,
    gap: 3,
  },
  name: {
    fontSize: 15.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  subtitle: {
    fontSize: 13,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  amount: {
    fontSize: 16,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
});
