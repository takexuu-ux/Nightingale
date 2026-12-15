import { initApkOtaUpdater } from '../utils/otaUpdater.js';
import { GUEST_TOKEN_VALUE, clearGuestFlags } from '../utils/authSession.js';

// Runtime & Build-Flavor Configuration
// Normal website keeps both Hinglish & English selectable;
// Hinglish APK build (--mode hinglish-apk) locks strictly to Red Sapphire (Hinglish).

export const IS_HINGLISH_APK = import.meta.env.VITE_HINGLISH_APK === 'true';

export const IS_ANDROID_WEBVIEW =
  IS_HINGLISH_APK ||
  (typeof window !== 'undefined' && Boolean(window.__NNL_ANDROID_APK__)) ||
  (typeof navigator !== 'undefined' && /Android/i.test(navigator.userAgent));

export function getPdfPreviewSrc(rawPdfUrl) {
  if (!rawPdfUrl) return '';
  const cleanUrl = rawPdfUrl.trim();
  if (cleanUrl.startsWith('https://docs.google.com/gview') || cleanUrl.startsWith('https://drive.google.com/viewerng')) return cleanUrl;
  return `https://docs.google.com/gview?embedded=true&url=${encodeURIComponent(cleanUrl)}`;
}

function isRealToken(tk) {
  return Boolean(tk && tk !== GUEST_TOKEN_VALUE && tk !== 'GUEST_DEMO_TOKEN');
}

export function restoreApkSessionSync() {
  try {
    if (typeof window === 'undefined' || !window.AndroidAuthBridge) return;
    const raw = window.AndroidAuthBridge.getSessionJson();
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (isRealToken(saved.access)) {
      clearGuestFlags();
      localStorage.setItem('nnl_access_token', saved.access);
    }
    if (saved.refresh) {
      localStorage.setItem('nnl_refresh_token', saved.refresh);
    }
    if (saved.phone && saved.phone !== 'Guest Student') {
      localStorage.setItem('nnl_phone', saved.phone);
    }
    if (saved.deviceId && !localStorage.getItem('nnl_device_id')) {
      localStorage.setItem('nnl_device_id', saved.deviceId);
    }
  } catch {}
}

export function persistApkSession() {
  try {
    const access = localStorage.getItem('nnl_access_token') || '';
    if (!isRealToken(access)) return;
    if (typeof window !== 'undefined' && window.AndroidAuthBridge) {
      window.AndroidAuthBridge.saveSession(
        access,
        localStorage.getItem('nnl_refresh_token') || '',
        localStorage.getItem('nnl_phone') || '',
        localStorage.getItem('nnl_device_id') || ''
      );
    }
  } catch {}
}

export function clearApkSession() {
  try {
    if (typeof window !== 'undefined' && window.AndroidAuthBridge) {
      window.AndroidAuthBridge.clearSession();
    }
  } catch {}
}

// Synchronously restore session BEFORE any page script checks nnl_access_token
restoreApkSessionSync();
// Only persist genuine user sessions (never overwrite native session with guest placeholder)
if (typeof window !== 'undefined' && isRealToken(localStorage.getItem('nnl_access_token'))) {
  persistApkSession();
}

if (IS_HINGLISH_APK) {
  initApkOtaUpdater();
}

