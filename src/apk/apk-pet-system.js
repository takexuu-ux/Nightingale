// Redesigned Studio-Grade Interactive Study Companions (Nova, Mochi, Lumi)
// Smooth 3D-shaded radial gradients + subtle gloss + eye/head/body reactions to scroll, clicks & tabs (Zero text bubbles)

const PET_KEY = 'nnl_companion_pet_id';
const PET_ENABLED_KEY = 'nnl_companion_pet_enabled';
let petSvgSeq = 0;

const PET_DEFINITIONS = [
  {
    id: 'nova',
    name: 'Nova',
    getSvg: () => {
      const uid = ++petSvgSeq;
      return `
      <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none" xmlns="http://www.w3.org/2000/svg" class="apk-pet-svg-root">
        <defs>
          <radialGradient id="nvShell_${uid}" cx="35%" cy="28%" r="72%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="55%" stop-color="#E7E0FF"/>
            <stop offset="100%" stop-color="#B9A6F5"/>
          </radialGradient>
          <linearGradient id="nvVisor_${uid}" x1="14" y1="22" x2="50" y2="48" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#221942"/>
            <stop offset="100%" stop-color="#110C24"/>
          </linearGradient>
          <linearGradient id="nvCap_${uid}" x1="22" y1="7" x2="42" y2="17" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#A78BFA"/>
            <stop offset="100%" stop-color="#6C4FD6"/>
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="59" rx="14" ry="2.8" fill="rgba(16,10,36,0.34)" class="pet-shadow"/>
        <g class="pet-body-group">
          <!-- Side Ear Pods -->
          <rect x="6.5" y="29" width="6" height="13" rx="3" fill="#7C5CE0"/>
          <rect x="6.5" y="29" width="6" height="13" rx="3" fill="url(#nvCap_${uid})"/>
          <rect x="51.5" y="29" width="6" height="13" rx="3" fill="#7C5CE0"/>
          <rect x="51.5" y="29" width="6" height="13" rx="3" fill="url(#nvCap_${uid})"/>
          <!-- Smooth Rounded Pod Body -->
          <rect x="10.5" y="15" width="43" height="39" rx="19.5" fill="#E4DBFF"/>
          <rect x="10.5" y="15" width="43" height="39" rx="19.5" fill="url(#nvShell_${uid})" stroke="rgba(255,255,255,0.65)" stroke-width="1"/>
          <!-- Nurse Crest -->
          <path d="M23.5 15.5 C25 10.5 28 9.2 32 9.2 C36 9.2 39 10.5 40.5 15.5 Z" fill="#7C5CE0"/>
          <path d="M23.5 15.5 C25 10.5 28 9.2 32 9.2 C36 9.2 39 10.5 40.5 15.5 Z" fill="url(#nvCap_${uid})"/>
          <path d="M32 10.8 V14 M30.4 12.4 H33.6" stroke="#FFFFFF" stroke-width="1.35" stroke-linecap="round"/>
          <!-- Glossy Visor Glass -->
          <rect x="15.5" y="23" width="33" height="23" rx="11.5" fill="#181130"/>
          <rect x="15.5" y="23" width="33" height="23" rx="11.5" fill="url(#nvVisor_${uid})" stroke="rgba(167,139,250,0.45)" stroke-width="1"/>
          <path d="M21 25.5 C26 24.3 38 24.3 43 25.5" stroke="rgba(255,255,255,0.22)" stroke-width="1.4" stroke-linecap="round"/>
          <!-- Expressive Glowing Eyes -->
          <g class="pet-face-rig">
            <g class="pet-pupil-group">
              <g class="pet-eye-blink">
                <ellipse class="pet-eye-open" cx="25.5" cy="34.5" rx="3.1" ry="4.1" fill="#C4B5FD"/>
                <ellipse class="pet-eye-open" cx="38.5" cy="34.5" rx="3.1" ry="4.1" fill="#C4B5FD"/>
                <circle class="pet-eye-open" cx="24.6" cy="32.9" r="1.15" fill="#FFFFFF"/>
                <circle class="pet-eye-open" cx="37.6" cy="32.9" r="1.15" fill="#FFFFFF"/>
              </g>
              <path class="pet-eye-happy" d="M22.2 35 Q25.5 31 28.8 35" stroke="#D8CCFF" stroke-width="2.4" stroke-linecap="round" fill="none"/>
              <path class="pet-eye-happy" d="M35.2 35 Q38.5 31 41.8 35" stroke="#D8CCFF" stroke-width="2.4" stroke-linecap="round" fill="none"/>
            </g>
            <!-- Soft Cheek Glow -->
            <ellipse cx="21" cy="39.5" rx="2.3" ry="1.2" fill="rgba(244,114,182,0.45)"/>
            <ellipse cx="43" cy="39.5" rx="2.3" ry="1.2" fill="rgba(244,114,182,0.45)"/>
            <path class="pet-smile" d="M29.6 39.2 Q32 41.4 34.4 39.2" stroke="#A78BFA" stroke-width="1.6" stroke-linecap="round" fill="none"/>
          </g>
        </g>
      </svg>
    `;
    }
  },
  {
    id: 'mochi',
    name: 'Mochi',
    getSvg: () => {
      const uid = ++petSvgSeq;
      return `
      <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none" xmlns="http://www.w3.org/2000/svg" class="apk-pet-svg-root">
        <defs>
          <radialGradient id="mcCoat_${uid}" cx="38%" cy="28%" r="72%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="68%" stop-color="#F2ECFF"/>
            <stop offset="100%" stop-color="#D4C5FA"/>
          </radialGradient>
          <linearGradient id="mcEar_${uid}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#F9A8D4"/>
            <stop offset="100%" stop-color="#C084FC"/>
          </linearGradient>
        </defs>
        <ellipse cx="32" cy="59" rx="14" ry="2.8" fill="rgba(16,10,36,0.28)" class="pet-shadow"/>
        <g class="pet-body-group">
          <path d="M16 25 C14 14 19 10 26.5 18 Z" fill="#EFE7FF"/>
          <path d="M48 25 C50 14 45 10 37.5 18 Z" fill="#EFE7FF"/>
          <path d="M16 25 C14 14 19 10 26.5 18 Z" fill="url(#mcCoat_${uid})"/>
          <path d="M48 25 C50 14 45 10 37.5 18 Z" fill="url(#mcCoat_${uid})"/>
          <path d="M18 23.5 C17 16.5 20.2 14.5 24.5 19 Z" fill="url(#mcEar_${uid})" opacity="0.85"/>
          <path d="M46 23.5 C47 16.5 43.8 14.5 39.5 19 Z" fill="url(#mcEar_${uid})" opacity="0.85"/>
          <rect x="11" y="16.5" width="42" height="37" rx="18.5" fill="#EFE7FF"/>
          <rect x="11" y="16.5" width="42" height="37" rx="18.5" fill="url(#mcCoat_${uid})" stroke="rgba(167,139,250,0.45)" stroke-width="1"/>
          <path d="M21 20 C27 17.8 37 17.8 43 20" stroke="rgba(255,255,255,0.8)" stroke-width="1.6" stroke-linecap="round"/>
          <g class="pet-face-rig">
            <g class="pet-pupil-group">
              <g class="pet-eye-blink">
                <circle class="pet-eye-open" cx="24.5" cy="34" r="3.6" fill="#231942"/>
                <circle class="pet-eye-open" cx="39.5" cy="34" r="3.6" fill="#231942"/>
                <circle class="pet-eye-open" cx="23.4" cy="32.5" r="1.35" fill="#FFFFFF"/>
                <circle class="pet-eye-open" cx="38.4" cy="32.5" r="1.35" fill="#FFFFFF"/>
              </g>
              <path class="pet-eye-happy" d="M21 34.5 Q24.5 30.8 28 34.5" stroke="#231942" stroke-width="2.2" stroke-linecap="round" fill="none"/>
              <path class="pet-eye-happy" d="M36 34.5 Q39.5 30.8 43 34.5" stroke="#231942" stroke-width="2.2" stroke-linecap="round" fill="none"/>
            </g>
            <ellipse cx="19.2" cy="38.2" rx="3" ry="1.6" fill="rgba(244,114,182,0.5)"/>
            <ellipse cx="44.8" cy="38.2" rx="3" ry="1.6" fill="rgba(244,114,182,0.5)"/>
            <path d="M29.4 38.6 Q32 41 32 38.6 Q32 41 34.6 38.6" stroke="#3B2B6E" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
          </g>
          <!-- Soft Scarf -->
          <path d="M20 48.5 Q32 52 44 48.5" stroke="#8E74E5" stroke-width="4" stroke-linecap="round"/>
          <circle cx="32" cy="50.5" r="2.6" fill="#FDE047"/>
        </g>
      </svg>
    `;
    }
  },
  {
    id: 'lumi',
    name: 'Lumi',
    getSvg: () => {
      const uid = ++petSvgSeq;
      return `
      <svg viewBox="0 0 64 64" width="100%" height="100%" fill="none" xmlns="http://www.w3.org/2000/svg" class="apk-pet-svg-root">
        <defs>
          <radialGradient id="lmPlum_${uid}" cx="38%" cy="25%" r="74%">
            <stop offset="0%" stop-color="#8B6EE8"/>
            <stop offset="65%" stop-color="#5B3EA8"/>
            <stop offset="100%" stop-color="#35206E"/>
          </radialGradient>
          <radialGradient id="lmBelly_${uid}" cx="50%" cy="35%" r="65%">
            <stop offset="0%" stop-color="#FFFFFF"/>
            <stop offset="100%" stop-color="#E4D9FF"/>
          </radialGradient>
        </defs>
        <ellipse cx="32" cy="59" rx="13" ry="2.6" fill="rgba(16,10,36,0.3)" class="pet-shadow"/>
        <g class="pet-body-group">
          <path d="M18 20 C16 14 21 13 25 18 Z" fill="#6C4FD6"/>
          <path d="M46 20 C48 14 43 13 39 18 Z" fill="#6C4FD6"/>
          <rect x="13" y="15" width="38" height="39" rx="18" fill="#5B3EA8"/>
          <rect x="13" y="15" width="38" height="39" rx="18" fill="url(#lmPlum_${uid})" stroke="rgba(255,255,255,0.28)" stroke-width="1"/>
          <ellipse cx="32" cy="42.5" rx="12" ry="9" fill="#EFE8FF"/>
          <ellipse cx="32" cy="42.5" rx="12" ry="9" fill="url(#lmBelly_${uid})"/>
          <g class="pet-face-rig">
            <circle cx="24.5" cy="29.5" r="7.2" fill="#FFFFFF"/>
            <circle cx="39.5" cy="29.5" r="7.2" fill="#FFFFFF"/>
            <g class="pet-pupil-group">
              <g class="pet-eye-blink">
                <circle class="pet-eye-open" cx="25" cy="29.8" r="3.8" fill="#1A1233"/>
                <circle class="pet-eye-open" cx="39" cy="29.8" r="3.8" fill="#1A1233"/>
                <circle class="pet-eye-open" cx="23.8" cy="28.3" r="1.4" fill="#FFFFFF"/>
                <circle class="pet-eye-open" cx="37.8" cy="28.3" r="1.4" fill="#FFFFFF"/>
              </g>
              <path class="pet-eye-happy" d="M21.8 30 Q25 26.8 28.2 30" stroke="#1A1233" stroke-width="2.1" stroke-linecap="round" fill="none"/>
              <path class="pet-eye-happy" d="M35.8 30 Q39 26.8 42.2 30" stroke="#1A1233" stroke-width="2.1" stroke-linecap="round" fill="none"/>
            </g>
            <path d="M30 33.5 L34 33.5 L32 37 Z" fill="#FBBF24"/>
          </g>
        </g>
      </svg>
    `;
    }
  }
];

