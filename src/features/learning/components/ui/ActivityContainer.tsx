
import React, { type ReactNode } from "react";

import {
  View,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { space } from "../../../../theme/theme";

type Props = {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

export default function ActivityContainer({
  children,
  style,
}: Props) {
  return (
    <View style={[styles.container, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    padding: space.xs,
  },
});
