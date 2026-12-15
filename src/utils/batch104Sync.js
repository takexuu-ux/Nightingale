// Shared Red Sapphire Auto-Sync & Authenticated API Utility
// Supports BOTH Red Sapphire (Hinglish) — Batch 103 AND Red Sapphire (English) — Batch 104.
// Merges verified static baseline with live updates from /cms/batches/{id}/ & /batch_cms/topic/
// so new classes, notes PDFs, and next-day tests populate automatically for Notes & Tests.

import { BATCH_8_ID, BATCH_8_SUBJECTS, BATCH_8_BASELINE_SYNC } from '../data/batch8BlueSapphireData.js';
import { BATCH_69_ID, BATCH_69_SUBJECTS, BATCH_69_BASELINE_SYNC } from '../data/batch69FastTrackData.js';
import { BATCH_103_ID, BATCH_103_SUBJECTS, BATCH_103_BASELINE_SYNC } from '../data/batch103HinglishData.js';
import { BATCH_104_ID, BATCH_104_SUBJECTS, BATCH_104_BASELINE_SYNC } from '../data/batch104EnglishData.js';
import { GUEST_TOKEN_VALUE, clearGuestFlags, getRealAccessToken, isGuestSession } from './authSession.js';

const API_BASE = '/api';
const SYNC_COOLDOWN_MS = 3 * 60 * 1000;

function isGenuineJwt(tk) {
  return Boolean(tk && tk !== GUEST_TOKEN_VALUE && tk !== 'GUEST_DEMO_TOKEN');
}

export function hydrateAndroidAuthSession() {
  try {
    if (typeof window !== 'undefined' && window.AndroidAuthBridge && typeof window.AndroidAuthBridge.getSessionJson === 'function') {
      const raw = window.AndroidAuthBridge.getSessionJson();
      if (raw) {
        const saved = JSON.parse(raw);
        if (isGenuineJwt(saved.access)) {
          clearGuestFlags();
          localStorage.setItem('nnl_access_token', saved.access);
        }
        if (saved.refresh) {
          localStorage.setItem('nnl_refresh_token', saved.refresh);
        }
        if (saved.phone && saved.phone !== 'Guest Student' && !localStorage.getItem('nnl_phone')) {
          localStorage.setItem('nnl_phone', saved.phone);
        }
        if (saved.deviceId && !localStorage.getItem('nnl_device_id')) {
          localStorage.setItem('nnl_device_id', saved.deviceId);
        }
      }
    }
  } catch {}
}

hydrateAndroidAuthSession();
if (typeof window !== 'undefined') {
  window.__nnlHydrateAuthSession = hydrateAndroidAuthSession;
}

const BATCH_CONFIGS = {
  8: {
    id: BATCH_8_ID,
    title: 'Blue Sapphire (Hinglish)',
    subjects: BATCH_8_SUBJECTS,
    baselineSync: BATCH_8_BASELINE_SYNC,
    cacheKey: 'nnl_batch_8_live_cache_v1'
  },
  69: {
    id: BATCH_69_ID,
    title: 'Fast Track',
    subjects: BATCH_69_SUBJECTS,
    baselineSync: BATCH_69_BASELINE_SYNC,
    cacheKey: 'nnl_batch_69_live_cache_v1'
  },
  103: {
    id: BATCH_103_ID,
    title: 'Red Sapphire (Hinglish)',
    subjects: BATCH_103_SUBJECTS,
    baselineSync: BATCH_103_BASELINE_SYNC,
    cacheKey: 'nnl_batch_103_live_cache_v1'
  },
  104: {
    id: BATCH_104_ID,
    title: 'Red Sapphire (English)',
    subjects: BATCH_104_SUBJECTS,
    baselineSync: BATCH_104_BASELINE_SYNC,
    cacheKey: 'nnl_batch104_live_cache_v1'
  }
};

export function getBatchIdFromName(batchName) {
  const upper = String(batchName || '').toUpperCase();
  if (upper.includes('BLUE')) return 8;
  if (upper.includes('FAST') && upper.includes('ENG')) return 36;
  if (upper.includes('FAST')) return 69;
  if (upper.includes('BRAHMASTRA')) return 102;
  if (upper.includes('ENGLISH')) return 104;
  return 103;
}