export function isPetEnabled() {
  try { return localStorage.getItem(PET_ENABLED_KEY) !== 'false'; } catch { return true; }
}

export function setPetEnabled(val) {
  try { localStorage.setItem(PET_ENABLED_KEY, val ? 'true' : 'false'); } catch {}
  syncPetDom();
}

export function getActivePetId() {
  try {
    const id = localStorage.getItem(PET_KEY);
    return PET_DEFINITIONS.some((p) => p.id === id) ? id : 'nova';
  } catch { return 'nova'; }
}

export function setActivePetId(id) {
  if (!PET_DEFINITIONS.some((p) => p.id === id)) return;
  try { localStorage.setItem(PET_KEY, id); } catch {}
  syncPetDom();
  triggerPetReaction('tap', 900);
}

export function getAvailablePets() { return PET_DEFINITIONS; }
export function getPetName(id) { return PET_DEFINITIONS.find((p) => p.id === id)?.name || 'Nova'; }
export function getCompanionSvg(id) { return (PET_DEFINITIONS.find((p) => p.id === id) || PET_DEFINITIONS[0]).getSvg(); }

let petEl = null;
let petStateTimer = null;
let lastScrollY = typeof window !== 'undefined' ? window.scrollY : 0;

function clearPetStates() {
  if (!petEl) return;
  petEl.classList.remove('is-tapped', 'is-looking-down', 'is-looking-up', 'is-nav-bounce');
}

