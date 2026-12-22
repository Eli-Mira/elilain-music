import { Pressable, StyleSheet, Text } from 'react-native';

import { useLainTheme } from '@/theme/ThemeProvider';

interface ActionButtonProps {
  readonly label: string;
  readonly onPress: () => void | Promise<void>;
  readonly disabled?: boolean;
  readonly secondary?: boolean;
}

export function ActionButton({
  label,
  onPress,
  disabled = false,
  secondary = false,
}: ActionButtonProps) {
  const { palette } = useLainTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: secondary ? palette.surfaceAlt : pressed ? palette.accentPress : palette.accent,
          borderColor: secondary ? palette.borderStrong : palette.accent,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
      ]}
    >
      <Text
        style={[
          styles.label,
          { color: secondary ? palette.text : palette.accentText },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontSize: 16, fontWeight: '600', textAlign: 'center' },
});
