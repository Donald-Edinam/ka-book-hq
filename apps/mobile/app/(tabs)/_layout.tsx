import * as Haptics from 'expo-haptics';
import { Redirect, Tabs, useRouter } from 'expo-router';
import {
  Home,
  MoreHorizontal,
  Plus,
  ShoppingBag,
  Users,
} from 'lucide-react-native';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMobileMe } from '@/src/hooks/useMobileAuth';
import { colors } from '@/src/theme/tokens';

const TAB_META = {
  index: { label: 'Home', Icon: Home },
  two: { label: 'Customers', Icon: Users },
  orders: { label: 'Orders', Icon: ShoppingBag },
  more: { label: 'More', Icon: MoreHorizontal },
} as const;

type TabKey = keyof typeof TAB_META;

interface CustomTabBarProps {
  state: {
    index: number;
    routes: Array<{ key: string; name: string }>;
  };
  navigateToTab: (routeKey: string) => void;
}

function FigmaBottomTabBar({ state, navigateToTab }: CustomTabBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const activeRouteName = state.routes[state.index]?.name as TabKey;

  function renderTab(routeName: TabKey) {
    const meta = TAB_META[routeName];
    const isFocused = activeRouteName === routeName;
    const Icon = meta.Icon;
    const targetRoute = state.routes.find((r) => r.name === routeName);

    return (
      <Pressable
        key={routeName}
        onPress={() => {
          if (!isFocused && targetRoute) {
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            navigateToTab(targetRoute.key);
          }
        }}
        style={styles.navItem}
        accessibilityRole="tab"
        accessibilityState={{ selected: isFocused }}
        accessibilityLabel={meta.label}
      >
        <View style={[styles.indicator, isFocused && styles.indicatorActive]}>
          <Icon
            size={22}
            color={isFocused ? colors.bgBrand : colors.textSecondary}
            strokeWidth={isFocused ? 2.2 : 1.9}
          />
        </View>
        <Text style={[styles.label, isFocused && styles.labelActive]}>
          {meta.label}
        </Text>
      </Pressable>
    );
  }

  return (
    <View
      style={[
        styles.bar,
        { paddingBottom: Math.max(12, insets.bottom + 6) },
      ]}
    >
      {renderTab('index')}
      {renderTab('two')}

      {/* Centered Gold Add Credit FAB — Figma 28:245 (I28:245;12:171) */}
      <Pressable
        onPress={() => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          router.push({
            pathname: '/quick-entry',
            params: { mode: 'CREDIT' },
          });
        }}
        style={({ pressed }) => [styles.fab, pressed && styles.fabPressed]}
        accessibilityLabel="Add credit"
      >
        <Plus size={26} color={colors.bgBrandStrong} strokeWidth={2.5} />
      </Pressable>

      {renderTab('orders')}
      {renderTab('more')}
    </View>
  );
}

export default function TabLayout() {
  const { data: me, isLoading } = useMobileMe();

  if (isLoading) {
    return (
      <View style={styles.gateWrap}>
        <ActivityIndicator size="large" color={colors.bgBrand} />
      </View>
    );
  }

  if (!me) {
    return <Redirect href="/auth/welcome" />;
  }
  if (me.owner.hasPin === false) {
    return <Redirect href="/auth/pin-setup" />;
  }
  if (me.owner.pinUnlocked === false) {
    return <Redirect href="/auth/lock" />;
  }
  if (!me.shop?.name?.trim()) {
    return <Redirect href="/onboarding/language" />;
  }

  return (
    <Tabs
      tabBar={(props) => <FigmaBottomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'fade',
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home' }} />
      <Tabs.Screen name="two" options={{ title: 'Customers' }} />
      <Tabs.Screen name="orders" options={{ title: 'Orders' }} />
      <Tabs.Screen name="more" options={{ title: 'More' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  gateWrap: {
    flex: 1,
    backgroundColor: colors.bgCanvas,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderTopWidth: 1,
    borderTopColor: colors.borderDefault,
    paddingTop: 6,
    paddingHorizontal: 12,
  },
  navItem: {
    width: 64,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  indicator: {
    width: 56,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  indicatorActive: {
    backgroundColor: colors.bgBrandSubtle,
  },
  label: {
    fontSize: 12.5,
    lineHeight: 16,
    fontFamily: 'Manrope_500Medium',
    color: colors.textSecondary,
  },
  labelActive: {
    fontFamily: 'Manrope_700Bold',
    color: colors.bgBrand,
  },
  fab: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.bgAccent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0E1F17',
    shadowOpacity: 0.12,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  fabPressed: {
    transform: [{ scale: 0.95 }],
  },
});