function setPetLook(px, py, tiltDeg = 0) {
  if (!petEl) return;
  petEl.style.setProperty('--pet-px', `${px}px`);
  petEl.style.setProperty('--pet-py', `${py}px`);
  petEl.style.setProperty('--pet-tilt', `${tiltDeg}deg`);
}

function triggerPetReaction(kind, durationMs = 700) {
  if (!petEl) return;
  clearPetStates();
  clearTimeout(petStateTimer);
  if (kind === 'tap') petEl.classList.add('is-tapped');
  else if (kind === 'down') petEl.classList.add('is-looking-down');
  else if (kind === 'up') petEl.classList.add('is-looking-up');
  else if (kind === 'nav') petEl.classList.add('is-nav-bounce');
  petStateTimer = setTimeout(() => {
    clearPetStates();
    setPetLook(0, 0, 0);
  }, durationMs);
}

function syncPetDom() {
  const on = isPetEnabled();
  if (!on) {
    if (petEl) petEl.style.display = 'none';
    return;
  }
  if (!petEl) return;
  petEl.style.display = 'flex';
  const def = PET_DEFINITIONS.find((p) => p.id === getActivePetId()) || PET_DEFINITIONS[0];
  petEl.innerHTML = def.getSvg();
  petEl.setAttribute('aria-label', `${def.name} study companion`);
}

