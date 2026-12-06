
import React from "react";
import {
  View,
  Text,
  StyleSheet,
} from "react-native";

type Props = {
  message: string;
  variant?: "hint" | "success" | "retry";
};

export default function ActivityHint({
  message,
  variant = "hint",
}: Props) {
  if (!message.trim()) return null;

  const icons = {
    hint: "💡",
    success: "🎉",
    retry: "🙂",
  };

  return (
    <View style={[styles.container, styles[variant]]}>
      <Text style={styles.icon}>{icons[variant]}</Text>

      <Text
        accessibilityLiveRegion="polite"
        style={styles.message}
      >
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    padding: 14,
    borderRadius: 18,
    gap: 10,
  },
  hint: {
    backgroundColor: "#FFF4D5",
  },
  success: {
    backgroundColor: "#E4F7E2",
  },
  retry: {
    backgroundColor: "#FFF0E7",
  },
  icon: {
    fontSize: 24,
  },
  message: {
    flex: 1,
    fontSize: 13,
    lineHeight: 20,
    fontWeight: "800",
    color: "#443B47",
  },
});