function fetchWithTimeout(url, options = {}, ms = 20000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  return fetch(url, { ...options, signal: ctrl.signal }).finally(() => clearTimeout(timer));
}

export async function shouldRefreshForResponse(res) {
  if (!res) return false;
  if (res.status === 401) return true;
  if (res.status !== 403) return false;
  try {
    const body = (await res.clone().text()).toLowerCase();
    return body.includes('token_not_valid') || body.includes('token') || body.includes('expired');
  } catch {
    return false;
  }
}

let inFlightRefreshPromise = null;

async function postTokenRefreshEndpoint(endpoint, refresh) {
  return fetchWithTimeout(`${API_BASE}${endpoint}`, {
    method: 'POST',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Cache-Control': 'no-cache, no-store'
    },
    body: JSON.stringify({ refresh })
  }, 12000);
}

export async function refreshAccessToken() {
  hydrateAndroidAuthSession();
  const refresh = localStorage.getItem('nnl_refresh_token');
  if (!refresh) return false;
  if (inFlightRefreshPromise) return inFlightRefreshPromise;
  if (typeof window !== 'undefined' && window.__nnlSharedRefreshPromise) {
    return window.__nnlSharedRefreshPromise;
  }

  const run = (async () => {
    try {
      let res = await postTokenRefreshEndpoint('/auth/token/refresh/', refresh);
      if (res.status === 404 || res.status === 405) {
        res = await postTokenRefreshEndpoint('/auth/session/refresh/', refresh);
      }
      if (!res.ok) return false;
      const data = await res.json();
      const newAccess = data.access || data.access_token || data.token || data.data?.access || data.data?.access_token;
      const newRefresh = data.refresh || data.refresh_token || data.data?.refresh || data.data?.refresh_token || refresh;
      if (newAccess) {
        localStorage.setItem('nnl_access_token', newAccess);
        if (newRefresh) localStorage.setItem('nnl_refresh_token', newRefresh);
        try {
          if (typeof window !== 'undefined' && window.AndroidAuthBridge && typeof window.AndroidAuthBridge.saveSession === 'function') {
            window.AndroidAuthBridge.saveSession(
              newAccess,
              newRefresh,
              localStorage.getItem('nnl_phone') || '',
              localStorage.getItem('nnl_device_id') || ''
            );
          }
        } catch {}
        return true;
      }
    } catch (e) {
      console.warn('[SapphireSync] Token refresh failed:', e);
    }
    return false;
  })().finally(() => {
    inFlightRefreshPromise = null;
    if (typeof window !== 'undefined' && window.__nnlSharedRefreshPromise === run) {
      window.__nnlSharedRefreshPromise = null;
    }
  });

  inFlightRefreshPromise = run;
  if (typeof window !== 'undefined') window.__nnlSharedRefreshPromise = run;
  return run;
}

export async function fetchWithAutoAuth(pathOrUrl, options = {}) {
  hydrateAndroidAuthSession();
  let token = getRealAccessToken();
  if (!token) return null;

  const targetUrl = String(pathOrUrl || '').startsWith('http')
    ? String(pathOrUrl).replace(/^https?:\/\/prod-api\.nnlone\.com/i, API_BASE)
    : (String(pathOrUrl).startsWith(API_BASE) ? pathOrUrl : `${API_BASE}${pathOrUrl}`);

  const buildHeaders = (tk) => ({
    'Authorization': `Bearer ${tk}`,
    'Accept': 'application/json',
    'Cache-Control': 'no-cache, no-store',
    ...(options.headers || {})
  });

  let res = await fetchWithTimeout(targetUrl, {
    cache: 'no-store',
    ...options,
    headers: buildHeaders(token)
  });
  if (await shouldRefreshForResponse(res)) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      token = getRealAccessToken();
      if (!token) return res;
      res = await fetchWithTimeout(targetUrl, {
        cache: 'no-store',
        ...options,
        headers: buildHeaders(token)
      });
    }
  }
  return res;
}

