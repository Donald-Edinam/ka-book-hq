import { formatMoney } from '@ka-book/shared';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import {
  ArrowLeft,
  Camera,
  Image as ImageIcon,
  Package,
  Plus,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionSheet, Toast } from '@/src/components';
import { useMobileMe } from '@/src/hooks/useMobileAuth';
import {
  type MobileProductItem,
  useCreateProduct,
  useMobileProducts,
  useUpdateProduct,
  useUploadProductPhoto,
} from '@/src/hooks/useMobileShop';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

const DEFAULT_CATEGORIES = [
  'Provisions',
  'Drinks',
  'Grains',
  'Toiletries',
  'Snacks',
  'Other',
];

export default function ProductsScreen() {
  const router = useRouter();
  const { data: me } = useMobileMe();
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [addOpen, setAddOpen] = useState(false);
  const [editingProduct, setEditingProduct] =
    useState<MobileProductItem | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Provisions');
  const [priceGhs, setPriceGhs] = useState('');
  const [photoPreviewUri, setPhotoPreviewUri] = useState<string | null>(null);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  function openAddSheet() {
    setEditingProduct(null);
    setName('');
    setCategory('Provisions');
    setPriceGhs('');
    setPhotoPreviewUri(null);
    setUploadedPhotoUrl(null);
    setFormError(null);
    setAddOpen(true);
  }

  function openEditSheet(item: MobileProductItem) {
    setEditingProduct(item);
    setName(item.name);
    setCategory(item.category || 'Provisions');
    setPriceGhs((item.pricePesewas / 100).toFixed(2));
    setPhotoPreviewUri(item.photoUrl);
    setUploadedPhotoUrl(item.photoUrl);
    setFormError(null);
    setAddOpen(true);
  }

  const [toast, setToast] = useState<{
    visible: boolean;
    message: string;
    tone: 'ok' | 'error';
  }>({ visible: false, message: '', tone: 'ok' });

  const {
    data: products = [],
    isLoading,
    refetch,
    isRefetching,
  } = useMobileProducts(
    Boolean(me?.shop),
    selectedCategory === 'All' ? undefined : selectedCategory,
  );

  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const uploadPhoto = useUploadProductPhoto();

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    for (const p of products) {
      if (p.category) set.add(p.category);
    }
    return Array.from(set);
  }, [products]);

  async function pickImage(source: 'camera' | 'library') {
    setFormError(null);
    const perm =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (perm.status !== 'granted') {
      setFormError(
        source === 'camera'
          ? 'Camera permission is needed to snap a product photo.'
          : 'Photo library permission is needed to choose a photo.',
      );
      return;
    }

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.75,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.75,
          });

    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    setPhotoPreviewUri(asset.uri);

    const rawMime = (asset.mimeType || 'image/jpeg').toLowerCase();
    const contentType: 'image/jpeg' | 'image/png' | 'image/webp' =
      rawMime === 'image/png'
        ? 'image/png'
        : rawMime === 'image/webp'
          ? 'image/webp'
          : 'image/jpeg';

    const sizeBytes = asset.fileSize && asset.fileSize > 0 ? asset.fileSize : 250_000;

    try {
      const publicUrl = await uploadPhoto.mutateAsync({
        uri: asset.uri,
        contentType,
        sizeBytes,
      });
      setUploadedPhotoUrl(publicUrl);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setUploadedPhotoUrl(null);
      setFormError(
        err instanceof MobileApiError
          ? err.message
          : 'Could not upload photo to storage (check R2 configuration).',
      );
    }
  }

  async function handleSaveProduct() {
    setFormError(null);
    if (!name.trim()) {
      setFormError('Enter a product name.');
      return;
    }
    if (!category.trim()) {
      setFormError('Enter a product category.');
      return;
    }
    const parsedPrice = Number.parseFloat(priceGhs.trim());
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setFormError('Enter a valid price in GH₵.');
      return;
    }

    try {
      if (editingProduct) {
        await updateProduct.mutateAsync({
          id: editingProduct.id,
          name: name.trim(),
          category: category.trim(),
          pricePesewas: Math.round(parsedPrice * 100),
          photoUrl: uploadedPhotoUrl,
        });
      } else {
        await createProduct.mutateAsync({
          name: name.trim(),
          category: category.trim(),
          pricePesewas: Math.round(parsedPrice * 100),
          photoUrl: uploadedPhotoUrl,
        });
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setEditingProduct(null);
      setName('');
      setPriceGhs('');
      setPhotoPreviewUri(null);
      setUploadedPhotoUrl(null);
      setAddOpen(false);
      setToast({
        visible: true,
        message: editingProduct
          ? 'Product updated.'
          : 'Product added to your shop catalog.',
        tone: 'ok',
      });
    } catch (err) {
      setFormError(
        err instanceof MobileApiError
          ? err.message
          : editingProduct
            ? 'Could not update product.'
            : 'Could not create product.',
      );
    }
  }

  async function handleToggleActive(item: MobileProductItem, next: boolean) {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await updateProduct.mutateAsync({ id: item.id, active: next });
    } catch (err) {
      setToast({
        visible: true,
        message:
          err instanceof MobileApiError
            ? err.message
            : 'Could not update product visibility.',
        tone: 'error',
      });
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backRow}
          accessibilityLabel="Back"
        >
          <ArrowLeft size={20} color={colors.bgBrand} />
          <Text style={styles.backText}>More</Text>
        </Pressable>

        <Pressable onPress={openAddSheet} style={styles.addBtn}>
          <Plus size={16} color="#F6F0E4" />
          <Text style={styles.addBtnText}>Add product</Text>
        </Pressable>
      </View>

      <View style={styles.header}>
        <Text style={styles.title}>Products & prices</Text>
        <Text style={styles.subtitle}>
          Active items appear on your customer portal and quick-credit sheet.
        </Text>
      </View>

      {/* Category Filter */}
      <View style={styles.catRow}>
        {categories.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <Pressable
              key={cat}
              onPress={() => setSelectedCategory(cat)}
              style={[styles.catChip, active && styles.catChipActive]}
            >
              <Text
                style={[styles.catText, active && styles.catTextActive]}
              >
                {cat}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.bgBrand} />
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={() => void refetch()}
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyCard}>
              <Package size={28} color={colors.textTertiary} />
              <Text style={styles.emptyTitle}>No products yet</Text>
              <Text style={styles.emptySub}>
                Add the goods you sell on credit so recording takes two taps.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => openEditSheet(item)}
              style={styles.productRow}
            >
              {item.photoUrl ? (
                <Image
                  source={{ uri: item.photoUrl }}
                  style={styles.thumb}
                />
              ) : (
                <View style={styles.thumbPlaceholder}>
                  <Package size={20} color={colors.textSecondary} />
                </View>
              )}

              <View style={styles.productInfo}>
                <Text style={styles.productName} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.productMeta}>
                  {item.category} · {formatMoney(item.pricePesewas)}
                </Text>
              </View>

              <Switch
                value={item.active}
                onValueChange={(val) => void handleToggleActive(item, val)}
                trackColor={{ false: '#D6CEBE', true: colors.bgBrand }}
                thumbColor="#FFFFFF"
              />
            </Pressable>
          )}
        />
      )}

      {/* Add / Edit Product Sheet — Figma 70:2782 */}
      <ActionSheet
        visible={addOpen}
        title={editingProduct ? 'Edit product' : 'Add a product'}
        description={
          editingProduct
            ? 'Update the name, price, category, or photo.'
            : 'Snap a photo or pick one from your phone, then set the price.'
        }
        onClose={() => setAddOpen(false)}
      >
        <View style={styles.sheetForm}>
          {/* Photo Picker Row */}
          <View style={styles.photoRow}>
            {photoPreviewUri ? (
              <Image
                source={{ uri: photoPreviewUri }}
                style={styles.photoPreview}
              />
            ) : (
              <View style={styles.photoEmpty}>
                <ImageIcon size={22} color={colors.textTertiary} />
              </View>
            )}
            <View style={styles.photoBtns}>
              <Pressable
                onPress={() => void pickImage('camera')}
                disabled={uploadPhoto.isPending}
                style={styles.photoActionBtn}
              >
                <Camera size={16} color={colors.bgBrand} />
                <Text style={styles.photoActionText}>Take photo</Text>
              </Pressable>
              <Pressable
                onPress={() => void pickImage('library')}
                disabled={uploadPhoto.isPending}
                style={styles.photoActionBtn}
              >
                <ImageIcon size={16} color={colors.bgBrand} />
                <Text style={styles.photoActionText}>Gallery</Text>
              </Pressable>
            </View>
            {uploadPhoto.isPending && (
              <ActivityIndicator size="small" color={colors.bgBrand} />
            )}
          </View>

          <TextInput
            style={styles.sheetInput}
            value={name}
            onChangeText={setName}
            placeholder="Product name (e.g. Perfumed Rice 5kg)"
            placeholderTextColor="#9CA39B"
          />

          <TextInput
            style={styles.sheetInput}
            value={priceGhs}
            onChangeText={setPriceGhs}
            placeholder="Price in GH₵ (e.g. 85.00)"
            placeholderTextColor="#9CA39B"
            keyboardType="decimal-pad"
          />

          <View style={styles.presetCats}>
            {DEFAULT_CATEGORIES.map((c) => {
              const active = category === c;
              return (
                <Pressable
                  key={c}
                  onPress={() => setCategory(c)}
                  style={[styles.miniChip, active && styles.miniChipActive]}
                >
                  <Text
                    style={[
                      styles.miniChipText,
                      active && styles.miniChipTextActive,
                    ]}
                  >
                    {c}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

          <Pressable
            style={[
              styles.saveBtn,
              (createProduct.isPending ||
                updateProduct.isPending ||
                uploadPhoto.isPending) && {
                opacity: 0.6,
              },
            ]}
            disabled={
              createProduct.isPending ||
              updateProduct.isPending ||
              uploadPhoto.isPending
            }
            onPress={() => void handleSaveProduct()}
          >
            {createProduct.isPending || updateProduct.isPending ? (
              <ActivityIndicator color="#F6F0E4" />
            ) : (
              <Text style={styles.saveBtnText}>
                {editingProduct ? 'Save changes' : 'Save product'}
              </Text>
            )}
          </Pressable>
        </View>
      </ActionSheet>

      <Toast
        visible={toast.visible}
        message={toast.message}
        tone={toast.tone}
        onDismiss={() => setToast((t) => ({ ...t, visible: false }))}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgCanvas },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  backText: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.bgBrand,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
  },
  addBtnText: {
    fontSize: 13.5,
    fontFamily: 'Manrope_700Bold',
    color: '#F6F0E4',
  },
  header: {
    paddingHorizontal: spacing.md,
    gap: 4,
  },
  title: {
    fontSize: 22,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 13.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  catRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  catChipActive: {
    backgroundColor: colors.bgBrand,
    borderColor: colors.bgBrand,
  },
  catText: {
    fontSize: 13,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  catTextActive: {
    color: '#F6F0E4',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: 32,
    gap: 10,
  },
  emptyCard: {
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 16,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  emptySub: {
    fontSize: 13.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  productRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    padding: 12,
  },
  thumb: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: colors.bgSubtle,
  },
  thumbPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: colors.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productInfo: { flex: 1, gap: 2 },
  productName: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  productMeta: {
    fontSize: 13,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
  sheetForm: { gap: 12 },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  photoPreview: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: colors.bgSubtle,
  },
  photoEmpty: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: colors.bgSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoBtns: {
    flexDirection: 'row',
    gap: 8,
    flex: 1,
  },
  photoActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.bgBrandSubtle,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.md,
  },
  photoActionText: {
    fontSize: 13,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  sheetInput: {
    height: 48,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    fontSize: 15,
    fontFamily: 'Manrope_400Regular',
    color: colors.textPrimary,
  },
  presetCats: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.bgSubtle,
  },
  miniChipActive: {
    backgroundColor: colors.bgBrand,
  },
  miniChipText: {
    fontSize: 12.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  miniChipTextActive: {
    color: '#F6F0E4',
  },
  errorText: {
    fontSize: 13.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textDanger,
  },
  saveBtn: {
    height: 50,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: '#F6F0E4',
  },
});
