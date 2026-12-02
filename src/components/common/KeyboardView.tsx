import React from 'react';
import { KeyboardAvoidingView, StyleSheet } from 'react-native';

/**
 * Keeps its children above the keyboard. Android 15+ draws edge-to-edge, so `adjustResize`
 * no longer shrinks the window. 'padding' only adds the part the keyboard really covers,
 * so it adds nothing where the window still resizes.
 *
 * App.tsx wraps every screen in one. A <Modal> is a separate window: put one directly
 * inside each Modal that has a text input (Sheet already does).
 * Keep it unstyled: 'padding' overrides paddingBottom, so style a child instead.
 */
export default function KeyboardView({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <KeyboardAvoidingView behavior="padding" style={styles.fill}>
      {children}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
