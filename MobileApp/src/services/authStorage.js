import AsyncStorage from '@react-native-async-storage/async-storage';

const USER_STORAGE_KEY = '@fortaa_user_session';
const TOKEN_STORAGE_KEY = '@fortaa_auth_token';
const PENDING_REF_STORAGE_KEY = '@fortaa_pending_referral_id';

/**
 * Persist user session to storage
 * @param {Object} userData
 */
export async function saveUserSession(userData) {
  try {
    if (!userData) return;
    const jsonValue = JSON.stringify(userData);
    await AsyncStorage.setItem(USER_STORAGE_KEY, jsonValue);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(USER_STORAGE_KEY, jsonValue);
    }
  } catch (e) {
    console.warn('Failed to save user session:', e);
  }
}

/**
 * Retrieve saved user session on app launch
 * @returns {Promise<Object|null>}
 */
export async function getUserSession() {
  try {
    const jsonValue = await AsyncStorage.getItem(USER_STORAGE_KEY);
    if (jsonValue) {
      return JSON.parse(jsonValue);
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      const webVal = window.localStorage.getItem(USER_STORAGE_KEY);
      if (webVal) return JSON.parse(webVal);
    }
  } catch (e) {
    console.warn('Failed to retrieve user session:', e);
  }
  return null;
}

/**
 * Persist auth JWT token for authenticated API calls
 */
export async function saveAuthToken(token) {
  try {
    if (!token) return;
    await AsyncStorage.setItem(TOKEN_STORAGE_KEY, token);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
  } catch (e) {
    console.warn('Failed to save auth token:', e);
  }
}

export async function getAuthToken() {
  try {
    const val = await AsyncStorage.getItem(TOKEN_STORAGE_KEY);
    if (val) return val;
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(TOKEN_STORAGE_KEY);
    }
  } catch (e) {
    console.warn('Failed to retrieve auth token:', e);
  }
  return null;
}

/**
 * Clear user session on logout
 */
export async function clearUserSession() {
  try {
    await AsyncStorage.removeItem(USER_STORAGE_KEY);
    await AsyncStorage.removeItem(TOKEN_STORAGE_KEY);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(USER_STORAGE_KEY);
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch (e) {
    console.warn('Failed to clear user session:', e);
  }
}

function normalizePendingRef(code) {
  return String(code || '')
    .trim()
    .replace(/\s+/g, '')
    .replace(/^(NS|FT-)/i, '')
    .toUpperCase();
}

export async function savePendingReferralCode(code) {
  try {
    const clean = normalizePendingRef(code);
    if (!clean) return;
    await AsyncStorage.setItem(PENDING_REF_STORAGE_KEY, clean);
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(PENDING_REF_STORAGE_KEY, clean);
    }
  } catch (e) {
    console.warn('Failed to save pending referral code:', e);
  }
}

export async function getPendingReferralCode() {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const webVal = window.sessionStorage.getItem(PENDING_REF_STORAGE_KEY);
      if (webVal) return normalizePendingRef(webVal);
    }
    const val = await AsyncStorage.getItem(PENDING_REF_STORAGE_KEY);
    return val ? normalizePendingRef(val) : '';
  } catch (e) {
    console.warn('Failed to read pending referral code:', e);
    return '';
  }
}

export async function clearPendingReferralCode() {
  try {
    await AsyncStorage.removeItem(PENDING_REF_STORAGE_KEY);
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(PENDING_REF_STORAGE_KEY);
    }
  } catch (e) {
    console.warn('Failed to clear pending referral code:', e);
  }
}
