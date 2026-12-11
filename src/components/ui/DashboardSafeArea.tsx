import React from 'react';
import { Platform, StatusBar, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

export default function DashboardSafeArea({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const top = Math.max(insets.top, Platform.OS === 'android' ? Math.max(StatusBar.currentHeight ?? 0, 44) : 0);
  return <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.safe, { paddingTop: top }]}>{children}</SafeAreaView>;
}
const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: '#F6F3F8' } });
