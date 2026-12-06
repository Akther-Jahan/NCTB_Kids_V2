
import React from "react";
import {
  Pressable,
  Text,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import {
  palette,
  type,
  space,
  radius,
  touch,
} from "../../../../theme/theme";

type Props = {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "success";
  style?: StyleProp<ViewStyle>;
};

export default function ActivityButton({
  title,
  onPress,
  disabled = false,
  variant = "primary",
  style,
}: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        styles[variant],
        style,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text
        style={[
          styles.text,
          variant === "secondary" &&
            styles.secondaryText,
          disabled && styles.disabledText,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: touch.comfortable,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },

  primary: {
    backgroundColor: palette.brand,
  },

  secondary: {
    backgroundColor: palette.brandSoft,
  },

  success: {
    backgroundColor: palette.successDark,
  },

  text: {
    color: palette.onBrand,
    fontSize: type.button,
    fontWeight: "900",
    textAlign: "center",
  },

  secondaryText: {
    color: palette.brandDark,
  },

  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }],
  },

  disabled: {
    backgroundColor: palette.disabled,
  },

  disabledText: {
    color: palette.inkSoft,
  },
});
