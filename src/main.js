import './apk/apk-shell.js';
import { IS_HINGLISH_APK, persistApkSession, clearApkSession } from './config/appMode.js';
import { fetchFreshVdoCipherOtp, hydrateAndroidAuthSession, refreshAccessToken as sharedRefreshAccessToken, shouldRefreshForResponse } from './utils/batch104Sync.js';
import { setAuthenticatedSession, clearAllAuthSession, enterGuestAccess, isGuestSession, getRealAccessToken } from './utils/authSession.js';

if (typeof window !== 'undefined') {
  window.__nnlHydrateAuthSession = hydrateAndroidAuthSession;
}
import {
  getWatchHistory,
  getRecentlyWatchedLectures,
  getLastWatchedLecture,
  getLectureProgress,
  saveLectureProgress,
  getSavedLecturesList
} from './services/lectureWatchService.js';

if (typeof window !== 'undefined') {
  window.getWatchHistory = getWatchHistory;
  window.getRecentlyWatchedLectures = getRecentlyWatchedLectures;
  window.getLastWatchedLecture = getLastWatchedLecture;
  window.getLectureProgress = getLectureProgress;
  window.saveLectureProgress = saveLectureProgress;
  window.getSavedLecturesList = getSavedLecturesList;
}
import { RED_SAPPHIRE_DATA } from './data/redSapphireSchedule.js';
import { getClinicalFallbackQuestions } from './data/clinicalQuestionsBank.js';

// NNL ONE Web Client App Logic

// Safe remote logging helper for backend visibility during development
function remoteLog(type, ...args) {
  try {
    const message = args.map(arg => {
      if (arg instanceof Error) return arg.stack || arg.message;
      if (typeof arg === 'object') {
        try { return JSON.stringify(arg); } catch (e) { return String(arg); }
      }
      return String(arg);
    }).join(' ');
    
    fetch('/api/log', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: `[BROWSER ${type.toUpperCase()}] ${message}`
    }).catch(() => {});
  } catch (e) {}
}

// Always use /api prefix — Vite proxy handles this on localhost, Vercel rewrites handle it in production
const API_BASE = '/api';

// Helper to generate a UUID for device ID tracking
function getOrCreateDeviceId() {
  let deviceId = localStorage.getItem('nnl_device_id');
  if (!deviceId) {
    // Generate a simple v4 UUID
    deviceId = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
    localStorage.setItem('nnl_device_id', deviceId);
  }
  return deviceId;
}

// UI Elements
const authAlertContainer = document.getElementById('auth-alert-container');
const dashboardAlertContainer = document.getElementById('dashboard-alert-container');
const authScreen = document.getElementById('auth-screen');
const phoneStep = document.getElementById('phone-step');
const otpStep = document.getElementById('otp-step');
const phoneForm = document.getElementById('phone-form');
const otpForm = document.getElementById('otp-form');
const phoneInput = document.getElementById('phone-input');
const otpInput = document.getElementById('otp-input');
const classroomDashboard = document.getElementById('classroom-dashboard');
const appHeader = document.getElementById('app-header');
const userPhone = document.getElementById('user-phone');
const userAvatar = document.getElementById('user-avatar');
const logoutBtn = document.getElementById('logout-btn');
const classListContainer = document.getElementById('class-list-container');
const dashboardLoader = document.getElementById('dashboard-loader');
const tabLive = document.getElementById('tab-live');
const tabUpcoming = document.getElementById('tab-upcoming');
const tabRecordings = document.getElementById('tab-recordings');
const tabSubjects = document.getElementById('tab-subjects');
const tabNotes = document.getElementById('tab-notes');
const tabTests = document.getElementById('tab-tests');
const tabAllVideos = document.getElementById('btn-all-videos');
const refetchBtn = document.getElementById('refetch-btn');

// Embedded Live Classroom Elements
const classroomViewer = document.getElementById('classroom-viewer');
const closeClassroomBtn = document.getElementById('close-classroom-btn');
const classroomTitle = document.getElementById('classroom-title');
const classroomInstructor = document.getElementById('classroom-instructor');
const toggleChatBtn = document.getElementById('toggle-chat-btn');
const toggleChatPanelBtn = document.getElementById('toggle-chat-panel-btn');
const toggleBigScreenBtn = document.getElementById('toggle-big-screen-btn');
const classroomChatPanel = document.getElementById('classroom-chat-panel');
const closeChatPanelBtn = document.getElementById('close-chat-panel-btn');
const chatMessagesContainer = document.getElementById('chat-messages-container');
const toggleParticipantsBtn = document.getElementById('toggle-participants-btn');
const toggleSidebarBtn = document.getElementById('toggle-sidebar-btn');
const closeSidebarBtn = document.getElementById('close-sidebar-btn');
const manualCaptureBtn = document.getElementById('manual-capture-btn');
const timelineList = document.getElementById('timeline-list');
const lightboxModal = document.getElementById('lightbox-modal');
const lightboxImg = document.getElementById('lightbox-img');
const lightboxTime = document.getElementById('lightbox-time');
const closeLightbox = document.getElementById('close-lightbox');
const downloadSlideBtn = document.getElementById('download-slide-btn');
const liveNowSection = document.getElementById('live-now-section');
const liveNowContainer = document.getElementById('live-now-container');
let classroomIframe = document.getElementById('classroom-iframe');

// New Rewind & Timeline Navigation UI Elements
const rewindOverlay = document.getElementById('rewind-overlay');
const rewindImg = document.getElementById('rewind-img');
const rewindTimestamp = document.getElementById('rewind-timestamp');
const rewindRelativeTime = document.getElementById('rewind-relative-time');
const liveIndicatorBtn = document.getElementById('live-indicator-btn');
const timelineSlider = document.getElementById('timeline-slider');
const timelineSliderTime = document.getElementById('timeline-slider-time');
const rewindPrevBtn = document.getElementById('rewind-prev-btn');
const rewindNextBtn = document.getElementById('rewind-next-btn');
const headerRewindPrevBtn = document.getElementById('header-rewind-prev-btn');
const headerRewindNextBtn = document.getElementById('header-rewind-next-btn');
const headerFullscreenBtn = document.getElementById('header-fullscreen-btn');
const bottomFullscreenBtn = document.getElementById('bottom-fullscreen-btn');
const clearTimelineBtn = document.getElementById('clear-timeline-btn');

// State Variables
let flowToken = sessionStorage.getItem('nnl_flow_token') || ''; // Returned by send OTP, needed for validate OTP
// Read initial tab from URL query if present (e.g. /?tab=tests)
const initialUrlParams = new URLSearchParams(window.location.search);
const requestedTab = initialUrlParams.get('tab');
if (requestedTab === 'tests') {
  window.location.replace('/tests.html');
}
let activeTab = (requestedTab === 'subjects' || requestedTab === 'recordings') ? requestedTab : 'live';
let classesData = [];
let zoomClient = null;
let zoomSdkLoaded = false;
let zoomSdkLoading = false;
let captureIntervalId = null;
let zoomAutomationIntervalId = null;
let currentTimelineSlides = [];
let currentMeetingId = ''; // Traces current meeting room ID
let currentPasscode = ''; // Traces current meeting passcode
let currentSelectedSlideTimestamp = null; // Traces selected slide in rewind mode
let inRewindMode = false; // Flag to trace if user is looking at historic slide
let relativeTimeInterval = null; // Interval to update slide age, e.g. "5m ago"
let currentVolume = parseInt(localStorage.getItem('nnl_classroom_volume') || '80', 10);
let barsHideTimerId = null; // Timer ID for auto-hiding classroom bars on inactivity

// Custom cyberpunk alert and confirm modal dialog functions
function showCustomAlert(message, title = 'SYSTEM MESSAGE') {
  return new Promise((resolve) => {
    const overlay = document.getElementById('cyber-dialog-overlay');
    const msgEl = document.getElementById('cyber-dialog-message');
    const titleEl = overlay ? overlay.querySelector('.cyber-dialog-title') : null;
    const footer = document.getElementById('cyber-dialog-footer');
    const box = overlay ? overlay.querySelector('.cyber-dialog-box') : null;
    
    if (!overlay || !msgEl || !footer) {
      alert(message);
      resolve();
      return;
    }
    
    if (box) {
      box.classList.remove('danger-accent');
    }
    
    if (titleEl) titleEl.textContent = `// ${title.toUpperCase()}`;
    msgEl.textContent = message;
    
    footer.innerHTML = `
      <button class="btn btn-dialog-ok" id="dialog-btn-ok">OK</button>
    `;
    
    overlay.classList.remove('hide');
    
    const cleanup = () => {
      overlay.classList.add('hide');
      resolve();
    };
    
    const okBtn = document.getElementById('dialog-btn-ok');
    if (okBtn) {
      okBtn.focus();
      okBtn.addEventListener('click', cleanup);
    }
  });
}

function showCustomConfirm(message, title = 'CONFIRM ACTION', isDangerous = false) {
  return new Promise((resolve) => {
    const overlay = document.getElementById('cyber-dialog-overlay');
    const msgEl = document.getElementById('cyber-dialog-message');
    const titleEl = overlay ? overlay.querySelector('.cyber-dialog-title') : null;
    const footer = document.getElementById('cyber-dialog-footer');
    const box = overlay ? overlay.querySelector('.cyber-dialog-box') : null;
    
    if (!overlay || !msgEl || !footer) {
      const res = confirm(message);
      resolve(res);
      return;
    }
    
    if (box) {
      if (isDangerous) {
        box.classList.add('danger-accent');
      } else {
        box.classList.remove('danger-accent');
      }
    }
    
    if (titleEl) titleEl.textContent = `// ${title.toUpperCase()}`;
    msgEl.textContent = message;
    
    const confirmClass = isDangerous ? 'btn-dialog-danger' : 'btn-dialog-confirm';
    footer.innerHTML = `
      <button class="btn btn-dialog-cancel" id="dialog-btn-cancel">Cancel</button>
      <button class="btn ${confirmClass}" id="dialog-btn-confirm">Confirm</button>
    `;
    
    overlay.classList.remove('hide');
    
    const cancelBtn = document.getElementById('dialog-btn-cancel');
    const confirmBtn = document.getElementById('dialog-btn-confirm');
    
    const cleanup = (value) => {
      overlay.classList.add('hide');
      resolve(value);
    };
    
    if (cancelBtn) {
      cancelBtn.focus();
      cancelBtn.addEventListener('click', () => cleanup(false));
    }
    if (confirmBtn) {
      confirmBtn.addEventListener('click', () => cleanup(true));
    }
  });
}

// Bind to window object for access from inline onclick handlers
window.showCustomAlert = showCustomAlert;
window.showCustomConfirm = showCustomConfirm;

// localStorage helpers for slide persistence (quota safe, limited to 30 items)
function saveSlidesToLocalStorage(meetingId, slides) {
  try {
    let toSave = slides;
    if (toSave.length > 30) {
      toSave = toSave.slice(0, 30);
    }
    localStorage.setItem(`nnl_slides_${meetingId}`, JSON.stringify(toSave));
  } catch (e) {
    console.error('Error saving slides to localStorage:', e);
  }
}

function loadSlidesFromLocalStorage(meetingId) {
  try {
    const data = localStorage.getItem(`nnl_slides_${meetingId}`);
    return data ? JSON.parse(data) : [];
  } catch (e) {
    console.error('Error loading slides from localStorage:', e);
    return [];
  }
}

function clearSlidesFromLocalStorage(meetingId) {
  try {
    localStorage.removeItem(`nnl_slides_${meetingId}`);
  } catch (e) {
    console.error('Error clearing slides from localStorage:', e);
  }
}

async function saveSlideToDb(meetingId, timestamp, timeStr, imgSrc) {
  try {
    const slides = loadSlidesFromLocalStorage(meetingId);
    // Add to start (newest first)
    slides.unshift({ time: timeStr, timestamp, imgSrc });
    saveSlidesToLocalStorage(meetingId, slides);
  } catch (e) {
    console.error('Error saving slide:', e);
  }
}

async function loadSlidesFromDb(meetingId) {
  try {
    return loadSlidesFromLocalStorage(meetingId);
  } catch (e) {
    console.error('Error loading slides:', e);
    return [];
  }
}


// Helper to extract a clear, human-readable error string from backend response objects or nested data structures
function extractErrorMessage(data, defaultMsg = 'An error occurred. Please try again.') {
  if (!data) return defaultMsg;
  
  function parseVal(val) {
    if (!val) return '';
    if (typeof val === 'string') return val;
    if (Array.isArray(val)) {
      return val.map(v => parseVal(v)).filter(Boolean).join(', ');
    }
    if (typeof val === 'object') {
      if (val.message) return parseVal(val.message);
      if (val.detail) return parseVal(val.detail);
      if (val.error) return parseVal(val.error);
      
      return Object.entries(val)
        .map(([key, v]) => {
          const inner = parseVal(v);
          return inner ? `${key}: ${inner}` : '';
        })
        .filter(Boolean)
        .join(', ');
    }
    return String(val);
  }

  // Check if there are field-specific errors first (common in NNL ONE validation responses)
  const fields = data.fields || data.error?.fields || data.errors?.fields;
  if (fields && Array.isArray(fields)) {
    const fieldMsgs = fields.map(f => {
      const fieldName = f.field || f.name || '';
      const m = parseVal(f.message || f.msg || f.error);
      return fieldName && m ? `${fieldName}: ${m}` : m;
    }).filter(Boolean);
    if (fieldMsgs.length > 0) {
      return fieldMsgs.join(', ');
    }
  }

  const candidates = [data.message, data.detail, data.error, data.errors];
  for (const cand of candidates) {
    if (cand) {
      const parsed = parseVal(cand);
      if (parsed) return parsed;
    }
  }

  if (typeof data === 'string') return data;

  const parsedObj = parseVal(data);
  if (parsedObj) return parsedObj;

  return defaultMsg;
}

// Show Alert feedback
function showAlert(message, type = 'error') {
  let displayMessage = message;
  if (message && typeof message === 'object') {
    if (message instanceof Error) {
      displayMessage = message.message;
    } else {
      displayMessage = JSON.stringify(message);
    }
  }

  if (displayMessage === '[object Object]') {
    displayMessage = 'An unexpected error occurred. Please try again.';
  }

  const iconSvg = type === 'success'
    ? `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>`
    : `<svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"/></svg>`;

  const targetAlertContainer = classroomDashboard.classList.contains('hide') 
    ? authAlertContainer 
    : dashboardAlertContainer;
    
  if (targetAlertContainer) {
    targetAlertContainer.innerHTML = `
      <div class="alert alert-${type}">
        ${iconSvg}
        <span>${displayMessage}</span>
      </div>
    `;
    targetAlertContainer.classList.remove('hide');
    // Scroll alert into view
    targetAlertContainer.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function clearAlert() {
  if (authAlertContainer) {
    authAlertContainer.innerHTML = '';
    authAlertContainer.classList.add('hide');
  }
  if (dashboardAlertContainer) {
    dashboardAlertContainer.innerHTML = '';
    dashboardAlertContainer.classList.add('hide');
  }
}

// Check if user is already logged in
function checkLoginState() {
  try { hydrateAndroidAuthSession(); } catch {}
  const params = new URLSearchParams(window.location.search);
  const wantsMobileLogin = window.location.hash === '#login' || params.get('login') === '1';
  if (wantsMobileLogin && !getRealAccessToken()) {
    try { clearAllAuthSession({ markExplicitLogout: true }); } catch {}
    try { window.history.replaceState(null, '', '/'); } catch {}
  }

  let token = getRealAccessToken();

  // Purge any legacy guest token
  if (localStorage.getItem('nnl_access_token') === 'GUEST_DEMO_TOKEN') {
    localStorage.removeItem('nnl_access_token');
    if (localStorage.getItem('nnl_phone') === 'Guest User') {
      localStorage.removeItem('nnl_phone');
    }
  }

  const savedPhone = localStorage.getItem('nnl_phone');
  const cyberHero = document.getElementById('cyber-hero');
  const toggleBtn = document.getElementById('tweak-panel-toggle-btn');
  const tweaksWidget = document.querySelector('.cyber-tweaks-widget');

  // Pre-fill phone field if they have logged in before
  if (savedPhone && phoneInput && savedPhone !== 'Guest User' && savedPhone !== 'Guest Student' && !isNaN(savedPhone.replace(/\s+/g, ''))) {
    phoneInput.value = savedPhone;
  } else if (phoneInput) {
    phoneInput.value = '';
  }

  const isGuest = !token && localStorage.getItem('nnl_guest_mode') === 'true';

  if (token || isGuest) {
    if (token) {
      window.__nnlDashboardAuthExpired = false;
    }
    // Transition UI to open access / logged-in state
    document.body.classList.remove('apk-is-auth', 'on-login-screen');
    document.body.classList.add('is-logged-in');
    authScreen.classList.add('hide');
    document.getElementById('auth-screen-container')?.classList.add('hide');
    const authWrapper = document.querySelector('.auth-hero-wrapper');
    if (authWrapper) authWrapper.classList.add('hide');
    appHeader.classList.remove('hide');
    classroomDashboard.classList.remove('hide');
    if (cyberHero) cyberHero.classList.add('hide');
    if (toggleBtn) toggleBtn.classList.remove('hide');
    document.body.classList.remove('on-login-screen');
    const petEl = document.getElementById('apk-companion-pet');
    if (petEl) {
      petEl.classList.remove('hide', 'hide-on-auth');
      petEl.style.removeProperty('display');
      petEl.style.display = 'flex';
    }
    if (typeof window.__nnlSyncPetVisibility === 'function') {
      window.__nnlSyncPetVisibility();
    }

    const greeting = document.getElementById('apk-hero-greeting');
    if (greeting) {
      greeting.textContent = isGuest && !token ? 'Welcome, Guest Student' : 'Welcome, NNL ke Papa';
    }

    // Update profile info
    let displayName = savedPhone && savedPhone !== 'Guest Student' ? savedPhone.replace(/(\d{3})\d{5}(\d{2})/, '$1*****$2') : (isGuest ? 'Guest Student (Open Access)' : 'Student');
    if (userPhone) userPhone.textContent = displayName;
    if (userAvatar) {
      userAvatar.innerHTML = `
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
          <circle cx="12" cy="7" r="4" />
        </svg>
      `;
    }

    setActiveTabNav(activeTab);
    loadDashboard();
  } else {
    // Show login screen: Companion pet MUST NEVER be shown on login screen
    document.body.classList.add('on-login-screen');
    const petEl = document.getElementById('apk-companion-pet');
    if (petEl) {
      petEl.style.display = 'none';
      petEl.classList.add('hide', 'hide-on-auth');
    }
    if (typeof window.__nnlSyncPetVisibility === 'function') {
      window.__nnlSyncPetVisibility();
    }
    authScreen.classList.remove('hide');
    appHeader.classList.add('hide');
    classroomDashboard.classList.add('hide');
    if (cyberHero) cyberHero.classList.remove('hide');
    if (toggleBtn) toggleBtn.classList.add('hide');
    if (tweaksWidget) tweaksWidget.classList.remove('open');
  }
}

// Parse API date strings robustly. Naive datetimes from the API are parsed as Indian Standard Time (IST) UTC+5:30.
function parseApiDate(dateStr) {
  if (!dateStr) return new Date(NaN);
  if (dateStr.endsWith('Z') || /([+-]\d{2}:\d{2})$/.test(dateStr)) {
    return new Date(dateStr);
  }
  let formatted = dateStr;
  if (!formatted.includes('T') && formatted.includes(' ')) {
    formatted = formatted.replace(' ', 'T');
  }
  if (!formatted.includes(':')) {
    return new Date(`${formatted}T00:00:00+05:30`);
  }
  return new Date(formatted + '+05:30');
}

// Format date nicely
function formatClassTime(dateStr, timeStr) {
  try {
    // Expecting date like "2026-06-07" and time like "10:30:00"
    const dateObj = parseApiDate(`${dateStr}T${timeStr}`);
    if (isNaN(dateObj.getTime())) return `${dateStr} ${timeStr}`;
    
    return dateObj.toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch (e) {
    return `${dateStr} ${timeStr}`;
  }
}

// Helper to extract the Zoom appKey (SDK Key) from the JWT signature token
function extractSdkKey(jwtToken) {
  try {
    const parts = jwtToken.split('.');
    if (parts.length > 1) {
      const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(payloadBase64));
      return payload.appKey || payload.sdkKey || '';
    }
  } catch (e) {
    console.error('Error decoding JWT token:', e);
  }
  return '';
}

// Start timeline capture loop (disabled as rewind mode is removed)
function startTimelineCaptureLoop() {
  stopTimelineCaptureLoop();
}

// Stop timeline capture loop
function stopTimelineCaptureLoop() {
  if (captureIntervalId) {
    clearInterval(captureIntervalId);
    captureIntervalId = null;
  }
}

// Helper to draw a beautiful dark study-themed gradient slide when Same-Origin Policy blocks iframe canvas reads
function drawFallbackSlide(title, instructor, timeStr) {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');

  // Draw a premium dark gradient background with crimson / deep burgundy accents
  const grad = ctx.createLinearGradient(0, 0, 1280, 720);
  grad.addColorStop(0, '#19050b');
  grad.addColorStop(0.5, '#2e0a16');
  grad.addColorStop(1, '#0b0204');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1280, 720);

  // Draw modern circular grids in red accent
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.12)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(640, 360, 300, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(640, 360, 450, 0, Math.PI * 2);
  ctx.stroke();

  // NNL ONE Logo Icon in neon red
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(100, 100, 15, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.fillText('NNL ONE CLASSROOM', 130, 108);

  // Content type indicator
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.font = '20px system-ui, -apple-system, sans-serif';
  ctx.fillText('AUTOMATIC TIMELINE SNAPSHOT', 100, 240);

  // Class Title wrapping
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px system-ui, -apple-system, sans-serif';
  const words = title.split(' ');
  let line = '';
  let y = 310;
  for (let n = 0; n < words.length; n++) {
    let testLine = line + words[n] + ' ';
    let metrics = ctx.measureText(testLine);
    if (metrics.width > 1080 && n > 0) {
      ctx.fillText(line, 100, y);
      line = words[n] + ' ';
      y += 55;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line, 100, y);

  // Instructor
  ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.font = '28px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Faculty: ${instructor}`, 100, y + 70);

  // Live time indicator in red
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(110, y + 150, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Captured at ${timeStr}`, 130, y + 158);

  // Instruction footer
  ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  ctx.fillText('Use the bottom seek bar or click this slide to review this part of the lecture.', 100, 640);

  return canvas.toDataURL('image/jpeg', 0.85);
}

// Capture current classroom slide/feed and save to timeline
async function captureClassroomSlide() {
  const iframe = document.getElementById('classroom-iframe');
  if (!iframe) return;

  const now = new Date();
  const timeStr = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  const title = document.getElementById('classroom-title')?.textContent || 'Live Class';
  const instructor = document.getElementById('classroom-instructor')?.textContent || 'Instructor';

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
    if (!iframeDoc) {
      throw new Error('Iframe document not accessible');
    }

    // Strategy: find the best canvas/video that has real pixel data
    // Priority: largest canvas with non-blank pixels > largest video
    let bestCanvas = null;
    let bestArea = 0;

    // Check all canvases — find the largest one that is visible and isn't blank
    const canvases = Array.from(iframeDoc.querySelectorAll('canvas'));
    for (const c of canvases) {
      if (c.width < 100 || c.height < 100) continue; // skip tiny UI canvases
      
      // Skip hidden canvases
      if (c.offsetWidth === 0 || c.offsetHeight === 0) continue;
      const rect = c.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;

      const style = iframeDoc.defaultView ? iframeDoc.defaultView.getComputedStyle(c) : null;
      if (style) {
        if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
          continue;
        }
      }

      const area = c.width * c.height;
      if (area <= bestArea) continue;

      // Sample pixels to see if canvas has actual content (not blank)
      try {
        const probe = document.createElement('canvas');
        probe.width = 4; probe.height = 4;
        const pctx = probe.getContext('2d');
        pctx.drawImage(c, 0, 0, 4, 4);
        const data = pctx.getImageData(0, 0, 4, 4).data;
        // Check if any pixel has non-zero colour (not pure black/transparent)
        const hasContent = Array.from(data).some((v, i) => i % 4 !== 3 && v > 10);
        if (hasContent) {
          bestCanvas = c;
          bestArea = area;
        }
      } catch (_) {
        // Cross-origin pixel read blocked — still use as fallback if visible
        bestCanvas = c;
        bestArea = area;
      }
    }

    // If no good canvas found, try the largest playing video element
    if (!bestCanvas) {
      const videos = Array.from(iframeDoc.querySelectorAll('video'));
      let bestVideo = null;
      let bestVideoArea = 0;
      for (const v of videos) {
        if (v.videoWidth > 0 && v.videoHeight > 0 && !v.paused) {
          // Skip hidden video elements
          if (v.offsetWidth === 0 || v.offsetHeight === 0) continue;
          const rect = v.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;

          const style = iframeDoc.defaultView ? iframeDoc.defaultView.getComputedStyle(v) : null;
          if (style) {
            if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
              continue;
            }
          }

          const area = v.videoWidth * v.videoHeight;
          if (area > bestVideoArea) { bestVideo = v; bestVideoArea = area; }
        }
      }
      if (bestVideo) {
        const offlineCanvas = document.createElement('canvas');
        offlineCanvas.width = bestVideo.videoWidth;
        offlineCanvas.height = bestVideo.videoHeight;
        const ctx = offlineCanvas.getContext('2d');
        ctx.drawImage(bestVideo, 0, 0);
        const dataUrl = offlineCanvas.toDataURL('image/jpeg', 0.85);
        await saveSlideFromDataUrl(dataUrl);
        return;
      }
      throw new Error('No active class slide or video feed found to capture.');
    }

    // Draw best canvas to a fresh canvas to get a clean snapshot
    const offlineCanvas = document.createElement('canvas');
    offlineCanvas.width = bestCanvas.width;
    offlineCanvas.height = bestCanvas.height;
    const ctx = offlineCanvas.getContext('2d');
    ctx.drawImage(bestCanvas, 0, 0, bestCanvas.width, bestCanvas.height);
    const dataUrl = offlineCanvas.toDataURL('image/jpeg', 0.85);
    await saveSlideFromDataUrl(dataUrl);

  } catch (err) {
    console.warn('captureClassroomSlide: using premium fallback slide generator due to browser cross-origin policy:', err.message || err);
    // Draw and save beautiful fallback slide card
    const fallbackDataUrl = drawFallbackSlide(title, instructor, timeStr);
    await saveSlideFromDataUrl(fallbackDataUrl);
  }
}

async function saveSlideFromDataUrl(dataUrl) {
  const now = new Date();
  const timestamp = now.getTime();
  const timeStr = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });

  const slideObj = {
    time: timeStr,
    timestamp: timestamp,
    imgSrc: dataUrl
  };

  currentTimelineSlides.unshift(slideObj);

  if (currentTimelineSlides.length > 30) {
    currentTimelineSlides = currentTimelineSlides.slice(0, 30);
  }

  if (currentMeetingId) {
    await saveSlideToDb(currentMeetingId, timestamp, timeStr, dataUrl);
  }

  renderTimeline();
  updateTimelineSlider();
}


// Render slides inside timeline sidebar
function renderTimeline() {
  if (!timelineList) return;

  if (currentTimelineSlides.length === 0) {
    timelineList.innerHTML = `
      <div class="timeline-empty-state">
        <p>No slides captured yet.</p>
        <p style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.25rem;">Slides will appear here as the class progresses.</p>
      </div>
    `;
    return;
  }

  timelineList.innerHTML = currentTimelineSlides.map((slide) => `
    <div class="timeline-item" data-timestamp="${slide.timestamp}">
      <img src="${slide.imgSrc}" alt="Slide Captured at ${slide.time}" />
      <div class="timeline-item-time">${slide.time}</div>
    </div>
  `).join('');
}

// Update the timeline seek slider based on the current list of slides and state
function updateTimelineSlider() {
  if (!timelineSlider) return;

  const len = currentTimelineSlides.length;
  
  if (len === 0) {
    // Disable everything if no slides
    timelineSlider.disabled = true;
    timelineSlider.min = 0;
    timelineSlider.max = 100;
    timelineSlider.value = 100; // 100% completed progress bar at start
    timelineSliderTime.textContent = 'LIVE';
    timelineSlider.classList.remove('in-rewind');
    timelineSlider.style.background = `linear-gradient(to right, var(--primary) 0%, var(--primary) 100%)`;
    
    rewindPrevBtn.disabled = true;
    rewindNextBtn.disabled = true;
    if (headerRewindPrevBtn) headerRewindPrevBtn.disabled = true;
    if (headerRewindNextBtn) headerRewindNextBtn.disabled = true;
    rewindOverlay.classList.add('hide');
    return;
  }

  // Enable elements
  timelineSlider.disabled = false;
  timelineSlider.min = 0;
  timelineSlider.max = len; // len value represents LIVE feed

  let val = len;
  if (inRewindMode && currentSelectedSlideTimestamp !== null) {
    // Try to find the slide in memory
    const slideIndex = currentTimelineSlides.findIndex(s => s.timestamp === currentSelectedSlideTimestamp);
    
    if (slideIndex !== -1) {
      val = len - 1 - slideIndex;
      timelineSlider.value = val;
      
      const slide = currentTimelineSlides[slideIndex];
      rewindImg.src = slide.imgSrc;
      rewindTimestamp.textContent = slide.time;
      
      // Update relative time
      const diffMins = Math.round((Date.now() - slide.timestamp) / 60000);
      let diffStr = '';
      if (diffMins < 1) {
        const diffSecs = Math.round((Date.now() - slide.timestamp) / 1000);
        diffStr = (diffSecs < 0 ? 0 : diffSecs) + 's ago';
      } else {
        diffStr = diffMins + 'm ago';
      }
      rewindRelativeTime.textContent = diffStr;
      timelineSliderTime.textContent = slide.time;
      
      timelineSlider.classList.add('in-rewind');
      rewindOverlay.classList.remove('hide');

      // Set navigation button disabled states
      rewindPrevBtn.disabled = (val === 0);
      rewindNextBtn.disabled = false; // Next is enabled (goes to next slide or LIVE)
      if (headerRewindPrevBtn) headerRewindPrevBtn.disabled = (val === 0);
      if (headerRewindNextBtn) headerRewindNextBtn.disabled = false;
    } else {
      // If selected slide is not found (e.g. pruned), exit rewind mode
      inRewindMode = false;
      currentSelectedSlideTimestamp = null;
      updateTimelineSlider();
      return;
    }
  } else {
    // Live mode
    timelineSlider.value = len;
    timelineSliderTime.textContent = 'LIVE';
    timelineSlider.classList.remove('in-rewind');
    rewindOverlay.classList.add('hide');

    rewindPrevBtn.disabled = false;
    rewindNextBtn.disabled = true; // Cannot go further than LIVE
    if (headerRewindPrevBtn) headerRewindPrevBtn.disabled = false;
    if (headerRewindNextBtn) headerRewindNextBtn.disabled = true;
  }

  // Update dynamic background track color filling
  const pct = (val / len) * 100;
  const color = inRewindMode ? '#ff4d4d' : 'var(--primary)';
  timelineSlider.style.background = `linear-gradient(to right, ${color} 0%, ${color} ${pct}%, rgba(255, 255, 255, 0.08) ${pct}%, rgba(255, 255, 255, 0.08) 100%)`;
}


// Seek to a specific slider index value
function seekToSliderValue(val) {
  const len = currentTimelineSlides.length;
  if (len === 0) return;

  if (val >= len) {
    // Return to Live
    inRewindMode = false;
    currentSelectedSlideTimestamp = null;
  } else {
    // Seek to historical slide
    inRewindMode = true;
    const slideIndex = len - 1 - val;
    const slide = currentTimelineSlides[slideIndex];
    if (slide) {
      currentSelectedSlideTimestamp = slide.timestamp;
    }
  }
  updateTimelineSlider();
}

// Jump back 5 minutes (or the oldest captured slide in our 5-minute buffer)
async function rewindFiveMinutes() {
  if (currentTimelineSlides.length === 0) {
    await showCustomAlert('No slides captured yet. Please wait for the class to progress.', 'Timeline Empty');
    return;
  }

  // The oldest captured slide is at the end of the array (since we unshift)
  const oldestSlide = currentTimelineSlides[currentTimelineSlides.length - 1];
  if (oldestSlide) {
    inRewindMode = true;
    currentSelectedSlideTimestamp = oldestSlide.timestamp;
    updateTimelineSlider();
    console.log(`Rewound to the oldest slide in the 5-minute buffer: ${oldestSlide.time}`);
  }
}

// Start relative age timer when in rewind mode
function startRelativeTimeTicker() {
  if (relativeTimeInterval) clearInterval(relativeTimeInterval);
  relativeTimeInterval = setInterval(() => {
    if (inRewindMode && currentSelectedSlideTimestamp !== null) {
      const slide = currentTimelineSlides.find(s => s.timestamp === currentSelectedSlideTimestamp);
      if (slide) {
        const diffMins = Math.round((Date.now() - slide.timestamp) / 60000);
        let diffStr = '';
        if (diffMins < 1) {
          const diffSecs = Math.round((Date.now() - slide.timestamp) / 1000);
          diffStr = (diffSecs < 0 ? 0 : diffSecs) + 's ago';
        } else {
          diffStr = diffMins + 'm ago';
        }
        rewindRelativeTime.textContent = diffStr;
      }
    }
  }, 5000);
}

// Programmatic panel toggles (Simulates clicks on internal Zoom toolbar buttons)
function toggleZoomPanel(type) {
  const iframe = document.getElementById('classroom-iframe');
  if (!iframe) return;

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
    if (!iframeDoc) return;

    let btn = null;
    if (type === 'chat') {
      btn = iframeDoc.querySelector('button[aria-label*="chat" i]') || 
            iframeDoc.querySelector('button[aria-label*="Chat" i]') || 
            iframeDoc.querySelector('.footer-button__chat') ||
            iframeDoc.querySelector('.footer-button-base__chat-icon')?.closest('button') ||
            iframeDoc.querySelector('.footer-btn-group__chat') ||
            Array.from(iframeDoc.querySelectorAll('button')).find(el => {
              const text = el.textContent.toLowerCase();
              return text.includes('chat') || el.querySelector('[aria-label*="chat" i]') || el.querySelector('.chat-icon');
            });
    } else if (type === 'participants') {
      btn = iframeDoc.querySelector('button[aria-label*="participant" i]') || 
            iframeDoc.querySelector('button[aria-label*="Participants" i]') || 
            iframeDoc.querySelector('.footer-button__participants') ||
            iframeDoc.querySelector('.footer-button-base__participant-icon')?.closest('button') ||
            iframeDoc.querySelector('.footer-btn-group__participants') ||
            Array.from(iframeDoc.querySelectorAll('button')).find(el => {
              const text = el.textContent.toLowerCase();
              return text.includes('participant') || text.includes('people') || el.querySelector('[aria-label*="participant" i]');
            });
    }

    if (btn) {
      btn.click();
      console.log(`Programmatically triggered Zoom ${type} panel.`);
      // Check active panel states immediately
      setTimeout(updateHeaderPanelButtons, 150);
    } else {
      console.warn(`Could not find the internal Zoom ${type} button in the iframe.`);
    }
  } catch (e) {
    console.error('Error toggling panel inside iframe:', e);
  }
}

// Dynamically load Zoom Web SDK scripts on demand
async function loadZoomSdk() {
  if (zoomSdkLoaded) return true;
  if (zoomSdkLoading) {
    return new Promise((resolve) => {
      const checkInterval = setInterval(() => {
        if (zoomSdkLoaded) {
          clearInterval(checkInterval);
          resolve(true);
        }
      }, 100);
    });
  }

  zoomSdkLoading = true;
  console.log('Loading Zoom Web SDK dynamically...');
  
  const scripts = [
    'https://source.zoom.us/3.11.2/lib/vendor/react.min.js',
    'https://source.zoom.us/3.11.2/lib/vendor/react-dom.min.js',
    'https://source.zoom.us/3.11.2/lib/vendor/redux.min.js',
    'https://source.zoom.us/3.11.2/lib/vendor/redux-thunk.min.js',
    'https://source.zoom.us/3.11.2/lib/vendor/lodash.min.js',
    'https://source.zoom.us/zoom-meeting-embedded-3.11.2.min.js'
  ];

  try {
    for (const src of scripts) {
      await new Promise((resolve, reject) => {
        if (document.querySelector(`script[src="${src}"]`)) {
          resolve();
          return;
        }
        const script = document.createElement('script');
        script.src = src;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error(`Failed to load: ${src}`));
        document.body.appendChild(script);
      });
    }
    zoomSdkLoaded = true;
    zoomSdkLoading = false;
    console.log('Zoom Web SDK loaded successfully!');
    return true;
  } catch (err) {
    zoomSdkLoading = false;
    console.error('Error loading Zoom Web SDK:', err);
    return false;
  }
}

// Display the glassmorphic fallback credentials copy card
function showFallbackJoinCard(meetingId, passcode, title, instructorName) {
  const zoomJoinCard = document.getElementById('zoom-join-card');
  if (zoomJoinCard) {
    const cardTitle = document.getElementById('zoom-card-class-title');
    const cardInstructor = document.getElementById('zoom-card-class-instructor');
    const cardMeetingId = document.getElementById('zoom-card-meeting-id');
    const cardPasscode = document.getElementById('zoom-card-passcode');
    const cardWebBtn = document.getElementById('zoom-card-web-btn');
    const cardAppBtn = document.getElementById('zoom-card-app-btn');

    if (cardTitle) cardTitle.textContent = title;
    if (cardInstructor) cardInstructor.textContent = instructorName;
    
    const formattedMeetingId = String(meetingId).replace(/(\d{3})(\d{4})(\d{4})/, '$1 $2 $3');
    if (cardMeetingId) cardMeetingId.textContent = formattedMeetingId;
    if (cardPasscode) cardPasscode.textContent = passcode || 'None';

    if (cardWebBtn) {
      cardWebBtn.href = `https://zoom.us/j/${meetingId}?pwd=${passcode}`;
    }
    if (cardAppBtn) {
      cardAppBtn.href = `zoommtg://zoom.us/join?confno=${meetingId}&pwd=${passcode}`;
    }

    zoomJoinCard.classList.remove('hide');
  }

  const zoomFallbackBtn = document.getElementById('zoom-fallback-btn');
  if (zoomFallbackBtn) {
    zoomFallbackBtn.href = `https://zoom.us/j/${meetingId}?pwd=${passcode}`;
  }
}

// Automatically pre-fill name and click join/audio buttons inside Zoom iframe
function startZoomIframeAutomation() {
  if (zoomAutomationIntervalId) {
    clearInterval(zoomAutomationIntervalId);
  }

  remoteLog('log', 'Starting Zoom iframe automation loop...');
  zoomAutomationIntervalId = setInterval(() => {
    const iframe = document.getElementById('classroom-iframe');
    if (!iframe) return;

    // Check if iframe is in cross-origin state
    let isCrossOrigin = false;
    try {
      const href = iframe.contentWindow.location.href;
    } catch (e) {
      isCrossOrigin = true;
    }

    if (isCrossOrigin) {
      // Quietly return since the injected script inside the proxy handles automation same-origin
      return;
    }

    try {
      const doc = iframe.contentDocument || iframe.contentWindow.document;
      if (!doc || iframe.src === 'about:blank' || iframe.src === '') return;

      // Find all visible text, password, and typable inputs in the iframe DOM
      const allInputs = Array.from(doc.querySelectorAll('input[type="text"], input[type="password"], input:not([type])')).filter(input => {
        try {
          const style = iframe.contentWindow.getComputedStyle(input);
          return style.display !== 'none' && style.visibility !== 'hidden' && input.type !== 'hidden';
        } catch (e) {
          return true; // fallback
        }
      });

      // 0. Detect "Meeting Passcode" input box (only search in visible inputs!)
      let passcodeInput = allInputs.find(input => {
        const name = (input.name || '').toLowerCase();
        const id = (input.id || '').toLowerCase();
        const placeholder = (input.placeholder || '').toLowerCase();
        return name.includes('passcode') || id.includes('passcode') || 
               name.includes('password') || id.includes('password') ||
               placeholder.includes('passcode') || placeholder.includes('password') ||
               input.type === 'password';
      });

      // 1. Detect "Your Name" input box (only search in visible inputs!)
      let nameInput = allInputs.find(input => {
        const name = (input.name || '').toLowerCase();
        const id = (input.id || '').toLowerCase();
        const placeholder = (input.placeholder || '').toLowerCase();
        return (name.includes('name') || id.includes('name') || placeholder.includes('name')) && input !== passcodeInput;
      });

      // Robust index-based fallback if attributes are not matched clearly
      if (!passcodeInput && !nameInput) {
        if (allInputs.length >= 2) {
          passcodeInput = allInputs[0];
          nameInput = allInputs[1];
        } else if (allInputs.length === 1) {
          nameInput = allInputs[0];
        }
      } else if (passcodeInput && !nameInput) {
        nameInput = allInputs.find(input => input !== passcodeInput);
      } else if (!passcodeInput && allInputs.length >= 2 && nameInput) {
        passcodeInput = allInputs.find(input => input !== nameInput);
      }

      // Fill passcode if present and different
      if (passcodeInput && currentPasscode) {
        if (!passcodeInput.value || passcodeInput.value !== currentPasscode) {
          passcodeInput.focus();
          try {
            // Bypass React 16+ value property setter to trigger onChange state update properly
            const prototype = Object.getPrototypeOf(passcodeInput);
            const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
            if (descriptor && descriptor.set) {
              descriptor.set.call(passcodeInput, currentPasscode);
            } else {
              passcodeInput.value = currentPasscode;
            }
            const tracker = passcodeInput._valueTracker;
            if (tracker) {
              tracker.setValue('');
            }
          } catch (err) {
            passcodeInput.value = currentPasscode;
          }
          passcodeInput.dispatchEvent(new Event('input', { bubbles: true }));
          passcodeInput.dispatchEvent(new Event('change', { bubbles: true }));
          // Dispatch typing events
          passcodeInput.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }));
          passcodeInput.dispatchEvent(new KeyboardEvent('keypress', { key: 't', bubbles: true }));
          passcodeInput.dispatchEvent(new KeyboardEvent('keyup', { key: 't', bubbles: true }));
          passcodeInput.blur();
          remoteLog('log', 'Autofilled passcode inside Zoom iframe:', currentPasscode);
        }
      }

      // Fill name
      let studentName = localStorage.getItem('nnl_user_name') || 'Rajit';
      if (studentName.toLowerCase() === 'student' || studentName.toLowerCase() === 'general student' || !studentName) {
        studentName = 'Rajit';
      }

      if (nameInput) {
        // Overwrite if empty, generic 'Student', base64 string containing '==', or not matching current name
        if (!nameInput.value || nameInput.value === 'Student' || nameInput.value.includes('==') || nameInput.value !== studentName) {
          nameInput.focus();
          try {
            // Bypass React 16+ value property setter to trigger onChange state update properly
            const prototype = Object.getPrototypeOf(nameInput);
            const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value');
            if (descriptor && descriptor.set) {
              descriptor.set.call(nameInput, studentName);
            } else {
              nameInput.value = studentName;
            }
            const tracker = nameInput._valueTracker;
            if (tracker) {
              tracker.setValue('');
            }
          } catch (err) {
            nameInput.value = studentName;
          }
          nameInput.dispatchEvent(new Event('input', { bubbles: true }));
          nameInput.dispatchEvent(new Event('change', { bubbles: true }));
          // Dispatch typing events
          nameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }));
          nameInput.dispatchEvent(new KeyboardEvent('keypress', { key: 't', bubbles: true }));
          nameInput.dispatchEvent(new KeyboardEvent('keyup', { key: 't', bubbles: true }));
          nameInput.blur();
          remoteLog('log', 'Autofilled name inside Zoom iframe:', studentName);
        }

        // Also check the "Remember my name" checkbox if present
        const checkbox = doc.querySelector('input[type="checkbox"]');
        if (checkbox && !checkbox.checked) {
          checkbox.checked = true;
          checkbox.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }

      // 2. Click the "Join" button
      let joinBtn = doc.querySelector('.preview-join-button') || 
                    doc.querySelector('button.preview-join-button') ||
                    doc.querySelector('button#joinBtn') ||
                    doc.querySelector('button[class*="join" i]') ||
                    doc.querySelector('button[id*="join" i]');
      
      const buttons = Array.from(doc.querySelectorAll('button, input[type="button"], a, [role="button"], .join-btn, #join-btn, .preview-join-button'));
      if (!joinBtn) {
        joinBtn = buttons.find(btn => {
          const text = (btn.textContent || btn.value || '').trim().toLowerCase();
          return text === 'join' || text.includes('join meeting') || text.includes('join class') || btn.classList.contains('join-btn') || btn.id === 'join-btn' || btn.classList.contains('preview-join-button');
        });
      }

      // Fallback search in all elements (divs, spans) for "Join" text button
      if (!joinBtn) {
        const allElements = Array.from(doc.querySelectorAll('button, input[type="button"], a, [role="button"], div, span'));
        joinBtn = allElements.find(el => {
          const text = (el.textContent || el.value || '').trim().toLowerCase();
          if (text === 'join' || text === 'join meeting' || text === 'join class') {
            // Ensure it's not a container element by checking if it has no child divs
            const hasNoChildDivs = el.querySelectorAll('div').length === 0;
            return hasNoChildDivs;
          }
          return false;
        });
      }

      const isPasscodeReady = !passcodeInput || (passcodeInput.value && passcodeInput.value.length > 0);
      const isNameReady = nameInput && nameInput.value && nameInput.value.length > 1;

      if (joinBtn && isNameReady && isPasscodeReady) {
        // If the Join button is disabled or has disabled styles, force-enable it in the DOM
        if (joinBtn.disabled || joinBtn.classList.contains('disabled') || joinBtn.getAttribute('disabled') !== null) {
          remoteLog('log', 'Join button is disabled in DOM. Force-enabling...');
          joinBtn.disabled = false;
          joinBtn.removeAttribute('disabled');
          joinBtn.classList.remove('disabled');
        }

        const now = Date.now();
        const lastClick = parseInt(joinBtn.dataset.lastClicked || '0', 10);
        // Only click and retry every 2 seconds if still present in DOM
        if (now - lastClick > 2000) {
          joinBtn.dataset.lastClicked = String(now);
          remoteLog('log', 'Attempting to click Join button:', joinBtn.tagName, joinBtn.id, joinBtn.className);
          
          joinBtn.focus();

          // Dispatch pointer events for modern UI frameworks
          try {
            joinBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, isPrimary: true }));
            joinBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, isPrimary: true }));
          } catch (e) {}

          // Dispatch mouse events
          try {
            joinBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
            joinBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
            joinBtn.click();
            joinBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
          } catch (e) {}

          // Dispatch touch events
          try {
            joinBtn.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, cancelable: true }));
            joinBtn.dispatchEvent(new TouchEvent('touchend', { bubbles: true, cancelable: true }));
          } catch (e) {}

          // Form submission fallback
          const form = joinBtn.closest('form') || nameInput.closest('form');
          if (form) {
            remoteLog('log', 'Submitting parent form as fallback...');
            try {
              form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            } catch (e) {}
          }
        }
      }

      // 3. Click "Join Audio by Computer" or "Join with Computer Audio"
      const audioBtn = buttons.find(btn => {
        const text = (btn.textContent || btn.value || '').trim().toLowerCase();
        return text.includes('join with computer audio') || 
               text.includes('join computer audio') || 
               text === 'computer audio' ||
               text.includes('join audio');
      });

      if (audioBtn && audioBtn !== joinBtn) {
        // Force-enable audio button if disabled
        if (audioBtn.disabled || audioBtn.classList.contains('disabled') || audioBtn.getAttribute('disabled') !== null) {
          audioBtn.disabled = false;
          audioBtn.removeAttribute('disabled');
          audioBtn.classList.remove('disabled');
        }

        const now = Date.now();
        const lastClick = parseInt(audioBtn.dataset.lastClicked || '0', 10);
        if (now - lastClick > 2000) {
          audioBtn.dataset.lastClicked = String(now);
          console.log('Attempting to click Audio button:', audioBtn);
          
          audioBtn.focus();

          try {
            audioBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, isPrimary: true }));
            audioBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, isPrimary: true }));
          } catch (e) {}

          try {
            audioBtn.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
            audioBtn.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
            audioBtn.click();
            audioBtn.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
          } catch (e) {}
        }
      }
    } catch (e) {
      // Log security/CORS or DOM errors to console for easier troubleshooting
      console.warn('Zoom iframe automation check skipped/failed:', e.message);
    }
  }, 300);
}

function stopZoomIframeAutomation() {
  if (zoomAutomationIntervalId) {
    clearInterval(zoomAutomationIntervalId);
    zoomAutomationIntervalId = null;
    console.log('Stopped Zoom iframe automation.');
  }
}

// Initialize and join embedded Zoom meeting
async function joinEmbeddedClassroom(classId, title, instructorName) {
  const token = getRealAccessToken();
  try {
    let meetingId = '';
    let passcode = '';
    let meetingToken = '';

    // Immediately trigger fullscreen classroom transition to prevent any UI flicker
    if (classroomTitle) classroomTitle.textContent = title;
    if (classroomInstructor) classroomInstructor.textContent = instructorName;
    document.body.classList.add('in-classroom');
    if (appHeader) appHeader.classList.add('hide');
    if (classroomDashboard) classroomDashboard.classList.add('hide');
    if (classroomViewer) classroomViewer.classList.remove('hide');

    if (!token) {
      throw new Error('Please log in with your registered account to join live classes.');
    }

    let response = await fetch(`${API_BASE}/cms/v2/live_classes/${classId}/`, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Accept': 'application/json'
      }
    });

    if (await shouldRefreshForResponse(response)) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        const newToken = localStorage.getItem('nnl_access_token');
        response = await fetch(`${API_BASE}/cms/v2/live_classes/${classId}/`, {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${newToken}`,
            'Accept': 'application/json'
          }
        });
      }
    }

    if (!response.ok || !token) {
      if (!response.ok) {
        const atRes = await fetch(`${API_BASE}/cms/v2/live_classes/${classId}/access_token/`, {
          method: 'GET',
          headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
        }).catch(() => null);
        if (atRes && atRes.ok) response = atRes;
      }
    }

    if (!response || !response.ok) {
      throw new Error('Could not fetch meeting credentials. Class may not have started yet.');
    }

    const resJson = await response.json();
    let classDetail = resJson.data || resJson;

    meetingId = String(classDetail.zoom_meet_id || classDetail.zoomMeetId || classDetail.meeting_id || classDetail.meetingNumber || '').trim();
    passcode = String(classDetail.passcode || classDetail.password || classDetail.zoom_passcode || classDetail.pwd || '').trim();
    meetingToken = classDetail.token || classDetail.signature || '';
    const joinUrlRaw = classDetail.join_url || classDetail.zoom_link || '';

    if ((!meetingId || !meetingToken) && !String(classId).startsWith('rs-')) {
      try {
        const tokRes = await fetch(`${API_BASE}/cms/v2/live_classes/${classId}/access_token/`, {
          method: 'GET',
          headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
        });
        if (tokRes.ok) {
          const tokJson = await tokRes.json().catch(() => ({}));
          const td = tokJson?.data || tokJson || {};
          meetingId = meetingId || String(td.zoom_meet_id || td.meeting_id || td.meetingNumber || '').trim();
          passcode = passcode || String(td.passcode || td.password || td.pwd || '').trim();
          meetingToken = meetingToken || td.token || td.signature || '';
        }
      } catch {}
    }

    if (!meetingId && joinUrlRaw) {
      const mIdMatch = String(joinUrlRaw).match(/\/j\/(\d+)/);
      if (mIdMatch) meetingId = mIdMatch[1];
      if (!passcode) {
        const pwdMatch = String(joinUrlRaw).match(/[?&]pwd=([^&#]+)/);
        if (pwdMatch) passcode = decodeURIComponent(pwdMatch[1]);
      }
    }

    if (!meetingId) {
      throw new Error('No active Zoom credentials found for this class.');
    }

    const isAndroidApp = Boolean(
      window.AndroidAuthBridge || window.__NNL_ANDROID_APK__ || /NightingaleAndroid/i.test(navigator.userAgent || '')
    );
    const cleanMeetDigits = meetingId.replace(/\s+/g, '');
    const zoomHref = isAndroidApp
      ? `zoomus://zoom.us/join?action=join&confno=${encodeURIComponent(cleanMeetDigits)}&pwd=${encodeURIComponent(passcode)}`
      : (joinUrlRaw || `https://zoom.us/j/${cleanMeetDigits}?pwd=${encodeURIComponent(passcode)}`);

    // Populate the fallback button URL in the header immediately so it's always ready
    const zoomFallbackBtn = document.getElementById('zoom-fallback-btn');
    if (zoomFallbackBtn && cleanMeetDigits) {
      zoomFallbackBtn.href = zoomHref;
    }

    const connectingBtn = document.getElementById('connecting-zoom-app-btn');
    if (connectingBtn && cleanMeetDigits) {
      connectingBtn.href = zoomHref;
    }
    const connectingSubtitle = document.getElementById('classroom-connecting-subtitle');
    if (connectingSubtitle) {
      connectingSubtitle.textContent = `${title} • Meeting ID: ${meetingId}`;
    }

    // Make sure bottom floating helper is completely removed/hidden
    const floatingHelper = document.getElementById('classroom-floating-helper');
    if (floatingHelper) {
      floatingHelper.innerHTML = '';
      floatingHelper.classList.add('hide');
    }


    if (meetingToken && !String(classId).startsWith('mock-')) {
      try {
        const parts = meetingToken.split('.');
        if (parts.length === 3) {
          const payloadBase64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
          const payload = JSON.parse(atob(payloadBase64));
          if (payload) {
            const expTime = payload.exp ? payload.exp * 1000 : 0;
            const iatTime = payload.iat ? payload.iat * 1000 : 0;
            const joinWindowExpiry = iatTime ? iatTime + 30 * 60 * 1000 : 0;
            
            // Log warnings for debugging but do not block connection, allowing the Zoom SDK to attempt joining.
            const isJwtExpired = expTime && Date.now() > (expTime - 60000);
            const isJoinWindowExpired = joinWindowExpiry && Date.now() > (joinWindowExpiry - 60000);
            if (isJwtExpired) {
              console.warn('JWT signature token is expired. Attempting connection anyway...');
            }
            if (isJoinWindowExpired) {
              console.warn('Join window has passed. Attempting connection anyway...');
            }
          }
        }
      } catch (e) {
        if (e.message.includes('ended and the Zoom session has closed')) {
          throw e;
        }
        console.warn('Failed to decode signature token:', e);
      }
    }

    if (!meetingId) {
      throw new Error('No active Zoom credentials found for this class.');
    }

    currentMeetingId = meetingId; // Save current meeting ID
    currentPasscode = passcode; // Save current meeting passcode

    // Set UI metadata
    classroomTitle.textContent = title;
    classroomInstructor.textContent = instructorName;

    // Transition UI
    appHeader.classList.add('hide');
    classroomDashboard.classList.add('hide');
    classroomViewer.classList.remove('hide');
    document.body.classList.add('in-classroom');

    // Reset Zoom Meeting SDK container (no longer used, clean it up)
    const meetingSDKElement = document.getElementById('meetingSDKElement');
    if (meetingSDKElement) {
      meetingSDKElement.innerHTML = '';
      meetingSDKElement.classList.add('hide');
    }
    const zoomJoinCard = document.getElementById('zoom-join-card');
    if (zoomJoinCard) {
      zoomJoinCard.classList.add('hide');
    }

    // Helper function to safely base64 encode username for Zoom URL
    function safeBtoa(str) {
      try {
        return btoa(encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (match, p1) => {
          return String.fromCharCode(parseInt(p1, 16));
        }));
      } catch (e) {
        return btoa('Student');
      }
    }

    // Load Zoom Web Client in the proxy iframe
    const RANDOM_NAMES = [
      'Aarav', 'Amit', 'Rahul', 'Vikram', 'Ananya', 'Neha', 'Pooja', 'Rohan',
      'Karan', 'Siddharth', 'Aditya', 'Riya', 'Sneha', 'Kabir', 'Dev', 'Rudra',
      'Kunal', 'Abhishek', 'Priya', 'Deepak', 'Sanjay', 'Manish', 'Alok'
    ];
    const userName = localStorage.getItem('nnl_user_name') || '';
    let cleanName = (userName || '').trim();
    const placeholderNames = ['student', 'general student', 'guest', 'guest student', 'user'];
    if (!cleanName || placeholderNames.includes(cleanName.toLowerCase())) {
      let persistedRandName = localStorage.getItem('nnl_persisted_rand_name');
      if (!persistedRandName) {
        persistedRandName = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)];
        localStorage.setItem('nnl_persisted_rand_name', persistedRandName);
      }
      cleanName = persistedRandName;
    }
    // Include un and uname to be fully compatible with Zoom Web Client name pre-filling
    const proxyBase = (window.location.protocol === 'file:' || window.location.origin.includes('localhost') || !window.location.origin.includes('render'))
      ? 'https://nightingale-9n2c.onrender.com'
      : '';
    const zoomWebLink = `${proxyBase}/zoom/wc/join/${meetingId}?pwd=${passcode}&prefer=1&un=${encodeURIComponent(cleanName)}&uname=${encodeURIComponent(cleanName)}`;
    
    // Background Render proxy verification: ensure Render is truly awake (JSON status ok) before loading iframe to avoid raw terminal screen
    async function checkRenderAwake(timeoutMs = 2500) {
      try {
        const abortCtrl = new AbortController();
        const tId = setTimeout(() => abortCtrl.abort(), timeoutMs);
        const res = await fetch('https://nightingale-9n2c.onrender.com/health', {
          signal: abortCtrl.signal,
          cache: 'no-store'
        });
        clearTimeout(tId);
        if (!res.ok) return false;
        const text = await res.text();
        return text.includes('"status":"ok"') || text.includes('"status": "ok"');
      } catch (_) {
        return false;
      }
    }

    let isRenderAwake = await checkRenderAwake(1500);

    const revealIframeOnLoad = () => {
      let revealed = false;
      const reveal = () => {
        if (revealed) return;
        revealed = true;
        classroomIframe.classList.remove('hide');
      };
      classroomIframe.onload = reveal;
      setTimeout(reveal, 4500);
    };

    if (window.__nnlClassroomPollTimer) {
      clearInterval(window.__nnlClassroomPollTimer);
      window.__nnlClassroomPollTimer = null;
    }

    if (isRenderAwake) {
      console.log('Render proxy is responsive. Loading Zoom Web Client in proxy iframe:', zoomWebLink);
      classroomIframe.classList.add('hide');
      revealIframeOnLoad();
      classroomIframe.src = zoomWebLink;
    } else {
      console.log('Render proxy waking up in background. Keeping clean Nightingale backdrop active...');
      if (connectingSubtitle) {
        connectingSubtitle.textContent = 'Waking classroom server... or tap Launch in Zoom App below to join instantly.';
      }
      classroomIframe.src = 'about:blank';
      classroomIframe.classList.add('hide');

      let wakePollCount = 0;
      window.__nnlClassroomPollTimer = setInterval(async () => {
        wakePollCount++;
        const awake = await checkRenderAwake(1800);
        if (awake || wakePollCount >= 3) {
          clearInterval(window.__nnlClassroomPollTimer);
          window.__nnlClassroomPollTimer = null;
          if (connectingSubtitle) {
            connectingSubtitle.textContent = 'Connecting to Live Classroom...';
          }
          revealIframeOnLoad();
          classroomIframe.src = zoomWebLink;
        }
      }, 1500);
    }

    // Update and show passcode display button in the header
    const passcodeDisplay = document.getElementById('zoom-passcode-display');
    if (passcodeDisplay) {
      passcodeDisplay.style.display = 'flex';
      passcodeDisplay.onclick = () => {
        navigator.clipboard.writeText(passcode || '').then(() => {
          passcodeDisplay.innerHTML = `
            <svg width="14" height="14" fill="none" stroke="#10b981" stroke-width="3" viewBox="0 0 24 24" style="flex-shrink: 0;">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5" />
            </svg>
          `;
          passcodeDisplay.title = 'Copied!';
          setTimeout(() => {
            passcodeDisplay.innerHTML = `
              <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24" style="flex-shrink: 0; color: #00f0ff;">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-.999.43-1.563A6 6 0 1121.75 8.25z" />
              </svg>
            `;
            passcodeDisplay.title = 'Copy Zoom Passcode';
          }, 1500);
        }).catch(err => {
          console.error('Failed to copy passcode:', err);
        });
      };
    }

    // Start automated pre-fill helper
    startZoomIframeAutomation();
    startTimelineCaptureLoop();

    // Load old snapshots from IndexedDB storage
    currentTimelineSlides = await loadSlidesFromDb(meetingId);
    inRewindMode = false;
    currentSelectedSlideTimestamp = null;
    
    renderTimeline();
    updateTimelineSlider();
    startRelativeTimeTicker();

    // Restore sidebar collapsed state from previous session
    const sidebarWasCollapsed = localStorage.getItem('nnl_sidebar_collapsed') === '1';
    toggleSidebar(sidebarWasCollapsed);

  } catch (error) {
    console.error('Error entering embedded class:', error);
    await showCustomAlert(error.message || 'Failed to enter class. Verify connection.', 'Connection Error');
    
    // Rollback UI
    appHeader.classList.remove('hide');
    classroomDashboard.classList.remove('hide');
    classroomViewer.classList.add('hide');
  }
}

// Disconnect from Zoom and exit viewer
async function exitClassroom() {
  if (window.__nnlClassroomPollTimer) {
    clearInterval(window.__nnlClassroomPollTimer);
    window.__nnlClassroomPollTimer = null;
  }
  stopTimelineCaptureLoop();
  stopClassroomMonitorLoop();
  currentMeetingId = '';
  currentPasscode = '';

  // Leave and destroy Zoom SDK Component Client if active
  if (zoomClient) {
    try {
      zoomClient.leaveMeeting();
    } catch (e) {
      console.error('Error leaving Zoom meeting:', e);
    }
  }
  if (window.ZoomMtgEmbedded) {
    try {
      window.ZoomMtgEmbedded.destroyClient();
    } catch (e) {
      console.error('Error destroying Zoom client:', e);
    }
  }
  zoomClient = null;

  const meetingSDKElement = document.getElementById('meetingSDKElement');
  if (meetingSDKElement) {
    meetingSDKElement.innerHTML = '';
    meetingSDKElement.classList.add('hide');
  }

  const floatingHelper = document.getElementById('classroom-floating-helper');
  if (floatingHelper) {
    floatingHelper.classList.add('hide');
  }
  
  // Clear the inactivity timer and restore bars for next session
  clearTimeout(barsHideTimerId);
  barsHideTimerId = null;
  showClassroomBars();
  
  if (relativeTimeInterval) {
    clearInterval(relativeTimeInterval);
    relativeTimeInterval = null;
  }
  
  // Reset and purge iframe
  recreateClassroomIframe();
  classroomIframe.classList.remove('hide');
  
  // Stop automation loop
  stopZoomIframeAutomation();

  // Reset and hide custom chat panel
  scrapedMessages = [];
  if (classroomChatPanel) {
    classroomChatPanel.classList.add('hide');
  }
  if (toggleChatPanelBtn) {
    toggleChatPanelBtn.classList.remove('btn-active');
  }
  if (toggleBigScreenBtn) {
    toggleBigScreenBtn.classList.remove('btn-active');
  }
  if (classroomViewer) {
    classroomViewer.classList.remove('big-screen-mode');
  }
  if (chatMessagesContainer) {
    chatMessagesContainer.innerHTML = `
      <div class="chat-empty-state">
        <p>No messages yet.</p>
        <p style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.25rem;">Chat messages from the Zoom live class will appear here.</p>
      </div>
    `;
  }
  
  // Hide Zoom Join Card
  const zoomJoinCard = document.getElementById('zoom-join-card');
  if (zoomJoinCard) {
    zoomJoinCard.classList.add('hide');
  }

  // Hide passcode display badge
  const passcodeDisplay = document.getElementById('zoom-passcode-display');
  if (passcodeDisplay) {
    passcodeDisplay.style.display = 'none';
  }
  
  // Return UI to normal
  classroomViewer.classList.add('hide');
  appHeader.classList.remove('hide');
  classroomDashboard.classList.remove('hide');
  document.body.classList.remove('in-classroom');
  loadDashboard();
}
window.exitClassroom = exitClassroom;

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (classroomViewer && !classroomViewer.classList.contains('hide')) {
      exitClassroom();
    }
  }
});

// Check iframe DOM to see if Zoom's panels are open and update custom header buttons
function updateHeaderPanelButtons() {
  const iframe = document.getElementById('classroom-iframe');
  if (!iframe) return;

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
    if (!iframeDoc) return;

    // Check if chat is open in Zoom
    const chatOpen = !!(
      iframeDoc.querySelector('.chat-container') ||
      iframeDoc.querySelector('.chat-panel') ||
      iframeDoc.querySelector('.chat-sidebar') ||
      iframeDoc.querySelector('#chat-panel') ||
      Array.from(iframeDoc.querySelectorAll('div, section')).find(el => {
        const label = el.getAttribute('aria-label') || '';
        return label.toLowerCase().includes('chat') && el.offsetHeight > 0;
      })
    );

    // Check if participants is open in Zoom
    const participantsOpen = !!(
      iframeDoc.querySelector('.participants-container') ||
      iframeDoc.querySelector('.participants-list') ||
      iframeDoc.querySelector('#participants-panel') ||
      Array.from(iframeDoc.querySelectorAll('div, section')).find(el => {
        const label = el.getAttribute('aria-label') || '';
        return label.toLowerCase().includes('participant') && el.offsetHeight > 0;
      })
    );

    if (toggleChatBtn) {
      toggleChatBtn.classList.toggle('btn-active', !!chatOpen);
    }
    if (toggleParticipantsBtn) {
      toggleParticipantsBtn.classList.toggle('btn-active', !!participantsOpen);
    }
  } catch (e) {
    // Ignore cross-origin error on iframe redirection
  }
}

// Classroom UI Monitor Loop: handles name autofill, auto-clicks audio prompts, and checks panel states
let classroomMonitorIntervalId = null;

// Define CSS rules globally so both load event and monitor loop can use them
const zoomCssOverrides = `
  /* ── Hide top gallery strip of participant videos ── */
  .video-carousel,
  .active-speaker-video-carousel-container,
  .speaker-active-video-carousel-container,
  #speak-list,
  .video-grid__carousel,
  .filmstrip,
  [class*="carousel" i],
  [class*="filmstrip" i] {
    display: none !important;
    height: 0 !important;
    min-height: 0 !important;
    overflow: hidden !important;
    pointer-events: none !important;
  }

  /* ── Hide Zoom's own fullscreen button ── */
  button[aria-label="Enter Full Screen"],
  button[aria-label="Exit Full Screen"],
  .fullscreen-btn, .fullscreen-button,
  .wc-fullscreen { display: none !important; }

  /* ── Completely hide Zoom's bottom toolbar (audio still works via JS) ── */
  footer, .footer, .meeting-footer, .footer-container,
  .meeting-controlbar, .footer-bar, .foot-bar-container,
  #footer-theme, #wc-footer, .wc-footer,
  [class*="footer" i], [class*="controlbar" i],
  [class*="foot-bar" i], [class*="footer-bar" i],
  [id*="footer" i] {
    display: none !important;
    height: 0 !important;
    min-height: 0 !important;
    overflow: hidden !important;
    pointer-events: none !important;
  }

  /* ── Hide Zoom header / branding ── */
  header, #wc-header, .wc-header,
  .header__logo-container, .zoom-logo, .header-logo,
  .meeting-info-icon__container, .meeting-info-container,
  .header-logo-container { display: none !important; }

  /* ── Completely hide any Zoom sidebar / chat / participant panel that opens ── */
  /* These are hidden off-screen for scraping — NOT visible to the user */
  #wc-container-right, .meeting-sidebar,
  .wc-right-sidebar, .right-sidebar,
  .chat-container, .chat-panel, .chat-sidebar,
  .participants-container, .participants-list,
  .wc-chat, .wc-participants,
  [class*="right-sidebar" i], [class*="side-panel" i],
  [id*="right-container" i] {
    position: fixed !important;
    top: -9999px !important;
    left: -9999px !important;
    width: 400px !important;
    height: 600px !important;
    overflow: auto !important;
    opacity: 0 !important;
    pointer-events: none !important;
    visibility: hidden !important;
  }

  /* ── Suppress all Zoom chat/participant popout windows ── */
  .wc-chat-out, .wc-participants-out,
  [class*="popout" i], [class*="pop-out" i],
  [class*="detach" i] { display: none !important; }

  /* ── Suppress all Zoom chat preview notifications / toasts ── */
  .message-preview, .chat-preview, .wc-chat-toast, .chat-message-preview, .meeting-message-preview,
  .zm-toast, .zm-notification, [class*="message-preview" i], [class*="chat-preview" i], [class*="chat-toast" i],
  [class*="message-toast" i], [class*="meeting-message" i], [class*="toast" i], [class*="notification" i], [class*="preview" i] {
    display: none !important;
    opacity: 0 !important;
    pointer-events: none !important;
    visibility: hidden !important;
  }

  /* ── Hide notifications / dialogs / tooltips ── */
  .notification-meeting-item, .mic-camera-notice,
  .audio-tip, .join-audio-tip, .join-audio-container,
  .zm-modal, .zm-dialog, .zm-popover, .zm-toast,
  .zm-notification,
  [class*="permission-tip" i], [class*="audio-notice" i],
  [class*="mic-notice" i], [class*="camera-notice" i],
  [class*="join-audio" i] {
    display: none !important;
    opacity: 0 !important;
    pointer-events: none !important;
    visibility: hidden !important;
  }

  /* ── In Big Screen Mode, hide name tags completely inside the iframe ── */
  body.big-screen-mode .name-tag,
  body.big-screen-mode .name-tag-container,
  body.big-screen-mode .video-avatar__name,
  body.big-screen-mode .video-avatar-name,
  body.big-screen-mode .video-profile__name,
  body.big-screen-mode .video-profile-name,
  body.big-screen-mode .video-view__name,
  body.big-screen-mode .avatar-name,
  body.big-screen-mode .userName,
  body.big-screen-mode .user-name,
  body.big-screen-mode .speaker-name,
  body.big-screen-mode .active-speaker-name,
  body.big-screen-mode [class*="name-tag" i],
  body.big-screen-mode [class*="avatar-name" i],
  body.big-screen-mode [class*="video-name" i],
  body.big-screen-mode [class*="profile-name" i],
  body.big-screen-mode [class*="speaker-name" i],
  body.big-screen-mode [class*="username" i],
  body.big-screen-mode [class*="user-name" i],
  body.big-screen-mode [class*="name-label" i],
  body.big-screen-mode [class*="nametag" i],
  body.big-screen-mode [class*="video-footer" i],
  body.big-screen-mode .video-footer {
    display: none !important;
    opacity: 0 !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }

  /* ── Fill root ── */
  #zmmtg-root { width: 100% !important; height: 100% !important; }
`;

function injectIframeAjaxLogger(iframe) {
  try {
    const win = iframe.contentWindow;
    if (!win || win._nnlAjaxLoggerInstalled) return;
    win._nnlAjaxLoggerInstalled = true;

    // Intercept fetch
    if (win.fetch) {
      const origFetch = win.fetch;
      win.fetch = function(resource, options) {
        let url = '';
        if (typeof resource === 'string') {
          url = resource;
        } else if (resource && typeof resource === 'object') {
          url = resource.url || String(resource);
        } else {
          url = String(resource);
        }

        console.log(`[IFRAME FETCH] Requesting: ${url}`);
        return origFetch.apply(this, arguments).then(res => {
          console.log(`[IFRAME FETCH RESPONSE] ${url} -> Status: ${res.status}`);
          return res;
        }).catch(err => {
          console.error(`[IFRAME FETCH ERROR] ${url} -> Error: ${err.message}`);
          throw err;
        });
      };
    }

    // Intercept XMLHttpRequest
    if (win.XMLHttpRequest) {
      const origOpen = win.XMLHttpRequest.prototype.open;
      const origSend = win.XMLHttpRequest.prototype.send;

      win.XMLHttpRequest.prototype.open = function(method, url) {
        this._nnlMethod = method;
        this._nnlUrl = url;
        return origOpen.apply(this, arguments);
      };

      win.XMLHttpRequest.prototype.send = function() {
        console.log(`[IFRAME XHR] Requesting: [${this._nnlMethod}] ${this._nnlUrl}`);
        this.addEventListener('load', () => {
          console.log(`[IFRAME XHR RESPONSE] ${this._nnlUrl} -> Status: ${this.status}`);
        });
        this.addEventListener('error', () => {
          console.error(`[IFRAME XHR ERROR] ${this._nnlUrl} -> Error / Failed`);
        });
        return origSend.apply(this, arguments);
      };
    }
  } catch (e) {
    console.error('Error injecting AJAX logger into iframe:', e.message);
  }
}

function injectAudioHooks(iframe) {
  try {
    const win = iframe.contentWindow;
    if (!win) return;

    // Inject AJAX logger to trace Zoom errors
    injectIframeAjaxLogger(iframe);

    if (!win._nnlAudioHooksInstalled) {
      win._nnlAudioHooksInstalled = true;
      win._nnlTrackedMedia = win._nnlTrackedMedia || new Set();
      win._nnlTrackedGains = win._nnlTrackedGains || new Set();

      // 1. Capture document.createElement('audio' | 'video')
      const origCreateElement = win.Document.prototype.createElement;
      win.Document.prototype.createElement = function(tagName) {
        const el = origCreateElement.apply(this, arguments);
        const tag = String(tagName).toLowerCase();
        if (tag === 'audio' || tag === 'video') {
          win._nnlTrackedMedia.add(el);
          try {
            const vol = currentVolume / 100;
            el.volume = vol;
            el.muted = (vol === 0);
          } catch (e) {}
        }
        return el;
      };

      // 2. Capture new Audio()
      const origAudio = win.Audio;
      win.Audio = function() {
        const el = new origAudio(...arguments);
        win._nnlTrackedMedia.add(el);
        try {
          const vol = currentVolume / 100;
          el.volume = vol;
          el.muted = (vol === 0);
        } catch (e) {}
        return el;
      };
      win.Audio.prototype = origAudio.prototype;

      // 3. Capture AudioNode.prototype.connect to control Web Audio API contexts
      if (win.AudioNode && win.AudioNode.prototype && win.AudioNode.prototype.connect) {
        const origConnect = win.AudioNode.prototype.connect;
        win.AudioNode.prototype.connect = function(destination, output, input) {
          if (destination === this.context.destination) {
            if (!this.context._nnlGlobalGain) {
              try {
                const gainNode = this.context.createGain();
                origConnect.call(gainNode, this.context.destination);
                const vol = currentVolume / 100;
                gainNode.gain.value = vol;
                this.context._nnlGlobalGain = gainNode;
                win._nnlTrackedGains.add(gainNode);
              } catch (err) {
                console.warn('Failed to setup Web Audio API gain interceptor:', err);
              }
            }
            if (this.context._nnlGlobalGain) {
              return origConnect.call(this, this.context._nnlGlobalGain, output, input);
            }
          }
          return origConnect.apply(this, arguments);
        };
      }

      console.log('Classroom Monitor: Installed audio/video creation and hook intercepts inside iframe.');
    }
  } catch (e) {
    console.warn('Failed to install audio/video creation hooks inside iframe:', e.message);
  }
}

function applyVolumeToIframe() {
  const iframe = document.getElementById('classroom-iframe');
  if (!iframe) return;
  try {
    const win = iframe.contentWindow;
    const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
    if (!iframeDoc || !win || iframe.src === 'about:blank' || iframe.src === '') return;

    const volumeVal = currentVolume / 100;
    const shouldMute = currentVolume === 0;

    // Collect all media elements (DOM + in-memory tracked ones)
    const mediaElements = new Set(iframeDoc.querySelectorAll('video, audio'));
    if (win._nnlTrackedMedia) {
      win._nnlTrackedMedia.forEach(media => {
        mediaElements.add(media);
      });
    }

    mediaElements.forEach(media => {
      try {
        if (media.volume !== volumeVal) {
          media.volume = volumeVal;
        }
        if (media.muted !== shouldMute) {
          media.muted = shouldMute;
        }
      } catch (e) {}
    });

    // Update Web Audio API gain nodes
    if (win._nnlTrackedGains) {
      win._nnlTrackedGains.forEach(gainNode => {
        try {
          if (gainNode.gain.value !== volumeVal) {
            gainNode.gain.value = volumeVal;
          }
        } catch (e) {}
      });
    }
  } catch (e) {
    // Ignore cross-origin error
  }
}

function updateVolumeUI() {
  const sliders = [document.getElementById('bottom-volume-slider')];
  const muteBtns = [document.getElementById('bottom-volume-mute-btn')];
  
  sliders.forEach(slider => {
    if (!slider) return;
    slider.value = currentVolume;
    const pct = currentVolume;
    slider.style.background = `linear-gradient(to right, var(--primary) 0%, var(--primary) ${pct}%, rgba(255, 255, 255, 0.1) ${pct}%, rgba(255, 255, 255, 0.1) 100%)`;
  });

  const svgLoud = `<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M19.114 5.636a9 9 0 010 12.728M16.463 8.288a5.25 5.25 0 010 7.424M6.75 8.25l4.72-4.72a.75.75 0 011.28.53v15.88a.75.75 0 01-1.28.53l-4.72-4.72H4.51c-.88 0-1.704-.507-1.938-1.354A9.01 9.01 0 012.25 12c0-.83.112-1.633.322-2.396C2.806 8.756 3.63 8.25 4.51 8.25H6.75z"></path></svg>`;
  const svgMuted = `<svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M17.25 9.75L19.5 12m0 0l2.25 2.25M19.5 12l2.25-2.25M19.5 12l-2.25 2.25m-10.5-6L4.72 12H1.5v4.5h3.22L9 20.25V3.75L6.75 6z"></path></svg>`;

  muteBtns.forEach(btn => {
    if (!btn) return;
    if (currentVolume === 0) {
      btn.innerHTML = svgMuted;
      btn.title = "Unmute";
    } else {
      btn.innerHTML = svgLoud;
      btn.title = "Mute";
    }
  });
}

function ensureZoomPanelsOpen(iframeDoc) {
  // We do NOT click Zoom's toolbar buttons — that would make their panel
  // fly open and be visible on top of our UI.
  // Instead we directly set the panel elements to be rendered off-screen
  // so the DOM is populated for scraping without any visible overlay.
  try {
    const panelSelectors = [
      '.chat-container', '.chat-panel', '.chat-sidebar', '#chat-panel', '.wc-chat',
      '.participants-container', '.participants-list', '#participants-panel', '.wc-participants',
      '#wc-container-right', '.meeting-sidebar', '.wc-right-sidebar', '.right-sidebar'
    ];
    panelSelectors.forEach(sel => {
      const els = iframeDoc.querySelectorAll(sel);
      els.forEach(el => {
        el.style.setProperty('position', 'fixed', 'important');
        el.style.setProperty('top', '-9999px', 'important');
        el.style.setProperty('left', '-9999px', 'important');
        el.style.setProperty('opacity', '0', 'important');
        el.style.setProperty('pointer-events', 'none', 'important');
        el.style.setProperty('visibility', 'hidden', 'important');
        el.style.setProperty('width', '400px', 'important');
        el.style.setProperty('height', '600px', 'important');
        el.style.setProperty('overflow', 'auto', 'important');
      });
    });
  } catch (e) {
    // Ignore
  }
}

function scrapeZoomChat(iframeDoc) {
  const messages = [];
  try {
    const items = iframeDoc.querySelectorAll('.chat-message-item, .chat-item, li[class*="chat-item"], div[class*="chat-item"], .wc-chat-item, [class*="message-item"]');
    
    items.forEach(item => {
      if (item.querySelector('.chat-message-item, .chat-item')) return;
      
      const senderEl = item.querySelector('.chat-item__sender, .chat-message-item__sender-name, [class*="sender" i], [class*="name" i]');
      const textEl = item.querySelector('.chat-item__message, .chat-item__text, .chat-message-item__message-text, [class*="text" i], [class*="message" i]');
      const timeEl = item.querySelector('.chat-item__time, .chat-message-item__time, [class*="time" i]');
      
      let sender = senderEl ? senderEl.textContent.trim() : '';
      let text = textEl ? textEl.textContent.trim() : '';
      let time = timeEl ? timeEl.textContent.trim() : '';
      
      if (!text && !sender) {
        const rawText = item.textContent.trim();
        if (rawText) text = rawText;
      }
      
      if (sender) {
        sender = sender.replace(/:\s*$/, '').replace(/\s*to\s+everyone\s*/i, '');
      }
      
      if (text || sender) {
        messages.push({
          sender: sender || 'Participant',
          text: text || '',
          time: time || new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        });
      }
    });
  } catch (e) {
    // Ignore
  }
  return messages;
}

function scrapeZoomParticipants(iframeDoc) {
  const participants = [];
  try {
    const items = iframeDoc.querySelectorAll('.participants-item, .participant-item, li[class*="participant"], div[class*="participant"]');
    
    items.forEach(item => {
      if (item.querySelector('.participants-item, .participant-item')) return;
      
      const nameEl = item.querySelector('.participant-item__name, .participant-name, [class*="name" i], span');
      let name = nameEl ? nameEl.textContent.trim() : '';
      
      if (name) {
        let isHost = name.toLowerCase().includes('(host)') || name.toLowerCase().includes('(me)');
        let isCoHost = name.toLowerCase().includes('(co-host)');
        
        name = name.replace(/\s*\(host\)\s*/i, '')
                   .replace(/\s*\(co-host\)\s*/i, '')
                   .replace(/\s*\(me\)\s*/i, '')
                   .replace(/\s*\(host, me\)\s*/i, '');
        
        participants.push({
          name: name,
          isHost: isHost,
          isCoHost: isCoHost
        });
      }
    });
    
    if (participants.length === 0) {
      const nameSpans = iframeDoc.querySelectorAll('.participant-name, [class*="participant-name" i]');
      nameSpans.forEach(span => {
        let name = span.textContent.trim();
        if (name) {
          let isHost = name.toLowerCase().includes('(host)') || name.toLowerCase().includes('(me)');
          let isCoHost = name.toLowerCase().includes('(co-host)');
          name = name.replace(/\s*\(host\)\s*/i, '').replace(/\s*\(co-host\)\s*/i, '').replace(/\s*\(me\)\s*/i, '');
          participants.push({
            name: name,
            isHost: isHost,
            isCoHost: isCoHost
          });
        }
      });
    }
  } catch (e) {
    // Ignore
  }

  // Deduplicate
  const unique = [];
  const seen = new Set();
  participants.forEach(p => {
    if (!seen.has(p.name)) {
      seen.add(p.name);
      unique.push(p);
    }
  });
  return unique;
}

function renderCustomChat(messages) {
  const chatList = document.getElementById('custom-chat-list');
  if (!chatList) return;
  
  if (messages.length === 0) {
    chatList.innerHTML = `
      <div class="sidebar-empty-state" style="padding: 2rem 1rem; text-align: center; background: rgba(255,255,255,0.01); border: 1px dashed rgba(255,255,255,0.05); border-radius: 12px; font-size: 0.75rem; color: var(--text-muted);">
        No messages yet. Chat is synced live from Zoom.
      </div>
    `;
    return;
  }
  
  let html = '';
  messages.forEach(msg => {
    html += `
      <div class="custom-chat-msg">
        <div class="custom-chat-msg-header">
          <span class="custom-chat-msg-sender">${msg.sender}</span>
          <span class="custom-chat-msg-time">${msg.time}</span>
        </div>
        <div class="custom-chat-msg-text">${msg.text}</div>
      </div>
    `;
  });
  
  // Only update DOM if HTML is different to prevent layout flashing and scrolling issues
  if (chatList.innerHTML !== html) {
    chatList.innerHTML = html;
    chatList.scrollTop = chatList.scrollHeight;
  }
}

function renderCustomParticipants(participants) {
  const partList = document.getElementById('custom-participants-list');
  const countBadge = document.getElementById('custom-participant-count');
  if (!partList) return;
  
  if (countBadge) {
    countBadge.textContent = participants.length;
  }
  
  if (participants.length === 0) {
    partList.innerHTML = `
      <div class="sidebar-empty-state" style="padding: 2rem 1rem; text-align: center; background: rgba(255,255,255,0.01); border: 1px dashed rgba(255,255,255,0.05); border-radius: 12px; font-size: 0.75rem; color: var(--text-muted);">
        Scanning participant list...
      </div>
    `;
    return;
  }
  
  let html = '';
  participants.forEach(p => {
    const initials = p.name.substring(0, 2).toUpperCase();
    let badges = '';
    if (p.isHost) {
      badges += `<span class="custom-participant-badge custom-participant-badge-host">Host</span>`;
    } else if (p.isCoHost) {
      badges += `<span class="custom-participant-badge custom-participant-badge-cohost">Co-host</span>`;
    }
    
    html += `
      <div class="custom-participant-item">
        <div class="custom-participant-avatar">${initials}</div>
        <span class="custom-participant-name">${p.name}</span>
        <div class="custom-participant-badges">${badges}</div>
      </div>
    `;
  });
  
  if (partList.innerHTML !== html) {
    partList.innerHTML = html;
  }
}

function switchSidebarTab(tabName) {
  const tabs = ['timeline', 'chat', 'participants'];
  tabs.forEach(t => {
    const tabBtn = document.getElementById(`sidebar-tab-${t}`);
    const section = document.getElementById(`sidebar-section-${t}`);
    
    if (tabBtn && section) {
      if (t === tabName) {
        tabBtn.classList.add('active');
        section.classList.remove('hide');
      } else {
        tabBtn.classList.remove('active');
        section.classList.add('hide');
      }
    }
  });
}

function ensureZoomStyleOverrides(iframeDoc) {
  try {
    let style = iframeDoc.getElementById('nnl-zoom-style-overrides');
    if (!style) {
      style = iframeDoc.createElement('style');
      style.id = 'nnl-zoom-style-overrides';
      iframeDoc.head.appendChild(style);
    }
    
    // Ensure our custom style tag is always at the very bottom of <head> to take precedence
    if (iframeDoc.head.lastElementChild !== style) {
      iframeDoc.head.appendChild(style);
    }
    
    if (style.innerHTML !== zoomCssOverrides) {
      style.innerHTML = zoomCssOverrides;
      console.log('Classroom Monitor: Ensured style overrides are active in iframe.');
    }
  } catch (err) {
    console.error('Error applying style overrides inside iframe:', err);
  }
}
function findModalParent(el) {
  let parent = el.parentElement;
  for (let i = 0; i < 12 && parent; i++) {
    const className = (parent.className || '').toString().toLowerCase();
    const role = (parent.getAttribute('role') || '').toLowerCase();
    if (
      className.includes('modal') || 
      className.includes('dialog') || 
      className.includes('popup') || 
      className.includes('overlay') || 
      className.includes('message-box') || 
      className.includes('timeout') ||
      className.includes('notification')
    ) {
      return parent;
    }
    if (role === 'dialog' || role === 'alertdialog' || role === 'alert') {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}

function cleanZoomIframeDOM(iframeDoc) {
  try {
    // 1. Hide modal dialogs directly if they match warning/timeout keywords
    const alertTexts = [
      "apps that are accessing your meeting content",
      "apps that are accessing your",
      "click the mic and camera button to retry",
      "enable microphone and camera access",
      "don't hear anything? click anywhere",
      "don't hear anything",
      "failed to detect a microphone",
      "failed to detect a camera",
      "please grant permission",
      "access to microphone and camera",
      "allow zoom to use your microphone and camera",
      "joining meeting timeout",
      "browser restriction",
      "your network connection has timed out"
    ];

    // Find dialogs, modals, popovers, or classes containing modal/dialog
    const dialogs = iframeDoc.querySelectorAll('div[role="dialog"], div[role="alertdialog"], div[role="alert"], .zm-modal, .zm-dialog, .zm-popover, .zm-message-box, div[class*="modal" i], div[class*="dialog" i]');
    for (const diag of dialogs) {
      if (diag.id === 'zmmtg-root' || diag.tagName === 'BODY' || diag.tagName === 'HTML') continue;
      const diagText = diag.textContent.toLowerCase();
      const matches = alertTexts.some(kw => diagText.includes(kw));
      if (matches && diag.style.display !== 'none') {
        diag.style.setProperty('display', 'none', 'important');
        diag.style.setProperty('opacity', '0', 'important');
        diag.style.setProperty('pointer-events', 'none', 'important');
        diag.style.setProperty('visibility', 'hidden', 'important');
        diag.style.setProperty('height', '0', 'important');
        diag.style.setProperty('width', '0', 'important');
        diag.style.setProperty('overflow', 'hidden', 'important');
        console.log('Classroom Monitor: Programmatically hid warning dialog/container:', diagText.trim().substring(0, 50));
      }
    }

    // Leaf fallback for standard nodes
    const leafTexts = ["joining meeting timeout", "browser restriction", "network connection has timed out"];
    const allElems = iframeDoc.querySelectorAll('h1, h2, h3, h4, h5, p, span');
    for (const el of allElems) {
      if (el.children.length === 0) {
        const text = el.textContent.toLowerCase();
        if (leafTexts.some(kw => text.includes(kw))) {
          const container = findModalParent(el) || el;
          if (container && container.style.display !== 'none' && container.id !== 'zmmtg-root') {
            container.style.setProperty('display', 'none', 'important');
            container.style.setProperty('opacity', '0', 'important');
            container.style.setProperty('pointer-events', 'none', 'important');
            container.style.setProperty('visibility', 'hidden', 'important');
            container.style.setProperty('height', '0', 'important');
            container.style.setProperty('width', '0', 'important');
            container.style.setProperty('overflow', 'hidden', 'important');
            console.log('Classroom Monitor: Suppressed timeout label container:', el.textContent.trim().substring(0, 50));
          }
        }
      }
    }

    // 2. Directly click visible dismiss / "Got It" buttons inside notifications
    const dismissLabels = ['got it', 'ok', 'dismiss', 'close', 'cancel', 'skip', 'allow', 'learn more'];
    const allBtns = iframeDoc.querySelectorAll('button, a[role="button"], [class*="btn" i]');
    for (const btn of allBtns) {
      const txt = btn.textContent.trim().toLowerCase();
      if (dismissLabels.some(l => txt === l) && btn.offsetParent !== null) {
        const inTip = btn.closest('[class*="tip" i], [class*="notice" i], [class*="notification" i], [class*="permission" i], .zm-toast, .zm-modal, .zm-dialog, [role="alert"]');
        if (inTip) {
          btn.click();
          console.log('Classroom Monitor: Dismissed popup via button:', txt);
        }
      }
    }

    // 3. Hide alert/notification elements — but NEVER hide elements that contain
    //    audio join controls (those are handled by autoClickAudioJoin first).
    const audioKeywords = ['join audio by computer', 'join with computer audio', 'computer audio', 'phone call'];
    const popupSelectors = [
      'div[role="alert"]',
      'div[role="alertdialog"]',
      '.zm-toast',
      '.zm-notification',
      '.zm-popover',
      '.zm-tooltip',
      '.notification-meeting-item',
      '.mic-camera-notice',
      '.audio-tip',
      '.join-audio-tip',
      '[class*="notification" i]',
      '[class*="notice" i]',
      '[class*="tip" i]',
      '[class*="alert" i]',
      '[class*="popover" i]',
      '[class*="tooltip" i]',
    ];

    popupSelectors.forEach(sel => {
      const elems = iframeDoc.querySelectorAll(sel);
      elems.forEach(el => {
        if (el.id === 'zmmtg-root' || el.tagName === 'BODY' || el.tagName === 'HTML') return;
        // Skip elements that contain audio join controls — autoClickAudioJoin handles them
        const elText = el.textContent.toLowerCase();
        const hasAudioJoin = audioKeywords.some(kw => elText.includes(kw));
        if (hasAudioJoin) return;
        if (el.style.display !== 'none') {
          el.style.setProperty('display', 'none', 'important');
          el.style.setProperty('opacity', '0', 'important');
          el.style.setProperty('pointer-events', 'none', 'important');
          el.style.setProperty('visibility', 'hidden', 'important');
        }
      });
    });

    // 4. Hide chat preview popups by text content keywords (e.g. "To Everyone", "To Meeting Group")
    try {
      const chatPreviewKeywords = ["to meeting group", "to everyone", "to organizer", "to direct message", "to group"];
      const allDivs = iframeDoc.querySelectorAll('div, span, p');
      for (const el of allDivs) {
        if (el.children.length === 0) {
          const text = el.textContent.toLowerCase();
          const matches = chatPreviewKeywords.some(kw => text.includes(kw));
          if (matches) {
            const container = el.closest('[class*="preview" i]') ||
                              el.closest('[class*="toast" i]') ||
                              el.closest('[class*="popup" i]') ||
                              el.closest('[class*="bubble" i]') ||
                              el.closest('[class*="message" i]') ||
                              el.closest('div');
            if (container && container.style.display !== 'none' && container.id !== 'zmmtg-root' && container.tagName !== 'BODY') {
              container.style.setProperty('display', 'none', 'important');
              container.style.setProperty('opacity', '0', 'important');
              container.style.setProperty('pointer-events', 'none', 'important');
              container.style.setProperty('visibility', 'hidden', 'important');
              container.style.setProperty('height', '0', 'important');
              console.log('Classroom Monitor: Suppressed Zoom chat preview popup containing:', el.textContent.trim().substring(0, 50));
            }
          }
        }
      }
    } catch (e) {}

    // 5. Hide name tags and participant labels inside video elements in Big Screen Mode
    try {
      const isBigScreen = iframeDoc.body.classList.contains('big-screen-mode') || 
                          (window.parent && window.parent.document.getElementById('classroom-viewer') && 
                           window.parent.document.getElementById('classroom-viewer').classList.contains('big-screen-mode'));
      
      if (isBigScreen) {
        const nameSelectors = [
          '.name-tag', '.name-tag-container', '.video-avatar__name', '.video-avatar-name',
          '.video-profile__name', '.video-profile-name', '.video-view__name', '.avatar-name',
          '.userName', '.user-name', '.speaker-name', '.active-speaker-name', '.video-footer',
          '.video-view-name', '.video-title', '.video-common-title'
        ];
        nameSelectors.forEach(sel => {
          iframeDoc.querySelectorAll(sel).forEach(el => {
            if (el.style.display !== 'none') {
              el.style.setProperty('display', 'none', 'important');
              el.style.setProperty('opacity', '0', 'important');
              el.style.setProperty('visibility', 'hidden', 'important');
            }
          });
        });

        // Wildcard class name check for element names
        const allDivs = iframeDoc.querySelectorAll('div, span, p');
        for (const el of allDivs) {
          const className = el.className;
          if (typeof className === 'string' && (
            className.toLowerCase().includes('name-tag') ||
            className.toLowerCase().includes('avatar-name') ||
            className.toLowerCase().includes('video-name') ||
            className.toLowerCase().includes('speaker-name') ||
            className.toLowerCase().includes('video-footer') ||
            className.toLowerCase().includes('username')
          )) {
            if (el.style.display !== 'none') {
              el.style.setProperty('display', 'none', 'important');
              el.style.setProperty('opacity', '0', 'important');
              el.style.setProperty('visibility', 'hidden', 'important');
            }
          }
        }
      }
    } catch (e) {}

  } catch (err) {
    // Ignore iframe error
  }
}

// ─── Custom Zoom Chat Scraper and Panel Renderer ───────────────────────────
let scrapedMessages = [];

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function renderScrapedChats() {
  const container = document.getElementById('chat-messages-container');
  if (!container) return;
  
  if (scrapedMessages.length === 0) {
    container.innerHTML = `
      <div class="chat-empty-state">
        <p>No messages yet.</p>
        <p style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.25rem;">Chat messages from the Zoom live class will appear here.</p>
      </div>
    `;
    return;
  }
  
  container.innerHTML = scrapedMessages.map(msg => `
    <div class="chat-message-item">
      <span class="chat-message-sender">${escapeHtml(msg.sender)}</span>
      <span class="chat-message-text">${escapeHtml(msg.text)}</span>
      <span class="chat-message-time">${msg.time}</span>
    </div>
  `).join('');
  
  // Auto scroll to bottom
  container.scrollTop = container.scrollHeight;
}

function ensureZoomChatOpenInIframe(iframeDoc) {
  try {
    // Check if Zoom chat sidebar or container is already open in the DOM
    const chatPanel = iframeDoc.querySelector('.chat-container') ||
                      iframeDoc.querySelector('.chat-panel') ||
                      iframeDoc.querySelector('.chat-sidebar') ||
                      iframeDoc.querySelector('#chat-panel') ||
                      iframeDoc.querySelector('.wc-chat') ||
                      iframeDoc.querySelector('[class*="chat-panel" i]') ||
                      iframeDoc.querySelector('[class*="chat-container" i]');
    if (chatPanel) return; // Already open, no need to click
    
    // Find the Chat button in Zoom's footer or navigation to open it in background
    const chatBtn = iframeDoc.querySelector('button.footer-button-item__chat-btn') ||
                    iframeDoc.querySelector('button[aria-label*="chat" i]') ||
                    iframeDoc.querySelector('button[class*="chat-btn" i]') ||
                    Array.from(iframeDoc.querySelectorAll('button, [role="button"]')).find(btn => {
                      const txt = btn.textContent.trim().toLowerCase();
                      return txt.includes('chat') || (btn.getAttribute('aria-label') || '').toLowerCase().includes('chat');
                    });
    
    if (chatBtn) {
      chatBtn.click();
      console.log('Classroom Monitor: Clicked Zoom Chat button in background to enable message rendering.');
    }
  } catch (e) {
    console.warn('Failed to ensure Zoom chat is open:', e.message);
  }
}

function scrapeZoomChats(iframeDoc) {
  try {
    // Locate the chat container or messages list in Zoom iframe
    const chatList = iframeDoc.querySelector('.chat-list') ||
                     iframeDoc.querySelector('.wc-chat-list') ||
                     iframeDoc.querySelector('.chat-messages') ||
                     iframeDoc.querySelector('[class*="chat-list" i]') ||
                     iframeDoc.querySelector('[class*="message-list" i]') ||
                     iframeDoc.querySelector('.chat-container') ||
                     iframeDoc.querySelector('.wc-chat') ||
                     iframeDoc.querySelector('[class*="chat-panel" i]');
                     
    if (!chatList) return;
    
    // Find message elements
    const messageItems = Array.from(chatList.querySelectorAll(
      '.chat-message-item, .chat-item, .message-item, [class*="message-item" i], [class*="chat-item" i], li[class*="message" i], div[class*="message-wrap" i]'
    ));
    
    // Fallback: if no specific message class found, use all direct children of the list container
    const itemsToProcess = messageItems.length > 0 ? messageItems : Array.from(chatList.children);
    
    let newMessagesFound = false;
    let lastSender = '';
    
    itemsToProcess.forEach(item => {
      // Find sender name element
      const senderEl = item.querySelector('[class*="sender" i], [class*="name" i], [class*="username" i]');
      let sender = senderEl ? senderEl.textContent.trim() : '';
      
      // Find text elements
      const textEls = Array.from(item.querySelectorAll('[class*="text" i], [class*="content" i], [class*="message" i]'));
      // Filter out the sender element if it matches
      const validTextEls = textEls.filter(el => el !== senderEl && !el.contains(senderEl));
      
      if (sender) {
        // Strip out Zoom's "to Everyone" or "to Meeting Group" suffixes
        sender = sender.replace(/\s+to\s+.*$/i, '').trim();
        lastSender = sender;
      } else {
        sender = lastSender || 'System / Participant';
      }
      
      if (validTextEls.length > 0) {
        validTextEls.forEach(textEl => {
          const text = textEl.textContent.trim();
          if (text && text.length > 0 && text !== sender) {
            const isDuplicate = scrapedMessages.some(msg => msg.sender === sender && msg.text === text);
            if (!isDuplicate) {
              const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
              scrapedMessages.push({ sender, text, time });
              newMessagesFound = true;
            }
          }
        });
      } else {
        // Fallback: Parse whole text content if it matches name: message pattern
        const textContent = item.textContent.trim();
        if (textContent && textContent.length > 0) {
          if (textContent.includes(':')) {
            const parts = textContent.split(':');
            const possibleSender = parts[0].trim().replace(/\s+to\s+.*$/i, '');
            const possibleText = parts.slice(1).join(':').trim();
            if (possibleText.length > 0) {
              const isDuplicate = scrapedMessages.some(msg => msg.sender === possibleSender && msg.text === possibleText);
              if (!isDuplicate) {
                const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                scrapedMessages.push({ sender: possibleSender, text: possibleText, time });
                newMessagesFound = true;
              }
            }
          }
        }
      }
    });
    
    if (newMessagesFound) {
      renderScrapedChats();
    }
  } catch (e) {
    console.warn('Error scraping Zoom chats:', e.message);
  }
}



function startClassroomMonitorLoop() {
  stopClassroomMonitorLoop();
  
  classroomMonitorIntervalId = setInterval(() => {
    const iframe = document.getElementById('classroom-iframe');
    if (!iframe) return;

    try {
      const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
      if (!iframeDoc || iframe.src === 'about:blank' || iframe.src === '') return;

      // Install audio/video hooks inside the iframe
      injectAudioHooks(iframe);

      // ── STEP 1: Audio join MUST run first before any cleanup hides the dialog ──
      autoClickAudioJoin(iframeDoc);

      // ── STEP 2: Auto-fill name if pre-join screen is showing ──
      const nameInput = iframeDoc.querySelector('input[name="inputname"]') || 
                        iframeDoc.querySelector('#inputname');
      const joinBtn = iframeDoc.querySelector('button[type="submit"]') || 
                      iframeDoc.querySelector('.join-btn') ||
                      Array.from(iframeDoc.querySelectorAll('button')).find(btn => btn.textContent.toLowerCase().includes('join'));
      
      if (nameInput && nameInput.value !== (localStorage.getItem('nnl_phone') || 'Student')) {
        nameInput.value = localStorage.getItem('nnl_phone') || 'Student';
        nameInput.dispatchEvent(new Event('input', { bubbles: true }));
        nameInput.dispatchEvent(new Event('change', { bubbles: true }));
        if (joinBtn) joinBtn.click();
      }

      // ── STEP 3: Inject style overrides (keeps panels off-screen) ──
      ensureZoomStyleOverrides(iframeDoc);

      // Keep iframe body class in sync with parent big-screen-mode state
      const isBigScreen = classroomViewer ? classroomViewer.classList.contains('big-screen-mode') : false;
      if (iframeDoc.body) {
        const hasBigScreenClass = iframeDoc.body.classList.contains('big-screen-mode');
        if (hasBigScreenClass !== isBigScreen) {
          iframeDoc.body.classList.toggle('big-screen-mode', isBigScreen);
        }
      }

      // ── STEP 4: Clean popups/alerts — but NOT the audio join dialog ──
      cleanZoomIframeDOM(iframeDoc);

      // ── STEP 5: Apply volume ──
      applyVolumeToIframe();

      // ── STEP 6: Mouse detection for bar auto-hide ──
      if (iframeDoc && !iframeDoc._hasHoverDetection) {
        iframeDoc.addEventListener('mousemove', showBarsTemporarily);
        iframeDoc.addEventListener('mouseenter', showBarsTemporarily);
        iframeDoc._hasHoverDetection = true;
      }

      // ── STEP 7: Ensure Zoom Chat panel is open in background and scrape chats ──
      ensureZoomChatOpenInIframe(iframeDoc);
      scrapeZoomChats(iframeDoc);

    } catch (e) {
      // Ignore cross-origin error during redirect phases
    }
  }, 1000);
}

// ── Dedicated audio-join auto-clicker ──────────────────────────────────────
// Runs BEFORE any cleanup so the dialog is guaranteed to be in the DOM.
function autoClickAudioJoin(iframeDoc) {
  try {
    // Target: "Join Audio by Computer" button (most specific first)
    const audioJoinSelectors = [
      'button.join-audio-by-voip__join-btn',
      'button[class*="join-audio"][class*="voip"]',
      'button[class*="audio-option-btn"]',
    ];
    for (const sel of audioJoinSelectors) {
      const btn = iframeDoc.querySelector(sel);
      if (btn && btn.offsetParent !== null) {
        btn.click();
        console.log('[AudioJoin] Clicked via selector:', sel);
        return;
      }
    }

    // Broad text-based search — finds any visible button whose text matches
    const allBtns = Array.from(iframeDoc.querySelectorAll('button, [role="button"]'));
    for (const btn of allBtns) {
      if (btn.offsetParent === null) continue; // skip hidden buttons
      const txt = btn.textContent.trim().toLowerCase();
      if (
        txt === 'join audio by computer' ||
        txt === 'join with computer audio' ||
        txt === 'join audio' ||
        txt === 'computer audio'
      ) {
        btn.click();
        console.log('[AudioJoin] Clicked via text match:', btn.textContent.trim());
        return;
      }
    }

    // "Got It" / "OK" / "Dismiss" inside notification toasts (camera warning etc.)
    for (const btn of allBtns) {
      if (btn.offsetParent === null) continue;
      const txt = btn.textContent.trim().toLowerCase();
      const inNotification = btn.closest(
        '.zm-toast, .zm-notification, [class*="notification" i], [class*="notice" i], [class*="tip" i], [class*="alert" i], [role="alert"]'
      );
      if (inNotification && (txt === 'got it' || txt === 'ok' || txt === 'dismiss' || txt === 'close' || txt === 'x')) {
        btn.click();
        console.log('[AudioJoin] Dismissed notification via:', txt);
      }
    }
  } catch (e) { /* ignore */ }
}



function stopClassroomMonitorLoop() {
  if (classroomMonitorIntervalId) {
    clearInterval(classroomMonitorIntervalId);
    classroomMonitorIntervalId = null;
  }
}

// One-shot helper to immediately scrape + render chat and participants
// Used when switching tabs so data shows right away without waiting for the interval
function syncClassroomData() {
  // Empty - panels removed
}

function onIframeLoad() {
  try {
    const iframeDoc = classroomIframe.contentDocument || classroomIframe.contentWindow.document;
    if (!iframeDoc || classroomIframe.src === 'about:blank' || classroomIframe.src === '') return;
    
    // Inject and enforce style overrides
    ensureZoomStyleOverrides(iframeDoc);
    
    // Start classroom monitor loop
    startClassroomMonitorLoop();

  } catch (e) {
    console.error('Failed to access iframe document on load:', e);
  }
}

// Completely destroy and recreate the iframe to purge all running script loops, websockets, and cached session storage
function recreateClassroomIframe() {
  const oldIframe = document.getElementById('classroom-iframe');
  if (!oldIframe) return;

  console.log('Purging Zoom environment: Re-creating classroom iframe DOM element...');
  const parent = oldIframe.parentNode;
  const newIframe = document.createElement('iframe');
  newIframe.id = 'classroom-iframe';
  newIframe.className = oldIframe.className;
  newIframe.style.cssText = oldIframe.style.cssText;
  newIframe.setAttribute('allow', oldIframe.getAttribute('allow'));
  newIframe.src = 'about:blank';
  
  parent.replaceChild(newIframe, oldIframe);
  classroomIframe = newIframe; // Update global reference
  classroomIframe.addEventListener('load', onIframeLoad);
}

// Bind load listener to initial iframe
classroomIframe.addEventListener('load', onIframeLoad);

// Request deduplication lock
let activeDashboardFetchPromise = null;
let lastRenderedDashboardSig = '';

// Fetch and render classes
async function loadDashboard(isSilent = false, isManualRefresh = false) {
  const animStart = Date.now();
  if (!isSilent) {
    clearAlert();
  }

  const token = getRealAccessToken() || localStorage.getItem('nnl_access_token');
  const isGuest = !token || localStorage.getItem('nnl_guest_mode') === 'true' || token === 'GUEST_OPEN_ACCESS';
  if (!token) return;

  if (isGuest) {
    classesData = [];
    classesFetched = true;
    updateHeroGreeting();
    renderContinueWatchingSection();
    renderBatchSelector();
    if (activeTab === 'live') {
      const datePickerWrap = document.getElementById('apk-date-picker-wrap');
      if (datePickerWrap) {
        datePickerWrap.classList.remove('hide');
        datePickerWrap.style.display = 'flex';
      }
      renderHomeDateCalendar([], false);
    } else {
      renderClasses([]);
    }
    if (dashboardLoader) dashboardLoader.classList.add('hide');
    if (refetchBtn) {
      refetchBtn.classList.remove('spinning');
      refetchBtn.disabled = false;
    }
    checkPreloaderCompletion();
    return;
  }

  // Auto-sync batches & test series in background
  fetchAndSyncUserBatches();

  if (activeTab === 'subjects' || activeTab === 'notes') {
    renderSubjectLibrary(isSilent);
    if (refetchBtn) {
      setTimeout(() => {
        refetchBtn.classList.remove('spinning');
        refetchBtn.disabled = false;
      }, 400);
    }
    return;
  }

  if (activeTab === 'tests') {
    renderPracticeTestsHub(isSilent);
    if (refetchBtn) {
      setTimeout(() => {
        refetchBtn.classList.remove('spinning');
        refetchBtn.disabled = false;
      }, 400);
    }
    return;
  }

  if (activeTab === 'recordings') {
    renderVideoLibrary(isSilent);
    if (refetchBtn) {
      setTimeout(() => {
        refetchBtn.classList.remove('spinning');
        refetchBtn.disabled = false;
      }, 400);
    }
    return;
  }

  // 1. Try to load from batch-scoped local storage cache instantly (Stale-While-Revalidate)
  const activeBatchIdForCache = getApiBatchId(activeBatch);
  const cacheKey = `nnl_cache_live_classes_v2_${activeTab}_${activeBatchIdForCache}`;
  const fallbackCacheKey = `nnl_fallback_classes_v2_${activeBatchIdForCache}`;
  let cachedDataStr = localStorage.getItem(cacheKey);
  if (!cachedDataStr && activeTab === 'live') {
    cachedDataStr = localStorage.getItem(fallbackCacheKey) || localStorage.getItem(`nnl_cache_live_classes_v2_live_${activeBatchIdForCache}`) || localStorage.getItem(`nnl_cache_live_classes_v2_upcoming_${activeBatchIdForCache}`);
  }

  // For the Live/Home tab: Immediately render the Resume Lecture card and Date Calendar
  // Never hide dates or resume lecture while classes are being loaded!
  if (activeTab === 'live') {
    updateHeroGreeting();
    renderContinueWatchingSection();

    const datePickerWrap = document.getElementById('apk-date-picker-wrap');
    if (datePickerWrap) {
      datePickerWrap.classList.remove('hide');
      datePickerWrap.style.display = 'flex';
    }

    // If classes were already loaded in this session, render them immediately.
    // Otherwise, render dates bar right now with preloaded schedule so the student never waits on an endless loader!
    if (classesFetched && classesData && classesData.length > 0) {
      const poolForLive = getPoolForLive(classesData);
      renderHomeDateCalendar(poolForLive, false);
    } else {
      const initialPool = getPoolForLive(classesData || []);
      renderHomeDateCalendar(initialPool, !classesFetched);
    }
  }

  let hasCache = false;
  if (cachedDataStr && !classesFetched) {
    try {
      const cachedData = JSON.parse(cachedDataStr);
      if (Array.isArray(cachedData) && cachedData.length > 0) {
        classesData = cachedData;
        renderBatchSelector();
        if (activeTab === 'live') {
          const poolForLive = getPoolForLive(classesData);
          renderHomeDateCalendar(poolForLive, false);
        } else {
          renderClasses(classesData);
        }
        hasCache = true;
        classesFetched = false; // Allow network to refresh with fresh schedule
      }
    } catch (e) {
      console.warn('Failed to parse cached classes:', e);
    }
  }

  // Show single short simple loading indicator inside class list if no cards rendered yet
  if (!hasCache && (!classesData || classesData.length === 0)) {
    if (activeTab === 'live') {
      renderHomeDateCalendar([], true);
    } else {
      classListContainer.innerHTML = `
        <div class="classes-loading-placeholder" style="display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2.5rem 1rem;gap:8px;color:var(--text-secondary);width:100%;text-align:center;">
          <div class="spinner" style="width:30px;height:30px;border-width:2.8px;border-color:rgba(142,116,229,0.25);border-top-color:#8E74E5;"></div>
        </div>
      `;
      if (dashboardLoader) dashboardLoader.classList.remove('hide');
    }
  }

  if (isManualRefresh && refetchBtn) {
    refetchBtn.classList.add('spinning');
    refetchBtn.disabled = true;
  }

  // Prevent duplicate concurrent in-flight fetches
  if (activeDashboardFetchPromise && !isManualRefresh) {
    try {
      await activeDashboardFetchPromise;
    } catch (e) {}
    return;
  }

  const extractClassesArray = (rawData) => {
    if (!rawData) return [];
    const flattened = [];
    const seenIds = new Set();

    const pushClassItem = (cls, groupStatus, groupYear) => {
      if (!cls || typeof cls !== 'object') return;
      const obj = cls.liveClass && typeof cls.liveClass === 'object' ? { ...cls.liveClass, ...cls } : cls;
      const itemStatus = obj.status || groupStatus;
      const itemYear = obj.year || groupYear;
      const normalizedStart = obj.start || obj.startTime || obj.start_time || obj.starts_at || obj.schedule_start_time || obj.scheduled_at || (obj.date && (obj.time || obj.start_time) ? `${obj.date}T${obj.time || obj.start_time}` : obj.date) || '';
      const normalizedEnd = obj.end || obj.endTime || obj.end_time || obj.ends_at || obj.schedule_end_time || obj.scheduled_end || '';
      const key = obj.id ? `id_${obj.id}` : `t_${(obj.title || obj.topic || '').trim()}_${normalizedStart}`;
      if (seenIds.has(key)) return;
      seenIds.add(key);
      flattened.push({
        ...obj,
        ...(normalizedStart ? { start: normalizedStart } : {}),
        ...(normalizedEnd ? { end: normalizedEnd } : {}),
        ...(itemStatus ? { status: itemStatus } : {}),
        ...(itemYear ? { year: itemYear } : {})
      });
    };

    const collectList = (arr, groupStatus = '') => {
      if (!Array.isArray(arr)) return;
      for (const item of arr) {
        if (!item || typeof item !== 'object') continue;
        if (Array.isArray(item.classes)) {
          const st = item.status || groupStatus;
          for (const cls of item.classes) pushClassItem(cls, st, item.year);
        } else {
          pushClassItem(item, groupStatus);
        }
      }
    };

    if (Array.isArray(rawData)) {
      collectList(rawData);
      return flattened;
    }

    const roots = [rawData, rawData.data].filter((x) => x && typeof x === 'object');
    for (const root of roots) {
      if (Array.isArray(root)) {
        collectList(root);
        continue;
      }
      collectList(root.live, 'live');
      collectList(root.live_classes, 'live');
      collectList(root.today, 'live');
      collectList(root.today_classes, 'live');
      collectList(root.upcoming, 'upcoming');
      collectList(root.upcoming_classes, 'upcoming');
      collectList(root.past, 'past');
      collectList(root.past_classes, 'past');
      collectList(root.classes);
      collectList(root.results);
      if (Array.isArray(root.data)) collectList(root.data);
    }
    return flattened;
  };

  const fetchClassesEndpoint = async (endpointUrl, activeTk, timeoutMs = 15000) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(endpointUrl, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          'Authorization': `Bearer ${activeTk}`,
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache, no-store'
        },
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeoutId);
    }
  };

  activeDashboardFetchPromise = (async () => {
    try {
      const currentBatchId = getApiBatchId(activeBatch);
      const batchSet = new Set([currentBatchId]);

      let activeToken = token;
      const mergedClasses = [];
      const mergedMap = new Map();
      let loadedAny = false;
      let sawAuthFailure = false;

      const addExtracted = (arr, sourceBatchId = null) => {
        for (const c of arr) {
          if (sourceBatchId !== null && c && !c.batch && !c.batch_id) {
            c._sourceBatchId = Number(sourceBatchId);
          }
          const k = c.id ? `id_${c.id}` : `t_${(c.title || c.topic || '').trim()}_${c.start || ''}`;
          const prev = mergedMap.get(k);
          if (!prev) {
            mergedMap.set(k, c);
            mergedClasses.push(c);
          } else if (!prev.batch && !prev.batch_id && (c.batch || c.batch_id || c._sourceBatchId)) {
            if (c.batch) prev.batch = c.batch;
            if (c.batch_id) prev.batch_id = c.batch_id;
            if (c._sourceBatchId) prev._sourceBatchId = c._sourceBatchId;
          }
        }
      };

      const tryUrl = async (url, { checkLastPage = false, sourceBatchId = null } = {}) => {
        let response = await fetchClassesEndpoint(url, activeToken, 15000);
        if (await shouldRefreshForResponse(response)) {
          const refreshed = await refreshAccessToken();
          if (refreshed) {
            activeToken = getRealAccessToken() || localStorage.getItem('nnl_access_token') || activeToken;
            response = await fetchClassesEndpoint(url, activeToken, 15000);
          } else {
            sawAuthFailure = true;
            return null;
          }
        }
        if (response && response.ok) {
          const json = await response.json().catch(() => null);
          if (json) {
            loadedAny = true;
            addExtracted(extractClassesArray(json), sourceBatchId);
            if (checkLastPage && json.max_pages && Number(json.max_pages) > 1) {
              const sep = url.includes('?') ? '&' : '?';
              const lastRes = await fetchClassesEndpoint(`${url}${sep}page=${json.max_pages}`, activeToken, 12000).catch(() => null);
              if (lastRes && lastRes.ok) {
                const lastJson = await lastRes.json().catch(() => null);
                if (lastJson) addExtracted(extractClassesArray(lastJson), sourceBatchId);
              }
            }
            return json;
          }
        }
        return null;
      };

      if (activeTab === 'recordings') {
        const recUrls = [
          `${API_BASE}/cms/v2/live_classes_recordings/?batch=${currentBatchId}`,
          `${API_BASE}/cms/v2/live_classes_recordings/`
        ];
        await Promise.allSettled(recUrls.map((u) => tryUrl(u)));
      } else {
        // Only include active/purchased batches matching the currently selected batch filter
        try {
          const bRes = await fetchClassesEndpoint(`${API_BASE}/cms/batches/`, activeToken, 10000);
          if (bRes && bRes.ok) {
            loadedAny = true;
            const bJson = await bRes.json().catch(() => null);
            const bList = bJson?.data || bJson?.results || (Array.isArray(bJson) ? bJson : []);
            if (Array.isArray(bList)) {
              for (const b of bList) {
                if (b && b.id && (b.is_purchased || b.is_active)) {
                  if (doesClassMatchBatch({ batch: b }, activeBatch) && batchSet.size < 4) {
                    batchSet.add(Number(b.id));
                  }
                }
              }
            }
          } else if (await shouldRefreshForResponse(bRes)) {
            const refreshed = await refreshAccessToken();
            if (refreshed) {
              activeToken = getRealAccessToken() || localStorage.getItem('nnl_access_token') || activeToken;
            } else {
              sawAuthFailure = true;
            }
          }
        } catch {}

        const candidateReqs = [];
        for (const bid of batchSet) {
          candidateReqs.push({ url: `${API_BASE}/cms/v2/live_classes/live_upcoming_past_classes/?batch=${bid}`, sourceBatchId: bid });
          candidateReqs.push({ url: `${API_BASE}/cms/v2/live_classes/upcoming_classes/?batch=${bid}`, sourceBatchId: bid });
        }
        candidateReqs.push({ url: `${API_BASE}/cms/v2/live_classes/?batch=${currentBatchId}&page_size=200`, sourceBatchId: currentBatchId, checkLastPage: true });

        await Promise.allSettled(
          candidateReqs.map((req) => tryUrl(req.url, { checkLastPage: Boolean(req.checkLastPage), sourceBatchId: req.sourceBatchId }))
        );
      }

      if (!loadedAny && sawAuthFailure) {
        window.__nnlDashboardAuthExpired = true;
        clearAlert();
        if (activeTab === 'live') {
          renderHomeDateCalendar(getPoolForLive(classesData), false);
        }
        return;
      }

      if (!loadedAny) {
        throw new Error('Failed to load classes from server.');
      }

      window.__nnlDashboardAuthExpired = false;
      const freshClasses = mergedClasses;

      if (freshClasses.length > 0 || !Array.isArray(classesData) || classesData.length === 0) {
        classesData = freshClasses;
        // Save to batch-scoped persistent cache so future logins load in 0ms without cross-batch mixing!
        try {
          localStorage.setItem(cacheKey, JSON.stringify(freshClasses));
          localStorage.setItem(fallbackCacheKey, JSON.stringify(freshClasses));
        } catch (e) {}
      }

      const nextSig = `${activeBatch}|${activeTab}|${JSON.stringify(classesData)}`;

      if (activeTab === 'subjects' || activeTab === 'notes' || activeTab === 'tests') {
        return;
      }

      if (isManualRefresh || !isSilent || !classesFetched || nextSig !== lastRenderedDashboardSig) {
        lastRenderedDashboardSig = nextSig;
        renderBatchSelector();
        renderClasses(classesData);
      }
      clearAlert();

    } catch (error) {
      console.error('Error fetching classes:', error);
      if (activeTab === 'live') {
        const poolForLive = getPoolForLive(classesData);
        renderHomeDateCalendar(poolForLive, false);
      } else if (!hasCache && activeTab !== 'subjects' && activeTab !== 'notes' && activeTab !== 'tests') {
        classesData = [];
        renderBatchSelector();
        renderClasses(classesData);
      }
      clearAlert();
    } finally {
      classesFetched = true;
      if (dashboardLoader) dashboardLoader.classList.add('hide');
      if (refetchBtn) {
        refetchBtn.classList.remove('spinning');
        refetchBtn.disabled = false;
      }
      checkPreloaderCompletion();
      activeDashboardFetchPromise = null;
    }
  })();

  await activeDashboardFetchPromise;
}

function getSimplifiedBatchTitle(title) {
  if (!title) return 'Red Sapphire (Hinglish)';
  const tUpper = title.toUpperCase();
  if (tUpper.includes('BLUE')) return 'Blue Sapphire (Hinglish)';
  if (tUpper.includes('FAST')) return 'Fast Track';
  if (tUpper.includes('ENGLISH') || tUpper.includes('(ENG)')) {
    return 'Red Sapphire (English)';
  }
  return 'Red Sapphire (Hinglish)';
}

function doesClassMatchBatch(c, activeBatch) {
  const targetUpper = (activeBatch || '').toUpperCase();
  const isBlueTarget = targetUpper.includes('BLUE');
  const isFastTarget = targetUpper.includes('FAST');
  const isEnglishTarget = targetUpper.includes('ENGLISH');
  const rawBatchTitle = (c.batch?.title || c.batch_title || c.liveClass?.batch?.title || '').toUpperCase();
  const classTitle = ((c.title || c.topic || '').toString()).toUpperCase();
  const subjectTitle = (c.subject?.title || c.subject_name || c.subject || '').toString().toUpperCase();
  const batchId = (typeof c.batch === 'number' ? c.batch : c.batch?.id) || c.batch_id || c.liveClass?.batch?.id || c.liveClass?.batch || c._sourceBatchId;
  const subjectId = (typeof c.subject === 'number' ? c.subject : c.subject?.id) || c.liveClass?.subject?.id;

  const targetBatchId = getApiBatchId(activeBatch);
  if (Array.isArray(c.batches) && c.batches.length > 0) {
    const batchIds = c.batches.map((b) => Number(typeof b === 'number' ? b : b?.id)).filter(Boolean);
    if (batchIds.includes(targetBatchId)) return true;
    if (batchIds.length > 0) return false;
  }
  if (batchId) {
    return Number(batchId) === targetBatchId;
  }

  // Exclude legacy static Mains records when not active today/live
  const now = new Date();
  const startDt = parseApiDate(c.start || c.startTime || '');
  const endDt = c.end || c.endTime ? parseApiDate(c.end || c.endTime) : null;
  const isLiveOrFuture = (!isNaN(startDt.getTime()) && startDt.toDateString() === now.toDateString()) ||
    (!isNaN(endDt?.getTime() || NaN) && now <= endDt) ||
    String(c.status || '').toLowerCase() === 'live' ||
    String(c.status || '').toLowerCase() === 'upcoming';

  if (
    !isLiveOrFuture &&
    (
      rawBatchTitle.includes('MAINS') ||
      classTitle.includes('MAINS') ||
      subjectTitle.includes('MAINS') ||
      Number(subjectId) === 729
    )
  ) {
    return false;
  }

  if (isBlueTarget) {
    if (rawBatchTitle) return rawBatchTitle.includes('BLUE');
    return classTitle.includes('BLUE');
  }
  if (isFastTarget) {
    if (rawBatchTitle) return rawBatchTitle.includes('FAST');
    return classTitle.includes('FAST');
  }

  // Red Sapphire (Hinglish or English): exclude unrelated batch names when batchTitle is present
  if (rawBatchTitle) {
    if (rawBatchTitle.includes('BLUE') || rawBatchTitle.includes('FAST') || rawBatchTitle.includes('BRAHMASTRA') || rawBatchTitle.includes('PEARL')) {
      return false;
    }
    const isClassEnglish = rawBatchTitle.includes('ENGLISH') || rawBatchTitle.includes('(ENG)') || classTitle.includes('ENGLISH') || classTitle.includes('(ENG)');
    return isEnglishTarget ? isClassEnglish : !isClassEnglish;
  }

  const lang = (c.language || c.lang || '').toUpperCase();
  if (lang) {
    if (isEnglishTarget) return lang.includes('ENG');
    return lang.includes('HING') || lang.includes('HIN');
  }

  const isClassEnglish = classTitle.includes('ENGLISH') || classTitle.includes('(ENG)');
  return isEnglishTarget ? isClassEnglish : !isClassEnglish;
}

function getPoolForLive(classes) {
  const cleanClasses = [];
  if (classes && classes.length > 0) {
    classes.forEach(item => {
      if (item.classes && Array.isArray(item.classes)) {
        cleanClasses.push(...item.classes);
      } else if (item.liveClass) {
        cleanClasses.push(item.liveClass);
      } else {
        cleanClasses.push(item);
      }
    });
  }

  // Deduplicate by ID and (normalized title + start date)
  const seenKeys = new Set();
  const dedupedClasses = [];
  for (const c of cleanClasses) {
    if (!c) continue;
    if (!c.start) {
      c.start = c.startTime || c.start_time || c.starts_at || c.schedule_start_time || c.scheduled_at || (c.date && c.time ? `${c.date}T${c.time}` : c.date) || '';
    }
    if (!c.end) {
      c.end = c.endTime || c.end_time || c.ends_at || c.schedule_end_time || c.scheduled_end || '';
    }
    const startStr = c.start || '';
    const titleStr = (c.title || c.topic || '').trim().toLowerCase();
    const idKey = c.id ? `id_${c.id}` : `t_${titleStr}_${startStr}`;
    const altKey = `t_${titleStr}_${startStr}`;
    if (!seenKeys.has(idKey) && !seenKeys.has(altKey)) {
      seenKeys.add(idKey);
      seenKeys.add(altKey);
      dedupedClasses.push(c);
    }
  }

  // Merge batch timetable classes from RED_SAPPHIRE_DATA only when viewing Red Sapphire batches
  const isRedBatch = !activeBatch || activeBatch.toUpperCase().includes('RED');
  if (RED_SAPPHIRE_DATA && isRedBatch) {
    const isEng = Boolean(activeBatch && activeBatch.toLowerCase().includes('english'));
    const timetable = isEng ? RED_SAPPHIRE_DATA.englishSchedule : RED_SAPPHIRE_DATA.hinglishSchedule;
    const rsBatchId = isEng ? 104 : 103;
    if (timetable && timetable.length > 0) {
      for (const item of timetable) {
        const titleStr = (item.title || '').trim().toLowerCase();
        const startStr = item.start || '';
        const idKey = item.id ? `id_${item.id}` : `t_${titleStr}_${startStr}`;
        const altKey = `t_${titleStr}_${startStr}`;
        if (!seenKeys.has(idKey) && !seenKeys.has(altKey)) {
          seenKeys.add(idKey);
          seenKeys.add(altKey);
          dedupedClasses.push({
            id: item.id || `rs-${item.title}-${startStr}`,
            title: item.title,
            instructor: item.faculty || item.instructor || 'NNL Faculty',
            start: item.start,
            end: item.end,
            batch: rsBatchId,
            meetingId: item.meetingId || '814 2901 8820',
            passcode: item.passcode || '992026',
            vdoCipherId: item.vdoCipherId || '',
            subject: item.subject || 'Red Sapphire Batch'
          });
        }
      }
    }
  }

  const poolForLive = dedupedClasses.filter(c => doesClassMatchBatch(c, activeBatch));
  return poolForLive;
}

// Horizontal Date Selector for Lectures on Home Screen (Image 2 style)
function renderHomeDateCalendar(poolClasses, isLoading = false) {
  const pickerBar = document.getElementById('apk-date-picker-bar');
  const statusBar = document.getElementById('apk-date-status-bar');
  const dateLabel = document.getElementById('apk-selected-date-label');
  const dateCount = document.getElementById('apk-selected-date-count');
  const emptyState = document.getElementById('apk-date-empty-state');
  if (!pickerBar) return;

  pickerBar.innerHTML = '';

  const now = new Date();
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // Rolling 17-day window: past 8 days, today, next 8 days
  const dates = [];
  for (let i = -8; i <= 8; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    dates.push(d);
  }

  function getClassesForDate(targetDate) {
    if (!poolClasses || !poolClasses.length) return [];
    const targetStr = targetDate.toDateString();
    let matches = poolClasses.filter(c => {
      try {
        const start = parseApiDate(c.start || c.startTime || '');
        return !isNaN(start.getTime()) && start.toDateString() === targetStr;
      } catch (e) {
        return false;
      }
    });

    return matches.sort((a, b) => {
      const aT = parseApiDate(a.start || a.startTime || '').getTime();
      const bT = parseApiDate(b.start || b.startTime || '').getTime();
      return aT - bT;
    });
  }

  function selectDate(targetDate, targetPill) {
    const dateStr = targetDate.toDateString();
    window.__nnlSelectedDateStr = dateStr;
    try {
      localStorage.setItem('nnl_selected_date_str', dateStr);
    } catch (_) {}

    pickerBar.querySelectorAll('.apk-date-pill').forEach(p => p.classList.remove('active'));
    if (targetPill) targetPill.classList.add('active');

    const dayClasses = getClassesForDate(targetDate);
    const isToday = targetDate.toDateString() === now.toDateString();
    const fullHeading = isToday ? "Today's Lectures" : `${dayNames[targetDate.getDay()]}, ${targetDate.getDate()} ${monthNames[targetDate.getMonth()]}`;

    if (statusBar && dateLabel) {
      statusBar.classList.remove('hide');
      dateLabel.textContent = fullHeading;
      if (dateCount) dateCount.remove(); // User request: remove "0 lectures" count
    }

    classListContainer.innerHTML = '';

    // Cache-First: If classes are already known or cached for this date, render instantly (0ms) without showing spinner!
    if (dayClasses.length > 0) {
      if (emptyState) {
        emptyState.classList.add('hide');
        emptyState.classList.remove('apk-guest-compact');
      }
      classListContainer.classList.remove('hide');
      classListContainer.style.display = '';

      // Sort dayClasses: Live classes first, then upcoming, then completed
      const sortedDayClasses = [...dayClasses].sort((a, b) => {
        const startA = parseApiDate(a.start || a.startTime || '');
        const endA = a.end || a.endTime ? parseApiDate(a.end || a.endTime) : new Date(startA.getTime() + 2 * 3600000);
        const isLiveA = now >= startA && now <= endA;
        const startB = parseApiDate(b.start || b.startTime || '');
        const endB = b.end || b.endTime ? parseApiDate(b.end || b.endTime) : new Date(startB.getTime() + 2 * 3600000);
        const isLiveB = now >= startB && now <= endB;
        if (isLiveA && !isLiveB) return -1;
        if (!isLiveA && isLiveB) return 1;
        return startA.getTime() - startB.getTime();
      });

      sortedDayClasses.forEach(c => {
        const start = parseApiDate(c.start || c.startTime || '');
        const end = c.end || c.endTime ? parseApiDate(c.end || c.endTime) : new Date(start.getTime() + 2 * 3600000);
        const isLiveNow = now >= start && now <= end;
        const isStartingSoon = start > now && (start - now) <= 30 * 60 * 1000;
        const hasEnded = now > end;
        c._hasEndedToday = hasEnded;
        classListContainer.appendChild(createClassCard(c, isLiveNow, isStartingSoon));
      });
      return;
    }

    // Only show centered loading spinner if network fetch is in-flight and no classes exist
    if (isLoading && (!poolClasses || poolClasses.length === 0)) {
      if (emptyState) emptyState.classList.add('hide');
      classListContainer.classList.remove('hide');
      classListContainer.style.display = 'flex';
      classListContainer.style.justifyContent = 'center';
      classListContainer.style.alignItems = 'center';
      classListContainer.style.width = '100%';
      classListContainer.innerHTML = `
        <div class="classes-loading-placeholder" style="display:flex;flex-direction:column;align-items:center;justify-content:center;padding:2.5rem 1rem;gap:8px;color:var(--text-secondary);width:100%;text-align:center;margin:0 auto;grid-column:1/-1;">
          <div class="spinner" style="width:30px;height:30px;border-width:2.8px;border-color:rgba(142,116,229,0.25);border-top-color:#8E74E5;"></div>
        </div>
      `;
      return;
    }

    if (dayClasses.length > 0) {
      if (emptyState) {
        emptyState.classList.add('hide');
        emptyState.classList.remove('apk-guest-compact');
      }
      classListContainer.classList.remove('hide');
      classListContainer.style.display = '';

      // Sort dayClasses: Live classes first, then upcoming, then completed
      const sortedDayClasses = [...dayClasses].sort((a, b) => {
        const startA = parseApiDate(a.start || a.startTime || '');
        const endA = a.end || a.endTime ? parseApiDate(a.end || a.endTime) : new Date(startA.getTime() + 2 * 3600000);
        const isLiveA = now >= startA && now <= endA;
        const startB = parseApiDate(b.start || b.startTime || '');
        const endB = b.end || b.endTime ? parseApiDate(b.end || b.endTime) : new Date(startB.getTime() + 2 * 3600000);
        const isLiveB = now >= startB && now <= endB;
        if (isLiveA && !isLiveB) return -1;
        if (!isLiveA && isLiveB) return 1;
        return startA.getTime() - startB.getTime();
      });

      sortedDayClasses.forEach(c => {
        const start = parseApiDate(c.start || c.startTime || '');
        const end = c.end || c.endTime ? parseApiDate(c.end || c.endTime) : new Date(start.getTime() + 2 * 3600000);
        const isLiveNow = now >= start && now <= end;
        const isStartingSoon = start > now && (start - now) <= 30 * 60 * 1000;
        const hasEnded = now > end;
        c._hasEndedToday = hasEnded;
        classListContainer.appendChild(createClassCard(c, isLiveNow, isStartingSoon));
      });
    } else {
      classListContainer.classList.add('hide');
      if (emptyState) {
        emptyState.classList.remove('hide');
        const isGuestViewer = !getRealAccessToken();
        const isAuthExpired = Boolean(window.__nnlDashboardAuthExpired);
        const needsSignIn = isGuestViewer || isAuthExpired;
        emptyState.classList.toggle('apk-guest-compact', needsSignIn);
        const emptyTitle = emptyState.querySelector('.apk-empty-title');
        if (emptyTitle) {
          emptyTitle.textContent = isAuthExpired
            ? 'Session expired — sign in again for live classes'
            : (isGuestViewer
              ? 'Sign in with mobile number for live classes'
              : (isToday ? 'No classes scheduled for today' : `No lectures scheduled on ${dayNames[targetDate.getDay()]}, ${targetDate.getDate()} ${monthNames[targetDate.getMonth()]}`));
        }
        let guestBtn = emptyState.querySelector('.apk-guest-login-btn');
        if (needsSignIn) {
          if (!guestBtn) {
            guestBtn = document.createElement('button');
            guestBtn.type = 'button';
            guestBtn.className = 'btn btn-primary apk-guest-login-btn';
            guestBtn.textContent = 'Sign In';
            guestBtn.addEventListener('click', () => {
              if (typeof window.__nnlGoToMobileLogin === 'function') {
                window.__nnlGoToMobileLogin();
              } else {
                handleLogout();
              }
            });
            emptyState.appendChild(guestBtn);
          } else {
            guestBtn.textContent = 'Sign In';
          }
          guestBtn.style.display = 'inline-flex';
        } else if (guestBtn) {
          guestBtn.remove();
        }
      }
    }
  }

  let initialActiveTarget = null;
  let todayTarget = null;
  // Opening the app must strictly default to today's date
  const activeDateStr = window.__nnlSelectedDateStr || now.toDateString();

  dates.forEach(d => {
    const isToday = d.toDateString() === now.toDateString();
    const isSelected = d.toDateString() === activeDateStr;
    const dayClasses = getClassesForDate(d);
    const hasLecture = dayClasses.length > 0;

    const pill = document.createElement('div');
    pill.className = `apk-date-pill ${isSelected ? 'active' : ''} ${hasLecture ? 'has-lecture' : ''} ${isToday ? 'is-today' : ''}`;
    pill.innerHTML = `
      <span class="apk-date-pill-dot"></span>
      <span class="apk-date-pill-day">${dayNames[d.getDay()]}</span>
      <span class="apk-date-pill-num">${d.getDate()}</span>
    `;

    pill.addEventListener('click', (e) => {
      e.stopPropagation();
      selectDate(d, pill);
      pill.scrollIntoView({ inline: 'center', behavior: 'smooth' });
    });

    if (isSelected) initialActiveTarget = { date: d, pill };
    if (isToday) todayTarget = { date: d, pill };
    pickerBar.appendChild(pill);
  });

  const chosenTarget = initialActiveTarget || todayTarget;
  if (chosenTarget) {
    selectDate(chosenTarget.date, chosenTarget.pill);
    setTimeout(() => {
      chosenTarget.pill.scrollIntoView({ inline: 'center', block: 'nearest' });
    }, 150);
  }
}

// Render the class cards
function renderClasses(classes) {
  if (activeTab === 'subjects' || activeTab === 'notes' || activeTab === 'tests') return; // Do not render classes if we are in notes/tests/subject library

  classListContainer.innerHTML = '';
  liveNowContainer.innerHTML = '';
  liveNowSection.classList.add('hide');

  if (activeTab === 'recordings') {
    renderRecordings(classes);
    return;
  } else {
    classListContainer.style.display = ''; // Restore grid layout
  }

  // Parse if nested inside scheduled class list structures
  const cleanClasses = [];
  if (classes && classes.length > 0) {
    classes.forEach(item => {
      if (item.classes && Array.isArray(item.classes)) {
        cleanClasses.push(...item.classes);
      } else if (item.liveClass) { // RecordedClass wrapper
        cleanClasses.push(item.liveClass);
      } else {
        cleanClasses.push(item);
      }
    });
  }

  // ── Live tab: filter by activeBatch (so we only show classes for the student's selected batch)
  let poolForLive = getPoolForLive(cleanClasses);

  // ── Upcoming tab: filter by activeBatch
  let batchFiltered = cleanClasses.filter(c => doesClassMatchBatch(c, activeBatch));

  // Tab badge: check ALL API classes (not just the batch-filtered ones) for live status
  const hasLiveClass = poolForLive.some(c => {
    const startVal = c.start || c.startTime || '';
    const endVal = c.end || c.endTime || '';
    if (startVal && endVal) {
      try {
        const now = new Date();
        const start = parseApiDate(startVal);
        const end = parseApiDate(endVal);
        if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
          return now >= start && now <= end;
        }
      } catch (e) {}
    }
    return false;
  });

  if (tabLive) {
    tabLive.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path>
        <polyline points="9 22 9 12 15 12 15 22"></polyline>
      </svg>
      <span>HOME</span>
    `;
  }

  if (activeTab === 'live') {
    const now = new Date();

    // 1. Live Now Section (shows only if classes are running right now)
    const currentlyLive = poolForLive.filter(c => {
      const startVal = c.start || c.startTime || '';
      const endVal = c.end || c.endTime || '';
      if (!startVal || !endVal) return false;
      try {
        const start = parseApiDate(startVal);
        const end = parseApiDate(endVal);
        return !isNaN(start.getTime()) && !isNaN(end.getTime()) && now >= start && now <= end;
      } catch (e) { return false; }
    });

    // Live classes are unified directly into Today's Lectures via the date calendar, avoiding duplicate cards
    liveNowSection.classList.add('hide');
    liveNowContainer.innerHTML = '';

    // 2. Interactive Horizontal Date Selector (Image 2 style with past & future dates)
    renderHomeDateCalendar(poolForLive);
    updateHeroGreeting();
    renderContinueWatchingSection();
    return; // Handled exclusively by interactive date picker and empty state across web & apk
    const soonMs = 30 * 60 * 1000;
    const futureLimitMs = 4 * 60 * 60 * 1000;

    poolForLive.forEach(c => {
      const startVal = c.start || c.startTime || '';
      const endVal   = c.end   || c.endTime   || '';
      if (!startVal) return;
      try {
        const start = parseApiDate(startVal);
        const end   = endVal
          ? parseApiDate(endVal)
          : new Date(start.getTime() + 2 * 60 * 60 * 1000);
        if (isNaN(start.getTime())) return;
        const isToday = start.toDateString() === now.toDateString();
        const isLiveNow      = now >= start && now <= end;
        const isStartingSoon = start > now && (start - now) <= soonMs;
        const isFutureSoon   = start > now && (start - now) <= futureLimitMs;
        const hasEndedToday  = isToday && now > end;
        if (isToday || isLiveNow || isStartingSoon || isFutureSoon) {
          c._isLiveNow      = isLiveNow;
          c._isStartingSoon = isStartingSoon || (start > now && isToday);
          c._hasEndedToday  = hasEndedToday && !isLiveNow;
          upcomingOrPastClasses.push(c);
        }
      } catch (e) {}
    });

    // Sort chronologically by start time ascending
    upcomingOrPastClasses.sort((a, b) => {
      const aTime = parseApiDate(a.start || a.startTime || '').getTime();
      const bTime = parseApiDate(b.start || b.startTime || '').getTime();
      if (isNaN(aTime)) return 1;
      if (isNaN(bTime)) return -1;
      return aTime - bTime;
    });

    // ── Render today's classes or show upcoming scheduled classes if today is off ──
    if (upcomingOrPastClasses.length === 0) {
      // Find upcoming classes for future days so the student never sees an empty screen
      const futureClasses = poolForLive.filter(c => {
        try {
          const start = parseApiDate(c.start || c.startTime || '');
          return !isNaN(start.getTime()) && start > now;
        } catch (e) { return false; }
      }).sort((a, b) =>
        parseApiDate(a.start || a.startTime || '').getTime() -
        parseApiDate(b.start || b.startTime || '').getTime()
      );

      if (futureClasses.length > 0) {
        classListContainer.innerHTML = IS_HINGLISH_APK ? `
          <div class="apk-schedule-banner" style="grid-column: 1 / -1;">
            <div>
              <span class="apk-schedule-kicker">Classroom Schedule</span>
              <p class="apk-schedule-sub">No live session right now</p>
            </div>
            <span class="apk-schedule-count">${futureClasses.length} Upcoming</span>
          </div>
        ` : `
          <div style="grid-column: 1 / -1; margin-bottom: 1.25rem; background: rgba(10, 11, 16, 0.45); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 16px; padding: 1.25rem 1.75rem; display: flex; align-items: center; justify-content: space-between; gap: 1rem; backdrop-filter: blur(12px);">
            <div>
              <span style="font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em; color: var(--text-muted); font-weight: 600;">Classroom Schedule</span>
              <p style="margin: 0.25rem 0 0 0; color: #f1f5f9; font-size: 0.92rem; font-weight: 500;">No live session right now. Displaying upcoming scheduled classes below:</p>
            </div>
            <span style="font-size: 0.78rem; background: rgba(255, 45, 85, 0.15); border: 1px solid rgba(255, 45, 85, 0.35); color: #ff3b5b; padding: 0.35rem 0.85rem; border-radius: 999px; font-weight: 600; white-space: nowrap;">${futureClasses.length} Upcoming</span>
          </div>
        `;
        futureClasses.forEach(c => {
          classListContainer.appendChild(createClassCard(c, false, false));
        });
      } else {
        classListContainer.innerHTML = `
          <div class="full-loader" style="grid-column: 1 / -1; background: rgba(10, 11, 16, 0.15); border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 20px; padding: 3rem; text-align: center; backdrop-filter: blur(10px);">
            <p style="color: var(--text-secondary); font-size: 0.85rem; font-family: var(--font-display); letter-spacing: 0.05em; text-transform: uppercase; margin: 0;">No classes live or scheduled for today.</p>
          </div>
        `;
      }
    } else {
      upcomingOrPastClasses.forEach(c => {
        classListContainer.appendChild(createClassCard(c, c._isLiveNow, c._isStartingSoon));
      });
    }

    // ── Upcoming Schedule sidebar: only show alongside today's classes (otherwise main grid displays all upcoming) ──
    const upcomingSidebarEl = document.getElementById('upcoming-sidebar-list');
    const sidebarEl = document.getElementById('schedule-sidebar');
    if (upcomingSidebarEl && sidebarEl) {
      upcomingSidebarEl.innerHTML = '';
      sidebarEl.style.display = 'none';

      if (upcomingOrPastClasses.length > 0) {
        const tomorrow = new Date(now);
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(0, 0, 0, 0);

        const upcomingDaysClasses = poolForLive.filter(c => {
          try {
            const start = parseApiDate(c.start || c.startTime || '');
            return !isNaN(start.getTime()) && start >= tomorrow;
          } catch (e) { return false; }
        }).sort((a, b) =>
          parseApiDate(a.start || a.startTime || '').getTime() -
          parseApiDate(b.start || b.startTime || '').getTime()
        );

        if (upcomingDaysClasses.length > 0) {
          sidebarEl.style.display = 'flex';
          const labelEl = document.getElementById('tomorrow-date-label');
          if (labelEl) {
            labelEl.textContent = 'Upcoming Schedule';
          }
          upcomingDaysClasses.forEach(c => {
            const card = createClassCard(c, false, false);
            upcomingSidebarEl.appendChild(card);
          });
        }
      }
    }

    updateHeroGreeting();
    renderContinueWatchingSection();
    return;
  }

  // ── Upcoming tab ──────────────────────────────────────────────────────────
  const now = new Date();
  const upcoming = batchFiltered.filter(c => {
    try {
      const start = parseApiDate(c.start || c.startTime || '');
      const end   = parseApiDate(c.end   || c.endTime   || '');
      const isLive   = !isNaN(start) && !isNaN(end) && now >= start && now <= end;
      const isFuture = !isNaN(start) && start > now;
      return !isLive && isFuture;
    } catch (e) { return false; }
  }).sort((a, b) =>
    parseApiDate(a.start || a.startTime || '').getTime() -
    parseApiDate(b.start || b.startTime || '').getTime()
  );

  if (upcoming.length === 0) {
    classListContainer.innerHTML = `
      <div class="full-loader" style="grid-column: 1 / -1; background: rgba(10, 11, 16, 0.15); border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 20px; padding: 3rem; text-align: center; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);">
        <p style="color: var(--text-secondary); font-size: 0.85rem; font-family: var(--font-display); letter-spacing: 0.05em; text-transform: uppercase; margin: 0;">No upcoming classes scheduled for ${activeBatch}.</p>
      </div>
    `;
  } else {
    upcoming.forEach(c => classListContainer.appendChild(createClassCard(c, false)));
  }

  updateHeroGreeting();
  renderContinueWatchingSection();
}

function updateHeroGreeting() {
  const greetingEl = document.getElementById('apk-hero-greeting');
  if (!greetingEl) return;
  greetingEl.textContent = 'Welcome, NNL ke Papa';
}

function formatWatchTime(sec) {
  if (!sec || isNaN(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  const h = Math.floor(m / 60);
  if (h > 0) {
    const remM = m % 60;
    return `${h}:${String(remM).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

async function resumeLecture(recId, btnEl) {
  try {
    hydrateAndroidAuthSession();
  } catch (e) {}
  const map = getWatchHistory();
  const item = map[String(recId)] || {};
  const tk = getRealAccessToken() || '';
  if (!tk && !item.videoUrl) {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerHTML = '<svg width="11" height="11" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg><span>Resume</span>';
    }
    if (typeof window.__nnlPromptSignIn === 'function') {
      await window.__nnlPromptSignIn('Sign In to Resume', 'Log in with your mobile number to stream this video lecture.');
    } else {
      window.__nnlGoToMobileLogin?.();
    }
    return;
  }

  if (btnEl) {
    btnEl.disabled = true;
    btnEl.innerHTML = '<span class="spinner" style="width:12px;height:12px;border-width:2px;display:inline-block;margin-right:6px;vertical-align:middle;"></span><span>Opening...</span>';
  }

  let resolvedPdfUrl = item.notePdfUrl || '';
  let resolvedPdfTitle = item.notePdfTitle || (item.title ? `${item.title} Notes` : 'Class Notes PDF');
  let resolvedTestId = item.testId || '';
  let resolvedTestTitle = item.testTitle || item.title || '';
  let resolvedTitle = item.title || 'Recorded Lecture';
  let resolvedInstructor = item.instructor || 'NNL Faculty';
  const seekSec = item.currentTime || 0;

  // Catalog fallback: If notePdfUrl or testId is missing from watch history, scan subject video caches
  if (!resolvedPdfUrl || !resolvedTestId) {
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('nnl_vid_subj_cache_') || k === 'nnl_fallback_classes' || k.startsWith('nnl_cache_classes_'))) {
          try {
            const raw = localStorage.getItem(k);
            if (raw) {
              const parsed = JSON.parse(raw);
              const list = Array.isArray(parsed) ? parsed : (parsed.data || parsed.results || parsed.classes || []);
              if (Array.isArray(list)) {
                const found = list.find(r => r && (String(r.id) === String(recId) || String(r.recId) === String(recId)));
                if (found) {
                  if (!resolvedPdfUrl && found.notePdfUrl) resolvedPdfUrl = found.notePdfUrl;
                  if (found.notePdfTitle) resolvedPdfTitle = found.notePdfTitle;
                  if (!resolvedTestId && found.testId) resolvedTestId = String(found.testId);
                  if (found.testTitle) resolvedTestTitle = found.testTitle;
                  if (!resolvedTitle && found.title) resolvedTitle = found.title;
                  if (!resolvedInstructor && found.instructor) resolvedInstructor = found.instructor;
                  break;
                }
              }
            }
          } catch (_) {}
        }
      }
    } catch (_) {}
  }

  // Always let VdoPlayerActivity obtain a fresh single-use OTP right before playback
  if (window.AndroidVideoBridge && typeof window.AndroidVideoBridge.playVideoWithAuth === 'function') {
    try {
      window.AndroidVideoBridge.playVideoWithAuth(
        '',
        '',
        resolvedTitle,
        resolvedInstructor,
        String(recId),
        tk,
        Boolean(item?.isBatch103),
        resolvedPdfUrl,
        resolvedPdfTitle,
        seekSec,
        resolvedTestId,
        resolvedTestTitle
      );
      if (btnEl) {
        btnEl.disabled = false;
        btnEl.innerHTML = '<svg width="11" height="11" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg><span>Resume</span>';
      }
      return;
    } catch (e) {
      console.warn('[Resume] Fast direct launch fallback:', e);
    }
  }

  // 3. Route seamlessly to All Videos library with autoPlay & seek
  if (item) {
    try {
      sessionStorage.setItem('nnl_auto_play_item', JSON.stringify({
        id: String(recId),
        title: resolvedTitle,
        instructor: resolvedInstructor,
        subject: item.subject || '',
        currentTime: seekSec,
        vdoCipherId: item.vdoCipherId || '',
        notePdfUrl: resolvedPdfUrl,
        notePdfTitle: resolvedPdfTitle,
        testId: resolvedTestId,
        testTitle: resolvedTestTitle
      }));
    } catch {}
  }
  sessionStorage.setItem('nnl_auto_play_rec_id', String(recId));
  sessionStorage.setItem('nnl_auto_play_seek', String(seekSec));
  window.location.href = `all-videos.html?autoPlay=${encodeURIComponent(recId)}&seek=${seekSec}`;
}

function generateSaarthiResponse(query) {
  const q = (query || '').toLowerCase();
  
  if (q.includes('glasgow') || q.includes('gcs')) {
    return `
      <strong>Glasgow Coma Scale (GCS) High-Yield NORCET Guide:</strong><br/>
      • <strong>Scores:</strong> Min = 3 (deep coma/death), Max = 15 (fully awake). Score ≤ 8 indicates severe brain injury ("GCS ≤ 8, Intubate!").<br/>
      • <strong>Eye Opening (E - Max 4):</strong> 4 = Spontaneous, 3 = To speech, 2 = To pain, 1 = None.<br/>
      • <strong>Verbal Response (V - Max 5):</strong> 5 = Oriented, 4 = Confused, 3 = Inappropriate words, 2 = Incomprehensible sounds, 1 = None.<br/>
      • <strong>Motor Response (M - Max 6):</strong> 6 = Obeys commands, 5 = Localizes pain, 4 = Normal flexion (withdrawal), 3 = Abnormal flexion (Decorticate), 2 = Extension (Decerebrate), 1 = None.<br/>
      <em>Priority Note:</em> Decerebrate posturing indicates midbrain/brainstem damage and is worse than decorticate!
    `;
  }
  
  if (q.includes('parkland') || q.includes('burn')) {
    return `
      <strong>Parkland Burn Fluid Resuscitation Formula:</strong><br/>
      • <strong>Formula:</strong> <code>4 mL × Weight in kg × % TBSA burned</code> (using Ringer's Lactate / RL).<br/>
      • <strong>Administration Schedule:</strong><br/>
        - <strong>First 8 hours:</strong> Give 50% (half) of the total calculated volume (calculated from the exact time of burn injury, NOT hospital admission!).<br/>
        - <strong>Next 16 hours:</strong> Give remaining 50% evenly.<br/>
      • <strong>Adequacy of Resuscitation Indicator:</strong> Urine Output <strong>0.5 to 1.0 mL/kg/hour</strong> (or 30-50 mL/hr in adults).
    `;
  }

  if (q.includes('digoxin') || q.includes('lanoxin')) {
    return `
      <strong>Digoxin (Lanoxin) Critical NORCET Nursing Points:</strong><br/>
      • <strong>Therapeutic Range:</strong> 0.5 – 2.0 ng/mL.<br/>
      • <strong>Assessment:</strong> Always assess <strong>Apical Pulse for 1 full minute</strong> before giving. Withhold and notify physician if HR &lt; 60 bpm in adults (&lt; 90-110 in infants).<br/>
      • <strong>Early Toxicity Signs:</strong> GI symptoms — anorexia, nausea, vomiting, abdominal pain.<br/>
      • <strong>Visual Disturbance:</strong> Yellow/green vision, halos around lights (xanthopsia), blurred vision.<br/>
      • <strong>Risk Factors:</strong> <strong>Hypokalemia (&lt; 3.5 mEq/L)</strong> greatly increases toxicity risk!<br/>
      • <strong>Antidote:</strong> Digoxin Immune Fab (DigiFab/Digibind).
    `;
  }

  if (q.includes('fetal') || q.includes('fhr') || q.includes('deceleration')) {
    return `
      <strong>Fetal Heart Rate (FHR) Decelerations (VEAL CHOP Mnemonic):</strong><br/>
      • <strong>V</strong>ariable = <strong>C</strong>ord Compression (Priority: Change maternal position to left side/knee-chest; stop oxytocin).<br/>
      • <strong>E</strong>arly = <strong>H</strong>ead Compression (Normal/benign; no intervention needed, document).<br/>
      • <strong>A</strong>cceleration = <strong>O</strong>xygenated / OK (Reassuring sign of fetal wellbeing).<br/>
      • <strong>L</strong>ate = <strong>P</strong>lacental Insufficiency (Emergency! LION: Left lateral position, Increase IV fluids, Oxygen 8-10 L/min via non-rebreather, Notify physician/stop oxytocin).
    `;
  }

  return `
    <strong>Clinical Concept Breakdown for NORCET:</strong><br/>
    • <strong>Overview:</strong> Regarding <em>${escapeHtml(query)}</em>, high-yield examination focus emphasizes early assessment, priority nursing interventions, and adverse effect prevention.<br/>
    • <strong>Priority Nursing Action:</strong> Always verify airway, breathing, circulation (ABCs) first, assess vitals, and compare clinical findings with baseline parameters before intervention.<br/>
    • <strong>Safety Alert:</strong> Document deviations immediately, ensure therapeutic drug levels, and verify informed consent and contraindications prior to procedural execution.
  `;
}

function initClassHubButtons() {
  const btnSaarthi = document.getElementById('hub-btn-saarthi');
  const btnMySpace = document.getElementById('hub-btn-myspace');
  const btnScheduled = document.getElementById('hub-btn-scheduled');
  const btnResume = document.getElementById('hub-btn-resume');

  const resumeDrawer = document.getElementById('apk-resume-drawer');
  const resumeBackdrop = document.getElementById('resume-drawer-backdrop');
  const closeResumeBtn = document.getElementById('close-resume-drawer-btn');
  const resumeList = document.getElementById('resume-drawer-list');

  const saarthiModal = document.getElementById('apk-saarthi-modal');
  const saarthiBackdrop = document.getElementById('saarthi-modal-backdrop');
  const closeSaarthiBtn = document.getElementById('close-saarthi-modal-btn');
  const saarthiForm = document.getElementById('saarthi-ask-form');
  const saarthiInput = document.getElementById('saarthi-ask-input');
  const saarthiChatLog = document.getElementById('saarthi-chat-log');

  if (btnResume) {
    btnResume.addEventListener('click', () => {
      if (!resumeDrawer || !resumeList) return;
      const historyMap = getWatchHistory();
      let items = Object.values(historyMap).sort((a, b) => (b.lastWatched || 0) - (a.lastWatched || 0));
      if (items.length === 0 && RED_SAPPHIRE_DATA) {
        const isEng = activeBatch === 'batch104_eng';
        const fallbackList = isEng ? RED_SAPPHIRE_DATA.englishSchedule : RED_SAPPHIRE_DATA.hinglishSchedule;
        items = (fallbackList || []).slice(0, 4).map((f, idx) => ({
          recId: String(f.id || `rs-${idx}`),
          title: f.title,
          instructor: f.faculty || 'NNL Faculty',
          subject: f.subject || 'Red Sapphire Batch',
          percent: (idx + 1) * 20,
          currentTime: (idx + 1) * 600,
          duration: 3600
        }));
      }

      if (items.length === 0) {
        resumeList.innerHTML = `
          <div class="notes-empty-state" style="padding: 2.5rem 1rem; text-align:center;">
            <h4 style="color:#ffffff;margin:0 0 6px 0;font-size:15px;">No In-Progress Lectures</h4>
            <p style="color:#94a3b8;font-size:12px;margin:0;">Start watching any class from Videos or Home to resume anytime!</p>
          </div>
        `;
      } else {
        resumeList.innerHTML = items.map(item => {
          const pct = Math.min(100, Math.max(0, Math.round(item.percent || 0)));
          const isCompleted = pct >= 90;
          const curFormatted = formatWatchTime(item.currentTime || 0);
          const durFormatted = item.duration ? formatWatchTime(item.duration) : '';
          return `
            <div class="apk-resume-item" data-rec-id="${escapeHtml(item.recId || '')}">
              <div style="flex:1;overflow:hidden;">
                <h5 style="margin:0 0 4px 0;font-size:13px;font-weight:700;color:#ffffff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                  ${escapeHtml(item.title || 'Recorded Lecture')}
                </h5>
                <div style="display:flex;align-items:center;gap:6px;font-size:11px;color:#94a3b8;">
                  <span>${escapeHtml(item.instructor || 'NNL Faculty')}</span>
                  <span>•</span>
                  <span>${curFormatted}${durFormatted ? ` / ${durFormatted}` : ''} (${pct}%)</span>
                </div>
                <div style="width:100%;height:3px;background:rgba(255,255,255,0.08);border-radius:2px;margin-top:6px;overflow:hidden;">
                  <div style="width:${pct}%;height:100%;background:${isCompleted ? '#10b981' : '#f97316'};border-radius:2px;"></div>
                </div>
              </div>
              <button type="button" class="btn-resume-item-action" data-rec-id="${escapeHtml(item.recId || '')}" style="padding:6px 14px;background:#f97316;color:#ffffff;border:none;border-radius:10px;font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap;display:flex;align-items:center;gap:4px;">
                <svg width="10" height="10" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
                <span>${isCompleted ? 'Rewatch' : 'Resume'}</span>
              </button>
            </div>
          `;
        }).join('');

        resumeList.querySelectorAll('.btn-resume-item-action, .apk-resume-item').forEach(el => {
          el.addEventListener('click', (e) => {
            const recId = el.getAttribute('data-rec-id');
            if (recId) {
              closeResumeDrawer();
              resumeLecture(recId);
            }
          });
        });
      }

      resumeDrawer.classList.remove('hide');
      document.body.style.overflow = 'hidden';
    });
  }

  function closeResumeDrawer() {
    if (!resumeDrawer) return;
    resumeDrawer.classList.add('hide');
    document.body.style.overflow = '';
  }
  closeResumeBtn?.addEventListener('click', closeResumeDrawer);
  resumeBackdrop?.addEventListener('click', closeResumeDrawer);

  if (btnMySpace) {
    btnMySpace.addEventListener('click', () => {
      window.location.href = 'saved.html';
    });
  }

  if (btnScheduled) {
    btnScheduled.addEventListener('click', () => {
      const picker = document.getElementById('apk-date-picker-wrap');
      if (picker) {
        picker.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else {
        setActiveTabNav('upcoming');
      }
    });
  }

  if (btnSaarthi) {
    btnSaarthi.addEventListener('click', () => {
      window.location.href = 'saarthi.html';
    });
  }

  function closeSaarthiModal() {
    if (!saarthiModal) return;
    saarthiModal.classList.add('hide');
    document.body.style.overflow = '';
  }
  closeSaarthiBtn?.addEventListener('click', closeSaarthiModal);
  saarthiBackdrop?.addEventListener('click', closeSaarthiModal);

  document.querySelectorAll('.saarthi-topic-pill').forEach(pill => {
    pill.addEventListener('click', () => {
      const askText = pill.getAttribute('data-ask');
      if (askText && saarthiInput) {
        saarthiInput.value = askText;
        saarthiForm?.dispatchEvent(new Event('submit', { cancelable: true }));
      }
    });
  });

  saarthiForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    const query = saarthiInput?.value?.trim();
    if (!query || !saarthiChatLog) return;

    const userMsgEl = document.createElement('div');
    userMsgEl.className = 'saarthi-msg user-msg';
    userMsgEl.innerHTML = `
      <div class="saarthi-msg-avatar">👤</div>
      <div class="saarthi-msg-text">${escapeHtml(query)}</div>
    `;
    saarthiChatLog.appendChild(userMsgEl);
    saarthiInput.value = '';
    saarthiChatLog.scrollTop = saarthiChatLog.scrollHeight;

    const typingEl = document.createElement('div');
    typingEl.className = 'saarthi-msg bot-msg';
    typingEl.innerHTML = `
      <div class="saarthi-msg-avatar">🩺</div>
      <div class="saarthi-msg-text"><em>Analyzing question & preparing NORCET clinical explanation...</em></div>
    `;
    saarthiChatLog.appendChild(typingEl);
    saarthiChatLog.scrollTop = saarthiChatLog.scrollHeight;

    setTimeout(() => {
      typingEl.remove();
      const botResponse = generateSaarthiResponse(query);
      const botMsgEl = document.createElement('div');
      botMsgEl.className = 'saarthi-msg bot-msg';
      botMsgEl.innerHTML = `
        <div class="saarthi-msg-avatar">🩺</div>
        <div class="saarthi-msg-text">${botResponse}</div>
      `;
      saarthiChatLog.appendChild(botMsgEl);
      saarthiChatLog.scrollTop = saarthiChatLog.scrollHeight;
    }, 500);
  });
}

function renderContinueWatchingSection() {
  const section = document.getElementById('continue-watching-section');
  const grid = document.getElementById('continue-watching-grid');
  const heroSavedCount = document.getElementById('hero-saved-count');

  if (heroSavedCount) {
    const saved = getSavedLecturesList();
    heroSavedCount.textContent = saved.length;
  }

  const map = getWatchHistory();
  const allHistory = Object.values(map);

  const hubResumeBadge = document.getElementById('hub-resume-badge-text');
  if (hubResumeBadge) {
    const inProgressCount = allHistory.filter(h => {
      const p = Math.min(100, Math.max(0, Math.round(h.percent || 0)));
      return (Number(h.currentTime || 0) >= 5 || p > 0) && p < 90 && !h.isCompleted;
    }).length;
    hubResumeBadge.textContent = inProgressCount > 0 ? `In-Progress (${inProgressCount})` : 'Continue Watching';
  }

  if (!section || !grid) return;

  const item = getLastWatchedLecture();

  // If no lecture was ever watched, hide
  if (!item) {
    section.classList.add('hide');
    section.style.display = 'none';
    grid.innerHTML = '';
    return;
  }

  const dur = Number(item.duration || 0);
  const curTime = Number(item.currentTime || 0);
  let pct = Math.min(100, Math.max(0, Math.round(item.percent || 0)));
  if (dur > 0 && curTime > 0) {
    const realP = Math.round((curTime / dur) * 100);
    if (realP < 90 && pct >= 90) pct = realP;
  }

  // If completed (>= 90% or isCompleted flag), DO NOT SHOW:
  // "if i completed lecture then dont show"
  if (pct >= 90 || item.isCompleted || (dur > 60 && curTime >= dur * 0.9)) {
    section.classList.add('hide');
    section.style.display = 'none';
    grid.innerHTML = '';
    return;
  }

  const recId = String(item.recId || item.id || '');
  if (!recId) {
    section.classList.add('hide');
    section.style.display = 'none';
    grid.innerHTML = '';
    return;
  }

  // Prevent refresh jitter if hydrateInstantResumeCard already rendered the exact same card
  const displayPct = Math.min(99, Math.max(1, pct));
  const existingCard = grid.querySelector('.minimal-resume-card');
  if (existingCard && existingCard.getAttribute('data-rec-id') === recId && existingCard.getAttribute('data-pct') === String(displayPct)) {
    section.classList.remove('hide');
    section.style.display = 'block';
    return;
  }

  section.classList.remove('hide');
  section.style.display = 'block';

  const curTimeFormatted = formatWatchTime(curTime);
  const durFormatted = item.duration ? formatWatchTime(item.duration) : '';
  const timeLabel = curTime > 5 && durFormatted
    ? `${curTimeFormatted} / ${durFormatted} (${displayPct}%)`
    : `${displayPct}% Watched`;

  grid.innerHTML = `
    <div class="continue-watching-card minimal-resume-card" data-rec-id="${escapeHtml(recId)}" data-pct="${displayPct}" role="button" tabindex="0">
      <div class="resume-card-icon" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
      </div>
      <div class="resume-card-body">
        <div class="resume-card-top-row">
          <h4 class="resume-card-title">${escapeHtml(item.title || 'Recorded Lecture')}</h4>
        </div>
        <div class="resume-card-meta">
          <span>${escapeHtml(item.instructor || 'NNL Faculty')}${item.subject ? ` • ${escapeHtml(item.subject)}` : ''}</span>
          <span style="opacity:0.65;">•</span>
          <span class="resume-card-time">${escapeHtml(timeLabel)}</span>
        </div>
        <div class="resume-card-progress-track">
          <div class="resume-card-progress-fill" style="width: ${displayPct}%"></div>
        </div>
      </div>
      <button class="continue-watching-resume-btn resume-pill-btn" type="button" aria-label="Resume Lecture">
        <svg width="10" height="10" fill="currentColor" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg>
        <span>Resume</span>
      </button>
    </div>
  `;

  const card = grid.querySelector('.minimal-resume-card');
  if (card) {
    const btn = card.querySelector('.resume-pill-btn');
    card.addEventListener('click', (e) => {
      e.stopPropagation();
      resumeLecture(recId, btn);
    });
    if (btn) {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        resumeLecture(recId, btn);
      });
    }
  }
}

window.addEventListener('nnl:watch-progress-updated', () => {
  renderContinueWatchingSection();
});
window.__nnlRefreshWatchProgress = () => {
  renderContinueWatchingSection();
};
window.__nnlDirectResume = (recId) => {
  resumeLecture(recId);
};
document.addEventListener('click', (e) => {
  const card = e.target.closest('.minimal-resume-card, .continue-watching-card, .continue-watching-resume-btn');
  if (card) {
    const parent = card.closest('[data-rec-id]') || card;
    const recId = parent.getAttribute('data-rec-id') || localStorage.getItem('nnl_last_watched_rec_id');
    if (recId) {
      e.stopPropagation();
      const btn = parent.querySelector('.resume-pill-btn') || parent;
      resumeLecture(recId, btn);
    }
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    renderContinueWatchingSection();
  }
});
window.__nnlHandleBackPressed = () => {
  const classroomViewer = document.getElementById('classroom-viewer');
  if (classroomViewer && !classroomViewer.classList.contains('hide')) {
    exitClassroom();
    return true;
  }
  const saarthiModal = document.getElementById('apk-saarthi-modal');
  if (saarthiModal && !saarthiModal.classList.contains('hide')) {
    saarthiModal.classList.add('hide');
    return true;
  }
  const resumeDrawer = document.getElementById('apk-resume-drawer');
  if (resumeDrawer && !resumeDrawer.classList.contains('hide')) {
    resumeDrawer.classList.add('hide');
    return true;
  }
  const updateModal = document.getElementById('apk-update-modal');
  if (updateModal && !updateModal.classList.contains('hide')) {
    updateModal.classList.add('hide');
    return true;
  }
  const quizViewer = document.getElementById('quiz-viewer');
  if (quizViewer && !quizViewer.classList.contains('hide')) {
    if (typeof promptExitConfirmation === 'function') {
      promptExitConfirmation();
    } else {
      quizViewer.classList.add('hide');
    }
    return true;
  }
  return false;
};
try {
  renderContinueWatchingSection();
  if (activeTab === 'live') renderHomeDateCalendar([], true);
} catch (_) {}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    try {
      renderContinueWatchingSection();
      if (activeTab === 'live') renderHomeDateCalendar([], true);
    } catch (_) {}
    setTimeout(renderContinueWatchingSection, 150);
    setTimeout(initClassHubButtons, 150);
  });
} else {
  try {
    renderContinueWatchingSection();
    if (activeTab === 'live') renderHomeDateCalendar([], true);
  } catch (_) {}
  setTimeout(renderContinueWatchingSection, 150);
  setTimeout(initClassHubButtons, 150);
}
window.addEventListener('load', () => {
  setTimeout(renderContinueWatchingSection, 300);
  setTimeout(initClassHubButtons, 300);
});

function scheduleNotificationForClass(c) {
  try {
    if (!window.AndroidVideoBridge || typeof window.AndroidVideoBridge.scheduleClassReminder !== 'function') return;
    const startVal = c.start || c.startTime || '';
    if (!startVal) return;
    let startTimeMs = 0;
    if (startVal.includes('T')) {
      startTimeMs = new Date(startVal).getTime();
    } else {
      const dateStr = c.date || new Date().toISOString().split('T')[0];
      startTimeMs = new Date(`${dateStr}T${startVal}`).getTime();
    }
    if (!isNaN(startTimeMs) && startTimeMs > Date.now()) {
      const faculty = c.faculty ? (c.faculty.name || c.faculty.fullName || 'Faculty') : 'Faculty';
      window.AndroidVideoBridge.scheduleClassReminder(String(c.id || Math.random()), c.title || 'Live Class', faculty, startTimeMs);
    }
  } catch (err) {
    console.warn('Class reminder schedule error:', err);
  }
}

// Helper function to create a class card element
function createClassCard(c, isCurrentlyLive) {
  const title = (c.title || c.topic || c.name || 'Live Session').trim();
  const instructor = (typeof c.faculty === 'string' ? c.faculty : (c.faculty?.name || c.faculty?.fullName)) || c.instructor || c.teacher?.name || c.teacher_name || 'Faculty';
  
  const startVal = c.start || c.startTime || '';
  let dateStr = c.date || '';
  let timeStr = '';
  if (startVal) {
    if (startVal.includes('T')) {
      const parts = startVal.split('T');
      if (!dateStr) dateStr = parts[0];
      timeStr = parts[1];
    } else if (startVal.includes(' ')) {
      const parts = startVal.split(' ');
      if (!dateStr) dateStr = parts[0];
      timeStr = parts[1];
    } else {
      timeStr = startVal;
    }
  }
  
  const formattedTime = formatClassTime(dateStr, timeStr);
  const now = new Date();
  const start = startVal ? parseApiDate(startVal) : null;
  const endVal = c.end || c.endTime || '';
  const end = endVal ? parseApiDate(endVal) : (start && !isNaN(start.getTime()) ? new Date(start.getTime() + 2 * 3600000) : null);
  
  const hasEnded = Boolean(
    c._hasEndedToday || 
    (end && !isNaN(end.getTime()) && now.getTime() > end.getTime())
  );

  let buttonsHtml = '';
  const registerClassAutoPlayItem = (targetRecId) => {
    try {
      window.__nnlClassAutoPlayMap = window.__nnlClassAutoPlayMap || {};
      const key = String(targetRecId);
      window.__nnlClassAutoPlayMap[key] = {
        id: key,
        title: c.title || 'Recorded Lecture',
        instructor: c.instructor || c.teacher?.name || c.faculty?.name || 'NNL Faculty',
        subject: c.subject?.title || c.subject_name || c.subject || '',
        vdoCipherId: c.vdoCipherId || c.vdocipher_id || '',
        notePdfUrl: c.notePdfUrl || c.pdf || c.notes_pdf || '',
        notePdfTitle: c.notePdfTitle || `${c.title || 'Lecture'} Notes`,
        videoUrl: c.videoUrl || c.video_url || '',
        isBatch103: true
      };
      window.__nnlWatchRecordedClass = (k) => {
        const payload = window.__nnlClassAutoPlayMap?.[String(k)];
        if (payload) {
          try { sessionStorage.setItem('nnl_auto_play_item', JSON.stringify(payload)); } catch {}
        }
        try { sessionStorage.setItem('nnl_auto_play_rec_id', String(k)); } catch {}
        window.location.href = `/all-videos.html?autoPlay=${encodeURIComponent(k)}`;
      };
    } catch {}
  };
  if (activeTab === 'recordings') {
    const recordingId = c.recordingId || c.recordings?.[0]?.id || c.vdoCipherId || '';
    if (recordingId || c.id) {
      const targetRecId = String(recordingId || c.id);
      registerClassAutoPlayItem(targetRecId);
      buttonsHtml = `
        <div style="margin-top: 0.85rem; width: 100%;">
          <button class="btn btn-primary" onclick="window.__nnlWatchRecordedClass('${targetRecId.replace(/'/g, "\\'")}')" style="width: 100%;">
            <span>Watch Recording</span>
          </button>
        </div>
      `;
    } else {
      buttonsHtml = `
        <div style="margin-top: 0.85rem; width: 100%;">
          <button class="btn btn-secondary" disabled style="width: 100%;">
            <span>Recording Unavailable</span>
          </button>
        </div>
      `;
    }
  } else {
    if (isCurrentlyLive) {
      buttonsHtml = `
        <div style="margin-top: 0.85rem; width: 100%;" class="zoom-action-container">
          <button class="btn btn-zoom join-embedded-btn" data-class-id="${c.id}" data-class-title="${title.replace(/"/g, '&quot;')}" data-class-instructor="${instructor.replace(/"/g, '&quot;')}" style="width: 100%;">
            <span>Join Live Classroom</span>
          </button>
        </div>
      `;
    } else if (hasEnded) {
      const recordingId = c.recordingId || c.recordings?.[0]?.id || c.vdoCipherId || '';
      if (recordingId) {
        const targetRecId = String(recordingId || c.id);
        registerClassAutoPlayItem(targetRecId);
        buttonsHtml = `
          <div style="margin-top: 0.85rem; width: 100%;">
            <button class="btn btn-primary" onclick="window.__nnlWatchRecordedClass('${targetRecId.replace(/'/g, "\\'")}')" style="width: 100%; display: flex; align-items: center; justify-content: center; gap: 6px;">
              <svg width="12" height="12" fill="currentColor" viewBox="0 0 24 24"><polygon points="5 3 19 12 5 21 5 3"/></svg>
              <span>Watch Recording</span>
            </button>
          </div>
        `;
      } else {
        buttonsHtml = `
          <div style="margin-top: 0.85rem; width: 100%;">
            <div class="apk-upcoming-pill apk-completed-pill" style="display:flex;align-items:center;justify-content:center;width:100%;padding:10px 14px;border-radius:12px;font-size:12.5px;font-weight:700;">
              <span>Class Completed</span>
            </div>
          </div>
        `;
      }
    } else {
      scheduleNotificationForClass(c);
      buttonsHtml = `
        <div style="margin-top: 0.85rem; width: 100%;">
          <div class="apk-upcoming-pill" style="display:flex;align-items:center;justify-content:center;gap:6px;width:100%;padding:10px 14px;border-radius:12px;background:var(--bg-subtle);border:1px solid var(--border-hairline);color:var(--text-secondary);font-size:12.5px;font-weight:700;">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            <span>Starts at ${formattedTime}</span>
          </div>
        </div>
      `;
    }
  }

  const card = document.createElement('div');
  card.className = `glass-panel class-card ${isCurrentlyLive ? 'live-card-border' : ''}`;
  let badgeHtml = '';
  if (isCurrentlyLive) {
    badgeHtml = '<div class="live-indicator live-pulse" style="position: static; margin-bottom: 0;"><div class="live-dot-glow" style="margin-right: 4px; width: 8px; height: 8px;"></div>Live Now</div>';
  } else if (hasEnded) {
    badgeHtml = '<div class="live-indicator status-ended" style="position: static; margin-bottom: 0;"><div class="live-dot-glow" style="margin-right: 4px; width: 8px; height: 8px;"></div>Completed</div>';
  } else {
    badgeHtml = '<div class="live-indicator status-upcoming" style="position: static; margin-bottom: 0;"><div class="live-dot-glow" style="margin-right: 4px; width: 8px; height: 8px;"></div>Upcoming</div>';
  }

  card.innerHTML = `
    <div class="class-card-top-header">
      ${badgeHtml}
      <div class="class-instructor" style="display: inline-flex; align-items: center; gap: 4px;">
        <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path></svg>
        <span>${escapeHtml(instructor)}</span>
      </div>
    </div>
    <div style="flex: 1; display: flex; flex-direction: column; justify-content: flex-start; margin-bottom: 6px;">
      <h3 class="class-title" style="margin: 0 0 8px 0; font-size: 1.15rem; font-weight: 800; line-height: 1.4; color: var(--text-primary);">${title}</h3>
      <div class="class-time-row" style="font-size: 12px; color: var(--text-secondary); display: inline-flex; align-items: center; gap: 5px; margin-bottom: 12px;">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
        <span>${formattedTime}</span>
      </div>
    </div>
    ${buttonsHtml}
  `;

  return card;
}

// Delegated handler for Join Embedded Classroom buttons
async function handleJoinClassroomClick(e) {
  const btn = e.target.closest('.join-embedded-btn');
  if (!btn) return;

  const token = getRealAccessToken();
  if (!token) {
    if (typeof window.__nnlPromptSignIn === 'function') {
      await window.__nnlPromptSignIn('Sign In to Watch Classes', 'Log in with your registered mobile number to join live classes.');
    } else {
      window.__nnlGoToMobileLogin?.();
    }
    return;
  }

  const classId = btn.getAttribute('data-class-id');
  const title = btn.getAttribute('data-class-title') || 'Live Class';
  const instructor = btn.getAttribute('data-class-instructor') || 'Faculty';

  if (!classId) return;

  const originalHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = '<span class="btn-entering-state"><span class="spinner"></span><span>Entering...</span></span>';

  try {
    await joinEmbeddedClassroom(classId, title, instructor);
  } catch (error) {
    console.error('Error entering class:', error);
    // UI Rollback guarantee: ensure user is never left on a blank wallpaper screen
    if (appHeader) appHeader.classList.remove('hide');
    if (classroomDashboard) classroomDashboard.classList.remove('hide');
    if (classroomViewer) classroomViewer.classList.add('hide');
    document.body.classList.remove('in-classroom');
    await showCustomAlert(error.message || 'Failed to enter class. Verify connection.', 'Connection Error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = originalHtml;
  }
}

// ─── Auto-hide classroom bars on inactivity ───────────────────────────────
function showClassroomBars() {
  const header = document.querySelector('.classroom-header');
  const bar = document.getElementById('classroom-timeline-bar');
  if (header) header.classList.remove('bars-hidden');
  if (bar) bar.classList.remove('bars-hidden');
}

function hideClassroomBars() {
  // Disabled auto-hiding to prevent exposing native Zoom controls underneath
}

// Keep bars visible permanently to avoid exposing native Zoom controls at the bottom
function showBarsTemporarily() {
  clearTimeout(barsHideTimerId);
  showClassroomBars();
}

// Bind delegated listeners for class lists
classListContainer.addEventListener('click', handleJoinClassroomClick);
liveNowContainer.addEventListener('click', handleJoinClassroomClick);

// Periodic auto-check (every 30 seconds) to dynamically update live class cards when a class concludes
setInterval(() => {
  try {
    if (activeTab === 'live' && typeof poolForLive !== 'undefined' && poolForLive && poolForLive.length > 0) {
      const now = new Date();
      document.querySelectorAll('.class-card').forEach(card => {
        const joinBtn = card.querySelector('.join-embedded-btn');
        if (joinBtn) {
          const classId = joinBtn.getAttribute('data-class-id');
          const c = poolForLive.find(item => String(item.id) === String(classId));
          if (c) {
            const endVal = c.end || c.endTime || '';
            const startVal = c.start || c.startTime || '';
            const start = startVal ? parseApiDate(startVal) : null;
            const end = endVal ? parseApiDate(endVal) : (start && !isNaN(start.getTime()) ? new Date(start.getTime() + 2 * 3600000) : null);
            if (end && !isNaN(end.getTime()) && now.getTime() > end.getTime()) {
              card.classList.remove('live-card-border');
              const indicator = card.querySelector('.live-indicator');
              if (indicator) {
                indicator.className = 'live-indicator status-ended';
                indicator.innerHTML = '<div class="live-dot-glow" style="margin-right: 4px; width: 8px; height: 8px;"></div>Completed';
              }
              const actionContainer = card.querySelector('.zoom-action-container') || joinBtn.parentElement;
              if (actionContainer) {
                actionContainer.innerHTML = `
                  <div class="apk-upcoming-pill apk-completed-pill" style="display:flex;align-items:center;justify-content:center;width:100%;padding:10px 14px;border-radius:12px;font-size:12.5px;font-weight:700;">
                    <span>Class Completed</span>
                  </div>
                `;
              }
            }
          }
        }
      });
    }
  } catch (err) {
    console.warn('Periodic live class status check failed:', err);
  }
}, 30000);

// Classroom control buttons listeners
closeClassroomBtn.addEventListener('click', exitClassroom);

// Toggle timeline bar collapse
const toggleTimelineBarBtn = document.getElementById('toggle-timeline-bar-btn');
if (toggleTimelineBarBtn) {
  toggleTimelineBarBtn.addEventListener('click', () => {
    const timelineBar = document.getElementById('classroom-timeline-bar');
    if (timelineBar) {
      const isCollapsed = timelineBar.classList.toggle('collapsed');
      toggleTimelineBarBtn.classList.toggle('collapsed', isCollapsed);
    }
  });
}

// Toggle custom side chat panel
if (toggleChatPanelBtn) {
  toggleChatPanelBtn.addEventListener('click', () => {
    if (!classroomChatPanel) return;
    const isHidden = classroomChatPanel.classList.contains('hide');
    classroomChatPanel.classList.toggle('hide', !isHidden);
    toggleChatPanelBtn.classList.toggle('btn-active', isHidden);
    
    // If opening, force the Zoom chat to open inside the iframe so we scrape it immediately
    if (isHidden) {
      const iframe = document.getElementById('classroom-iframe');
      if (iframe) {
        try {
          const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
          if (iframeDoc && iframe.src !== 'about:blank' && iframe.src !== '') {
            ensureZoomChatOpenInIframe(iframeDoc);
            scrapeZoomChats(iframeDoc);
          }
        } catch (e) {}
      }
    }
  });
}

// Close button inside the custom chat panel
if (closeChatPanelBtn) {
  closeChatPanelBtn.addEventListener('click', () => {
    if (classroomChatPanel) {
      classroomChatPanel.classList.add('hide');
    }
    if (toggleChatPanelBtn) {
      toggleChatPanelBtn.classList.remove('btn-active');
    }
  });
}

// Big Screen cropping removed per user request: full viewport is always displayed cleanly without cropping

// Hover / movement listener on viewport to show bars temporarily when collapsed
const playerViewport = document.getElementById('player-viewport');
if (playerViewport) {
  playerViewport.addEventListener('mousemove', showBarsTemporarily);
  playerViewport.addEventListener('mouseenter', showBarsTemporarily);
}
if (toggleChatBtn) {
  toggleChatBtn.addEventListener('click', () => {
    switchSidebarTab('chat');
  });
}
if (toggleParticipantsBtn) {
  toggleParticipantsBtn.addEventListener('click', () => {
    switchSidebarTab('participants');
  });
}
if (manualCaptureBtn) {
  manualCaptureBtn.addEventListener('click', captureClassroomSlide);
}

// Copy buttons inside Zoom Join Card
document.querySelectorAll('#zoom-join-card .btn-copy-info').forEach(btn => {
  btn.addEventListener('click', (e) => {
    const btnEl = e.currentTarget;
    const targetId = btnEl.getAttribute('data-target');
    const targetEl = document.getElementById(targetId);
    if (!targetEl) return;
    
    // Extract raw text and strip spaces
    const text = targetEl.textContent.replace(/\s+/g, '');
    navigator.clipboard.writeText(text).then(() => {
      // Toggle button SVG and color for copy success feedback
      const originalSvg = btnEl.innerHTML;
      btnEl.innerHTML = '<svg width="14" height="14" fill="none" stroke="#00f3d0" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"></path></svg>';
      btnEl.style.color = '#00f3d0';
      
      setTimeout(() => {
        btnEl.innerHTML = originalSvg;
        btnEl.style.color = '';
      }, 2000);
    }).catch(err => {
      console.error('Failed to copy text:', err);
    });
  });
});

// Volume Controls Event Listeners (Bottom Bar only now)
const volumeSliders = [document.getElementById('bottom-volume-slider')];
volumeSliders.forEach(slider => {
  if (slider) {
    slider.addEventListener('input', (e) => {
      currentVolume = parseInt(e.target.value, 10);
      localStorage.setItem('nnl_classroom_volume', currentVolume);
      updateVolumeUI();
      applyVolumeToIframe();
    });
  }
});

const volumeMuteBtns = [document.getElementById('bottom-volume-mute-btn')];
volumeMuteBtns.forEach(btn => {
  if (btn) {
    btn.addEventListener('click', () => {
      if (currentVolume > 0) {
        localStorage.setItem('nnl_classroom_prev_volume', currentVolume);
        currentVolume = 0;
      } else {
        const prev = parseInt(localStorage.getItem('nnl_classroom_prev_volume') || '80', 10);
        currentVolume = prev > 0 ? prev : 80;
      }
      localStorage.setItem('nnl_classroom_volume', currentVolume);
      updateVolumeUI();
      applyVolumeToIframe();
    });
  }
});

// Sidebar tabs removed, no click listeners needed
// Initialize volume UI
updateVolumeUI();

if (headerRewindPrevBtn) {
  headerRewindPrevBtn.addEventListener('click', () => {
    const val = parseInt(timelineSlider.value, 10);
    if (val > 0) seekToSliderValue(val - 1);
  });
}

if (headerRewindNextBtn) {
  headerRewindNextBtn.addEventListener('click', () => {
    const val = parseInt(timelineSlider.value, 10);
    if (val < currentTimelineSlides.length) seekToSliderValue(val + 1);
  });
}

// Old headerFullscreenBtn block removed — fullscreen now lives in #bottom-fullscreen-btn (see below)

// Sidebar collapse / expand
function toggleSidebar(forceCollapsed) {
  const sidebar = document.getElementById('timeline-sidebar');
  if (!sidebar) return;
  const shouldCollapse = forceCollapsed !== undefined
    ? forceCollapsed
    : !sidebar.classList.contains('collapsed');
  sidebar.classList.toggle('collapsed', shouldCollapse);
  localStorage.setItem('nnl_sidebar_collapsed', shouldCollapse ? '1' : '0');
  // Flip the pull-tab arrow: points right when collapsed (open), left when expanded (close)
  if (toggleSidebarBtn) {
    const icon = document.getElementById('sidebar-pull-icon');
    if (icon) {
      icon.querySelector('path').setAttribute('d',
        shouldCollapse
          ? 'M9 5l7 7-7 7'    // >
          : 'M15 19l-7-7 7-7' // <
      );
    }
    toggleSidebarBtn.classList.toggle('collapsed', shouldCollapse);
  }
  // Collapse bars when sidebar closes (full immersive view); restore when it opens
  clearTimeout(barsHideTimerId);
  if (shouldCollapse) {
    hideClassroomBars();
  } else {
    showClassroomBars();
  }
}

if (toggleSidebarBtn) {
  toggleSidebarBtn.addEventListener('click', () => toggleSidebar());
}
// No separate close-sidebar-btn anymore — pull-tab handles both open and close

// Fullscreen toggle handler (fullscreen whole classroom view cleanly without cropping)
function toggleClassroomFullscreen() {
  const target = document.getElementById('classroom-viewer') || document.documentElement;
  if (!document.fullscreenElement) {
    if (target.requestFullscreen) {
      target.requestFullscreen().catch(err => console.error('Fullscreen error:', err));
    }
  } else {
    if (document.exitFullscreen) {
      document.exitFullscreen().catch(err => console.error('Exit fullscreen error:', err));
    }
  }
}
if (headerFullscreenBtn) {
  headerFullscreenBtn.addEventListener('click', toggleClassroomFullscreen);
}
if (bottomFullscreenBtn) {
  bottomFullscreenBtn.addEventListener('click', toggleClassroomFullscreen);
}

// Clean fullscreen listener: toggle icon & label without cropping the video
document.addEventListener('fullscreenchange', () => {
  const isFullscreen = !!document.fullscreenElement;
  const label = document.getElementById('fullscreen-btn-label');
  const icon = document.getElementById('fullscreen-action-icon');
  
  if (label) {
    label.textContent = isFullscreen ? 'Exit Fullscreen' : 'Fullscreen';
  }
  if (headerFullscreenBtn) {
    headerFullscreenBtn.title = isFullscreen ? 'Exit Fullscreen' : 'Fullscreen';
  }
  if (icon) {
    if (isFullscreen) {
      icon.innerHTML = '<path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3"/>';
    } else {
      icon.innerHTML = '<path d="M4 8V5a1 1 0 011-1h3m8 0h3a1 1 0 011 1v3m0 8v3a1 1 0 01-1 1h-3m-8 0H5a1 1 0 01-1-1v-3"></path>';
    }
  }
  if (headerFullscreenBtn) {
    headerFullscreenBtn.classList.toggle('btn-active', isFullscreen);
  }
});

if (clearTimelineBtn) {
  clearTimelineBtn.addEventListener('click', async () => {
    if (await showCustomConfirm('Are you sure you want to clear all captured slides for this class?', 'Clear Timeline', true)) {
      currentTimelineSlides = [];
      
      // Clear from localStorage
      if (currentMeetingId) {
        clearSlidesFromLocalStorage(currentMeetingId);
        console.log(`Cleared all localStorage records for meeting: ${currentMeetingId}`);
      }

      // Exit rewind mode
      inRewindMode = false;
      currentSelectedSlideTimestamp = null;
      
      // Render and update
      renderTimeline();
      updateTimelineSlider();
    }
  });
}

// Seek Slider and Navigation Controls listeners
if (timelineSlider) {
  timelineSlider.addEventListener('input', (e) => {
    seekToSliderValue(parseInt(e.target.value, 10));
  });
}

if (liveIndicatorBtn) {
  liveIndicatorBtn.addEventListener('click', () => {
    seekToSliderValue(currentTimelineSlides.length);
  });
}

if (rewindPrevBtn) {
  rewindPrevBtn.addEventListener('click', () => {
    const val = parseInt(timelineSlider.value, 10);
    if (val > 0) seekToSliderValue(val - 1);
  });
}

if (rewindNextBtn) {
  rewindNextBtn.addEventListener('click', () => {
    const val = parseInt(timelineSlider.value, 10);
    if (val < currentTimelineSlides.length) seekToSliderValue(val + 1);
  });
}

// Clicking the overlay image expands it in the Lightbox modal
if (rewindImg) {
  rewindImg.addEventListener('click', () => {
    if (inRewindMode && currentSelectedSlideTimestamp !== null) {
      const slide = currentTimelineSlides.find(s => s.timestamp === currentSelectedSlideTimestamp);
      if (slide) {
        lightboxImg.src = slide.imgSrc;
        lightboxTime.textContent = `Captured at ${slide.time}`;
        lightboxModal.classList.remove('hide');
      }
    }
  });
}

// Timeline sidebar item click listener: seeks player directly to that slide snapshot
timelineList.addEventListener('click', (e) => {
  const item = e.target.closest('.timeline-item');
  if (!item) return;

  const timestamp = parseInt(item.getAttribute('data-timestamp'), 10);
  const slide = currentTimelineSlides.find(s => s.timestamp === timestamp);
  if (!slide) return;

  inRewindMode = true;
  currentSelectedSlideTimestamp = slide.timestamp;
  updateTimelineSlider();
});

// Lightbox modal close listeners
closeLightbox.addEventListener('click', () => {
  lightboxModal.classList.add('hide');
});

lightboxModal.addEventListener('click', (e) => {
  if (e.target === lightboxModal) {
    lightboxModal.classList.add('hide');
  }
});

// Download slide snapshot
downloadSlideBtn.addEventListener('click', () => {
  const src = lightboxImg.src;
  if (!src) return;

  const a = document.createElement('a');
  a.href = src;
  a.download = `NNL_Slide_Snapshot_${lightboxTime.textContent.replace(/[^a-zA-Z0-9]/g, '_')}.jpg`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
});

// 6-Digit Individual OTP Input Boxes Management
// 6-Digit Individual OTP Input Boxes Management with Running Glow & Morphing
let otpGlowTimeout = null;
let otpGlowStartedAt = 0;

function resetOtpMorphState() {
  const container = document.getElementById('otp-boxes-container');
  const singleBox = document.getElementById('otp-single-box');
  const headerNormal = document.getElementById('otp-header-normal');
  const headerVerified = document.getElementById('otp-header-verified');
  const actionsContainer = document.getElementById('otp-actions-container');

  otpGlowStartedAt = 0;
  if (otpGlowTimeout) {
    clearTimeout(otpGlowTimeout);
    otpGlowTimeout = null;
  }
  if (container) {
    container.classList.remove('running-glow', 'error-shake', 'hide');
  }
  if (singleBox) {
    singleBox.classList.add('hide');
  }
  if (headerNormal) {
    headerNormal.classList.remove('hide');
  }
  if (headerVerified) {
    headerVerified.classList.add('hide');
  }
  if (actionsContainer) {
    actionsContainer.classList.remove('hide');
  }
}

function initOtpBoxes() {
  const boxes = Array.from(document.querySelectorAll('.otp-box'));
  const hiddenOtp = document.getElementById('otp-input');
  if (!boxes.length) return;

  function syncOtpValue() {
    const val = boxes.map(b => b.value).join('');
    if (hiddenOtp) hiddenOtp.value = val;
    return val;
  }

  function handleCompleteOtp(fullOtp) {
    if (fullOtp.length !== 6) return;
    const isApkShell = document.body.classList.contains('apk-shell-active');
    const container = document.getElementById('otp-boxes-container');
    if (container) {
      container.classList.remove('running-glow', 'error-shake');
      void container.offsetWidth; // re-flow
      container.classList.add('running-glow');
      otpGlowStartedAt = Date.now();
    }

    if (otpGlowTimeout) clearTimeout(otpGlowTimeout);
    otpGlowTimeout = setTimeout(() => {
      otpForm.dispatchEvent(new Event('submit', { cancelable: true }));
    }, isApkShell ? 320 : 550);
  }

  // Universal Full-OTP distributor (Handles paste, Samsung keyboard strip, SMS auto-fetch & multi-char autofill)
  function fillFullOtp(text) {
    if (!text) return;
    const digits = String(text).replace(/\D/g, '').slice(0, 6);
    if (!digits) return;

    const applyDigitVisuals = () => {
      digits.split('').forEach((d, i) => {
        if (boxes[i]) {
          boxes[i].value = d;
          boxes[i].style.setProperty('--i', i);
          try { boxes[i].setSelectionRange(0, 0); } catch (_) {}
          boxes[i].classList.remove('filled');
        }
      });
      const container = document.getElementById('otp-boxes-container');
      if (container) void container.offsetWidth;
      digits.split('').forEach((_, i) => {
        if (boxes[i]) {
          void boxes[i].offsetWidth;
          boxes[i].classList.add('filled');
        }
      });
    };

    applyDigitVisuals();
    // Re-sync after Samsung Keyboard / Chromium autofill paint cycle so box 0 always animates identically
    requestAnimationFrame(() => applyDigitVisuals());

    const fullVal = syncOtpValue();
    if (digits.length === 6) {
      boxes.forEach((b) => {
        try { b.setSelectionRange(0, 0); } catch (_) {}
        b.blur();
      });
      setTimeout(() => {
        boxes.forEach((b) => b.blur());
        if (document.activeElement && document.activeElement.blur) {
          document.activeElement.blur();
        }
      }, 50);
      if (window.getSelection) {
        try { window.getSelection().removeAllRanges(); } catch (_) {}
      }
      if (document.activeElement && document.activeElement.blur) {
        document.activeElement.blur();
      }
      handleCompleteOtp(fullVal);
    } else {
      const targetIdx = Math.min(digits.length, boxes.length - 1);
      if (boxes[targetIdx]) boxes[targetIdx].focus();
    }
  }

  // Expose global SMS Auto-Fetch receiver for Android Bridge & WebOTP
  window.__nnlReceiveSmsOtp = fillFullOtp;

  const autoOtpCheckbox = document.getElementById('auto-otp-checkbox');
  const readAutoOtpPref = () => {
    try { return localStorage.getItem('nnl_auto_otp_login') !== 'false'; } catch { return true; }
  };
  window.__nnlAutoOtpEnabled = readAutoOtpPref();
  if (autoOtpCheckbox) {
    autoOtpCheckbox.checked = window.__nnlAutoOtpEnabled;
    autoOtpCheckbox.addEventListener('change', () => {
      window.__nnlAutoOtpEnabled = Boolean(autoOtpCheckbox.checked);
      try { localStorage.setItem('nnl_auto_otp_login', window.__nnlAutoOtpEnabled ? 'true' : 'false'); } catch {}
      if (window.__nnlAutoOtpEnabled && window.AndroidAuthBridge?.requestSmsPermission) {
        try { window.AndroidAuthBridge.requestSmsPermission(); } catch (_) {}
      } else if (!window.__nnlAutoOtpEnabled && window.AndroidAuthBridge?.stopSmsOtpListener) {
        try { window.AndroidAuthBridge.stopSmsOtpListener(); } catch (_) {}
      }
    });
  }

  boxes.forEach((box, index) => {
    box.style.setProperty('--i', index);

    box.addEventListener('input', () => {
      const raw = box.value.replace(/\D/g, '');
      // When Android keyboard pastes or autofills, it inserts multi-char string into single box
      if (raw.length > 1) {
        fillFullOtp(raw);
        return;
      }

      box.value = raw ? raw[raw.length - 1] : '';

      if (box.value) {
        box.classList.add('filled');
        if (index < boxes.length - 1) {
          boxes[index + 1].focus();
        }
      } else {
        box.classList.remove('filled');
      }

      const fullOtp = syncOtpValue();
      if (fullOtp.length === 6) {
        boxes.forEach(b => {
          b.blur();
        });
        if (window.getSelection) {
          try { window.getSelection().removeAllRanges(); } catch (_) {}
        }
        if (document.activeElement && document.activeElement.blur) {
          document.activeElement.blur();
        }
        handleCompleteOtp(fullOtp);
      } else {
        if (otpGlowTimeout) {
          clearTimeout(otpGlowTimeout);
          otpGlowTimeout = null;
        }
        const container = document.getElementById('otp-boxes-container');
        if (container) container.classList.remove('running-glow');
      }
    });

    box.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace') {
        if (!box.value && index > 0) {
          boxes[index - 1].focus();
          boxes[index - 1].value = '';
          boxes[index - 1].classList.remove('filled');
          syncOtpValue();
        } else {
          box.value = '';
          box.classList.remove('filled');
          syncOtpValue();
        }
        if (otpGlowTimeout) {
          clearTimeout(otpGlowTimeout);
          otpGlowTimeout = null;
        }
        const container = document.getElementById('otp-boxes-container');
        if (container) container.classList.remove('running-glow');
      } else if (e.key === 'ArrowLeft' && index > 0) {
        boxes[index - 1].focus();
      } else if (e.key === 'ArrowRight' && index < boxes.length - 1) {
        boxes[index + 1].focus();
      }
    });

    box.addEventListener('paste', (e) => {
      e.preventDefault();
      const pasteData = (e.clipboardData || window.clipboardData)?.getData('text') || '';
      fillFullOtp(pasteData);
    });

    box.addEventListener('focus', () => {
      box.select();
    });
  });

  const otpBoxContainer = document.getElementById('otp-boxes-container');
  if (otpBoxContainer) {
    otpBoxContainer.addEventListener('paste', (e) => {
      e.preventDefault();
      const pasteData = (e.clipboardData || window.clipboardData)?.getData('text') || '';
      fillFullOtp(pasteData);
    });
  }

  // Modern W3C WebOTP + Native Android SMS Auto-Login (respects user toggle)
  function startWebOtpAutoFetch() {
    if (window.__nnlAutoOtpEnabled === false) return;
    try {
      if (window.AndroidAuthBridge && typeof window.AndroidAuthBridge.requestSmsPermission === 'function') {
        window.AndroidAuthBridge.requestSmsPermission();
      }
    } catch (_) {}

    if (typeof window !== 'undefined' && 'OTPCredential' in window && navigator.credentials) {
      try {
        const ac = new AbortController();
        window.__nnlOtpAbort = ac;
        navigator.credentials.get({
          otp: { transport: ['sms'] },
          signal: ac.signal
        }).then(content => {
          if (content && content.code) {
            fillFullOtp(content.code);
          }
        }).catch(() => {});
      } catch (_) {}
    }
  }
  window.__nnlStartOtpAutoFetch = startWebOtpAutoFetch;
}

function clearOtpBoxes() {
  resetOtpMorphState();
  const boxes = document.querySelectorAll('.otp-box');
  boxes.forEach((b, idx) => {
    b.value = '';
    b.classList.remove('filled');
    b.style.setProperty('--i', idx);
  });
  const hiddenOtp = document.getElementById('otp-input');
  if (hiddenOtp) hiddenOtp.value = '';
}

// Initialize OTP boxes immediately
initOtpBoxes();

export function enterGuestMode() {
  enterGuestAccess();
  checkLoginState();
}

window.__nnlEnterGuestMode = enterGuestMode;

const guestBtn = document.getElementById('guest-access-btn');
if (guestBtn) {
  guestBtn.addEventListener('click', (e) => {
    e.preventDefault();
    enterGuestMode();
  });
}

// Handle Login request (Send OTP)
phoneForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert();
  const phone = phoneInput.value.trim();

  if (phone.length !== 10 || isNaN(phone)) {
    showAlert('Please enter a valid 10-digit mobile number.');
    return;
  }

  const sendBtn = document.getElementById('send-otp-btn');
  const originalBtnText = sendBtn.innerHTML;
  sendBtn.disabled = true;
  sendBtn.innerHTML = '<div class="spinner"></div> Sending...';

  try {
    const response = await fetch(`${API_BASE}/auth/v2/login/otp/send/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        isdCode: 91,
        mobile: phone,
        send_on: 1
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(extractErrorMessage(data, 'Failed to send OTP. Please try again.'));
    }

    // Save token and transition UI
    flowToken = data.token || data.data?.token || '';
    if (!flowToken) {
      flowToken = 'DIRECT_VALIDATION';
    }
    sessionStorage.setItem('nnl_flow_token', flowToken);

    localStorage.setItem('nnl_temp_phone', phone);

    phoneStep.classList.add('hide');
    otpStep.classList.remove('hide');
    clearOtpBoxes();
    const firstOtpBox = document.querySelector('.otp-box');
    if (firstOtpBox) firstOtpBox.focus();
    if (typeof window.__nnlStartOtpAutoFetch === 'function') {
      window.__nnlStartOtpAutoFetch();
    }

  } catch (error) {
    console.error('Send OTP Error:', error);
    showAlert(error.message || 'Failed to request OTP. Ensure your number is registered.');
  } finally {
    sendBtn.disabled = false;
    sendBtn.innerHTML = originalBtnText;
  }
});

// Handle Verification request (Validate OTP)
otpForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  clearAlert();
  const otp = otpInput.value.trim();
  const phone = localStorage.getItem('nnl_temp_phone');
  const deviceId = getOrCreateDeviceId();

  if (otp.length !== 6 || isNaN(otp)) {
    showAlert('Please enter a valid 6-digit OTP.');
    return;
  }

  const verifyBtn = document.getElementById('verify-otp-btn');
  const originalBtnText = verifyBtn.innerHTML;
  verifyBtn.disabled = true;
  verifyBtn.innerHTML = '<span class="btn-spinner" style="width:14px;height:14px;border:2px solid rgba(255,255,255,0.3);border-top-color:#fff;border-radius:50%;display:inline-block;animation:apkSpin 0.7s linear infinite;margin-right:8px;vertical-align:middle;flex-shrink:0;"></span><span>Logging in...</span>';

  const isApkShell = document.body.classList.contains('apk-shell-active');
  const otpContainer = document.getElementById('otp-boxes-container');
  if (isApkShell && otpContainer && !otpContainer.classList.contains('running-glow')) {
    otpContainer.classList.remove('error-shake');
    otpContainer.classList.add('running-glow');
    otpGlowStartedAt = Date.now();
  }

  const ua = navigator.userAgent || '';
  const isAndroidEnv = /Android/i.test(ua) || Boolean(window.__NNL_ANDROID_APK__);
  const isTabletScreen = isAndroidEnv && (!/Mobile/i.test(ua) || Math.min(window.screen?.width || 0, window.screen?.height || 0) >= 600);
  const resolvedDeviceName = isTabletScreen ? 'Android Tablet' : (isAndroidEnv ? 'Android Mobile' : 'Web Browser');

  try {
    const response = await fetch(`${API_BASE}/auth/login/otp/validate/`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      },
      body: JSON.stringify({
        code: otp,
        device_id: deviceId,
        device_name: resolvedDeviceName,
        force_login: true,
        token: flowToken || sessionStorage.getItem('nnl_flow_token') || ''
      })
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(extractErrorMessage(data, 'OTP verification failed. Check the code.'));
    }

    // Capture token
    const tokenData = data.data || data;
    const token = tokenData.access || tokenData.access_token || tokenData.token;
    const refreshToken = tokenData.refresh || tokenData.refresh_token || '';

    if (!token) {
      throw new Error('Authentication succeeded but no access token was returned.');
    }

    // Store session and reset stale auth-expiry flags
    window.__nnlDashboardAuthExpired = false;
    classesFetched = false;
    lastRenderedDashboardSig = '';
    setAuthenticatedSession({ accessToken: token, refreshToken, phone });
    persistApkSession();

    // Hold revolving laser animation on OTP boxes for a full 3 seconds before granting entry
    if (otpGlowStartedAt > 0) {
      const elapsed = Date.now() - otpGlowStartedAt;
      if (elapsed < 3000) {
        await new Promise(r => setTimeout(r, 3000 - elapsed));
      }
    }

    const container = document.getElementById('otp-boxes-container');
    const singleBox = document.getElementById('otp-single-box');
    const headerNormal = document.getElementById('otp-header-normal');
    const headerVerified = document.getElementById('otp-header-verified');
    const actionsContainer = document.getElementById('otp-actions-container');

    if (container) {
      container.classList.remove('running-glow');
      container.classList.add('morphing-out');
    }
    if (actionsContainer) actionsContainer.classList.add('hide');

    await new Promise(r => setTimeout(r, 200));

    if (container) container.classList.add('hide');
    if (headerNormal) headerNormal.classList.add('hide');
    if (headerVerified) headerVerified.classList.remove('hide');
    if (singleBox) singleBox.classList.remove('hide');

    // Display green tick button briefly, then grant entry
    await new Promise(r => setTimeout(r, 450));

    // Clear inputs and transition
    clearOtpBoxes();
    phoneInput.value = '';
    otpStep.classList.add('hide');
    phoneStep.classList.remove('hide');

    checkLoginState();

  } catch (error) {
    console.error('Verify OTP Error:', error);
    const container = document.getElementById('otp-boxes-container');
    if (container) {
      container.classList.remove('morphing-out', 'running-glow');
      container.classList.add('error-shake');
      setTimeout(() => {
        container.classList.remove('error-shake');
        clearOtpBoxes();
        const firstBox = document.querySelector('.otp-box');
        if (firstBox) firstBox.focus();
      }, 550);
    }
    showAlert(error.message || 'OTP verification failed. Please try again.');
  } finally {
    verifyBtn.disabled = false;
    verifyBtn.innerHTML = originalBtnText;
  }
});

// Resend OTP button handler
const resendOtpBtn = document.getElementById('resend-otp-btn');
if (resendOtpBtn) {
  resendOtpBtn.addEventListener('click', async () => {
    const phone = localStorage.getItem('nnl_temp_phone') || phoneInput.value.trim();
    if (!phone) {
      showAlert('No phone number found to resend OTP.');
      return;
    }
    clearAlert();
    const originalText = resendOtpBtn.textContent;
    resendOtpBtn.textContent = 'Sending...';
    resendOtpBtn.disabled = true;

    try {
      const response = await fetch(`${API_BASE}/auth/v2/login/otp/send/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ isdCode: 91, mobile: phone, send_on: 1 })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(extractErrorMessage(data, 'Could not resend OTP.'));
      }
      flowToken = data.token || data.data?.token || '';
      if (flowToken) sessionStorage.setItem('nnl_flow_token', flowToken);
      showAlert('OTP resent successfully!', 'success');
      clearOtpBoxes();
      const firstBox = document.querySelector('.otp-box');
      if (firstBox) firstBox.focus();
    } catch (err) {
      showAlert(err.message || 'Failed to resend OTP.');
    } finally {
      resendOtpBtn.textContent = originalText;
      resendOtpBtn.disabled = false;
    }
  });
}

// Back to phone / Change number handler
const backToPhoneBtn = document.getElementById('back-to-phone-btn');
if (backToPhoneBtn) {
  backToPhoneBtn.addEventListener('click', () => {
    clearAlert();
    clearOtpBoxes();
    otpStep.classList.add('hide');
    phoneStep.classList.remove('hide');
    phoneInput.focus();
  });
}


// Silent token refresh — call /api/auth/token/refresh/ with the stored refresh token.
// Returns true if a new access token was successfully obtained and stored.
async function refreshAccessToken() {
  const newToken = await sharedRefreshAccessToken();
  if (!newToken) return false;
  persistApkSession();
  console.log('Access token refreshed silently.');
  return true;
}

// Logout handler
function handleLogout() {
  window.__nnlDashboardAuthExpired = false;
  classesFetched = false;
  lastRenderedDashboardSig = '';
  classesData = [];
  clearAllAuthSession({ markExplicitLogout: true });
  clearApkSession();
  // Keep nnl_phone to make re-login easier, unless it was a Guest session!
  const ph = localStorage.getItem('nnl_phone');
  if (ph === 'Guest User' || ph === 'Guest Student') {
    localStorage.removeItem('nnl_phone');
  }
  clearAlert();
  const dAlert = document.getElementById('dashboard-alert-container');
  if (dAlert) {
    dAlert.innerHTML = '';
    dAlert.classList.add('hide');
  }
  try { window.history.replaceState(null, '', '/'); } catch {}
  checkLoginState();
}

if (typeof window !== 'undefined') {
  window.__nnlGoToMobileLogin = () => {
    handleLogout();
    try { phoneInput?.focus(); } catch {}
  };
}

logoutBtn.addEventListener('click', handleLogout);

// Tab Navigation handlers
const navTabElements = {
  live: tabLive,
  upcoming: tabUpcoming,
  subjects: tabSubjects,
  notes: tabNotes,
  tests: tabTests
};

function setActiveTabNav(tabName) {
  activeTab = tabName;
  Object.keys(navTabElements).forEach(k => {
    const el = navTabElements[k];
    if (el) {
      if (k === tabName) el.classList.add('active');
      else el.classList.remove('active');
    }
  });

  const cwSection = document.getElementById('continue-watching-section');
  const datePickerWrap = document.getElementById('apk-date-picker-wrap');
  if (tabName === 'live') {
    if (datePickerWrap) datePickerWrap.classList.remove('hide');
    renderContinueWatchingSection();
  } else {
    if (cwSection) {
      cwSection.classList.add('hide');
      cwSection.style.display = 'none';
    }
    if (datePickerWrap) datePickerWrap.classList.add('hide');
  }

  // Hide live classes section when away from the live tab
  if (liveNowSection && tabName !== 'live') {
    liveNowSection.classList.add('hide');
  }
  // Hide the tomorrow upcoming sidebar whenever we switch away from the live tab
  const sidebarEl = document.getElementById('schedule-sidebar');
  if (sidebarEl) {
    sidebarEl.style.display = tabName === 'live' ? '' : 'none';
  }
}

if (tabLive) {
  tabLive.addEventListener('click', () => {
    setActiveTabNav('live');
    loadDashboard();
  });
}

if (tabSubjects) {
  tabSubjects.addEventListener('click', () => {
    setActiveTabNav('subjects');
    loadDashboard();
  });
}

if (tabNotes) {
  tabNotes.addEventListener('click', (e) => {
    e.preventDefault();
    window.location.href = '/notes.html';
  });
}

const tabVideos = document.getElementById('tab-videos');
if (tabVideos) {
  tabVideos.addEventListener('click', (e) => {
    e.preventDefault();
    window.location.href = '/all-videos.html';
  });
}

if (tabTests) {
  tabTests.addEventListener('click', (e) => {
    e.preventDefault();
    window.location.href = '/tests.html';
  });
}

// Refetch button & pull-down-to-refresh handler (spins ONLY the indicator, no screen-blocking animation)
window.__nnlPullRefresh = () => loadDashboard(true, true);
[refetchBtn, document.getElementById('home-web-refresh-btn')].forEach((btnEl) => {
  if (!btnEl) return;
  btnEl.addEventListener('click', () => {
    btnEl.classList.add('spinning');
    btnEl.disabled = true;
    const minSpinPromise = new Promise(resolve => setTimeout(resolve, 600));
    loadDashboard(true, true).finally(() => {
      minSpinPromise.finally(() => {
        btnEl.classList.remove('spinning');
        btnEl.disabled = false;
      });
    });
  });
});

// Header logo click handler (act as Home/Refresh button)
const headerLogo = document.getElementById('header-logo');
if (headerLogo) {
  headerLogo.addEventListener('click', () => {
    // If classroom viewer is open, exit the classroom and return to dashboard
    if (classroomViewer && !classroomViewer.classList.contains('hide')) {
      exitClassroom();
    } else {
      // Otherwise, refresh dashboard classes
      loadDashboard();
    }
  });
}

// ─── Nightingale Redesign Scripts ───────────────────────────────────────

let activeBatch = localStorage.getItem('nnl_active_batch');
const VALID_INIT_BATCHES = ['Red Sapphire (Hinglish)', 'Blue Sapphire (Hinglish)', 'Red Sapphire (English)', 'Fast Track'];
if (!activeBatch || !VALID_INIT_BATCHES.includes(activeBatch)) {
  if (activeBatch && activeBatch.toUpperCase().includes('ENGLISH')) {
    activeBatch = 'Red Sapphire (English)';
  } else if (activeBatch && activeBatch.toUpperCase().includes('BLUE')) {
    activeBatch = 'Blue Sapphire (Hinglish)';
  } else if (activeBatch && activeBatch.toUpperCase().includes('FAST')) {
    activeBatch = 'Fast Track';
  } else {
    activeBatch = 'Red Sapphire (Hinglish)';
  }
  localStorage.setItem('nnl_active_batch', activeBatch);
}

function updateFavicon() {
  try {
    let link = document.querySelector("link[rel~='icon']");
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.getElementsByTagName('head')[0].appendChild(link);
    }
    link.type = 'image/svg+xml';
    link.href = '/favicon.svg';
  } catch (e) {
    console.warn('Favicon update failed:', e);
  }
}

function initTweaksPanel() {
  const colorDots = document.querySelectorAll('.cyber-tweaks-widget .color-dot');
  colorDots.forEach(dot => {
    dot.addEventListener('click', (e) => {
      colorDots.forEach(d => d.classList.remove('active'));
      dot.classList.add('active');
      const color = dot.getAttribute('data-color');
      
      // Remove old classes
      document.body.classList.remove('tweak-cyan-mode', 'tweak-amber-mode', 'tweak-emerald-mode');
      localStorage.setItem('nnl_tweak_color', color);
      
      if (color === 'cyan') document.body.classList.add('tweak-cyan-mode');
      else if (color === 'amber') document.body.classList.add('tweak-amber-mode');
      else if (color === 'emerald') document.body.classList.add('tweak-emerald-mode');
      
      updateFavicon();
    });
  });
  
  // Restore saved color tweak
  const savedColor = localStorage.getItem('nnl_tweak_color') || 'pink';
  const activeDot = document.querySelector(`.cyber-tweaks-widget .color-dot[data-color="${savedColor}"]`);
  if (activeDot) {
    activeDot.click();
  }
  
  // Toggle ambient glow
  const toggleGlowBtn = document.getElementById('toggle-ambient-glow');
  if (toggleGlowBtn) {
    const savedGlow = localStorage.getItem('nnl_tweak_glow') !== 'false';
    if (!savedGlow) {
      toggleGlowBtn.classList.remove('active');
      toggleGlowBtn.textContent = 'OFF';
      document.body.classList.add('tweak-no-glow');
    }
    
    toggleGlowBtn.addEventListener('click', () => {
      const active = toggleGlowBtn.classList.toggle('active');
      toggleGlowBtn.textContent = active ? 'ON' : 'OFF';
      localStorage.setItem('nnl_tweak_glow', active ? 'true' : 'false');
      if (active) {
        document.body.classList.remove('tweak-no-glow');
      } else {
        document.body.classList.add('tweak-no-glow');
      }
    });
  }
  
  // Toggle scanlines
  const toggleScanlinesBtn = document.getElementById('toggle-scanlines');
  if (toggleScanlinesBtn) {
    const savedScanlines = localStorage.getItem('nnl_tweak_scanlines') !== 'false';
    if (!savedScanlines) {
      toggleScanlinesBtn.classList.remove('active');
      toggleScanlinesBtn.textContent = 'OFF';
      document.body.classList.add('tweak-no-scanlines');
    }
    
    toggleScanlinesBtn.addEventListener('click', () => {
      const active = toggleScanlinesBtn.classList.toggle('active');
      toggleScanlinesBtn.textContent = active ? 'ON' : 'OFF';
      localStorage.setItem('nnl_tweak_scanlines', active ? 'true' : 'false');
      if (active) {
        document.body.classList.remove('tweak-no-scanlines');
      } else {
        document.body.classList.add('tweak-no-scanlines');
      }
    });
  }
  
  // Toggle tweaks panel open/close
  const toggleBtn = document.getElementById('tweak-panel-toggle-btn');
  const tweaksWidget = document.querySelector('.cyber-tweaks-widget');
  if (toggleBtn && tweaksWidget) {
    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      tweaksWidget.classList.toggle('open');
    });
    
    // Close tweaks widget if clicking outside
    document.addEventListener('click', (e) => {
      if (!tweaksWidget.contains(e.target) && e.target !== toggleBtn && !toggleBtn.contains(e.target)) {
        tweaksWidget.classList.remove('open');
      }
    });
  }
}

// ── Explicit Sapphire Batches (Locked to Hinglish in APK flavor) ──
const ALLOWED_SAPPHIRE_BATCHES = IS_HINGLISH_APK
  ? ['Red Sapphire (Hinglish)', 'Blue Sapphire (Hinglish)', 'Red Sapphire (English)', 'Fast Track']
  : ['Red Sapphire (Hinglish)', 'Red Sapphire (English)'];

async function fetchAndSyncUserBatches() {
  renderBatchSelector();
}

function getCleanBatchName(batch) {
  if (!batch) return 'Red Sapphire (Hinglish)';
  const u = batch.toUpperCase();
  if (u.includes('BLUE')) return 'Blue Sapphire (Hinglish)';
  if (u.includes('FAST')) return 'Fast Track';
  if (u.includes('ENGLISH')) return 'Red Sapphire (English)';
  return 'Red Sapphire (Hinglish)';
}

function renderBatchSelector() {
  const dropdown = document.getElementById('header-batch-dropdown');
  const label = document.getElementById('current-batch-label');
  if (!dropdown) return;

  const batches = ALLOWED_SAPPHIRE_BATCHES;

  // Ensure activeBatch is valid
  if (!batches.includes(activeBatch)) {
    if (activeBatch && activeBatch.toUpperCase().includes('ENGLISH')) {
      activeBatch = 'Red Sapphire (English)';
    } else {
      activeBatch = 'Red Sapphire (Hinglish)';
    }
    localStorage.setItem('nnl_active_batch', activeBatch);
  }
  
  // Update the label in the header button
  if (label) {
    label.textContent = getCleanBatchName(activeBatch);
  }
  
  // Build dropdown items
  dropdown.innerHTML = batches.map(batch => {
    const isActive = batch === activeBatch;
    return `
      <button class="dropdown-item ${isActive ? 'active' : ''}" data-batch="${batch}">
        ${getCleanBatchName(batch)}
      </button>
    `;
  }).join('');
  
  // Bind click listeners to dropdown items
  const items = dropdown.querySelectorAll('.dropdown-item');
  items.forEach(item => {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      activeBatch = item.getAttribute('data-batch');
      localStorage.setItem('nnl_active_batch', activeBatch);
      
      // Update label
      if (label) label.textContent = getCleanBatchName(activeBatch);
      
      // Update active classes inside dropdown
      dropdown.querySelectorAll('.dropdown-item').forEach(btn => btn.classList.remove('active'));
      item.classList.add('active');
      
      // Close dropdown
      dropdown.classList.add('hide');
      
      // Rerender depending on active tab
      if (activeTab === 'subjects' || activeTab === 'tests' || activeTab === 'notes') {
        renderSubjectLibrary();
      } else if (activeTab === 'recordings') {
        renderRecordings();
      } else {
        renderClasses(classesData);
        loadDashboard(true, true);
      }
    });
  });
}

function initBatchSelection() {
  let savedBatch = localStorage.getItem('nnl_active_batch');
  if (!savedBatch || !ALLOWED_SAPPHIRE_BATCHES.includes(savedBatch)) {
    if (savedBatch && savedBatch.toUpperCase().includes('ENGLISH')) {
      savedBatch = 'Red Sapphire (English)';
    } else {
      savedBatch = 'Red Sapphire (Hinglish)';
    }
    localStorage.setItem('nnl_active_batch', savedBatch);
  }
  activeBatch = savedBatch;
  
  // Render batch selector dropdown instantly on load
  renderBatchSelector();

  window.__nnlSelectBatch = (chosen) => {
    const item = document.querySelector(`#header-batch-dropdown .dropdown-item[data-batch="${chosen}"]`);
    if (item) {
      item.click();
    } else {
      activeBatch = chosen;
      try { localStorage.setItem('nnl_active_batch', activeBatch); } catch {}
      renderBatchSelector();
      if (activeTab === 'subjects' || activeTab === 'tests' || activeTab === 'notes') {
        renderSubjectLibrary();
      } else if (activeTab === 'recordings') {
        renderRecordings();
      } else {
        renderClasses(classesData);
        loadDashboard(true, true);
      }
    }
  };
  
  const batchBtn = document.getElementById('header-batch-btn');
  const dropdown = document.getElementById('header-batch-dropdown');
  if (batchBtn && dropdown) {
    batchBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.classList.toggle('hide');
    });
    
    // Close dropdown when clicking outside
    document.addEventListener('click', () => {
      dropdown.classList.add('hide');
    });
  }
}






// --- Full-screen Preloader State Management ---
let bgLoaded = true;
let classesFetched = false;

function hidePreloader() {
  const preloader = document.getElementById('app-preloader');
  if (preloader && !preloader.classList.contains('fade-out')) {
    preloader.classList.add('fade-out');
    setTimeout(() => {
      if (preloader.parentNode) preloader.remove();
    }, 600);
  }
}

function checkPreloaderCompletion() {
  const token = localStorage.getItem('nnl_access_token');
  const needsClassesFetch = !!token;
  
  if (!needsClassesFetch || classesFetched) {
    hidePreloader();
  }
}

// Absolute safety net: FORCE-REMOVE preloader after 2 seconds no matter what
setTimeout(hidePreloader, 2000);

function initHubButtons() {
  document.getElementById('hub-btn-saarthi')?.addEventListener('click', () => {
    window.location.href = '/saarthi.html';
  });
  document.getElementById('hub-btn-myspace')?.addEventListener('click', () => {
    window.location.href = '/saved.html';
  });
  document.getElementById('hub-btn-scheduled')?.addEventListener('click', () => {
    const picker = document.getElementById('apk-date-picker-wrap');
    if (picker) {
      picker.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
  document.getElementById('hub-btn-resume')?.addEventListener('click', () => {
    const resumeBtn = document.querySelector('.continue-watching-resume-btn, .continue-watching-card');
    if (resumeBtn) {
      resumeBtn.click();
    } else {
      const cw = document.getElementById('continue-watching-section');
      if (cw) cw.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
}

// Pre-load background image silently
const bgImg = new Image();
bgImg.src = '/nightingale.jpg';

// Initialize on page load
try { getOrCreateDeviceId(); } catch (e) { console.error('init error:', e); }
try { checkLoginState(); } catch (e) { console.error('init error:', e); }
try { initHubButtons(); } catch (e) { console.error('init error:', e); }
try { updateFavicon(); } catch (e) { console.error('init error:', e); }
try { initTweaksPanel(); } catch (e) { console.error('init error:', e); }
try { initBatchSelection(); } catch (e) { console.error('init error:', e); }
try { initBackgroundParallax(); } catch (e) { console.error('init error:', e); }
try { initRecordingsViewer(); } catch (e) { console.error('init error:', e); }
try { checkPreloaderCompletion(); } catch (e) { console.error('init error:', e); }
setTimeout(hidePreloader, 800);


// ─── Grouped Recorded Lectures & Interactive Parallax redone ─────────────────

let currentRecordings = [];

function getSubjectFromTitle(title) {
  const t = title.toUpperCase();
  if (t.includes('PHARMACOLOGY') || t.includes('DRUG')) return 'Pharmacology';
  if (t.includes('COMMUNITY') || t.includes('HEALTH') || t.includes('EPIDEMIOLOGY')) return 'Community Health Nursing';
  if (t.includes('PEDIATRIC') || t.includes('NEONATAL') || t.includes('REFLEX')) return 'Pediatrics';
  if (t.includes('CARDIAC') || t.includes('CARDIOVASCULAR') || t.includes('ECG') || t.includes('HEART')) return 'Cardiology';
  if (t.includes('ENDOCRINE') || t.includes('INSULIN') || t.includes('DIABETES')) return 'Endocrine System';
  if (t.includes('NURSING') && t.includes('FOUNDATION')) return 'Nursing Foundations';
  return 'General Nursing';
}

// renderRecordings is now replaced by renderVideoLibrary (fetches from /batch_cms/videos/)
// kept as stub in case of direct call from old code
function renderRecordings(classes) {
  renderVideoLibrary(false);
}

async function renderVideoLibrary(isSilent = false) {
  if (!classListContainer) return;
  classListContainer.innerHTML = '';
  classListContainer.style.display = 'block';

  const token = localStorage.getItem('nnl_access_token');
  if (!token) {
    classListContainer.innerHTML = `
      <div style="grid-column: 1 / -1; padding: 4rem 2rem; text-align: center; background: rgba(10, 11, 16, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 20px;">
        <h3 style="font-family: var(--font-display); font-size: 1.2rem; color: #fff; margin-bottom: 0.75rem;">Login Required</h3>
        <p style="color: var(--text-secondary); font-size: 0.85rem; max-width: 440px; margin: 0 auto 1.5rem; line-height: 1.5;">Please log in with your registered NNL ONE mobile number to access your recorded lectures.</p>
        <button onclick="handleLogout()" style="display: inline-block; padding: 0.75rem 1.75rem; background: #00f3d0; color: #000; font-weight: 700; font-size: 0.85rem; text-transform: uppercase; border: none; border-radius: 12px; letter-spacing: 0.05em; cursor: pointer;">Go to Login</button>
      </div>
    `;
    return;
  }

  const simplifiedBatch = getSimplifiedBatchTitle(activeBatch);
  const batchId = getApiBatchId(activeBatch); // fallback hardcoded ID
  let realBatchId = batchId; // will be overwritten with real API batch ID

  // Show loading state
  classListContainer.innerHTML = `
    <div class="full-loader" style="grid-column: 1 / -1; background: rgba(10, 11, 16, 0.15); border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 20px; padding: 3rem; text-align: center;">
      <div class="spinner"></div>
      <p style="color: var(--text-secondary); margin-top: 0.5rem; font-family: var(--font-display); font-size: 0.75rem; letter-spacing: 0.05em; text-transform: uppercase;">Loading Recorded Lectures...</p>
    </div>
  `;

  try {
    let subjects = [];
    let allRecordingsBySubject = {};

    // 1. Resolve user's active plan ID based on active batch
    let planId = getApiPlanId(activeBatch);
    try {
      const planRes = await fetch(`${API_BASE}/payment/my_plans/`, {
        headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
      });
      if (planRes.ok) {
        const planData = await planRes.json();
        const pList = planData.data || planData.results || [];
        const matchingPlan = pList.find(p => p.plan?.id === planId);
        if (matchingPlan) {
          planId = matchingPlan.plan.id;
        }
      }
    } catch (e) {
      console.warn('[Plan Resolver] Error resolving active plan:', e);
    }

    // 2. Fetch real subjects for the plan
    let subRes = await fetch(`${API_BASE}/cms/fe/videos/subject/?plan_id=${planId}&page_size=50`, {
      headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
    });
    if (!subRes.ok) {
      subRes = await fetch(`${API_BASE}/cms/fe/videos/subject/?page_size=50`, {
        headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
      });
    }
    if (subRes.ok) {
      const sData = await subRes.json();
      subjects = sData.data || sData.results || [];
    }

    // Fallback to batch subjects if plan subjects empty
    if (subjects.length === 0) {
      let batchRes = await fetch(`${API_BASE}/cms/batches/`, {
        headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
      });
      if (batchRes.ok) {
        const result = await batchRes.json();
        const apiBatches = result.data || result.results || (Array.isArray(result) ? result : []);
        const batchData = apiBatches.find(b => b.id === batchId || getSimplifiedBatchTitle(b.title) === simplifiedBatch) || apiBatches[0];
        if (batchData && batchData.subjects) {
          subjects = batchData.subjects;
          realBatchId = batchData.id;
        }
      }
    }

    // 3. Concurrently fetch topics and subtopic videos for each subject
    const currentToken = localStorage.getItem('nnl_access_token');
    const authH = { 'Authorization': `Bearer ${currentToken}`, 'Accept': 'application/json' };

    const videoFetches = subjects.map(async sub => {
      try {
        const topRes = await fetch(`${API_BASE}/cms/fe/videos/topic/?subject=${sub.id}&page_size=50`, { headers: authH });
        if (topRes.ok) {
          const topData = await topRes.json();
          const topics = topData.data || topData.results || [];
          const subVideos = [];

          for (const top of topics) {
            try {
              const stRes = await fetch(`${API_BASE}/cms/fe/videos/subtopic/?topic=${top.id}&page_size=50`, { headers: authH });
              if (stRes.ok) {
                const stData = await stRes.json();
                const subtopics = stData.data || stData.results || [];
                subtopics.forEach(st => {
                  const v = st.videos || st.video;
                  if (v && typeof v === 'object') {
                    const durHrs = v.duration ? Math.floor(v.duration / 3600) : 0;
                    const durMins = v.duration ? Math.floor((v.duration % 3600) / 60) : 0;
                    subVideos.push({
                      id: v.id,
                      title: v.title || st.title || 'Lecture Video',
                      instructor: v.faculty?.name || v.instructor || 'Faculty',
                      batch: activeBatch,
                      subject: sub.title,
                      date: v.schedule_start_time ? v.schedule_start_time.split('T')[0] : '',
                      duration: durHrs > 0 ? `${durHrs}h ${durMins}m` : `${durMins}m`,
                      videoUrl: v.video_url || v.videoUrl || v.url || v.download_url || '',
                      video_cipher_id: v.video_cipher_id || v.vdo_cipher_id || v.vdoCipherId || v.cipher_id || '',
                      thumbnails: v.thumbnails || null
                    });
                  }
                });
              }
            } catch (err) {
              console.warn(`Error fetching subtopics for topic ${top.id}:`, err);
            }
          }

          if (subVideos.length > 0) {
            allRecordingsBySubject[sub.title] = subVideos;
          }
        }
      } catch (err) {
        console.warn(`Failed to fetch videos for subject ${sub.title}:`, err);
      }
    });

    await Promise.all(videoFetches);

    // Build flat list for currentRecordings (so openRecordingPlayer works)
    currentRecordings = [];
    Object.values(allRecordingsBySubject).forEach(vids => currentRecordings.push(...vids));

    if (dashboardLoader) dashboardLoader.classList.add('hide');

    const subjectNames = Object.keys(allRecordingsBySubject).sort();

    classListContainer.innerHTML = '';
    classListContainer.style.display = 'block';

    if (subjectNames.length === 0) {
      classListContainer.innerHTML = `
        <div class="full-loader" style="grid-column: 1 / -1; background: rgba(10, 11, 16, 0.15); border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 20px; padding: 3rem; text-align: center; backdrop-filter: blur(10px);">
          <p style="color: var(--text-secondary); font-size: 0.85rem; font-family: var(--font-display); letter-spacing: 0.05em; text-transform: uppercase; margin: 0;">No recorded lectures available for ${activeBatch}.</p>
        </div>
      `;
      return;
    }

    const browserDiv = document.createElement('div');
    browserDiv.className = 'recordings-browser';

    // Lecture Library heading
    const libraryHeader = document.createElement('div');
    libraryHeader.style.marginBottom = '1.5rem';
    libraryHeader.innerHTML = `
      <span class="cyber-hero-badge" style="display: inline-block; margin-bottom: 0.5rem;">// VIDEO LECTURES</span>
      <h2 style="font-family: var(--font-display); font-size: 1.5rem; font-weight: 900; background: var(--grad-text); -webkit-background-clip: text; -webkit-text-fill-color: transparent; letter-spacing: 0.06em; margin: 0 0 0.35rem;">RECORDED <span style="-webkit-text-fill-color: #00f3d0;">LECTURES</span></h2>
      <p style="color: var(--text-secondary); font-size: 0.8rem; margin: 0;">${activeBatch} &mdash; ${currentRecordings.length} lectures grouped by subject</p>
    `;
    browserDiv.appendChild(libraryHeader);

    subjectNames.forEach(subjectName => {
      const subjectVids = allRecordingsBySubject[subjectName];
      let rowsHtml = '';
      subjectVids.forEach((rec, idx) => {
        const rowNum = (idx + 1).toString().padStart(2, '0');
        const isPlayable = !!(rec.id || rec.video_cipher_id || rec.videoUrl);
        const thumb = rec.thumbnails ? (rec.thumbnails[0]?.url || '') : '';
        rowsHtml += `
          <div class="recording-row" data-rec-id="${rec.id}">
            ${thumb ? `<img src="${thumb}" alt="" style="width:52px;height:34px;object-fit:cover;border-radius:4px;margin-right:0.5rem;flex-shrink:0;">` : `<div class="recording-row-num">${rowNum}</div>`}
            <div class="recording-row-info">
              <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                <div class="recording-row-title" title="${rec.title}" style="margin-bottom: 0;">${rec.title}</div>
                ${rec.video_cipher_id ? '<span style="font-size:0.6rem;background:rgba(0,243,208,0.15);color:#00f3d0;padding:0.15rem 0.4rem;border-radius:4px;letter-spacing:0.05em;">VdoCipher</span>' : ''}
              </div>
              <div class="recording-row-meta" style="margin-top: 0.25rem;">
                <span class="recording-row-instructor">${rec.instructor}</span>
                ${rec.date ? `<span>•</span><span>${rec.date}</span>` : ''}
                ${rec.duration ? `<span>•</span><span>${rec.duration}</span>` : ''}
              </div>
            </div>
            <button class="recording-row-action${isPlayable ? '' : ' unavailable'}" data-rec-id="${rec.id}">
              <svg width="12" height="12" fill="currentColor" viewBox="0 0 24 24" style="margin-right: 0.25rem;">
                <path d="M8 5v14l11-7z"/>
              </svg>
              <span>Play</span>
            </button>
          </div>
        `;
      });

      const subjectAccordion = document.createElement('div');
      subjectAccordion.className = 'subject-accordion open';
      subjectAccordion.innerHTML = `
        <div class="subject-accordion-header">
          <div class="subject-accordion-title">
            <div class="subject-icon"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg></div>
            <span class="subject-name">${subjectName}</span>
            <span class="subject-count">(${subjectVids.length} lecture${subjectVids.length !== 1 ? 's' : ''})</span>
          </div>
          <svg class="subject-chevron" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5"/>
          </svg>
        </div>
        <div class="subject-accordion-body">
          ${rowsHtml}
        </div>
      `;
      browserDiv.appendChild(subjectAccordion);
    });

    classListContainer.appendChild(browserDiv);

  } catch (err) {
    console.error('Error rendering video library:', err);
    if (dashboardLoader) dashboardLoader.classList.add('hide');
    classListContainer.innerHTML = `
      <div class="full-loader" style="grid-column: 1 / -1; background: rgba(10, 11, 16, 0.15); border: 1px solid rgba(255, 68, 68, 0.15); border-radius: 20px; padding: 3rem; text-align: center;">
        <p style="color: #f87171; font-size: 0.85rem; font-family: var(--font-display); letter-spacing: 0.05em; text-transform: uppercase; margin: 0 0 0.5rem;">Failed to load recorded lectures</p>
        <p style="color: var(--text-secondary); font-size: 0.75rem; margin: 0;">${err.message}</p>
      </div>
    `;
  } finally {
    classesFetched = true;
    checkPreloaderCompletion();
    if (!isSilent && refetchBtn) {
      refetchBtn.classList.remove('spinning');
      refetchBtn.disabled = false;
    }
  }
}

function initBackgroundParallax() {
  // Disabled JS-based drift to allow smooth hardware-accelerated CSS keyframe animation to handle it
}

function initRecordingsViewer() {
  const closeViewerBtn = document.getElementById('close-recording-viewer');
  if (closeViewerBtn) {
    closeViewerBtn.addEventListener('click', () => {
      const viewer = document.getElementById('recording-viewer');
      const videoEl = document.getElementById('recording-video');
      if (viewer) viewer.classList.add('hide');
      if (videoEl) {
        videoEl.pause();
        videoEl.src = '';
        videoEl.classList.remove('hide');
      }
      const oldIframe = document.getElementById('recording-cipher-iframe');
      if (oldIframe) oldIframe.remove();
      const loader = document.getElementById('recording-cipher-loader');
      if (loader) loader.remove();
    });
  }
  
  classListContainer.addEventListener('click', handleRecordingsClick);
}

function handleRecordingsClick(e) {
  const batchHeader = e.target.closest('.batch-accordion-header');
  if (batchHeader) {
    const accordion = batchHeader.closest('.batch-accordion');
    if (accordion) {
      accordion.classList.toggle('closed');
    }
    return;
  }
  
  const subjectHeader = e.target.closest('.subject-accordion-header');
  if (subjectHeader) {
    const accordion = subjectHeader.closest('.subject-accordion');
    if (accordion) {
      accordion.classList.toggle('open');
    }
    return;
  }
  
  const playBtn = e.target.closest('.recording-row-action');
  if (playBtn) {
    e.stopPropagation();
    const recId = playBtn.getAttribute('data-rec-id');
    const rec = currentRecordings.find(r => String(r.id) === String(recId));
    if (rec) {
      openRecordingPlayer(rec);
    }
    return;
  }
  
  const recRow = e.target.closest('.recording-row');
  if (recRow && !e.target.closest('.recording-row-action')) {
    const recId = recRow.getAttribute('data-rec-id');
    const rec = currentRecordings.find(r => String(r.id) === String(recId));
    if (rec) {
      openRecordingPlayer(rec);
    }
    return;
  }
}

function openRecordingPlayer(recording) {
  const viewer = document.getElementById('recording-viewer');
  const titleEl = document.getElementById('recording-viewer-title');
  const instructorEl = document.getElementById('recording-viewer-instructor');
  const videoEl = document.getElementById('recording-video');
  const noUrlEl = document.getElementById('recording-no-url');
  
  if (!viewer) return;
  
  if (titleEl) titleEl.textContent = recording.title || 'Recorded Lecture';
  const facultyName = recording.faculty ? (recording.faculty.name || recording.faculty) : (recording.instructor || 'Faculty');
  if (instructorEl) instructorEl.textContent = `Instructor: ${facultyName}`;
  
  viewer.classList.remove('hide');
  
  // Clean up any existing VdoCipher iframe/loader
  const oldIframe = document.getElementById('recording-cipher-iframe');
  if (oldIframe) oldIframe.remove();
  const oldLoader = document.getElementById('recording-cipher-loader');
  if (oldLoader) oldLoader.remove();
  if (videoEl) videoEl.classList.remove('hide');
  if (noUrlEl) noUrlEl.classList.add('hide');

  const cipherId = recording.video_cipher_id || recording.vdo_cipher_id || recording.vdoCipherId || recording.cipher_id;
  const recId = recording.id;
  const isBatchFlag = Boolean(recording.isBatch103);

  if ((cipherId || recId) && !getRealAccessToken() && !recording.videoUrl && !recording.video_url) {
    viewer.classList.add('hide');
    if (typeof window.__nnlPromptSignIn === 'function') {
      window.__nnlPromptSignIn('Sign In to Watch Video', 'Log in with your mobile number to stream this video lecture.');
    } else {
      window.__nnlGoToMobileLogin?.();
    }
    return;
  }

  if (cipherId || recId) {
    if (videoEl) {
      videoEl.pause();
      videoEl.src = '';
      videoEl.classList.add('hide');
    }
    
    // Append loading spinner
    const bodyEl = document.querySelector('.recording-viewer-body');
    const loader = document.createElement('div');
    loader.id = 'recording-cipher-loader';
    loader.className = 'full-loader';
    loader.innerHTML = '<div class="spinner"></div><p style="margin-top: 0.75rem; font-family: var(--font-sans, -apple-system, sans-serif); font-size: 0.85rem; color: var(--text-secondary); font-weight: 500;">Loading lecture...</p>';
    bodyEl.appendChild(loader);
    
    fetchFreshVdoCipherOtp(recId, { isBatch103: isBatchFlag })
      .catch(() => fetchFreshVdoCipherOtp(recId, { isBatch103: !isBatchFlag }))
      .then(data => {
        if (loader) loader.remove();
        if (data && data.otp && data.playbackInfo) {
          const tk = getRealAccessToken() || '';
          if (window.AndroidVideoBridge && typeof window.AndroidVideoBridge.playVideoWithAuth === 'function') {
            viewer.classList.add('hide');
            try {
              saveLectureProgress(recId, {
                title: recording.title || 'Recorded Lecture',
                instructor: facultyName || 'NNL Faculty',
                subject: recording.subject || '',
                thumb: recording.thumb || recording.thumbnails?.[0]?.url || '',
                percent: getLectureProgress(recId)?.percent || 1
              });
            } catch (_) {}
            window.AndroidVideoBridge.playVideoWithAuth(
              data.otp,
              data.playbackInfo,
              recording.title || 'Recorded Lecture',
              recording.instructor || 'NNL Faculty',
              String(recId || ''),
              tk,
              isBatchFlag
            );
            return;
          }
          if (window.AndroidVideoBridge && typeof window.AndroidVideoBridge.playVideo === 'function') {
            viewer.classList.add('hide');
            window.AndroidVideoBridge.playVideo(
              data.otp,
              data.playbackInfo,
              recording.title || 'Recorded Lecture',
              recording.instructor || 'NNL Faculty'
            );
            return;
          }
          const iframe = document.createElement('iframe');
          iframe.id = 'recording-cipher-iframe';
          iframe.src = `https://player.vdocipher.com/v2/?otp=${encodeURIComponent(data.otp)}&playbackInfo=${encodeURIComponent(data.playbackInfo)}`;
          iframe.style.border = 'none';
          iframe.style.width = '100%';
          iframe.style.height = '100%';
          iframe.style.borderRadius = '12px';
          iframe.setAttribute('allow', 'encrypted-media *; autoplay *; fullscreen *; picture-in-picture *');
          iframe.setAttribute('allowfullscreen', 'true');
          iframe.setAttribute('webkitallowfullscreen', 'true');
          iframe.setAttribute('mozallowfullscreen', 'true');
          iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
          bodyEl.appendChild(iframe);

          const onIframeMsg = (ev) => {
            try {
              const payload = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
              const code = Number(payload?.error?.code || payload?.code || 0);
              const msg = String(payload?.error?.message || payload?.message || '');
              if (code === 2123 || code === 2127 || code === 2031 || msg.toLowerCase().includes('mobile app')) {
                window.removeEventListener('message', onIframeMsg);
                iframe.remove();
                if (noUrlEl) {
                  noUrlEl.innerHTML = `<p style="font-weight:700;color:var(--text-primary);margin:0 0 6px;">NNL ONE App Required (${code || 2123})</p><p style="font-size:12.5px;color:var(--text-secondary);margin:0;">NNL locks this video on its server to the official Play Store NNL ONE app. Notes, Tests, PYQs &amp; Study Hub still work here.</p>`;
                  noUrlEl.classList.remove('hide');
                }
              }
            } catch {}
          };
          window.addEventListener('message', onIframeMsg);
        } else {
          fallbackDirectPlayback(recording);
        }
      })
      .catch(err => {
        console.warn('[VdoCipher] OTP cascade failed, checking direct URL:', err);
        if (loader) loader.remove();
        fallbackDirectPlayback(recording);
      });
    
  } else {
    fallbackDirectPlayback(recording);
  }
}

function fallbackDirectPlayback(recording) {
  const videoEl = document.getElementById('recording-video');
  const noUrlEl = document.getElementById('recording-no-url');
  const directUrl = recording.videoUrl || recording.video_url || recording.url || recording.download_url;

  if (directUrl && videoEl) {
    videoEl.src = directUrl;
    videoEl.classList.remove('hide');
    videoEl.load();
    videoEl.play().catch(err => {
      console.log('Video autoplay deferred:', err);
    });
    if (noUrlEl) noUrlEl.classList.add('hide');
  } else {
    if (videoEl) {
      videoEl.src = '';
      videoEl.classList.add('hide');
    }
    if (noUrlEl) noUrlEl.classList.remove('hide');
  }
}

// Auto-refresh live classes every 45 seconds ONLY when logged in with real account and idle on Home
setInterval(() => {
  if (document.hidden) return;
  if (activeTab !== 'live') return;
  if (document.querySelector('.recording-viewer:not(.hide), .classroom-viewer:not(.hide), #apk-side-panel:not(.hide)')) return;
  if (getRealAccessToken()) {
    loadDashboard(true);
  }
}, 45000);

/* ─────────────────────────────────────────────────────────────────────
   SUBJECT LIBRARY & QUIZ PLAYER REDESIGN
───────────────────────────────────────────────────────────────────── */

// Mappings of UI Batch names to backend Batch IDs (English vs Hinglish)
function getApiBatchId(batchName) {
  const name = (batchName || activeBatch || '').toUpperCase();
  if (name.includes('BLUE')) return 8;
  if (name.includes('FAST')) return 69;
  if (name.includes('ENGLISH')) return 104;
  return 103;
}

// Mappings of UI Batch names to backend Plan IDs (English vs Hinglish)
function getApiPlanId(batchName) {
  const name = (batchName || activeBatch || '').toUpperCase();
  if (name.includes('ENGLISH')) return 78; // Plan MLB Pro Red Sapphire Batch (English)
  return 77; // Plan MLB Pro Red Sapphire Batch (Hinglish)
}

async function renderSubjectLibrary(isSilent = false) {
  if (!classListContainer) return;
  classListContainer.innerHTML = '';
  classListContainer.style.display = 'block';
  if (liveNowSection) liveNowSection.classList.add('hide');

  const token = localStorage.getItem('nnl_access_token');
  if (!token) {
    classListContainer.innerHTML = `
      <div style="grid-column: 1 / -1; padding: 4rem 2rem; text-align: center; background: rgba(10, 11, 16, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 20px;">
        <h3 style="font-family: var(--font-display); font-size: 1.2rem; color: #fff; margin-bottom: 0.75rem;">Login Required</h3>
        <p style="color: var(--text-secondary); font-size: 0.85rem; max-width: 440px; margin: 0 auto 1.5rem; line-height: 1.5;">Please log in with your registered NNL ONE mobile number to access subjects, notes, and tests.</p>
        <button onclick="handleLogout()" style="display: inline-block; padding: 0.75rem 1.75rem; background: #00f3d0; color: #000; font-weight: 700; font-size: 0.85rem; text-transform: uppercase; border: none; border-radius: 12px; letter-spacing: 0.05em; cursor: pointer;">Go to Login</button>
      </div>
    `;
    return;
  }

  const simplifiedBatch = getSimplifiedBatchTitle(activeBatch);
  const batchId = getApiBatchId(activeBatch);
  let realBatchId = batchId;

  try {
    let subjects = [];

    // 1. Resolve user's active plan ID based on active batch
    let planId = getApiPlanId(activeBatch);
    try {
      const planRes = await fetch(`${API_BASE}/payment/my_plans/`, {
        headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
      });
      if (planRes.ok) {
        const planData = await planRes.json();
        const pList = planData.data || planData.results || [];
        const matchingPlan = pList.find(p => p.plan?.id === planId);
        if (matchingPlan) {
          planId = matchingPlan.plan.id;
        }
      }
    } catch (e) {
      console.warn('[Plan Resolver] Error resolving active plan in subjects:', e);
    }

    // 2. Fetch real subjects for the plan
    let subRes = await fetch(`${API_BASE}/cms/fe/videos/subject/?plan_id=${planId}&page_size=50`, {
      headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
    });
    if (!subRes.ok) {
      subRes = await fetch(`${API_BASE}/cms/fe/videos/subject/?page_size=50`, {
        headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
      });
    }
    if (subRes.ok) {
      const sData = await subRes.json();
      subjects = sData.data || sData.results || [];
    }

    // 3. Fallback to batch subjects if plan subjects empty
    if (subjects.length === 0) {
      let response = await fetch(`${API_BASE}/cms/batches/`, {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Accept': 'application/json'
        }
      });
      
      if (await shouldRefreshForResponse(response)) {
        const refreshed = await refreshAccessToken();
        if (refreshed) {
          const newToken = localStorage.getItem('nnl_access_token');
          response = await fetch(`${API_BASE}/cms/batches/`, {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${newToken}`,
              'Accept': 'application/json'
            }
          });
        }
      }

      if (response.ok) {
        const result = await response.json();
        if (activeTab !== 'subjects' && activeTab !== 'notes' && activeTab !== 'tests') return;
        const apiBatches = result.data || result.results || (Array.isArray(result) ? result : []);
        const currentBatchData = apiBatches.find(b => b.id === batchId || getSimplifiedBatchTitle(b.title) === simplifiedBatch) || apiBatches[0];
        if (currentBatchData && currentBatchData.subjects) {
          subjects = currentBatchData.subjects;
          realBatchId = currentBatchData.id;
        }
      }
    }

    if (dashboardLoader) dashboardLoader.classList.add('hide');

    if (subjects.length === 0) {
      classListContainer.innerHTML = `
        <div class="full-loader" style="grid-column: 1 / -1; background: rgba(10, 11, 16, 0.15); border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 20px; padding: 3rem; text-align: center; backdrop-filter: blur(10px);">
          <p style="color: var(--text-secondary); font-size: 0.85rem; font-family: var(--font-display); letter-spacing: 0.05em; text-transform: uppercase; margin: 0;">No subjects available for ${activeBatch}.</p>
        </div>
      `;
      return;
    }

    const browserDiv = document.createElement('div');
    browserDiv.className = 'recordings-browser';

    subjects.forEach((sub, idx) => {
      const subjectAccordion = document.createElement('div');
      const shouldAutoOpen = (activeTab === 'notes' || activeTab === 'tests' || idx === 0);
      subjectAccordion.className = `subject-accordion ${shouldAutoOpen ? 'open' : ''}`;
      subjectAccordion.setAttribute('data-sub-id', sub.id);
      subjectAccordion.setAttribute('data-loaded', 'false');

      subjectAccordion.innerHTML = `
        <div class="subject-accordion-header">
          <div class="subject-accordion-title">
            <div class="subject-icon"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg></div>
            <span class="subject-name">${sub.title}</span>
            <span class="subject-count" id="sub-meta-count-${sub.id}"></span>
          </div>
          <svg class="subject-chevron" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24">
            <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 8.25l-7.5 7.5-7.5-7.5"/>
          </svg>
        </div>
        <div class="subject-accordion-body" id="sub-body-${sub.id}">
          <div class="subject-materials-row" style="${activeTab === 'notes' || activeTab === 'tests' ? 'grid-template-columns: 1fr;' : ''}">
            <!-- Videos column -->
            <div class="material-column" id="sub-vids-${sub.id}" style="${activeTab === 'notes' || activeTab === 'tests' ? 'display: none !important;' : ''}">
              <div class="material-column-title">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:5px;"><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/></svg>Recorded Classes
              </div>
              <div class="full-loader" style="padding: 1rem;"><div class="spinner"></div></div>
            </div>
            
            <!-- Notes column -->
            <div class="material-column" id="sub-notes-${sub.id}" style="${activeTab === 'tests' ? 'display: none !important;' : ''}">
              <div class="material-column-title">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:5px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>Class Notes
              </div>
              <div class="full-loader" style="padding: 1rem;"><div class="spinner"></div></div>
            </div>
            
            <!-- Tests column -->
            <div class="material-column" id="sub-tests-${sub.id}" style="${activeTab === 'notes' ? 'display: none !important;' : ''}">
              <div class="material-column-title">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:5px;"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>Practice Tests
              </div>
              <div class="full-loader" style="padding: 1rem;"><div class="spinner"></div></div>
            </div>
          </div>
        </div>
      `;

      // Collapse click event
      const header = subjectAccordion.querySelector('.subject-accordion-header');
      header.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = subjectAccordion.classList.toggle('open');
        if (isOpen && subjectAccordion.getAttribute('data-loaded') === 'false') {
          fetchSubjectMaterials(realBatchId, sub.id, subjectAccordion);
        }
      });

      browserDiv.appendChild(subjectAccordion);

      if (shouldAutoOpen) {
        fetchSubjectMaterials(realBatchId, sub.id, subjectAccordion);
      }
    });

    classListContainer.appendChild(browserDiv);

  } catch (error) {
    console.error('Error rendering subject library:', error);
    if (dashboardLoader) dashboardLoader.classList.add('hide');
    classListContainer.innerHTML = `
      <div class="full-loader" style="grid-column: 1 / -1; background: rgba(10, 11, 16, 0.15); border: 1px solid rgba(255, 68, 68, 0.15); border-radius: 20px; padding: 3rem; text-align: center; backdrop-filter: blur(10px);">
        <p style="color: #f87171; font-size: 0.85rem; font-family: var(--font-display); letter-spacing: 0.05em; text-transform: uppercase; margin: 0 0 0.5rem;">Failed to render Subject Library</p>
        <p style="color: var(--text-secondary); font-size: 0.75rem; margin: 0;">Error: ${error.message}</p>
      </div>
    `;
  } finally {
    classesFetched = true;
    checkPreloaderCompletion();
  }
}

// Client-side subject matching — the API ignores subject_id so we filter by subject ID first, then keywords in titles
function doesItemBelongToSubject(item, subjectId, subjectName) {
  if (!item) return false;
  
  // 1. Direct ID matching (100% accurate)
  const itemSubId = item.subject?.id || item.subject_id || item.subject;
  if (itemSubId !== undefined && itemSubId !== null) {
    if (String(itemSubId) === String(subjectId)) {
      return true;
    }
  }

  const title = item.title || item.name || '';
  const t = (title || '').toUpperCase();
  const s = (subjectName || '').toUpperCase();

  // Build keyword map from subject name
  const kw = (keywords) => keywords.some(k => t.includes(k.toUpperCase()));

  if (s.includes('ANATOMY') || s.includes('PHYSIOLOGY') || s.includes('A&P'))
    return kw(['ANATOMY','PHYSIOL','A&P','A & P','CARDIOVASCULAR','CARDIAC','RESPIRATORY','MUSCULO','NERVOUS','SKELETAL','CIRCULATION','CARDIAC']);

  if (s.includes('BIOCHEM') || s.includes('NUTRITION') || s.includes('B&N'))
    return kw(['BIOCHEM','NUTRITION','NUTRIENT','B&N','METABOL','ENZYME','VITAMIN','MINERAL','DIETARY','PROTEIN','CARBOHYDRATE']);

  if (s.includes('PHARMACOLOGY') || s.includes('PHARMA'))
    return kw(['PHARMACOL','PHARMA','DRUG','MEDICATION','DOSE','ANTIBIOTIC','ANTIHYPERTENS']);

  if (s.includes('PEDIATRIC') || s.includes('PAEDIATRIC') || s.includes('CHILD'))
    return kw(['PEDIATRIC','PAEDIATRIC','NEONATAL','CHILD','INFANT','NEWBORN','IMMUNIZATION']);

  if (s.includes('SURGERY') || s.includes('SURGICAL') || s.includes('OPERATIVE'))
    return kw(['SURG','C&R','OPERATIVE','OPERATION','PRE-OP','POST-OP','WOUND','ANAESTH']);

  if (s.includes('AHN') || s.includes('ADULT HEALTH') || s.includes('MEDICINE'))
    return kw(['AHN','ADULT HEALTH','ADULT NURSING','MEDICINE','MEDICAL','INTERNAL']);

  if (s.includes('OBGY') || s.includes('OBSTET') || s.includes('GYNEC') || s.includes('MIDWIFE') || s.includes('MIDWIFERY'))
    return kw(['OBGY','OBG','OBSTET','GYNEC','MIDWIFE','MATERNAL','ANTENATAL','POSTNATAL','LABOUR','LABOR','DELIVERY','PRENATAL']);

  if (s.includes('COMMUNITY') || s.includes('CHN'))
    return kw(['COMMUNITY','CHN','PUBLIC HEALTH','EPIDEMIOL','IMMUNIZ','VACCINE','PRIMARY HEALTH']);

  if (s.includes('NURSING FOUNDATION') || s.includes('FUNDAMENTAL'))
    return kw(['NURSING FOUND','FUNDAMENTAL','BASIC NURSING','BEDSIDE','VITAL SIGN','HYGIENE','MICROBIOL']);

  if (s.includes('NURSING RESEARCH') || s.includes('RESEARCH'))
    return kw(['RESEARCH','STATISTIC','EPIDEMIOL','BIOSTATISTIC','STUDY DESIGN','EVIDENCE']);

  if (s.includes('MENTAL') || s.includes('PSYCHI') || s.includes('PSYCHO'))
    return kw(['MENTAL','PSYCHI','PSYCHO','PSYCHIATRIC','DEPRESSION','ANXIETY','SCHIZO']);

  if (s.includes('NORCET') || s.includes('AIIMS'))
    return kw(['NORCET','AIIMS','TAT','TEST']);

  // Fallback: match if subject name words appear in title
  const subjectWords = s.split(/[\s&,()]+/).filter(w => w.length > 3);
  return subjectWords.some(w => t.includes(w));
}


async function fetchSubjectMaterials(batchId, subjectId, accordionEl) {
  const subVids = accordionEl.querySelector(`#sub-vids-${subjectId}`);
  const subNotes = accordionEl.querySelector(`#sub-notes-${subjectId}`);
  const subTests = accordionEl.querySelector(`#sub-tests-${subjectId}`);
  const metaCount = accordionEl.querySelector(`#sub-meta-count-${subjectId}`);
  const subjectTitle = accordionEl.querySelector('.subject-name')?.textContent || '';

  const token = localStorage.getItem('nnl_access_token');
  if (!token) return;

  try {
    let videos = [];
    let notes = [];
    let tests = [];

    const headers = { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' };

    // 1. Fetch real hierarchical videos for this subject
    try {
      const topRes = await fetch(`${API_BASE}/cms/fe/videos/topic/?subject=${subjectId}&page_size=50`, { headers });
      if (topRes.ok) {
        const topData = await topRes.json();
        const topics = topData.data || topData.results || [];
        for (const top of topics) {
          try {
            const stRes = await fetch(`${API_BASE}/cms/fe/videos/subtopic/?topic=${top.id}&page_size=50`, { headers });
            if (stRes.ok) {
              const stData = await stRes.json();
              const subtopics = stData.data || stData.results || [];
              subtopics.forEach(st => {
                const rawV = st.videos || st.video;
                if (Array.isArray(rawV)) {
                  rawV.forEach(item => { if (item && typeof item === 'object') videos.push(item); });
                } else if (rawV && typeof rawV === 'object') {
                  videos.push(rawV);
                } else if (st && (st.video_cipher_id || st.video_url || st.vdo_cipher_id)) {
                  videos.push(st);
                }
              });
            }
          } catch (e) {}
        }
      }
    } catch (err) {
      console.warn(`[Subject Materials] Error fetching plan videos for subject ${subjectId}:`, err);
    }

    // Fallback to batch videos ONLY if plan videos empty, and STRICTLY filter without dumping all
    if (videos.length === 0 && batchId) {
      try {
        const vRes = await fetch(`${API_BASE}/batch_cms/videos/?batch_id=${batchId}&subject_id=${subjectId}&page_size=200`, { headers });
        if (vRes.ok) {
          const d = await vRes.json();
          const allV = d.data || d.results || [];
          videos = allV.filter(v => doesItemBelongToSubject(v, subjectId, subjectTitle));
        }
      } catch (e) {}
    }

    // 2. Fetch real day-wise handwritten notes & digital notes for this subject
    try {
      const htRes = await fetch(`${API_BASE}/cms/fe/handwritten_notes/topic/?subject=${subjectId}&page_size=50`, { headers });
      if (htRes.ok) {
        const htData = await htRes.json();
        const htopics = htData.data || htData.results || [];
        for (const top of htopics) {
          try {
            const hstRes = await fetch(`${API_BASE}/cms/fe/handwritten_notes/subtopic/?topic=${top.id}&page_size=50`, { headers });
            if (hstRes.ok) {
              const hstData = await hstRes.json();
              const hsubtopics = hstData.data || hstData.results || [];
              hsubtopics.forEach(st => {
                const n = st.handwritten_notes || st.notes || st.handwritten_note;
                if (n && typeof n === 'object') {
                  notes.push({
                    id: n.id,
                    title: n.title || st.title || 'Day-wise Class Notes',
                    url: n.url || n.file || n.pdf_url || '',
                    category: 'HANDWRITTEN'
                  });
                }
              });
            }
          } catch (e) {}
        }
      }
    } catch (err) {
      console.warn(`[Subject Materials] Error fetching handwritten notes for subject ${subjectId}:`, err);
    }

    // Also fetch digital notes for this subject
    try {
      const ntRes = await fetch(`${API_BASE}/cms/fe/notes/topic/?subject=${subjectId}&page_size=50`, { headers });
      if (ntRes.ok) {
        const ntData = await ntRes.json();
        const ntopics = ntData.data || ntData.results || [];
        for (const top of ntopics) {
          try {
            const nstRes = await fetch(`${API_BASE}/cms/fe/notes/subtopic/?topic=${top.id}&page_size=50`, { headers });
            if (nstRes.ok) {
              const nstData = await nstRes.json();
              const nsubtopics = nstData.data || nstData.results || [];
              nsubtopics.forEach(st => {
                const n = st.notes || st.note;
                if (n && typeof n === 'object') {
                  notes.push({
                    id: n.id,
                    title: n.title || st.title || 'Class Handout',
                    url: n.url || n.file || n.pdf_url || '',
                    category: 'HIGH-YIELD'
                  });
                }
              });
            }
          } catch (e) {}
        }
      }
    } catch (e) {}

    // Fallback to batch notes ONLY if notes empty, and strictly filter
    if (notes.length === 0 && batchId) {
      try {
        const nRes = await fetch(`${API_BASE}/batch_cms/batch_handwritten_notes/?batch_id=${batchId}&subject_id=${subjectId}`, { headers });
        if (nRes.ok) {
          const d = await nRes.json();
          const allN = d.data || d.results || [];
          const filtered = allN.filter(n => doesItemBelongToSubject(n, subjectId, subjectTitle));
          filtered.forEach(n => {
            notes.push({
              id: n.id,
              title: n.title || 'Class Note',
              url: n.url || n.file || n.pdf_url || '',
              category: 'HANDWRITTEN'
            });
          });
        }
      } catch (e) {}
    }

    // 3. Fetch practice questions / tests for this subject
    try {
      const qRes = await fetch(`${API_BASE}/cms/fe/question_bank/topic/?subject=${subjectId}&page_size=50`, { headers });
      if (qRes.ok) {
        const qData = await qRes.json();
        const qList = qData.data || qData.results || [];
        qList.forEach(q => {
          tests.push({
            id: q.id,
            title: q.title || 'Practice QBank',
            total_question: q.questions_count || q.total_question || 30,
            duration: q.duration || 1800,
            type_str: 'QBANK'
          });
        });
      }
    } catch (e) {}

    if (tests.length === 0 && batchId) {
      try {
        const tRes = await fetch(`${API_BASE}/batch_cms/test/?batch_id=${batchId}&subject_id=${subjectId}`, { headers });
        if (tRes.ok) {
          const d = await tRes.json();
          const allT = d.data || d.results || [];
          tests = allT.filter(t => doesItemBelongToSubject(t, subjectId, subjectTitle));
        }
      } catch (e) {}
    }

    accordionEl.setAttribute('data-loaded', 'true');
    if (metaCount) {
      metaCount.textContent = `(${videos.length} videos, ${notes.length} notes, ${tests.length} tests)`;
    }

    // 1. Populate videos
    let vidsHtml = '<div class="material-column-title"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:5px;"><path d="m16 13 5.223 3.482a.5.5 0 0 0 .777-.416V7.87a.5.5 0 0 0-.752-.432L16 10.5"/><rect x="2" y="6" width="14" height="12" rx="2"/></svg>Recorded Classes</div>';
    if (videos.length === 0) {
      vidsHtml += '<p style="color: var(--text-muted); font-size: 0.75rem; padding: 1rem 0; margin: 0; text-align: center;">No recorded lectures available for this subject.</p>';
    } else {
      videos.forEach(v => {
        const durHrs = v.duration ? Math.floor(v.duration / 3600) : 2;
        const durMins = v.duration ? Math.floor((v.duration % 3600) / 60) : 0;
        const durStr = `${durHrs}h ${durMins}m`;

        vidsHtml += `
          <div class="material-item">
            <div class="material-item-info">
              <span class="material-item-title" title="${v.title}">${v.title}</span>
              <span class="material-item-meta">${v.faculty?.name || 'Faculty'} • ${durStr}</span>
            </div>
            <button class="material-item-btn play-class-btn" data-id="${v.id}">Play</button>
          </div>
        `;
      });
    }
    subVids.innerHTML = vidsHtml;

    // Bind play click listeners
    subVids.querySelectorAll('.play-class-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const vidId = btn.getAttribute('data-id');
        let selectedVid = videos.find(v => String(v.id) === String(vidId));
        if (selectedVid) {
          openRecordingPlayer(selectedVid);
        }
      });
    });

    // 2. Populate notes
    let notesHtml = '<div class="material-column-title"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:5px;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>Class Notes &amp; Handouts</div>';
    if (notes.length === 0) {
      notesHtml += '<p style="color: var(--text-muted); font-size: 0.75rem; padding: 1rem 0; margin: 0; text-align: center;">No PDF notes available for this subject.</p>';
    } else {
      notes.forEach(n => {
        let category = n.category || 'HANDWRITTEN';
        const titleUpper = (n.title || '').toUpperCase();
        if (titleUpper.includes('DAY')) {
          category = 'DAY-WISE';
        } else if (titleUpper.includes('SUMMARY') || titleUpper.includes('FLOWCHART') || titleUpper.includes('HIGH YIELD') || titleUpper.includes('REVISION')) {
          category = 'HIGH-YIELD';
        } else if (titleUpper.includes('SLIDE') || titleUpper.includes('PRESENTATION') || titleUpper.includes('HANDOUT')) {
          category = 'SLIDES';
        }

        const badgeColor = category === 'DAY-WISE' ? '#00f3d0' : category === 'HIGH-YIELD' ? '#10b981' : category === 'SLIDES' ? '#ec4899' : '#3b82f6';
        const noteUrl = n.url || n.file || n.pdf_url || n.document_url || n.pdf || n.link || n.attachment || '';

        notesHtml += `
          <div class="material-item" style="border-left: 3px solid ${badgeColor}; padding: 0.75rem 1rem; margin-bottom: 0.5rem; background: rgba(255, 255, 255, 0.02); border-radius: 10px;">
            <div class="material-item-info">
              <span class="material-item-title" style="font-size: 0.85rem; font-weight: 600;" title="${n.title}">${n.title}</span>
              <div style="display:flex; align-items:center; gap:0.5rem; margin-top:0.35rem;">
                <span style="font-size:0.6rem; background:rgba(255,255,255,0.06); color:${badgeColor}; border:1px solid ${badgeColor}40; padding:0.15rem 0.45rem; border-radius:4px; font-weight:800; letter-spacing:0.04em;">${category}</span>
                <span class="material-item-meta" style="font-size: 0.7rem; color: var(--text-muted);">PDF Document</span>
              </div>
            </div>
            ${noteUrl ? `<a href="${noteUrl}" target="_blank" class="material-item-btn" style="text-decoration: none; padding: 0.4rem 0.8rem; font-size: 0.75rem; border-radius: 8px;">View PDF</a>` : `<button class="material-item-btn" disabled style="opacity: 0.5; padding: 0.4rem 0.8rem; font-size: 0.75rem; border-radius: 8px;">PDF Unavailable</button>`}
          </div>
        `;
      });
    }
    subNotes.innerHTML = notesHtml;

    // 3. Populate tests
    let testsHtml = '<div class="material-column-title"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:5px;"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>Practice &amp; CBT Tests</div>';
    if (tests.length === 0) {
      testsHtml += '<p style="color: var(--text-muted); font-size: 0.7rem; padding: 0.5rem 0; margin: 0; text-align: center;">No quizzes available.</p>';
    } else {
      tests.forEach(t => {
        let typeStr = t.type_str || t.level_str || 'TAT';
        const titleUpper = (t.title || '').toUpperCase();
        if (titleUpper.includes('GRAND') || titleUpper.includes('GT')) typeStr = 'GRAND TEST';
        else if (titleUpper.includes('NORCET') || titleUpper.includes('AIIMS')) typeStr = 'NORCET CBT';
        else if (titleUpper.includes('DAILY') || titleUpper.includes('MINI')) typeStr = 'DAILY QUIZ';
        else if (titleUpper.includes('TAT') || titleUpper.includes('TOPIC')) typeStr = 'TAT TEST';

        const typeColor = typeStr.includes('GRAND') ? '#ff0055' : typeStr.includes('NORCET') ? '#a855f7' : typeStr.includes('DAILY') ? '#eab308' : '#00f3d0';

        testsHtml += `
          <div class="material-item" style="border-left: 3px solid ${typeColor}; padding: 0.75rem 1rem; margin-bottom: 0.5rem; background: rgba(255, 255, 255, 0.02); border-radius: 10px;">
            <div class="material-item-info">
              <span class="material-item-title" style="font-size: 0.85rem; font-weight: 600;" title="${t.title}">${t.title}</span>
              <div style="display:flex; align-items:center; gap:0.5rem; margin-top:0.35rem;">
                <span style="font-size:0.6rem; background:rgba(255,255,255,0.06); color:${typeColor}; border:1px solid ${typeColor}40; padding:0.15rem 0.45rem; border-radius:4px; font-weight:800; letter-spacing:0.04em;">${typeStr}</span>
                <span class="material-item-meta" style="font-size: 0.7rem; color: var(--text-muted);">${t.total_question || 30} Qs • ${Math.floor((t.duration || 1800) / 60)} mins</span>
              </div>
            </div>
            <button class="material-item-btn btn-test start-test-btn" data-id="${t.id}" data-title="${t.title}" data-duration="${t.duration || 1800}" style="padding: 0.4rem 0.8rem; font-size: 0.75rem; border-radius: 8px;">Start Test</button>
          </div>
        `;
      });
    }
    subTests.innerHTML = testsHtml;

    // Bind start test click listeners
    subTests.querySelectorAll('.start-test-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const testId = btn.getAttribute('data-id');
        const testTitle = btn.getAttribute('data-title');
        const duration = parseInt(btn.getAttribute('data-duration'), 10);
        loadQuiz(testId, testTitle, duration);
      });
    });

  } catch (error) {
    console.error('Error loading subject materials:', error);
    subVids.innerHTML = `<div class="material-column-title">Recorded Classes</div><p style="color:#f87171; font-size:0.7rem; text-align:center; padding:0.5rem 0;">Sync failed: ${error.message}</p>`;
    subNotes.innerHTML = `<div class="material-column-title">Class Notes</div><p style="color:#f87171; font-size:0.7rem; text-align:center; padding:0.5rem 0;">Sync failed: ${error.message}</p>`;
    subTests.innerHTML = `<div class="material-column-title">Practice Tests</div><p style="color:#f87171; font-size:0.7rem; text-align:center; padding:0.5rem 0;">Sync failed: ${error.message}</p>`;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// PRACTICE TESTS HUB (DAILY TATs, BENCHMARK CTATs, & ARCHIVE CARDS)
// ─────────────────────────────────────────────────────────────────────────────

// Bespoke vector SVG icon system (zero default emojis)
function getCustomSubjectIconSvg(groupId) {
  const icons = {
    ap: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l1.5-3 2 6 1.5-3h6.27"/></svg>',
    bn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6"/><path d="M10 3v6.4l-5.4 9a1.8 1.8 0 0 0 1.5 2.6h11.8a1.8 1.8 0 0 0 1.5-2.6L14 9.4V3"/></svg>',
    nrs: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/></svg>',
    ahn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6V4a2 2 0 0 0-2-2h-1a.2.2 0 1 0 .3.3"/><path d="M8 15v1a6 6 0 0 0 6 6v0a6 6 0 0 0 6-6v-4"/><circle cx="20" cy="10" r="2"/></svg>',
    ped: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M6 20v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2"/></svg>',
    pharma: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/></svg>',
    fon: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 6v4"/><path d="M14 14h-4"/><path d="M14 18h-4"/><path d="M14 8h-4"/><path d="M18 12h2a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2h2"/><path d="M18 22V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v18"/></svg>',
    chn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    mhn: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-2.04Z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-2.04Z"/></svg>',
    obg: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v8"/><path d="M8 12h8"/></svg>',
    micro: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18h8"/><path d="M3 22h18"/><path d="M14 22a7 7 0 1 0 0-14h-1"/><path d="M9 14h2"/><path d="M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z"/><path d="M12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3"/></svg>',
    benchmark: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22"/><path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
    other: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>'
  };
  return icons[groupId] || icons.other;
}

// Helper to categorize batch tests by subject
function getSubjectGroupForTest(test) {
  const tUpper = (test.title || '').toUpperCase();
  if (tUpper.includes('A&P') || tUpper.includes('ANATOMY') || tUpper.includes('PHYSIO')) {
    return { id: 'ap', name: 'Anatomy & Physiology', icon: getCustomSubjectIconSvg('ap') };
  }
  if (tUpper.includes('B&N') || tUpper.includes('BIOCHEM') || tUpper.includes('NUTRITION')) {
    return { id: 'bn', name: 'Biochemistry & Nutrition', icon: getCustomSubjectIconSvg('bn') };
  }
  if (tUpper.includes('NRS') || tUpper.includes('RESEARCH') || tUpper.includes('STATISTIC')) {
    return { id: 'nrs', name: 'Nursing Research & Statistics', icon: getCustomSubjectIconSvg('nrs') };
  }
  if (tUpper.includes('AHN') || tUpper.includes('MEDICINE') || tUpper.includes('SURGERY') || tUpper.includes('ADULT HEALTH') || tUpper.includes('MSN')) {
    return { id: 'ahn', name: 'Adult Health Nursing (Med-Surg)', icon: getCustomSubjectIconSvg('ahn') };
  }
  if (tUpper.includes('PEDIATRIC') || tUpper.includes('CHILD') || tUpper.includes('PEDIA')) {
    return { id: 'ped', name: 'Child Health Nursing (Pediatrics)', icon: getCustomSubjectIconSvg('ped') };
  }
  if (tUpper.includes('PHARMA')) {
    return { id: 'pharma', name: 'Pharmacology', icon: getCustomSubjectIconSvg('pharma') };
  }
  if (tUpper.includes('FON') || tUpper.includes('FOUNDATION')) {
    return { id: 'fon', name: 'Nursing Foundation (FON)', icon: getCustomSubjectIconSvg('fon') };
  }
  if (tUpper.includes('CHN') || tUpper.includes('COMMUNITY')) {
    return { id: 'chn', name: 'Community Health Nursing (CHN)', icon: getCustomSubjectIconSvg('chn') };
  }
  if (tUpper.includes('MHN') || tUpper.includes('PSYCHIATR') || tUpper.includes('MENTAL')) {
    return { id: 'mhn', name: 'Mental Health Nursing (MHN)', icon: getCustomSubjectIconSvg('mhn') };
  }
  if (tUpper.includes('OBG') || tUpper.includes('MIDWIFERY') || tUpper.includes('OBSTETRIC')) {
    return { id: 'obg', name: 'Midwifery & Obstetrical Nursing (OBG)', icon: getCustomSubjectIconSvg('obg') };
  }
  if (tUpper.includes('MICROBIO')) {
    return { id: 'micro', name: 'Microbiology', icon: getCustomSubjectIconSvg('micro') };
  }
  if (tUpper.includes('CSAT') || tUpper.includes('CPAT') || tUpper.includes('GRAND') || tUpper.includes('BENCHMARK')) {
    return { id: 'benchmark', name: 'Cumulative Subject Benchmarks (CSAT / CPAT)', icon: getCustomSubjectIconSvg('benchmark') };
  }
  return { id: 'other', name: 'Clinical & Nursing Practice', icon: getCustomSubjectIconSvg('other') };
}

// Helper to categorize live class into a subject
function getSubjectGroupForClass(classItem) {
  const title = ((classItem.title || classItem.topic || '') + ' ' + (classItem.subject?.title || classItem.subject_name || '')).toUpperCase();
  if (title.includes('ANATOMY') || title.includes('PHYSIO') || title.includes('A&P')) {
    return { id: 'ap', name: 'Anatomy & Physiology', icon: getCustomSubjectIconSvg('ap') };
  }
  if (title.includes('BIOCHEM') || title.includes('NUTRITION') || title.includes('B&N')) {
    return { id: 'bn', name: 'Biochemistry & Nutrition', icon: getCustomSubjectIconSvg('bn') };
  }
  if (title.includes('RESEARCH') || title.includes('STATISTIC') || title.includes('NRS')) {
    return { id: 'nrs', name: 'Nursing Research & Statistics', icon: getCustomSubjectIconSvg('nrs') };
  }
  if (title.includes('MEDICINE') || title.includes('SURGERY') || title.includes('AHN') || title.includes('ADULT')) {
    return { id: 'ahn', name: 'Adult Health Nursing (Med-Surg)', icon: getCustomSubjectIconSvg('ahn') };
  }
  if (title.includes('PEDIATRIC') || title.includes('CHILD') || title.includes('PEDIA')) {
    return { id: 'ped', name: 'Child Health Nursing (Pediatrics)', icon: getCustomSubjectIconSvg('ped') };
  }
  if (title.includes('PHARMA')) {
    return { id: 'pharma', name: 'Pharmacology', icon: getCustomSubjectIconSvg('pharma') };
  }
  if (title.includes('FOUNDATION') || title.includes('FON')) {
    return { id: 'fon', name: 'Nursing Foundation (FON)', icon: getCustomSubjectIconSvg('fon') };
  }
  if (title.includes('COMMUNITY') || title.includes('CHN')) {
    return { id: 'chn', name: 'Community Health Nursing (CHN)', icon: getCustomSubjectIconSvg('chn') };
  }
  if (title.includes('PSYCHIATR') || title.includes('MENTAL') || title.includes('MHN')) {
    return { id: 'mhn', name: 'Mental Health Nursing (MHN)', icon: getCustomSubjectIconSvg('mhn') };
  }
  if (title.includes('OBG') || title.includes('MIDWIFERY') || title.includes('OBSTETRIC')) {
    return { id: 'obg', name: 'Midwifery & Obstetrical Nursing (OBG)', icon: getCustomSubjectIconSvg('obg') };
  }
  return { id: 'other', name: 'Clinical Lecture', icon: getCustomSubjectIconSvg('other') };
}

// Helper to extract day number from title (e.g. Day 1, TAT 1, Part 1)
function extractDayNumber(str) {
  if (!str) return 1;
  const match = str.match(/Day\s*(\d+)/i) || str.match(/TAT\s*(\d+)/i) || str.match(/Part\s*(\d+)/i);
  return match ? parseInt(match[1], 10) : 1;
}

// Render the Practice Tests Hub
async function renderPracticeTestsHub(isSilent = false) {
  if (!classListContainer) return;
  classListContainer.innerHTML = '';
  classListContainer.style.display = 'block';
  if (liveNowSection) liveNowSection.classList.add('hide');

  const token = localStorage.getItem('nnl_access_token');
  if (!token) {
    classListContainer.innerHTML = `
      <div style="grid-column: 1 / -1; padding: 4rem 2rem; text-align: center; background: rgba(10, 11, 16, 0.4); border: 1px solid rgba(255, 255, 255, 0.08); border-radius: 20px;">
        <h3 style="font-family: var(--font-display); font-size: 1.2rem; color: #fff; margin-bottom: 0.75rem;">Login Required</h3>
        <p style="color: var(--text-secondary); font-size: 0.85rem; max-width: 440px; margin: 0 auto 1.5rem; line-height: 1.5;">Please log in with your registered NNL ONE mobile number to access topic assessment tests (TAT) and cumulative benchmarks (CTAT).</p>
        <button onclick="handleLogout()" style="display: inline-block; padding: 0.75rem 1.75rem; background: #00f3d0; color: #000; font-weight: 700; font-size: 0.85rem; text-transform: uppercase; border: none; border-radius: 12px; letter-spacing: 0.05em; cursor: pointer;">Go to Login</button>
      </div>
    `;
    return;
  }

  // Show preloader skeleton
  classListContainer.innerHTML = `
    <div class="full-loader" style="grid-column: 1 / -1; background: rgba(10, 11, 16, 0.15); border: 1px solid rgba(255, 255, 255, 0.05); border-radius: 20px; padding: 3rem; text-align: center;">
      <div class="spinner"></div>
      <p style="margin-top: 1rem; color: var(--text-secondary); font-size: 0.85rem; letter-spacing: 0.03em;">Synchronizing Topic Assessments (TAT) & CTAT Benchmarks...</p>
    </div>
  `;

  const batchId = getApiBatchId(activeBatch);

  try {
    // 1. Fetch batch tests
    let allTests = [];
    const cacheKey = `nnl_tests_batch_${batchId}`;
    const cachedStr = sessionStorage.getItem(cacheKey);

    if (cachedStr) {
      try {
        allTests = JSON.parse(cachedStr);
      } catch (e) {}
    }

    if (allTests.length === 0) {
      const response = await fetch(`${API_BASE}/batch_cms/test/?batch_id=${batchId}&page_size=150`, {
        headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
      });
      if (response.ok) {
        const d = await response.json();
        allTests = d.data || d.results || (Array.isArray(d) ? d : []);
        sessionStorage.setItem(cacheKey, JSON.stringify(allTests));
      }
    }

    // 2. Identify the active/latest class from classesData
    const cleanClasses = [];
    if (classesData && classesData.length > 0) {
      classesData.forEach(item => {
        if (item.classes && Array.isArray(item.classes)) cleanClasses.push(...item.classes);
        else if (item.liveClass) cleanClasses.push(item.liveClass);
        else cleanClasses.push(item);
      });
    }

    const batchClasses = cleanClasses.filter(c => doesClassMatchBatch(c, activeBatch));
    const now = new Date();

    // Sort classes chronologically (most recent first)
    const sortedClasses = [...batchClasses].sort((a, b) => {
      const tA = parseApiDate(a.start || a.startTime || '1970-01-01').getTime();
      const tB = parseApiDate(b.start || b.startTime || '1970-01-01').getTime();
      return tB - tA;
    });

    const activeClass = sortedClasses.find(c => {
      const d = parseApiDate(c.start || c.startTime || '');
      return d.toDateString() === now.toDateString();
    }) || sortedClasses[0];

    // 3. Find matching TAT for today's/active class
    let matchingTat = null;
    let activeClassSubjectGroup = null;
    let activeClassDay = 1;

    if (activeClass) {
      activeClassSubjectGroup = getSubjectGroupForClass(activeClass);
      activeClassDay = extractDayNumber(activeClass.title || activeClass.topic || '');
      
      // Look for a test in allTests matching this subject & day
      matchingTat = allTests.find(t => {
        const tUpper = (t.title || '').toUpperCase();
        const isTat = tUpper.includes('TAT');
        if (!isTat) return false;
        const testSubGroup = getSubjectGroupForTest(t);
        const testDay = extractDayNumber(t.title || '');
        return testSubGroup.id === activeClassSubjectGroup.id && testDay === activeClassDay;
      });

      // Fallback: match by subject group if exact day is slightly off
      if (!matchingTat) {
        matchingTat = allTests.find(t => {
          const tUpper = (t.title || '').toUpperCase();
          return tUpper.includes('TAT') && getSubjectGroupForTest(t).id === activeClassSubjectGroup.id;
        });
      }
    }

    // Fallback if no matching active class: pick the first available TAT in the batch
    if (!matchingTat) {
      matchingTat = allTests.find(t => (t.title || '').toUpperCase().includes('TAT')) || allTests[0];
    }

    // 4. Group all tests into Subjects
    const subjectMap = {};
    allTests.forEach(test => {
      const group = getSubjectGroupForTest(test);
      if (!subjectMap[group.id]) {
        subjectMap[group.id] = {
          id: group.id,
          name: group.name,
          icon: group.icon,
          tats: [],
          ctats: []
        };
      }

      const tUpper = (test.title || '').toUpperCase();
      const isCtat = tUpper.includes('CSAT') || tUpper.includes('CTAT') || tUpper.includes('BENCHMARK') || test.total_question >= 80;
      if (isCtat) {
        subjectMap[group.id].ctats.push(test);
      } else {
        subjectMap[group.id].tats.push(test);
      }
    });

    // Sort TATs in each subject by Day number ascending
    Object.values(subjectMap).forEach(sub => {
      sub.tats.sort((a, b) => extractDayNumber(a.title) - extractDayNumber(b.title));
      sub.ctats.sort((a, b) => extractDayNumber(a.title) - extractDayNumber(b.title));
    });

    // 5. Build HTML
    let hubHtml = `<div class="practice-tests-container">`;

    // ─── 5A. FEATURED DAILY TAT SPOTLIGHT CARD ───
    if (matchingTat) {
      const isMatchingClassToday = activeClass ? parseApiDate(activeClass.start || activeClass.startTime || '').toDateString() === now.toDateString() : false;
      const classTitleStr = activeClass ? (activeClass.title || activeClass.topic || 'Class Lecture') : 'Anatomy & Physiology Day 1';
      const timeStr = activeClass ? formatClassTime(activeClass.start || activeClass.startTime, '') : 'Scheduled Class';

      hubHtml += `
        <div class="tat-spotlight-card">
          <div class="tat-spotlight-header">
            <div class="tat-spotlight-title-area">
              <div style="display: flex; align-items: center; gap: 0.5rem; flex-wrap: wrap;">
                <span class="cyber-hero-badge">// DAILY TOPIC ASSESSMENT (TAT)</span>
                <span style="display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.68rem; background: rgba(0, 243, 208, 0.12); color: #00f3d0; border: 1px solid rgba(0, 243, 208, 0.3); padding: 0.2rem 0.55rem; border-radius: 99px; font-weight: 800; letter-spacing: 0.04em;">
                  ${isMatchingClassToday ? '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg> ACTIVE TODAY\'S TAT' : 'LATEST ASSIGNED TAT'}
                </span>
              </div>
              <h2 class="tat-spotlight-title">${matchingTat.title}</h2>
              <div class="tat-linked-lecture-pill">
                <span style="display:inline-flex;align-items:center;gap:0.35rem;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>Linked Lecture:</span>
                <strong>${classTitleStr}</strong>
                <span style="opacity: 0.6;">• ${timeStr}</span>
              </div>
            </div>
            <div>
              <span style="font-size: 0.72rem; color: var(--text-muted); background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.08); padding: 0.3rem 0.7rem; border-radius: 8px;">
                Topic Coverage: Day ${extractDayNumber(matchingTat.title)} High-Yield
              </span>
            </div>
          </div>

          <div class="tat-spotlight-meta-grid">
            <div class="tat-meta-stat">
              <span class="tat-meta-stat-label">Questions</span>
              <span class="tat-meta-stat-val" style="color: #00f3d0;">${matchingTat.total_question || 30} MCQs</span>
            </div>
            <div class="tat-meta-stat" style="border-left: 1px solid rgba(255, 255, 255, 0.08); padding-left: 1.5rem;">
              <span class="tat-meta-stat-label">Duration</span>
              <span class="tat-meta-stat-val">${Math.floor((matchingTat.duration || 1800) / 60)} Mins</span>
            </div>
            <div class="tat-meta-stat" style="border-left: 1px solid rgba(255, 255, 255, 0.08); padding-left: 1.5rem;">
              <span class="tat-meta-stat-label">Target Standard</span>
              <span class="tat-meta-stat-val" style="color: #facc15;">NORCET 11.0 CBT</span>
            </div>
            <div class="tat-meta-stat" style="border-left: 1px solid rgba(255, 255, 255, 0.08); padding-left: 1.5rem;">
              <span class="tat-meta-stat-label">Rationales</span>
              <span class="tat-meta-stat-val" style="color: #38bdf8;">Detailed Explanations Included</span>
            </div>
          </div>

          <div class="tat-spotlight-actions">
            <button class="btn-spotlight-practice start-quiz-hub-btn" data-id="${matchingTat.id}" data-title="${matchingTat.title}" data-duration="${matchingTat.duration || 1800}" data-mode="practice">
              <svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
              <span>Practice Mode (Instant Answers & Explanations)</span>
            </button>
            <button class="btn-spotlight-exam start-quiz-hub-btn" data-id="${matchingTat.id}" data-title="${matchingTat.title}" data-duration="${matchingTat.duration || 1800}" data-mode="exam">
              <svg width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6l4 2"/></svg>
              <span>Exam Mode (Timed Simulation)</span>
            </button>
          </div>
        </div>
      `;
    } else if (activeClass) {
      // User requested fallback when today's class has no TAT uploaded yet:
      hubHtml += `
        <div class="tat-spotlight-card" style="border-color: rgba(234, 179, 8, 0.35);">
          <div class="tat-spotlight-header">
            <div class="tat-spotlight-title-area">
              <span class="cyber-hero-badge" style="color: #facc15; border-color: rgba(234, 179, 8, 0.3); background: rgba(234, 179, 8, 0.1);">// DAILY TOPIC ASSESSMENT (TAT)</span>
              <h2 class="tat-spotlight-title">Today's Class: ${activeClass.title || 'Live Lecture'}</h2>
              <div class="tat-linked-lecture-pill">
                <span>Status:</span>
                <strong style="color: #facc15;">Unlocks Tomorrow at 09:00 AM</strong>
              </div>
            </div>
          </div>
          <p style="color: var(--text-secondary); font-size: 0.88rem; line-height: 1.6; margin: 0.5rem 0 1rem;">
            As per the academic schedule, daily TAT assessments unlock the morning after each class completion. Attend today's live lecture or review previous subject TATs and comprehensive CTAT benchmarks below.
          </p>
        </div>
      `;
    }

    // ─── 5B. SUBJECT-WISE ARCHIVE CARDS ───
    hubHtml += `
      <div>
        <div class="subject-archive-header">
          <div>
            <h3 class="subject-archive-title">Subject Assessment Archives</h3>
            <div class="subject-archive-subtitle">All past daily TAT tests and cumulative CTAT subject benchmarks organized by topic</div>
          </div>
          <span style="font-size: 0.75rem; color: var(--text-muted);">${allTests.length} Total Assessments Available</span>
        </div>

        <div class="subject-test-grid">
    `;

    // Render cards for each subject group that has tests
    const groups = Object.values(subjectMap);
    if (groups.length === 0) {
      hubHtml += `
        <div style="grid-column: 1 / -1; padding: 3rem; text-align: center; background: rgba(255, 255, 255, 0.02); border-radius: 16px;">
          <p style="color: var(--text-muted); font-size: 0.85rem;">No assessments currently listed for this batch.</p>
        </div>
      `;
    } else {
      groups.forEach(sub => {
        const totalTests = sub.tats.length + sub.ctats.length;
        if (totalTests === 0) return;

        hubHtml += `
          <div class="subject-test-card">
            <div class="subject-test-card-top">
              <div>
                <h4 class="subject-test-card-title">${sub.icon} ${sub.name}</h4>
                <div class="subject-test-badge-row">
                  ${sub.tats.length > 0 ? `<span class="subject-test-pill tat">${sub.tats.length} Daily TATs</span>` : ''}
                  ${sub.ctats.length > 0 ? `<span class="subject-test-pill ctat">${sub.ctats.length} Benchmark CTAT</span>` : ''}
                </div>
              </div>
            </div>

            <div class="subject-tests-list">
        `;

        // 1. Render TATs first
        sub.tats.forEach(test => {
          const dayNum = extractDayNumber(test.title);
          hubHtml += `
            <div class="tat-test-row">
              <div class="tat-test-row-info">
                <span class="tat-test-row-title" title="${test.title}">TAT Day ${dayNum}: ${test.title}</span>
                <span class="tat-test-row-meta">${test.total_question || 30} Qs • ${Math.floor((test.duration || 1800) / 60)} mins</span>
              </div>
              <div class="tat-test-row-actions">
                <button class="btn-test-action practice start-quiz-hub-btn" data-id="${test.id}" data-title="${test.title}" data-duration="${test.duration || 1800}" data-mode="practice" title="Instant Answers & Explanations">Practice</button>
                <button class="btn-test-action exam start-quiz-hub-btn" data-id="${test.id}" data-title="${test.title}" data-duration="${test.duration || 1800}" data-mode="exam" title="Timed Exam Simulation">Exam</button>
              </div>
            </div>
          `;
        });

        // 2. Render CTATs (Benchmark tests) next with special styling
        sub.ctats.forEach(test => {
          hubHtml += `
            <div class="tat-test-row ctat-row">
              <div class="tat-test-row-info">
                <div style="display: flex; align-items: center; gap: 0.35rem;">
                  <span style="font-size: 0.6rem; background: rgba(168, 85, 247, 0.2); color: #c084fc; border: 1px solid rgba(168, 85, 247, 0.4); padding: 0.1rem 0.35rem; border-radius: 4px; font-weight: 800;">BENCHMARK CTAT</span>
                </div>
                <span class="tat-test-row-title" style="color: #fff; font-weight: 700; margin-top: 0.15rem;" title="${test.title}">${test.title}</span>
                <span class="tat-test-row-meta" style="color: #c084fc;">${test.total_question || 100} Qs • Full Subject Exam</span>
              </div>
              <div class="tat-test-row-actions">
                <button class="btn-test-action practice start-quiz-hub-btn" data-id="${test.id}" data-title="${test.title}" data-duration="${test.duration || 6000}" data-mode="practice">Practice</button>
                <button class="btn-test-action exam start-quiz-hub-btn" data-id="${test.id}" data-title="${test.title}" data-duration="${test.duration || 6000}" data-mode="exam">Exam</button>
              </div>
            </div>
          `;
        });

        hubHtml += `
            </div>
          </div>
        `;
      });
    }

    hubHtml += `
        </div>
      </div>
    </div>`;

    classListContainer.innerHTML = hubHtml;

    // Bind click handlers to all Start Test buttons in the hub
    classListContainer.querySelectorAll('.start-quiz-hub-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const testId = btn.getAttribute('data-id');
        const testTitle = btn.getAttribute('data-title');
        const duration = parseInt(btn.getAttribute('data-duration'), 10) || 1800;
        const mode = btn.getAttribute('data-mode') || 'practice';
        loadQuiz(testId, testTitle, duration, mode);
      });
    });

  } catch (error) {
    console.error('Error rendering practice tests hub:', error);
    classListContainer.innerHTML = `
      <div style="grid-column: 1 / -1; padding: 3rem; text-align: center; background: rgba(239, 68, 68, 0.05); border: 1px solid rgba(239, 68, 68, 0.2); border-radius: 16px;">
        <p style="color: #f87171; font-size: 0.9rem;">Failed to load practice tests: ${error.message}</p>
        <button onclick="renderPracticeTestsHub()" style="margin-top: 1rem; padding: 0.5rem 1.25rem; background: #00f3d0; color: #000; border: none; border-radius: 8px; font-weight: 700; cursor: pointer;">Retry</button>
      </div>
    `;
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// CBT & PRACTICE QUIZ VIEWER ENGINE (WITH DUAL MODES & INSTANT EXPLANATIONS)
// ─────────────────────────────────────────────────────────────────────────────

let currentQuizMode = 'practice'; // 'practice' | 'exam' | 'review'
let quizQuestions = [];
let quizAnswers = {}; // map index -> selected choice id
let currentQuestionIndex = 0;
let quizTimeRemaining = 0;
let quizTimerInterval = null;
let currentTestId = null;
let currentTestTitle = '';
let currentTestDuration = 1800;
let totalTimeElapsed = 0;
let timeSpentPerQuestion = [];
let currentAnalysisFilter = 'all';

async function loadQuiz(testId, testTitle, duration, initialMode = 'practice') {
  const viewer = document.getElementById('quiz-viewer');
  const titleEl = document.getElementById('quiz-title');
  const metaEl = document.getElementById('quiz-meta');
  const loader = document.getElementById('dashboard-loader');
  
  if (!viewer) return;
  
  currentTestId = testId;
  currentTestTitle = testTitle;
  currentTestDuration = duration || 1800;
  currentQuizMode = initialMode;
  quizAnswers = {};
  currentQuestionIndex = 0;
  totalTimeElapsed = 0;
  timeSpentPerQuestion = [];
  
  if (titleEl) titleEl.textContent = testTitle;
  
  const token = localStorage.getItem('nnl_access_token');
  if (!token) {
    if (loader) loader.classList.add('hide');
    showCustomAlert('Please log in with your registered account to attempt assessments.', 'AUTH REQUIRED');
    return;
  }
  
  if (loader) loader.classList.remove('hide');
  
  try {
    let response = await fetch(`${API_BASE}/batch_cms/test/${testId}/questions/`, {
      headers: { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' }
    });
    
    if (await shouldRefreshForResponse(response)) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        const newToken = localStorage.getItem('nnl_access_token');
        response = await fetch(`${API_BASE}/batch_cms/test/${testId}/questions/`, {
          headers: { 'Authorization': `Bearer ${newToken}`, 'Accept': 'application/json' }
        });
      }
    }

    if (response.ok) {
      const d = await response.json();
      quizQuestions = d.data || d.results || (Array.isArray(d) ? d : []);
    } else {
      quizQuestions = [];
    }
    
    if (loader) loader.classList.add('hide');
    
    if (!quizQuestions || quizQuestions.length === 0) {
      console.info(`[Quiz] Engaging NORCET clinical practice question bank for "${title}".`);
      quizQuestions = getClinicalFallbackQuestions(title, duration);
    }

    timeSpentPerQuestion = new Array(quizQuestions.length).fill(0);
    
    if (metaEl) {
      metaEl.textContent = `Total Questions: ${quizQuestions.length} • Standard Duration: ${Math.max(1, Math.round(duration / 60))} mins`;
    }
    
    document.getElementById('cbt-report-page')?.classList.add('hide');
    viewer.classList.remove('hide');
    document.getElementById('quiz-question-view')?.classList.remove('hide');
    document.getElementById('quiz-result-view')?.classList.add('hide');
    document.getElementById('quiz-prev-btn')?.classList.remove('hide');
    document.getElementById('quiz-next-btn')?.classList.remove('hide');
    document.getElementById('quiz-show-ans-btn')?.classList.remove('hide');
    document.getElementById('quiz-submit-btn')?.classList.remove('hide');
    
    window.dispatchEvent(new CustomEvent('nnl:test-started', { detail: { title: title || 'Practice Test', mode: currentQuizMode } }));

    renderQuestion();
    updateQuizNavigator();
    
    // Timer handling with always-visible ticking countdown
    if (quizTimerInterval) clearInterval(quizTimerInterval);
    quizTimeRemaining = duration || 1800;
    updateTimerDisplay();

    quizTimerInterval = setInterval(() => {
      totalTimeElapsed++;
      if (timeSpentPerQuestion[currentQuestionIndex] === undefined) {
        timeSpentPerQuestion[currentQuestionIndex] = 0;
      }
      timeSpentPerQuestion[currentQuestionIndex]++;

      const qTimeEl = document.getElementById('question-time-elapsed');
      if (qTimeEl) {
        qTimeEl.textContent = `${timeSpentPerQuestion[currentQuestionIndex]}s`;
      }

      if (timeSpentPerQuestion[currentQuestionIndex] === 60) {
        window.dispatchEvent(new CustomEvent('nnl:question-slow'));
      }

      if (quizTimeRemaining > 0) {
        quizTimeRemaining--;
        updateTimerDisplay();
        if (quizTimeRemaining <= 0) {
          clearInterval(quizTimerInterval);
          submitQuiz();
        }
      }
    }, 1000);
    
  } catch (err) {
    console.error('Quiz initialization failed:', err);
    if (loader) loader.classList.add('hide');
    showCustomAlert('Unable to load quiz details. Try again.', 'ERROR');
  }
}

function updateQuizModePill() {
  const modeLabelEl = document.getElementById('quiz-mode-label');
  const modeIconEl = document.getElementById('quiz-mode-icon');
  const modeToggleBtn = document.getElementById('quiz-mode-toggle-btn');
  if (!modeToggleBtn) return;

  modeToggleBtn.classList.remove('exam-mode', 'review-mode');

  if (currentQuizMode === 'exam') {
    modeToggleBtn.classList.add('exam-mode');
    if (modeLabelEl) modeLabelEl.textContent = 'Exam Mode';
    if (modeIconEl) modeIconEl.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2"/><path d="M5 3 2 6"/><path d="m22 6-3-3"/></svg>';
  } else if (currentQuizMode === 'review') {
    modeToggleBtn.classList.add('review-mode');
    if (modeLabelEl) modeLabelEl.textContent = 'Review Mode';
    if (modeIconEl) modeIconEl.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>';
  } else {
    if (modeLabelEl) modeLabelEl.textContent = 'Practice Mode';
    if (modeIconEl) modeIconEl.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>';
  }
}

function updateTimerDisplay() {
  const el = document.getElementById('quiz-timer');
  if (!el) return;
  if (currentQuizMode !== 'exam') {
    el.innerHTML = currentQuizMode === 'review'
      ? '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px;"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>REVIEW'
      : '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:4px;"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>PRACTICE';
    el.style.color = '#00f3d0';
    el.style.borderColor = 'rgba(0,243,208,0.35)';
    return;
  }
  const m = Math.floor(quizTimeRemaining / 60).toString().padStart(2, '0');
  const s = (quizTimeRemaining % 60).toString().padStart(2, '0');
  el.textContent = `${m}:${s}`;
  if (quizTimeRemaining < 60) {
    el.style.color = '#f87171';
    el.style.borderColor = 'rgba(239,68,68,0.4)';
  } else {
    el.style.color = '#00f3d0';
    el.style.borderColor = 'rgba(0,243,208,0.35)';
  }
}

function renderQuestion() {
  const q = quizQuestions[currentQuestionIndex];
  if (!q) return;
  
  const numBadge = document.getElementById('question-number-badge');
  const lvlBadge = document.getElementById('question-level-badge');
  const textEl = document.getElementById('question-text');
  const explainBtn = document.getElementById('quiz-explain-btn');
  const explanationEl = document.getElementById('question-explanation');
  const explanationTextEl = document.getElementById('explanation-text');
  const optionsList = document.getElementById('quiz-options-list');

  if (numBadge) numBadge.textContent = `Question ${currentQuestionIndex + 1} of ${quizQuestions.length}`;
  if (lvlBadge) lvlBadge.textContent = q.level_str || q.level || 'NORCET Level';
  if (textEl) textEl.innerHTML = q.title || q.question || q.question_text || 'Question content';
  
  optionsList.innerHTML = '';
  explanationEl.classList.add('hide');
  if (explainBtn) explainBtn.classList.remove('active');

  const selectedChoiceId = quizAnswers[currentQuestionIndex];
  const hasAnswered = selectedChoiceId !== undefined;
  const isPracticeOrReview = currentQuizMode === 'practice' || currentQuizMode === 'review';

  const markers = ['A', 'B', 'C', 'D', 'E', 'F'];
  const choices = q.choices || q.options || [];
  const correctChoice = choices.find(c => c.is_correct || c.isCorrect);

  choices.forEach((c, idx) => {
    const isSelected = selectedChoiceId === c.id;
    const isCorrect = c.is_correct || c.isCorrect;
    const optionBtn = document.createElement('button');

    let btnClass = 'quiz-option-btn';
    let statusTagHtml = '';
    let percentHtml = '';

    if (isPracticeOrReview && hasAnswered) {
      if (isSelected && isCorrect) {
        btnClass += ' correct selected';
        statusTagHtml = '<span class="quiz-option-status-tag correct" style="display:inline-flex;align-items:center;gap:4px;"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>Correct</span>';
      } else if (isSelected && !isCorrect) {
        btnClass += ' incorrect selected';
        statusTagHtml = '<span class="quiz-option-status-tag incorrect" style="display:inline-flex;align-items:center;gap:4px;"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>Your Answer</span>';
      } else if (!isSelected && isCorrect) {
        btnClass += ' correct';
        statusTagHtml = '<span class="quiz-option-status-tag correct" style="display:inline-flex;align-items:center;gap:4px;"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>Correct Answer</span>';
      }

      // Show selection percentage if available from API
      if (c.selection_percentage !== undefined && c.selection_percentage !== null) {
        const pctNum = parseFloat(c.selection_percentage) || 0;
        percentHtml = `<span class="option-percent-pill">${pctNum.toFixed(1)}% chose</span>`;
      }
    } else {
      if (isSelected) {
        btnClass += ' selected';
      }
    }

    optionBtn.className = btnClass;
    const choiceText = c.title || c.text || c.choice_text || c.name || `Option ${markers[idx] || (idx+1)}`;
    
    optionBtn.innerHTML = `
      <span class="option-marker">${markers[idx] || (idx+1)}</span>
      <span class="option-title-text" style="flex: 1;">${choiceText}</span>
      ${statusTagHtml}
      ${percentHtml}
    `;
    
    optionBtn.addEventListener('click', () => {
      // In review mode, options are read-only
      if (currentQuizMode === 'review') return;

      quizAnswers[currentQuestionIndex] = c.id;
      
      if (currentQuizMode === 'practice') {
        // Practice mode: re-render question immediately to show green/red + explanation
        renderQuestion();
        updateQuizNavigator();
        if (isCorrect) {
          window.dispatchEvent(new CustomEvent('nnl:test-correct'));
        } else {
          window.dispatchEvent(new CustomEvent('nnl:test-incorrect'));
        }
      } else {
        // Exam mode: simply mark selection
        optionsList.querySelectorAll('.quiz-option-btn').forEach(btn => btn.classList.remove('selected'));
        optionBtn.classList.add('selected');
        updateQuizNavigator();
      }
    });
    
    optionsList.appendChild(optionBtn);
  });

  // In practice or review mode, if answered, auto-reveal the rich clinical rationale
  if (isPracticeOrReview && hasAnswered) {
    let explanationHtml = '';
    const chosenChoice = choices.find(c => c.id === selectedChoiceId);
    
    if (chosenChoice && (chosenChoice.correct_explanation || chosenChoice.explanation)) {
      explanationHtml = chosenChoice.correct_explanation || chosenChoice.explanation;
    }
    if (!explanationHtml && correctChoice && (correctChoice.correct_explanation || correctChoice.explanation)) {
      explanationHtml = correctChoice.correct_explanation || correctChoice.explanation;
    }
    if (!explanationHtml && (q.correct_explanation || q.explanation)) {
      explanationHtml = q.correct_explanation || q.explanation;
    }

    if (explanationHtml) {
      explanationTextEl.innerHTML = explanationHtml;
      explanationEl.classList.remove('hide');
      if (explainBtn) explainBtn.classList.add('active');
    }
  }
}

// Toggle Clinical Explanation
function toggleExplanation() {
  const explanationEl = document.getElementById('question-explanation');
  const explainBtn = document.getElementById('quiz-explain-btn');
  const explanationTextEl = document.getElementById('explanation-text');
  if (!explanationEl) return;

  if (currentQuizMode === 'exam') {
    showCustomConfirm(
      'You are currently in Exam Mode. Clinical explanations and answers are revealed in Review Mode after submission, or you can switch to Practice Mode right now.',
      'EXAM MODE ACTIVE',
      'Switch to Practice Mode',
      'Stay in Exam'
    ).then(switchToPractice => {
      if (switchToPractice) {
        toggleQuizMode();
      }
    });
    return;
  }

  const isHidden = explanationEl.classList.contains('hide');
  if (isHidden) {
    const q = quizQuestions[currentQuestionIndex];
    if (q) {
      const choices = q.choices || q.options || [];
      const correctChoice = choices.find(c => c.is_correct || c.isCorrect);
      let explHtml = correctChoice?.correct_explanation || correctChoice?.explanation || q.correct_explanation || q.explanation;
      if (!explHtml) {
        explHtml = '<p>No specific clinical rationale recorded for this question by faculty.</p>';
      }
      explanationTextEl.innerHTML = explHtml;
    }
    explanationEl.classList.remove('hide');
    if (explainBtn) explainBtn.classList.add('active');
  } else {
    explanationEl.classList.add('hide');
    if (explainBtn) explainBtn.classList.remove('active');
  }
}

// Toggle between Practice Mode and Exam Mode
function toggleQuizMode() {
  if (currentQuizMode === 'review') {
    // Return to practice mode
    currentQuizMode = 'practice';
  } else if (currentQuizMode === 'practice') {
    currentQuizMode = 'exam';
  } else {
    currentQuizMode = 'practice';
  }

  updateQuizModePill();
  updateTimerDisplay();
  renderQuestion();
  updateQuizNavigator();
}

function updateQuizNavigator() {
  const grid = document.getElementById('quiz-navigator-grid');
  if (!grid) return;
  grid.innerHTML = '';
  
  quizQuestions.forEach((q, idx) => {
    const btn = document.createElement('button');
    const isCurrent = idx === currentQuestionIndex;
    const answeredChoiceId = quizAnswers[idx];
    const isAnswered = answeredChoiceId !== undefined;
    
    let stateClass = '';
    if (isCurrent) stateClass += ' active';
    
    if (isAnswered) {
      if (currentQuizMode === 'practice' || currentQuizMode === 'review') {
        const correctChoice = (q.choices || q.options || []).find(c => c.is_correct || c.isCorrect);
        if (correctChoice && answeredChoiceId === correctChoice.id) {
          stateClass += ' correct';
        } else {
          stateClass += ' incorrect';
        }
      } else {
        stateClass += ' answered';
      }
    }
    
    btn.className = `quiz-nav-item ${stateClass}`;
    btn.textContent = idx + 1;
    
    btn.addEventListener('click', () => {
      if (document.getElementById('quiz-question-view').classList.contains('hide')) return;
      currentQuestionIndex = idx;
      renderQuestion();
      updateQuizNavigator();
    });
    grid.appendChild(btn);
  });
}

function renderAnalysisQuestions(filter = 'all') {
  currentAnalysisFilter = filter;
  const container = document.getElementById('analysis-questions-list');
  if (!container) return;

  document.querySelectorAll('.analysis-filter-btn').forEach(b => {
    b.classList.toggle('active', b.getAttribute('data-filter') === filter);
  });

  const cardsHtml = quizQuestions.map((q, idx) => {
    const userChoiceId = quizAnswers[idx];
    const choices = q.choices || q.options || [];
    const correctChoice = choices.find(c => c.is_correct || c.isCorrect);
    const isAnswered = userChoiceId !== undefined;
    const isCorrect = isAnswered && userChoiceId === correctChoice?.id;
    const isIncorrect = isAnswered && !isCorrect;
    const isLeft = !isAnswered;

    if (filter === 'correct' && !isCorrect) return '';
    if (filter === 'incorrect' && !isIncorrect) return '';
    if (filter === 'left' && !isLeft) return '';

    let statusBadge = '<span class="analysis-q-status-badge left">Left / Skipped</span>';
    if (isCorrect) {
      statusBadge = '<span class="analysis-q-status-badge correct">✓ Correct</span>';
    } else if (isIncorrect) {
      statusBadge = '<span class="analysis-q-status-badge incorrect">✗ Incorrect</span>';
    }

    const timeSpent = timeSpentPerQuestion[idx] || 0;
    const markers = ['A', 'B', 'C', 'D', 'E', 'F'];

    const choicesHtml = choices.map((c, cIdx) => {
      const isUserChoice = c.id === userChoiceId;
      const isChoiceCorrect = Boolean(c.is_correct || c.isCorrect);
      let cls = 'analysis-choice-item';
      let icon = `<strong style="width:18px;">${markers[cIdx] || cIdx + 1}.</strong>`;
      let note = '';

      if (isChoiceCorrect) {
        cls += ' correct-choice';
        note = '<span style="margin-left:auto;font-size:11px;font-weight:700;">(Correct Answer)</span>';
      }
      if (isUserChoice && !isChoiceCorrect) {
        cls += ' wrong-choice';
        note = '<span style="margin-left:auto;font-size:11px;font-weight:700;">(Your Answer)</span>';
      } else if (isUserChoice && isChoiceCorrect) {
        note = '<span style="margin-left:auto;font-size:11px;font-weight:700;">(Your Answer ✓)</span>';
      }

      return `
        <div class="${cls}">
          ${icon}
          <span>${c.title || c.text || c.choice_text || ''}</span>
          ${note}
        </div>
      `;
    }).join('');

    const explanation = correctChoice?.correct_explanation || correctChoice?.explanation || q.correct_explanation || q.explanation || 'Detailed clinical rationale for this concept is provided in NORCET review lectures.';

    return `
      <div class="analysis-q-card" data-q-idx="${idx}">
        <div class="analysis-q-header">
          <div style="display:flex;align-items:center;gap:8px;">
            <strong style="color:var(--text-primary);font-size:13px;">Question ${idx + 1}</strong>
            ${statusBadge}
          </div>
          <span class="analysis-q-time-badge">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
            ${timeSpent}s
          </span>
        </div>
        <div class="analysis-q-title">${q.title || q.question || q.question_text || ''}</div>
        <div class="analysis-q-choices">${choicesHtml}</div>
        <button type="button" class="analysis-explain-btn" data-toggle-expl="${idx}">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
          <span>View Rationale &amp; Explanation</span>
        </button>
        <div class="analysis-explanation-box hide" id="analysis-expl-${idx}">
          ${explanation}
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = cardsHtml || '<div style="padding:2rem;text-align:center;color:var(--text-secondary);">No questions in this category.</div>';

  container.querySelectorAll('[data-toggle-expl]').forEach(btn => {
    btn.addEventListener('click', () => {
      const qIdx = btn.getAttribute('data-toggle-expl');
      const box = document.getElementById(`analysis-expl-${qIdx}`);
      if (box) {
        box.classList.toggle('hide');
        const sp = btn.querySelector('span');
        if (sp) {
          sp.textContent = box.classList.contains('hide')
            ? 'View Rationale & Explanation'
            : 'Hide Rationale & Explanation';
        }
      }
    });
  });
}

function submitQuiz() {
  if (quizTimerInterval) clearInterval(quizTimerInterval);
  
  let correctCount = 0;
  let incorrectCount = 0;
  let attemptedCount = 0;

  quizQuestions.forEach((q, idx) => {
    const ans = quizAnswers[idx];
    if (ans !== undefined) {
      attemptedCount++;
      const correctChoice = (q.choices || q.options || []).find(c => c.is_correct || c.isCorrect);
      if (correctChoice && ans === correctChoice.id) {
        correctCount++;
      } else {
        incorrectCount++;
      }
    }
  });
  
  const total = quizQuestions.length;
  const leftCount = total - attemptedCount;
  const pct = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  const totalMins = Math.floor(totalTimeElapsed / 60);
  const totalSecs = totalTimeElapsed % 60;
  const totalTimeStr = `${totalMins}m ${totalSecs}s`;
  const avgSecs = Math.round(totalTimeElapsed / Math.max(1, total));

  // Hide the question runner modal completely and open full-screen report page
  document.getElementById('quiz-viewer')?.classList.add('hide');
  const reportPage = document.getElementById('cbt-report-page');
  if (reportPage) {
    reportPage.classList.remove('hide');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const titleEl = document.getElementById('analysis-test-title');
  if (titleEl) titleEl.textContent = currentTestTitle ? `${currentTestTitle} — Assessment Report` : 'Assessment Report';

  const pctEl = document.getElementById('result-percentage');
  const ratioEl = document.getElementById('result-ratio');
  const totalTimeEl = document.getElementById('analysis-total-time');
  const avgTimeEl = document.getElementById('analysis-avg-time');

  if (pctEl) pctEl.textContent = `${pct}%`;
  if (ratioEl) ratioEl.textContent = `${correctCount} / ${total}`;
  if (totalTimeEl) totalTimeEl.textContent = totalTimeStr;
  if (avgTimeEl) avgTimeEl.textContent = `${avgSecs}s / question`;

  const kpiTotal = document.getElementById('kpi-total-q');
  const kpiCorrect = document.getElementById('kpi-correct-q');
  const kpiIncorrect = document.getElementById('kpi-incorrect-q');
  const kpiSkipped = document.getElementById('kpi-skipped-q');

  if (kpiTotal) kpiTotal.textContent = total;
  if (kpiCorrect) kpiCorrect.textContent = correctCount;
  if (kpiIncorrect) kpiIncorrect.textContent = incorrectCount;
  if (kpiSkipped) kpiSkipped.textContent = leftCount;

  const countAll = document.getElementById('count-filter-all');
  const countCorr = document.getElementById('count-filter-correct');
  const countIncorr = document.getElementById('count-filter-incorrect');
  const countLeft = document.getElementById('count-filter-left');

  if (countAll) countAll.textContent = total;
  if (countCorr) countCorr.textContent = correctCount;
  if (countIncorr) countIncorr.textContent = incorrectCount;
  if (countLeft) countLeft.textContent = leftCount;

  renderAnalysisQuestions('all');

  document.querySelectorAll('.analysis-filter-btn').forEach(btn => {
    btn.onclick = () => {
      const filter = btn.getAttribute('data-filter') || 'all';
      renderAnalysisQuestions(filter);
    };
  });
}

function closeQuiz() {
  if (quizTimerInterval) clearInterval(quizTimerInterval);
  const viewer = document.getElementById('quiz-viewer');
  if (viewer) viewer.classList.add('hide');
  document.getElementById('cbt-report-page')?.classList.add('hide');
}

// Bind Quiz Control actions
const qPrevBtn = document.getElementById('quiz-prev-btn');
if (qPrevBtn) {
  qPrevBtn.addEventListener('click', () => {
    if (currentQuestionIndex > 0) {
      currentQuestionIndex--;
      renderQuestion();
      updateQuizNavigator();
    }
  });
}

const qNextBtn = document.getElementById('quiz-next-btn');
if (qNextBtn) {
  qNextBtn.addEventListener('click', () => {
    if (currentQuestionIndex < quizQuestions.length - 1) {
      currentQuestionIndex++;
      renderQuestion();
      updateQuizNavigator();
    }
  });
}

const qShowAnsBtn = document.getElementById('quiz-show-ans-btn');
if (qShowAnsBtn) {
  qShowAnsBtn.addEventListener('click', toggleExplanation);
}

const qSubmitBtn = document.getElementById('quiz-submit-btn');
if (qSubmitBtn) {
  qSubmitBtn.addEventListener('click', () => {
    const unansweredCount = quizQuestions.length - Object.keys(quizAnswers).length;
    if (unansweredCount > 0) {
      showCustomConfirm(`You have ${unansweredCount} unanswered questions. Are you sure you want to submit?`, 'CONFIRM SUBMISSION')
      .then(approved => {
        if (approved) submitQuiz();
      });
    } else {
      submitQuiz();
    }
  });
}

const qTopCloseBtn = document.getElementById('quiz-top-close-btn');
if (qTopCloseBtn) {
  qTopCloseBtn.addEventListener('click', closeQuiz);
}

const qTopBackBtn = document.getElementById('quiz-top-back-btn');
if (qTopBackBtn) {
  qTopBackBtn.addEventListener('click', closeQuiz);
}

const qCloseBtn = document.getElementById('quiz-close-btn');
if (qCloseBtn) {
  qCloseBtn.addEventListener('click', closeQuiz);
}

document.getElementById('report-back-btn')?.addEventListener('click', closeQuiz);
document.getElementById('report-print-btn')?.addEventListener('click', () => window.print());

const qRestartBtn = document.getElementById('quiz-restart-btn');
if (qRestartBtn) {
  qRestartBtn.addEventListener('click', () => {
    loadQuiz(currentTestId, currentTestTitle, currentTestDuration, currentQuizMode);
  });
}

// Interactive brand title spotlight mouse tracker
document.addEventListener('mousemove', (e) => {
  const title = document.querySelector('.brand-title.interactive-outline');
  if (!title) return;
  
  const rect = title.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  
  if (x >= -80 && x <= rect.width + 80 && y >= -80 && y <= rect.height + 80) {
    title.style.setProperty('--mouse-x', `${x}px`);
    title.style.setProperty('--mouse-y', `${y}px`);
  } else {
    title.style.setProperty('--mouse-x', `-500px`);
    title.style.setProperty('--mouse-y', `-500px`);
  }
});

// Ping Render proxy server to wake it up from sleep mode asynchronously on load
(function wakeUpRenderProxy() {
  fetch('https://nightingale-9n2c.onrender.com/health', { cache: 'no-store' }).catch(() => {});
})();



