// Nightingale Interactive Study Companion Engine
// Pure eye-pupil, head-tilt, ear/wing & body animations reacting to scroll, clicks, and tab switches (zero text bubbles).
import { getRealAccessToken, isGuestSession } from '../utils/authSession.js';

const STORAGE_PET_KEY = 'nnl_companion_pet_id_v2';
const STORAGE_ENABLED_KEY = 'nnl_companion_pet_enabled';

export function isPetEnabled() {
  try {
    return localStorage.getItem(STORAGE_ENABLED_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function setPetEnabled(enabled) {
  try {
    localStorage.setItem(STORAGE_ENABLED_KEY, enabled ? 'true' : 'false');
  } catch {}
  syncPetVisibility();
}

export const PET_CATALOG = [
  {
    id: 'lumi',
    name: 'Lumi',
    tagline: 'Midnight Owl',
    getSvg: (expr) => getCompanionSvgById('lumi', expr)
  },
  {
    id: 'mochi',
    name: 'Mochi',
    tagline: 'Study Kitty',
    getSvg: (expr) => getCompanionSvgById('mochi', expr)
  },
  {
    id: 'koda',
    name: 'Koda',
    tagline: 'Cobalt Fox',
    getSvg: (expr) => getCompanionSvgById('koda', expr)
  }
];

export function getAvailablePets() {
  return PET_CATALOG;
}

export function getActivePetId() {
  try {
    const id = localStorage.getItem(STORAGE_PET_KEY);
    if (PET_CATALOG.some((p) => p.id === id)) return id;
  } catch {}
  return 'lumi';
}

export function setActivePetId(petId = 'lumi') {
  const valid = PET_CATALOG.some((p) => p.id === petId) ? petId : 'lumi';
  try {
    localStorage.setItem(STORAGE_PET_KEY, valid);
  } catch {}
  const root = document.getElementById('apk-companion-pet');
  const avatar = root?.querySelector('.apk-pet-avatar');
  if (avatar) {
    avatar.innerHTML = getCompanionSvgById(valid, 'happy');
    setTimeout(() => {
      if (avatar) avatar.innerHTML = getCompanionSvgById(valid, 'default');
    }, 900);
  }
}

export function getPetName(petId = getActivePetId()) {
  return PET_CATALOG.find((p) => p.id === petId)?.name || 'Lumi';
}

export function getCompanionSvg(expression = 'default', petId = getActivePetId()) {
  return getCompanionSvgById(petId, expression);
}

export function getLumiSvg(expression = 'default') {
  return getCompanionSvgById('lumi', expression);
}

export function getMochiAvatarMarkup(expr = 'default') {
  return getCompanionSvgById('mochi', expr);
}

export function getKodaAvatarMarkup(expr = 'default') {
  return getCompanionSvgById(getActivePetId(), expr);
}

export function showMochiSpeech() { showKodaSpeech(); }
export function showKodaSpeech() {
  const root = document.getElementById('apk-companion-pet');
  if (!root) return;
  root.querySelectorAll('.mochi-speech-bubble, .koda-speech-bubble, .apk-pet-speech-bubble').forEach((b) => b.remove());
}

function renderEyesAndMouth(expr, eyeY = 34, leftX = 27, rightX = 45, mouthY = 44) {
  if (expr === 'happy' || expr === 'excited' || expr === 'cheer') {
    return `
      <g class="pet-eye-wrap">
        <path d="M ${leftX - 5} ${eyeY + 1} Q ${leftX} ${eyeY - 6} ${leftX + 5} ${eyeY + 1}" stroke="#1E1B4B" stroke-width="2.8" stroke-linecap="round" fill="none"/>
        <path d="M ${rightX - 5} ${eyeY + 1} Q ${rightX} ${eyeY - 6} ${rightX + 5} ${eyeY + 1}" stroke="#1E1B4B" stroke-width="2.8" stroke-linecap="round" fill="none"/>
      </g>
      <path d="M ${(leftX + rightX) / 2 - 4} ${mouthY} Q ${(leftX + rightX) / 2} ${mouthY + 4} ${(leftX + rightX) / 2 + 4} ${mouthY}" stroke="#1E1B4B" stroke-width="2.1" stroke-linecap="round" fill="none"/>
    `;
  }
  return `
    <g class="pet-eye-wrap">
      <circle cx="${leftX}" cy="${eyeY}" r="5.4" fill="#FFFFFF" stroke="#1E1B4B" stroke-width="1.3"/>
      <circle cx="${rightX}" cy="${eyeY}" r="5.4" fill="#FFFFFF" stroke="#1E1B4B" stroke-width="1.3"/>
      <g class="pet-pupils">
        <circle cx="${leftX}" cy="${eyeY}" r="3.1" fill="#1E1B4B"/>
        <circle cx="${leftX + 1.2}" cy="${eyeY - 1.2}" r="1.15" fill="#FFFFFF"/>
        <circle cx="${rightX}" cy="${eyeY}" r="3.1" fill="#1E1B4B"/>
        <circle cx="${rightX + 1.2}" cy="${eyeY - 1.2}" r="1.15" fill="#FFFFFF"/>
      </g>
    </g>
    <path d="M ${(leftX + rightX) / 2 - 3.2} ${mouthY} Q ${(leftX + rightX) / 2} ${mouthY + 2.8} ${(leftX + rightX) / 2 + 3.2} ${mouthY}" stroke="#1E1B4B" stroke-width="2" stroke-linecap="round" fill="none"/>
  `;
}

export function getCompanionSvgById(petId = 'lumi', expr = 'default') {
  if (petId === 'mochi') {
    return `
      <div class="pet-avatar-shell" data-pet="mochi" data-expr="${expr}">
        <svg class="pet-svg" viewBox="0 0 72 72" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="mochiCoat" x1="16" y1="14" x2="56" y2="62" gradientUnits="userSpaceOnUse">
              <stop stop-color="#FFFFFF"/>
              <stop offset="1" stop-color="#E9E2FC"/>
            </linearGradient>
            <linearGradient id="mochiEar" x1="18" y1="10" x2="54" y2="26" gradientUnits="userSpaceOnUse">
              <stop stop-color="#A78BFA"/>
              <stop offset="1" stop-color="#6C4FD6"/>
            </linearGradient>
          </defs>
          <ellipse cx="36" cy="65" rx="18" ry="3.5" fill="rgba(17,12,34,0.22)"/>
          <g class="pet-body-motion">
            <g class="pet-ear-left">
              <path d="M18 28 L15 11 L30 19 Z" fill="url(#mochiEar)" stroke="#1E1B4B" stroke-width="1.8" stroke-linejoin="round"/>
              <path d="M19 24 L18 15 L26 20 Z" fill="#FBCFE8"/>
            </g>
            <g class="pet-ear-right">
              <path d="M54 28 L57 11 L42 19 Z" fill="url(#mochiEar)" stroke="#1E1B4B" stroke-width="1.8" stroke-linejoin="round"/>
              <path d="M53 24 L54 15 L46 20 Z" fill="#FBCFE8"/>
            </g>
            <rect x="16" y="20" width="40" height="38" rx="19" fill="url(#mochiCoat)" stroke="#1E1B4B" stroke-width="2"/>
            <!-- Soft lavender blush -->
            <ellipse cx="22" cy="40" rx="3.4" ry="2" fill="#F472B6" opacity="0.45"/>
            <ellipse cx="50" cy="40" rx="3.4" ry="2" fill="#F472B6" opacity="0.45"/>
            <!-- Cute pink nose -->
            <polygon points="34,37 38,37 36,39.5" fill="#EC4899"/>
            ${renderEyesAndMouth(expr, 33, 27, 45, 42)}
            <!-- Paws -->
            <ellipse cx="26" cy="58" rx="4.5" ry="3" fill="#FFFFFF" stroke="#1E1B4B" stroke-width="1.6"/>
            <ellipse cx="46" cy="58" rx="4.5" ry="3" fill="#FFFFFF" stroke="#1E1B4B" stroke-width="1.6"/>
          </g>
        </svg>
      </div>
    `;
  }

  if (petId === 'koda') {
    return `
      <div class="pet-avatar-shell" data-pet="koda" data-expr="${expr}">
        <svg class="pet-svg" viewBox="0 0 72 72" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="kodaBodyGrad" x1="16" y1="14" x2="56" y2="60" gradientUnits="userSpaceOnUse">
              <stop stop-color="#FB923C"/>
              <stop offset="1" stop-color="#EA580C"/>
            </linearGradient>
          </defs>
          <ellipse cx="36" cy="65" rx="18" ry="3.5" fill="rgba(17,12,34,0.22)"/>
          <g class="pet-body-motion">
            <g class="pet-ear-left">
              <path d="M18 30 C12 16 17 9 28 16 Z" fill="url(#kodaBodyGrad)" stroke="#1E1B4B" stroke-width="1.8" stroke-linejoin="round"/>
              <path d="M19 25 L18 16 L24 19 Z" fill="#FEF3C7"/>
            </g>
            <g class="pet-ear-right">
              <path d="M54 30 C60 16 55 9 44 16 Z" fill="url(#kodaBodyGrad)" stroke="#1E1B4B" stroke-width="1.8" stroke-linejoin="round"/>
              <path d="M53 25 L54 16 L48 19 Z" fill="#FEF3C7"/>
            </g>
            <path d="M15 39 C15 24 24 17 36 17 C48 17 57 24 57 39 C57 52 48 58 36 58 C24 58 15 52 15 39 Z" fill="url(#kodaBodyGrad)" stroke="#1E1B4B" stroke-width="2"/>
            <path d="M22 44 C22 52 29 56 36 56 C43 56 50 52 50 44 C46 37 42 35 36 35 C30 35 26 37 22 44 Z" fill="#FFFBEB"/>
            <polygon points="34,37 38,37 36,39.5" fill="#1E1B4B"/>
            ${renderEyesAndMouth(expr, 32, 27, 45, 42)}
            <ellipse cx="26" cy="58" rx="4.2" ry="2.8" fill="#FEF3C7" stroke="#1E1B4B" stroke-width="1.6"/>
            <ellipse cx="46" cy="58" rx="4.2" ry="2.8" fill="#FEF3C7" stroke="#1E1B4B" stroke-width="1.6"/>
          </g>
        </svg>
      </div>
    `;
  }

  // Default: Lumi (Midnight Nightingale Owl with mini nurse badge & flapping wings)
  return `
    <div class="pet-avatar-shell" data-pet="lumi" data-expr="${expr}">
      <svg class="pet-svg" viewBox="0 0 72 72" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="lumiPlume" x1="16" y1="12" x2="56" y2="60" gradientUnits="userSpaceOnUse">
            <stop stop-color="#8B6FF0"/>
            <stop offset="0.55" stop-color="#6C4FD6"/>
            <stop offset="1" stop-color="#4B32A8"/>
          </linearGradient>
          <linearGradient id="lumiBelly" x1="24" y1="36" x2="48" y2="58" gradientUnits="userSpaceOnUse">
            <stop stop-color="#FFFFFF"/>
            <stop offset="1" stop-color="#E9DFFE"/>
          </linearGradient>
        </defs>
        <ellipse cx="36" cy="65" rx="18" ry="3.5" fill="rgba(17,12,34,0.24)"/>
        <g class="pet-body-motion">
          <!-- Side wings (rotate cleanly on reaction/scroll) -->
          <path class="pet-ear-left" d="M16 38 C9 42 10 53 19 54 Z" fill="#5A3EC2" stroke="#1E1B4B" stroke-width="1.8" stroke-linejoin="round"/>
          <path class="pet-ear-right" d="M56 38 C63 42 62 53 53 54 Z" fill="#5A3EC2" stroke="#1E1B4B" stroke-width="1.8" stroke-linejoin="round"/>
          <!-- Rounded body silhouette -->
          <rect x="16" y="16" width="40" height="44" rx="20" fill="url(#lumiPlume)" stroke="#1E1B4B" stroke-width="2"/>
          <!-- Ear tufts -->
          <path d="M19 20 L16 12 L26 16 Z" fill="#6C4FD6" stroke="#1E1B4B" stroke-width="1.7" stroke-linejoin="round"/>
          <path d="M53 20 L56 12 L46 16 Z" fill="#6C4FD6" stroke="#1E1B4B" stroke-width="1.7" stroke-linejoin="round"/>
          <!-- Cream facial disc & belly -->
          <path d="M20 35 C20 26 31 24 36 30 C41 24 52 26 52 35 C52 46 47 57 36 57 C25 57 20 46 20 35 Z" fill="url(#lumiBelly)"/>
          <!-- Tiny lavender crest badge -->
          <circle cx="36" cy="21.5" r="3" fill="#DDD6FE" stroke="#1E1B4B" stroke-width="1.2"/>
          <!-- Golden beak -->
          <polygon points="33.5,37 38.5,37 36,41" fill="#FBBF24" stroke="#1E1B4B" stroke-width="1.3" stroke-linejoin="round"/>
          ${renderEyesAndMouth(expr, 33, 27, 45, 43)}
          <!-- Tiny feet -->
          <ellipse cx="29" cy="60.5" rx="4" ry="2.2" fill="#FBBF24" stroke="#1E1B4B" stroke-width="1.4"/>
          <ellipse cx="43" cy="60.5" rx="4" ry="2.2" fill="#FBBF24" stroke="#1E1B4B" stroke-width="1.4"/>
        </g>
      </svg>
    </div>
  `;
}

export function isLoginScreenActive() {
  if (typeof document === 'undefined') return false;
  if (getRealAccessToken() || isGuestSession()) return false;
  if (document.body.classList.contains('on-login-screen')) return true;
  const authScreen = document.getElementById('auth-screen');
  return Boolean(authScreen && !authScreen.classList.contains('hide'));
}

export function syncPetVisibility() {
  const root = document.getElementById('apk-companion-pet');
  if (!root) return;
  const authOverlay = document.getElementById('auth-screen');
  const hasSession = Boolean(getRealAccessToken() || isGuestSession());
  const onLogin = !hasSession && (document.body.classList.contains('on-login-screen') || (authOverlay && !authOverlay.classList.contains('hide')));

  if (!isPetEnabled() || onLogin) {
    root.style.setProperty('display', 'none', 'important');
    root.classList.add('hide');
  } else {
    root.classList.remove('hide', 'hide-on-auth');
    root.style.removeProperty('display');
    root.style.setProperty('display', 'inline-flex', 'important');
    root.style.setProperty('visibility', 'visible', 'important');
    root.style.setProperty('opacity', '1', 'important');
  }
}

let reactionTimer = null;
export function triggerPetReaction(expr = 'happy', durationMs = 1100) {
  const root = document.getElementById('apk-companion-pet');
  if (!root || !isPetEnabled()) return;
  const avatar = root.querySelector('.apk-pet-avatar');
  if (!avatar) return;

  root.querySelectorAll('.mochi-speech-bubble, .koda-speech-bubble, .apk-pet-speech-bubble').forEach((b) => b.remove());
  const petId = getActivePetId();
  avatar.innerHTML = getCompanionSvgById(petId, expr);
  root.classList.remove('koda-pop-react');
  void root.offsetWidth;
  root.classList.add('koda-pop-react');

  clearTimeout(reactionTimer);
  reactionTimer = setTimeout(() => {
    avatar.innerHTML = getCompanionSvgById(getActivePetId(), 'default');
    root.classList.remove('koda-pop-react');
  }, durationMs);
}

export function dodgePetTo(corner = 'bottom-right') {
  const root = document.getElementById('apk-companion-pet');
  if (!root) return;
  if (corner === 'top-right') {
    root.style.top = 'max(14px, env(safe-area-inset-top, 14px))';
    root.style.bottom = 'auto';
    root.style.right = '16px';
    root.style.left = 'auto';
  } else {
    root.style.top = 'auto';
    root.style.bottom = '88px';
    root.style.right = '16px';
    root.style.left = 'auto';
  }
}

export function initPetSystem() {
  initCompanionPet();
}

export function initCompanionPet() {
  if (typeof document === 'undefined') return;

  let root = document.getElementById('apk-companion-pet');
  if (!root) {
    root = document.createElement('div');
    root.id = 'apk-companion-pet';
    root.className = 'apk-companion-pet';
    root.setAttribute('role', 'button');
    root.setAttribute('aria-label', 'Nightingale Study Companion');
    root.innerHTML = `<div class="apk-pet-avatar">${getCompanionSvgById(getActivePetId(), 'default')}</div>`;
    document.body.appendChild(root);
  } else if (!root.dataset.kodaWired) {
    const avatar = root.querySelector('.apk-pet-avatar');
    if (avatar) avatar.innerHTML = getCompanionSvgById(getActivePetId(), 'default');
  }

  syncPetVisibility();
  if (root.dataset.kodaWired === '1') return;
  root.dataset.kodaWired = '1';
  dodgePetTo('bottom-right');

  let gazeResetTimer = null;
  let lastScrollY = window.scrollY || 0;
  let scrollRaf = false;

  const setGazeAndTilt = (px, py, tiltDeg = 0, wingDeg = 0) => {
    root.style.setProperty('--pet-px', `${px.toFixed(2)}px`);
    root.style.setProperty('--pet-py', `${py.toFixed(2)}px`);
    root.style.setProperty('--pet-tilt', `${tiltDeg.toFixed(2)}deg`);
    root.style.setProperty('--pet-wing', `${wingDeg.toFixed(2)}deg`);
    clearTimeout(gazeResetTimer);
    gazeResetTimer = setTimeout(() => {
      root.style.setProperty('--pet-px', '0px');
      root.style.setProperty('--pet-py', '0px');
      root.style.setProperty('--pet-tilt', '0deg');
      root.style.setProperty('--pet-wing', '0deg');
      root.classList.remove('pet-scrolling', 'pet-perk');
    }, 260);
  };

  // 1. Live Scroll Reaction: pupils track scroll direction + slight body lean & wing/ear flutter
  window.addEventListener('scroll', () => {
    if (scrollRaf || !isPetEnabled()) return;
    scrollRaf = true;
    requestAnimationFrame(() => {
      scrollRaf = false;
      const curY = window.scrollY || document.documentElement.scrollTop || 0;
      const dy = curY - lastScrollY;
      lastScrollY = curY;
      if (Math.abs(dy) < 2) return;
      const down = dy > 0;
      root.classList.add('pet-scrolling');
      setGazeAndTilt(down ? -0.6 : 0.6, down ? 2.1 : -2.1, down ? -4.5 : 4.5, down ? 8 : -8);
    });
  }, { passive: true });

  // 2. Live Tap / Click Reaction: glances toward tap coordinates & perks up subtly
  document.addEventListener('pointerdown', (e) => {
    if (!isPetEnabled() || root.contains(e.target)) return;
    const rect = root.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = Math.max(-1, Math.min(1, ((e.clientX || cx) - cx) / 180));
    const dy = Math.max(-1, Math.min(1, ((e.clientY || cy) - cy) / 220));
    root.classList.add('pet-perk');
    setGazeAndTilt(dx * 2.1, dy * 2.1, dx * 5, Math.abs(dx) * 9);

    // 3. Tab Switch / Pill Switch Reaction: happy bounce + cheerful eyes!
    if (e.target?.closest?.('.nav-tab, .section-mode-tab, .pyq-sub-chip, .pyq-mode-btn, .explore-tab, .filter-chip, .apk-theme-btn')) {
      triggerPetReaction('happy', 750);
    }
  }, { passive: true });

  // Smooth CSS blink every 3.6s without replacing SVG DOM
  setInterval(() => {
    if (document.hidden || !isPetEnabled()) return;
    root.classList.add('pet-blinking');
    setTimeout(() => root.classList.remove('pet-blinking'), 160);
  }, 3600);

  // Direct Tap on Pet -> happy squint & hop (zero text bubble)
  root.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    triggerPetReaction('happy', 1000);
  });

  // Dim safely if video viewer is open
  const observer = new MutationObserver(() => {
    const recViewer = document.getElementById('recording-viewer');
    const isVideoOpen = recViewer && !recViewer.classList.contains('hide');
    if (isVideoOpen) {
      root.style.opacity = '0.32';
      dodgePetTo('bottom-right');
    } else {
      root.style.removeProperty('opacity');
    }
  });
  observer.observe(document.body, { attributes: true, subtree: true, attributeFilter: ['class'] });

  // Touch Drag with edge snap
  let isDragging = false;
  let startX = 0, startY = 0, initialLeft = 0, initialTop = 0;
  let hasMoved = false;

  root.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    isDragging = true;
    hasMoved = false;
    startX = t.clientX;
    startY = t.clientY;
    const rect = root.getBoundingClientRect();
    initialLeft = rect.left;
    initialTop = rect.top;
    root.style.transition = 'none';
  }, { passive: true });

  window.addEventListener('touchmove', (e) => {
    if (!isDragging) return;
    const t = e.touches[0];
    const dx = t.clientX - startX;
    const dy = t.clientY - startY;
    if (Math.hypot(dx, dy) > 8) hasMoved = true;
    const newLeft = Math.max(8, Math.min(window.innerWidth - 64, initialLeft + dx));
    const newTop = Math.max(60, Math.min(window.innerHeight - 80, initialTop + dy));
    root.style.left = `${newLeft}px`;
    root.style.top = `${newTop}px`;
    root.style.bottom = 'auto';
    root.style.right = 'auto';
  }, { passive: true });

  window.addEventListener('touchend', () => {
    if (!isDragging) return;
    isDragging = false;
    root.style.transition = 'all 0.38s cubic-bezier(0.16, 1, 0.3, 1)';
    if (hasMoved) {
      const rect = root.getBoundingClientRect();
      if (rect.left < window.innerWidth / 2) {
        root.style.left = '16px';
        root.style.right = 'auto';
      } else {
        root.style.left = 'auto';
        root.style.right = '16px';
      }
    }
  }, { passive: true });
}

if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCompanionPet);
  } else {
    initCompanionPet();
  }
}
