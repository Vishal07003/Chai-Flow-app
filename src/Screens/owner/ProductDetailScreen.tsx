import React, { useEffect, useState } from 'react';
import {
  View,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Switch,
  StyleSheet,
  Platform,
  PermissionsAndroid,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  launchCamera,
  launchImageLibrary,
  ImagePickerResponse,
} from 'react-native-image-picker';
import { Text, TextInput } from '../../components/common/AppText';
import Icon from '../../components/common/Icon';
import ScreenHeader from '../../components/common/ScreenHeader';
import ProductThumb from '../../components/common/ProductThumb';
import { appAlert } from '../../components/common/Dialog';
import {
  productService,
  BackendProduct,
  Category,
} from '../../services/product.service';
import { useT } from '../../i18n/LanguageContext';
import { AppToast } from '../../utils/toast';
import { colors } from '../../theme';

export const PRODUCT_UNITS = [
  'Pc',
  'Plate',
  'Pack',
  'Cup',
  'Glass',
  'Box',
  'Meal',
  'Kg',
  'Gram',
  'Litre',
  'Ml',
  'Dozen',
];

// Small photos: quick to upload on weak networks and quick to load in every order list.
const PHOTO_OPTIONS = {
  mediaType: 'photo' as const,
  quality: 0.7 as const,
  maxWidth: 800,
  maxHeight: 800,
};

