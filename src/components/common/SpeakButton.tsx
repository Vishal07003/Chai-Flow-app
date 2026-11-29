import React from 'react';
import { TouchableOpacity, StyleSheet } from 'react-native';
import Icon from './Icon';
import { useT } from '../../i18n/LanguageContext';
import { canSpeak } from '../../i18n/speak';
import { colors } from '../../theme';

/** Speaker icon that reads `text` aloud in the app language. Renders nothing if the phone can't speak. */
export default function SpeakButton({
  text,
  size = 24,
}: {
  text: string;
  size?: number;
}) {
  const { t, say } = useT();
  if (!canSpeak) return null;
  return (
    <TouchableOpacity
      style={styles.button}
      onPress={() => say(text)}
      activeOpacity={0.6}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('common.speak')}
    >
      <Icon name="volume-medium-outline" size={size} color={colors.primary} />
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  // 48 visible + 8 hitSlop each side = 64dp touch area, without a decorative blob.
  button: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
