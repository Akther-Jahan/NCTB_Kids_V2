import React, { useEffect, useRef } from "react";
import { Animated, Image, StyleSheet, View } from "react-native";

type Props = { emotion?: "happy" | "talking" | "celebrate" | "wave"; size?: number };
const waving = require("../../../../assets/characters/mimi/waving.png");
const talking = require("../../../../assets/characters/mimi/talking.png");

function MimiCharacter({ emotion = "happy", size = 220 }: Props) {
  const entrance = useRef(new Animated.Value(0)).current;
  const floating = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    entrance.setValue(0);
    floating.setValue(0);
    const appear = Animated.spring(entrance, { toValue: 1, friction: 7, tension: 45, useNativeDriver: true, isInteraction: false });
    const idle = Animated.loop(Animated.sequence([
      Animated.timing(floating, { toValue: 1, duration: 1800, useNativeDriver: true, isInteraction: false }),
      Animated.timing(floating, { toValue: 0, duration: 1800, useNativeDriver: true, isInteraction: false }),
    ]));
    appear.start();
    idle.start();
    return () => { appear.stop(); idle.stop(); entrance.stopAnimation(); floating.stopAnimation(); };
  }, [entrance, floating]);
  const scale = entrance.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] });
  const translateY = floating.interpolate({ inputRange: [0, 1], outputRange: [0, -3] });
  return (
    <View style={styles.container}>
      <Animated.View style={{ transform: [{ scale }, { translateY }] }}>
        <Image source={emotion === "talking" ? talking : waving} style={{ width: size, height: size }} resizeMode="contain" />
      </Animated.View>
    </View>
  );
}
export default React.memo(MimiCharacter);
const styles = StyleSheet.create({ container: { alignItems: "center", justifyContent: "center", flexShrink: 0 } });
