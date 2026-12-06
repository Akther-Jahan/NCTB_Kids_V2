import React from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { palette, radius, type } from '../../theme/theme';
import Button from './Button';

type Props = {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  /** The friendly/safe choice (e.g. "keep learning"). Highlighted and focused first. */
  onCancel: () => void;
  onConfirm: () => void;
};

/** In-app confirmation with Mimi. Use instead of Alert.alert for learners. */
export default function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel,
  cancelLabel,
  onCancel,
  onConfirm,
}: Props) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <Pressable style={styles.backdrop} onPress={onCancel} accessibilityLabel={cancelLabel}>
        {/* Inner Pressable stops taps on the card from closing the sheet */}
        <Pressable style={styles.card} onPress={() => undefined}>
          <Image
            source={require('../../../assets/characters/mimi/waving.png')}
            style={styles.mimi}
            resizeMode="contain"
          />
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          <Text style={styles.message}>{message}</Text>

          <View style={styles.actions}>
            <Button label={cancelLabel} onPress={onCancel} variant="primary" size="large" />
            <Button label={confirmLabel} onPress={onConfirm} variant="secondary" />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(32, 28, 34, 0.55)',
  },
  card: {
    width: '100%',
    maxWidth: 420,
    padding: 22,
    alignItems: 'center',
    borderRadius: radius.lg,
    backgroundColor: palette.card,
  },
  mimi: { width: 110, height: 110 },
  title: {
    marginTop: 4,
    fontSize: type.title,
    fontWeight: '900',
    textAlign: 'center',
    color: palette.ink,
  },
  message: {
    marginTop: 8,
    fontSize: type.body,
    lineHeight: 26,
    fontWeight: '700',
    textAlign: 'center',
    color: palette.inkSoft,
  },
  actions: { alignSelf: 'stretch', marginTop: 20, gap: 10 },
});
