import React, { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  JsIngestDiagnosticOutcome,
  mergeCaptureDiagnostics,
  NativeCaptureDecision,
} from '@/application/nativeNotificationBridge';
import { AutoCaptureSetupSheet } from '@/components/AutoCaptureSetupModal';
import { BottomSheetModal } from '@/components/BottomSheetModal';
import { ScalePressable } from '@/components/ScalePressable';
import { TablerIcon } from '@/components/TablerIcon';
import { SHOW_DEV_TOOLS } from '@/constants/featureFlags';
import { FontFamily } from '@/constants/fonts';
import { CAPTURE_SOURCE_PRESETS, normalizePackageList } from '@/constants/notificationSources';
import { BorderRadius, Colors, Spacing } from '@/constants/theme';
import { useFinancial } from '@/context/FinancialContext';
import { triggerEaseInOutLayout } from '@/utils/animations';

const card = Colors.cardBackground;
const dark = Colors.background;
const lime = Colors.accent;

interface AutoCaptureSettingsSheetProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * Dedicated Settings modal sheet containing Auto-Capture opt-in controls,
 * notification access setup guide, monitored app allowlist, and (in dev builds)
 * native capture diagnostics.
 */
export const AutoCaptureSettingsSheet: React.FC<AutoCaptureSettingsSheetProps> = ({
  visible,
  onClose,
}) => {
  return (
    <BottomSheetModal visible={visible} onClose={onClose} sheetStyle={styles.sheetContainer}>
      {(requestClose) => <AutoCaptureSettingsBody onRequestClose={requestClose} />}
    </BottomSheetModal>
  );
};