/** Add or edit a product: photo first, then name, price, unit, category, availability. */
export default function ProductDetailScreen({ route, navigation }: any) {
  const { t } = useT();
  const existing: BackendProduct | undefined =
    route.params?.mode === 'add' ? undefined : route.params?.product;
  const [name, setName] = useState(existing?.name ?? '');
  const [nameHi, setNameHi] = useState(existing?.name_hi ?? '');
  const [price, setPrice] = useState(
    existing?.price ? String(parseFloat(existing.price)) : '',
  );
  const [cost, setCost] = useState(
    existing?.cost_price && parseFloat(existing.cost_price) > 0
      ? String(parseFloat(existing.cost_price))
      : '',
  );
  const [unit, setUnit] = useState(existing?.unit || 'Pc');
  const [category, setCategory] = useState<number | null>(
    existing?.category ?? null,
  );
  const [available, setAvailable] = useState(existing?.is_available ?? true);
  const [imageUrl, setImageUrl] = useState(existing?.image_url || '');
  const [categories, setCategories] = useState<Category[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    productService
      .getCategories()
      .then(list => setCategories(Array.isArray(list) ? list : []))
      .catch(() => setCategories([]));
  }, []);

  const handlePicked = async (result: ImagePickerResponse) => {
    const uri = result.assets?.[0]?.uri;
    if (result.didCancel || !uri) return;
    setUploading(true);
    try {
      setImageUrl(
        await productService.uploadProductImage(
          uri,
          result.assets?.[0]?.fileName,
        ),
      );
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setUploading(false);
    }
  };

  const takePhoto = async () => {
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.CAMERA,
      );
      if (granted !== PermissionsAndroid.RESULTS.GRANTED) {
        appAlert('', t('prod.cameraDenied'));
        return;
      }
    }
    handlePicked(await launchCamera(PHOTO_OPTIONS));
  };

  const pickPhoto = () =>
    appAlert(
      imageUrl ? t('prod.changePhoto') : t('prod.photo'),
      undefined,
      [
        { text: t('prod.camera'), onPress: takePhoto },
        {
          text: t('prod.gallery'),
          onPress: async () =>
            handlePicked(await launchImageLibrary(PHOTO_OPTIONS)),
        },
        { text: t('common.cancel'), style: 'cancel' },
      ],
      { icon: 'camera-outline' },
    );

  const save = async () => {
    const value = parseFloat(price);
    if (!name.trim() || !value || value < 0) {
      AppToast.error('', t('prod.needName'));
      return;
    }
    setSaving(true);
    const data = {
      name: name.trim(),
      // Empty Hindi lets the server fill it in automatically.
      ...(nameHi.trim() || existing ? { name_hi: nameHi.trim() } : {}),
      price: value,
      cost_price: parseFloat(cost) || 0,
      unit,
      category,
      image_url: imageUrl || undefined,
      is_available: available,
    };
    try {
      if (existing) await productService.updateProduct(existing.id, data);
      else await productService.createProduct(data);
      AppToast.success(t('prod.saved'));
      navigation.goBack();
    } catch (err: any) {
      AppToast.error('', err?.message || t('toast.failed'));
    } finally {
      setSaving(false);
    }
  };

  const remove = () =>
    existing &&
    appAlert(
      t('prod.delete'),
      t('prod.deleteConfirm', { name: existing.name }),
      [
        { text: t('logout.no'), style: 'cancel' },
        {
          text: t('prod.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await productService.deleteProduct(existing.id);
              AppToast.success(t('prod.deleted'));
              navigation.goBack();
            } catch (err: any) {
              AppToast.error('', err?.message || t('toast.failed'));
            }
          },
        },
      ],
    );

  const chip = (label: string, on: boolean, onPress: () => void) => (
    <TouchableOpacity
      key={label}
      style={[styles.chip, on && styles.chipOn]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView
      style={styles.screen}
      edges={['top', 'left', 'right', 'bottom']}
    >
      <ScreenHeader
        title={existing ? t('prod.edit') : t('prod.add')}
        showBack
        hideBell
      />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Photo first: it is how partners recognise the item */}
        <TouchableOpacity
          style={styles.photo}
          onPress={pickPhoto}
          disabled={uploading}
          accessibilityRole="button"
        >
          {imageUrl ? (
            <ProductThumb uri={imageUrl} size={140} />
          ) : (
            <View style={styles.photoEmpty}>
              <Icon
                name="camera-outline"
                size={36}
                color={colors.textSecondary}
              />
              <Text style={styles.photoText}>{t('prod.photo')}</Text>
            </View>
          )}
          {uploading ? (
            <View style={styles.photoBusy}>
              <ActivityIndicator color={colors.white} size="large" />
            </View>
          ) : null}
        </TouchableOpacity>
        {imageUrl ? (
          <TouchableOpacity
            onPress={pickPhoto}
            style={styles.changePhoto}
            accessibilityRole="button"
          >
            <Text style={styles.link}>{t('prod.changePhoto')}</Text>
          </TouchableOpacity>
        ) : null}

        <Text style={styles.label}>{t('prod.name')}</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          accessibilityLabel={t('prod.name')}
        />

        <Text style={styles.label}>{t('prod.nameHi')}</Text>
        <TextInput
          style={styles.input}
          value={nameHi}
          onChangeText={setNameHi}
          accessibilityLabel={t('prod.nameHi')}
        />
        <Text style={styles.hint}>{t('prod.nameHiHint')}</Text>

        <View style={styles.twoCol}>
          <View style={styles.flex}>
            <Text style={styles.label}>{t('prod.price')}</Text>
            <View style={styles.moneyInput}>
              <Text style={styles.rupee}>₹</Text>
              <TextInput
                style={styles.moneyText}
                value={price}
                onChangeText={v => setPrice(v.replace(/[^0-9.]/g, ''))}
                keyboardType="decimal-pad"
                accessibilityLabel={t('prod.price')}
              />
            </View>
          </View>
          <View style={styles.flex}>
            <Text style={styles.label}>{t('prod.cost')}</Text>
            <View style={styles.moneyInput}>
              <Text style={styles.rupee}>₹</Text>
              <TextInput
                style={styles.moneyText}
                value={cost}
                onChangeText={v => setCost(v.replace(/[^0-9.]/g, ''))}
                keyboardType="decimal-pad"
                accessibilityLabel={t('prod.cost')}
              />
            </View>
          </View>
        </View>

        <Text style={styles.label}>{t('prod.unit')}</Text>
        <View style={styles.chips}>
          {PRODUCT_UNITS.map(u => chip(u, unit === u, () => setUnit(u)))}
        </View>

        {categories.length > 0 ? (
          <>
            <Text style={styles.label}>{t('prod.category')}</Text>
            <View style={styles.chips}>
              {chip(t('prod.noCategory'), category === null, () =>
                setCategory(null),
              )}
              {categories.map(c =>
                chip(c.name, category === c.id, () => setCategory(c.id)),
              )}
            </View>
          </>
        ) : null}

        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>{t('prod.available')}</Text>
          <Switch
            value={available}
            onValueChange={setAvailable}
            trackColor={{ false: '#D1D5DB', true: colors.primaryLight }}
            thumbColor={available ? colors.primary : '#F9FAFB'}
          />
        </View>

        {existing ? (
          <TouchableOpacity
            style={styles.delete}
            onPress={remove}
            accessibilityRole="button"
          >
            <Text style={styles.deleteText}>{t('prod.delete')}</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity
          style={[styles.primary, (saving || uploading) && styles.dim]}
          onPress={save}
          disabled={saving || uploading}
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
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: colors.white },
  content: { padding: 20, paddingBottom: 32 },
  photo: {
    alignSelf: 'center',
    width: 140,
    height: 140,
    borderRadius: 31,
    overflow: 'hidden',
  },
  photoEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderRadius: 31,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.borderDark,
  },
  photoText: { fontSize: 15, fontWeight: '600', color: colors.textSecondary },
  photoBusy: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(17,24,39,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  changePhoto: { alignSelf: 'center', minHeight: 44, justifyContent: 'center' },
  link: { fontSize: 16, fontWeight: '600', color: colors.primary },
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
  },
  twoCol: { flexDirection: 'row', gap: 12 },
  moneyInput: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 56,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.borderDark,
  },
  rupee: { fontSize: 20, color: colors.textSecondary, marginRight: 4 },
  moneyText: {
    flex: 1,
    fontSize: 20,
    fontWeight: '600',
    color: colors.textPrimary,
    paddingVertical: 0,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44,
    paddingHorizontal: 16,
    justifyContent: 'center',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: {
    backgroundColor: colors.textPrimary,
    borderColor: colors.textPrimary,
  },
  chipText: { fontSize: 16, fontWeight: '500', color: colors.textPrimary },
  chipTextOn: { color: colors.white },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 64,
    marginTop: 20,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  switchLabel: { fontSize: 17, color: colors.textPrimary },
  delete: {
    height: 52,
    marginTop: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteText: { fontSize: 17, fontWeight: '600', color: colors.danger },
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
