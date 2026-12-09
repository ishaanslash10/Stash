import * as Contacts from 'expo-contacts';
import type { ContactField } from 'expo-contacts';

export interface PickedContactResult {
  status: 'selected' | 'cancelled' | 'denied' | 'unavailable';
  name?: string;
  contactId?: string;
}

/**
 * Opens the native OS contact picker using Expo Contacts SDK 58+ API
 * and resolves a display name + contact identifier, falling back gracefully
 * on web, permission denial, or unavailable native modules.
 */
export async function pickContactForSplit(): Promise<PickedContactResult> {
  try {
    if (
      typeof Contacts?.requestPermissionsAsync !== 'function' ||
      typeof Contacts?.Contact?.presentPicker !== 'function'
    ) {
      return { status: 'unavailable' };
    }

    const permission = await Contacts.requestPermissionsAsync();
    if (!permission.granted) {
      return { status: 'denied' };
    }

    const contact = await Contacts.Contact.presentPicker();
    if (!contact) {
      return { status: 'cancelled' };
    }

    let resolvedName = '';
    if (typeof contact.getDetails === 'function') {
      const details = await contact.getDetails([
        'fullName' as ContactField,
        'givenName' as ContactField,
        'familyName' as ContactField,
      ]);
      const fullName = typeof details.fullName === 'string' ? details.fullName.trim() : '';
      const given = typeof details.givenName === 'string' ? details.givenName.trim() : '';
      const family = typeof details.familyName === 'string' ? details.familyName.trim() : '';
      resolvedName = fullName || [given, family].filter(Boolean).join(' ').trim();
    }

    if (!resolvedName) {
      return { status: 'cancelled' };
    }

    return {
      status: 'selected',
      name: resolvedName,
      contactId: typeof contact.id === 'string' ? contact.id : undefined,
    };
  } catch {
    return { status: 'unavailable' };
  }
}
