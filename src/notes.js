// Nightingale Study Notes & PDFs Logic
// Architected for clean subject isolation, complete Medicine library (141+ verified PDFs),
// paginated API fetching, and Red Sapphire Brochure & Timetable access.

import './apk/apk-shell.js';
import { getSubjectIllustration } from './data/subjectIllustrations.js';

import { MEDICINE_SUBJECT, MEDICINE_MASTER_NOTES } from './data/medicineNotes.js';
import { ALL_MASTER_SUBJECTS, MASTER_NOTES_BY_SUBJECT } from './data/allSubjectsNotes.js';
import { RED_SAPPHIRE_DATA } from './data/redSapphireSchedule.js';
import { getBatchBaselineState, syncBatchLive, getBatchIdFromName, hydrateAndroidAuthSession } from './utils/batch104Sync.js';
import { IS_HINGLISH_APK, getPdfPreviewSrc } from './config/appMode.js';

hydrateAndroidAuthSession();

const API_BASE = '/api';

const ALLOWED_SAPPHIRE_BATCHES = IS_HINGLISH_APK
  ? ['Red Sapphire (Hinglish)', 'Blue Sapphire (Hinglish)', 'Red Sapphire (English)', 'Fast Track']
  : ['Red Sapphire (Hinglish)', 'Red Sapphire (English)'];

const SCHEDULE_SUBJECT = {
  id: 'red-sapphire-schedule',
  title: 'Red Sapphire Brochure & Timetable',
  shortTitle: 'Timetable & Brochure',
  category: 'Plan MLB Pro • Complete Schedule',
  faculty: 'Batch 103 & 104',
  isScheduleSubject: true,
  description: 'Official Plan MLB Pro Red Sapphire features breakdown, class timetable, and NNL TOC brochures.'
};

// Timeout wrapper to prevent hanging network requests
function fetchWithTimeout(url, options = {}, ms = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { ...options, signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

// Fetch all pages for any paginated NNL endpoint
async function fetchAllPaginated(path, headers, maxPages = 20) {
  const results = [];
  let url = path;
  let page = 1;

  while (url && page <= maxPages) {
    try {
      const targetUrl = url.startsWith('http')
        ? url.replace(/^https?:\/\/prod-api\.nnlone\.com/i, API_BASE)
        : (url.startsWith(API_BASE) ? url : `${API_BASE}${url}`);

      const res = await fetchWithTimeout(targetUrl, { headers });
      if (!res.ok) break;
      const json = await res.json();
      const items = json.data || json.results || [];
      if (Array.isArray(items)) results.push(...items);

      let nextUrl = json.next_page_link || json.next || null;
      if (!nextUrl && json.max_pages && page < json.max_pages) {
        const sep = path.includes('?') ? '&' : '?';
        nextUrl = `${path}${sep}page=${page + 1}`;
      }
      url = nextUrl;
      page++;
    } catch (e) {
      console.warn('[Pagination Error]', path, e);
      break;
    }
  }
  return results;
}

let activeBatch = localStorage.getItem('nnl_active_batch');
if (!activeBatch || !ALLOWED_SAPPHIRE_BATCHES.includes(activeBatch)) {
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

// In-memory state
let allSubjects = [];
let subjectNotesMap = new Map(); // subjectId -> array of notes
let currentOpenSubject = null;
let currentFilterType = 'all'; // 'all', 'handwritten', 'oncology', 'liveclass', 'revision', 'schedule'
let currentTopicFilter = 'ALL'; // system/topic sub-filter inside subject detail view
let currentScheduleLang = 'hinglish';
let brochureActiveTab = 'timetable'; // 'timetable' | 'plan' | 'brochures'
let searchQuery = '';

const initialParams = new URLSearchParams(window.location.search);
let currentSectionMode = initialParams.get('section') === 'rb104' ? 'rb104' : 'master';
let activeRbBatchId = Number(initialParams.get('batch')) === 104
  ? 104
  : (Number(initialParams.get('batch')) === 103 ? 103 : getBatchIdFromName(activeBatch));
let batch104State = getBatchBaselineState(activeRbBatchId);

// Complete Verified Subjects (Available immediately in Open Access AND Signed-In Mode — 1,319 PDFs)
const OPEN_ACCESS_SUBJECTS = [
  MEDICINE_SUBJECT,
  ...ALL_MASTER_SUBJECTS,
  SCHEDULE_SUBJECT
];

// Helper: Seed all verified master catalogs into subjectNotesMap (zero network delay, 100% isolated)
function seedVerifiedMasterCatalog() {
  subjectNotesMap.set(String(MEDICINE_SUBJECT.id), [...MEDICINE_MASTER_NOTES]);
  subjectNotesMap.set(String(SCHEDULE_SUBJECT.id), [...RED_SAPPHIRE_DATA.brochures]);
  Object.entries(MASTER_NOTES_BY_SUBJECT).forEach(([sid, notes]) => {
    subjectNotesMap.set(String(sid), [...notes]);
  });
}

// DOM Elements
const subjectsGrid = document.getElementById('subjects-grid');
const notesCatalogView = document.getElementById('notes-catalog-view');
const notesSubjectView = document.getElementById('notes-subject-view');
const notesDocList = document.getElementById('notes-doc-list');
const btnBackSubjects = document.getElementById('btn-back-subjects');
const notesSearchInput = document.getElementById('notes-search-input');
const notesSearchClear = document.getElementById('notes-search-clear');
const filterChips = document.querySelectorAll('.filter-chip');
const statSubjectsCount = document.getElementById('stat-subjects-count');
const statNotesCount = document.getElementById('stat-notes-count');
const statBatchName = document.getElementById('stat-batch-name');
const subjectDetailTitle = document.getElementById('subject-detail-title');
const subjectDetailCount = document.getElementById('subject-detail-count');
const subjectDetailBatch = document.getElementById('subject-detail-batch');
const subjectTopBatchLabel = document.getElementById('subject-top-batch-label');
const notesRefetchBtn = document.getElementById('notes-refetch-btn');

// In-App Minimal PDF Reader Modal Elements
const pdfModal = document.getElementById('pdf-modal');
const pdfModalTitle = document.getElementById('pdf-modal-title');
const pdfModalIframe = document.getElementById('pdf-modal-iframe');
const pdfModalCloseBtn = document.getElementById('pdf-modal-close-btn');
const pdfModalDownloadBtn = document.getElementById('pdf-modal-download-btn');

function getPlanIdForBatch(batchName) {
  const name = (batchName || activeBatch || '').toUpperCase();
  if (name.includes('ENGLISH') || name.includes('(ENG)')) return 79; // Red Sapphire (English)
  return 77; // Red Sapphire (Hinglish)
}

function getBatchIdForBatch(batchName) {
  const name = (batchName || activeBatch || '').toUpperCase();
  if (name.includes('ENGLISH') || name.includes('(ENG)')) return 104; // Red Sapphire (English)
  return 103; // Red Sapphire (Hinglish)
}

// Medical Subject SVG Icon Library (Clinically accurate iconography)
const SUBJECT_SVG = {
  nursing: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 4c-3.5 0-6 2.5-6 6v3h12v-3c0-3.5-2.5-6-6-6zM8 17h8M9 20h6M12 2v2"/>',
  foundation: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 4c-3.5 0-6 2.5-6 6v3h12v-3c0-3.5-2.5-6-6-6zM8 17h8M9 20h6M12 2v2"/>',
  fon: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 4c-3.5 0-6 2.5-6 6v3h12v-3c0-3.5-2.5-6-6-6zM8 17h8M9 20h6M12 2v2"/>',
  child: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 2a4 4 0 0 1 4 4c0 1.6-.9 3-2.3 3.6A5 5 0 0 1 18 14v4a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-4a5 5 0 0 1 4.3-4.4A4 4 0 0 1 12 2zM9 14v2M15 14v2"/>',
  pediatric: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 2a4 4 0 0 1 4 4c0 1.6-.9 3-2.3 3.6A5 5 0 0 1 18 14v4a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-4a5 5 0 0 1 4.3-4.4A4 4 0 0 1 12 2zM9 14v2M15 14v2"/>',
  paediatric: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 2a4 4 0 0 1 4 4c0 1.6-.9 3-2.3 3.6A5 5 0 0 1 18 14v4a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-4a5 5 0 0 1 4.3-4.4A4 4 0 0 1 12 2zM9 14v2M15 14v2"/>',
  midwifery: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/>',
  obg: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/>',
  obstetric: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/>',
  gynaec: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35zM12 7a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z"/>',
  community: '<path stroke-linecap="round" stroke-linejoin="round" d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  chn: '<path stroke-linecap="round" stroke-linejoin="round" d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  surgery: '<path stroke-linecap="round" stroke-linejoin="round" d="M14.5 4.5l5 5L7 22H2v-5L14.5 4.5zM13 6l5 5M6 18l2 2"/>',
  surgical: '<path stroke-linecap="round" stroke-linejoin="round" d="M14.5 4.5l5 5L7 22H2v-5L14.5 4.5zM13 6l5 5M6 18l2 2"/>',
  msn: '<path stroke-linecap="round" stroke-linejoin="round" d="M14.5 4.5l5 5L7 22H2v-5L14.5 4.5zM13 6l5 5M6 18l2 2"/>',
  medicine: '<path stroke-linecap="round" stroke-linejoin="round" d="M4.5 3.75v3a5.25 5.25 0 0 0 10.5 0v-3M9.75 12v3.75a3.75 3.75 0 0 0 7.5 0v-1.5m0 0a2.25 2.25 0 1 0 0-4.5 2.25 2.25 0 0 0 0 4.5zM3.5 3.75h2M14 3.75h2"/>',
  pharmacology: '<path stroke-linecap="round" stroke-linejoin="round" d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7ZM8.5 8.5l7 7"/>',
  pharma: '<path stroke-linecap="round" stroke-linejoin="round" d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7ZM8.5 8.5l7 7"/>',
  anatomy: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>',
  physiology: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>',
  mental: '<path stroke-linecap="round" stroke-linejoin="round" d="M9.5 2A4.5 4.5 0 0 0 5 6.5c0 1.34.58 2.54 1.5 3.37A4.5 4.5 0 0 0 4 14c0 1.77 1.02 3.3 2.5 4.04V20a2 2 0 0 0 2 2h2V2h-1zM14.5 2A4.5 4.5 0 0 1 19 6.5c0 1.34-.58 2.54-1.5 3.37A4.5 4.5 0 0 1 20 14c0 1.77-1.02 3.3-2.5 4.04V20a2 2 0 0 1-2 2h-2V2h1z"/>',
  psychiatr: '<path stroke-linecap="round" stroke-linejoin="round" d="M9.5 2A4.5 4.5 0 0 0 5 6.5c0 1.34.58 2.54 1.5 3.37A4.5 4.5 0 0 0 4 14c0 1.77 1.02 3.3 2.5 4.04V20a2 2 0 0 0 2 2h2V2h-1zM14.5 2A4.5 4.5 0 0 1 19 6.5c0 1.34-.58 2.54-1.5 3.37A4.5 4.5 0 0 1 20 14c0 1.77-1.02 3.3-2.5 4.04V20a2 2 0 0 1-2 2h-2V2h1z"/>',
  microbiology: '<path stroke-linecap="round" stroke-linejoin="round" d="M6 18h8M3 22h18M14 22a7 7 0 1 0-7-7M9 14l2-2M17 6l3 3-8 8-3-3 8-8zM19 4l1 1-1.5 1.5-1-1L19 4z"/>',
  pathology: '<path stroke-linecap="round" stroke-linejoin="round" d="M6 18h8M3 22h18M14 22a7 7 0 1 0-7-7M9 14l2-2M17 6l3 3-8 8-3-3 8-8zM19 4l1 1-1.5 1.5-1-1L19 4z"/>',
  nutrition: '<path stroke-linecap="round" stroke-linejoin="round" d="M10 2v5.5a4.5 4.5 0 0 0-1.5 3.4V19a3 3 0 0 0 3 3h1a3 3 0 0 0 3-3v-8.1a4.5 4.5 0 0 0-1.5-3.4V2h-4zM8 14h8"/>',
  biochem: '<path stroke-linecap="round" stroke-linejoin="round" d="M10 2v5.5a4.5 4.5 0 0 0-1.5 3.4V19a3 3 0 0 0 3 3h1a3 3 0 0 0 3-3v-8.1a4.5 4.5 0 0 0-1.5-3.4V2h-4zM8 14h8"/>',
  statistics: '<path stroke-linecap="round" stroke-linejoin="round" d="M3 3v18h18M18 17V9M13 17V5M8 17v-3M3 13l5-4 5 4 6-8"/>',
  statist: '<path stroke-linecap="round" stroke-linejoin="round" d="M3 3v18h18M18 17V9M13 17V5M8 17v-3M3 13l5-4 5 4 6-8"/>',
  biostat: '<path stroke-linecap="round" stroke-linejoin="round" d="M3 3v18h18M18 17V9M13 17V5M8 17v-3M3 13l5-4 5 4 6-8"/>',
  research: '<path stroke-linecap="round" stroke-linejoin="round" d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M15 2H9a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V3a1 1 0 0 0-1-1zM9 12h6M9 16h4"/>',
  management: '<path stroke-linecap="round" stroke-linejoin="round" d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2M15 2H9a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V3a1 1 0 0 0-1-1zM9 12h6M9 16h4"/>',
  timetable: '<path stroke-linecap="round" stroke-linejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5"/>',
  default: '<path stroke-linecap="round" stroke-linejoin="round" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM12 8v8M8 12h8"/>'
};

const DEFAULT_SVG = '<path stroke-linecap="round" stroke-linejoin="round" d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM12 8v8M8 12h8"/>';

function getSubjectIconSVG(name) {
  const lower = (name || '').toLowerCase();
  for (const [key, path] of Object.entries(SUBJECT_SVG)) {
    if (key !== 'default' && lower.includes(key)) return path;
  }
  return DEFAULT_SVG;
}

function getCleanBatchName(batch) {
  if (!batch) return 'Red Sapphire (Hinglish)';
  const bUpper = batch.toUpperCase();
  if (bUpper.includes('ENGLISH') || bUpper.includes('(ENG)')) {
    return 'Red Sapphire (English)';
  }
  return 'Red Sapphire (Hinglish)';
}

// Top Batch Dropdown Management
function initBatchDropdown() {
  const batchBtn = document.getElementById('header-batch-btn');
  const dropdown = document.getElementById('header-batch-dropdown');
  const label = document.getElementById('current-batch-label');

  if (label) label.textContent = getCleanBatchName(activeBatch);
  if (statBatchName) statBatchName.textContent = getCleanBatchName(activeBatch);

  if (dropdown) {
    dropdown.innerHTML = ALLOWED_SAPPHIRE_BATCHES.map(b => {
      const isActive = b === activeBatch;
      const cleanName = getCleanBatchName(b);
      return `<button class="dropdown-item ${isActive ? 'active' : ''}" data-batch="${b}">${cleanName}</button>`;
    }).join('');

    dropdown.querySelectorAll('.dropdown-item').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const selected = btn.getAttribute('data-batch');
        if (selected && selected !== activeBatch) {
          activeBatch = selected;
          localStorage.setItem('nnl_active_batch', activeBatch);
          if (label) label.textContent = getCleanBatchName(activeBatch);
          if (statBatchName) statBatchName.textContent = getCleanBatchName(activeBatch);
          dropdown.querySelectorAll('.dropdown-item').forEach(d => d.classList.remove('active'));
          btn.classList.add('active');
          dropdown.classList.add('hide');

          closeSubjectView();
          setRbBatchId(getBatchIdFromName(activeBatch), true);
          loadNotesRepository(true);
        } else {
          dropdown.classList.add('hide');
        }
      });
    });
  }

  if (batchBtn && dropdown) {
    batchBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      dropdown.classList.toggle('hide');
    });

    document.addEventListener('click', () => {
      dropdown.classList.add('hide');
    });
  }
}

