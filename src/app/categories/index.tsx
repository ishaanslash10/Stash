import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Colors, MaxContentWidth } from '@/constants/theme';
import { ScreenEntranceContainer } from '@/components/AnimatedContainers';
import { BottomSheetModal } from '@/components/BottomSheetModal';
import { ScalePressable } from '@/components/ScalePressable';
import { useFinancial } from '@/context/FinancialContext';
import { Category, CategoryType } from '@/domain/models';
import { isCategoryCompatibleWithTransaction } from '@/domain/categoryCompatibility';
import { triggerEaseInOutLayout } from '@/utils/animations';
import { Ionicons } from '@expo/vector-icons';

const ICONS_LIST: (keyof typeof Ionicons.glyphMap)[] = [
  'fast-food-outline',
  'car-outline',
  'cart-outline',
  'home-outline',
  'medical-outline',
  'film-outline',
  'airplane-outline',
  'school-outline',
  'fitness-outline',
  'cash-outline',
  'gift-outline',
  'briefcase-outline',
  'pricetag-outline',
];

export default function CategoriesScreen() {
  const { categories, transactions, createCategory, updateCategory, deleteCategory } = useFinancial();

  const [isAdding, setIsAdding] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<CategoryType>('EXPENSE');
  const [newCatIcon, setNewCatIcon] = useState<string>('pricetag-outline');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Active Category Options Modal
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  const [isRenameMode, setIsRenameMode] = useState(false);
  const [renameInput, setRenameInput] = useState('');

  const handleCreate = async () => {
    if (!newCatName.trim()) {
      Alert.alert('Required', 'Please enter a category name.');
      return;
    }
    try {
      setIsSubmitting(true);
      await createCategory({
        name: newCatName.trim(),
        type: newCatType,
        iconName: newCatIcon,
      });
      setNewCatName('');
      setIsAdding(false);
    } catch (err: any) {
      Alert.alert('Error', err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveRename = async () => {
    if (!selectedCategory || !renameInput.trim()) return;
    try {
      await updateCategory(selectedCategory.id, {
        name: renameInput.trim(),
        type: selectedCategory.type,
      });
      setIsRenameMode(false);
      setSelectedCategory(null);
    } catch (err: any) {
      Alert.alert('Error', err.message);
    }
  };

  const handleDeleteSafely = async (cat: Category) => {
    const linkedTransactions = transactions.filter((transaction) => transaction.categoryId === cat.id);
    const otherCat = categories.find((candidate) =>
      candidate.id !== cat.id && linkedTransactions.every((transaction) =>
        isCategoryCompatibleWithTransaction(candidate.type, transaction.type)
      )
    );
    setSelectedCategory(null);
    setIsRenameMode(false);

    Alert.alert(
      'Delete Category',
      otherCat
        ? `Delete "${cat.name}" and reassign any historical transactions to "${otherCat.name}"?`
        : `Delete "${cat.name}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Safely',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCategory(cat.id, otherCat ? otherCat.id : undefined);
            } catch (err: any) {
              Alert.alert('Cannot Delete', err.message);
            }
          },
        },
      ]
    );
  };

  return (
    <View style={styles.screenWrapper}>
      <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
        <ScreenEntranceContainer style={styles.centerContainer}>
          {/* Header */}
          <View style={styles.header}>
            <ScalePressable activeScale={0.92} onPress={() => router.back()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={22} color={Colors.textPrimary} />
            </ScalePressable>
            <View>
              <Text style={styles.headerTitle}>Categories</Text>
              <Text style={styles.headerSubtitle}>ORGANIZE CASHFLOW</Text>
            </View>
            <ScalePressable
              activeScale={0.92}
              style={styles.addButton}
              onPress={() => {
                triggerEaseInOutLayout();
                setIsAdding(!isAdding);
              }}
            >
              <Ionicons
                name={isAdding ? 'close' : 'add'}
                size={22}
                color={Colors.background}
              />
            </ScalePressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            {/* Inline Add Category Form */}
            {isAdding && (
              <View style={styles.addCard}>
                <Text style={styles.addCardTitle}>New Category</Text>

                <TextInput
                  style={styles.textInput}
                  placeholder="Category Name"
                  placeholderTextColor={Colors.textSecondary}
                  value={newCatName}
                  onChangeText={setNewCatName}
                  autoFocus
                />

                {/* Type Selection */}
                <View style={styles.typeRow}>
                  {(['EXPENSE', 'INCOME', 'BOTH'] as const).map((t) => {
                    const isSelected = newCatType === t;
                    return (
                      <ScalePressable
                        key={t}
                        activeScale={0.96}
                        style={[
                          styles.typePill,
                          isSelected && styles.typePillSelected,
                        ]}
                        onPress={() => setNewCatType(t)}
                      >
                        <Text
                          style={[
                            styles.typeText,
                            isSelected && styles.typeTextSelected,
                          ]}
                        >
                          {t}
                        </Text>
                      </ScalePressable>
                    );
                  })}
                </View>

                {/* Icon Selection */}
                <Text style={styles.fieldLabel}>CHOOSE ICON</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.iconScroll}>
                  <View style={styles.iconRow}>
                    {ICONS_LIST.map((ic) => {
                      const isSelected = newCatIcon === ic;
                      return (
                        <ScalePressable
                          key={ic}
                          activeScale={0.92}
                          style={[styles.iconChoice, isSelected && styles.iconChoiceSelected]}
                          onPress={() => setNewCatIcon(ic)}
                        >
                          <Ionicons
                            name={ic}
                            size={18}
                            color={isSelected ? Colors.background : Colors.textPrimary}
                          />
                        </ScalePressable>
                      );
                    })}
                  </View>
                </ScrollView>

                <ScalePressable
                  style={[styles.saveButton, isSubmitting && styles.buttonDisabled]}
                  onPress={handleCreate}
                  disabled={isSubmitting}
                >
                  <Text style={styles.saveButtonText}>
                    {isSubmitting ? 'Creating...' : 'Create Category'}
                  </Text>
                </ScalePressable>
              </View>
            )}

            {/* Category List */}
            {categories.map((cat) => {
              return (
                <ScalePressable
                  key={cat.id}
                  activeScale={0.985}
                  style={styles.categoryCard}
                  onPress={() => {
                    setSelectedCategory(cat);
                    setRenameInput(cat.name);
                    setIsRenameMode(false);
                  }}
                >
                  <View style={styles.categoryIcon}>
                    <Ionicons
                      name={(cat.iconName as any) || 'pricetag-outline'}
                      size={20}
                      color={Colors.background}
                    />
                  </View>

                  <View style={styles.categoryInfo}>
                    <Text style={styles.categoryName}>{cat.name}</Text>
                    <Text style={styles.categoryType}>{cat.type}</Text>
                  </View>

                  <Ionicons
                    name="ellipsis-horizontal"
                    size={18}
                    color={Colors.textSecondary}
                  />
                </ScalePressable>
              );
            })}
          </ScrollView>

          {/* Options Sheet Modal */}
          <BottomSheetModal
            visible={!!selectedCategory}
            onClose={() => setSelectedCategory(null)}
            sheetStyle={styles.modalContent}
          >
            {(requestClose) =>
              selectedCategory ? (
                <View style={styles.sheetInner}>
                  <View style={styles.modalHeader}>
                    <Text style={styles.modalTitle}>{selectedCategory.name}</Text>
                    <Text style={styles.modalSubtitle}>CATEGORY OPTIONS</Text>
                  </View>

                  {isRenameMode ? (
                    <View style={styles.renameContainer}>
                      <TextInput
                        style={styles.textInput}
                        value={renameInput}
                        onChangeText={setRenameInput}
                        autoFocus
                      />
                      <ScalePressable style={styles.saveButton} onPress={handleSaveRename}>
                        <Text style={styles.saveButtonText}>Save Name</Text>
                      </ScalePressable>
                    </View>
                  ) : (
                    <View style={styles.modalActions}>
                      <ScalePressable
                        activeScale={0.98}
                        style={styles.modalActionItem}
                        onPress={() => {
                          triggerEaseInOutLayout();
                          setIsRenameMode(true);
                        }}
                      >
                        <Ionicons name="pencil-outline" size={20} color={Colors.accent} />
                        <Text style={styles.modalActionText}>Rename Category</Text>
                      </ScalePressable>

                      <ScalePressable
                        activeScale={0.98}
                        style={styles.modalActionItem}
                        onPress={() => handleDeleteSafely(selectedCategory)}
                      >
                        <Ionicons name="trash-outline" size={20} color={Colors.error} />
                        <Text style={[styles.modalActionText, { color: Colors.error }]}>
                          Delete Category
                        </Text>
                      </ScalePressable>
                    </View>
                  )}

                  <ScalePressable
                    style={styles.cancelModalButton}
                    onPress={requestClose}
                  >
                    <Text style={styles.cancelModalButtonText}>Cancel</Text>
                  </ScalePressable>
                </View>
              ) : null
            }
          </BottomSheetModal>
        </ScreenEntranceContainer>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screenWrapper: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  safeArea: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  centerContainer: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 23,
    paddingTop: 16,
    paddingBottom: 16,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.cardBackground,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: Colors.textPrimary,
    textAlign: 'center',
  },
  headerSubtitle: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
    textAlign: 'center',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContent: {
    paddingHorizontal: 23,
    paddingBottom: 40,
    gap: 12,
  },
  addCard: {
    backgroundColor: Colors.cardBackground,
    borderRadius: 20,
    padding: 18,
    gap: 14,
    marginBottom: 8,
  },
  addCardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  textInput: {
    backgroundColor: '#23232C',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: Colors.textPrimary,
    fontSize: 15,
    fontWeight: '500',
  },
  typeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  typePill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#23232C',
  },
  typePillSelected: {
    backgroundColor: Colors.accent,
  },
  typeText: {
    fontSize: 12,
    color: Colors.textPrimary,
    fontWeight: '600',
  },
  typeTextSelected: {
    color: Colors.background,
    fontWeight: '700',
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
  iconScroll: {
    marginHorizontal: -4,
  },
  iconRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 4,
  },
  iconChoice: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#23232C',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconChoiceSelected: {
    backgroundColor: Colors.accent,
  },
  saveButton: {
    backgroundColor: Colors.accent,
    height: 46,
    borderRadius: 23,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 6,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  saveButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.background,
  },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.cardBackground,
    borderRadius: 16,
    padding: 14,
  },
  categoryIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  categoryInfo: {
    flex: 1,
  },
  categoryName: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  categoryType: {
    fontSize: 12,
    fontWeight: '500',
    color: Colors.textSecondary,
    marginTop: 2,
  },
  modalContent: {
    backgroundColor: Colors.cardBackground,
    padding: 24,
  },
  sheetInner: {
    gap: 16,
  },
  modalHeader: {
    alignItems: 'center',
    gap: 4,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  modalSubtitle: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
  renameContainer: {
    gap: 12,
  },
  modalActions: {
    gap: 10,
  },
  modalActionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    backgroundColor: '#23232C',
    borderRadius: 14,
  },
  modalActionText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  cancelModalButton: {
    height: 48,
    borderRadius: 24,
    backgroundColor: '#23232C',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelModalButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
});
