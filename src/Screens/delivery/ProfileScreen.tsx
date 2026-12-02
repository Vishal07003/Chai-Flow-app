import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Text, TextInput } from '../../components/common/AppText';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Icon from '../../components/common/Icon';
import DeliveryHeader from '../../components/common/ScreenHeader';
import Sheet from '../../components/common/Sheet';
import { useApp } from '../../context/AppContext';
import deliveryService, {
  DeliveryPartnerProfile,
} from '../../services/delivery.service';
import offlineDeliveryService from '../../services/offlineDelivery.service';
import { useT, LanguagePicker } from '../../i18n/LanguageContext';
import { LANGUAGES } from '../../i18n/strings';
import { AppToast } from '../../utils/toast';
import { colors } from '../../theme';

import { appAlert } from '../../components/common/Dialog';
export default function ProfileScreen() {
  const navigation = useNavigation<any>();
  const { userProfile, updateUserProfile, logout } = useApp();
  const { t, lang, setLang } = useT();
  const [partner, setPartner] = useState<DeliveryPartnerProfile | null>(null);
  const [langOpen, setLangOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', emergency: '', area: '' });

  const load = useCallback(async () => {
    try {
      const partners = await deliveryService.getDeliveryPartners();
      setPartner(
        Array.isArray(partners) && partners.length > 0 ? partners[0] : null,
      );
    } catch {
      setPartner(null); // offline: fall back to the login profile below
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const name = partner?.name || userProfile.fullName || t('tab.profile');
  const phone = partner?.phone || userProfile.phone;
  const initials = name
    .split(/\s+/)
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const openEdit = () => {
    setForm({
      name,
      emergency: partner?.emergency_phone || '',
      area: partner?.location || '',
    });
    setEditOpen(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      if (partner?.id) {
        await deliveryService.updateDeliveryBoy(partner.id, {
          name: form.name.trim(),
          emergency_phone: form.emergency.trim(),
          location: form.area.trim(),
        });
      }
      await updateUserProfile({ fullName: form.name.trim() });
      setEditOpen(false);
      AppToast.success(t('profile.saved'));
      load();
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setSaving(false);
    }
  };

  const confirmLogout = async () => {
    const unsent = await offlineDeliveryService.getPendingCount();
    appAlert(
      t('logout.title'),
      unsent > 0 ? t('logout.unsent', { n: unsent }) : t('logout.confirm'),
      [
        { text: t('logout.no'), style: 'cancel' },
        {
          text: t('logout.yes'),
          style: 'destructive',
          onPress: () => logout(),
        },
      ],
    );
  };

  const rows: Array<{
    icon: string;
    label: string;
    value?: string;
    onPress: () => void;
  }> = [
    {
      icon: 'language-outline',
      label: t('profile.language'),
      value: LANGUAGES.find(l => l.code === lang)?.name,
      onPress: () => setLangOpen(true),
    },
    { icon: 'create-outline', label: t('profile.edit'), onPress: openEdit },
    {
      icon: 'notifications-outline',
      label: t('profile.notifications'),
      onPress: () => navigation.navigate('Notifications'),
    },
  ];

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <DeliveryHeader title={t('profile.title')} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.identity}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            {phone ? <Text style={styles.phone}>{phone}</Text> : null}
          </View>
        </View>

        <View style={styles.group}>
          {rows.map((r, i) => (
            <TouchableOpacity
              key={r.label}
              style={[styles.row, i > 0 && styles.rowDivider]}
              onPress={r.onPress}
              accessibilityRole="button"
            >
              <Icon name={r.icon} size={24} color={colors.textPrimary} />
              <Text style={styles.rowLabel}>{r.label}</Text>
              {r.value ? <Text style={styles.rowValue}>{r.value}</Text> : null}
              <Icon name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          style={[styles.group, styles.row]}
          onPress={confirmLogout}
          accessibilityRole="button"
        >
          <Icon name="log-out-outline" size={24} color={colors.danger} />
          <Text style={[styles.rowLabel, styles.danger]}>
            {t('profile.logout')}
          </Text>
        </TouchableOpacity>
      </ScrollView>

      <LanguagePicker
        visible={langOpen}
        current={lang}
        onPick={next => {
          setLang(next);
          setLangOpen(false);
        }}
        onClose={() => setLangOpen(false)}
      />

      <Sheet
        scroll
        visible={editOpen}
        title={t('profile.edit')}
        onClose={() => setEditOpen(false)}
      >
        {(
          [
            ['name', 'profile.name', 'default'],
            ['emergency', 'profile.emergency', 'phone-pad'],
            ['area', 'profile.area', 'default'],
          ] as const
        ).map(([key, label, keyboard]) => (
          <View key={key} style={styles.field}>
            <Text style={styles.fieldLabel}>{t(label)}</Text>
            <TextInput
              style={styles.input}
              value={form[key]}
              onChangeText={v => setForm(f => ({ ...f, [key]: v }))}
              keyboardType={keyboard}
              accessibilityLabel={t(label)}
            />
          </View>
        ))}
        <TouchableOpacity
          style={[styles.primary, (saving || !form.name.trim()) && styles.dim]}
          onPress={save}
          disabled={saving || !form.name.trim()}
          accessibilityRole="button"
        >
          {saving ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.primaryText}>{t('profile.save')}</Text>
          )}
        </TouchableOpacity>
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.white },
  content: { paddingHorizontal: 20, paddingBottom: 32 },
  identity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 16,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 24, fontWeight: '700', color: colors.primary },
  name: { fontSize: 22, fontWeight: '700', color: colors.textPrimary },
  phone: {
    marginTop: 2,
    fontSize: 16,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  group: {
    marginTop: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    paddingHorizontal: 16,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  rowLabel: { flex: 1, fontSize: 17, color: colors.textPrimary },
  rowValue: { fontSize: 16, color: colors.textSecondary },
  danger: { color: colors.danger, fontWeight: '600' },
  field: { marginBottom: 14 },
  fieldLabel: {
    marginBottom: 6,
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  input: {
    height: 56,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderDark,
    fontSize: 18,
    color: colors.textPrimary,
  },
  primary: {
    height: 60,
    marginTop: 6,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dim: { opacity: 0.6 },
  primaryText: { fontSize: 19, fontWeight: '700', color: colors.white },
});
