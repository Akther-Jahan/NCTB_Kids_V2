
import React, { type ReactNode } from "react";

import {
  View,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import {
  palette,
  space,
  radius,
  shadows,
} from "../../../../theme/theme";

type Props = {
  children: ReactNode;
  variant?: "default" | "highlight" | "success";
  elevated?: boolean;
  style?: StyleProp<ViewStyle>;
};

export default function ActivityCard({
  children,
  variant = "default",
  elevated = false,
  style,
}: Props) {
  return (
    <View
      style={[
        styles.card,
        styles[variant],
        elevated && shadows.soft,
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: "100%",
    padding: space.lg,
    borderRadius: radius.lg,
  },

  default: {
    backgroundColor: palette.card,
    borderWidth: 1,
    borderColor: palette.line,
  },

  highlight: {
    backgroundColor: palette.brandSoft,
  },

  success: {
    backgroundColor: palette.successSoft,
  },
});
