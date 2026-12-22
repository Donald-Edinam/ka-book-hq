import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
  Manrope_800ExtraBold,
} from '@expo-google-fonts/manrope';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import * as Network from 'expo-network';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { setOnlineStatus, startSyncLoop, stopSyncLoop } from '@/src/lib/sync';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
          },
        },
      }),
  );

  const [loaded, error] = useFonts({
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
  });

  const network = Network.useNetworkState();

  useEffect(() => {
    if (error) throw error;
  }, [error]);

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync();
    }
  }, [loaded]);

  useEffect(() => {
    startSyncLoop();
    return () => stopSyncLoop();
  }, []);

  useEffect(() => {
    const online =
      network.isConnected !== false && network.isInternetReachable !== false;
    setOnlineStatus(online);
  }, [network.isConnected, network.isInternetReachable]);

  if (!loaded) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <QueryClientProvider client={queryClient}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: '#F6F0E4' },
            animation: 'fade',
            animationDuration: 180,
          }}
        >
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="auth/welcome" options={{ animation: 'fade' }} />
          <Stack.Screen
            name="auth/phone"
            options={{ animation: 'ios_from_right' }}
          />
          <Stack.Screen
            name="auth/code"
            options={{ animation: 'ios_from_right' }}
          />
          <Stack.Screen
            name="auth/pin-setup"
            options={{ animation: 'ios_from_right' }}
          />
          <Stack.Screen name="auth/lock" options={{ animation: 'fade' }} />
          <Stack.Screen
            name="onboarding/language"
            options={{ animation: 'fade' }}
          />
          <Stack.Screen
            name="onboarding/shop"
            options={{ animation: 'ios_from_right' }}
          />
          <Stack.Screen
            name="onboarding/momo"
            options={{ animation: 'ios_from_right' }}
          />
          <Stack.Screen
            name="onboarding/customers"
            options={{ animation: 'ios_from_right' }}
          />
          <Stack.Screen
            name="onboarding/ready"
            options={{ animation: 'fade' }}
          />
          <Stack.Screen
            name="customers/[id]"
            options={{
              animation: 'ios_from_right',
              gestureEnabled: true,
            }}
          />
          <Stack.Screen
            name="products"
            options={{
              animation: 'ios_from_right',
              gestureEnabled: true,
            }}
          />
          <Stack.Screen
            name="reminders"
            options={{
              animation: 'ios_from_right',
              gestureEnabled: true,
            }}
          />
          <Stack.Screen
            name="orders/[id]"
            options={{
              animation: 'ios_from_right',
              gestureEnabled: true,
            }}
          />
          <Stack.Screen
            name="settings"
            options={{
              animation: 'ios_from_right',
              gestureEnabled: true,
            }}
          />
          <Stack.Screen
            name="notifications"
            options={{
              animation: 'ios_from_right',
              gestureEnabled: true,
            }}
          />
          <Stack.Screen
            name="quick-entry"
            options={{
              presentation: 'modal',
              animation: 'slide_from_bottom',
            }}
          />
        </Stack>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