export async function fetchFreshVdoCipherOtp(recId, { isBatch103 = false } = {}) {
  if (!recId) throw new Error('Missing video ID');
  const endpoints = isBatch103
    ? [
        `/batch_cms/videos/${recId}/generate_videocipher_otp/`,
        `/cms/videos/${recId}/generate_videocipher_otp/`,
        `/cms/v2/live_classes_recordings/${recId}/generate_videocipher_otp/`
      ]
    : [
        `/cms/videos/${recId}/generate_videocipher_otp/`,
        `/batch_cms/videos/${recId}/generate_videocipher_otp/`,
        `/cms/v2/live_classes_recordings/${recId}/generate_videocipher_otp/`,
        `/cms/question_bank/${recId}/generate_videocipher_otp/`
      ];

  let lastStatus = 0;
  for (const ep of endpoints) {
    try {
      const bust = `${ep}${ep.includes('?') ? '&' : '?'}_ts=${Date.now()}`;
      let res = await fetchWithAutoAuth(bust, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache, no-store', 'Pragma': 'no-cache' }
      });
      if (res && res.status === 405) {
        res = await fetchWithAutoAuth(bust, {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache, no-store' },
          body: JSON.stringify({})
        });
      }
      if (!res) {
        lastStatus = 401;
        continue;
      }
      lastStatus = res.status;
      if (!res.ok) continue;
      const data = await res.json();
      const payload = data?.data || data;
      const otp = payload?.otp || data?.otp;
      const playbackInfo = payload?.playbackInfo || data?.playbackInfo;
      if (otp && playbackInfo) {
        return {
          otp,
          playbackInfo,
          sourceEndpoint: ep
        };
      }
    } catch {}
  }

  const err = new Error(lastStatus === 401 || lastStatus === 403
    ? 'Session expired — please sign in again to stream.'
    : 'Could not obtain VdoCipher stream token from NNL server.');
  err.status = lastStatus;
  throw err;
}

export async function fetchOfflineVdoCipherOtp(recId, { isBatch103 = false } = {}) {
  if (!recId) throw new Error('Missing video ID');
  const endpoints = isBatch103
    ? [
        `/batch_cms/videos/${recId}/generate_videocipher_offline/`,
        `/cms/videos/${recId}/generate_videocipher_offline/`
      ]
    : [
        `/cms/videos/${recId}/generate_videocipher_offline/`,
        `/batch_cms/videos/${recId}/generate_videocipher_offline/`
      ];

  let lastStatus = 0;
  for (const ep of endpoints) {
    try {
      const bust = `${ep}${ep.includes('?') ? '&' : '?'}_ts=${Date.now()}`;
      let res = await fetchWithAutoAuth(bust, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache, no-store', 'Pragma': 'no-cache' }
      });
      if (res && res.status === 405) {
        res = await fetchWithAutoAuth(bust, {
          method: 'POST',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache, no-store' },
          body: JSON.stringify({})
        });
      }
      if (!res) {
        lastStatus = 401;
        continue;
      }
      lastStatus = res.status;
      if (!res.ok) continue;
      const data = await res.json();
      const payload = data?.data || data;
      const otp = payload?.otp || data?.otp;
      const playbackInfo = payload?.playbackInfo || data?.playbackInfo;
      if (otp && playbackInfo) {
        return {
          otp,
          playbackInfo,
          sourceEndpoint: ep
        };
      }
    } catch {}
  }

  const err = new Error(lastStatus === 401 || lastStatus === 403
    ? 'Session expired — please sign in again to download.'
    : 'Offline download not enabled for this lecture on NNL server.');
  err.status = lastStatus;
  throw err;
}

async function fetchAllBatchPaginated(path, maxPages = 15) {
  const results = [];
  let url = path;
  let page = 1;

  while (url && page <= maxPages) {
    try {
      const res = await fetchWithAutoAuth(url);
      if (!res || !res.ok) break;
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
      console.warn('[SapphireSync] Pagination error:', path, e);
      break;
    }
  }
  return results;
}

