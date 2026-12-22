import { formatMoney } from '@ka-book/shared';
import { hapticError, hapticSelect, hapticSuccess } from '@/src/lib/haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeft,
  Banknote,
  Check,
  ChevronDown,
  Clock,
  Landmark,
  MessageCircle,
  Plus,
  RotateCcw,
  Search,
  ShoppingBag,
  Smartphone,
  X,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ActionSheet, MoneyKeypad } from '@/src/components';
import { useMobileMe } from '@/src/hooks/useMobileAuth';
import {
  useMobileCustomers,
  useMobileProducts,
  useRecordQuickEntry,
} from '@/src/hooks/useMobileShop';
import { MobileApiError } from '@/src/lib/axios';
import { colors, radii, spacing } from '@/src/theme/tokens';

type PaymentMethod = 'Cash' | 'MoMo' | 'Bank';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CU';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getFirstName(name: string): string {
  return name.trim().split(/\s+/)[0] || 'Customer';
}

function formatTodayLabel(): string {
  const now = new Date();
  const formatted = now.toLocaleDateString('en-GH', {
    day: 'numeric',
    month: 'short',
  });
  return `Today, ${formatted}`;
}

export default function QuickEntryModal() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    mode?: 'CREDIT' | 'PAYMENT_CASH';
    customerId?: string;
    customerName?: string;
  }>();

  const mode: 'CREDIT' | 'PAYMENT_CASH' =
    params.mode === 'PAYMENT_CASH' ? 'PAYMENT_CASH' : 'CREDIT';
  const isCredit = mode === 'CREDIT';

  const { data: me } = useMobileMe();
  const { data: customersData } = useMobileCustomers('', Boolean(me?.shop));
  const { data: products = [] } = useMobileProducts(Boolean(me?.shop) && isCredit);
  const recordEntry = useRecordQuickEntry();

  const customers = customersData?.items ?? [];

  const [step, setStep] = useState<0 | 1 | 2 | 3>(params.customerId ? 1 : 0);
  const [savedOffline, setSavedOffline] = useState(false);
  const [itemSearchOpen, setItemSearchOpen] = useState(false);
  const [itemSearch, setItemSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState(
    params.customerId ?? '',
  );
  const [pickerSearch, setPickerSearch] = useState('');

  const [amountStr, setAmountStr] = useState('');
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [showOtherNote, setShowOtherNote] = useState(false);
  const [customNote, setCustomNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [paymentRef, setPaymentRef] = useState('');
  const [error, setError] = useState<string | null>(null);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId),
    [customers, selectedCustomerId],
  );

  const effectiveCustomerId = selectedCustomer?.id ?? selectedCustomerId;
  const customerName =
    selectedCustomer?.name ?? params.customerName ?? 'Select customer';
  const firstName = getFirstName(customerName);
  const currentOwedPesewas = selectedCustomer?.balancePesewas ?? 0;

  const amountPesewas = useMemo(() => {
    const parsed = Number.parseFloat(amountStr);
    if (!Number.isFinite(parsed) || parsed <= 0) return 0;
    return Math.round(parsed * 100);
  }, [amountStr]);

  const projectedBalancePesewas = isCredit
    ? currentOwedPesewas + amountPesewas
    : Math.max(0, currentOwedPesewas - amountPesewas);

  const filteredCustomers = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q),
    );
  }, [customers, pickerSearch]);

  const topProducts = useMemo(
    () => products.filter((p) => p.active).slice(0, 5),
    [products],
  );

  const searchableProducts = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    const active = products.filter((p) => p.active);
    if (!q) return active;
    return active.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }, [products, itemSearch]);

  const selectedProducts = useMemo(
    () => products.filter((p) => selectedProductIds.includes(p.id)),
    [products, selectedProductIds],
  );

  const selectedProductsTotal = useMemo(
    () => selectedProducts.reduce((sum, p) => sum + p.pricePesewas, 0),
    [selectedProducts],
  );

  function toggleProduct(id: string) {
    hapticSelect();
    setSelectedProductIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  function handleNext() {
    setError(null);
    if (!effectiveCustomerId) {
      setStep(0);
      return;
    }
    if (amountPesewas <= 0) {
      setError('Enter an amount greater than GH₵ 0.00.');
      return;
    }
    hapticSelect();
    setStep(2);
  }

  async function handleSave() {
    setError(null);
    if (!effectiveCustomerId || amountPesewas <= 0) {
      setError('Select a customer and enter an amount.');
      return;
    }

    let finalNote: string | undefined;
    if (isCredit) {
      const parts: string[] = [];
      if (selectedProducts.length > 0) {
        parts.push(selectedProducts.map((p) => p.name).join(', '));
      }
      if (customNote.trim()) {
        parts.push(customNote.trim());
      }
      finalNote = parts.length > 0 ? parts.join(' · ') : undefined;
    } else {
      const refText = paymentRef.trim();
      if (paymentMethod === 'Cash') {
        finalNote = refText || undefined;
      } else {
        finalNote = refText
          ? `${paymentMethod} · Ref ${refText}`
          : `Paid by ${paymentMethod}`;
      }
    }

    try {
      const res = await recordEntry.mutateAsync({
        customerId: effectiveCustomerId,
        type: mode,
        amountPesewas,
        note: finalNote,
      });

      hapticSuccess();
      setSavedOffline(res.queuedOffline);
      setStep(3);
    } catch (err) {
      hapticError();
      setError(
        err instanceof MobileApiError
          ? err.message
          : 'Could not save entry.',
      );
    }
  }

  const allOwedGhs = (currentOwedPesewas / 100).toFixed(2);
  const paymentQuickChips: Array<{ label: string; value: string }> = [
    ...(currentOwedPesewas > 0
      ? [{ label: `All: ${allOwedGhs}`, value: allOwedGhs }]
      : []),
    { label: '100', value: '100' },
    { label: '50', value: '50' },
    { label: '20', value: '20' },
  ];

  const isOverdue = selectedCustomer?.status === 'overdue';

  return (
    <SafeAreaView style={styles.safe}>
      {/* Sheet Drag Handle */}
      <View style={styles.handleWrap}>
        <View style={styles.handle} />
      </View>

      {/* Top Bar — Figma 55:2489 & 55:2556 (hidden on Step 3 Saved) */}
      {step !== 3 && (
        <View style={styles.topBar}>
          {step === 0 || (step === 1 && Boolean(params.customerId)) ? (
            <Pressable
              onPress={() => router.back()}
              style={styles.topLeftBtn}
              accessibilityLabel="Cancel"
            >
              <X size={20} color={colors.bgBrand} />
              <Text style={styles.topLeftText}>Cancel</Text>
            </Pressable>
          ) : step === 1 ? (
            <Pressable
              onPress={() => {
                hapticSelect();
                setError(null);
                setStep(0);
              }}
              style={styles.topLeftBtn}
              accessibilityLabel="Back to customer list"
            >
              <ArrowLeft size={20} color={colors.bgBrand} />
              <Text style={styles.topLeftText}>Customer</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => {
                hapticSelect();
                setError(null);
                setStep(1);
              }}
              style={styles.topLeftBtn}
              accessibilityLabel="Back to amount"
            >
              <ArrowLeft size={20} color={colors.bgBrand} />
              <Text style={styles.topLeftText}>Back</Text>
            </Pressable>
          )}

          <View style={styles.stepPill}>
            <Text style={styles.stepPillText}>
              {step === 0 ? 'Pick customer' : `Step ${step} of 2`}
            </Text>
          </View>
        </View>
      )}

      {step === 0 ? (
        /* Inline Step 0: Pick Customer (single modal, zero stacked sheets) */
        <View style={styles.step0Wrap}>
          <View style={styles.step0Header}>
            <Text style={styles.heading}>
              {isCredit ? 'Who took credit?' : 'Who paid you?'}
            </Text>
            <Text style={styles.step0Sub}>
              Tap a customer from your book to continue.
            </Text>
          </View>

          <View style={styles.pickerSearchBox}>
            <Search size={17} color={colors.textSecondary} />
            <TextInput
              style={styles.pickerSearchInput}
              value={pickerSearch}
              onChangeText={setPickerSearch}
              placeholder="Search name or phone..."
              placeholderTextColor="#9CA39B"
            />
          </View>

          <ScrollView
            style={styles.step0List}
            contentContainerStyle={styles.step0ListContent}
            keyboardShouldPersistTaps="handled"
          >
            {filteredCustomers.length === 0 ? (
              <View style={styles.step0Empty}>
                <Text style={styles.step0EmptyText}>
                  {customers.length === 0
                    ? 'No customers in your book yet. Add a customer first.'
                    : 'No matching customer found.'}
                </Text>
                {customers.length === 0 && (
                  <Pressable
                    style={styles.nextBtn}
                    onPress={() => {
                      router.replace('/(tabs)/two');
                    }}
                  >
                    <Text style={styles.nextBtnText}>Go to Customers</Text>
                  </Pressable>
                )}
              </View>
            ) : (
              filteredCustomers.map((c) => {
                const active = c.id === selectedCustomerId;
                const overdue = c.status === 'overdue';
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => {
                      hapticSelect();
                      setSelectedCustomerId(c.id);
                      setError(null);
                      setStep(1);
                    }}
                    style={[
                      styles.step0Row,
                      active && styles.pickerRowActive,
                    ]}
                  >
                    <View
                      style={[
                        styles.avatar,
                        { backgroundColor: overdue ? '#FBEAE8' : '#EAF3EE' },
                      ]}
                    >
                      <Text
                        style={[
                          styles.avatarText,
                          {
                            color: overdue
                              ? colors.textDanger
                              : colors.bgBrand,
                          },
                        ]}
                      >
                        {getInitials(c.name)}
                      </Text>
                    </View>
                    <View style={styles.pickerRowInfo}>
                      <Text style={styles.pickerRowName} numberOfLines={1}>
                        {c.name}
                      </Text>
                      <Text style={styles.pickerRowSub}>
                        Owes {formatMoney(c.balancePesewas)}
                      </Text>
                    </View>
                    {active && <Check size={18} color={colors.bgBrand} />}
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      ) : step === 3 ? (
        /* Step 3: Saved Confirmation — Figma 63:2566 */
        <View style={styles.savedWrap}>
          <View style={styles.savedCenter}>
            <View style={styles.savedRing}>
              <Check size={40} color={colors.bgBrand} strokeWidth={2.5} />
            </View>

            <Text style={styles.savedTitle}>
              {isCredit ? 'Credit saved' : 'Payment saved'}
            </Text>

            <Text style={styles.savedSub}>
              {firstName} now owes{' '}
              <Text style={styles.savedSubBold}>
                {formatMoney(projectedBalancePesewas)}
              </Text>
            </Text>

            <View style={styles.receiptPill}>
              <MessageCircle size={16} color={colors.textSecondary} />
              <Text style={styles.receiptPillText}>
                {savedOffline
                  ? 'Saved on phone · SMS sends when online'
                  : isCredit
                    ? `SMS sent to ${firstName}`
                    : `SMS receipt sent to ${firstName}`}
              </Text>
            </View>

            <Text style={styles.savedMeta}>
              {formatMoney(amountPesewas)}
              {!isCredit ? ` by ${paymentMethod}` : ''} · {formatTodayLabel()}
            </Text>
          </View>

          <View style={styles.savedActions}>
            <Pressable
              style={styles.nextBtn}
              onPress={() => router.back()}
            >
              <Text style={styles.nextBtnText}>Done</Text>
            </Pressable>

            {effectiveCustomerId ? (
              <Pressable
                style={styles.undoGhostBtn}
                onPress={() => {
                  router.replace(`/customers/${effectiveCustomerId}`);
                }}
              >
                <RotateCcw size={17} color={colors.bgBrand} />
                <Text style={styles.undoGhostText}>
                  Undo, I made a mistake
                </Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : step === 1 ? (
        <View style={styles.step1Wrap}>
          {/* Customer Row */}
          <Pressable
            onPress={() => {
              if (!params.customerId) {
                hapticSelect();
                setStep(0);
              }
            }}
            style={styles.customerHeader}
          >
            <View
              style={[
                styles.avatar,
                { backgroundColor: isOverdue ? '#FBEAE8' : '#EAF3EE' },
              ]}
            >
              <Text
                style={[
                  styles.avatarText,
                  { color: isOverdue ? colors.textDanger : colors.bgBrand },
                ]}
              >
                {getInitials(customerName)}
              </Text>
            </View>
            <View style={styles.customerMeta}>
              <Text style={styles.customerName} numberOfLines={1}>
                {customerName}
              </Text>
              <Text style={styles.customerOwed}>
                Owes {formatMoney(currentOwedPesewas)}
              </Text>
            </View>
            {!params.customerId && (
              <View style={styles.changePill}>
                <Text style={styles.changeText}>Change</Text>
                <ChevronDown size={14} color={colors.bgBrand} />
              </View>
            )}
          </Pressable>

          {/* Heading */}
          <Text style={styles.heading}>
            {isCredit
              ? `How much did ${firstName} take?`
              : `How much did ${firstName} pay?`}
          </Text>

          {/* Big Money Display Box — Figma 55:2489 */}
          <View style={styles.amountBox}>
            <Text style={styles.currencyPrefix}>GH₵</Text>
            <Text style={styles.amountValue}>
              {amountStr || '0.00'}
            </Text>
            <View style={styles.cursorBar} />
          </View>

          {/* Quick Payment Chips — Figma 63:2432 */}
          {!isCredit && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.quickChipsRow}
            >
              {paymentQuickChips.map((chip) => {
                const active = amountStr === chip.value;
                return (
                  <Pressable
                    key={chip.label}
                    onPress={() => {
                      hapticSelect();
                      setAmountStr(chip.value);
                    }}
                    style={[
                      styles.quickChip,
                      active && styles.quickChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.quickChipText,
                        active && styles.quickChipTextActive,
                      ]}
                    >
                      {chip.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          )}

          {/* Live Balance Preview */}
          <Text style={styles.afterPreview}>
            After this, {firstName} will owe{' '}
            <Text style={styles.afterPreviewBold}>
              {formatMoney(projectedBalancePesewas)}
            </Text>
          </Text>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <View style={styles.spacer} />

          {/* Native MoneyKeypad */}
          <MoneyKeypad value={amountStr} onChange={setAmountStr} />

          {/* Next CTA */}
          <Pressable
            style={[
              styles.nextBtn,
              amountPesewas <= 0 && styles.btnDisabled,
            ]}
            disabled={amountPesewas <= 0}
            onPress={handleNext}
          >
            <Text style={styles.nextBtnText}>Next</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.step2Body}>
          {isCredit ? (
            <>
              {/* Step 2 Credit — Figma 55:2556 */}
              <View style={styles.titles}>
                <Text style={styles.heading}>
                  What did {firstName} take?
                </Text>
                <Text style={styles.subtitle}>
                  You can skip this. Tap the items they took.
                </Text>
              </View>

              {topProducts.length > 0 && (
                <View style={styles.productGrid}>
                  {topProducts.map((p) => {
                    const active = selectedProductIds.includes(p.id);
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() => toggleProduct(p.id)}
                        style={[
                          styles.productTile,
                          active && styles.productTileActive,
                        ]}
                      >
                        {active && (
                          <View style={styles.tileCheckBadge}>
                            <Check size={12} color="#F6F0E4" />
                          </View>
                        )}
                        <ShoppingBag
                          size={22}
                          color={active ? colors.bgBrand : colors.textPrimary}
                          strokeWidth={1.8}
                        />
                        <Text style={styles.productName} numberOfLines={1}>
                          {p.name}
                        </Text>
                        <Text style={styles.productPrice}>
                          {formatMoney(p.pricePesewas)}
                        </Text>
                      </Pressable>
                    );
                  })}

                  <Pressable
                    onPress={() => {
                      if (products.length > 5) {
                        setItemSearchOpen(true);
                      } else {
                        setShowOtherNote((v) => !v);
                      }
                    }}
                    style={[
                      styles.productTile,
                      styles.otherTile,
                      showOtherNote && styles.productTileActive,
                    ]}
                  >
                    <Plus size={22} color={colors.textPrimary} />
                    <Text style={styles.productName}>Other</Text>
                    <Text style={styles.productPrice}>
                      {products.length > 5 ? 'Find or type' : 'Type it'}
                    </Text>
                  </Pressable>
                </View>
              )}

              {selectedProducts.length > 0 && (
                <View style={styles.matchRow}>
                  <Check size={16} color={colors.bgBrand} />
                  <Text style={styles.matchText}>
                    {selectedProducts.map((p) => p.name).join(' + ')} ={' '}
                    {formatMoney(selectedProductsTotal)}
                    {selectedProductsTotal === amountPesewas
                      ? '. Matches the amount.'
                      : '.'}
                  </Text>
                </View>
              )}

              {(showOtherNote || topProducts.length === 0) && (
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>
                    Items or note{' '}
                    <Text style={styles.fieldOptional}>You can skip this</Text>
                  </Text>
                  <TextInput
                    style={styles.textInput}
                    value={customNote}
                    onChangeText={setCustomNote}
                    placeholder="e.g. Rice, cooking oil, bread"
                    placeholderTextColor="#9CA39B"
                  />
                </View>
              )}
            </>
          ) : (
            <>
              {/* Step 2 Payment — Figma 63:2505 */}
              <Text style={styles.heading}>How did {firstName} pay?</Text>

              <View style={styles.methodRow}>
                {(
                  [
                    { key: 'Cash', label: 'Cash', Icon: Banknote },
                    { key: 'MoMo', label: 'MoMo', Icon: Smartphone },
                    { key: 'Bank', label: 'Bank', Icon: Landmark },
                  ] as const
                ).map(({ key, label, Icon }) => {
                  const active = paymentMethod === key;
                  return (
                    <Pressable
                      key={key}
                      onPress={() => {
                        hapticSelect();
                        setPaymentMethod(key);
                      }}
                      style={[
                        styles.methodTile,
                        active && styles.methodTileActive,
                      ]}
                    >
                      <Icon
                        size={24}
                        color={active ? colors.bgBrand : colors.textPrimary}
                        strokeWidth={1.8}
                      />
                      <Text style={styles.methodLabel}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>
                  {paymentMethod === 'MoMo'
                    ? 'MoMo reference '
                    : paymentMethod === 'Bank'
                      ? 'Bank reference '
                      : 'Note '}
                  <Text style={styles.fieldOptional}>You can skip this</Text>
                </Text>
                <TextInput
                  style={styles.textInput}
                  value={paymentRef}
                  onChangeText={setPaymentRef}
                  placeholder={
                    paymentMethod === 'MoMo'
                      ? '4471 2290 18'
                      : 'Optional note'
                  }
                  placeholderTextColor="#9CA39B"
                />
                {paymentMethod === 'MoMo' && (
                  <Text style={styles.fieldHelper}>
                    Find it in the MoMo SMS {firstName} got
                  </Text>
                )}
              </View>
            </>
          )}

          {/* Check Before You Save Card — Figma 55:2556 & 63:2505 */}
          <View style={styles.summaryCard}>
            <Text style={styles.summaryOverline}>CHECK BEFORE YOU SAVE</Text>

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>
                {isCredit ? `${firstName} took` : `${firstName} paid`}
              </Text>
              <Text style={styles.summaryValue}>
                {formatMoney(amountPesewas)}
              </Text>
            </View>

            {!isCredit && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>By</Text>
                <Text style={styles.summaryValue}>{paymentMethod}</Text>
              </View>
            )}

            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Date</Text>
              <Text style={styles.summaryValue}>{formatTodayLabel()}</Text>
            </View>

            <View style={styles.summaryDivider} />

            <View style={styles.summaryRow}>
              <Text style={styles.summaryTotalLabel}>
                {firstName} will owe
              </Text>
              <Text style={styles.summaryTotalValue}>
                {formatMoney(projectedBalancePesewas)}
              </Text>
            </View>
          </View>

          {/* Overdue Soft Warning — Figma 55:2556 */}
          {isCredit && isOverdue && (
            <View style={styles.overdueWarn}>
              <Clock size={18} color={colors.textWarning} />
              <View style={styles.overdueWarnTextWrap}>
                <Text style={styles.overdueWarnTitle}>
                  {firstName} still owes {formatMoney(currentOwedPesewas)}
                </Text>
                <Text style={styles.overdueWarnSub}>
                  You can still save this. Maybe remind them today.
                </Text>
              </View>
            </View>
          )}

          {/* SMS Notice */}
          <View style={styles.smsNotice}>
            <MessageCircle size={16} color={colors.textSecondary} />
            <Text style={styles.smsNoticeText}>
              {isCredit
                ? `${firstName} gets an SMS with their new total.`
                : `${firstName} gets an SMS receipt.`}
            </Text>
          </View>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          {/* Final Save CTA */}
          <Pressable
            style={[
              styles.saveBtn,
              isCredit ? styles.saveCreditBtn : styles.savePayBtn,
              recordEntry.isPending && styles.btnDisabled,
            ]}
            disabled={recordEntry.isPending}
            onPress={() => void handleSave()}
          >
            {recordEntry.isPending ? (
              <ActivityIndicator
                color={isCredit ? colors.bgBrandStrong : '#F6F0E4'}
              />
            ) : (
              <View style={styles.saveBtnInner}>
                <Check
                  size={18}
                  color={isCredit ? colors.bgBrandStrong : '#F6F0E4'}
                />
                <Text
                  style={[
                    styles.saveBtnText,
                    !isCredit && styles.saveBtnTextLight,
                  ]}
                >
                  {isCredit
                    ? `Save to ${firstName}\u2019s book`
                    : 'Save payment'}
                </Text>
              </View>
            )}
          </Pressable>
        </ScrollView>
      )}

      {/* Find or Add an Item Sheet — Figma 58:2515 */}
      <ActionSheet
        visible={itemSearchOpen}
        title="Find or add an item"
        description="Pick from your full shop list or type a custom item."
        onClose={() => setItemSearchOpen(false)}
      >
        <View style={styles.pickerContent}>
          <View style={styles.pickerSearchBox}>
            <Search size={17} color={colors.textSecondary} />
            <TextInput
              style={styles.pickerSearchInput}
              value={itemSearch}
              onChangeText={setItemSearch}
              placeholder="Search items..."
              placeholderTextColor="#9CA39B"
            />
          </View>

          <ScrollView style={styles.pickerList}>
            {searchableProducts.map((p) => {
              const active = selectedProductIds.includes(p.id);
              return (
                <Pressable
                  key={p.id}
                  onPress={() => toggleProduct(p.id)}
                  style={[styles.pickerRow, active && styles.pickerRowActive]}
                >
                  <View style={styles.pickerRowInfo}>
                    <Text style={styles.pickerRowName}>{p.name}</Text>
                    <Text style={styles.pickerRowSub}>
                      {p.category} · {formatMoney(p.pricePesewas)}
                    </Text>
                  </View>
                  {active && <Check size={18} color={colors.bgBrand} />}
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            style={styles.nextBtn}
            onPress={() => {
              setItemSearchOpen(false);
              setShowOtherNote(true);
            }}
          >
            <Text style={styles.nextBtnText}>Done / Type custom item</Text>
          </Pressable>
        </View>
      </ActionSheet>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgCanvas },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 4,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#C5BCAE',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  topLeftBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  topLeftText: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  stepPill: {
    backgroundColor: colors.bgSubtle,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  stepPillText: {
    fontSize: 13,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textSecondary,
  },
  step0Wrap: {
    flex: 1,
    paddingHorizontal: spacing.md,
    gap: 12,
  },
  step0Header: {
    gap: 4,
  },
  step0Sub: {
    fontSize: 14,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  step0List: {
    flex: 1,
  },
  step0ListContent: {
    gap: 8,
    paddingBottom: 24,
  },
  step0Row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radii.lg,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  step0Empty: {
    paddingVertical: 32,
    gap: 14,
    alignItems: 'center',
  },
  step0EmptyText: {
    fontSize: 14.5,
    textAlign: 'center',
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  step1Wrap: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: 14,
  },
  customerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
  },
  customerMeta: { flex: 1 },
  customerName: {
    fontSize: 16,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  customerOwed: {
    fontSize: 13,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
  changePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.bgBrandSubtle,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  changeText: {
    fontSize: 12.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  heading: {
    fontSize: 22,
    lineHeight: 28,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 82,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.borderFocus,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 20,
    gap: 8,
  },
  currencyPrefix: {
    fontSize: 22,
    fontFamily: 'Manrope_700Bold',
    color: colors.textTertiary,
  },
  amountValue: {
    fontSize: 36,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.8,
  },
  cursorBar: {
    width: 2.5,
    height: 36,
    borderRadius: 2,
    backgroundColor: colors.bgBrand,
  },
  quickChipsRow: {
    gap: 8,
  },
  quickChip: {
    height: 40,
    paddingHorizontal: 16,
    borderRadius: radii.pill,
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickChipActive: {
    backgroundColor: colors.bgBrand,
    borderColor: colors.bgBrand,
  },
  quickChipText: {
    fontSize: 14,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  quickChipTextActive: {
    color: '#F6F0E4',
  },
  afterPreview: {
    fontSize: 14.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  afterPreviewBold: {
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  spacer: { flex: 1 },
  nextBtn: {
    height: 52,
    borderRadius: radii.md,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBtnText: {
    fontSize: 15.5,
    fontFamily: 'Manrope_700Bold',
    color: '#F6F0E4',
  },
  step2Body: {
    paddingHorizontal: spacing.md,
    paddingTop: 6,
    paddingBottom: 32,
    gap: 16,
  },
  titles: { gap: 4 },
  subtitle: {
    fontSize: 14.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  productGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  productTile: {
    width: '31%',
    minHeight: 92,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.bgSurface,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 8,
    gap: 4,
  },
  productTileActive: {
    backgroundColor: colors.bgBrandSubtle,
    borderWidth: 2,
    borderColor: colors.bgBrand,
  },
  otherTile: {
    borderStyle: 'dashed',
  },
  tileCheckBadge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.bgBrand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productName: {
    fontSize: 13.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  productPrice: {
    fontSize: 12,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
  matchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  matchText: {
    flex: 1,
    fontSize: 13.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.bgBrand,
  },
  methodRow: {
    flexDirection: 'row',
    gap: 10,
  },
  methodTile: {
    flex: 1,
    height: 88,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.bgSurface,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  methodTileActive: {
    backgroundColor: colors.bgBrandSubtle,
    borderWidth: 2,
    borderColor: colors.bgBrand,
  },
  methodLabel: {
    fontSize: 14.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  field: { gap: 6 },
  fieldLabel: {
    fontSize: 14.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  fieldOptional: {
    fontFamily: 'Manrope_400Regular',
    color: colors.textTertiary,
  },
  textInput: {
    height: 50,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.bgSurface,
    paddingHorizontal: 14,
    fontSize: 15.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textPrimary,
  },
  fieldHelper: {
    fontSize: 13,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  summaryCard: {
    backgroundColor: colors.bgSubtle,
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  summaryOverline: {
    fontSize: 12,
    fontFamily: 'Manrope_700Bold',
    letterSpacing: 0.7,
    color: colors.textSecondary,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 14.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  summaryValue: {
    fontSize: 15,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  summaryDivider: {
    height: 1,
    backgroundColor: colors.borderDefault,
    marginVertical: 2,
  },
  summaryTotalLabel: {
    fontSize: 15.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  summaryTotalValue: {
    fontSize: 17,
    fontFamily: 'Manrope_800ExtraBold',
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  overdueWarn: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: colors.bgAccentSubtle,
    borderRadius: 14,
    padding: 14,
  },
  overdueWarnTextWrap: { flex: 1, gap: 2 },
  overdueWarnTitle: {
    fontSize: 14,
    fontFamily: 'Manrope_700Bold',
    color: colors.textWarning,
  },
  overdueWarnSub: {
    fontSize: 13,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  smsNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  smsNoticeText: {
    fontSize: 13.5,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  errorText: {
    fontSize: 13.5,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textDanger,
  },
  saveBtn: {
    height: 52,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveCreditBtn: {
    backgroundColor: colors.bgAccent,
  },
  savePayBtn: {
    backgroundColor: colors.bgBrand,
  },
  saveBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  saveBtnText: {
    fontSize: 15.5,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrandStrong,
  },
  saveBtnTextLight: {
    color: '#F6F0E4',
  },
  btnDisabled: { opacity: 0.5 },
  pickerContent: {
    gap: 12,
    maxHeight: 380,
  },
  pickerSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 46,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
  },
  pickerSearchInput: {
    flex: 1,
    fontSize: 15,
    fontFamily: 'Manrope_400Regular',
    color: colors.textPrimary,
  },
  pickerList: {
    maxHeight: 300,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: radii.md,
  },
  pickerRowActive: {
    backgroundColor: colors.bgBrandSubtle,
  },
  pickerRowInfo: { gap: 2 },
  pickerRowName: {
    fontSize: 15,
    fontFamily: 'Manrope_600SemiBold',
    color: colors.textPrimary,
  },
  pickerRowSub: {
    fontSize: 13,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  savedWrap: {
    flex: 1,
    paddingHorizontal: spacing.lg,
    paddingBottom: 28,
    justifyContent: 'space-between',
  },
  savedCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  savedRing: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.bgBrandSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  savedTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  savedSub: {
    fontSize: 16,
    lineHeight: 24,
    fontFamily: 'Manrope_400Regular',
    color: colors.textSecondary,
  },
  savedSubBold: {
    fontFamily: 'Manrope_700Bold',
    color: colors.textPrimary,
  },
  receiptPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.bgSubtle,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  receiptPillText: {
    fontSize: 13,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
  savedMeta: {
    fontSize: 13,
    fontFamily: 'Manrope_500Medium',
    color: colors.textTertiary,
  },
  savedActions: {
    gap: 8,
  },
  undoGhostBtn: {
    height: 50,
    borderRadius: radii.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  undoGhostText: {
    fontSize: 15,
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
});
