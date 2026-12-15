// Centralized Auth & Guest Access Session Manager
// Single source of truth across Home, Videos, Notes, Tests, Saved, and Android WebView Bridge.

export const GUEST_TOKEN_VALUE = 'GUEST_OPEN_ACCESS';
const LEGACY_GUEST_VALUE = 'GUEST_DEMO_TOKEN';

function isPlaceholderToken(val) {
  return !val || val === GUEST_TOKEN_VALUE || val === LEGACY_GUEST_VALUE;
}

export function clearGuestFlags() {
  try {
    localStorage.removeItem('nnl_guest_mode');
    if (isPlaceholderToken(localStorage.getItem('token'))) {
      localStorage.removeItem('token');
    }
    if (isPlaceholderToken(localStorage.getItem('nnl_auth_token'))) {
      localStorage.removeItem('nnl_auth_token');
    }
    if (isPlaceholderToken(localStorage.getItem('nnl_access_token'))) {
      localStorage.removeItem('nnl_access_token');
    }
  } catch {}
}

export function getRealAccessToken() {
  try {
    if (localStorage.getItem('nnl_guest_mode') === 'true') {
      const primary = localStorage.getItem('nnl_access_token');
      // If a real JWT exists alongside a stale nnl_guest_mode flag, self-heal immediately
      if (!isPlaceholderToken(primary)) {
        clearGuestFlags();
        return primary;
      }
      return '';
    }
    const candidates = [
      localStorage.getItem('nnl_access_token'),
      localStorage.getItem('token'),
      localStorage.getItem('nnl_auth_token')
    ];
    for (const c of candidates) {
      if (!isPlaceholderToken(c)) return c;
    }
  } catch {}
  return '';
}

export function isGuestSession() {
  try {
    if (getRealAccessToken()) return false;
    return (
      localStorage.getItem('nnl_guest_mode') === 'true' ||
      localStorage.getItem('nnl_access_token') === GUEST_TOKEN_VALUE ||
      localStorage.getItem('token') === GUEST_TOKEN_VALUE
    );
  } catch {
    return false;
  }
}

export function setAuthenticatedSession({ accessToken, refreshToken = '', phone = '' } = {}) {
  if (isPlaceholderToken(accessToken)) return;
  try {
    localStorage.removeItem('nnl_guest_mode');
    localStorage.removeItem('token');
    localStorage.removeItem('nnl_auth_token');
    localStorage.setItem('nnl_access_token', accessToken);
    if (refreshToken) {
      localStorage.setItem('nnl_refresh_token', refreshToken);
    }
    if (phone) {
      localStorage.setItem('nnl_phone', phone);
    }
    sessionStorage.removeItem('nnl_explicit_logout');
    if (typeof window !== 'undefined' && window.AndroidAuthBridge?.saveSession) {
      window.AndroidAuthBridge.saveSession(
        accessToken,
        refreshToken || localStorage.getItem('nnl_refresh_token') || '',
        phone || localStorage.getItem('nnl_phone') || '',
        localStorage.getItem('nnl_device_id') || ''
      );
    }
  } catch {}
}

export function enterGuestAccess() {
  try {
    localStorage.removeItem('token');
    localStorage.removeItem('nnl_auth_token');
    localStorage.removeItem('nnl_refresh_token');
    localStorage.setItem('nnl_guest_mode', 'true');
    localStorage.setItem('nnl_access_token', GUEST_TOKEN_VALUE);
    localStorage.setItem('nnl_phone', 'Guest Student');
    sessionStorage.removeItem('nnl_explicit_logout');
  } catch {}
}

export function clearAllAuthSession({ markExplicitLogout = true } = {}) {
  try {
    if (markExplicitLogout) {
      sessionStorage.setItem('nnl_explicit_logout', 'true');
    }
    localStorage.removeItem('nnl_access_token');
    localStorage.removeItem('nnl_refresh_token');
    localStorage.removeItem('token');
    localStorage.removeItem('nnl_auth_token');
    localStorage.removeItem('nnl_guest_mode');
    if (typeof document !== 'undefined') {
      document.documentElement.classList.remove('is-logged-in');
      document.getElementById('nnl-logged-in-pre-paint')?.remove();
    }
    if (typeof window !== 'undefined' && window.AndroidAuthBridge?.clearSession) {
      window.AndroidAuthBridge.clearSession();
    }
  } catch {}
}
