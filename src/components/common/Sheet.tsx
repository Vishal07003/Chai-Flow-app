import React from 'react';
import {
  Modal,
  View,
  Pressable,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { Text } from './AppText';
import KeyboardView from './KeyboardView';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../theme';

/** Bottom sheet: title row (+ optional right accessory), content, tap backdrop or back to close. */
export default function Sheet({
  visible,
  title,
  accessory,
  onClose,
  scroll = false,
  children,
}: {
  visible: boolean;
  title: string;
  accessory?: React.ReactNode;
  onClose: () => void;
  /** Set for forms, so every field stays reachable above the keyboard. Not for lists. */
  scroll?: boolean;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardView>
      <View style={styles.root}>
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityLabel="Close"
        />
        <View
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}
        >
          <View style={styles.grabber} />
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            {accessory}
          </View>
          {scroll ? (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
          ) : (
            children
          )}
        </View>
      </View>
      </KeyboardView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(17, 24, 39, 0.4)',
  },
  sheet: {
    backgroundColor: colors.white,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    maxHeight: '88%',
  },
  grabber: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginTop: 10,
    backgroundColor: colors.border,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 56,
    marginTop: 4,
  },
  title: {
    flex: 1,
    fontSize: 21,
    fontWeight: '700',
    color: colors.textPrimary,
  },
});
