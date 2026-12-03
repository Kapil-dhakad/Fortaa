// Web fallback bridge for Google Mobile Ads so `expo start --web` never touches native binaries.

export function isAdMobNativeAvailable() {
  return false;
}

export function getGoogleMobileAdsSdk() {
  return null;
}

export async function initializeAdMobSdk() {
  return false;
}

export function resolveAdMobUnitId() {
  return null;
}