function AutoCaptureSettingsBody({ onRequestClose }: { onRequestClose: () => void }) {
  const {
    nativeCaptureSupported,
    notificationPermissionGranted,
    autoCaptureEnabled,
    allowedCapturePackages,
    captureDiagnostics,
    recentJsIngestOutcomes,
    refreshNotificationPermission,
    refreshCaptureDiagnostics,
    openNotificationSettings,
    setAutoCaptureEnabled,
    setAllowedCapturePackages,
    t,
  } = useFinancial();

  const [view, setView] = useState<'main' | 'guide'>('main');
  const [customPackageInput, setCustomPackageInput] = useState('');
  const [diagRefreshing, setDiagRefreshing] = useState(false);
  const hasOpenedSetupGuideRef = useRef(false);

  useEffect(() => {
    if (nativeCaptureSupported && SHOW_DEV_TOOLS) {
      void refreshCaptureDiagnostics().catch(() => undefined);
    }
  }, [nativeCaptureSupported, refreshCaptureDiagnostics]);

  if (view === 'guide') {
    return (
      <AutoCaptureSetupSheet
        onRequestClose={() => {
          triggerEaseInOutLayout();
          setView('main');
        }}
      />
    );
  }

  const presetPackagesSet = new Set(CAPTURE_SOURCE_PRESETS.map((p) => p.packageName));
  const customPackages = allowedCapturePackages.filter((pkg) => !presetPackagesSet.has(pkg));

  const diagnosticRows = SHOW_DEV_TOOLS
    ? mergeCaptureDiagnostics(
        captureDiagnostics.recentNotifications,
        recentJsIngestOutcomes
      )
    : [];

  const handleToggleAutoCapture = async () => {
    const nextEnabled = !autoCaptureEnabled;
    try {
      await setAutoCaptureEnabled(nextEnabled);
      if (nextEnabled) {
        const granted = await refreshNotificationPermission().catch(
          () => notificationPermissionGranted
        );
        if (!granted || !hasOpenedSetupGuideRef.current) {
          hasOpenedSetupGuideRef.current = true;
          triggerEaseInOutLayout();
          setView('guide');
        }
      }
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'));
    }
  };

  const togglePackage = async (packageName: string) => {
    try {
      const next = allowedCapturePackages.includes(packageName)
        ? allowedCapturePackages.filter((pkg) => pkg !== packageName)
        : [...allowedCapturePackages, packageName];
      await setAllowedCapturePackages(next);
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'));
    }
  };

  const handleAddCustomPackage = async () => {
    const trimmed = customPackageInput.trim();
    if (!trimmed) return;
    try {
      await setAllowedCapturePackages(normalizePackageList([...allowedCapturePackages, trimmed]));
      setCustomPackageInput('');
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'));
    }
  };

  const handleAllowAppFromDiagnostic = async (packageName: string) => {
    const trimmed = packageName.trim();
    if (!trimmed) return;
    try {
      await setAllowedCapturePackages(normalizePackageList([...allowedCapturePackages, trimmed]));
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'));
    }
  };

  const handleRefreshDiagnostics = async () => {
    if (diagRefreshing) return;
    try {
      setDiagRefreshing(true);
      await refreshCaptureDiagnostics();
    } catch (err: any) {
      Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'));
    } finally {
      setDiagRefreshing(false);
    }
  };

  return (
    <View style={styles.sheetBody}>
      {/* Sheet Header */}
      <View style={styles.headerRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{t('capture.sectionTitle')}</Text>
          <Text style={styles.subtitle}>{t('capture.sectionSubtitle')}</Text>
        </View>
        {nativeCaptureSupported ? (
          <View
            style={[
              styles.statusPill,
              notificationPermissionGranted ? styles.statusOn : styles.statusOff,
            ]}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
              style={[
                styles.statusText,
                notificationPermissionGranted ? styles.statusTextOn : styles.statusTextOff,
              ]}
            >
              {t(notificationPermissionGranted ? 'capture.statusGranted' : 'capture.statusRequired')}
            </Text>
          </View>
        ) : null}
        <ScalePressable
          activeScale={0.9}
          onPress={onRequestClose}
          style={styles.closeBtn}
          accessibilityRole="button"
          accessibilityLabel={t('common.close')}
        >
          <TablerIcon name="x" size={18} color={Colors.textPrimary} />
        </ScalePressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {!nativeCaptureSupported ? (
          <View style={styles.fallbackBox}>
            <Text style={styles.fallbackTitle}>{t('capture.unavailableTitle')}</Text>
            <Text style={styles.fallbackBody}>{t('capture.unavailableBody')}</Text>
          </View>
        ) : (
          <>
            <View style={styles.actionRow}>
              <ScalePressable
                onPress={() => void openNotificationSettings()}
                style={[styles.accessBtn, { flex: 1.35 }]}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={styles.accessBtnText}
                >
                  {t('capture.openSettingsButton')}
                </Text>
              </ScalePressable>
              <ScalePressable
                onPress={() => {
                  hasOpenedSetupGuideRef.current = true;
                  triggerEaseInOutLayout();
                  setView('guide');
                }}
                style={styles.guideBtn}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={styles.guideBtnText}
                >
                  {t('capture.setupGuideButton')}
                </Text>
              </ScalePressable>
            </View>

            <ScalePressable
              activeScale={0.985}
              onPress={() => void handleToggleAutoCapture()}
              accessibilityRole="switch"
              accessibilityState={{ checked: autoCaptureEnabled }}
              style={styles.toggleRow}
            >
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={styles.toggleTitle}>{t('capture.enableLabel')}</Text>
                <Text style={styles.toggleHint}>{t('capture.enableHint')}</Text>
              </View>
              <View style={[styles.switchTrack, !autoCaptureEnabled && styles.switchTrackOff]}>
                <View
                  style={[
                    styles.switchThumb,
                    autoCaptureEnabled ? styles.switchThumbOn : styles.switchThumbOff,
                  ]}
                />
              </View>
            </ScalePressable>

            <Text style={styles.appsLabel}>{t('capture.monitoredApps')}</Text>
            <View style={styles.presetGrid}>
              {CAPTURE_SOURCE_PRESETS.map((preset) => {
                const active = allowedCapturePackages.includes(preset.packageName);
                return (
                  <ScalePressable
                    key={preset.id}
                    activeScale={0.96}
                    onPress={() => void togglePackage(preset.packageName)}
                    style={[styles.appChip, active && styles.appChipOn]}
                  >
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={[styles.appText, active && styles.appTextOn]}
                    >
                      {preset.label}
                    </Text>
                  </ScalePressable>
                );
              })}
              {customPackages.map((pkg) => (
                <ScalePressable
                  key={pkg}
                  activeScale={0.96}
                  onPress={() => void togglePackage(pkg)}
                  style={[styles.appChip, styles.appChipOn]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    style={[styles.appText, styles.appTextOn]}
                  >
                    {pkg} ×
                  </Text>
                </ScalePressable>
              ))}
            </View>

            <View style={styles.customRow}>
              <TextInput
                value={customPackageInput}
                onChangeText={setCustomPackageInput}
                placeholder={t('capture.customPkgPlaceholder')}
                placeholderTextColor={Colors.textSecondary}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.customInput}
              />
              <ScalePressable
                disabled={!customPackageInput.trim()}
                onPress={() => void handleAddCustomPackage()}
                style={[styles.addBtn, !customPackageInput.trim() && styles.disabledBtn]}
              >
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={styles.addBtnText}
                >
                  {t('capture.addPkgButton')}
                </Text>
              </ScalePressable>
            </View>

            {/* Capture Diagnostics (Dev Builds Only) */}
            {SHOW_DEV_TOOLS && (
              <View style={styles.diagContainer}>
                <View style={styles.diagHeaderRow}>
                  <Text style={styles.diagTitle}>{t('capture.diagnosticsTitle')}</Text>
                  <ScalePressable
                    disabled={diagRefreshing}
                    onPress={() => void handleRefreshDiagnostics()}
                    style={[styles.diagRefreshBtn, diagRefreshing && styles.disabledBtn]}
                  >
                    <Text style={styles.diagRefreshText}>{t('capture.diagnosticsRefresh')}</Text>
                  </ScalePressable>
                </View>

                <View
                  style={[
                    styles.diagServiceBox,
                    captureDiagnostics.serviceConnected
                      ? styles.diagServiceBoxOn
                      : styles.diagServiceBoxOff,
                  ]}
                >
                  <View
                    style={[
                      styles.diagStatusDot,
                      captureDiagnostics.serviceConnected
                        ? styles.diagStatusDotOn
                        : styles.diagStatusDotOff,
                    ]}
                  />
                  <Text style={styles.diagServiceLabel}>{t('capture.serviceBoundLabel')}</Text>
                  <Text
                    style={[
                      styles.diagServiceValue,
                      captureDiagnostics.serviceConnected
                        ? styles.diagServiceValueOn
                        : styles.diagServiceValueOff,
                    ]}
                  >
                    {t(
                      captureDiagnostics.serviceConnected
                        ? 'capture.serviceConnected'
                        : 'capture.serviceNotBound'
                    )}
                  </Text>
                </View>

                {diagnosticRows.length === 0 ? (
                  <Text style={styles.diagEmpty}>{t('capture.diagnosticsEmpty')}</Text>
                ) : (
                  <View style={styles.diagList}>
                    {diagnosticRows.map((row) => {
                      const displaySnippet =
                        row.title && row.textSnippet && !row.textSnippet.startsWith(row.title)
                          ? `${row.title}: ${row.textSnippet}`
                          : row.textSnippet || row.title || '';
                      const showAllowBtn =
                        row.nativeDecision === 'ignored_package_not_allowed' &&
                        Boolean(row.sourcePackage);
                      const alreadyAllowed =
                        showAllowBtn && allowedCapturePackages.includes(row.sourcePackage);

                      return (
                        <View key={row.id} style={styles.diagRow}>
                          <View style={styles.diagRowTop}>
                            <Text numberOfLines={1} ellipsizeMode="middle" style={styles.diagPkg}>
                              {row.sourcePackage || 'unknown'}
                            </Text>
                            <Text style={styles.diagTime}>
                              {formatDiagnosticTime(row.timestampMs)}
                            </Text>
                          </View>

                          {displaySnippet ? (
                            <Text numberOfLines={2} style={styles.diagSnippet}>
                              {displaySnippet}
                            </Text>
                          ) : null}

                          <View style={styles.diagMetaRow}>
                            <View style={styles.diagBadges}>
                              {row.nativeDecision ? (
                                <View
                                  style={[
                                    styles.diagPill,
                                    getNativeDecisionPillStyle(row.nativeDecision),
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.diagPillText,
                                      getNativeDecisionTextStyle(row.nativeDecision),
                                    ]}
                                  >
                                    {t('capture.kotlinDecisionLabel', {
                                      decision: row.nativeDecision,
                                    })}
                                  </Text>
                                </View>
                              ) : null}

                              {row.jsOutcome ? (
                                <View
                                  style={[
                                    styles.diagPill,
                                    getJsOutcomePillStyle(row.jsOutcome),
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.diagPillText,
                                      getJsOutcomeTextStyle(row.jsOutcome),
                                    ]}
                                  >
                                    {t('capture.jsOutcomeLabel', { outcome: row.jsOutcome })}
                                  </Text>
                                </View>
                              ) : row.nativeDecision === 'staged' ? (
                                <View style={styles.diagPillMuted}>
                                  <Text style={styles.diagPillTextMuted}>
                                    {t('capture.jsOutcomeLabel', {
                                      outcome: t('capture.jsPendingFlush'),
                                    })}
                                  </Text>
                                </View>
                              ) : null}
                            </View>

                            {showAllowBtn ? (
                              alreadyAllowed ? (
                                <View style={styles.diagAllowedPill}>
                                  <Text style={styles.diagAllowedPillText}>
                                    {t('capture.allowedAppDone')}
                                  </Text>
                                </View>
                              ) : (
                                <ScalePressable
                                  onPress={() => void handleAllowAppFromDiagnostic(row.sourcePackage)}
                                  style={styles.diagAllowBtn}
                                >
                                  <Text style={styles.diagAllowBtnText}>
                                    {t('capture.allowAppButton')}
                                  </Text>
                                </ScalePressable>
                              )
                            ) : null}
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function formatDiagnosticTime(timestampMs: number): string {
  const d = new Date(timestampMs);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
}

function getNativeDecisionPillStyle(decision: NativeCaptureDecision) {
  if (decision === 'staged') return styles.diagPillLime;
  if (decision === 'ignored_package_not_allowed') return styles.diagPillAmber;
  if (decision === 'ignored_disabled') return styles.diagPillDanger;
  return styles.diagPillMuted;
}

function getNativeDecisionTextStyle(decision: NativeCaptureDecision) {
  if (decision === 'staged') return styles.diagPillTextLime;
  if (decision === 'ignored_package_not_allowed') return styles.diagPillTextAmber;
  if (decision === 'ignored_disabled') return styles.diagPillTextDanger;
  return styles.diagPillTextMuted;
}

function getJsOutcomePillStyle(outcome: JsIngestDiagnosticOutcome) {
  if (outcome === 'queued') return styles.diagPillLime;
  if (outcome === 'duplicate') return styles.diagPillAmber;
  return styles.diagPillDanger;
}

function getJsOutcomeTextStyle(outcome: JsIngestDiagnosticOutcome) {
  if (outcome === 'queued') return styles.diagPillTextLime;
  if (outcome === 'duplicate') return styles.diagPillTextAmber;
  return styles.diagPillTextDanger;
}

const styles = StyleSheet.create({
  sheetContainer: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xl,
    maxHeight: '86%',
  },
  sheetBody: {
    width: '100%',
    gap: Spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  title: {
    fontSize: 20,
    fontFamily: FontFamily.extraBold,
    color: Colors.textPrimary,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 11,
    fontFamily: FontFamily.bold,
    color: Colors.textSecondary,
    letterSpacing: 0.3,
  },
  statusPill: {
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
    borderWidth: 1,
    maxWidth: '40%',
  },
  statusOn: {
    backgroundColor: Colors.accentDim,
    borderColor: lime,
  },
  statusOff: {
    backgroundColor: Colors.dangerDim,
    borderColor: Colors.danger,
  },
  statusText: {
    fontSize: 11,
    fontFamily: FontFamily.bold,
  },
  statusTextOn: {
    color: lime,
  },
  statusTextOff: {
    color: Colors.danger,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: dark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    maxHeight: 480,
  },
  scrollContent: {
    gap: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  fallbackBox: {
    borderRadius: BorderRadius.lg,
    backgroundColor: dark,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    padding: Spacing.md,
    gap: Spacing.xs,
  },
  fallbackTitle: {
    fontSize: 13,
    fontFamily: FontFamily.bold,
    color: Colors.textPrimary,
  },
  fallbackBody: {
    fontSize: 12,
    fontFamily: FontFamily.regular,
    color: Colors.textSecondary,
    lineHeight: 17,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  accessBtn: {
    height: 44,
    borderRadius: BorderRadius.full,
    backgroundColor: lime,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md + 2,
  },
  accessBtnText: {
    fontSize: 13,
    fontFamily: FontFamily.extraBold,
    color: '#111114',
  },
  guideBtn: {
    flex: 0.85,
    height: 44,
    borderRadius: BorderRadius.full,
    backgroundColor: dark,
    borderWidth: 1,
    borderColor: lime,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  guideBtnText: {
    fontSize: 12,
    fontFamily: FontFamily.bold,
    color: lime,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: BorderRadius.lg,
    backgroundColor: dark,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 2,
  },
  toggleTitle: {
    fontSize: 14,
    fontFamily: FontFamily.bold,
    color: Colors.textPrimary,
  },
  toggleHint: {
    marginTop: 2,
    fontSize: 11,
    fontFamily: FontFamily.regular,
    color: Colors.textSecondary,
    lineHeight: 15,
  },
  switchTrack: {
    width: 36,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: lime,
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  switchTrackOff: {
    opacity: 0.55,
  },
  switchThumb: {
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: lime,
  },
  switchThumbOn: {
    alignSelf: 'flex-end',
  },
  switchThumbOff: {
    alignSelf: 'flex-start',
  },
  appsLabel: {
    fontSize: 12,
    fontFamily: FontFamily.bold,
    color: Colors.textSecondary,
  },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  appChip: {
    borderRadius: BorderRadius.md,
    backgroundColor: dark,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
  },
  appChipOn: {
    backgroundColor: lime,
    borderColor: lime,
  },
  appText: {
    fontSize: 12,
    fontFamily: FontFamily.bold,
    color: Colors.textPrimary,
  },
  appTextOn: {
    color: '#111114',
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  customInput: {
    flex: 1,
    minWidth: 0,
    height: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: dark,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    paddingHorizontal: Spacing.md,
    color: Colors.textPrimary,
    fontFamily: FontFamily.medium,
    fontSize: 12,
  },
  addBtn: {
    height: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: dark,
    borderWidth: 1,
    borderColor: lime,
    paddingHorizontal: Spacing.md + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBtnText: {
    fontSize: 12,
    fontFamily: FontFamily.bold,
    color: lime,
  },
  disabledBtn: {
    opacity: 0.45,
  },
  diagContainer: {
    marginTop: Spacing.xs,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.divider,
    gap: Spacing.sm,
  },
  diagHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  diagTitle: {
    fontSize: 12,
    fontFamily: FontFamily.bold,
    color: Colors.textSecondary,
  },
  diagRefreshBtn: {
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    backgroundColor: dark,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
  },
  diagRefreshText: {
    fontSize: 11,
    fontFamily: FontFamily.bold,
    color: lime,
  },
  diagServiceBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 1,
  },
  diagServiceBoxOn: {
    backgroundColor: Colors.accentDim,
    borderColor: lime,
  },
  diagServiceBoxOff: {
    backgroundColor: Colors.dangerDim,
    borderColor: Colors.danger,
  },
  diagStatusDot: {
    width: 7,
    height: 7,
    borderRadius: BorderRadius.full,
  },
  diagStatusDotOn: {
    backgroundColor: lime,
  },
  diagStatusDotOff: {
    backgroundColor: Colors.danger,
  },
  diagServiceLabel: {
    fontSize: 11,
    fontFamily: FontFamily.bold,
    color: Colors.textPrimary,
  },
  diagServiceValue: {
    fontSize: 11,
    fontFamily: FontFamily.bold,
    flexShrink: 1,
  },
  diagServiceValueOn: {
    color: lime,
  },
  diagServiceValueOff: {
    color: Colors.danger,
  },
  diagEmpty: {
    fontSize: 11,
    fontFamily: FontFamily.regular,
    color: Colors.textSecondary,
    lineHeight: 16,
  },
  diagList: {
    gap: Spacing.sm,
  },
  diagRow: {
    borderRadius: BorderRadius.md,
    backgroundColor: dark,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    padding: Spacing.sm + 2,
    gap: 5,
  },
  diagRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  diagPkg: {
    flex: 1,
    minWidth: 0,
    fontSize: 11,
    fontFamily: FontFamily.bold,
    color: Colors.textPrimary,
  },
  diagTime: {
    fontSize: 10,
    fontFamily: FontFamily.medium,
    color: Colors.textSecondary,
  },
  diagSnippet: {
    fontSize: 11,
    fontFamily: FontFamily.regular,
    color: Colors.textSecondary,
    lineHeight: 15,
  },
  diagMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginTop: 2,
  },
  diagBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    flex: 1,
    minWidth: 0,
  },
  diagPill: {
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  diagPillLime: {
    borderColor: lime,
    backgroundColor: Colors.accentDim,
  },
  diagPillAmber: {
    borderColor: '#f6c453',
    backgroundColor: 'rgba(246, 196, 83, 0.14)',
  },
  diagPillDanger: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerDim,
  },
  diagPillMuted: {
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: card,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  diagPillText: {
    fontSize: 10,
    fontFamily: FontFamily.bold,
  },
  diagPillTextLime: {
    color: lime,
  },
  diagPillTextAmber: {
    color: '#f6c453',
  },
  diagPillTextDanger: {
    color: Colors.danger,
  },
  diagPillTextMuted: {
    fontSize: 10,
    fontFamily: FontFamily.bold,
    color: Colors.textSecondary,
  },
  diagAllowBtn: {
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: lime,
    backgroundColor: Colors.accentDim,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  diagAllowBtnText: {
    fontSize: 10,
    fontFamily: FontFamily.extraBold,
    color: lime,
  },
  diagAllowedPill: {
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: Colors.divider,
    backgroundColor: card,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
  },
  diagAllowedPillText: {
    fontSize: 10,
    fontFamily: FontFamily.bold,
    color: lime,
  },
});
