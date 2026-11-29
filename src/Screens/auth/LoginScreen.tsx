import React, { useState } from 'react';
import {
  View,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
  StatusBar,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Vibration,
} from 'react-native';
import { Text, TextInput } from '../../components/common/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import BrandHeader from '../../components/common/BrandHeader';
import SpeakButton from '../../components/common/SpeakButton';
import { useApp } from '../../context/AppContext';
import { authService } from '../../services/auth.service';
import { validation } from '../../utils/validation';
import { AppToast } from '../../utils/toast';
import { useT } from '../../i18n/LanguageContext';
import { colors } from '../../theme';
import { authStyles as s } from './authStyles';

interface LoginScreenProps {
  navigation?: any;
}

const PHONE_LENGTH = 10;

export default function LoginScreen({ navigation }: LoginScreenProps) {
  const { setUserMobile } = useApp();
  const { t } = useT();
  const [phone, setPhone] = useState('');
  const [focused, setFocused] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const digits = phone.replace(/\D/g, '').slice(0, PHONE_LENGTH);
  const isComplete = digits.length === PHONE_LENGTH;

  const fail = (message: string) => {
    Vibration.vibrate(300); // felt, not read
    AppToast.error('', message);
  };

  const handleSendOtp = async () => {
    if (!validation.isValidPhone(digits)) {
      fail(t('login.invalidPhone'));
      return;
    }

    const formatted = `+91 ${digits}`;
    setUserMobile(formatted);

    setIsLoading(true);
    try {
      // Backend verifies registration and dispatches 6-digit OTP strictly via SMS
      const res = await authService.requestOtp(digits);
      if (res.success && res.session_id) {
        AppToast.success(t('login.codeSent'), formatted);
        navigation?.navigate('VerifyOtp', {
          phone: digits,
          sessionId: res.session_id,
          cooldownSeconds: res.cooldown_seconds || 60,
        });
      } else {
        fail(res.message || t('login.sendFailed'));
      }
    } catch (err: any) {
      fail(err?.message || t('login.sendFailed'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.screen}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.background} />
      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          <BrandHeader />

          <Text style={s.title}>{t('login.title')}</Text>
          <Text style={s.subtitle}>{t('login.subtitle')}</Text>

          <View style={s.labelRow}>
            <Text style={s.label}>{t('login.phoneLabel')}</Text>
            <SpeakButton text={t('login.phoneHelp')} />
          </View>

          <View style={[s.field, focused && s.fieldFocused]}>
            <Text style={styles.prefix}>+91</Text>
            <View style={styles.divider} />
            <TextInput
              style={styles.input}
              value={digits}
              onChangeText={setPhone}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              keyboardType="number-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              maxLength={PHONE_LENGTH}
              placeholder="00000 00000"
              placeholderTextColor={colors.borderDark}
              editable={!isLoading}
              autoFocus
              accessibilityLabel={t('login.phoneLabel')}
              returnKeyType="done"
              onSubmitEditing={isComplete ? handleSendOtp : undefined}
            />
          </View>

          {/* 10 thin segments fill as digits are typed: "complete" is visible without reading */}
          <View
            style={styles.progress}
            importantForAccessibility="no-hide-descendants"
          >
            {Array.from({ length: PHONE_LENGTH }).map((_, i) => (
              <View
                key={i}
                style={[styles.segment, i < digits.length && styles.segmentOn]}
              />
            ))}
          </View>
        </ScrollView>

        {/* Primary action sits at the bottom, in thumb reach, above the keyboard */}
        <View style={s.footer}>
          <TouchableOpacity
            style={[s.primary, (!isComplete || isLoading) && s.primaryDisabled]}
            activeOpacity={0.85}
            onPress={handleSendOtp}
            disabled={isLoading}
            accessibilityRole="button"
            accessibilityLabel={t('login.continue')}
            accessibilityState={{ disabled: !isComplete, busy: isLoading }}
          >
            {isLoading ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={s.primaryText}>{t('login.continue')}</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  prefix: {
    fontSize: 22,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  divider: {
    width: 1,
    alignSelf: 'stretch',
    marginVertical: 14,
    marginHorizontal: 14,
    backgroundColor: colors.border,
  },
  input: {
    flex: 1,
    fontSize: 24,
    fontWeight: '600',
    letterSpacing: 1.5,
    color: colors.textPrimary,
    paddingVertical: 0,
    fontVariant: ['tabular-nums'],
  },
  progress: {
    flexDirection: 'row',
    gap: 4,
    marginTop: 10,
  },
  segment: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  segmentOn: {
    backgroundColor: colors.primary,
  },
});
