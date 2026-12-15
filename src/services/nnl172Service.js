// Unified NNL 1.172-prod Feature API Service
import { fetchWithAutoAuth, hydrateAndroidAuthSession } from '../utils/batch104Sync.js';
import { getRealAccessToken } from '../utils/authSession.js';

const API_PREFIX = '/api';

export function extractArray(json) {
  if (!json) return [];
  if (Array.isArray(json)) return json;
  if (Array.isArray(json.data)) return json.data;
  if (Array.isArray(json.results)) return json.results;
  if (Array.isArray(json.data?.results)) return json.data.results;
  if (Array.isArray(json.data?.items)) return json.data.items;
  if (Array.isArray(json.data?.data)) return json.data.data;
  if (Array.isArray(json.data?.tests)) return json.data.tests;
  if (Array.isArray(json.data?.subjects)) return json.data.subjects;
  if (Array.isArray(json.tests)) return json.tests;
  if (Array.isArray(json.subjects)) return json.subjects;
  return [];
}

function buildUrl(path, params = {}) {
  const cleanPath = String(path || '').replace(/^\/+/, '');
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v));
    }
  });
  const qStr = qs.toString();
  return `${API_PREFIX}/${cleanPath}${qStr ? (cleanPath.includes('?') ? '&' : '?') + qStr : ''}`;
}

export async function nnlGet(path, params = {}, { allowPublic = true } = {}) {
  hydrateAndroidAuthSession();
  const url = buildUrl(path, params);
  const token = getRealAccessToken();
  try {
    let res = null;
    if (token) {
      res = await fetchWithAutoAuth(url, { method: 'GET' });
    } else if (allowPublic) {
      res = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
    } else {
      return { ok: false, authRequired: true, data: null };
    }
    if (!res) return { ok: false, data: null };
    if (res.status === 401 || res.status === 403) {
      return { ok: false, authRequired: true, status: res.status, data: null };
    }
    if (!res.ok) return { ok: false, status: res.status, data: null };
    const json = await res.json().catch(() => null);
    return { ok: true, data: json, items: extractArray(json) };
  } catch (err) {
    return { ok: false, error: err?.message || 'Network error', data: null };
  }
}

export async function nnlRequest(method, path, body = null) {
  hydrateAndroidAuthSession();
  const token = getRealAccessToken();
  if (!token) return { ok: false, authRequired: true, data: null };
  const url = buildUrl(path);
  try {
    const opts = {
      method,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' }
    };
    if (body !== null && method !== 'GET' && method !== 'DELETE') {
      opts.body = JSON.stringify(body);
    }
    const res = await fetchWithAutoAuth(url, opts);
    if (!res) return { ok: false, data: null };
    const json = await res.json().catch(() => null);
    if (!res.ok) {
      return { ok: false, status: res.status, data: json, error: json?.message || json?.detail || json?.error?.message || `HTTP ${res.status}` };
    }
    return { ok: true, data: json, items: extractArray(json) };
  } catch (err) {
    return { ok: false, error: err?.message || 'Request failed', data: null };
  }
}

// ─── Videos Importance & Chapters ─────────────────────────────────────────
export async function fetchVideoChapters(videoId, { isBatch = false } = {}) {
  const path = isBatch
    ? `batch_cms/videos/${videoId}/videocipher_chapters/`
    : `cms/videos/${videoId}/videocipher_chapters/`;
  const r = await nnlGet(path, { page: 1, page_size: 100 });
  if (r.ok && r.items.length) return r.items;
  if (!isBatch) return [];
  const fb = await nnlGet(`cms/videos/${videoId}/videocipher_chapters/`, { page: 1, page_size: 100 });
  return fb.items || [];
}

export async function fetchTopicVideosByImportance({ subjectId, important, veryImportant, isNew } = {}) {
  return nnlGet('cms/fe/videos/topic/', {
    subject: subjectId,
    important: important ? 'true' : undefined,
    very_important: veryImportant ? 'true' : undefined,
    is_new: isNew ? 'true' : undefined,
    page: 1,
    page_size: 100
  });
}

// ─── Bookmarks (Unified 1.172) ─────────────────────────────────────────────
const BOOKMARK_POST_PATH = {
  video: 'cms/videos/bookmark/',
  batch_video: 'batch_cms/videos/bookmark/',
  note: 'cms/notes/bookmark/',
  batch_note: 'batch_cms/notes/bookmark/',
  hw_note: 'cms/handwritten_notes/bookmark/',
  batch_hw_note: 'batch_cms/batch_handwritten_notes/bookmark/',
  test: 'cms/test/bookmark/',
  batch_test: 'batch_cms/batch_test/bookmark/',
  question: 'cms/question_bank/bookmark/',
  flashcard: 'cms/flashcard/bookmark/',
  book: 'cms/books/bookmark/'
};

