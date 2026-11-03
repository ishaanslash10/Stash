import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Colors } from '@/constants/theme';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { FontFaces } from '@/constants/fonts';

import { FinancialProvider } from '@/context/FinancialContext';
import { FinancialRefreshBanner } from '@/components/FinancialRefreshBanner';

export default function RootLayout() {
  const [fontsLoaded] = useFonts(FontFaces);

  if (!fontsLoaded) return null;

  return (
    <FinancialProvider>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <FinancialRefreshBanner />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: Colors.background },
            animation: 'fade',
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
        </Stack>
      </SafeAreaProvider>
    </FinancialProvider>
  );
}
