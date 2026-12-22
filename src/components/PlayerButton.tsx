import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';

import { useLainTheme } from '@/theme/ThemeProvider';

interface PlayerButtonProps {
  readonly label: string;
  readonly icon: keyof typeof Ionicons.glyphMap;
  readonly onPress: () => void;
  readonly disabled?: boolean;
  readonly large?: boolean;
}

/** Icon-only transport control: accessible name + 48dp minimum target. */
export function PlayerButton({
  label,
  icon,
  onPress,
  disabled = false,
  large = false,
}: PlayerButtonProps) {
  const { palette } = useLainTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        large && styles.large,
        {
          backgroundColor: large ? palette.accent : palette.surfaceAlt,
          borderColor: large ? palette.accent : palette.borderStrong,
          opacity: disabled ? 0.4 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <Ionicons
        name={icon}
        size={large ? 32 : 22}
        color={large ? palette.accentText : palette.text}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  large: { minWidth: 64, minHeight: 64, borderRadius: 32 },
});
