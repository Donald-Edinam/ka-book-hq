import { StyleSheet, Text, View } from 'react-native';

export type StatusBadgeVariant =
  | 'overdue'
  | 'due-soon'
  | 'current'
  | 'paid'
  | 'paused'
  | 'neutral';

const VARIANT_STYLES: Record<
  StatusBadgeVariant,
  { bg: string; text: string }
> = {
  overdue: { bg: '#FBEAE8', text: '#B8342A' },
  'due-soon': { bg: '#FEF5E4', text: '#7A4F0E' },
  current: { bg: '#EAF3EE', text: '#1F6B4A' },
  paid: { bg: '#EAF3EE', text: '#164F37' },
  paused: { bg: '#ECE4D3', text: '#56625B' },
  neutral: { bg: '#ECE4D3', text: '#56625B' },
};

export interface StatusBadgeProps {
  label: string;
  variant?: StatusBadgeVariant;
}

export function StatusBadge({ label, variant = 'neutral' }: StatusBadgeProps) {
  const tone = VARIANT_STYLES[variant];
  return (
    <View style={[styles.pill, { backgroundColor: tone.bg }]}>
      <Text style={[styles.label, { color: tone.text }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  label: {
    fontSize: 12.5,
    fontFamily: 'Manrope_600SemiBold',
    lineHeight: 17,
  },
});
