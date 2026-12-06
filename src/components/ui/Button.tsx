import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';

import { palette, radius, touch, type } from '../../theme/theme';
import { feedback } from '../../utils/feedback';

type Variant = 'primary' | 'success' | 'secondary' | 'ghost';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  icon?: string;
  loading?: boolean;
  /**
   * "Soft" disabled: the button looks inactive but stays tappable so the
   * screen can explain WHY (e.g. show a Mimi hint) instead of doing nothing.
   */
  softDisabled?: boolean;
  /** Hard disabled: not tappable at all. Prefer softDisabled for learners. */
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Tell screen-reader users why the button is inactive (used with softDisabled). */
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
  size?: 'regular' | 'large';
};

const BG: Record<Variant, string> = {
  primary: palette.brand,
  success: palette.success,
  secondary: palette.card,
  ghost: 'transparent',
};

const FG: Record<Variant, string> = {
  primary: palette.onBrand,
  success: palette.onBrand,
  secondary: palette.ink,
  ghost: palette.brand,
};

export default function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading,
  softDisabled,
  disabled,
  accessibilityLabel,
  accessibilityHint,
  style,
  size = 'regular',
}: Props) {
  const inactive = Boolean(softDisabled || disabled);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      // softDisabled stays activatable so TalkBack/VoiceOver users also get the explanation
      accessibilityState={{ disabled: Boolean(disabled), busy: Boolean(loading) }}
      disabled={Boolean(disabled) || Boolean(loading)}
      onPress={() => {
        // For softDisabled the caller decides the feedback (e.g. a warning buzz).
        if (!softDisabled) feedback.tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.base,
        { minHeight: size === 'large' ? touch.primary : touch.comfortable },
        { backgroundColor: inactive ? palette.disabled : BG[variant] },
        variant === 'secondary' && !inactive && styles.secondaryBorder,
        pressed && styles.pressed,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={FG[variant]} />
      ) : (
        <View style={styles.row}>
          {icon ? <Text style={styles.icon}>{icon}</Text> : null}
          <Text
            style={[
              styles.label,
              { color: inactive ? palette.inkSoft : FG[variant] },
            ]}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    paddingHorizontal: 22,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBorder: { borderWidth: 2, borderColor: palette.line },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.92 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { fontSize: type.title },
  label: { fontSize: type.button, fontWeight: '900' },
});
