import { Colors } from './colors';

export { Colors };

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 23, // Matches standard 23px screen horizontal margin
  xxxl: 28,
} as const;

export const BorderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  tile: 16,
  card: 20,
  pill: 38,
  full: 9999,
} as const;

export const Typography = {
  appTitle: {
    fontSize: 36,
    fontWeight: '800' as const,
    color: Colors.textPrimary,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
    textTransform: 'uppercase' as const,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
  },
  balanceLabel: {
    fontSize: 15,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
    textTransform: 'uppercase' as const,
  },
  balanceAmount: {
    fontSize: 32,
    fontWeight: '700' as const,
    color: Colors.accent,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
  },
  body: {
    fontSize: 14,
    fontWeight: '500' as const,
    color: Colors.textSecondary,
  },
  caption: {
    fontSize: 10,
    fontWeight: '500' as const,
    color: Colors.textSecondary,
  },
  actionLabel: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: Colors.textPrimary,
  },
};

export const MaxContentWidth = 393; // Matches Figma 393px width

