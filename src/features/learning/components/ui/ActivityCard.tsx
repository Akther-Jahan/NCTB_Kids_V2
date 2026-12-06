
import React, { type ReactNode } from "react";
import {
  View,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";

type Props = {
  children: ReactNode;
  variant?: "default" | "highlight" | "success";
  style?: StyleProp<ViewStyle>;
};

export default function ActivityCard({
  children,
  variant = "default",
  style,
}: Props) {
  return (
    <View style={[styles.card, styles[variant], style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    padding: 16,
    borderRadius: 24,
  },
  default: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DDD5E4",
  },
  highlight: {
    backgroundColor: "#EEE7FC",
  },
  success: {
    backgroundColor: "#E4F7E2",
  },
});
