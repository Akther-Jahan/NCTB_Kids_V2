
import React from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from "react-native";

import {
  palette,
  type,
  space,
  radius,
  touch,
} from "../../../../theme/theme";

type Props = {
  message: string;
  title?: string;
  variant?: "hint" | "success" | "retry" | "info";
  onListen?: () => void;
};

const icons = {
  hint: "💡",
  success: "🎉",
  retry: "🙂",
  info: "📘",
};

const defaultTitles = {
  hint: "মিমির ইঙ্গিত",
  success: "দারুণ!",
  retry: "আবার চেষ্টা করি",
  info: "জেনে রাখি",
};

export default function ActivityHint({
  message,
  title,
  variant = "hint",
  onListen,
}: Props) {
  if (!message.trim()) {
    return null;
  }

  return (
    <View style={[styles.container, styles[variant]]}>
      <View style={styles.iconBox}>
        <Text style={styles.icon}>
          {icons[variant]}
        </Text>
      </View>

      <View
        style={styles.copy}
        accessibilityLiveRegion="polite"
      >
        <Text style={styles.title}>
          {title ?? defaultTitles[variant]}
        </Text>

        <Text style={styles.message}>
          {message}
        </Text>
      </View>

      {onListen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="বার্তাটি শুনি"
          onPress={onListen}
          style={({ pressed }) => [
            styles.listenButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.listenIcon}>
            🔊
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    marginTop: space.md,
    padding: space.md,
    gap: space.sm,
    borderRadius: radius.md,
  },

  hint: {
    backgroundColor: palette.warningSoft,
  },

  success: {
    backgroundColor: palette.successSoft,
  },

  retry: {
    backgroundColor: palette.brandSoft,
  },

  info: {
    backgroundColor: palette.infoSoft,
  },

  iconBox: {
    width: touch.min,
    height: touch.min,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.sm,
    backgroundColor: palette.card,
  },

  icon: {
    fontSize: type.heading,
  },

  copy: {
    flex: 1,
  },

  title: {
    fontSize: type.small,
    fontWeight: "900",
    color: palette.ink,
  },

  message: {
    marginTop: space.xs,
    fontSize: type.body,
    lineHeight: 25,
    fontWeight: "600",
    color: palette.inkSoft,
  },

  listenButton: {
    width: touch.min,
    height: touch.min,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: palette.card,
  },

  listenIcon: {
    fontSize: type.bodyLarge,
  },

  pressed: {
    opacity: 0.8,
  },
});
