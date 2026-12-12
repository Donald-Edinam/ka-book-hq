import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import * as Network from 'expo-network';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import 'react-native-reanimated';
import { flushOutbox } from '@/src/lib/offlineDb';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  initialRouteName: '(tabs)',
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
    if (network.isConnected && network.isInternetReachable !== false) {
      void flushOutbox().then((res) => {
        if (res.synced > 0) {
          void queryClient.invalidateQueries({ queryKey: ['mobile'] });
        }
      });
    }
  }, [network.isConnected, network.isInternetReachable, queryClient]);

  if (!loaded) {
    return null;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="auth/welcome" />
        <Stack.Screen name="auth/phone" />
        <Stack.Screen name="auth/code" />
        <Stack.Screen
          name="quick-entry"
          options={{ presentation: 'modal' }}
        />
      </Stack>
    </QueryClientProvider>
  );
}
