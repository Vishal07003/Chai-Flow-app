import React, { useEffect, useState } from 'react';
import {
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Switch,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../../components/common/AppText';
import Icon from '../../components/common/Icon';
import ScreenHeader from '../../components/common/ScreenHeader';
import TimePickerModal from '../../components/common/TimePickerModal';
import { orderService } from '../../services/order.service';
import { useT, LanguagePicker } from '../../i18n/LanguageContext';
import { LANGUAGES, StringKey } from '../../i18n/strings';
import { AppToast } from '../../utils/toast';
import { colors } from '../../theme';

type TimeKey =
  | 'order_generation_time'
  | 'owner_notification_time'
  | 'partner_notification_time';

/** "06:05:00" -> "6:05 AM" */
const showTime = (hms: string) => {
  const [h = 0, m = 0] = hms.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${
    h < 12 ? 'AM' : 'PM'
  }`;
};

/** Owner settings: language, and the daily-order automation (the only settings the server stores). */
export default function SettingsScreen() {
  const { t, lang, setLang } = useT();
  const [langOpen, setLangOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<TimeKey | null>(null);
  const [form, setForm] = useState({
    order_generation_time: '06:00:00',
    owner_notification_time: '06:05:00',
    partner_notification_time: '06:10:00',
    owner_notification_enabled: true,
    partner_notification_enabled: true,
    timezone: 'Asia/Kolkata',
  });

  useEffect(() => {
    orderService
      .getGlobalRecurringSettings()
      .then(d =>
        setForm(f => ({
          ...f,
          ...Object.fromEntries(
            Object.entries(d || {}).filter(([k, v]) => k in f && v != null),
          ),
        })),
      )
      .catch(err => AppToast.error('', err?.message || t('home.loadFailed')))
      .finally(() => setLoading(false));
  }, [t]);

  const save = async () => {
    if (
      form.owner_notification_time < form.order_generation_time ||
      form.partner_notification_time < form.order_generation_time
    ) {
      AppToast.error('', t('set.orderBefore'));
      return;
    }
    setSaving(true);
    try {
      await orderService.updateGlobalRecurringSettings(form);
      AppToast.success(t('set.saved'));
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setSaving(false);
    }
  };

  const timeRows: Array<{
    key: TimeKey;
    label: StringKey;
    toggle?: 'owner_notification_enabled' | 'partner_notification_enabled';
  }> = [
    { key: 'order_generation_time', label: 'set.genTime' },
    {
      key: 'owner_notification_time',
      label: 'set.ownerReminder',
      toggle: 'owner_notification_enabled',
    },
    {
      key: 'partner_notification_time',
      label: 'set.partnerReminder',
      toggle: 'partner_notification_enabled',
    },
  ];

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <ScreenHeader title={t('more.settings')} showBack hideBell />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.group}>
          <TouchableOpacity
            style={styles.row}
            onPress={() => setLangOpen(true)}
            accessibilityRole="button"
          >
            <Icon
              name="language-outline"
              size={24}
              color={colors.textPrimary}
            />
            <Text style={styles.rowLabel}>{t('profile.language')}</Text>
            <Text style={styles.rowValue}>
              {LANGUAGES.find(l => l.code === lang)?.name}
            </Text>
            <Icon name="chevron-forward" size={20} color={colors.textMuted} />
          </TouchableOpacity>
        </View>

        <Text style={styles.groupTitle}>{t('set.automation')}</Text>
        <Text style={styles.hint}>{t('set.automationHint')}</Text>
        {loading ? (
          <ActivityIndicator style={styles.loader} color={colors.primary} />
        ) : (
          <View style={styles.group}>
            {timeRows.map((r, i) => {
              const enabled = r.toggle ? form[r.toggle] : true;
              return (
                <View key={r.key} style={[styles.row, i > 0 && styles.divider]}>
                  <Text style={[styles.rowLabel, !enabled && styles.muted]}>
                    {t(r.label)}
                  </Text>
                  <TouchableOpacity
                    style={[styles.timeButton, !enabled && styles.dim]}
                    onPress={() => setPicker(r.key)}
                    disabled={!enabled}
                    accessibilityRole="button"
                  >
                    <Text style={styles.timeText}>{showTime(form[r.key])}</Text>
                  </TouchableOpacity>
                  {r.toggle ? (
                    <Switch
                      value={enabled}
                      onValueChange={v =>
                        setForm(f => ({ ...f, [r.toggle!]: v }))
                      }
                      trackColor={{
                        false: '#D1D5DB',
                        true: colors.primaryLight,
                      }}
                      thumbColor={enabled ? colors.primary : '#F9FAFB'}
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.primary, (saving || loading) && styles.dim]}
          onPress={save}
          disabled={saving || loading}
          accessibilityRole="button"
        >
          {saving ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.primaryText}>{t('profile.save')}</Text>
          )}
        </TouchableOpacity>
      </View>

      <TimePickerModal
        visible={picker !== null}
        title={picker ? t(timeRows.find(r => r.key === picker)!.label) : ''}
        initialTime={picker ? form[picker] : undefined}
        onClose={() => setPicker(null)}
        onSelectTime={value => {
          if (picker) setForm(f => ({ ...f, [picker]: value }));
          setPicker(null);
        }}
      />
      <LanguagePicker
        visible={langOpen}
        current={lang}
        onPick={next => {
          setLang(next);
          setLangOpen(false);
        }}
        onClose={() => setLangOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  content: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 32 },
  loader: { marginTop: 24 },
  groupTitle: {
    marginTop: 28,
    fontSize: 18,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  hint: {
    marginTop: 4,
    marginBottom: 10,
    fontSize: 15,
    lineHeight: 21,
    color: colors.textSecondary,
  },
  group: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 16,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  rowLabel: { flex: 1, fontSize: 17, color: colors.textPrimary },
  rowValue: { fontSize: 16, color: colors.textSecondary },
  muted: { color: colors.textSecondary },
  timeButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  timeText: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  dim: { opacity: 0.5 },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  primary: {
    height: 60,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryText: { fontSize: 19, fontWeight: '700', color: colors.white },
});