// User Profile & Navigation Setup
function initUserHeader() {
  const token = localStorage.getItem('nnl_access_token');
  const storedPhone = localStorage.getItem('nnl_phone');
  const phone = storedPhone || (token ? 'Student' : 'Student (Open Access)');
  const phoneEl = document.getElementById('user-phone');
  const avatarEl = document.getElementById('user-avatar');
  const logoutBtn = document.getElementById('logout-btn');

  if (phoneEl) phoneEl.textContent = phone;
  if (avatarEl) avatarEl.textContent = (storedPhone || 'G').slice(0, 1).toUpperCase();

  if (logoutBtn) {
    logoutBtn.addEventListener('click', () => {
      sessionStorage.setItem('nnl_explicit_logout', 'true');
      localStorage.removeItem('nnl_access_token');
      localStorage.removeItem('nnl_refresh_token');
      try { window.AndroidAuthBridge?.clearSession?.(); } catch {}
      window.location.replace('/');
    });
  }

  const tabLive = document.getElementById('tab-live');
  if (tabLive) {
    tabLive.addEventListener('click', () => {
      window.location.href = '/';
    });
  }

  const tabVideos = document.getElementById('tab-videos');
  if (tabVideos) {
    tabVideos.addEventListener('click', () => {
      window.location.href = '/all-videos.html';
    });
  }

  const tabTests = document.getElementById('tab-tests');
  if (tabTests) {
    tabTests.addEventListener('click', () => {
      window.location.href = '/tests.html';
    });
  }

  if (IS_HINGLISH_APK) {
    const rb104LangBtn = document.getElementById('rb-lang-104');
    if (rb104LangBtn && rb104LangBtn.parentElement) rb104LangBtn.parentElement.style.display = 'none';
  }

  if (notesRefetchBtn) {
    notesRefetchBtn.addEventListener('click', () => {
      notesRefetchBtn.classList.add('spinning');
      const batchId = getBatchIdForBatch(activeBatch);
      sessionStorage.removeItem(`nnl_notes_cache_v5_${batchId}`);
      subjectNotesMap.clear();
      Promise.all([
        loadNotesRepository(true),
        triggerBatch104Sync(true)
      ]).finally(() => {
        setTimeout(() => notesRefetchBtn.classList.remove('spinning'), 600);
      });
    });
  }
}

