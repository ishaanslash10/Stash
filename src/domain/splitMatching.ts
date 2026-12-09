import {
  ExpenseSplit,
  ExpenseSplitMode,
  ExpenseSplitStatus,
  PersonOpenSplitItem,
  PersonOpenSplitSummary,
  RepaymentMatch,
  Transaction,
} from './models';

const GENERIC_NON_PERSON_TERMS = new Set([
  'income',
  'received',
  'credit',
  'credited',
  'upi',
  'transfer',
  'refund',
  'salary',
  'payment',
  'repayment',
  'cashback',
  'other',
  'others',
  'bank',
  'wallet',
  'cash',
]);

/**
 * Normalizes a display name for storage and matching.
 */
export function normalizeSplitPersonName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/**
 * Lowercase normalized comparison key for deduplicating and matching split people.
 */
export function normalizeSplitPersonKey(name: string): string {
  return normalizeSplitPersonName(name).toLowerCase();
}

/**
 * Computes integer minor-unit shares for an expense split.
 * Guarantees `friendShareAmountPaise + userShareAmountPaise === totalAmountPaise` for valid inputs.
 */
export function computeSplitShares(params: {
  totalAmountPaise: number;
  mode: ExpenseSplitMode;
  customFriendSharePaise?: number;
}): {
  friendShareAmountPaise: number;
  userShareAmountPaise: number;
} {
  const { totalAmountPaise, mode, customFriendSharePaise } = params;
  if (!Number.isInteger(totalAmountPaise) || totalAmountPaise <= 0) {
    return { friendShareAmountPaise: 0, userShareAmountPaise: 0 };
  }

  if (mode === 'equal') {
    const friendShareAmountPaise = Math.max(1, Math.floor(totalAmountPaise / 2));
    return {
      friendShareAmountPaise,
      userShareAmountPaise: totalAmountPaise - friendShareAmountPaise,
    };
  }

  const rawFriend = customFriendSharePaise ?? 0;
  if (!Number.isInteger(rawFriend) || rawFriend <= 0) {
    return {
      friendShareAmountPaise: 0,
      userShareAmountPaise: totalAmountPaise,
    };
  }

  const clampedFriend = Math.min(rawFriend, totalAmountPaise);
  return {
    friendShareAmountPaise: clampedFriend,
    userShareAmountPaise: totalAmountPaise - clampedFriend,
  };
}

/**
 * Validates user-supplied split details against an expense total.
 */
export function validateSplitInput(params: {
  personName: string;
  totalAmountPaise: number;
  mode: ExpenseSplitMode;
  customFriendSharePaise?: number;
}): {
  valid: boolean;
  errorCode?: 'MISSING_PERSON' | 'INVALID_TOTAL' | 'INVALID_FRIEND_SHARE';
  friendShareAmountPaise: number;
  userShareAmountPaise: number;
} {
  const normalizedName = normalizeSplitPersonName(params.personName);
  if (!normalizedName) {
    return {
      valid: false,
      errorCode: 'MISSING_PERSON',
      friendShareAmountPaise: 0,
      userShareAmountPaise: Math.max(0, params.totalAmountPaise),
    };
  }

  if (!Number.isInteger(params.totalAmountPaise) || params.totalAmountPaise <= 0) {
    return {
      valid: false,
      errorCode: 'INVALID_TOTAL',
      friendShareAmountPaise: 0,
      userShareAmountPaise: 0,
    };
  }

  if (params.mode === 'custom') {
    const customFriend = params.customFriendSharePaise;
    if (
      customFriend === undefined ||
      !Number.isInteger(customFriend) ||
      customFriend <= 0 ||
      customFriend > params.totalAmountPaise
    ) {
      return {
        valid: false,
        errorCode: 'INVALID_FRIEND_SHARE',
        friendShareAmountPaise: 0,
        userShareAmountPaise: params.totalAmountPaise,
      };
    }
  }

  const shares = computeSplitShares(params);
  return {
    valid: true,
    ...shares,
  };
}

/**
 * Remaining unsettled minor units for a split.
 */
export function getRemainingSplitAmountPaise(split: ExpenseSplit): number {
  return Math.max(0, split.friendShareAmountPaise - split.settledAmountPaise);
}

/**
 * Derives lifecycle status from friend share and settled totals.
 */
export function deriveSplitStatus(
  friendShareAmountPaise: number,
  settledAmountPaise: number
): ExpenseSplitStatus {
  if (settledAmountPaise >= friendShareAmountPaise) {
    return 'settled';
  }
  if (settledAmountPaise > 0) {
    return 'partial';
  }
  return 'open';
}

/**
 * Groups open and partial expense splits by person (case-insensitive) for Activity pills & matching.
 */
