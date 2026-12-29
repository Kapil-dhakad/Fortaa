/**
 * Authentication Helper Utilities for Fortaa
 */

const REMEMBERED_LOGIN_KEY = 'fortaa_remembered_login';

export function getAuthUser() {
  try {
    const raw = localStorage.getItem('fortaa_user');
    if (!raw) return null;
    const user = JSON.parse(raw);
    if (user && (user.id || user.email)) {
      return user;
    }
    return null;
  } catch {
    return null;
  }
}

export function isAuthenticated() {
  return Boolean(getAuthUser());
}

export function getRedirectUrl(fallback = '/dashboard') {
  if (typeof window === 'undefined') return fallback;
  try {
    const params = new URLSearchParams(window.location.search);
    const redirect = params.get('redirect');
    if (redirect && redirect.startsWith('/') && !redirect.startsWith('//')) {
      return redirect;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function navigateProtected(navigate, targetPath = '/dashboard') {
  if (isAuthenticated()) {
    navigate(targetPath);
    return;
  }
  const encoded = encodeURIComponent(targetPath || '/dashboard');
  navigate(`/login?redirect=${encoded}`);
}

export function getRememberedLogin() {
  try {
    const raw = localStorage.getItem(REMEMBERED_LOGIN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.identifier === 'string') {
      return {
        identifier: parsed.identifier,
        password: typeof parsed.password === 'string' ? parsed.password : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveRememberedLogin({ identifier, password }) {
  try {
    localStorage.setItem(
      REMEMBERED_LOGIN_KEY,
      JSON.stringify({
        identifier: String(identifier || '').trim(),
        password: String(password || ''),
      })
    );
  } catch {
    // ignore storage errors
  }
}

export function clearRememberedLogin() {
  try {
    localStorage.removeItem(REMEMBERED_LOGIN_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Logs out cleanly by clearing both server httpOnly cookie and local session storage,
 * while preserving saved Remember Me login credentials if present.
 */
export async function performLogout() {
  try {
    await fetch('/api/users/logout', {
      method: 'POST',
      credentials: 'include',
    });
  } catch {
    // ignore network errors during logout cleanup
  }
  try {
    localStorage.removeItem('fortaa_token');
    localStorage.removeItem('fortaa_user');
    localStorage.removeItem('fortaa_user_settings');
    sessionStorage.clear();
  } catch {
    // ignore storage errors
  }
}