// Categorize note strictly by title / properties
function determineNoteCategory(title) {
  const upper = (title || '').toUpperCase();
  if (upper.includes('REVISION') || upper.includes('FASTRACK')) {
    return 'REVISION';
  }
  if (upper.includes('CLASS NOTE') || upper.includes('DAY ')) {
    return 'LIVE CLASS';
  }
  return 'HANDWRITTEN';
}

// Normalize subjects into our clean verified catalog (zero duplicate cards, zero Anatomy/Medicine mixing)
const COVERED_SUBJECT_IDS = new Set([
  '73', '152', '574', '676', '631', '246', // Medicine
  '64', '569', '681',                      // Anatomy
  '66', '580', '673',                      // Nursing Foundation
  '74', '153', '575', '679', '688', '632', // Surgery
  '71', '572', '674',                      // Pharmacology
  '78', '712', '579', '678',               // OBG & Gynecology
  '75', '570', '682',                      // CHN
  '76', '578', '677',                      // Pediatrics
  '65', '576',                             // Biochemistry
  '72', '573',                             // Pathology
  '77', '67', '577', '675',                // MHN & Psychology
  '68', '224',                             // Microbiology
  '82', '80', '81', '581', '687', '227',   // Management, Education & Research
  '708', '162', '163', '571', '148', '149',// Fastrack & Aptitude
  'red-sapphire-schedule'
]);

function normalizeSubjectsList(rawSubjects) {
  const list = Array.isArray(rawSubjects) ? [...rawSubjects] : [];
  const result = [
    { ...MEDICINE_SUBJECT },
    ...ALL_MASTER_SUBJECTS.map(s => ({ ...s })),
    ...(!IS_HINGLISH_APK ? [{ ...SCHEDULE_SUBJECT }] : [])
  ];

  const seenTitles = new Set(result.map(s => (s.shortTitle || s.title).toLowerCase()));

  for (const s of list) {
    if (!s || !s.title) continue;
    if (COVERED_SUBJECT_IDS.has(String(s.id))) continue;

    const tLower = s.title.toLowerCase();
    if (
      tLower.includes('medicine') ||
      tLower.includes('oncology') ||
      tLower.includes('anatomy') ||
      tLower.includes('surgery') ||
      tLower.includes('pharma') ||
      tLower.includes('foundation') ||
      tLower.includes('midwifery') ||
      tLower.includes('obg') ||
      tLower.includes('community') ||
      tLower.includes('pediatric') ||
      tLower.includes('biochem') ||
      tLower.includes('pathology') ||
      tLower.includes('mental health') ||
      tLower.includes('psycholog') ||
      tLower.includes('(f10)') ||
      tLower.includes('(f11.0)') ||
      tLower.includes('otr')
    ) {
      continue;
    }

    if (s.handwritten_notes_count === 0 && s.notes_count === 0) continue;

    const cleanTitle = s.title.replace(/\s*\((H|E)\)\s*$/i, '').trim();
    const normKey = cleanTitle.toLowerCase();
    if (seenTitles.has(normKey)) continue;
    seenTitles.add(normKey);

    result.push({
      ...s,
      title: cleanTitle,
      apiSubjectId: s.id,
      category: s.handwritten_notes_count ? `${s.handwritten_notes_count} Notes` : 'Class Notes'
    });
  }

  return result;
}

// Fetch subjects & notes with instant verified catalog + live API sync when refreshed
async function loadNotesRepository(forceReload = false) {
  const token = localStorage.getItem('nnl_access_token');
  const isGuest = localStorage.getItem('nnl_guest_mode') === 'true' || token === 'GUEST_OPEN_ACCESS';
  const planId = getPlanIdForBatch(activeBatch);
  const batchId = getBatchIdForBatch(activeBatch);
  const cacheKey = `nnl_notes_cache_v6_${batchId}`;

  // Seed all 14 verified subjects (1,319 PDFs) immediately for instant render
  seedVerifiedMasterCatalog();
  allSubjects = normalizeSubjectsList([...OPEN_ACCESS_SUBJECTS]);

  if (!token || isGuest) {
    renderSubjectCards();
    updateTotalStats();
    return;
  }

  if (token && !forceReload) {
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed.subjects) && parsed.subjects.length > 0) {
          allSubjects = normalizeSubjectsList(parsed.subjects);
        }
        if (parsed.notesMap && typeof parsed.notesMap === 'object') {
          Object.entries(parsed.notesMap).forEach(([k, v]) => {
            if (Array.isArray(v) && v.length > 0) subjectNotesMap.set(k, v);
          });
        }
      }
    } catch {}
    renderSubjectCards();
    updateTotalStats();
  } else if (!token) {
    renderSubjectCards();
    updateTotalStats();
    return;
  }

  const headers = { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' };

  try {
    let subjects = await fetchAllPaginated(`/cms/fe/handwritten_notes/subject/?plan_id=${planId}&page_size=100`, headers);
    if (subjects.length === 0) {
      subjects = await fetchAllPaginated(`/cms/fe/handwritten_notes/subject/?page_size=100`, headers);
    }

    allSubjects = normalizeSubjectsList(subjects);
    renderSubjectCards();
    updateTotalStats();

    // Sync any newly added notes for unseeded custom subjects or updated master subjects
    await fetchNotesForSubjects(allSubjects, headers);

    try {
      const mapObj = {};
      subjectNotesMap.forEach((val, key) => { mapObj[key] = val; });
      sessionStorage.setItem(cacheKey, JSON.stringify({ subjects: allSubjects, notesMap: mapObj }));
    } catch (e) {}

    renderSubjectCards();
    updateTotalStats();
  } catch (err) {
    console.warn('[Notes Repo Refresh]:', err);
    renderSubjectCards();
    updateTotalStats();
  }
}

// Fetch notes strictly for a single subject — merges verified master data with any newly published API items
async function fetchSingleSubjectNotes(subjectId, headers) {
  if (String(subjectId) === String(SCHEDULE_SUBJECT.id)) {
    return [...RED_SAPPHIRE_DATA.brochures];
  }

  const currentSub = allSubjects.find(s => String(s.id) === String(subjectId));
  const isMedicine = String(subjectId) === String(MEDICINE_SUBJECT.id);
  const querySubjectId = currentSub?.apiSubjectId || subjectId;

  const baseNotes = isMedicine
    ? [...MEDICINE_MASTER_NOTES]
    : [...(MASTER_NOTES_BY_SUBJECT[String(subjectId)] || [])];

  const notes = [...baseNotes];

  if (!querySubjectId || isNaN(Number(querySubjectId))) {
    return notes;
  }

  try {
    const htopics = await fetchAllPaginated(`/cms/fe/handwritten_notes/topic/?subject=${querySubjectId}&page_size=100`, headers);
    for (const top of htopics) {
      const hsubtopics = await fetchAllPaginated(`/cms/fe/handwritten_notes/subtopic/?topic=${top.id}&page_size=100`, headers);
      hsubtopics.forEach(st => {
        const n = st.handwritten_notes || st.notes || st.handwritten_note;
        if (n && typeof n === 'object') {
          const url = n.url || n.file || n.pdf_url || '';
          if (url) {
            const title = (n.title || st.title || 'Class Notes').trim();
            notes.push({
              id: n.id || Math.random(),
              title,
              lectureTitle: st.title || title,
              topic: top.title || currentSub?.title || 'Notes',
              faculty: currentSub?.faculty || '',
              url: url.trim(),
              category: determineNoteCategory(title)
            });
          }
        }
      });
    }
  } catch (e) {
    console.warn(`[Notes] HW fetch failed for subject ${querySubjectId}:`, e);
  }

  // Deduplicate strictly by URL
  const seen = new Set();
  const deduped = [];
  notes.forEach(n => {
    const key = (n.url || n.title || '').trim().toLowerCase();
    if (key && !seen.has(key)) {
      seen.add(key);
      deduped.push(n);
    }
  });

  return deduped;
}

// Parallel worker for fetching live updates on explicit refresh
async function fetchNotesForSubjects(subjects, headers) {
  const chunkSize = 4;
  for (let i = 0; i < subjects.length; i += chunkSize) {
    const chunk = subjects.slice(i, i + chunkSize);
    await Promise.allSettled(chunk.map(async sub => {
      if (String(sub.id) === String(SCHEDULE_SUBJECT.id)) return;
      const notes = await fetchSingleSubjectNotes(sub.id, headers);
      subjectNotesMap.set(String(sub.id), notes);
      updateSubjectCardBadge(sub.id, notes.length);
    }));
  }
}

function updateSubjectCardBadge(subjectId, count) {
  const badgeEl = document.getElementById(`card-count-${subjectId}`);
  if (badgeEl) {
    badgeEl.textContent = String(subjectId) === String(SCHEDULE_SUBJECT.id)
      ? `${RED_SAPPHIRE_DATA.hinglishSchedule.length + RED_SAPPHIRE_DATA.englishSchedule.length} Scheduled Classes`
      : `${count} PDFs Ready`;
  }
}

