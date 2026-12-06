import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { palette } from '../../theme/theme';

type Props = {
  /** 0 - 100 */
  value: number;
  /** Total number of steps; draws a small dot per step so children see "how far". */
  steps?: number;
  accessibilityLabel?: string;
};

/** Animated progress bar with optional step dots. Replaces the static 8px bar. */
export default function ProgressBar({ value, steps, accessibilityLabel }: Props) {
  const clamped = Math.max(0, Math.min(100, value));
  const anim = useRef(new Animated.Value(clamped)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: clamped,
      duration: 420,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false, // animating width cannot use the native driver
    }).start();
  }, [anim, clamped]);

  const width = anim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped) }}
    >
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { width }]} />
      </View>
      {steps && steps > 1 && steps <= 20 ? (
        <View style={styles.dots} pointerEvents="none">
          {Array.from({ length: steps }).map((_, i) => (
            <View
              key={i}
              style={[
                styles.dot,
                (i + 1) / steps <= clamped / 100 && styles.dotDone,
              ]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 14,
    overflow: 'hidden',
    borderRadius: 7,
    backgroundColor: '#E5E1E8',
  },
  fill: { height: '100%', borderRadius: 7, backgroundColor: palette.brand },
  dots: {
    marginTop: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#D9D2DE' },
  dotDone: { backgroundColor: palette.brand },
});
