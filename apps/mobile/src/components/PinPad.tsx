import * as Haptics from 'expo-haptics';
import { Delete } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors } from '@/src/theme/tokens';

export interface PinPadProps {
  value: string;
  onChange: (next: string) => void;
  length?: number;
  error?: boolean;
}

const ROWS = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['', '0', 'BACK'],
] as const;

export function PinPad({
  value,
  onChange,
  length = 4,
  error = false,
}: PinPadProps) {
  function handlePress(key: string) {
    if (!key) return;
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (key === 'BACK') {
      onChange(value.slice(0, -1));
      return;
    }

    if (value.length >= length) return;
    onChange(`${value}${key}`);
  }

  return (
    <View style={styles.wrapper}>
      {/* PIN dots — Figma 80:191 */}
      <View style={styles.dotsRow}>
        {Array.from({ length }).map((_, idx) => {
          const filled = idx < value.length;
          return (
            <View
              key={idx}
              style={[
                styles.dot,
                filled && styles.dotFilled,
                error && styles.dotError,
              ]}
            />
          );
        })}
      </View>

      {/* Keypad — Figma 80:200 */}
      <View style={styles.grid}>
        {ROWS.map((row, rIdx) => (
          <View key={rIdx} style={styles.row}>
            {row.map((key, cIdx) => {
              if (!key) {
                return <View key={`empty-${cIdx}`} style={styles.emptyKey} />;
              }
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
                    <Delete size={22} color={colors.textPrimary} />
                  ) : (
                    <Text style={styles.keyText}>{key}</Text>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    gap: 24,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 18,
  },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#A39C8C',
    backgroundColor: 'transparent',
  },
  dotFilled: {
    borderColor: colors.bgBrand,
    backgroundColor: colors.bgBrand,
  },
  dotError: {
    borderColor: colors.textDanger,
    backgroundColor: colors.textDanger,
  },
  grid: {
    gap: 8,
    width: '100%',
  },
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  emptyKey: {
    flex: 1,
    height: 60,
  },
  key: {
    flex: 1,
    height: 60,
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
});