function updateTotalStats() {
  const secCountMaster = document.getElementById('sec-count-master');
  const secCountRb104 = document.getElementById('sec-count-rb104');
  let masterTotal = 0;
  subjectNotesMap.forEach((arr, key) => {
    if (key !== String(SCHEDULE_SUBJECT.id)) masterTotal += arr.length;
  });

  const rbTotals = batch104State?.totals || { subjects: 0, notes: 0, tests: 0 };
  if (secCountMaster) secCountMaster.textContent = masterTotal.toLocaleString();
  if (secCountRb104) secCountRb104.textContent = `${rbTotals.notes} Notes • ${rbTotals.tests} Tests`;

  if (currentSectionMode === 'rb104') {
    if (statSubjectsCount) statSubjectsCount.textContent = rbTotals.subjects;
    if (statNotesCount) statNotesCount.textContent = `${rbTotals.notes} PDFs + ${rbTotals.tests} Tests`;
  } else {
    if (statSubjectsCount) statSubjectsCount.textContent = allSubjects.length;
    if (statNotesCount) statNotesCount.textContent = masterTotal;
  }
}

function updateRb104StatusUi(syncResult) {
  const statusEl = document.getElementById('rb104-sync-status');
  const summaryEl = document.getElementById('rb104-summary-text');
  if (summaryEl && syncResult?.totals) {
    const t = syncResult.totals;
    summaryEl.textContent = `${t.completedSubjects} of ${t.subjects} subjects active • ${t.notes} Class Notes PDFs & ${t.tests} Topic Tests`;
  }
  if (!statusEl) return;

  const ts = syncResult?.lastSyncedAt
    ? new Date(syncResult.lastSyncedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    : 'Cached';

  if (syncResult?.status === 'no-auth') {
    statusEl.textContent = `Verified Baseline (${ts}) • Sign in for auto-updates`;
  } else if (syncResult?.status === 'synced') {
    const delta = (syncResult.newNotes || 0) + (syncResult.newTests || 0);
    statusEl.textContent = delta > 0
      ? `Synced ${ts} (+${syncResult.newNotes} notes, +${syncResult.newTests} tests)`
      : `Live Synced • ${ts}`;
  } else {
    statusEl.textContent = `Auto-Sync • ${ts}`;
  }
}

function updateRbToggleUi() {
  const badge = document.getElementById('rb-active-batch-badge');
  const b103 = document.getElementById('rb-lang-103');
  const b104 = document.getElementById('rb-lang-104');
  const isEng = activeRbBatchId === 104;
  if (badge) badge.textContent = isEng ? 'Batch 104 • English' : 'Batch 103 • Hinglish';
  if (b103) {
    b103.style.background = !isEng ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.36), rgba(236, 72, 153, 0.28))' : 'transparent';
    b103.style.borderColor = !isEng ? 'rgba(167, 139, 250, 0.45)' : 'transparent';
  }
  if (b104) {
    b104.style.background = isEng ? 'linear-gradient(135deg, rgba(99, 102, 241, 0.36), rgba(236, 72, 153, 0.28))' : 'transparent';
    b104.style.borderColor = isEng ? 'rgba(167, 139, 250, 0.45)' : 'transparent';
  }
}

function setRbBatchId(nextId, keepCurrentMode = false) {
  activeRbBatchId = Number(nextId) === 104 ? 104 : 103;
  batch104State = getBatchBaselineState(activeRbBatchId);
  updateRbToggleUi();
  updateTotalStats();
  updateRb104StatusUi(batch104State);
  if (!keepCurrentMode && currentSectionMode !== 'rb104') {
    switchSectionMode('rb104');
  } else if (currentSectionMode === 'rb104') {
    if (currentOpenSubject?.isBatch104) closeSubjectView();
    renderSubjectCards();
  }
  triggerBatch104Sync(false);
}

async function triggerBatch104Sync(force = false) {
  const statusEl = document.getElementById('rb104-sync-status');
  const syncBtn = document.getElementById('rb104-sync-btn');
  const targetBatch = activeRbBatchId;
  if (force && statusEl) statusEl.textContent = `Checking Batch ${targetBatch} updates...`;
  if (force && syncBtn) syncBtn.disabled = true;

  const res = await syncBatchLive(targetBatch, {
    force,
    onUpdate: (updated) => {
      if (updated.batchId !== activeRbBatchId) return;
      batch104State = updated;
      updateTotalStats();
      updateRb104StatusUi(updated);
      if (currentSectionMode === 'rb104') {
        if (currentOpenSubject && currentOpenSubject.isBatch104) {
          const freshSubj = updated.subjects.find(s => String(s.id) === String(currentOpenSubject.id));
          if (freshSubj) openBatch104SubjectView(freshSubj);
        } else if (!currentOpenSubject) {
          renderSubjectCards();
        }
      }
    }
  });

  // Also passively keep the companion Red Sapphire batch synced in background
  const otherBatch = targetBatch === 103 ? 104 : 103;
  syncBatchLive(otherBatch, { force });

  if (force && syncBtn) syncBtn.disabled = false;
  if (targetBatch === activeRbBatchId) {
    batch104State = res;
    updateTotalStats();
    updateRb104StatusUi(res);
  }
  return res;
}

function switchSectionMode(mode) {
  currentSectionMode = mode === 'rb104' ? 'rb104' : 'master';
  const tabMaster = document.getElementById('sec-tab-master');
  const tabRb104 = document.getElementById('sec-tab-rb104');
  const rbBar = document.getElementById('rb104-status-bar');

  if (tabMaster) tabMaster.classList.toggle('active', currentSectionMode === 'master');
  if (tabRb104) tabRb104.classList.toggle('active', currentSectionMode === 'rb104');
  if (rbBar) rbBar.classList.toggle('hide', currentSectionMode !== 'rb104');

  if (currentOpenSubject) closeSubjectView();
  updateTotalStats();
  renderSubjectCards();
}

function renderBatch104Cards() {
  if (!subjectsGrid) return;
  const subjects = batch104State?.subjects || [];
  const query = searchQuery.trim().toLowerCase();

  const filtered = subjects.filter(sub => {
    if (!query) return true;
    const matchTitle = (sub.title || '').toLowerCase().includes(query) || (sub.faculty || '').toLowerCase().includes(query);
    const matchNotes = (sub.notes || []).some(n => (n.title || '').toLowerCase().includes(query) || (n.topic || '').toLowerCase().includes(query));
    const matchTests = (sub.tests || []).some(t => (t.title || '').toLowerCase().includes(query) || (t.topic || '').toLowerCase().includes(query));
    return matchTitle || matchNotes || matchTests;
  });

  if (filtered.length === 0) {
    subjectsGrid.innerHTML = `
      <div class="notes-empty-state" style="grid-column: 1 / -1;">
        <h3 class="notes-empty-title">No Red Sapphire Subjects Matched</h3>
        <p class="notes-empty-desc">Try another keyword or clear search.</p>
      </div>
    `;
    return;
  }

  // Sort completed subjects (with notes/tests/videos) first, preserving natural order within each group
  const sorted = [...filtered].sort((a, b) => {
    const scoreA = (a.notes?.length || 0) + (a.tests?.length || 0) * 2 + (a.videoCount > 0 ? 1 : 0);
    const scoreB = (b.notes?.length || 0) + (b.tests?.length || 0) * 2 + (b.videoCount > 0 ? 1 : 0);
    if ((scoreA > 0) !== (scoreB > 0)) return scoreB > 0 ? 1 : -1;
    return 0;
  });

  subjectsGrid.innerHTML = sorted.map(sub => {
    const svgIcon = getSubjectIconSVG(sub.title);
    const notesCount = sub.notes?.length || 0;
    const testsCount = sub.tests?.length || 0;
    const hasContent = notesCount > 0 || testsCount > 0 || (sub.videoCount || 0) > 0;
    const countStr = hasContent
      ? `${notesCount} Notes • ${testsCount} Tests`
      : `${sub.topicCount || 0} Planned Topics • Upcoming`;

    return `
      <div class="subject-card" data-rb-sub-id="${sub.id}" style="${hasContent ? '' : 'opacity: 0.78;'}">
        <div class="subject-card-top">
          <div class="subject-card-icon subject-card-image-box">
            ${getSubjectIllustration(sub.title)}
          </div>
          <div class="subject-card-meta">
            <h3 class="subject-card-title">${sub.title}</h3>
            <div class="subject-card-badge" style="${hasContent ? 'background: rgba(244, 63, 94, 0.14); border-color: rgba(251, 113, 133, 0.28); color: #fecdd3;' : ''}">
              <span>${sub.faculty || 'NNL Faculty'} • ${hasContent ? 'Classes Completed' : 'Upcoming'}</span>
            </div>
          </div>
        </div>
        <div class="subject-card-bottom">
          <span class="subject-card-count">${countStr}</span>
          <span class="subject-card-arrow">
            <span>Open</span>
            <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"/></svg>
          </span>
        </div>
      </div>
    `;
  }).join('');

  subjectsGrid.querySelectorAll('[data-rb-sub-id]').forEach(card => {
    card.addEventListener('click', () => {
      const id = card.getAttribute('data-rb-sub-id');
      const subj = (batch104State?.subjects || []).find(s => String(s.id) === String(id));
      if (subj) openBatch104SubjectView(subj);
    });
  });
}