function cleanSubjectTitle(raw) {
  return String(raw || '').replace(/\s*\((R|RB)\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();
}

function guessFaculty(subjectTitle, existingFaculty) {
  if (existingFaculty && existingFaculty !== 'NNL Faculty') return existingFaculty;
  const t = subjectTitle.toLowerCase();
  if (t.includes('anatomy')) return 'Dr. Shrikant Verma';
  if (t.includes('pharmacology')) return 'Dr. Ranjan';
  if (t.includes('microbiology') || t.includes('pathology')) return 'Dr. Aman Setiya';
  if (t.includes('medicine')) return 'Dr. Deepak Marwah';
  if (t.includes('orientation')) return 'Ms. Priyadarshini';
  return existingFaculty || 'NNL Faculty';
}

function extractNoteUrl(obj) {
  return (obj?.handwritten_notes || obj?.notes || obj?.file || obj?.url || obj?.pdf_url || '').trim();
}

function normalizeTopicNotes(topic, baseSubTitle, batchId) {
  const notes = [];
  const topicTitle = topic.title || baseSubTitle;
  const dateStr = (topic.date || topic.created || '').slice(0, 10);
  const tag = batchId === 103 ? 'r' : 'rb';

  const pushItems = (arr, categoryLabel, prefix) => {
    if (!Array.isArray(arr)) return;
    arr.forEach((n, idx) => {
      const url = extractNoteUrl(n);
      if (!url) return;
      const title = (n.title || `${topicTitle} Notes ${idx + 1}`).trim();
      notes.push({
        id: `${tag}-${prefix}-${n.id || `${topic.id}-${idx}`}`,
        title,
        topic: topicTitle,
        date: dateStr,
        category: categoryLabel,
        url,
        downloadName: `${title.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '')}.pdf`
      });
    });
  };

  pushItems(topic.handwritten_notes, 'HANDWRITTEN', 'hn');
  pushItems(topic.notes, 'CLASS NOTES', 'n');
  return notes;
}

function normalizeTopicVideos(topic, baseSubTitle, topicNotes, topicTests) {
  if (!Array.isArray(topic.video)) return [];
  const topicTitle = topic.title || baseSubTitle;
  const dateStr = (topic.date || topic.created || '').slice(0, 10);
  const firstNote = Array.isArray(topicNotes) && topicNotes.length > 0 ? topicNotes[0] : null;
  const testsList = Array.isArray(topicTests) && topicTests.length > 0
    ? topicTests
    : (Array.isArray(topic.test) && topic.test.length > 0 ? topic.test : []);
  const firstTest = testsList.length > 0 ? testsList[0] : null;

  return topic.video
    .filter(v => v && v.id)
    .map(v => ({
      id: v.id,
      title: (v.title || topicTitle).trim(),
      topic: topicTitle,
      instructor: v.faculty?.name || 'NNL Faculty',
      video_cipher_id: v.video_cipher_id || '',
      videoUrl: v.video_url || v.url || '',
      duration: v.duration ? `${Math.round(v.duration / 60)} mins` : '',
      date: dateStr || (v.schedule_start_time || v.created || '').slice(0, 10),
      thumb: v.thumbnails?.[1]?.url || v.thumbnails?.[0]?.url || '',
      notePdfUrl: firstNote?.url || '',
      notePdfTitle: firstNote?.title || '',
      testId: firstTest?.id || null,
      testTitle: (firstTest?.test_display_name || firstTest?.title || '').trim() || null,
      testDuration: firstTest?.duration || 1800,
      testQuestions: firstTest?.total_question || firstTest?.total_questions || 30,
      isBatchTest: true
    }));
}

function normalizeTopicTests(topic, baseSubTitle) {
  if (!Array.isArray(topic.test)) return [];
  const topicTitle = topic.title || baseSubTitle;
  const dateStr = (topic.date || topic.created || '').slice(0, 10);

  return topic.test
    .filter(t => t && t.id)
    .map(t => ({
      id: t.id,
      title: (t.test_display_name || t.title || `${topicTitle} Test`).trim(),
      topic: topicTitle,
      totalQuestions: t.total_question || t.total_questions || 30,
      totalMarks: t.total_marks || t.total_question || 30,
      duration: t.duration || 1800,
      category: t.category?.title || 'CBT Test',
      level: t.level_str || 'Medium',
      date: dateStr || (t.schedule_start_time || t.created || '').slice(0, 10),
      isBatchTest: true,
      source: 'batch_cms'
    }));
}

function mergeSubjectLists(baselineSubjects, liveSubjects) {
  const byId = new Map();
  baselineSubjects.forEach(s => {
    byId.set(String(s.id), {
      ...s,
      faculty: guessFaculty(s.title, s.faculty),
      videos: [...(s.videos || [])],
      notes: [...(s.notes || [])],
      tests: [...(s.tests || []).map(t => ({ ...t, isBatchTest: true, source: 'batch_cms' }))]
    });
  });

  liveSubjects.forEach(live => {
    const key = String(live.id);
    const existing = byId.get(key);
    if (!existing) {
      byId.set(key, live);
      return;
    }

    const vidMap = new Map();
    [...existing.videos, ...(live.videos || [])].forEach(v => {
      const k = String(v.id);
      if (k && !vidMap.has(k)) vidMap.set(k, v);
    });

    const noteMap = new Map();
    [...existing.notes, ...(live.notes || [])].forEach(n => {
      const k = (n.url || n.id || n.title).toLowerCase();
      if (k && !noteMap.has(k)) noteMap.set(k, n);
    });

    const testMap = new Map();
    [...existing.tests, ...(live.tests || [])].forEach(t => {
      const k = String(t.id);
      if (k && !testMap.has(k)) testMap.set(k, t);
    });

    const mergedVideos = Array.from(vidMap.values());
    byId.set(key, {
      ...existing,
      title: live.title || existing.title,
      faculty: guessFaculty(live.title || existing.title, live.faculty || existing.faculty),
      topicCount: Math.max(existing.topicCount || 0, live.topicCount || 0),
      videoCount: Math.max(existing.videoCount || 0, live.videoCount || 0, mergedVideos.length),
      videos: mergedVideos,
      notes: Array.from(noteMap.values()),
      tests: Array.from(testMap.values())
    });
  });

  return Array.from(byId.values());
}

export function computeBatchTotals(subjects) {
  let notes = 0;
  let tests = 0;
  let completedSubjects = 0;
  (subjects || []).forEach(s => {
    const nc = s.notes?.length || 0;
    const tc = s.tests?.length || 0;
    notes += nc;
    tests += tc;
    if (nc > 0 || tc > 0 || (s.videoCount || 0) > 0) completedSubjects++;
  });
  return { subjects: (subjects || []).length, completedSubjects, notes, tests };
}

export function getBatchBaselineState(batchId = 104) {
  const num = Number(batchId);
  const id = BATCH_CONFIGS[num] ? num : (num === 104 ? 104 : 103);
  const cfg = BATCH_CONFIGS[id] || BATCH_CONFIGS[103];

  try {
    const cachedRaw = localStorage.getItem(cfg.cacheKey);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (Array.isArray(cached.subjects) && cached.subjects.length > 0) {
        const merged = mergeSubjectLists(cfg.subjects, cached.subjects);
        return {
          batchId: id,
          batchTitle: cfg.title,
          subjects: merged,
          lastSyncedAt: cached.lastSyncedAt || cfg.baselineSync,
          totals: computeBatchTotals(merged),
          fromLiveCache: true
        };
      }
    }
  } catch (e) {
    console.warn(`[SapphireSync ${id}] Cache read failed:`, e);
  }

  const subjects = mergeSubjectLists(cfg.subjects, []);
  return {
    batchId: id,
    batchTitle: cfg.title,
    subjects,
    lastSyncedAt: cfg.baselineSync,
    totals: computeBatchTotals(subjects),
    fromLiveCache: false
  };
}

const inFlightByBatch = new Map();

export async function syncBatchLive(batchId = 104, { force = false, onUpdate } = {}) {
  const num = Number(batchId);
  const id = BATCH_CONFIGS[num] ? num : (num === 104 ? 104 : 103);
  const cfg = BATCH_CONFIGS[id] || BATCH_CONFIGS[103];
  const baselineState = getBatchBaselineState(id);
  const token = getRealAccessToken();
  if (!token || isGuestSession()) {
    return { status: 'no-auth', ...baselineState, newNotes: 0, newTests: 0 };
  }

  try {
    const cachedRaw = localStorage.getItem(cfg.cacheKey);
    if (!force && cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (cached.lastSyncedAt && (Date.now() - new Date(cached.lastSyncedAt).getTime()) < SYNC_COOLDOWN_MS) {
        return { status: 'fresh', ...baselineState, newNotes: 0, newTests: 0 };
      }
    }
  } catch {}

  if (inFlightByBatch.has(id) && !force) return inFlightByBatch.get(id);

  const p = (async () => {
    try {
      const batchRes = await fetchWithAutoAuth(`/cms/batches/${id}/`);
      if (!batchRes || !batchRes.ok) {
        return { status: 'error', ...baselineState, newNotes: 0, newTests: 0 };
      }
      const batchJson = await batchRes.json();
      const rawSubjects = batchJson.data?.subjects || batchJson.subjects || [];
      if (!Array.isArray(rawSubjects) || rawSubjects.length === 0) {
        return { status: 'empty', ...baselineState, newNotes: 0, newTests: 0 };
      }

      const liveSubjects = [];
      const chunkSize = 4;
      for (let i = 0; i < rawSubjects.length; i += chunkSize) {
        const chunk = rawSubjects.slice(i, i + chunkSize);
        const results = await Promise.allSettled(chunk.map(async subj => {
          const topics = await fetchAllBatchPaginated(`/batch_cms/topic/?subject=${subj.id}&page_size=100`);
          const videos = [];
          const notes = [];
          const tests = [];
          const cleanTitle = cleanSubjectTitle(subj.title);

          topics.forEach(top => {
            const topNotes = normalizeTopicNotes(top, cleanTitle, id);
            notes.push(...topNotes);
            videos.push(...normalizeTopicVideos(top, cleanTitle, topNotes, top.test));
            tests.push(...normalizeTopicTests(top, cleanTitle));
          });

          const firstFaculty = videos.find(v => v.instructor && v.instructor !== 'NNL Faculty')?.instructor || '';
          return {
            id: String(subj.id),
            title: cleanTitle,
            rawTitle: subj.title,
            faculty: guessFaculty(cleanTitle, firstFaculty),
            topicCount: topics.length,
            videoCount: videos.length,
            videos,
            notes,
            tests
          };
        }));

        results.forEach(r => {
          if (r.status === 'fulfilled' && r.value) liveSubjects.push(r.value);
        });
      }

      const mergedSubjects = mergeSubjectLists(cfg.subjects, liveSubjects);
      const prevTotals = baselineState.totals;
      const nextTotals = computeBatchTotals(mergedSubjects);
      const nowIso = new Date().toISOString();

      try {
        localStorage.setItem(cfg.cacheKey, JSON.stringify({
          subjects: mergedSubjects,
          lastSyncedAt: nowIso
        }));
      } catch (e) {
        console.warn(`[SapphireSync ${id}] Cache write failed:`, e);
      }

      const payload = {
        status: 'synced',
        batchId: id,
        batchTitle: cfg.title,
        subjects: mergedSubjects,
        lastSyncedAt: nowIso,
        totals: nextTotals,
        newNotes: Math.max(0, nextTotals.notes - prevTotals.notes),
        newTests: Math.max(0, nextTotals.tests - prevTotals.tests),
        fromLiveCache: true
      };

      if (typeof onUpdate === 'function') onUpdate(payload);
      return payload;
    } catch (err) {
      console.warn(`[SapphireSync ${id}] Sync error:`, err);
      return { status: 'error', ...baselineState, newNotes: 0, newTests: 0 };
    } finally {
      inFlightByBatch.delete(id);
    }
  })();

  inFlightByBatch.set(id, p);
  return p;
}

// Backwards-compatible aliases
export const getBatch104BaselineState = () => getBatchBaselineState(104);
export const syncBatch104Live = (opts) => syncBatchLive(104, opts);
export const computeBatch104Totals = computeBatchTotals;
