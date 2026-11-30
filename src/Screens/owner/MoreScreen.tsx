import React, { useState } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Text } from '../../components/common/AppText';
import Icon from '../../components/common/Icon';
import ScreenHeader from '../../components/common/ScreenHeader';
import { appAlert } from '../../components/common/Dialog';
import { useApp } from '../../context/AppContext';
import { useT, LanguagePicker } from '../../i18n/LanguageContext';
import { LANGUAGES, StringKey } from '../../i18n/strings';
import { colors } from '../../theme';

type Row = {
  icon: string;
  label: StringKey;
  route?: string;
  value?: string;
  onPress?: () => void;
};

/** Owner "More": everything that isn't a daily task, as two plain lists. */
export default function MoreScreen() {
  const navigation = useNavigation<any>();
  const { userProfile, logout } = useApp();
  const { t, lang, setLang } = useT();
  const [langOpen, setLangOpen] = useState(false);

  const business: Row[] = [
    { icon: 'cube-outline', label: 'more.products', route: 'Products' },
    { icon: 'bicycle-outline', label: 'more.partners', route: 'Delivery' },
    { icon: 'repeat', label: 'more.schedules', route: 'DailySchedule' },
    { icon: 'cart-outline', label: 'more.counterBill', route: 'QuickBilling' },
    { icon: 'receipt-outline', label: 'more.bills', route: 'Invoices' },
    { icon: 'bar-chart-outline', label: 'more.reports', route: 'Reports' },
  ];
  const app: Row[] = [
    {
      icon: 'language-outline',
      label: 'profile.language',
      value: LANGUAGES.find(l => l.code === lang)?.name,
      onPress: () => setLangOpen(true),
    },
    {
      icon: 'notifications-outline',
      label: 'profile.notifications',
      route: 'Notifications',
    },
    { icon: 'settings-outline', label: 'more.settings', route: 'Settings' },
    { icon: 'person-outline', label: 'profile.title', route: 'Profile' },
  ];

  const name =
    userProfile.fullName || userProfile.businessName || 'Basant Foods';
  const initials = name
    .split(/\s+/)
    .map(w => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const confirmLogout = () =>
    appAlert(t('logout.title'), t('logout.confirm'), [
      { text: t('logout.no'), style: 'cancel' },
      { text: t('logout.yes'), style: 'destructive', onPress: () => logout() },
    ]);

  const renderGroup = (title: StringKey, rows: Row[]) => (
    <>
      <Text style={styles.groupTitle}>{t(title)}</Text>
      <View style={styles.group}>
        {rows.map((r, i) => (
          <TouchableOpacity
            key={r.label}
            style={[styles.row, i > 0 && styles.divider]}
            onPress={r.onPress ?? (() => navigation.navigate(r.route!))}
            accessibilityRole="button"
          >
            <Icon name={r.icon} size={24} color={colors.textPrimary} />
            <Text style={styles.rowLabel}>{t(r.label)}</Text>
            {r.value ? <Text style={styles.rowValue}>{r.value}</Text> : null}
            <Icon name="chevron-forward" size={20} color={colors.textMuted} />
          </TouchableOpacity>
        ))}
      </View>
    </>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenHeader title={t('tab.more')} />
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity
          style={styles.identity}
          onPress={() => navigation.navigate('Profile')}
          activeOpacity={0.7}
        >
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.flex}>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            {userProfile.phone ? (
              <Text style={styles.phone}>{userProfile.phone}</Text>
            ) : null}
          </View>
        </TouchableOpacity>

        {renderGroup('more.business', business)}
        {renderGroup('more.app', app)}

        <TouchableOpacity
          style={[styles.group, styles.row, styles.logout]}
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
    paddingVertical: 12,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 20, fontWeight: '700', color: colors.primary },
  name: { fontSize: 20, fontWeight: '700', color: colors.textPrimary },
  phone: {
    marginTop: 2,
    fontSize: 15,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  groupTitle: {
    marginTop: 24,
    marginBottom: 8,
    fontSize: 15,
    fontWeight: '600',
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
    gap: 14,
    minHeight: 60,
    paddingHorizontal: 16,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  rowLabel: { flex: 1, fontSize: 17, color: colors.textPrimary },
  rowValue: { fontSize: 16, color: colors.textSecondary },
  logout: { marginTop: 24 },
  danger: { color: colors.danger, fontWeight: '600' },
});
