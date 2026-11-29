import React, { useState } from 'react';
import { Image, View, StyleSheet } from 'react-native';
import Icon from './Icon';
import { colors } from '../../theme';

/**
 * Product photo so items can be checked by picture, not by reading.
 * Falls back to a neutral food icon when there is no photo or it fails to load.
 */
export default function ProductThumb({
  uri,
  size = 56,
}: {
  uri?: string | null;
  size?: number;
}) {
  const [failed, setFailed] = useState(false);
  const box = {
    width: size,
    height: size,
    borderRadius: Math.round(size * 0.22),
  };

  if (!uri || failed) {
    return (
      <View style={[styles.base, styles.fallback, box]}>
        <Icon
          name="fast-food-outline"
          size={Math.round(size * 0.45)}
          color={colors.textMuted}
        />
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      style={[styles.base, box]}
      resizeMode="cover"
      onError={() => setFailed(true)}
      accessibilityIgnoresInvertColors
    />
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: '#F3F4F6',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
