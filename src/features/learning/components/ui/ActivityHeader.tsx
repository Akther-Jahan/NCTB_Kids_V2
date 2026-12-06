
import React from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
} from "react-native";

type Props = {
  title: string;
  subtitle?: string;
  attempts?: number;
  maxAttempts?: number;
  onListen?: () => void;
};

export default function ActivityHeader({
  title,
  subtitle,
  attempts,
  maxAttempts,
  onListen,
}: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.copy}>
        {subtitle ? (
          <Text style={styles.subtitle}>{subtitle}</Text>
        ) : null}

        <Text style={styles.title}>{title}</Text>
      </View>

      {attempts !== undefined &&
      maxAttempts !== undefined ? (
        <View style={styles.badge}>
          <Text style={styles.label}>চেষ্টা</Text>
          <Text style={styles.value}>
            {Math.min(attempts + 1, maxAttempts)}
            /{maxAttempts}
          </Text>
        </View>
      ) : null}

      {onListen ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="নির্দেশনা শুনি"
          onPress={onListen}
          style={styles.listen}
        >
          <Text style={styles.icon}>🔊</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  copy: {
    flex: 1,
  },
  subtitle: {
    fontSize: 10,
    fontWeight: "900",
    color: "#8A8190",
  },
  title: {
    marginTop: 3,
    fontSize: 21,
    lineHeight: 29,
    fontWeight: "900",
    color: "#28222B",
  },
  badge: {
    minWidth: 58,
    padding: 8,
    borderRadius: 14,
    alignItems: "center",
    backgroundColor: "#F2ECFF",
  },
  label: {
    fontSize: 10,
    fontWeight: "900",
    color: "#897D92",
  },
  value: {
    fontSize: 12,
    fontWeight: "900",
    color: "#7653BD",
  },
  listen: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EAF5FF",
  },
  icon: {
    fontSize: 20,
  },
});