export function initPetSystem() {
  if (typeof document === 'undefined') return;
  const authEl = document.getElementById('auth-screen');
  const isAuthPage = Boolean(authEl && !authEl.classList.contains('hide') && !localStorage.getItem('nnl_access_token') && localStorage.getItem('nnl_guest_mode') !== 'true');
  if (isAuthPage || document.body.classList.contains('apk-is-auth')) return;

  if (!document.getElementById('apk-companion-pet')) {
    petEl = document.createElement('button');
    petEl.type = 'button';
    petEl.id = 'apk-companion-pet';
    petEl.className = 'apk-floating-pet';
    petEl.style.background = 'transparent';
    petEl.style.border = 'none';
    petEl.style.padding = '0';
    document.body.appendChild(petEl);
  } else {
    petEl = document.getElementById('apk-companion-pet');
  }

  syncPetDom();

  if (!petEl.__petBound) {
    petEl.__petBound = true;
    petEl.addEventListener('click', (e) => {
      e.stopPropagation();
      triggerPetReaction('tap', 950);
    });

    window.addEventListener('scroll', () => {
      if (!petEl || !isPetEnabled()) return;
      const curY = window.scrollY;
      const dy = curY - lastScrollY;
      lastScrollY = curY;
      if (Math.abs(dy) < 4) return;
      if (dy > 0) {
        setPetLook(0, 1.8, -4);
        triggerPetReaction('down', 420);
      } else {
        setPetLook(0, -1.8, 4);
        triggerPetReaction('up', 420);
      }
    }, { passive: true });

    document.addEventListener('pointerdown', (e) => {
      if (!petEl || !isPetEnabled() || e.target.closest('#apk-companion-pet')) return;
      const rect = petEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = Math.max(-1, Math.min(1, (e.clientX - cx) / 220));
      const dy = Math.max(-1, Math.min(1, (e.clientY - cy) / 220));
      setPetLook((dx * 2.2).toFixed(1), (dy * 1.8).toFixed(1), (dx * 5).toFixed(1));
      if (e.target.closest('.nav-tab, .filter-chip, .section-mode-tab, .explore-tab, .saarthi-mode-btn')) {
        triggerPetReaction('nav', 600);
      } else {
        clearTimeout(petStateTimer);
        petStateTimer = setTimeout(() => setPetLook(0, 0, 0), 650);
      }
    }, { passive: true });
  }
}
