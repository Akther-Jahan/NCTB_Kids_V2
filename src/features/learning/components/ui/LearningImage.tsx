
import React, { useState, useRef } from "react";
import { Image } from "expo-image";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  View,
  Pressable,
  type StyleProp,
  type ViewStyle,
} from "react-native";

type Props = {
  source: { uri?: string };
  style: StyleProp<ViewStyle>;
  resizeMode?: "contain";
  showErrorText?: boolean;
};

function ImageFrame({
  source,
  style,
  showErrorText,
}: Props) {
  const [state, setState] = useState<
    "loading" | "ready" | "error"
  >("loading");

  const [retry, setRetry] = useState(0);
  const startedAt = useRef(Date.now());

  const uri = source.uri?.trim();
  const failed = !uri || state === "error";

  const retryImage = () => {
    startedAt.current = Date.now();
    setState("loading");
    setRetry((previous) => previous + 1);
  };

  return (
    <View style={[style, styles.frame]}>
      {uri && !failed ? (
        <Image
          key={retry}
          source={{ uri }}
          style={StyleSheet.absoluteFillObject}
          contentFit="contain"
          cachePolicy="memory-disk"
          transition={0}
          priority="high"
          onLoad={(event) => {
            setState("ready");

            if (__DEV__) {
              console.log(
                "[LearningImage]",
                `${Date.now() - startedAt.current}ms`,
                event.cacheType,
                uri
              );
            }
          }}
          onError={() => {
            setState("error");

            if (__DEV__) {
              console.log("[LearningImage] Failed:", uri);
            }
          }}
        />
      ) : null}

      {failed ? (
        <View
          style={[
            StyleSheet.absoluteFillObject,
            styles.placeholder,
          ]}
        >
          <Text style={styles.symbol}>⚠</Text>

          {showErrorText ? (
            <Text style={styles.message}>
              ছবিটি এখন দেখা যাচ্ছে না
            </Text>
          ) : null}

          {uri ? (
            <Pressable
              onPress={retryImage}
              accessibilityRole="button"
              accessibilityLabel="ছবি আবার লোড করো"
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>
                আবার চেষ্টা করো
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : state === "loading" ? (
        <View
          pointerEvents="none"
          accessible
          accessibilityLabel="ছবিটি আসছে"
          style={[
            StyleSheet.absoluteFillObject,
            styles.placeholder,
          ]}
        >
          <ActivityIndicator
            size="small"
            color="#7653BD"
          />
        </View>
      ) : null}
    </View>
  );
}

export default function LearningImage(props: Props) {
  return (
    <ImageFrame
      key={props.source.uri?.trim() ?? ""}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  frame: {
    overflow: "hidden",
    maxWidth: "100%",
    flexShrink: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: 8,
  },
  placeholder: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8F5FB",
  },
  message: {
    fontSize: 14,
    color: "#805500",
    textAlign: "center",
    paddingHorizontal: 8,
  },
  symbol: {
    fontSize: 20,
    color: "#805500",
  },
  retryButton: {
    marginTop: 6,
    padding: 8,
    borderRadius: 8,
    backgroundColor: "#EEE6FA",
  },
  retryText: {
    fontSize: 12,
    color: "#7653BD",
    fontWeight: "600",
    textAlign: "center",
  },
});
