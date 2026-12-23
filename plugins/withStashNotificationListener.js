const { withAndroidManifest } = require('expo/config-plugins');

const LISTENER_PERMISSION = 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE';
const LISTENER_SERVICE_NAME = 'expo.modules.stashnotification.StashNotificationListenerService';
const LISTENER_INTENT_ACTION = 'android.service.notification.NotificationListenerService';
const SHARE_INTENT_ACTION = 'android.intent.action.SEND';
const SHARE_INTENT_CATEGORY = 'android.intent.category.DEFAULT';

function isNotificationListenerDisabled() {
  const flag = process.env.STASH_DISABLE_NOTIFICATION_LISTENER;
  return (
    flag === '1' ||
    flag === 'true' ||
    process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE === 'false'
  );
}

/**
 * Ensures the Android manifest registers STASH's NotificationListenerService (unless disabled
 * via STASH_DISABLE_NOTIFICATION_LISTENER=1 or EXPO_PUBLIC_ENABLE_AUTO_CAPTURE=false) and
 * Share-Sheet ACTION_SEND intent filters idempotently across Continuous Native Generation
 * (expo prebuild / EAS Build) runs.
 */
function ensureNotificationListenerManifest(androidManifest) {
  const manifest = androidManifest.manifest;
  if (!manifest) return androidManifest;

  const listenerDisabled = isNotificationListenerDisabled();
  if (!manifest.$) {
    manifest.$ = {};
  }

  if (!Array.isArray(manifest['uses-permission'])) {
    manifest['uses-permission'] = [];
  }

  const permissionEntry = listenerDisabled
    ? { $: { 'android:name': LISTENER_PERMISSION, 'tools:node': 'remove' } }
    : { $: { 'android:name': LISTENER_PERMISSION } };

  if (listenerDisabled && !manifest.$['xmlns:tools']) {
    manifest.$['xmlns:tools'] = 'http://schemas.android.com/tools';
  }

  const existingPermIdx = manifest['uses-permission'].findIndex(
    (entry) => entry.$ && entry.$['android:name'] === LISTENER_PERMISSION
  );
  if (existingPermIdx >= 0) {
    manifest['uses-permission'][existingPermIdx] = permissionEntry;
  } else {
    manifest['uses-permission'].push(permissionEntry);
  }

  const application = Array.isArray(manifest.application) ? manifest.application[0] : undefined;
  if (application) {
    if (!Array.isArray(application.service)) {
      application.service = [];
    }

    const serviceConfig = listenerDisabled
      ? {
          $: {
            'android:name': LISTENER_SERVICE_NAME,
            'tools:node': 'remove',
          },
        }
      : {
          $: {
            'android:name': LISTENER_SERVICE_NAME,
            'android:label': 'STASH Transaction Capture',
            'android:exported': 'true',
            'android:permission': LISTENER_PERMISSION,
          },
          'intent-filter': [
            {
              action: [
                {
                  $: {
                    'android:name': LISTENER_INTENT_ACTION,
                  },
                },
              ],
            },
          ],
        };

    const existingIdx = application.service.findIndex(
      (svc) => svc.$ && svc.$['android:name'] === LISTENER_SERVICE_NAME
    );
    if (existingIdx >= 0) {
      application.service[existingIdx] = serviceConfig;
    } else {
      application.service.push(serviceConfig);
    }

    if (Array.isArray(application.activity) && application.activity.length > 0) {
      const mainActivity =
        application.activity.find(
          (act) =>
            act.$ &&
            typeof act.$['android:name'] === 'string' &&
            (act.$['android:name'] === '.MainActivity' ||
              act.$['android:name'].endsWith('.MainActivity'))
        ) ?? application.activity[0];

      if (mainActivity) {
        if (!Array.isArray(mainActivity['intent-filter'])) {
          mainActivity['intent-filter'] = [];
        }

        const shareIntentFilter = {
          action: [
            {
              $: {
                'android:name': SHARE_INTENT_ACTION,
              },
            },
          ],
          category: [
            {
              $: {
                'android:name': SHARE_INTENT_CATEGORY,
              },
            },
          ],
          data: [
            {
              $: {
                'android:mimeType': 'text/plain',
              },
            },
            {
              $: {
                'android:mimeType': 'image/*',
              },
            },
          ],
        };

        const existingShareIdx = mainActivity['intent-filter'].findIndex(
          (filter) =>
            Array.isArray(filter.action) &&
            filter.action.some((action) => action.$ && action.$['android:name'] === SHARE_INTENT_ACTION)
        );
        if (existingShareIdx >= 0) {
          mainActivity['intent-filter'][existingShareIdx] = shareIntentFilter;
        } else {
          mainActivity['intent-filter'].push(shareIntentFilter);
        }
      }
    }
  }

  return androidManifest;
}

const withStashNotificationListener = (config) => {
  return withAndroidManifest(config, (modConfig) => {
    modConfig.modResults = ensureNotificationListenerManifest(modConfig.modResults);
    return modConfig;
  });
};

module.exports = withStashNotificationListener;
