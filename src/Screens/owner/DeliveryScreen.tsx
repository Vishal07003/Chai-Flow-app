import React, { useCallback, useState } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Text, TextInput } from '../../components/common/AppText';
import Icon from '../../components/common/Icon';
import ScreenHeader from '../../components/common/ScreenHeader';
import Sheet from '../../components/common/Sheet';
import { appAlert } from '../../components/common/Dialog';
import deliveryService, {
  DeliveryPartnerProfile,
} from '../../services/delivery.service';
import { useT } from '../../i18n/LanguageContext';
import { AppToast } from '../../utils/toast';
import { callPhone } from '../../utils/contact';
import { colors } from '../../theme';

type Form = { name: string; phone: string; emergency_phone: string };
const EMPTY: Form = { name: '', phone: '', emergency_phone: '' };

/** Owner's delivery partners: who they are, how busy they are, call / add / edit / remove. */
export default function DeliveryScreen() {
  const { t } = useT();
  const [partners, setPartners] = useState<DeliveryPartnerProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState<DeliveryPartnerProfile | 'new' | null>(
    null,
  );
  const [form, setForm] = useState<Form>(EMPTY);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await deliveryService.getDeliveryPartners();
      setPartners(Array.isArray(list) ? list : []);
    } catch (err: any) {
      AppToast.error('', err?.message || t('home.loadFailed'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const open = (p: DeliveryPartnerProfile | 'new') => {
    setForm(
      p === 'new'
        ? EMPTY
        : {
            name: p.name,
            phone: p.phone,
            emergency_phone: p.emergency_phone || '',
          },
    );
    setEditing(p);
  };

  const save = async () => {
    const phone = form.phone.replace(/\D/g, '').slice(-10);
    if (!form.name.trim() || phone.length !== 10) {
      AppToast.error('', t('partner.needPhone'));
      return;
    }
    setSaving(true);
    const data = {
      name: form.name.trim(),
      phone,
      emergency_phone: form.emergency_phone.trim(),
    };
    try {
      if (editing === 'new')
        await deliveryService.addDeliveryBoy({
          ...data,
          status: 'READY',
          is_active: true,
        });
      else if (editing)
        await deliveryService.updateDeliveryBoy(editing.id, data);
      setEditing(null);
      AppToast.success(t('partner.saved'));
      load();
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setSaving(false);
    }
  };

  const remove = (p: DeliveryPartnerProfile) =>
    appAlert(
      t('partner.remove'),
      t('partner.removeConfirm', { name: p.name }),
      [
        { text: t('logout.no'), style: 'cancel' },
        {
          text: t('partner.remove'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deliveryService.deleteDeliveryBoy(p.id);
              setEditing(null);
              AppToast.success(t('partner.removed'));
              load();
            } catch (err: any) {
              AppToast.error('', err?.message || t('toast.failed'));
            }
          },
        },
      ],
    );

  const renderRow = ({ item }: { item: DeliveryPartnerProfile }) => {
    const open_ = item.active_deliveries_count || 0;
    return (
      <TouchableOpacity
        style={styles.row}
        onPress={() => open(item)}
        activeOpacity={0.7}
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {item.name.slice(0, 1).toUpperCase()}
          </Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.name} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={[styles.meta, open_ > 0 && styles.busy]}>
            {open_ > 0 ? t('partner.active', { n: open_ }) : t('partner.free')}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.callButton}
          onPress={() => callPhone(item.phone)}
          accessibilityRole="button"
          accessibilityLabel={`${t('common.call')} ${item.name}`}
        >
          <Icon name="call-outline" size={22} color={colors.primary} />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  const existing = editing && editing !== 'new' ? editing : null;

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'left', 'right']}>
      <ScreenHeader
        title={t('more.partners')}
        subtitle={t('partner.count', { n: partners.length })}
        showBack
        hideBell
      />
      {loading ? (
        <ActivityIndicator
          style={styles.loader}
          size="large"
          color={colors.primary}
        />
      ) : (
        <FlatList
          data={partners}
          keyExtractor={p => String(p.id)}
          renderItem={renderRow}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              colors={[colors.primary]}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>{t('partner.none')}</Text>
          }
        />
      )}

      <TouchableOpacity
        style={styles.fab}
        onPress={() => open('new')}
        activeOpacity={0.85}
        accessibilityRole="button"
      >
        <Icon name="person-add-outline" size={22} color={colors.white} />
        <Text style={styles.fabText}>{t('partner.add')}</Text>
      </TouchableOpacity>

      <Sheet
        scroll
        visible={editing !== null}
        title={existing ? t('partner.edit') : t('partner.add')}
        onClose={() => !saving && setEditing(null)}
      >
        {(
          [
            ['name', 'profile.name', 'default'],
            ['phone', 'cust.phone', 'phone-pad'],
            ['emergency_phone', 'profile.emergency', 'phone-pad'],
          ] as const
        ).map(([key, label, keyboard]) => (
          <View key={key} style={styles.field}>
            <Text style={styles.fieldLabel}>{t(label)}</Text>
            <TextInput
              style={styles.input}
              value={form[key]}
              onChangeText={v => setForm(f => ({ ...f, [key]: v }))}
              keyboardType={keyboard}
              maxLength={key === 'name' ? undefined : 10}
              accessibilityLabel={t(label)}
            />
            {key === 'phone' ? (
              <Text style={styles.hint}>{t('partner.loginHint')}</Text>
            ) : null}
          </View>
        ))}
        <TouchableOpacity
          style={[styles.primary, saving && styles.dim]}
          onPress={save}
          disabled={saving}
          accessibilityRole="button"
        >
          {saving ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.primaryText}>{t('profile.save')}</Text>
          )}
        </TouchableOpacity>
        {existing ? (
          <TouchableOpacity
            style={styles.remove}
            onPress={() => remove(existing)}
            accessibilityRole="button"
          >
            <Text style={styles.removeText}>{t('partner.remove')}</Text>
          </TouchableOpacity>
        ) : null}
      </Sheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.white },
  loader: { marginTop: 48 },
  listContent: { paddingTop: 8, paddingBottom: 112 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 72,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 18, fontWeight: '700', color: colors.primary },
  name: { fontSize: 17, fontWeight: '600', color: colors.textPrimary },
  meta: { marginTop: 2, fontSize: 15, color: colors.textSecondary },
  busy: { color: '#B45309', fontWeight: '600' },
  callButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  empty: {
    textAlign: 'center',
    marginTop: 40,
    fontSize: 17,
    color: colors.textSecondary,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    height: 56,
    paddingHorizontal: 20,
    borderRadius: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  fabText: { fontSize: 17, fontWeight: '700', color: colors.white },
  field: { marginBottom: 14 },
  fieldLabel: {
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
  remove: {
    height: 52,
    marginTop: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeText: { fontSize: 17, fontWeight: '600', color: colors.danger },
});
