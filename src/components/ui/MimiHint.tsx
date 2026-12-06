import React, { useEffect, useRef } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';

import { palette, radius, type } from '../../theme/theme';

type Props = {
  /** Message to show. Empty / null hides the hint. */
  message: string | null;
  /** Change this number to re-trigger the shake + fade when the same message repeats. */
  nonce: number;
  onHide: () => void;
  /** Auto-hide delay in ms. */
  duration?: number;
};

/**
 * Friendly in-app replacement for Alert.alert on learner screens:
 * Mimi pops up from the bottom with a short message, shakes once, then fades.
 */
export default function MimiHint({ message, nonce, onHide, duration = 3600 }: Props) {
  const opacity = useRef(new Animated.Value(0)).current;
  const shake = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!message) return;

    opacity.setValue(0);
    shake.setValue(0);

    Animated.sequence([
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
      Animated.sequence([
        Animated.timing(shake, { toValue: 1, duration: 70, useNativeDriver: true }),
        Animated.timing(shake, { toValue: -1, duration: 70, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0.6, duration: 60, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0, duration: 60, useNativeDriver: true }),
      ]),
      Animated.delay(duration),
      Animated.timing(opacity, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished) onHide();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [message, nonce]);

  if (!message) return null;

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      style={[
        styles.wrap,
        {
          opacity,
          transform: [
            {
              translateX: shake.interpolate({
                inputRange: [-1, 1],
                outputRange: [-8, 8],
              }),
            },
          ],
        },
      ]}
    >
      <Image
        source={require('../../../assets/characters/mimi/waving.png')}
        style={styles.mimi}
        resizeMode="contain"
      />
      <View style={styles.bubble}>
        <Text style={styles.text}>{message}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 14,
    right: 14,
    bottom: 96,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mimi: { width: 64, height: 64 },
  bubble: {
    flex: 1,
    padding: 14,
    borderRadius: radius.md,
    borderWidth: 2,
    borderColor: '#FFB000',
    backgroundColor: '#FFF3BF',
  },
  text: {
    fontSize: type.body,
    lineHeight: 25,
    fontWeight: '800',
    color: palette.ink,
  },
});