export async function toggleBookmarkItem(kind, itemId, add = true) {
  const path = BOOKMARK_POST_PATH[kind];
  if (!path || !itemId) return { ok: false };
  if (!add) {
    const clean = path.replace(/\/+$/, '');
    return nnlRequest('DELETE', `${clean}/${itemId}/`);
  }
  const bodyKey = kind.includes('video')
    ? { video: Number(itemId) }
    : kind.includes('hw_note')
      ? { handwritten_notes: Number(itemId) }
      : kind.includes('note')
        ? { notes: Number(itemId) }
        : kind.includes('test')
          ? { test: Number(itemId) }
          : kind === 'flashcard'
            ? { flashcard: Number(itemId) }
            : kind === 'book'
              ? { book: Number(itemId) }
              : { question: Number(itemId) };
  return nnlRequest('POST', path, bodyKey);
}

// ─── Daily Quiz, Daily Round, Daily Poll, Super Tests & Create Test ───────
export async function fetchDailyQuizBundle(planId = 40) {
  const today = new Date().toISOString().slice(0, 10);
  const [todayRes, statsRes, subjectsRes, testsRes, streakRes] = await Promise.all([
    nnlGet('cms/test/daily_quiz', { date: today }),
    nnlGet('cms/test/daily_quiz/stats', { plan: planId }),
    nnlGet('cms/test/daily_quiz/subjects', { plan: planId }),
    nnlGet('cms/test/daily_quiz/tests', { plan: planId }),
    nnlGet('cms/test/my_space/daily_quiz_streak')
  ]);
  return { todayRes, statsRes, subjectsRes, testsRes, streakRes };
}

export async function fetchDailyRoundBundle(planId = 40) {
  const [statsRes, subjectsRes, testsRes, streakRes] = await Promise.all([
    nnlGet('cms/test/daily_round/stats', { plan: planId }),
    nnlGet('cms/test/daily_round/subjects', { plan: planId }),
    nnlGet('cms/test/daily_round/tests', { plan: planId }),
    nnlGet('cms/test/daily_round_streak')
  ]);
  return { statsRes, subjectsRes, testsRes, streakRes };
}

export async function fetchDailyPoll() {
  return nnlGet('sarthi/fe/daily_poll/');
}

export async function voteDailyPoll(pollId, optionId) {
  return nnlRequest('POST', `sarthi/fe/daily_poll/${pollId}/vote/`, { option_id: Number(optionId) });
}

export async function fetchSuperTestsBundle(planId = 40) {
  const [super36Res, norcetRes, nationalRes, pypGrandRes, subAssRes] = await Promise.all([
    nnlGet('cms/test/super_36/tests', { plan: planId }),
    nnlGet('cms/test/norcet_pariksha/tests', { plan: planId }),
    nnlGet('cms/test/national_norcet/tests', { plan: planId }),
    nnlGet('cms/test/pyp_grand/tests'),
    nnlGet('cms/test/sub_assessment/tests', { plan: planId })
  ]);
  return { super36Res, norcetRes, nationalRes, pypGrandRes, subAssRes };
}

export async function fetchPracticeQuestionCounts(filterBody) {
  return nnlRequest('POST', 'cms/my_test/incorrect_and_skipped_count/', filterBody);
}

export async function createCustomTest(payload, isPractice = false) {
  const endpoint = isPractice ? 'cms/my_test/create_practice_test/' : 'cms/my_test/';
  return nnlRequest('POST', endpoint, payload);
}

export async function fetchMyCustomTests() {
  return nnlGet('cms/my_test/', { page: 1, page_size: 40 });
}

export async function deleteMyCustomTest(testId) {
  return nnlRequest('DELETE', `cms/my_test/${testId}/`);
}

// ─── CBVAT, Audio Books, Flashcards, Jobs, NORCET Guides, Book QR ─────────
export async function fetchCbvatTopics(subjectId) {
  return nnlGet('cms/fe/cbvat/topic/', { subject: subjectId, page: 1, page_size: 100 });
}

export async function fetchCbvatSubtopics(topicId) {
  return nnlGet('cms/fe/cbvat/subtopic/', { topic: topicId, page_size: 100 });
}

export async function fetchAudioBundles() {
  return nnlGet('cms/audio_bundles/', { page: 1, page_size: 50 });
}

export async function fetchAudioSubjects(params = {}) {
  return nnlGet('cms/fe/audio_files/subject/', { page: 1, page_size: 50, ...params });
}

