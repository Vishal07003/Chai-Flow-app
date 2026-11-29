import React, { useState, useEffect, useRef } from 'react';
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

interface VerifyOtpScreenProps {
  navigation?: any;
  route?: any;
}

const OTP_LENGTH = 6;

export default function VerifyOtpScreen({
  navigation,
  route,
}: VerifyOtpScreenProps) {
  const { userMobile, loginWithVerifiedUser } = useApp();
  const { t } = useT();
  const phone =
    route?.params?.phone || userMobile.replace(/\D/g, '').slice(-10);
  const initialSessionId = route?.params?.sessionId || '';
  const initialCooldown = route?.params?.cooldownSeconds || 60;

  const [sessionId, setSessionId] = useState<string>(initialSessionId);
  const [otp, setOtp] = useState<string>('');
  const [isFocused, setIsFocused] = useState<boolean>(true);
  const [timer, setTimer] = useState<number>(initialCooldown);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [isResending, setIsResending] = useState<boolean>(false);
  const hiddenInputRef = useRef<TextInput | null>(null);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (timer > 0) {
      interval = setInterval(() => {
        setTimer(prev => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [timer]);

  // Focus input on mount
  useEffect(() => {
    const focusTimeout = setTimeout(() => {
      hiddenInputRef.current?.focus();
    }, 300);
    return () => clearTimeout(focusTimeout);
  }, []);

  const fail = (message: string) => {
    Vibration.vibrate(300);
    AppToast.error('', message);
  };

  const handleOtpChange = (text: string) => {
    const cleaned = text.replace(/[^0-9]/g, '').slice(0, OTP_LENGTH);
    setOtp(cleaned);
  };

  const handleVerify = async () => {
    if (!validation.isValidOtp(otp, OTP_LENGTH)) {
      fail(t('otp.help'));
      return;
    }

    setIsVerifying(true);
    try {
      // Calls unified verify endpoint; backend detects role and returns authenticated user
      const res = await authService.verifyOtpUnified(phone, otp, sessionId);
      if (res.success && res.user) {
        await loginWithVerifiedUser(res.user);
        AppToast.success(
          t('otp.welcome', {
            name: res.user.first_name || res.user.username,
          }),
        );
      } else {
        fail(t('otp.wrong'));
      }
    } catch (err: any) {
      fail(err?.message || t('otp.wrong'));
    } finally {
      setIsVerifying(false);
    }
  };

  const handleChangeNumber = () => {
    navigation?.goBack();
  };

  const handleResend = async () => {
    if (timer > 0 || isResending) return;

    setIsResending(true);
    try {
      const res = await authService.requestOtp(phone);
      if (res.success && res.session_id) {
        setSessionId(res.session_id);
        setTimer(res.cooldown_seconds || 60);
        setOtp('');
        hiddenInputRef.current?.focus();
        AppToast.success(t('login.codeSent'));
      } else {
        fail(res.message || t('otp.resendFailed'));
      }
    } catch (err: any) {
      fail(err?.message || t('otp.resendFailed'));
    } finally {
      setIsResending(false);
    }
  };

  const formatTimer = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  // Masked phone: +91 98XXX XX210
  const cleanPhone = phone.replace(/\D/g, '').slice(-10);
  const maskedPhone =
    cleanPhone.length === 10
      ? `+91 ${cleanPhone.slice(0, 2)}XXX XX${cleanPhone.slice(-3)}`
      : `+91 ${cleanPhone}`;

  const isComplete = otp.length === OTP_LENGTH;
  const canResend = timer === 0 && !isResending;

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
          <BrandHeader onBack={handleChangeNumber} />

          <Text style={s.title}>{t('otp.title')}</Text>
          <View style={styles.sentRow}>
            <Text style={[s.subtitle, styles.sentText]}>
              {t('otp.sentTo', { phone: maskedPhone })}
            </Text>
            <SpeakButton text={t('otp.help')} />
          </View>

          {/* 6 boxes drawn over one hidden input (keeps SMS auto-fill & paste working) */}
          <TouchableOpacity
            activeOpacity={1}
            onPress={() => hiddenInputRef.current?.focus()}
            style={styles.boxes}
            accessibilityLabel={t('otp.title')}
          >
            {Array.from({ length: OTP_LENGTH }).map((_, index) => {
              const digit = otp[index] || '';
              const isCurrent =
                isFocused && index === Math.min(otp.length, OTP_LENGTH - 1);
              return (
                <View
                  key={index}
                  style={[s.field, styles.box, isCurrent && s.fieldFocused]}
                >
                  <Text style={styles.digit}>{digit}</Text>
                </View>
              );
            })}
          </TouchableOpacity>

          <TextInput
            ref={hiddenInputRef}
            style={styles.hiddenInput}
            value={otp}
            onChangeText={handleOtpChange}
            onFocus={() => setIsFocused(true)}
            onBlur={() => setIsFocused(false)}
            keyboardType="number-pad"
            maxLength={OTP_LENGTH}
            textContentType="oneTimeCode"
            autoComplete={
              Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'
            }
            editable={!isVerifying}
            caretHidden={true}
            onSubmitEditing={isComplete ? handleVerify : undefined}
          />

          <TouchableOpacity
            onPress={handleResend}
            disabled={!canResend}
            style={styles.resend}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canResend }}
          >
            <Text style={[styles.resendText, !canResend && styles.resendMuted]}>
              {isResending
                ? t('otp.sending')
                : timer > 0
                ? t('otp.resendIn', { time: formatTimer(timer) })
                : t('otp.resend')}
            </Text>
          </TouchableOpacity>
        </ScrollView>

        <View style={s.footer}>
          <TouchableOpacity
            style={[
              s.primary,
              (!isComplete || isVerifying) && s.primaryDisabled,
            ]}
            onPress={handleVerify}
            activeOpacity={0.85}
            disabled={isVerifying || !isComplete}
            accessibilityRole="button"
            accessibilityLabel={t('otp.verify')}
            accessibilityState={{ disabled: !isComplete, busy: isVerifying }}
          >
            {isVerifying ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Text style={s.primaryText}>{t('otp.verify')}</Text>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  sentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sentText: {
    flex: 1,
  },
  boxes: {
    marginTop: 28,
    flexDirection: 'row',
    gap: 10,
  },
  box: {
    flex: 1,
    paddingHorizontal: 0,
    justifyContent: 'center',
  },
  digit: {
    fontSize: 26,
    fontWeight: '600',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  hiddenInput: {
    position: 'absolute',
    width: 1,
    height: 1,
    opacity: 0,
  },
  resend: {
    alignSelf: 'flex-start',
    minHeight: 48,
    justifyContent: 'center',
    marginTop: 16,
  },
  resendText: {
    fontSize: 17,
    fontWeight: '600',
    color: colors.primary,
  },
  resendMuted: {
    color: colors.textSecondary,
    fontWeight: '500',
  },
});
