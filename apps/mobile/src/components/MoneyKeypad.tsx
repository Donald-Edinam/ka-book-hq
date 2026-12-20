import * as Haptics from 'expo-haptics';
import { ArrowLeft } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '@/src/theme/tokens';

export interface MoneyKeypadProps {
  value: string;
  onChange: (next: string) => void;
  maxDecimals?: number;
  maxLength?: number;
}

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', 'BACK'],
] as const;

export function MoneyKeypad({
  value,
  onChange,
  maxDecimals = 2,
  maxLength = 9,
}: MoneyKeypadProps) {
  function handlePress(key: string) {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (key === 'BACK') {
      onChange(value.slice(0, -1));
      return;
    }

    if (key === '.') {
      if (value.includes('.')) return;
      onChange(value.length === 0 ? '0.' : `${value}.`);
      return;
    }

    if (value.length >= maxLength) return;

    const dotIdx = value.indexOf('.');
    if (dotIdx !== -1 && value.length - dotIdx - 1 >= maxDecimals) {
      return;
    }

    if (value === '0' && key !== '.') {
      onChange(key);
      return;
    }

    onChange(`${value}${key}`);
  }

  return (
    <View style={styles.grid}>
      {ROWS.map((row, rIdx) => (
        <View key={rIdx} style={styles.row}>
          {row.map((key) => {
            const isBack = key === 'BACK';
            return (
              <Pressable
                key={key}
                onPress={() => handlePress(key)}
                accessibilityLabel={isBack ? 'Backspace' : key}
                style={({ pressed }) => [
                  styles.key,
                  pressed && styles.keyPressed,
                ]}
              >
                {isBack ? (
                  <View style={styles.deleteWrap}>
                    <ArrowLeft size={18} color={colors.textPrimary} />
                    <Text style={styles.deleteLabel}>Delete</Text>
                  </View>
                ) : (
                  <Text style={styles.keyText}>{key}</Text>
                )}
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    gap: 8,
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  key: {
    flex: 1,
    height: 64,
    borderRadius: 12,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: {
    backgroundColor: '#ECE4D3',
  },
  keyText: {
    fontSize: 22,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  deleteWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  deleteLabel: {
    fontSize: 12,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
});
