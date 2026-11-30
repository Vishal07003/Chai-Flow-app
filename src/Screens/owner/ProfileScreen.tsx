import React, { useState } from 'react';
import {
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput } from '../../components/common/AppText';
import ScreenHeader from '../../components/common/ScreenHeader';
import { useApp } from '../../context/AppContext';
import { useT } from '../../i18n/LanguageContext';
import { StringKey } from '../../i18n/strings';
import { AppToast } from '../../utils/toast';
import { colors } from '../../theme';

type Field = 'fullName' | 'businessName' | 'email' | 'address';

/** Owner profile: name, business, email, address. Phone is the login and is shown read-only. */
export default function ProfileScreen({ navigation }: any) {
  const { userProfile, updateUserProfile } = useApp();
  const { t } = useT();
  const [form, setForm] = useState<Record<Field, string>>({
    fullName: userProfile.fullName || '',
    businessName: userProfile.businessName || '',
    email: userProfile.email || '',
    address: userProfile.address || '',
  });
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try {
      await updateUserProfile({
        fullName: form.fullName.trim(),
        businessName: form.businessName.trim(),
        email: form.email.trim(),
        address: form.address.trim(),
      });
      AppToast.success(t('profile.saved'));
      navigation.goBack();
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setSaving(false);
    }
  };

  const fields: Array<{
    key: Field;
    label: StringKey;
    keyboard?: 'email-address';
  }> = [
    { key: 'fullName', label: 'profile.name' },
    { key: 'businessName', label: 'profile.business' },
    { key: 'email', label: 'profile.email', keyboard: 'email-address' },
    { key: 'address', label: 'cust.address' },
  ];

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <ScreenHeader title={t('profile.title')} showBack hideBell />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.label}>{t('cust.phone')}</Text>
        <View style={[styles.input, styles.readOnly]}>
          <Text style={styles.readOnlyText}>{userProfile.phone}</Text>
        </View>
        <Text style={styles.hint}>{t('profile.phoneLogin')}</Text>

        {fields.map(f => (
          <View key={f.key}>
            <Text style={styles.label}>{t(f.label)}</Text>
            <TextInput
              style={styles.input}
              value={form[f.key]}
              onChangeText={v => setForm(s => ({ ...s, [f.key]: v }))}
              keyboardType={f.keyboard}
              autoCapitalize={f.keyboard ? 'none' : 'words'}
              accessibilityLabel={t(f.label)}
            />
          </View>
        ))}
      </ScrollView>
      <View style={styles.footer}>
        <TouchableOpacity
          style={[
            styles.primary,
            (saving || !form.fullName.trim()) && styles.dim,
          ]}
          onPress={save}
          disabled={saving || !form.fullName.trim()}
          accessibilityRole="button"
        >
          {saving ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.primaryText}>{t('profile.save')}</Text>
          )}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.white },
  content: { paddingHorizontal: 20, paddingBottom: 32 },
  label: {
    marginTop: 18,
    marginBottom: 6,
    fontSize: 15,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  hint: { marginTop: 6, fontSize: 14, color: colors.textSecondary },
  input: {
    height: 56,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderDark,
    fontSize: 18,
    color: colors.textPrimary,
    justifyContent: 'center',
  },
  readOnly: { backgroundColor: '#F3F4F6', borderColor: '#F3F4F6' },
  readOnlyText: {
    fontSize: 18,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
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
  dim: { opacity: 0.6 },
  primaryText: { fontSize: 19, fontWeight: '700', color: colors.white },
});