function openBatch104SubjectView(subj) {
  currentOpenSubject = { ...subj, isBatch104: true };
  notesCatalogView.classList.add('hide');
  notesSubjectView.classList.remove('hide');
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Keep Option Button visible
  const ham = document.getElementById('apk-hamburger-btn');
  if (ham && !document.body.classList.contains('apk-side-open')) {
    ham.style.setProperty('display', 'inline-flex', 'important');
    ham.style.setProperty('visibility', 'visible', 'important');
    ham.style.setProperty('opacity', '1', 'important');
  }

  if (subjectDetailTitle) subjectDetailTitle.textContent = subj.title;
  const teacherEl = document.getElementById('subject-detail-teacher-name');
  if (teacherEl) teacherEl.textContent = subj.faculty || 'NNL Faculty';

  const notes = subj.notes || [];
  const tests = subj.tests || [];
  if (subjectDetailCount) {
    subjectDetailCount.textContent = `${notes.length} Notes • ${tests.length} Tests`;
  }

  const query = searchQuery.trim().toLowerCase();
  const fNotes = notes.filter(n => !query || `${n.title} ${n.topic}`.toLowerCase().includes(query));
  const fTests = tests.filter(t => !query || `${t.title} ${t.topic}`.toLowerCase().includes(query));

  if (!notesDocList) return;

  if (fNotes.length === 0 && fTests.length === 0) {
    notesDocList.innerHTML = `
      <div class="notes-empty-state">
        <h3 class="notes-empty-title">${notes.length === 0 && tests.length === 0 ? 'Classes Upcoming in Red Sapphire (English)' : 'No Matches Found'}</h3>
        <p class="notes-empty-desc">${notes.length === 0 && tests.length === 0
          ? 'This subject has not started or uploaded notes/tests yet. Auto-Sync will add new notes and next-day tests automatically once published.'
          : 'No class notes or tests matched your search filter.'}</p>
      </div>
    `;
    return;
  }

  const notesSectionHtml = fNotes.length > 0 ? `
    <div style="margin-bottom: 1.5rem;">
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:0.75rem;">
        <h3 style="margin:0; font-family:var(--font-display); font-size:0.85rem; letter-spacing:0.06em; text-transform:uppercase; color:#ddd6fe;">Class Notes &amp; PDFs (${fNotes.length})</h3>
      </div>
      <div style="display:flex; flex-direction:column; gap:0.65rem;">
        ${fNotes.map(n => {
          const safeName = (n.downloadName || `${n.title}.pdf`).replace(/[^a-zA-Z0-9_.-]/g, '_');
          return `
            <div class="note-doc-card">
              <div class="note-doc-info">
                <div class="note-doc-icon">
                  <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"/>
                  </svg>
                </div>
                <div class="note-doc-details">
                  <div class="note-doc-title" title="${n.title}">${n.title}</div>
                  <div class="note-doc-badges">
                    <span class="category-tag tag-handwritten">${n.category || 'CLASS NOTES'}</span>
                    ${n.topic ? `<span style="font-size:0.72rem; color:var(--text-muted);">${n.topic}</span>` : ''}
                    ${n.date ? `<span style="font-size:0.7rem; color:#94a3b8;">${n.date}</span>` : ''}
                  </div>
                </div>
              </div>
              <div class="note-doc-actions">
                <button class="btn-note-view btn-preview-pdf" data-title="${encodeURIComponent(n.title)}" data-url="${encodeURIComponent(n.url)}" data-filename="${encodeURIComponent(safeName)}">
                  <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"/><circle cx="12" cy="12" r="3"/></svg>
                  <span>Open PDF in App</span>
                </button>
                <a href="${n.url}" target="_blank" rel="noopener noreferrer" download="${safeName}" class="btn-note-download">
                  <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"/></svg>
                  <span>Download</span>
                </a>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  ` : '';

  const testsSectionHtml = fTests.length > 0 ? `
    <div>
      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:0.75rem;">
        <h3 style="margin:0; font-family:var(--font-display); font-size:0.85rem; letter-spacing:0.06em; text-transform:uppercase; color:#fecdd3;">Topic Assessment Tests (${fTests.length})</h3>
      </div>
      <div style="display:flex; flex-direction:column; gap:0.65rem;">
        ${fTests.map(t => {
          const mins = Math.max(1, Math.round((t.duration || 1800) / 60));
          const testUrl = `/tests.html?batchTest=${encodeURIComponent(t.id)}&title=${encodeURIComponent(t.title)}&duration=${encodeURIComponent(t.duration || 1800)}&subject=${encodeURIComponent(subj.title)}`;
          return `
            <div class="note-doc-card" style="border-color: rgba(251, 113, 133, 0.22);">
              <div class="note-doc-info">
                <div class="note-doc-icon" style="color: #fda4af; background: rgba(244, 63, 94, 0.14); border-color: rgba(251, 113, 133, 0.3);">
                  <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>
                </div>
                <div class="note-doc-details">
                  <div class="note-doc-title" title="${t.title}">${t.title}</div>
                  <div class="note-doc-badges">
                    <span class="category-tag tag-highyield">${t.totalQuestions || 30} Qs • ${mins} min</span>
                    ${t.topic ? `<span style="font-size:0.72rem; color:var(--text-muted);">${t.topic}</span>` : ''}
                    ${t.date ? `<span style="font-size:0.7rem; color:#94a3b8;">${t.date}</span>` : ''}
                  </div>
                </div>
              </div>
              <div class="note-doc-actions">
                <a href="${testUrl}" class="btn-note-view" style="text-decoration:none;">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"/></svg>
                  <span>Attempt Test</span>
                </a>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    </div>
  ` : '';

  notesDocList.innerHTML = notesSectionHtml + testsSectionHtml;

  notesDocList.querySelectorAll('.btn-preview-pdf').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPdfModal(
        decodeURIComponent(btn.getAttribute('data-title')),
        decodeURIComponent(btn.getAttribute('data-url')),
        decodeURIComponent(btn.getAttribute('data-filename') || '')
      );
    });
  });
}

// Render Subject Cards Grid
function renderSubjectCards() {
  if (!subjectsGrid) return;

  if (currentSectionMode === 'rb104') {
    renderBatch104Cards();
    return;
  }

  const query = searchQuery.trim().toLowerCase();
  const filtered = allSubjects.filter(sub => {
    const notes = subjectNotesMap.get(String(sub.id)) || [];

    if (currentFilterType === 'schedule') {
      return Boolean(sub.isScheduleSubject);
    }
    if (currentFilterType === 'oncology') {
      return Boolean(sub.isMedicineMaster);
    }
    if (currentFilterType === 'liveclass') {
      return notes.some(n => n.category === 'LIVE CLASS');
    }
    if (currentFilterType === 'revision') {
      return notes.some(n => n.category === 'REVISION');
    }

    if (!query) return true;
    const titleMatch = (sub.title || '').toLowerCase().includes(query) ||
                       (sub.shortTitle || '').toLowerCase().includes(query) ||
                       (sub.faculty || '').toLowerCase().includes(query) ||
                       (sub.category || '').toLowerCase().includes(query) ||
                       (sub.key || '').toLowerCase().includes(query);
    const notesMatch = notes.some(n =>
      (n.title || '').toLowerCase().includes(query) ||
      (n.topic || '').toLowerCase().includes(query) ||
      (n.lectureTitle || '').toLowerCase().includes(query) ||
      (n.downloadName || '').toLowerCase().includes(query)
    );
    return titleMatch || notesMatch;
  });

  if (filtered.length === 0) {
    subjectsGrid.innerHTML = `
      <div class="notes-empty-state" style="grid-column: 1 / -1;">
        <h3 class="notes-empty-title">No Subjects Found</h3>
        <p class="notes-empty-desc">No study materials matched "${searchQuery || currentFilterType}".</p>
      </div>
    `;
    return;
  }

  subjectsGrid.innerHTML = filtered.map(sub => {
    const svgIcon = getSubjectIconSVG(sub.title);
    const notes = subjectNotesMap.get(String(sub.id)) || [];
    const isMedicine = Boolean(sub.isMedicineMaster);
    const isSchedule = Boolean(sub.isScheduleSubject);

    let countStr = 'Checking PDFs...';
    if (isSchedule) {
      countStr = `${RED_SAPPHIRE_DATA.hinglishSchedule.length + RED_SAPPHIRE_DATA.englishSchedule.length} Classes • ${RED_SAPPHIRE_DATA.brochures.length} Brochures`;
    } else if (subjectNotesMap.has(String(sub.id))) {
      countStr = `${notes.length} PDFs Ready`;
    } else if (sub.handwritten_notes_count) {
      countStr = `${sub.handwritten_notes_count} PDFs`;
    }

    const highlightStyle = '';
    const iconStyle = '';
    const badgeStyle = '';

    return `
      <div class="subject-card" data-sub-id="${sub.id}" style="${highlightStyle}">
        <div class="subject-card-top">
          <div class="subject-card-icon subject-card-image-box" style="${iconStyle}">
            ${getSubjectIllustration(sub.title)}
          </div>
          <div class="subject-card-meta">
            <h3 class="subject-card-title">${sub.title}</h3>
            <div class="subject-card-badge" style="${badgeStyle}">
              <span>${isMedicine ? 'Dr. Deepak Marwah' : (isSchedule ? 'Red Sapphire Plan & Schedule' : (sub.category || 'Class Notes & Handouts'))}</span>
            </div>
          </div>
        </div>
        <div class="subject-card-bottom">
          <span class="subject-card-count" id="card-count-${sub.id}">${countStr}</span>
          <span class="subject-card-arrow">
            <span>Browse</span>
            <svg width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"/></svg>
          </span>
        </div>
      </div>
    `;
  }).join('');

  subjectsGrid.querySelectorAll('.subject-card').forEach(card => {
    card.addEventListener('click', () => {
      const subId = card.getAttribute('data-sub-id');
      const subject = allSubjects.find(s => String(s.id) === String(subId));
      if (subject) openSubjectView(subject);
    });
  });
}

