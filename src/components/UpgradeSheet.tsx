import React from 'react';
import { Alert, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BottomSheetModal } from '@/components/BottomSheetModal';
import { ScalePressable } from '@/components/ScalePressable';
import { TablerIcon, TablerIconName } from '@/components/TablerIcon';
import { FULL_VERSION_URL } from '@/constants/featureFlags';
import { FontFamily } from '@/constants/fonts';
import { TranslationKey } from '@/constants/i18n';
import { BorderRadius, Colors, Spacing } from '@/constants/theme';
import { useFinancial } from '@/context/FinancialContext';

interface UpgradeSheetProps {
  visible: boolean;
  onClose: () => void;
}

const FEATURES: {
  icon: TablerIconName;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
}[] = [
  {
    icon: 'bolt',
    titleKey: 'upgrade.featureAutoCaptureTitle',
    bodyKey: 'upgrade.featureAutoCaptureBody',
  },
  {
    icon: 'receipt',
    titleKey: 'upgrade.featureStagingTitle',
    bodyKey: 'upgrade.featureStagingBody',
  },
  {
    icon: 'shield-check',
    titleKey: 'upgrade.featurePrivacyTitle',
    bodyKey: 'upgrade.featurePrivacyBody',
  },
];

/**
 * Lite-build upgrade modal introducing STASH Full's Auto-Capture capabilities
 * and linking out to the configurable EXPO_PUBLIC_FULL_VERSION_URL.
 */
export const UpgradeSheet: React.FC<UpgradeSheetProps> = ({ visible, onClose }) => {
  return (
    <BottomSheetModal visible={visible} onClose={onClose} sheetStyle={styles.sheetContainer}>
      {(requestClose) => <UpgradeSheetBody onRequestClose={requestClose} />}
    </BottomSheetModal>
  );
};

function UpgradeSheetBody({ onRequestClose }: { onRequestClose: () => void }) {
  const { t } = useFinancial();

  const handleOpenFullVersion = async () => {
    try {
      await Linking.openURL(FULL_VERSION_URL);
    } catch {
      Alert.alert(t('common.error'), t('upgrade.openLinkError'));
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerIcon}>
          <TablerIcon name="bolt" size={24} color={Colors.cardBackground} stroke={2.1} />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.badge}>{t('upgrade.badge')}</Text>
          <Text style={styles.title}>{t('upgrade.title')}</Text>
        </View>
        <ScalePressable
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
          onPress={onRequestClose}
          style={styles.closeButton}
        >
          <TablerIcon name="x" size={18} color={Colors.textSecondary} stroke={2.2} />
        </ScalePressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.subtitle}>{t('upgrade.subtitle')}</Text>

        <View style={styles.featureList}>
          {FEATURES.map((feature) => (
            <View key={feature.titleKey} style={styles.featureCard}>
              <View style={styles.featureIconBox}>
                <TablerIcon name={feature.icon} size={22} color={Colors.accent} stroke={1.9} />
              </View>
              <View style={styles.featureCopy}>
                <Text style={styles.featureTitle}>{t(feature.titleKey)}</Text>
                <Text style={styles.featureBody}>{t(feature.bodyKey)}</Text>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        <ScalePressable
          activeScale={0.98}
          onPress={() => void handleOpenFullVersion()}
          style={styles.ctaButton}
        >
          <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.82} style={styles.ctaText}>
            {t('upgrade.ctaButton')}
          </Text>
          <TablerIcon name="arrow-up-right" size={18} color={Colors.cardBackground} stroke={2.4} />
        </ScalePressable>

        <ScalePressable activeScale={0.98} onPress={onRequestClose} style={styles.dismissButton}>
          <Text style={styles.dismissText}>{t('upgrade.laterButton')}</Text>
        </ScalePressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheetContainer: {
    backgroundColor: Colors.background,
  },
  container: {
    gap: Spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerText: {
    flex: 1,
  },
  badge: {
    fontSize: 10,
    fontFamily: FontFamily.bold,
    color: Colors.accent,
    letterSpacing: 0.8,
  },
  title: {
    marginTop: 2,
    fontSize: 20,
    fontFamily: FontFamily.extraBold,
    color: Colors.textPrimary,
  },
  closeButton: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    maxHeight: 360,
  },
  scrollContent: {
    gap: Spacing.lg,
    paddingBottom: Spacing.xs,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 20,
    fontFamily: FontFamily.medium,
    color: Colors.textSecondary,
  },
  featureList: {
    gap: Spacing.md,
  },
  featureCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    padding: Spacing.md + 2,
  },
  featureIconBox: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.accentDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  featureCopy: {
    flex: 1,
    gap: 3,
  },
  featureTitle: {
    fontSize: 14,
    fontFamily: FontFamily.bold,
    color: Colors.textPrimary,
  },
  featureBody: {
    fontSize: 12,
    lineHeight: 18,
    fontFamily: FontFamily.medium,
    color: Colors.textSecondary,
  },
  footer: {
    gap: Spacing.sm + 2,
  },
  ctaButton: {
    height: 50,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
  },
  ctaText: {
    fontSize: 15,
    fontFamily: FontFamily.extraBold,
    color: Colors.cardBackground,
  },
  dismissButton: {
    height: 42,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dismissText: {
    fontSize: 14,
    fontFamily: FontFamily.bold,
    color: Colors.textSecondary,
  },
});
