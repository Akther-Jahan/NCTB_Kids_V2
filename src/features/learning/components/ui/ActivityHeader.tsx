import { bengaliNumber } from "../../../../utils/bengaliNumber";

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
  title: string;
  subtitle?: string;
  icon?: string;
  attempts?: number;
  maxAttempts?: number;
  onListen?: () => void;
};

export default function ActivityHeader({
  title,
  subtitle,
  icon,
  attempts,
  maxAttempts,
  onListen,
}: Props) {
  return (
    <View style={styles.container}>
      {icon ? (
        <View style={styles.iconBox}>
          <Text style={styles.icon}>{icon}</Text>
        </View>
      ) : null}

      <View style={styles.copy}>
        {subtitle ? (
          <Text style={styles.subtitle}>
            {subtitle}
          </Text>
        ) : null}

        <Text
          accessibilityRole="header"
          style={styles.title}
        >
          {title}
        </Text>
      </View>

      {attempts !== undefined &&
      maxAttempts !== undefined ? (
        <View style={styles.badge}>
          <Text style={styles.badgeLabel}>
            চেষ্টা
          </Text>

          <Text style={styles.badgeValue}>
            {bengaliNumber(Math.min(attempts + 1, maxAttempts))}
            /{bengaliNumber(maxAttempts)}
          </Text>
        </View>
      ) : null}

      {onListen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="নির্দেশনা শুনি"
          onPress={onListen}
          style={({ pressed }) => [
            styles.listenButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.icon}>🔊</Text>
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
    gap: space.md,
  },

  iconBox: {
    width: touch.min,
    height: touch.min,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.brandSoft,
  },

  icon: {
    fontSize: type.title,
  },

  copy: {
    flex: 1,
  },

  subtitle: {
    fontSize: type.small,
    fontWeight: "700",
    color: palette.inkSoft,
  },

  title: {
    marginTop: space.xs,
    fontSize: type.title,
    fontWeight: "900",
    color: palette.ink,
  },

  badge: {
    minWidth: 58,
    padding: space.sm,
    alignItems: "center",
    borderRadius: radius.md,
    backgroundColor: palette.brandSoft,
  },

  badgeLabel: {
    fontSize: type.caption,
    fontWeight: "700",
    color: palette.brandDark,
  },

  badgeValue: {
    fontSize: type.body,
    fontWeight: "900",
    color: palette.brandDark,
  },

  listenButton: {
    width: touch.min,
    height: touch.min,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.infoSoft,
  },

  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.96 }],
  },
});