// Open Dedicated Subject Detail View
async function openSubjectView(subject) {
  currentOpenSubject = subject;
  currentTopicFilter = 'ALL';
  notesCatalogView.classList.add('hide');
  notesSubjectView.classList.remove('hide');
  window.scrollTo({ top: 0, behavior: 'smooth' });

  // Keep Option Button visible
  const ham = document.getElementById('apk-hamburger-btn');
  if (ham && !document.body.classList.contains('apk-side-open')) {
    ham.style.setProperty('display', 'inline-flex', 'important');
    ham.style.setProperty('visibility', 'visible', 'important');
    ham.style.setProperty('opacity', '1', 'important');
  }

  // Clean center Subject Name (without parenthetical teacher) & populate Teacher Name on the right
  const rawSubTitle = subject.title || 'Subject Notes';
  const centerSubjectName = rawSubTitle.replace(/\s*\([^)]*\)\s*$/, '').trim() || rawSubTitle;
  const teacherMatch = rawSubTitle.match(/\(([^)]+)\)\s*$/);
  const teacherName = subject.faculty || (teacherMatch ? teacherMatch[1] : 'NNL Faculty');

  if (subjectDetailTitle) subjectDetailTitle.textContent = centerSubjectName;
  const teacherEl = document.getElementById('subject-detail-teacher-name');
  if (teacherEl) teacherEl.textContent = teacherName;
  if (subjectDetailBatch) subjectDetailBatch.textContent = getCleanBatchName(activeBatch);
  if (subjectTopBatchLabel) subjectTopBatchLabel.textContent = `// ${getCleanBatchName(activeBatch)}`;

  if (subject.isScheduleSubject) {
    if (subjectDetailCount) {
      subjectDetailCount.textContent = `${RED_SAPPHIRE_DATA.hinglishSchedule.length + RED_SAPPHIRE_DATA.englishSchedule.length} Classes`;
    }
    renderRedSapphireBrochureView();
    return;
  }

  let notes = subjectNotesMap.get(String(subject.id));
  if (!notes || (String(subject.id) !== String(MEDICINE_SUBJECT.id) && notes.length === 0)) {
    const token = localStorage.getItem('nnl_access_token');
    const isGuest = localStorage.getItem('nnl_guest_mode') === 'true' || token === 'GUEST_OPEN_ACCESS';
    if (String(subject.id) === String(MEDICINE_SUBJECT.id)) {
      notes = [...MEDICINE_MASTER_NOTES];
      subjectNotesMap.set(String(subject.id), notes);
    } else if (token && !isGuest) {
      if (notesDocList) {
        notesDocList.innerHTML = `
          <div class="cp-loading" style="padding: 4rem 2rem; text-align: center;">
            <div class="spinner"></div>
            <p style="color: var(--text-secondary); margin-top: 1rem; font-family: var(--font-display); font-size: 0.75rem; letter-spacing: 0.08em; text-transform: uppercase;">Fetching Notes for ${subject.title}...</p>
          </div>
        `;
      }
      const headers = { 'Authorization': `Bearer ${token}`, 'Accept': 'application/json' };
      notes = await fetchSingleSubjectNotes(subject.id, headers);
      subjectNotesMap.set(String(subject.id), notes);
      updateTotalStats();
    } else {
      notes = [];
    }
  }

  if (subjectDetailCount) {
    subjectDetailCount.textContent = `${notes.length} PDFs`;
  }

  renderSubjectNotesList();
}

function closeSubjectView() {
  currentOpenSubject = null;
  currentTopicFilter = 'ALL';
  if (notesDocList) {
    notesDocList.style.display = '';
    notesDocList.style.width = '';
  }
  notesSubjectView.classList.add('hide');
  notesCatalogView.classList.remove('hide');

  // Ensure Option Button remains visible
  const ham = document.getElementById('apk-hamburger-btn');
  if (ham && !document.body.classList.contains('apk-side-open')) {
    ham.style.setProperty('display', 'inline-flex', 'important');
    ham.style.setProperty('visibility', 'visible', 'important');
    ham.style.setProperty('opacity', '1', 'important');
  }

  renderSubjectCards();
}

// Render Red Sapphire Brochure, Plans & Full Timetable View
function renderRedSapphireBrochureView() {
  if (!notesDocList) return;
  notesDocList.style.display = 'block';
  notesDocList.style.width = '100%';

  const activeScheduleList = currentScheduleLang === 'english'
    ? RED_SAPPHIRE_DATA.englishSchedule
    : RED_SAPPHIRE_DATA.hinglishSchedule;

  const query = searchQuery.trim().toLowerCase();
  const filteredSchedule = activeScheduleList.filter(c => {
    if (!query) return true;
    return (c.title || '').toLowerCase().includes(query) ||
      (c.faculty || '').toLowerCase().includes(query) ||
      (c.start || '').toLowerCase().includes(query);
  });

  const formatSlot = (startStr, endStr) => {
    try {
      const d = new Date(startStr);
      const e = new Date(endStr);
      const datePart = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
      const sTime = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
      const eTime = !isNaN(e.getTime()) ? e.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : '';
      return { datePart, timeRange: eTime ? `${sTime} – ${eTime}` : sTime, isFuture: d > new Date() };
    } catch {
      return { datePart: startStr, timeRange: '', isFuture: false };
    }
  };

  const sortedSchedule = [...filteredSchedule].sort((a, b) => new Date(b.start) - new Date(a.start));

  let tabBodyHtml = '';
  if (brochureActiveTab === 'timetable') {
    const cards = sortedSchedule.map(c => {
      const slot = formatSlot(c.start, c.end);
      return `
        <div class="brochure-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
            <span class="brochure-badge">${slot.isFuture ? 'UPCOMING' : 'COMPLETED'}</span>
            <span style="font-size:11.5px;font-weight:700;color:var(--accent);">${c.faculty || 'NNL Faculty'}</span>
          </div>
          <h4 class="brochure-card-title">${c.title}</h4>
          <div style="display:flex;flex-direction:column;gap:2px;font-size:12px;color:var(--text-secondary);">
            <span style="font-weight:700;">${slot.datePart}</span>
            <span>${slot.timeRange}</span>
          </div>
        </div>
      `;
    }).join('');

    tabBodyHtml = `
      <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
        <div style="font-size:13px;font-weight:800;color:var(--text-secondary);">
          ${filteredSchedule.length} Scheduled Sessions (${currentScheduleLang === 'english' ? 'English · 104' : 'Hinglish · 103'})
        </div>
        <div style="display:flex;gap:8px;">
          <button class="filter-chip rs-lang-btn ${currentScheduleLang === 'hinglish' ? 'active' : ''}" data-lang="hinglish">Hinglish (${RED_SAPPHIRE_DATA.hinglishSchedule.length})</button>
          <button class="filter-chip rs-lang-btn ${currentScheduleLang === 'english' ? 'active' : ''}" data-lang="english">English (${RED_SAPPHIRE_DATA.englishSchedule.length})</button>
        </div>
      </div>
      <div class="brochure-dynamic-grid">
        ${cards || '<div class="notes-empty-state" style="grid-column:1/-1;"><h3 class="notes-empty-title">No Classes Matched</h3><p class="notes-empty-desc">Try clearing the search bar.</p></div>'}
      </div>
    `;
  } else if (brochureActiveTab === 'plan') {
    const featureCards = RED_SAPPHIRE_DATA.features.map(f => `
      <div class="brochure-card">
        <span class="brochure-badge">RED SAPPHIRE MLB PRO</span>
        <h4 class="brochure-card-title">${f.title}</h4>
        <ul style="margin:0;padding-left:16px;color:var(--text-secondary);font-size:12.5px;line-height:1.55;">
          ${f.bullets.map(b => `<li style="margin-bottom:4px;">${b}</li>`).join('')}
        </ul>
      </div>
    `).join('');

    tabBodyHtml = `<div class="brochure-dynamic-grid">${featureCards}</div>`;
  } else {
    const brochureCards = RED_SAPPHIRE_DATA.brochures.map(b => `
      <div class="brochure-card">
        <span class="brochure-badge">PROSPECTUS &amp; TOC PDF</span>
        <h4 class="brochure-card-title">${b.title}</h4>
        <p style="margin:0;font-size:12px;color:var(--text-secondary);">${b.note}</p>
        <div class="note-doc-actions" style="width:100%;justify-content:flex-end;">
          <button class="btn-note-view btn-preview-pdf" data-title="${encodeURIComponent(b.title)}" data-url="${encodeURIComponent(b.url)}" data-filename="${encodeURIComponent(b.title.replace(/[^a-zA-Z0-9_-]/g, '_') + '.pdf')}">
            <span>View PDF</span>
          </button>
          <a href="${b.url}" target="_blank" rel="noopener noreferrer" download class="btn-note-download">
            <span>Save</span>
          </a>
        </div>
      </div>
    `).join('');

    tabBodyHtml = `<div class="brochure-dynamic-grid">${brochureCards}</div>`;
  }

  notesDocList.innerHTML = `
    <div class="brochure-shell">
      <div class="brochure-hero">
        <div style="min-width:0;flex:1 1 220px;">
          <h3 class="brochure-card-title" style="font-size:1.05rem;">Red Sapphire Plan &amp; Timetable</h3>
          <p style="margin:4px 0 0;font-size:12px;color:var(--text-secondary);">Hinglish (103) &amp; English (104) live schedule, MLB Pro syllabus highlights, and sibling batch PDFs.</p>
        </div>
        <button id="btn-print-timetable" class="btn-note-view" style="height:36px;padding:0 14px;border-radius:12px;font-size:12px;">
          <span>Print / Save</span>
        </button>
      </div>

      <div class="brochure-tabs" role="tablist">
        <button type="button" class="brochure-tab ${brochureActiveTab === 'timetable' ? 'active' : ''}" data-btab="timetable">Live Timetable</button>
        <button type="button" class="brochure-tab ${brochureActiveTab === 'plan' ? 'active' : ''}" data-btab="plan">Red Sapphire Plan</button>
        <button type="button" class="brochure-tab ${brochureActiveTab === 'brochures' ? 'active' : ''}" data-btab="brochures">Other Batch PDFs</button>
      </div>

      ${tabBodyHtml}
    </div>
  `;

  notesDocList.querySelectorAll('.brochure-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      brochureActiveTab = tab.getAttribute('data-btab') || 'timetable';
      renderRedSapphireBrochureView();
    });
  });

  notesDocList.querySelectorAll('.rs-lang-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      currentScheduleLang = btn.getAttribute('data-lang') || 'hinglish';
      renderRedSapphireBrochureView();
    });
  });

  document.getElementById('btn-print-timetable')?.addEventListener('click', () => window.print());

  notesDocList.querySelectorAll('.btn-preview-pdf').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openPdfModal(
        decodeURIComponent(btn.getAttribute('data-title')),
        decodeURIComponent(btn.getAttribute('data-url')),
        decodeURIComponent(btn.getAttribute('data-filename') || '')
      );
    });
  });
}

