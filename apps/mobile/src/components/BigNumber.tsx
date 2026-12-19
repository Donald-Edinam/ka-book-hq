import { StyleSheet, Text, View } from 'react-native';
import { colors } from '@/src/theme/tokens';

export interface BigNumberProps {
  value: string;
  currency?: string;
  focused?: boolean;
  placeholder?: string;
}

export function BigNumber({
  value,
  currency = 'GH₵',
  focused = true,
  placeholder = '0.00',
}: BigNumberProps) {
  const display = value.length > 0 ? value : placeholder;
  const isPlaceholder = value.length === 0;

  return (
    <View
      style={[
        styles.container,
        focused ? styles.focused : styles.unfocused,
      ]}
    >
      <Text style={styles.currency}>{currency}</Text>
      <Text
        style={[
          styles.amount,
          isPlaceholder && styles.placeholder,
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {display}
      </Text>
      {focused && <View style={styles.cursor} />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.bgSurface,
    borderRadius: 16,
    padding: 20,
  },
  focused: {
    borderWidth: 2,
    borderColor: colors.borderFocus,
  },
  unfocused: {
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  currency: {
    fontSize: 22,
    fontFamily: 'Manrope_700Bold',
    color: '#A39C8C',
    letterSpacing: -0.2,
  },
  amount: {
    fontSize: 34,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
    letterSpacing: -0.68,
    fontVariant: ['tabular-nums'],
  },
  placeholder: {
    color: '#A39C8C',
  },
  cursor: {
    width: 3,
    height: 38,
    borderRadius: 2,
    backgroundColor: colors.bgBrand,
  },
});
