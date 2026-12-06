const { withAndroidManifest } = require('expo/config-plugins');

const LISTENER_PERMISSION = 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE';
const LISTENER_SERVICE_NAME = 'expo.modules.stashnotification.StashNotificationListenerService';
const LISTENER_INTENT_ACTION = 'android.service.notification.NotificationListenerService';

/**
 * Ensures the Android manifest registers STASH's NotificationListenerService and permission
 * idempotently across Continuous Native Generation (expo prebuild / EAS Build) runs.
 */
function ensureNotificationListenerManifest(androidManifest) {
  const manifest = androidManifest.manifest;
  if (!manifest) return androidManifest;

  if (!Array.isArray(manifest['uses-permission'])) {
    manifest['uses-permission'] = [];
  }

  const hasPermission = manifest['uses-permission'].some(
    (entry) => entry.$ && entry.$['android:name'] === LISTENER_PERMISSION
  );
  if (!hasPermission) {
    manifest['uses-permission'].push({
      $: { 'android:name': LISTENER_PERMISSION },
    });
  }

  const application = Array.isArray(manifest.application) ? manifest.application[0] : undefined;
  if (application) {
    if (!Array.isArray(application.service)) {
      application.service = [];
    }

    const serviceConfig = {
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