// Render Notes inside Subject View (Cleanly Grouped by Topic / System)
function renderSubjectNotesList() {
  if (!notesDocList || !currentOpenSubject) return;

  if (currentOpenSubject.isBatch104) {
    openBatch104SubjectView(currentOpenSubject);
    return;
  }

  if (currentOpenSubject.isScheduleSubject) {
    renderRedSapphireBrochureView();
    return;
  }

  notesDocList.style.display = '';
  notesDocList.style.width = '';

  const notes = subjectNotesMap.get(String(currentOpenSubject.id)) || [];
  const query = searchQuery.trim().toLowerCase();

  // Extract unique topics for quick sub-navigation
  const topicsList = [];
  const seenTopics = new Set();
  notes.forEach(n => {
    const t = (n.topic || 'General').trim();
    if (!seenTopics.has(t)) {
      seenTopics.add(t);
      topicsList.push(t);
    }
  });

  const filtered = notes.filter(n => {
    if (currentFilterType === 'handwritten' && n.category !== 'HANDWRITTEN') return false;
    if (currentFilterType === 'liveclass' && n.category !== 'LIVE CLASS') return false;
    if (currentFilterType === 'revision' && n.category !== 'REVISION') return false;
    if (currentFilterType === 'oncology') {
      const match = (n.topic || '').toLowerCase().includes('onco') ||
        (n.title || '').toLowerCase().includes('onco') ||
        (n.title || '').toLowerCase().includes('cancer');
      if (!match) return false;
    }

    if (currentTopicFilter !== 'ALL' && (n.topic || 'General').trim() !== currentTopicFilter) {
      return false;
    }

    if (query) {
      const hay = `${n.title || ''} ${n.lectureTitle || ''} ${n.topic || ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }

    return true;
  });

  // Topic pill bar (1-line scrollable horizontally across iOS/Android)
  const topicBarHtml = topicsList.length > 1 ? `
    <div class="test-filter-strip">
      <button class="filter-chip topic-pill-btn ${currentTopicFilter === 'ALL' ? 'active' : ''}" data-topic="ALL">All (${notes.length})</button>
      ${topicsList.map(t => {
        const cnt = notes.filter(x => (x.topic || 'General').trim() === t).length;
        return `<button class="filter-chip topic-pill-btn ${currentTopicFilter === t ? 'active' : ''}" data-topic="${t.replace(/"/g, '&quot;')}">${t} (${cnt})</button>`;
      }).join('')}
    </div>
  ` : '';

  if (filtered.length === 0) {
    notesDocList.innerHTML = topicBarHtml + `
      <div class="notes-empty-state">
        <h3 class="notes-empty-title">No Notes Found</h3>
        <p class="notes-empty-desc">${notes.length === 0 ? 'Please sign in with your NNL account to load this subject\'s PDFs.' : 'No notes matched the selected topic or search keyword.'}</p>
      </div>
    `;
    bindTopicPills();
    return;
  }

  const cardsHtml = filtered.map(n => {
    let tagClass = 'tag-handwritten';
    if (n.category === 'REVISION') tagClass = 'tag-highyield';
    else if (n.category === 'LIVE CLASS') tagClass = 'tag-daywise';

    const cleanTitle = (n.title || n.lectureTitle || 'Class Note').trim();
    const safeDownloadName = (n.downloadName || `${cleanTitle}.pdf`).replace(/[^a-zA-Z0-9_.-]/g, '_');
    const topicLabel = (n.topic || '').trim();

    return `
      <div class="note-doc-card">
        <div class="note-doc-info">
          <div class="note-doc-icon">
            <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"/>
            </svg>
          </div>
          <div class="note-doc-details">
            <div class="note-doc-title" title="${cleanTitle}">${cleanTitle}</div>
            <div class="note-doc-badges">
              <span class="category-tag ${tagClass}">${n.category || 'HANDWRITTEN'}</span>
              ${topicLabel ? `<span style="font-size: 0.72rem; color: var(--text-muted); font-weight: 500;">${topicLabel}</span>` : ''}
            </div>
          </div>
        </div>

        <div class="note-doc-actions">
          <button class="btn-note-view btn-preview-pdf" data-title="${encodeURIComponent(cleanTitle)}" data-url="${encodeURIComponent(n.url)}" data-filename="${encodeURIComponent(safeDownloadName)}">
            <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z"/><circle cx="12" cy="12" r="3"/></svg>
            <span>Open PDF in App</span>
          </button>
          <a href="${n.url}" target="_blank" rel="noopener noreferrer" download="${safeDownloadName}" class="btn-note-download" title="Open or Download Official PDF">
            <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.3" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3"/></svg>
            <span>Download</span>
          </a>
        </div>
      </div>
    `;
  }).join('');

  notesDocList.innerHTML = topicBarHtml + cardsHtml;
  bindTopicPills();

  notesDocList.querySelectorAll('.btn-preview-pdf').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const title = decodeURIComponent(btn.getAttribute('data-title'));
      const url = decodeURIComponent(btn.getAttribute('data-url'));
      const filename = decodeURIComponent(btn.getAttribute('data-filename') || '');
      openPdfModal(title, url, filename);
    });
  });
}

function bindTopicPills() {
  if (!notesDocList) return;
  notesDocList.querySelectorAll('.topic-pill-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      currentTopicFilter = btn.getAttribute('data-topic') || 'ALL';
      renderSubjectNotesList();
    });
  });
}

// Direct Native & Browser PDF Download Trigger
export function triggerFileDownload(url, title, filename) {
  if (!url) return;
  const cleanTitle = (title || 'Study Notes').trim();
  const cleanName = (filename || 'study_notes.pdf').trim();

  // 1. Native Android DownloadManager Bridge (Saves directly to /Download)
  if (window.AndroidBridge && typeof window.AndroidBridge.downloadPdf === 'function') {
    try {
      window.AndroidBridge.downloadPdf(url, cleanTitle, cleanName);
      return;
    } catch (e) {
      console.warn('AndroidBridge download error:', e);
    }
  }
  if (window.AndroidVideoBridge && typeof window.AndroidVideoBridge.downloadPdf === 'function') {
    try {
      window.AndroidVideoBridge.downloadPdf(url, cleanTitle, cleanName);
      return;
    } catch (e) {
      console.warn('AndroidVideoBridge download error:', e);
    }
  }

  // 2. Web browser fallback: Fetch blob to download directly to local storage
  fetch(url)
    .then(res => {
      if (!res.ok) throw new Error('Fetch failed');
      return res.blob();
    })
    .then(blob => {
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = cleanName;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        a.remove();
        URL.revokeObjectURL(blobUrl);
      }, 1500);
    })
    .catch(() => {
      window.open(url, '_blank');
    });
}
window.triggerFileDownload = triggerFileDownload;

// In-App Minimal PDF Reader Modal
function openPdfModal(title, url, downloadName = '') {
  if (!url) return;

  // In-App Full-Screen Minimal PDF Modal
  if (!pdfModal) {
    window.open(url, '_blank');
    return;
  }
  if (pdfModalTitle) pdfModalTitle.textContent = title || 'Document Preview';
  if (pdfModalDownloadBtn) {
    pdfModalDownloadBtn.href = url;
    pdfModalDownloadBtn.setAttribute('target', '_blank');
    pdfModalDownloadBtn.setAttribute('rel', 'noopener noreferrer');
    if (downloadName) {
      pdfModalDownloadBtn.setAttribute('download', downloadName);
    }
    const span = pdfModalDownloadBtn.querySelector('span');
    if (span) span.textContent = 'Download';
  }

  const pdfModalNativeBtn = document.getElementById('pdf-modal-native-btn');
  if (pdfModalNativeBtn) {
    pdfModalNativeBtn.onclick = (e) => {
      e.preventDefault();
      if (window.AndroidPdfBridge && typeof window.AndroidPdfBridge.viewPdfExternal === 'function') {
        window.AndroidPdfBridge.viewPdfExternal(url, title || 'Study Notes');
      } else if (window.AndroidBridge && typeof window.AndroidBridge.viewPdfExternal === 'function') {
        window.AndroidBridge.viewPdfExternal(url, title || 'Study Notes');
      } else {
        window.open(url, '_blank');
      }
    };
  }

  if (pdfModalIframe) {
    pdfModalIframe.src = getPdfPreviewSrc(url);
  }

  pdfModal.classList.remove('hide');
  document.body.style.overflow = 'hidden';
}

function closePdfModal() {
  if (!pdfModal) return;
  pdfModal.classList.add('hide');
  if (pdfModalIframe) pdfModalIframe.src = '';
  document.body.style.overflow = '';
}

// Event Listeners Initialization
function initEventListeners() {
  document.addEventListener('click', (e) => {
    const dlBtn = e.target.closest('.btn-note-download');
    if (dlBtn) {
      e.preventDefault();
      const url = dlBtn.getAttribute('href') || dlBtn.getAttribute('data-url');
      const filename = dlBtn.getAttribute('download') || dlBtn.getAttribute('data-filename') || 'notes.pdf';
      const title = dlBtn.closest('.note-doc-card')?.querySelector('.note-doc-title')?.textContent?.trim() || filename;
      triggerFileDownload(url, title, filename);
    }
  });

  if (pdfModalDownloadBtn) {
    pdfModalDownloadBtn.addEventListener('click', (e) => {
      e.preventDefault();
      const url = pdfModalDownloadBtn.href;
      const filename = pdfModalDownloadBtn.getAttribute('download') || 'notes.pdf';
      const title = pdfModalTitle ? pdfModalTitle.textContent : filename;
      triggerFileDownload(url, title, filename);
    });
  }

  if (btnBackSubjects) {
    btnBackSubjects.addEventListener('click', closeSubjectView);
  }

  const notesSearchToggle = document.getElementById('notes-search-toggle');
  const notesSearchClose = document.getElementById('notes-search-close');
  const notesHeroBar = document.querySelector('.notes-hero-bar');

  notesSearchToggle?.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = searchBox?.classList.toggle('search-open');
    notesHeroBar?.classList.toggle('search-active', isOpen);
    if (isOpen) {
      notesSearchInput?.focus();
    }
  });

  notesSearchClose?.addEventListener('click', (e) => {
    e.stopPropagation();
    searchBox?.classList.remove('search-open');
    notesHeroBar?.classList.remove('search-active');
    searchQuery = '';
    if (notesSearchInput) notesSearchInput.value = '';
    if (notesSearchClear) notesSearchClear.style.display = 'none';
    if (currentOpenSubject) {
      renderSubjectNotesList();
    } else {
      renderSubjectCards();
    }
  });

  if (notesSearchInput) {
    notesSearchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value;
      if (notesSearchClear) {
        notesSearchClear.style.display = searchQuery ? 'block' : 'none';
      }
      if (currentOpenSubject) {
        renderSubjectNotesList();
      } else {
        renderSubjectCards();
      }
    });
  }

  if (notesSearchClear) {
    notesSearchClear.addEventListener('click', () => {
      searchQuery = '';
      if (notesSearchInput) notesSearchInput.value = '';
      notesSearchClear.style.display = 'none';
      if (currentOpenSubject) {
        renderSubjectNotesList();
      } else {
        renderSubjectCards();
      }
    });
  }

  filterChips.forEach(chip => {
    chip.addEventListener('click', () => {
      filterChips.forEach(c => c.classList.remove('active'));
      chip.classList.add('active');
      currentFilterType = chip.getAttribute('data-filter') || 'all';

      if (currentFilterType === 'schedule') {
        openSubjectView(SCHEDULE_SUBJECT);
        return;
      }

      if (currentFilterType === 'oncology' && !currentOpenSubject) {
        openSubjectView(MEDICINE_SUBJECT);
        return;
      }

      if (currentOpenSubject) {
        renderSubjectNotesList();
      } else {
        renderSubjectCards();
      }
    });
  });

  if (pdfModalCloseBtn) {
    pdfModalCloseBtn.addEventListener('click', closePdfModal);
  }

  if (pdfModal) {
    pdfModal.addEventListener('click', (e) => {
      if (e.target === pdfModal) {
        closePdfModal();
      }
    });
  }

  window.__nnlHandleBackPressed = () => {
    if (pdfModal && !pdfModal.classList.contains('hide')) {
      closePdfModal();
      return true;
    }
    if (currentOpenSubject) {
      closeSubjectView();
      return true;
    }
    return false;
  };

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (window.__nnlHandleBackPressed && window.__nnlHandleBackPressed()) return;
    }
  });
}

function initSettingsWidget() {
  const toggleBtn = document.getElementById('tweak-panel-toggle-btn');
  const tweaksWidget = document.querySelector('.cyber-tweaks-widget');
  if (toggleBtn && tweaksWidget) {
    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      tweaksWidget.classList.toggle('open');
    });

    document.addEventListener('click', (e) => {
      if (!tweaksWidget.contains(e.target) && e.target !== toggleBtn && !toggleBtn.contains(e.target)) {
        tweaksWidget.classList.remove('open');
      }
    });
  }

  const colorDots = document.querySelectorAll('.cyber-tweaks-widget .color-dot');
  colorDots.forEach(dot => {
    dot.addEventListener('click', (e) => {
      e.stopPropagation();
      const color = dot.getAttribute('data-color');
      document.body.classList.remove('tweak-pink-mode', 'tweak-cyan-mode', 'tweak-amber-mode', 'tweak-emerald-mode');
      if (color && color !== 'pink') {
        document.body.classList.add(`tweak-${color}-mode`);
      }
      colorDots.forEach(d => d.classList.remove('active'));
      dot.classList.add('active');
      localStorage.setItem('nnl_tweak_color', color);
    });
  });

  const savedColor = localStorage.getItem('nnl_tweak_color') || 'pink';
  if (savedColor && savedColor !== 'pink') {
    document.body.classList.add(`tweak-${savedColor}-mode`);
    const activeDot = document.querySelector(`.cyber-tweaks-widget .color-dot[data-color="${savedColor}"]`);
    if (activeDot) {
      colorDots.forEach(d => d.classList.remove('active'));
      activeDot.classList.add('active');
    }
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initBatchDropdown();
  initUserHeader();
  initSettingsWidget();
  initEventListeners();

  const secTabMaster = document.getElementById('sec-tab-master');
  const secTabRb104 = document.getElementById('sec-tab-rb104');
  const rb104SyncBtn = document.getElementById('rb104-sync-btn');

  if (secTabMaster) secTabMaster.addEventListener('click', () => switchSectionMode('master'));
  if (secTabRb104) secTabRb104.addEventListener('click', () => switchSectionMode('rb104'));
  if (rb104SyncBtn) rb104SyncBtn.addEventListener('click', () => triggerBatch104Sync(true));
  document.getElementById('rb-lang-103')?.addEventListener('click', () => setRbBatchId(103));
  document.getElementById('rb-lang-104')?.addEventListener('click', () => setRbBatchId(104));

  updateRbToggleUi();

  if (currentSectionMode === 'rb104') {
    if (secTabMaster) secTabMaster.classList.remove('active');
    if (secTabRb104) secTabRb104.classList.add('active');
    const rbBar = document.getElementById('rb104-status-bar');
    if (rbBar) rbBar.classList.remove('hide');
  }

  loadNotesRepository();
  updateRb104StatusUi(batch104State);
  triggerBatch104Sync(false);

  window.__nnlOpenBrochure = () => {
    openSubjectView({ ...SCHEDULE_SUBJECT });
  };
  window.__nnlSelectBatch = (chosen) => {
    activeBatch = chosen;
    try { localStorage.setItem('nnl_active_batch', activeBatch); } catch {}
    const clean = getCleanBatchName(activeBatch);
    const lbl = document.getElementById('current-batch-label');
    if (lbl) lbl.textContent = clean;
    if (statBatchName) statBatchName.textContent = clean;
    const rbTabLabel = document.querySelector('#sec-tab-rb104 span:not(.section-mode-count)');
    if (rbTabLabel) rbTabLabel.textContent = clean === 'Red Sapphire (English)' ? 'Red Sapphire Eng' : clean.replace(/\s*\(Hinglish\)$/i, '');
    setRbBatchId(getBatchIdFromName(activeBatch), false);
  };

  if (new URLSearchParams(window.location.search).get('openBrochure') === '1') {
    window.__nnlOpenBrochure();
  }
});
