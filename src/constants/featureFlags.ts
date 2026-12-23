export const SHOW_DEV_TOOLS = process.env.EXPO_PUBLIC_SHOW_DEV_TOOLS === 'true';

export const ENABLE_AUTO_CAPTURE = process.env.EXPO_PUBLIC_ENABLE_AUTO_CAPTURE !== 'false';

export const DEFAULT_FULL_VERSION_URL =
  'https://github.com/ishaanslash10/Stash/releases/download/v1.0.0-full/STASH.apk';

export const FULL_VERSION_URL =
  process.env.EXPO_PUBLIC_FULL_VERSION_URL?.trim() || DEFAULT_FULL_VERSION_URL;
