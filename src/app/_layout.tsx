import '@/lib/storage';

import { BalooBhaijaan2_700Bold } from '@expo-google-fonts/baloo-bhaijaan-2/700Bold';
import { BalooBhaijaan2_800ExtraBold } from '@expo-google-fonts/baloo-bhaijaan-2/800ExtraBold';
import { Cairo_400Regular } from '@expo-google-fonts/cairo/400Regular';
import { Cairo_600SemiBold } from '@expo-google-fonts/cairo/600SemiBold';
import { Cairo_700Bold } from '@expo-google-fonts/cairo/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';

import { DemoFrame } from '@/components/demo-badge';
import { I18nProvider, useI18n } from '@/i18n';
import { AuthProvider, useAuth } from '@/providers/auth';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    BalooBhaijaan2_700Bold,
    BalooBhaijaan2_800ExtraBold,
    Cairo_400Regular,
    Cairo_600SemiBold,
    Cairo_700Bold,
  });

  if (!loaded && !error) return null;

  return (
    <I18nProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <RootNavigator />
      </AuthProvider>
    </I18nProvider>
  );
}

function RootNavigator() {
  const { session, ready } = useAuth();
  const { isRTL } = useI18n();

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.sand }} />;

  return (
    // ⚠️ TEST MODE — DemoFrame adds the DEMO band in Demo mode; remove before finals.
    <DemoFrame userId={session?.user.id ?? null}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.sand },
          animation: isRTL ? 'slide_from_left' : 'slide_from_right',
        }}>
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="index" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="collection" />
          <Stack.Screen name="feedback" />
          <Stack.Screen name="report" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
          <Stack.Screen name="clean" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
        </Stack.Protected>
      </Stack>
    </DemoFrame>
  );
}
