import { useCallback, useEffect, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import { router } from 'expo-router';
import {
  clearPendingShareIntent,
  consumePendingShareIntent,
  ShareIntentPayload,
  subscribeToShareIntents,
} from '@/application/nativeNotificationBridge';
import { useFinancial } from '@/context/FinancialContext';

/**
 * Root listener for Android ACTION_SEND Share-Sheet text and receipt images.
 * Feeds shared payment copy into Layer A and opens Quick Categorize or surfaces clear feedback.
 */
export function ShareIntentHandler() {
  const {
    isInitialized,
    ingestSharedText,
    openQuickCategorize,
    formatMoney,
    t,
  } = useFinancial();

  const handledIdsRef = useRef<Set<string>>(new Set());
  const queuedPayloadRef = useRef<ShareIntentPayload | null>(null);
  const processingRef = useRef(false);

  const handleSharePayload = useCallback(
    async (payload: ShareIntentPayload) => {
      if (!payload.intentId || handledIdsRef.current.has(payload.intentId)) {
        return;
      }

      if (!isInitialized) {
        queuedPayloadRef.current = payload;
        return;
      }

      handledIdsRef.current.add(payload.intentId);
      void clearPendingShareIntent(payload.intentId).catch(() => undefined);

      const rawText = payload.text?.trim() ?? '';
      const rawSubject = payload.subject?.trim() ?? '';
      const combinedText =
        rawSubject && rawText && !rawText.includes(rawSubject)
          ? `${rawSubject}\n${rawText}`
          : rawText || rawSubject;

      if (combinedText) {
        try {
          const res = await ingestSharedText(combinedText, payload.sourceLabel ?? undefined);
          if (res.outcome === 'queued' && res.item) {
            openQuickCategorize(res.item.id);
            return;
          }

          if (res.outcome === 'duplicate' && res.item) {
            const amount = formatMoney(res.item.parsedAmountPaise);
            const buttons =
              res.item.status === 'pending'
                ? [
                    { text: t('common.close'), style: 'cancel' as const },
                    {
                      text: t('share.reviewPending'),
                      onPress: () => openQuickCategorize(res.item!.id),
                    },
                  ]
                : [{ text: t('common.close') }];
            Alert.alert(
              t('share.duplicateTitle'),
              t('share.duplicateMsg', { merchant: res.item.parsedMerchant, amount }),
              buttons
            );
            return;
          }

          Alert.alert(t('share.unparsedTitle'), t('share.unparsedMsg'), [
            { text: t('common.close'), style: 'cancel' },
            {
              text: t('share.addManually'),
              onPress: () => router.push('/transaction/add' as never),
            },
          ]);
        } catch (err: any) {
          Alert.alert(t('common.error'), err?.message || t('common.tryAgainLater'));
        }
        return;
      }

      if (payload.imageUri) {
        Alert.alert(t('share.receiptImageTitle'), t('share.receiptImageMsg'), [
          { text: t('common.close'), style: 'cancel' },
          {
            text: t('share.addManually'),
            onPress: () => router.push('/transaction/add' as never),
          },
        ]);
      }
    },
    [formatMoney, ingestSharedText, isInitialized, openQuickCategorize, t]
  );

  const checkPendingShare = useCallback(async () => {
    if (!isInitialized || processingRef.current) return;
    processingRef.current = true;
    try {
      const queued = queuedPayloadRef.current;
      if (queued) {
        queuedPayloadRef.current = null;
        await handleSharePayload(queued);
        return;
      }
      const pending = await consumePendingShareIntent();
      if (pending) {
        await handleSharePayload(pending);
      }
    } finally {
      processingRef.current = false;
    }
  }, [handleSharePayload, isInitialized]);

  useEffect(() => {
    void checkPendingShare();
  }, [checkPendingShare]);

  useEffect(() => {
    const unsubscribeShare = subscribeToShareIntents((payload) => {
      void handleSharePayload(payload);
    });

    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkPendingShare();
      }
    });

    return () => {
      unsubscribeShare();
      appStateSub.remove();
    };
  }, [checkPendingShare, handleSharePayload]);

  return null;
}
