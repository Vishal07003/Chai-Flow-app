import React, { forwardRef } from 'react';
import {
  Platform,
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  TextInputProps,
  TextProps,
} from 'react-native';

/**
 * App-wide font. React Native has no global default font, so every screen imports
 * Text / TextInput from here instead of 'react-native'.
 * Android: "Noto Sans" is registered in MainApplication.kt (res/font/noto_sans.xml,
 * Latin + ₹). Hindi glyphs fall back to the system's Noto Sans Devanagari.
 * iOS: uses the system font until the Noto files are added to the Xcode project.
 */
export const FONT_FAMILY = Platform.OS === 'android' ? 'Noto Sans' : undefined;

const styles = StyleSheet.create({ font: { fontFamily: FONT_FAMILY } });

export const Text = forwardRef<RNText, TextProps>((props, ref) => (
  <RNText ref={ref} {...props} style={[styles.font, props.style]} />
));
Text.displayName = 'Text';
// Same name as a type, so existing `useRef<Text>` / `useRef<TextInput>` keep compiling.
export type Text = RNText;

export const TextInput = forwardRef<RNTextInput, TextInputProps>(
  (props, ref) => (
    <RNTextInput ref={ref} {...props} style={[styles.font, props.style]} />
  ),
);
TextInput.displayName = 'TextInput';
export type TextInput = RNTextInput;
