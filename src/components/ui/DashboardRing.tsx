import React from 'react';
import { View, Text } from 'react-native';
import { bengaliNumber } from '../../utils/bengaliNumber';

export default function DashboardRing({ value, size = 88 }: { value: number; size?: number }) {
  const percent = Number.isFinite(value) ? Math.max(0, Math.min(100, Math.round(value))) : 0;
  const radius = size / 2 - 6;
  return <View accessible accessibilityLabel={`অগ্রগতি ${bengaliNumber(percent)} শতাংশ`} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
    <View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 10, borderColor: '#E5DDF4' }} />
    {Array.from({ length: percent }, (_, i) => {
      const angle = (i + 0.5) * Math.PI / 50 - Math.PI / 2;
      return <View key={i} pointerEvents="none" style={{ position: 'absolute', width: 10, height: Math.ceil(radius * Math.PI / 50) + 1, backgroundColor: '#7653BD', left: size / 2 + radius * Math.cos(angle) - 5, top: size / 2 + radius * Math.sin(angle) - (Math.ceil(radius * Math.PI / 50) + 1) / 2, transform: [{ rotate: `${(i + 0.5) * 3.6 - 90}deg` }] }} />;
    })}
    <Text style={{ color: '#5B3D9C', fontSize: 20, fontWeight: '900' }}>{bengaliNumber(percent)}%</Text>
  </View>;
}
