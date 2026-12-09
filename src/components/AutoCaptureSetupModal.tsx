import React, { ComponentRef, useRef, useState } from 'react';
import {
  Linking,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FontFamily } from '@/constants/fonts';
import { BorderRadius, Colors, Spacing } from '@/constants/theme';
import { BottomSheetModal } from '@/components/BottomSheetModal';
import { ScalePressable } from '@/components/ScalePressable';
import { TablerIcon } from '@/components/TablerIcon';
import { useFinancial } from '@/context/FinancialContext';

const cardText = '#111114';

interface AutoCaptureSetupModalProps {
  visible: boolean;
  onClose: () => void;
}

const TOTAL_STEPS = 3;

/**
 * 3-step swipeable setup placard sheet guiding Android users through
 * Restricted Settings unlock (Android 13+), Notification Access, and Battery settings.
 */
export function AutoCaptureSetupModal({ visible, onClose }: AutoCaptureSetupModalProps) {
  return (
    <BottomSheetModal visible={visible} onClose={onClose} sheetStyle={styles.sheetContainer}>
      {(requestClose) => <AutoCaptureSetupSheet onRequestClose={requestClose} />}
    </BottomSheetModal>
  );
}

export function AutoCaptureSetupSheet({ onRequestClose }: { onRequestClose: () => void }) {
  const {
    notificationPermissionGranted,
    openNotificationSettings,
    refreshNotificationPermission,
    refreshCaptureDiagnostics,
    t,
  } = useFinancial();

  const [step, setStep] = useState(0);
  const [pageWidth, setPageWidth] = useState(0);
  const [checking, setChecking] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null);

  const goToStep = (nextStep: number) => {
    const clamped = Math.max(0, Math.min(TOTAL_STEPS - 1, nextStep));
    setStep(clamped);
    if (pageWidth > 0) {
      scrollRef.current?.scrollTo({ x: clamped * pageWidth, animated: true });
    }
  };

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (pageWidth <= 0) return;
    const nextIdx = Math.round(e.nativeEvent.contentOffset.x / pageWidth);
    setStep(Math.max(0, Math.min(TOTAL_STEPS - 1, nextIdx)));
  };

  const handleOpenAppInfo = () => {
    void Linking.openSettings().catch(() => undefined);
  };

  const handleDoneAndCheck = async () => {
    if (checking) return;
    try {
      setChecking(true);
      await Promise.all([
        refreshNotificationPermission().catch(() => false),
        refreshCaptureDiagnostics().catch(() => undefined),
      ]);
      onRequestClose();
    } finally {
      setChecking(false);
    }
  };

  return (
    <View style={styles.sheetBody}>
            {/* Header */}
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={styles.modalTitle}>
                  {t('capture.guideTitle')}
                </Text>
              </View>
              <View style={styles.headerActions}>
                <View style={styles.stepCounterPill}>
                  <Text style={styles.stepCounterText}>
                    {t('capture.guideStepOf', { current: step + 1, total: TOTAL_STEPS })}
                  </Text>
                </View>
                <ScalePressable onPress={onRequestClose} hitSlop={8} style={styles.closeBtn}>
                  <Text style={styles.closeBtnText}>{t('common.close')}</Text>
                </ScalePressable>
              </View>
            </View>

            {/* Swipeable Placard Carousel */}
            <View
              style={styles.carouselWrap}
              onLayout={(e) => {
                const w = e.nativeEvent.layout.width;
                if (w > 0 && w !== pageWidth) {
                  setPageWidth(w);
                }
              }}
            >
              {pageWidth > 0 && (
                <ScrollView
                  ref={scrollRef}
                  horizontal
                  pagingEnabled
                  showsHorizontalScrollIndicator={false}
                  onMomentumScrollEnd={handleMomentumEnd}
                  scrollEventThrottle={16}
                >
                  {/* Placard 1: Privacy Guarantee & Restricted Settings */}
                  <View style={[styles.placardPage, { width: pageWidth }]}>
                    <View style={styles.placardCard}>
                      <View style={styles.placardTopRow}>
                        <View style={styles.iconBadge}>
                          <TablerIcon name="shield-check" size={24} color={cardText} stroke={2.2} />
                        </View>
                        <Text style={styles.stepBadgeText}>{t('capture.guideStep1Badge')}</Text>
                      </View>
                      <Text style={styles.placardTitle}>{t('capture.guideStep1Title')}</Text>
                      <Text style={styles.placardBody}>{t('capture.guideStep1Body')}</Text>
                      <View style={styles.pathBox}>
                        <Text style={styles.pathText}>{t('capture.guideStep1Path')}</Text>
                      </View>
                      <ScalePressable onPress={handleOpenAppInfo} style={styles.primaryActionBtn}>
                        <Text
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.78}
                          style={styles.primaryActionText}
                        >
                          {t('capture.guideOpenAppInfo')}
                        </Text>
                      </ScalePressable>
                    </View>
                  </View>

                  {/* Placard 2: Enable Notification Access */}
                  <View style={[styles.placardPage, { width: pageWidth }]}>
                    <View style={styles.placardCard}>
                      <View style={styles.placardTopRow}>
                        <View style={styles.iconBadge}>
                          <TablerIcon name="bell" size={24} color={cardText} stroke={2.2} />
                        </View>
                        <Text style={[styles.stepBadgeText, { flex: 1 }]}>
                          {t('capture.guideStep2Badge')}
                        </Text>
                        <View
                          style={[
                            styles.permPill,
                            notificationPermissionGranted ? styles.permPillOn : styles.permPillOff,
                          ]}
                        >
                          <Text
                            style={[
                              styles.permPillText,
                              notificationPermissionGranted ? styles.permTextOn : styles.permTextOff,
                            ]}
                          >
                            {t(notificationPermissionGranted ? 'capture.statusGranted' : 'capture.statusRequired')}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.placardTitle}>{t('capture.guideStep2Title')}</Text>
                      <Text style={styles.placardBody}>{t('capture.guideStep2Body')}</Text>
                      <ScalePressable
                        onPress={() => void openNotificationSettings()}
                        style={styles.primaryActionBtn}
                      >
                        <Text
                          numberOfLines={1}
                          adjustsFontSizeToFit
                          minimumFontScale={0.78}
                          style={styles.primaryActionText}
                        >
                          {t('capture.openSettingsButton')}
                        </Text>
                      </ScalePressable>
                    </View>
                  </View>

                  {/* Placard 3: Keep Capture Reliable (Battery) */}
                  <View style={[styles.placardPage, { width: pageWidth }]}>
                    <View style={styles.placardCard}>
                      <View style={styles.placardTopRow}>
                        <View style={styles.iconBadge}>
                          <TablerIcon name="bolt" size={24} color={cardText} stroke={2.2} />
                        </View>
                        <Text style={styles.stepBadgeText}>{t('capture.guideStep3Badge')}</Text>
                      </View>
                      <Text style={styles.placardTitle}>{t('capture.guideStep3Title')}</Text>
                      <Text style={styles.placardBody}>{t('capture.guideStep3Body')}</Text>
                      <View style={styles.pathBox}>
                        <Text style={styles.pathText}>{t('capture.guideStep3Path')}</Text>
                      </View>
                      <View style={styles.dualActionRow}>
                        <ScalePressable onPress={handleOpenAppInfo} style={styles.secondaryActionBtn}>
                          <Text
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.78}
                            style={styles.secondaryActionText}
                          >
                            {t('capture.guideOpenAppInfo')}
                          </Text>
                        </ScalePressable>
                        <ScalePressable
                          disabled={checking}
                          onPress={() => void handleDoneAndCheck()}
                          style={[styles.primaryActionBtn, { flex: 1.3 }, checking && styles.disabled]}
                        >
                          <Text
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            minimumFontScale={0.78}
                            style={styles.primaryActionText}
                          >
                            {t('capture.guideDoneButton')}
                          </Text>
                        </ScalePressable>
                      </View>
                    </View>
                  </View>
                </ScrollView>
              )}
            </View>

            {/* Footer Navigation */}
            <View style={styles.footerRow}>
              <ScalePressable
                disabled={step === 0}
                onPress={() => goToStep(step - 1)}
                style={[styles.navBtn, step === 0 && styles.navBtnHidden]}
              >
                <Text style={styles.navBtnText}>{t('capture.guideBack')}</Text>
              </ScalePressable>

              <View style={styles.dotsRow}>
                {[0, 1, 2].map((idx) => (
                  <ScalePressable
                    key={idx}
                    activeScale={0.9}
                    onPress={() => goToStep(idx)}
                    hitSlop={8}
                    style={[styles.dot, step === idx && styles.dotActive]}
                  />
                ))}
              </View>

              {step < TOTAL_STEPS - 1 ? (
                <ScalePressable onPress={() => goToStep(step + 1)} style={styles.nextBtn}>
                  <Text style={styles.nextBtnText}>{t('capture.guideNext')}</Text>
                </ScalePressable>
              ) : (
                <View style={styles.navBtnPlaceholder} />
              )}
            </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheetContainer: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  sheetBody: {
    width: '100%',
    gap: Spacing.md + 2,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm + 2,
  },
  modalTitle: {
    fontFamily: FontFamily.extraBold,
    fontSize: 22,
    color: Colors.accent,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  stepCounterPill: {
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 5,
  },
  stepCounterText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: Colors.textPrimary,
  },
  closeBtn: {
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
  },
  closeBtnText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 12,
    color: Colors.textSecondary,
  },
  carouselWrap: {
    width: '100%',
  },
  placardPage: {
    paddingHorizontal: 2,
  },
  placardCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.card,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    padding: Spacing.lg,
    gap: Spacing.md,
  },
  placardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm + 2,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    flex: 1,
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: Colors.accent,
    letterSpacing: 0.5,
  },
  permPill: {
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
  },
  permPillOn: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentDim,
  },
  permPillOff: {
    borderColor: Colors.danger,
    backgroundColor: Colors.dangerDim,
  },
  permPillText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
  },
  permTextOn: {
    color: Colors.accent,
  },
  permTextOff: {
    color: Colors.danger,
  },
  placardTitle: {
    fontFamily: FontFamily.extraBold,
    fontSize: 18,
    color: Colors.textPrimary,
  },
  placardBody: {
    fontFamily: FontFamily.regular,
    fontSize: 13,
    color: '#d4d4dc',
    lineHeight: 19,
  },
  pathBox: {
    backgroundColor: Colors.background,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm + 1,
  },
  pathText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: Colors.accent,
  },
  dualActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  primaryActionBtn: {
    height: 44,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  primaryActionText: {
    fontFamily: FontFamily.extraBold,
    fontSize: 13,
    color: cardText,
  },
  secondaryActionBtn: {
    flex: 1,
    height: 44,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.divider,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  secondaryActionText: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
  },
  navBtn: {
    minWidth: 72,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.cardBackground,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    alignItems: 'center',
  },
  navBtnHidden: {
    opacity: 0,
  },
  navBtnPlaceholder: {
    minWidth: 72,
  },
  navBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: Colors.textPrimary,
  },
  nextBtn: {
    minWidth: 72,
    paddingHorizontal: Spacing.md + 2,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.accent,
    alignItems: 'center',
  },
  nextBtnText: {
    fontFamily: FontFamily.extraBold,
    fontSize: 12,
    color: cardText,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.divider,
  },
  dotActive: {
    width: 22,
    backgroundColor: Colors.accent,
  },
  disabled: {
    opacity: 0.55,
  },
});