export function groupOpenSplitsByPerson(
  splits: ExpenseSplit[],
  transactions: Transaction[] = [],
  categoryNameById?: Map<string, string>
): PersonOpenSplitSummary[] {
  const txMap = new Map(transactions.map((tx) => [tx.id, tx]));
  const grouped = new Map<string, PersonOpenSplitSummary>();

  for (const split of splits) {
    const remainingPaise = getRemainingSplitAmountPaise(split);
    if (split.status === 'settled' || remainingPaise <= 0) {
      continue;
    }

    const personName = normalizeSplitPersonName(split.personName);
    const personKey = normalizeSplitPersonKey(personName);
    if (!personKey) continue;

    const tx = txMap.get(split.expenseTransactionId);
    const expenseCategoryName = tx
      ? tx.customCategoryName ||
        (tx.categoryId && categoryNameById?.get(tx.categoryId)) ||
        undefined
      : undefined;

    const item: PersonOpenSplitItem = {
      split,
      remainingPaise,
      expenseDescription:
        tx?.specificLabel?.trim() ||
        tx?.description?.trim() ||
        expenseCategoryName ||
        personName,
      expenseDate: tx?.date || split.createdAt.slice(0, 10),
      expenseCategoryName,
    };

    const existing = grouped.get(personKey);
    if (!existing) {
      grouped.set(personKey, {
        personKey,
        personName,
        personContactId: split.personContactId,
        totalOwedPaise: remainingPaise,
        openCount: 1,
        latestCreatedAt: split.createdAt,
        items: [item],
      });
    } else {
      existing.totalOwedPaise += remainingPaise;
      existing.openCount += 1;
      if (split.createdAt >= existing.latestCreatedAt) {
        existing.latestCreatedAt = split.createdAt;
        if (personName !== personKey || existing.personName === existing.personKey) {
          existing.personName = personName;
        }
        if (split.personContactId) {
          existing.personContactId = split.personContactId;
        }
      } else if (existing.personName === existing.personKey && personName !== personKey) {
        existing.personName = personName;
      }
      existing.items.push(item);
    }
  }

  const summaries = Array.from(grouped.values());
  for (const summary of summaries) {
    summary.items.sort((a, b) =>
      b.expenseDate !== a.expenseDate
        ? b.expenseDate.localeCompare(a.expenseDate)
        : b.split.createdAt.localeCompare(a.split.createdAt)
    );
  }

  return summaries.sort((a, b) => b.latestCreatedAt.localeCompare(a.latestCreatedAt));
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Matches an income payer/description/note/specificLabel against people who currently owe the user.
 * Uses case-insensitive exact match first, then whole-word token match (for phrases like "From Bhanu" or "bhanu@okaxis").
 */
export function matchOpenSplitForPerson(
  candidates: (string | undefined | null)[],
  openSummaries: PersonOpenSplitSummary[]
): RepaymentMatch | null {
  if (openSummaries.length === 0) return null;

  const cleanedCandidates = candidates
    .map((c) => (typeof c === 'string' ? normalizeSplitPersonName(c) : ''))
    .filter((c) => c.length > 0 && !GENERIC_NON_PERSON_TERMS.has(c.toLowerCase()));

  if (cleanedCandidates.length === 0) return null;

  // Pass 1: exact normalized name match
  for (const candidate of cleanedCandidates) {
    const candidateKey = candidate.toLowerCase();
    const exact = openSummaries.find((summary) => summary.personKey === candidateKey);
    if (exact) {
      return {
        summary: exact,
        matchedCandidate: candidate,
      };
    }
  }

  // Pass 2: whole-word / boundary token match inside longer descriptions/UPI IDs
  const sortedBySpecificity = [...openSummaries].sort((a, b) => {
    if (b.personKey.length !== a.personKey.length) {
      return b.personKey.length - a.personKey.length;
    }
    return b.latestCreatedAt.localeCompare(a.latestCreatedAt);
  });

  for (const summary of sortedBySpecificity) {
    if (summary.personKey.length < 2) continue;
    const tokenPattern = new RegExp(
      `(?:^|[\\s,.:;\\-_/()@]+)${escapeRegex(summary.personKey)}(?:$|[\\s,.:;\\-_/()@]+)`,
      'i'
    );
    for (const candidate of cleanedCandidates) {
      if (tokenPattern.test(candidate)) {
        return {
          summary,
          matchedCandidate: candidate,
        };
      }
    }
  }

  return null;
}

/**
 * Extracts deduplicated display names of people the user has previously split with,
 * ordered by most recent split activity.
 */
export function extractRecentSplitPeople(
  splits: ExpenseSplit[],
  limit = 10
): { personName: string; personContactId?: string }[] {
  const ordered = [...splits].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const seen = new Set<string>();
  const result: { personName: string; personContactId?: string }[] = [];

  for (const split of ordered) {
    const normalized = normalizeSplitPersonName(split.personName);
    const key = normalized.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push({
      personName: normalized,
      personContactId: split.personContactId,
    });
    if (result.length >= limit) break;
  }

  return result;
}
