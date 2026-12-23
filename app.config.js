/**
 * Dynamic Expo config layered on top of app.json.
 * Keeps Full builds untouched when EXPO_PUBLIC_ENABLE_AUTO_CAPTURE is unset or "true".
 * Switches Android package ID and display name for the standalone Lite build so Full and Lite
 * can coexist side by side on the same device.
 */
module.exports = ({ config }) => {
  const isLiteBuild = process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE === 'false';
  if (!isLiteBuild) {
    return config;
  }

  return {
    ...config,
    name: 'Stash Lite',
    android: {
      ...config.android,
      package: 'com.ishaanslash10.stash.lite',
    },
  };
};
