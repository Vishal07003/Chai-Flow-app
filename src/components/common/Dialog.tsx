import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Pressable,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Text } from './AppText';
import Icon from './Icon';
import SpeakButton from './SpeakButton';
import { useT } from '../../i18n/LanguageContext';
import { colors } from '../../theme';

export type DialogTone = 'info' | 'success' | 'warning' | 'danger';

export interface DialogAction {
  label: string;
  kind?: 'primary' | 'danger' | 'secondary';
  onPress?: () => void;
  loading?: boolean;
  disabled?: boolean;
}

const TONES: Record<
  DialogTone,
  { icon: string; color: string; bg: string; button: string }
> = {
  info: {
    icon: 'information-circle-outline',
    color: colors.primary,
    bg: colors.primaryBg,
    button: colors.primary,
  },
  success: {
    icon: 'checkmark-circle-outline',
    color: colors.primary,
    bg: colors.primaryBg,
    button: colors.primary,
  },
  warning: {
    icon: 'warning-outline',
    color: '#B45309',
    bg: '#FFFBEB',
    button: colors.primary,
  },
  danger: {
    icon: 'alert-circle-outline',
    color: '#B91C1C',
    bg: '#FEF2F2',
    button: '#B91C1C',
  },
};

/**
 * The one dialog design used everywhere (alerts, confirmations, custom dialogs):
 * icon in a soft tinted circle, title, message, a speaker to hear it, and big
 * full-width buttons stacked (main action first) so they are easy to hit.
 */
export function DialogView({
  visible,
  tone = 'info',
  icon,
  title,
  message,
  actions,
  onDismiss,
  children,
}: {
  visible: boolean;
  tone?: DialogTone;
  icon?: string;
  title?: string;
  message?: string;
  actions: DialogAction[];
  /** Back button / tap outside. Omit to make the dialog non-dismissible. */
  onDismiss?: () => void;
  children?: React.ReactNode;
}) {
  const look = TONES[tone];
  const heading = title || message || '';
  const body = title ? message : undefined;
  const busy = actions.some(a => a.loading);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => !busy && onDismiss?.()}
    >
      <View style={styles.root}>
        <Pressable
          style={styles.backdrop}
          onPress={() => !busy && onDismiss?.()}
          accessibilityLabel="Close"
        />
        <View style={styles.card} accessibilityViewIsModal>
          <View style={styles.topRow}>
            <View style={[styles.iconCircle, { backgroundColor: look.bg }]}>
              <Icon name={icon || look.icon} size={28} color={look.color} />
            </View>
            <SpeakButton text={[title, message].filter(Boolean).join('. ')} />
          </View>

          {heading ? <Text style={styles.title}>{heading}</Text> : null}
          {body ? <Text style={styles.message}>{body}</Text> : null}
          {children ? <View style={styles.extra}>{children}</View> : null}

          <View style={styles.actions}>
            {actions.map((a, i) => {
              const filled = a.kind !== 'secondary';
              const bg =
                a.kind === 'danger' ? TONES.danger.button : look.button;
              return (
                <TouchableOpacity
                  key={`${a.label}-${i}`}
                  style={[
                    styles.button,
                    filled ? { backgroundColor: bg } : styles.secondary,
                    (a.disabled || (busy && !a.loading)) && styles.dim,
                  ]}
                  onPress={a.onPress}
                  disabled={a.disabled || busy}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityState={{
                    disabled: a.disabled || busy,
                    busy: a.loading,
                  }}
                >
                  {a.loading ? (
                    <ActivityIndicator
                      color={filled ? colors.white : colors.primary}
                    />
                  ) : (
                    <Text
                      style={[
                        styles.buttonText,
                        !filled && styles.secondaryText,
                      ]}
                    >
                      {a.label}
                    </Text>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* appAlert: same arguments as React Native's Alert.alert, custom look. */

export interface AlertButton {
  text?: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

interface AlertRequest {
  title: string;
  message?: string;
  buttons?: AlertButton[];
  options?: { cancelable?: boolean; tone?: DialogTone; icon?: string };
}

let show: ((req: AlertRequest) => void) | null = null;
const pending: AlertRequest[] = [];

/** Drop-in for Alert.alert(title, message, buttons, options) with the app's dialog design. */
export function appAlert(
  title: string,
  message?: string,
  buttons?: AlertButton[],
  options?: AlertRequest['options'],
) {
  const req = { title, message, buttons, options };
  if (show) show(req);
  else pending.push(req);
}

/** Mount once near the app root (inside LanguageProvider). Shows appAlert dialogs one at a time. */
export function DialogHost() {
  const { t } = useT();
  const [queue, setQueue] = useState<AlertRequest[]>([]);

  useEffect(() => {
    show = req => setQueue(q => [...q, req]);
    if (pending.length) setQueue(q => [...q, ...pending.splice(0)]);
    return () => {
      show = null;
    };
  }, []);

  const current = queue[0];
  const close = (after?: () => void) => {
    setQueue(q => q.slice(1));
    after?.(); // like the native alert: the dialog closes, then the handler runs
  };

  if (!current) return null;
  const buttons = current.buttons?.length
    ? current.buttons
    : [{ text: t('common.ok') }];
  const cancel = buttons.find(b => b.style === 'cancel');
  const ordered = [
    ...buttons.filter(b => b.style !== 'cancel'),
    ...(cancel ? [cancel] : []),
  ];
  const tone: DialogTone =
    current.options?.tone ??
    (buttons.some(b => b.style === 'destructive') ? 'danger' : 'info');

  return (
    <DialogView
      visible
      tone={tone}
      icon={current.options?.icon}
      title={current.title}
      message={current.message}
      onDismiss={
        cancel || current.options?.cancelable !== false
          ? () => close(cancel?.onPress)
          : undefined
      }
      actions={ordered.map(b => ({
        label:
          b.text ||
          (b.style === 'cancel' ? t('common.cancel') : t('common.ok')),
        kind:
          b.style === 'destructive'
            ? 'danger'
            : b.style === 'cancel'
            ? 'secondary'
            : 'primary',
        onPress: () => close(b.onPress),
      }))}
    />
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(17, 24, 39, 0.45)',
  },
  card: {
    alignSelf: 'center',
    width: '100%',
    maxWidth: 420,
    padding: 24,
    borderRadius: 20,
    backgroundColor: colors.white,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  iconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 20,
    lineHeight: 27,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  message: {
    marginTop: 8,
    fontSize: 16,
    lineHeight: 23,
    color: colors.textSecondary,
  },
  extra: {
    marginTop: 16,
  },
  actions: {
    marginTop: 24,
    gap: 10,
  },
  button: {
    height: 56,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  secondary: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  dim: {
    opacity: 0.6,
  },
  buttonText: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.white,
  },
  secondaryText: {
    color: colors.textPrimary,
    fontWeight: '600',
  },
});