export async function fetchAudioTopics(subjectId) {
  return nnlGet('cms/fe/audio_files/topic/', { subject: subjectId, page: 1, page_size: 100 });
}

export async function fetchAudioSubtopics(topicId) {
  return nnlGet('cms/fe/audio_files/subtopic/', { topic: topicId, page_size: 100 });
}

export async function updateAudioProgress(audioId, progressSec) {
  return nnlRequest('POST', `cms/audio_file/${audioId}/audio_progress/`, { progress: Math.floor(Number(progressSec) || 0) });
}

export async function markAudioCompleted(audioId) {
  return nnlRequest('POST', 'cms/audio_file/completed/', { audio_file_id: Number(audioId) });
}

export async function fetchFlashcardSubjects(planId = 40) {
  return nnlGet('cms/fe/flashcard/subject/', { plan_id: planId, page: 1, page_size: 50 });
}

export async function fetchFlashcardTopics(subjectId) {
  return nnlGet('cms/fe/flashcard/topic/', { subject: subjectId, page: 1, page_size: 100 });
}

export async function fetchFlashcardListing(params = {}) {
  return nnlGet('cms/flashcard/listing', { page: 1, page_size: 50, ...params });
}

export async function fetchFlashcardDetail(id) {
  return nnlGet(`cms/flashcard/detail/${id}/`, { page: 1, page_size: 50 });
}

export async function fetchJobUpdates() {
  return nnlGet('sidebar/jobs_announcement/', { page: 1, page_size: 40 });
}

export async function fetchRecentAndWhatsNew() {
  const [recentRes, whatsNewRes] = await Promise.all([
    nnlGet('sidebar/recent_updates/'),
    nnlGet('sidebar/whats_new/', { page: 1, page_size: 30 })
  ]);
  return { recentRes, whatsNewRes };
}

export async function fetchAllExamsBundle(planId = 40) {
  const [examsRes, statsRes, trendTestsRes, trendVideosRes] = await Promise.all([
    nnlGet('payment/all_exams/listing', { page: 1, page_size: 50 }),
    nnlGet('cms/all_exam/stats', { plan: planId }),
    nnlGet('cms/all_exam/trending_tests/'),
    nnlGet('cms/all_exam/trending_videos/')
  ]);
  return { examsRes, statsRes, trendTestsRes, trendVideosRes };
}

export async function fetchExamGuides(examId) {
  const [pdfsRes, videosRes] = await Promise.all([
    nnlGet(`payment/all_exams/${examId}/abt_pdfs/`, { page: 1, page_size: 50 }),
    nnlGet(`payment/all_exams/${examId}/abt_videos/`, { page: 1, page_size: 50 })
  ]);
  return { pdfsRes, videosRes };
}

export async function fetchBookQrAndCodes() {
  const token = getRealAccessToken();
  const [qrRes, codesRes] = await Promise.all([
    nnlGet(token ? 'payment/fe/book_qr_codes/' : 'payment/fe/book_qr_codes/free_user'),
    nnlGet(token ? 'payment/fe/book_codes/' : 'payment/fe/book_codes/free_user')
  ]);
  return { qrRes, codesRes };
}

export async function scanBookQr(serialNumber) {
  return nnlRequest('POST', 'payment/fe/book_qr_codes/scan/', { serial_number: String(serialNumber || '').trim() });
}

// ─── Saarthi Tips, Tricks, Tutor Lessons & Ratings ────────────────────────
export async function fetchSaarthiEnhancements(planId = 40) {
  const [tutorsRes, tipsRes, mantraRes] = await Promise.all([
    nnlGet('cms/saarthiaitutor_list', { plan_id: planId }),
    nnlGet('sarthi/fe/saarthi_tips_and_tricks/', { page: 1, page_size: 40 }),
    nnlGet('sarthi/fe/success_mantra/')
  ]);
  return { tutorsRes, tipsRes, mantraRes };
}

export async function toggleSaarthiTipLike(tipId, currentlyLiked = false) {
  return nnlRequest(currentlyLiked ? 'DELETE' : 'POST', `sarthi/fe/saarthi_tips_and_tricks/${tipId}/like/`);
}

export async function rateSaarthiItem(tutorId, rating, reviewText = '') {
  if (tutorId) {
    return nnlRequest('POST', 'cms/saarthiaitutor/rating/', {
      tutor: Number(tutorId),
      rating: Number(rating),
      review: reviewText || undefined
    });
  }
  return nnlRequest('POST', 'cms/saarthiaitutor/feature-rating/', {
    rating: Number(rating),
    review: reviewText || undefined
  });
}
