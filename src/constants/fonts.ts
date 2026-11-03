export const FontFamily = {
  regular: 'Inter-Regular',
  medium: 'Inter-Medium',
  semiBold: 'Inter-SemiBold',
  bold: 'Inter-Bold',
  extraBold: 'Inter-ExtraBold',
} as const;

export const FontFaces = {
  'Inter-Regular': require('@/assets/fonts/Inter_400Regular.ttf'),
  'Inter-Medium': require('@/assets/fonts/Inter_500Medium.ttf'),
  'Inter-SemiBold': require('@/assets/fonts/Inter_600SemiBold.ttf'),
  'Inter-Bold': require('@/assets/fonts/Inter_700Bold.ttf'),
  'Inter-ExtraBold': require('@/assets/fonts/Inter_800ExtraBold.ttf'),
};
