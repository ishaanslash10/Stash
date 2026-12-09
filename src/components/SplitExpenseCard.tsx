import React, { useEffect, useState } from 'react';
import {
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { FontFamily } from '@/constants/fonts';
import { BorderRadius, Colors, Spacing } from '@/constants/theme';
import { useFinancial } from '@/context/FinancialContext';
import { ExpenseSplitMode } from '@/domain/models';
import {
  computeSplitShares,
  normalizeSplitPersonKey,
  normalizeSplitPersonName,
} from '@/domain/splitMatching';
import { MOTION_TIMINGS, triggerEaseInOutLayout } from '@/utils/animations';
import { pickContactForSplit } from '@/utils/contactsHelper';
import { ScalePressable } from './ScalePressable';
import { TablerIcon } from './TablerIcon';

interface SplitExpenseCardProps {
  enabled: boolean;
  onToggleEnabled: (next: boolean) => void;
  totalAmountPaise: number;
  personName: string;
  onChangePersonName: (name: string) => void;
  personContactId?: string;
  onChangePersonContactId: (id: string | undefined) => void;
  mode: ExpenseSplitMode;
  onChangeMode: (mode: ExpenseSplitMode) => void;
  friendShareInput: string;
  onChangeFriendShareInput: (value: string) => void;
  recentPeople: { personName: string; personContactId?: string }[];
  containerStyle?: object;
}

/**
 * Slim dark/lime split-expense row collapsed by default on Add/Edit Expense screens.
 * Expands inline with person input, contacts picker, quick-pick people chips,
 * 50/50 vs custom split selector, and live share calculation.
 */
export const SplitExpenseCard: React.FC<SplitExpenseCardProps> = ({
  enabled,
  onToggleEnabled,
  totalAmountPaise,
  personName,
  onChangePersonName,
  personContactId: _personContactId,
  onChangePersonContactId,
  mode,
  onChangeMode,
  friendShareInput,
  onChangeFriendShareInput,
  recentPeople,
  containerStyle,
}) => {
  const { currencySymbol, formatMoney, toBasePaise, t } = useFinancial();
  const [contactsNotice, setContactsNotice] = useState<string | null>(null);
  const [revealOpacity] = useState(() => new Animated.Value(enabled ? 1 : 0));
  const [revealTranslateY] = useState(() => new Animated.Value(enabled ? 0 : 6));

  useEffect(() => {
    if (!enabled) {
      revealOpacity.setValue(0);
      revealTranslateY.setValue(6);
      return;
    }
    revealOpacity.setValue(0);
    revealTranslateY.setValue(6);
    const anim = Animated.parallel([
      Animated.timing(revealOpacity, {
        toValue: 1,
        duration: MOTION_TIMINGS.inlineRevealMs,
        easing: MOTION_TIMINGS.easingOut,
        useNativeDriver: true,
      }),
      Animated.timing(revealTranslateY, {
        toValue: 0,
        duration: MOTION_TIMINGS.inlineRevealMs,
        easing: MOTION_TIMINGS.easingOut,
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [enabled, revealOpacity, revealTranslateY]);

  const parsedCustomFriendPaise =
    mode === 'custom' && friendShareInput.trim().length > 0
      ? toBasePaise(friendShareInput)
      : undefined;

  const isCustomShareOverTotal =
    mode === 'custom' &&
    totalAmountPaise > 0 &&
    parsedCustomFriendPaise !== undefined &&
    parsedCustomFriendPaise > totalAmountPaise;

  const { friendShareAmountPaise, userShareAmountPaise } = computeSplitShares({
    totalAmountPaise,
    mode,
    customFriendSharePaise: parsedCustomFriendPaise,
  });

  const displayPerson = normalizeSplitPersonName(personName) || 'Friend';
  const activePersonKey = normalizeSplitPersonKey(personName);

  const handleToggle = () => {
    triggerEaseInOutLayout();
    setContactsNotice(null);
    onToggleEnabled(!enabled);
  };

  const handlePickContact = async () => {
    setContactsNotice(null);
    const picked = await pickContactForSplit();
    if (picked.status === 'selected' && picked.name) {
      triggerEaseInOutLayout();
      onChangePersonName(picked.name);
      onChangePersonContactId(picked.contactId);
      return;
    }
    if (picked.status === 'denied') {
      setContactsNotice(t('split.contactsDenied'));
    } else if (picked.status === 'unavailable') {
      setContactsNotice(t('split.contactsUnavailable'));
    }
  };

  return (
    <View style={[styles.card, containerStyle]}>
      <ScalePressable
        activeScale={0.985}
        onPress={handleToggle}
        style={styles.headerRow}
        accessibilityRole="switch"
        accessibilityState={{ checked: enabled }}
      >
        <View style={styles.headerLeft}>
          <View style={[styles.iconBadge, enabled && styles.iconBadgeActive]}>
            <TablerIcon
              name="arrows-split"
              size={18}
              color={enabled ? Colors.cardBackground : Colors.accent}
            />
          </View>
          <Text style={[styles.headerTitle, enabled && styles.headerTitleActive]}>
            {t('split.toggleLabel')}
          </Text>
        </View>
        <View style={[styles.switchTrack, enabled && styles.switchTrackOn]}>
          <View style={[styles.switchThumb, enabled && styles.switchThumbOn]} />
        </View>
      </ScalePressable>

      {enabled && (
        <Animated.View
          style={[
            styles.expandedBody,
            {
              opacity: revealOpacity,
              transform: [{ translateY: revealTranslateY }],
            },
          ]}
        >
          {/* Person Row: Name Input + Contacts Picker */}
          <View style={styles.personRow}>
            <TextInput
              value={personName}
              onChangeText={(value) => {
                setContactsNotice(null);
                onChangePersonName(value);
                if (normalizeSplitPersonName(value) === '') {
                  onChangePersonContactId(undefined);
                }
              }}
              placeholder={t('split.personPlaceholder')}
              placeholderTextColor={Colors.textSecondary}
              style={styles.personInput}
              autoCapitalize="words"
            />
            <ScalePressable
              activeScale={0.94}
              onPress={() => void handlePickContact()}
              style={styles.contactsBtn}
              accessibilityRole="button"
              accessibilityLabel={t('split.pickContactLabel')}
            >
              <TablerIcon name="address-book" size={16} color={Colors.accent} />
              <Text style={styles.contactsBtnText}>{t('split.pickContactLabel')}</Text>
            </ScalePressable>
          </View>

          {contactsNotice ? (
            <Text style={styles.noticeText}>{contactsNotice}</Text>
          ) : null}

          {/* Recent Split People Quick-Pick Chips */}
          {recentPeople.length > 0 && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.quickPeopleScroll}
              contentContainerStyle={styles.quickPeopleRow}
            >
              {recentPeople.map((person) => {
                const selected =
                  activePersonKey.length > 0 &&
                  activePersonKey === normalizeSplitPersonKey(person.personName);
                return (
                  <ScalePressable
                    key={person.personName}
                    activeScale={0.95}
                    onPress={() => {
                      setContactsNotice(null);
                      onChangePersonName(person.personName);
                      onChangePersonContactId(person.personContactId);
                    }}
                    style={[styles.personChip, selected && styles.personChipSelected]}
                  >
                    <TablerIcon
                      name="user"
                      size={13}
                      color={selected ? Colors.cardBackground : Colors.accent}
                    />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.personChipText,
                        selected && styles.personChipTextSelected,
                      ]}
                    >
                      {person.personName}
                    </Text>
                  </ScalePressable>
                );
              })}
            </ScrollView>
          )}

          {/* Split Mode Segmented Pills */}
          <View style={styles.modeRow}>
            {(['equal', 'custom'] as const).map((option) => {
              const selected = mode === option;
              return (
                <ScalePressable
                  key={option}
                  activeScale={0.96}
                  onPress={() => {
                    triggerEaseInOutLayout();
                    onChangeMode(option);
                  }}
                  style={[styles.modePill, selected && styles.modePillSelected]}
                >
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.82}
                    style={[styles.modePillText, selected && styles.modePillTextSelected]}
                  >
                    {t(option === 'equal' ? 'split.modeEqual' : 'split.modeCustom')}
                  </Text>
                </ScalePressable>
              );
            })}
          </View>

          {/* Custom Friend Share Input */}
          {mode === 'custom' && (
            <View style={styles.customShareBlock}>
              <Text style={styles.customShareLabel}>{t('split.friendShareLabel')}</Text>
              <View style={styles.customShareInputWrap}>
                <Text style={styles.currencyPrefix}>{currencySymbol}</Text>
                <TextInput
                  value={friendShareInput}
                  onChangeText={onChangeFriendShareInput}
                  placeholder={t('split.friendSharePlaceholder')}
                  placeholderTextColor={Colors.textSecondary}
                  keyboardType="decimal-pad"
                  style={styles.customShareInput}
                />
              </View>
              {isCustomShareOverTotal ? (
                <Text style={styles.errorText}>{t('split.validationShareInvalid')}</Text>
              ) : null}
            </View>
          )}

          {/* Live Summary Line */}
          {totalAmountPaise > 0 && !isCustomShareOverTotal ? (
            <View style={styles.summaryPill}>
              <Text style={styles.summaryText}>
                {t('split.summaryLine', {
                  userShare: formatMoney(userShareAmountPaise),
                  person: displayPerson,
                  friendShare: formatMoney(friendShareAmountPaise),
                })}
              </Text>
            </View>
          ) : null}
        </Animated.View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.cardBackground,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  iconBadge: {
    width: 30,
    height: 30,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.accentDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBadgeActive: {
    backgroundColor: Colors.accent,
  },
  headerTitle: {
    fontSize: 15,
    fontFamily: FontFamily.bold,
    color: Colors.textPrimary,
  },
  headerTitleActive: {
    color: Colors.accent,
  },
  switchTrack: {
    width: 44,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: Colors.textSecondary,
    padding: 3,
    justifyContent: 'center',
  },
  switchTrackOn: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentDim,
  },
  switchThumb: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.textSecondary,
  },
  switchThumbOn: {
    alignSelf: 'flex-end',
    backgroundColor: Colors.accent,
  },
  expandedBody: {
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.cardBorderSubtle,
    gap: Spacing.sm,
  },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  personInput: {
    flex: 1,
    minWidth: 0,
    height: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    paddingHorizontal: Spacing.md,
    color: Colors.textPrimary,
    fontFamily: FontFamily.semiBold,
    fontSize: 14,
  },
  contactsBtn: {
    height: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: 'rgba(197, 242, 119, 0.32)',
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  contactsBtnText: {
    fontSize: 13,
    fontFamily: FontFamily.bold,
    color: Colors.accent,
  },
  noticeText: {
    fontSize: 11,
    fontFamily: FontFamily.medium,
    color: Colors.textSecondary,
  },
  quickPeopleScroll: {
    flexGrow: 0,
  },
  quickPeopleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  personChip: {
    height: 32,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    paddingHorizontal: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  personChipSelected: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  personChipText: {
    fontSize: 12,
    fontFamily: FontFamily.semiBold,
    color: Colors.textPrimary,
    maxWidth: 140,
  },
  personChipTextSelected: {
    color: Colors.cardBackground,
    fontFamily: FontFamily.bold,
  },
  modeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  modePill: {
    flex: 1,
    height: 38,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.md,
  },
  modePillSelected: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  modePillText: {
    fontSize: 13,
    fontFamily: FontFamily.bold,
    color: Colors.textSecondary,
  },
  modePillTextSelected: {
    color: Colors.cardBackground,
  },
  customShareBlock: {
    gap: 6,
  },
  customShareLabel: {
    fontSize: 12,
    fontFamily: FontFamily.semiBold,
    color: Colors.textSecondary,
  },
  customShareInputWrap: {
    height: 44,
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.cardBorderSubtle,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  currencyPrefix: {
    fontSize: 16,
    fontFamily: FontFamily.bold,
    color: Colors.accent,
  },
  customShareInput: {
    flex: 1,
    minWidth: 0,
    padding: 0,
    fontSize: 15,
    fontFamily: FontFamily.bold,
    color: Colors.textPrimary,
  },
  errorText: {
    fontSize: 11,
    fontFamily: FontFamily.medium,
    color: Colors.danger,
  },
  summaryPill: {
    borderRadius: BorderRadius.md,
    backgroundColor: Colors.accentDim,
    paddingHorizontal: Spacing.md,
    paddingVertical: 9,
  },
  summaryText: {
    fontSize: 13,
    fontFamily: FontFamily.semiBold,
    color: Colors.accent,
  },
});
