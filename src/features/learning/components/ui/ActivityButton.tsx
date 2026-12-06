
import React from "react";
import {
  Pressable,
  Text,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";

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
          variant === "secondary" && styles.secondaryText,
        ]}
      >
        {title}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 54,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 27,
    alignItems: "center",
    justifyContent: "center",
  },
  primary: {
    backgroundColor: "#7653BD",
  },
  secondary: {
    backgroundColor: "#EFEAF3",
  },
  success: {
    backgroundColor: "#58CC02",
  },
  text: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "900",
    textAlign: "center",
  },
  secondaryText: {
    color: "#514857",
  },
  pressed: {
    opacity: 0.88,
  },
  disabled: {
    opacity: 0.42,
  },
});
