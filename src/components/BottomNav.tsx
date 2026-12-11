import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { palette, touch, type } from "../theme/theme";
import { feedback } from "../utils/feedback";

type RouteName = "Subjects" | "Progress" | "Donation" | "Settings";

type ActiveRouteName = RouteName | "Leaderboard" | "ClassSelection";

type Props = {
  navigation: any;
  active: ActiveRouteName;
};

// Bangla-first labels (the rest of the learner experience is Bangla).
// `a11y` is the longer spoken label for screen readers.
const items: Array<{
  route: RouteName;
  icon: string;
  label: string;
  a11y: string;
}> = [
  { route: "Subjects", icon: "📚", label: "বই", a11y: "বইয়ের তালিকা" },
  { route: "Progress", icon: "📊", label: "অগ্রগতি", a11y: "আমার অগ্রগতি" },
  { route: "Donation", icon: "❤️", label: "সহযোগিতা", a11y: "সহযোগিতা করো" },
  { route: "Settings", icon: "⚙️", label: "সেটিংস", a11y: "সেটিংস" },
];

export function BottomNav({ navigation, active }: Props) {
  return (
    <View style={styles.bar} accessibilityRole="tablist">
      {items.map((item) => {
        const selected = item.route === active ||
          (item.route === "Subjects" && active === "ClassSelection");

        return (
          <Pressable
            key={item.route}
            accessibilityRole="tab"
            accessibilityLabel={item.a11y}
            accessibilityState={{ selected }}
            hitSlop={{ top: 6, bottom: 6 }}
            onPress={() => {
              if (selected) return; // do not stack the same screen again
              feedback.tap();
              if (item.route === "Subjects") {
                navigation.popTo("ClassSelection");
              } else {
                navigation.navigate(item.route);
              }
            }}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            <View style={[styles.iconBubble, selected && styles.selectedBubble]}>
              <Text style={styles.icon}>{item.icon}</Text>
            </View>

            <Text
              style={[styles.label, selected && styles.selectedLabel]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 78,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: 6,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#E1DCE5",
    borderRadius: 28,
    backgroundColor: palette.card,
    shadowColor: "#776E79",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 11,
    elevation: 6,
  },

  item: {
    flex: 1,
    minWidth: 0,
    minHeight: touch.comfortable,
    alignItems: "center",
    justifyContent: "center",
  },

  pressed: { transform: [{ scale: 0.95 }], opacity: 0.88 },

  iconBubble: {
    minWidth: 56,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 18,
  },

  selectedBubble: { backgroundColor: palette.brandSoft },

  icon: { fontSize: 24 },

  label: {
    maxWidth: "100%",
    marginTop: 2,
    fontSize: type.caption, // 13 (was 8)
    fontWeight: "700",
    color: palette.inkSoft,
    textAlign: "center",
  },

  selectedLabel: { color: palette.brandDark, fontWeight: "900" },
});
