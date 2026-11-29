import React from 'react';
import {
  View,
  Image,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { Text } from './AppText';
import Icon from './Icon';
import { useT } from '../../i18n/LanguageContext';
import { LANGUAGES } from '../../i18n/strings';
import { colors } from '../../theme';

const LOGO = require('../../assets/images/basant-logo.png');

/**
 * Auth top bar: small logo (or back arrow) on the left, language switch on the right.
 * The switch is labelled in the *other* language's own script, so a reader of
 * that language can always find it.
 */
export default function BrandHeader({ onBack }: { onBack?: () => void }) {
  const { lang, setLang, t } = useT();
  const other = LANGUAGES.find(l => l.code !== lang) ?? LANGUAGES[0];

  return (
    <View style={styles.bar}>
      {onBack ? (
        <TouchableOpacity
          onPress={onBack}
          style={styles.back}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('otp.changeNumber')}
        >
          <Icon name="arrow-back" size={26} color={colors.textPrimary} />
        </TouchableOpacity>
      ) : (
        <Image
          source={LOGO}
          style={styles.logo}
          resizeMode="contain"
          accessibilityLabel="Basant Foods"
        />
      )}
      <TouchableOpacity
        onPress={() => setLang(other.code)}
        style={styles.lang}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityLabel={`${t('login.changeLanguage')}: ${other.name}`}
      >
        <Text style={styles.langText}>{other.name}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  logo: {
    height: 44,
    width: 52,
  },
  back: {
    width: 48,
    height: 48,
    marginLeft: -12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lang: {
    minHeight: 48,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  langText: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.textPrimary,
  },
});
