import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { FontFaces } from '@/constants/fonts';

import { FinancialProvider } from '@/context/FinancialContext';
import { FinancialRefreshBanner } from '@/components/FinancialRefreshBanner';
import { QuickCategorizeModal } from '@/components/QuickCategorizeModal';
import { ShareIntentHandler } from '@/components/ShareIntentHandler';

export default function RootLayout() {
  const [fontsLoaded] = useFonts(FontFaces);

  if (!fontsLoaded) return null;

  return (
    <FinancialProvider>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <FinancialRefreshBanner />
        <QuickCategorizeModal />
        <ShareIntentHandler />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: '#0b0b0f' },
            animation: 'fade',
            animationDuration: 200,
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false, animation: 'fade', animationDuration: 190 }} />
          <Stack.Screen name="budgets" options={{ animation: 'fade', animationDuration: 190 }} />
          <Stack.Screen name="activity" options={{ animation: 'fade', animationDuration: 190 }} />
          <Stack.Screen name="settings" options={{ animation: 'fade', animationDuration: 190 }} />
          <Stack.Screen name="income" options={{ animation: 'fade_from_bottom', animationDuration: 220 }} />
          <Stack.Screen name="expense" options={{ animation: 'fade_from_bottom', animationDuration: 220 }} />
          <Stack.Screen name="transfer" options={{ animation: 'fade_from_bottom', animationDuration: 220 }} />
          <Stack.Screen name="transaction/add" options={{ animation: 'fade_from_bottom', animationDuration: 220 }} />
          <Stack.Screen name="budgets/add" options={{ animation: 'fade_from_bottom', animationDuration: 220 }} />
          <Stack.Screen name="transaction/edit" options={{ animation: 'slide_from_right', animationDuration: 220 }} />
          <Stack.Screen name="budgets/edit" options={{ animation: 'slide_from_right', animationDuration: 220 }} />
          <Stack.Screen name="refund/add" options={{ animation: 'slide_from_right', animationDuration: 220 }} />
          <Stack.Screen name="accounts/index" options={{ animation: 'slide_from_right', animationDuration: 220 }} />
          <Stack.Screen name="accounts/add" options={{ animation: 'slide_from_right', animationDuration: 220 }} />
          <Stack.Screen name="accounts/edit" options={{ animation: 'slide_from_right', animationDuration: 220 }} />
          <Stack.Screen name="language" options={{ animation: 'slide_from_right', animationDuration: 220 }} />
          <Stack.Screen name="currency" options={{ animation: 'slide_from_right', animationDuration: 220 }} />
          <Stack.Screen name="categories/index" options={{ animation: 'slide_from_right', animationDuration: 220 }} />
        </Stack>
      </SafeAreaProvider>
    </FinancialProvider>
  );
}
