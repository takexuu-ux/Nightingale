// Nightingale Study Hub — NNL 1.172 Tools: CBVAT, Audio Books, Flashcards, Job Updates, Exam Guides & Book QR Scanner
import './apk/apk-shell.js';
import {
  fetchCbvatTopics,
  fetchCbvatSubtopics,
  fetchAudioBundles,
  fetchAudioSubjects,
  fetchAudioTopics,
  fetchAudioSubtopics,
  updateAudioProgress,
  markAudioCompleted,
  fetchFlashcardSubjects,
  fetchFlashcardTopics,
  fetchFlashcardListing,
  fetchJobUpdates,
  fetchRecentAndWhatsNew,
  fetchAllExamsBundle,
  fetchExamGuides,
  fetchBookQrAndCodes,
  scanBookQr,
  toggleBookmarkItem,
  nnlGet,
  extractArray
} from './services/nnl172Service.js';
import { QBANK_SUBJECTS } from './data/allTestsCatalog.js';
import { getRealAccessToken } from './utils/authSession.js';
import { getPdfPreviewSrc } from './config/appMode.js';

let activeTab = new URLSearchParams(window.location.search).get('tab') || 'cbvat';
const contentEl = document.getElementById('explore-content');
const tabsEl = document.getElementById('explore-tabs');

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function emptyCard(title, msg, needLogin = false) {
  return `
    <div style="background:var(--bg-elevated);border:1px solid var(--border-subtle);border-radius:16px;padding:24px 18px;text-align:center;">
      <div style="font-size:15px;font-weight:800;color:var(--text-primary);margin-bottom:6px;">${esc(title)}</div>
      <div style="font-size:13px;color:var(--text-secondary);line-height:1.45;">${esc(msg)}</div>
      ${needLogin ? `<button type="button" class="btn-note-view explore-signin-btn" style="display:inline-flex;margin-top:14px;cursor:pointer;">Sign In with Mobile</button>` : ''}
    </div>
  `;
}

function bindAuthBtns() {
  contentEl?.querySelectorAll('.explore-signin-btn').forEach(b => {
    b.addEventListener('click', () => {
      if (typeof window.__nnlPromptSignIn === 'function') {
        window.__nnlPromptSignIn('Mobile Login Required', 'Sign in with your mobile number to unlock live NNL 1.172 modules.');
      } else {
        window.location.href = '/index.html?login=1';
      }
    });
  });
}

function openExplorePdf(title, url) {
  const modal = document.getElementById('explore-pdf-modal');
  const titleEl = document.getElementById('explore-pdf-title');
  const dlEl = document.getElementById('explore-pdf-dl');
  const frame = document.getElementById('explore-pdf-frame');
  if (!modal || !frame) {
    window.open(url, '_blank');
    return;
  }
  if (titleEl) titleEl.textContent = title || 'Guide PDF';
  if (dlEl) dlEl.href = url;
  frame.src = getPdfPreviewSrc(url);
  modal.classList.remove('hide');
}

function setLoading() {
  if (contentEl) {
    contentEl.innerHTML = `<div style="padding:36px;text-align:center;"><div class="spinner" style="margin:0 auto 10px;"></div><p style="font-size:13px;color:var(--text-muted);">Loading...</p></div>`;
  }
}

async function renderTab(tabId) {
  activeTab = tabId;
  tabsEl?.querySelectorAll('.explore-tab').forEach(b => b.classList.toggle('active', b.getAttribute('data-tab') === tabId));
  setLoading();

  if (tabId === 'cbvat') return renderCbvat();
  if (tabId === 'audio') return renderAudioBooks();
  if (tabId === 'flashcards') return renderFlashcards();
  if (tabId === 'jobs') return renderJobsAndUpdates();
  if (tabId === 'exams') return renderExamGuides();
  if (tabId === 'qr') return renderBookQrScanner();
}

// 1. CBVAT (Visual & Scenario Clinical Assessment)
async function renderCbvat() {
  const subRes = await nnlGet('cms/test/sub_assessment/subjects', { plan: 40 });
  const subjects = extractArray(subRes.data);
  const fallbackSubjects = subjects.length ? subjects : QBANK_SUBJECTS.map(s => ({ id: s.subjectId || s.id, title: s.title }));

  contentEl.innerHTML = `
    <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:8px;margin-bottom:10px;" id="cbvat-sub-bar">
      ${fallbackSubjects.slice(0, 16).map((s, idx) => `
        <button type="button" class="filter-chip cbvat-sub-btn ${idx === 0 ? 'active' : ''}" data-sub="${esc(s.id)}" style="font-size:12px;padding:5px 12px;white-space:nowrap;">${esc(s.title || s.name || s.subject_name)}</button>
      `).join('')}
    </div>
    <div id="cbvat-body"></div>
  `;

  const loadTopics = async (subId) => {
    const b = document.getElementById('cbvat-body');
    if (!b) return;
    b.innerHTML = `<div style="padding:20px;text-align:center;"><div class="spinner" style="margin:0 auto;"></div></div>`;
    const tRes = await fetchCbvatTopics(subId);
    if (tRes.authRequired && !getRealAccessToken()) {
      b.innerHTML = emptyCard('CBVAT Requires Mobile Login', 'Sign in with your mobile number to browse Clinical Visual & Scenario Assessment topics.', true);
      bindAuthBtns();
      return;
    }
    const topics = extractArray(tRes.data);
    if (!topics.length) {
      b.innerHTML = emptyCard('No CBVAT Topics Yet', 'No visual scenario topics returned for this subject.');
      return;
    }
    b.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;">
      ${topics.map(t => `
        <div style="background:var(--bg-elevated);border:1px solid var(--border-subtle);border-radius:14px;padding:13px 15px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
            <strong style="font-size:14px;color:var(--text-primary);">${esc(t.title || t.name || t.topic_name)}</strong>
            <button type="button" class="btn-note-view btn-cbvat-expand" data-topic="${esc(t.id)}" style="height:30px;padding:0 12px;font-size:12px;">Topics</button>
          </div>
          <div class="cbvat-subtopics-slot" id="cbvat-slot-${esc(t.id)}" style="margin-top:8px;display:none;"></div>
        </div>
      `).join('')}
    </div>`;

    b.querySelectorAll('.btn-cbvat-expand').forEach(btn => {
      btn.addEventListener('click', async () => {
        const tid = btn.getAttribute('data-topic');
        const slot = document.getElementById(`cbvat-slot-${tid}`);
        if (!slot) return;
        if (slot.style.display === 'block') {
          slot.style.display = 'none';
          return;
        }
        slot.style.display = 'block';
        slot.innerHTML = `<span style="font-size:12px;color:var(--text-muted);">Loading subtopics...</span>`;
        const sr = await fetchCbvatSubtopics(tid);
        const subs = extractArray(sr.data);
        slot.innerHTML = subs.length
          ? subs.map(st => `<div style="padding:7px 10px;border-radius:9px;background:var(--bg-subtle);margin-top:5px;font-size:12.5px;color:var(--text-primary);display:flex;justify-content:space-between;align-items:center;gap:8px;"><span>${esc(st.title || st.name)}</span>${st.pdf_url ? `<button type="button" class="btn-note-view cbvat-pdf-btn" data-url="${esc(st.pdf_url)}" data-title="${esc(st.title || 'CBVAT')}" style="height:26px;padding:0 9px;font-size:11px;">View</button>` : ''}</div>`).join('')
          : `<span style="font-size:12px;color:var(--text-muted);">No subtopics listed.</span>`;
        slot.querySelectorAll('.cbvat-pdf-btn').forEach(pb => pb.addEventListener('click', () => openExplorePdf(pb.getAttribute('data-title'), pb.getAttribute('data-url'))));
      });
    });
  };

  contentEl.querySelectorAll('.cbvat-sub-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      contentEl.querySelectorAll('.cbvat-sub-btn').forEach(x => x.classList.remove('active'));
      btn.classList.add('active');
      loadTopics(btn.getAttribute('data-sub'));
    });
  });

  if (fallbackSubjects[0]) loadTopics(fallbackSubjects[0].id);
}

// 2. Audio Books / Audio Revision
async function renderAudioBooks() {
  const [bundlesRes, subjRes] = await Promise.all([fetchAudioBundles(), fetchAudioSubjects()]);
  if (subjRes.authRequired && !getRealAccessToken()) {
    contentEl.innerHTML = emptyCard('Audio Revision Needs Mobile Login', 'Sign in with your mobile number to stream NNL Audio Books and high-yield audio revision tracks.', true);
    bindAuthBtns();
    return;
  }
  const bundles = extractArray(bundlesRes.data);
  const subjects = extractArray(subjRes.data);
  const list = subjects.length ? subjects : (bundles[0]?.subjects || bundles);

  if (!list.length) {
    contentEl.innerHTML = emptyCard('Audio Library Unavailable', 'No audio subjects returned for your current plan.');
    return;
  }

  contentEl.innerHTML = `
    <div id="audio-player-dock" class="hide" style="position:sticky;top:10px;z-index:20;background:var(--bg-elevated);border:1px solid var(--accent);border-radius:16px;padding:12px 14px;margin-bottom:12px;box-shadow:var(--shadow-float);">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
        <div id="audio-now-title" style="font-size:13.5px;font-weight:800;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">Playing Audio</div>
        <select id="audio-speed-sel" style="height:26px;border-radius:8px;border:1px solid var(--border-subtle);background:var(--bg-subtle);color:var(--text-primary);font-size:11.5px;font-weight:700;">
          <option value="1">1.0x</option>
          <option value="1.25">1.25x</option>
          <option value="1.5">1.5x</option>
          <option value="2">2.0x</option>
        </select>
      </div>
      <audio id="nnl-audio-el" controls style="width:100%;height:36px;"></audio>
    </div>
    <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:8px;margin-bottom:10px;">
      ${list.map((s, i) => `<button type="button" class="filter-chip audio-sub-btn ${i === 0 ? 'active' : ''}" data-sub="${esc(s.id)}" style="font-size:12px;padding:5px 12px;white-space:nowrap;">${esc(s.title || s.name || s.subject_name)}</button>`).join('')}
    </div>
    <div id="audio-tracks-body"></div>
  `;

  const audioEl = document.getElementById('nnl-audio-el');
  const dockEl = document.getElementById('audio-player-dock');
  const speedSel = document.getElementById('audio-speed-sel');
  let activeAudioId = null;
  speedSel?.addEventListener('change', () => {
    if (audioEl) audioEl.playbackRate = Number(speedSel.value) || 1;
  });
  audioEl?.addEventListener('pause', () => {
    if (activeAudioId && audioEl.currentTime > 3) updateAudioProgress(activeAudioId, audioEl.currentTime);
  });
  audioEl?.addEventListener('ended', () => {
    if (activeAudioId) markAudioCompleted(activeAudioId);
  });

  const loadAudioTopics = async (subId) => {
    const b = document.getElementById('audio-tracks-body');
    if (!b) return;
    b.innerHTML = `<div style="padding:20px;text-align:center;"><div class="spinner" style="margin:0 auto;"></div></div>`;
    const tr = await fetchAudioTopics(subId);
    const topics = extractArray(tr.data);
    if (!topics.length) {
      b.innerHTML = emptyCard('No Audio Tracks', 'No audio topics listed for this subject.');
      return;
    }
    b.innerHTML = topics.map(t => `
      <div style="background:var(--bg-elevated);border:1px solid var(--border-subtle);border-radius:14px;padding:12px 14px;margin-bottom:8px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <strong style="font-size:13.5px;color:var(--text-primary);">${esc(t.title || t.name)}</strong>
          <button type="button" class="btn-note-view btn-load-audio-sub" data-topic="${esc(t.id)}" style="height:28px;padding:0 11px;font-size:11.5px;">Open</button>
        </div>
        <div id="audio-sub-${esc(t.id)}" style="margin-top:8px;display:none;"></div>
      </div>
    `).join('');

    b.querySelectorAll('.btn-load-audio-sub').forEach(btn => {
      btn.addEventListener('click', async () => {
        const tid = btn.getAttribute('data-topic');
        const slot = document.getElementById(`audio-sub-${tid}`);
        if (!slot) return;
        if (slot.style.display === 'block') { slot.style.display = 'none'; return; }
        slot.style.display = 'block';
        slot.innerHTML = `<span style="font-size:12px;color:var(--text-muted);">Loading audio tracks...</span>`;
        const sr = await fetchAudioSubtopics(tid);
        const tracks = extractArray(sr.data);
        slot.innerHTML = tracks.length ? tracks.map(a => {
          const fileUrl = a.audio_url || a.audio_file || a.file || a.url || '';
          const title = a.title || a.name || 'Audio Track';
          return `
            <div style="padding:8px 10px;border-radius:10px;background:var(--bg-subtle);margin-top:5px;display:flex;justify-content:space-between;align-items:center;gap:8px;">
              <span style="font-size:12.5px;font-weight:600;color:var(--text-primary);">${esc(title)}</span>
              ${fileUrl ? `<button type="button" class="btn-note-view btn-play-audio" data-id="${esc(a.id)}" data-url="${esc(fileUrl)}" data-title="${esc(title)}" style="height:28px;padding:0 11px;font-size:11.5px;">Play</button>` : `<span style="font-size:11px;color:var(--text-muted);">Locked</span>`}
            </div>
          `;
        }).join('') : `<span style="font-size:12px;color:var(--text-muted);">No tracks in topic.</span>`;

        slot.querySelectorAll('.btn-play-audio').forEach(pb => {
          pb.addEventListener('click', () => {
            activeAudioId = pb.getAttribute('data-id');
            const url = pb.getAttribute('data-url');
            const title = pb.getAttribute('data-title');
            if (dockEl) dockEl.classList.remove('hide');
            const nt = document.getElementById('audio-now-title');
            if (nt) nt.textContent = title;
            if (audioEl && url) {
              audioEl.src = url;
              audioEl.playbackRate = Number(speedSel?.value || 1);
              audioEl.play().catch(() => {});
            }
          });
        });
      });
    });
  };

  contentEl.querySelectorAll('.audio-sub-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      contentEl.querySelectorAll('.audio-sub-btn').forEach(x => x.classList.remove('active'));
      btn.classList.add('active');
      loadAudioTopics(btn.getAttribute('data-sub'));
    });
  });

  if (list[0]) loadAudioTopics(list[0].id);
}

// 3. Flashcards
async function renderFlashcards() {
  const sRes = await fetchFlashcardSubjects(40);
  if (sRes.authRequired && !getRealAccessToken()) {
    contentEl.innerHTML = emptyCard('Flashcards Require Mobile Login', 'Sign in with your mobile number to study NNL interactive revision flashcards.', true);
    bindAuthBtns();
    return;
  }
  const subjects = extractArray(sRes.data);
  if (!subjects.length) {
    contentEl.innerHTML = emptyCard('No Flashcard Subjects', 'No flashcard decks available for your plan yet.');
    return;
  }

  contentEl.innerHTML = `
    <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:8px;margin-bottom:10px;">
      ${subjects.map((s, i) => `<button type="button" class="filter-chip fc-sub-btn ${i === 0 ? 'active' : ''}" data-sub="${esc(s.id)}" style="font-size:12px;padding:5px 12px;white-space:nowrap;">${esc(s.title || s.name)}</button>`).join('')}
    </div>
    <div id="fc-deck-body"></div>
  `;

  const loadDecks = async (subId) => {
    const b = document.getElementById('fc-deck-body');
    if (!b) return;
    b.innerHTML = `<div style="padding:20px;text-align:center;"><div class="spinner" style="margin:0 auto;"></div></div>`;
    const listRes = await fetchFlashcardListing({ subject: subId });
    const cards = extractArray(listRes.data);
    if (!cards.length) {
      const topRes = await fetchFlashcardTopics(subId);
      const tops = extractArray(topRes.data);
      b.innerHTML = tops.length
        ? tops.map(t => `<div style="background:var(--bg-elevated);border:1px solid var(--border-subtle);border-radius:12px;padding:12px;margin-bottom:8px;"><strong style="color:var(--text-primary);font-size:13.5px;">${esc(t.title || t.name)}</strong></div>`).join('')
        : emptyCard('No Flashcards', 'No cards in this subject yet.');
      return;
    }
    b.innerHTML = cards.map(c => `
      <div class="fc-flip-card" data-flipped="0" style="background:var(--bg-elevated);border:1px solid var(--border-subtle);border-radius:16px;padding:16px;margin-bottom:10px;cursor:pointer;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span style="font-size:11px;font-weight:800;color:var(--accent);text-transform:uppercase;">Tap card to flip</span>
          <button type="button" class="fc-bm-btn" data-id="${esc(c.id)}" style="border:1px solid var(--border-subtle);background:var(--bg-subtle);color:var(--text-secondary);padding:3px 9px;border-radius:8px;font-size:11px;font-weight:700;cursor:pointer;">Save</button>
        </div>
        <div class="fc-front" style="font-size:14.5px;font-weight:700;color:var(--text-primary);line-height:1.45;">${esc(c.front || c.question || c.title)}</div>
        <div class="fc-back hide" style="font-size:14px;color:var(--success-ink);background:var(--success-bg);border:1px solid var(--success-border);border-radius:10px;padding:10px 12px;margin-top:8px;line-height:1.45;">${esc(c.back || c.answer || c.explanation || 'Review summary')}</div>
      </div>
    `).join('');

    b.querySelectorAll('.fc-flip-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.fc-bm-btn')) return;
        card.querySelector('.fc-back')?.classList.toggle('hide');
      });
    });
    b.querySelectorAll('.fc-bm-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const r = await toggleBookmarkItem('flashcard', btn.getAttribute('data-id'), true);
        btn.textContent = r.ok ? 'Saved ✓' : 'Save';
      });
    });
  };

  contentEl.querySelectorAll('.fc-sub-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      contentEl.querySelectorAll('.fc-sub-btn').forEach(x => x.classList.remove('active'));
      btn.classList.add('active');
      loadDecks(btn.getAttribute('data-sub'));
    });
  });

  if (subjects[0]) loadDecks(subjects[0].id);
}

// 4. Job Updates (with Timeline) & Current Affairs / Recent Updates
async function renderJobsAndUpdates() {
  const [jobsRes, updRes] = await Promise.all([fetchJobUpdates(), fetchRecentAndWhatsNew()]);
  const jobs = extractArray(jobsRes.data);
  const recent = extractArray(updRes.recentRes.data);
  const whatsNew = extractArray(updRes.whatsNewRes.data);

  contentEl.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:14px;">
      <div>
        <h3 style="margin:0 0 8px 2px;font-size:14.5px;font-weight:800;color:var(--text-primary);">Nursing Job Updates</h3>
        ${jobs.length ? jobs.map(j => {
          const timeline = Array.isArray(j.timeline_events || j.timelineEvents) ? (j.timeline_events || j.timelineEvents) : [];
          const apply = j.apply_link || j.applyLink || '';
          return `
            <div style="background:var(--bg-elevated);border:1px solid var(--border-subtle);border-radius:16px;padding:14px 16px;margin-bottom:10px;">
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
                <div>
                  <div style="font-size:15px;font-weight:800;color:var(--text-primary);">${esc(j.title || j.name || 'Recruitment Update')}</div>
                  <div style="font-size:12px;color:var(--text-muted);margin-top:3px;">
                    ${j.exam_date || j.examDate ? `Exam: ${esc(j.exam_date || j.examDate)}` : ''}
                    ${j.registration_end_date || j.registrationEndDate ? ` • Last Date: ${esc(j.registration_end_date || j.registrationEndDate)}` : ''}
                  </div>
                </div>
                ${apply ? `<a href="${esc(apply)}" target="_blank" rel="noopener" class="btn-note-view" style="text-decoration:none;height:30px;padding:0 12px;font-size:11.5px;flex-shrink:0;">Apply</a>` : ''}
              </div>
              ${timeline.length ? `
                <div style="margin-top:10px;padding-left:12px;border-left:2px solid var(--accent);display:flex;flex-direction:column;gap:5px;">
                  ${timeline.map(ev => `<div style="font-size:12px;color:var(--text-secondary);"><strong>${esc(ev.title || ev.step || ev.label || 'Milestone')}</strong>${ev.date ? ` — ${esc(ev.date)}` : ''}</div>`).join('')}
                </div>
              ` : ''}
            </div>
          `;
        }).join('') : emptyCard('No Job Updates Found', getRealAccessToken() ? 'No recruitment notifications right now.' : 'Sign in to sync live recruitment timelines.', !getRealAccessToken())}
      </div>
      <div>
        <h3 style="margin:0 0 8px 2px;font-size:14.5px;font-weight:800;color:var(--text-primary);">What’s New &amp; Recent Updates</h3>
        ${[...recent, ...whatsNew].length ? [...recent, ...whatsNew].map(u => `
          <div style="background:var(--bg-elevated);border:1px solid var(--border-subtle);border-radius:12px;padding:12px 14px;margin-bottom:7px;">
            <div style="font-size:13.5px;font-weight:700;color:var(--text-primary);">${esc(u.title || u.heading || u.name || 'Update')}</div>
            ${u.description || u.body ? `<div style="font-size:12.5px;color:var(--text-secondary);margin-top:3px;">${esc(u.description || u.body)}</div>` : ''}
          </div>
        `).join('') : emptyCard('Up to Date', 'Check back for recent announcements and current affairs.')}
      </div>
    </div>
  `;
  bindAuthBtns();
}

// 5. NORCET Exam Guides, Trend Analysis PDFs & Exam Stats
async function renderExamGuides() {
  const { examsRes, statsRes, trendTestsRes } = await fetchAllExamsBundle(40);
  const exams = extractArray(examsRes.data);
  const stats = statsRes.data?.data || statsRes.data || {};
  const trendTests = extractArray(trendTestsRes.data);

  contentEl.innerHTML = `
    <div style="display:flex;flex-direction:column;gap:12px;">
      ${(stats.total_tests || stats.total_videos || trendTests.length) ? `
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px;">
          <div class="doc-card" style="padding:12px;text-align:center;"><div style="font-size:11px;color:var(--text-muted);font-weight:700;">Exam Guides</div><div style="font-size:18px;font-weight:800;color:var(--accent);">${exams.length}</div></div>
          <div class="doc-card" style="padding:12px;text-align:center;"><div style="font-size:11px;color:var(--text-muted);font-weight:700;">Trending Tests</div><div style="font-size:18px;font-weight:800;color:var(--text-primary);">${trendTests.length}</div></div>
        </div>
      ` : ''}
      <div style="display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;" id="exams-chip-bar">
        ${exams.map((ex, i) => `<button type="button" class="filter-chip exam-guide-chip ${i === 0 ? 'active' : ''}" data-id="${esc(ex.id)}" style="font-size:12px;padding:5px 12px;white-space:nowrap;">${esc(ex.title || ex.name || `Exam #${ex.id}`)}</button>`).join('')}
      </div>
      <div id="exam-guides-body"></div>
    </div>
  `;

  const loadGuides = async (exId) => {
    const b = document.getElementById('exam-guides-body');
    if (!b) return;
    b.innerHTML = `<div style="padding:20px;text-align:center;"><div class="spinner" style="margin:0 auto;"></div></div>`;
    const { pdfsRes } = await fetchExamGuides(exId);
    const pdfs = extractArray(pdfsRes.data);
    b.innerHTML = pdfs.length ? pdfs.map(p => {
      const url = p.pdf_url || p.file || p.url || '';
      const title = p.title || p.name || 'Exam Guide / Trend Analysis PDF';
      return `
        <div style="background:var(--bg-elevated);border:1px solid var(--border-subtle);border-radius:14px;padding:12px 14px;margin-bottom:8px;display:flex;justify-content:space-between;align-items:center;gap:10px;">
          <span style="font-size:13.5px;font-weight:700;color:var(--text-primary);">${esc(title)}</span>
          ${url ? `<button type="button" class="btn-note-view btn-open-exam-pdf" data-title="${esc(title)}" data-url="${esc(url)}" style="height:30px;padding:0 12px;font-size:12px;">Open PDF</button>` : ''}
        </div>
      `;
    }).join('') : emptyCard('No PDFs Listed', 'No trend analysis or calendar PDFs attached to this exam yet.');
    b.querySelectorAll('.btn-open-exam-pdf').forEach(btn => {
      btn.addEventListener('click', () => openExplorePdf(btn.getAttribute('data-title'), btn.getAttribute('data-url')));
    });
  };

  contentEl.querySelectorAll('.exam-guide-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      contentEl.querySelectorAll('.exam-guide-chip').forEach(x => x.classList.remove('active'));
      btn.classList.add('active');
      loadGuides(btn.getAttribute('data-id'));
    });
  });

  if (exams[0]) loadGuides(exams[0].id);
  else {
    document.getElementById('exam-guides-body').innerHTML = emptyCard('Sign In for All Exams Guides', 'Connect with your mobile number to load NORCET Trend Analysis & Exam Calendar PDFs.', !getRealAccessToken());
    bindAuthBtns();
  }
}

// 6. Book QR Scanner
async function renderBookQrScanner() {
  const { qrRes } = await fetchBookQrAndCodes();
  const savedCodes = extractArray(qrRes.data);
  contentEl.innerHTML = `
    <div style="background:var(--bg-elevated);border:1px solid var(--border-subtle);border-radius:16px;padding:16px;margin-bottom:12px;">
      <h3 style="margin:0 0 6px;font-size:15px;font-weight:800;color:var(--text-primary);">Book QR Code Unlock</h3>
      <p style="margin:0 0 12px;font-size:12.5px;color:var(--text-secondary);">Scan the QR code printed inside your NNL book or enter its serial number below.</p>
      <div style="display:flex;gap:8px;margin-bottom:10px;">
        <input id="qr-serial-input" type="text" placeholder="Enter Book QR serial number..." style="flex:1;height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--bg-subtle);color:var(--text-primary);font-size:13px;font-weight:600;" />
        <button type="button" id="qr-submit-btn" class="btn-note-view" style="height:40px;padding:0 16px;font-size:13px;cursor:pointer;">Verify</button>
      </div>
      <div style="display:flex;gap:8px;align-items:center;">
        <button type="button" id="qr-cam-btn" style="height:36px;padding:0 14px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--bg-subtle);color:var(--text-primary);font-size:12.5px;font-weight:700;cursor:pointer;">Use Camera Scanner</button>
        <span id="qr-status-msg" style="font-size:12px;font-weight:600;color:var(--accent);"></span>
      </div>
      <video id="qr-video-preview" class="hide" playsinline style="width:100%;max-height:240px;border-radius:12px;margin-top:10px;background:#000;object-fit:cover;"></video>
    </div>
    ${savedCodes.length ? `
      <h3 style="margin:0 0 8px 2px;font-size:14px;font-weight:800;color:var(--text-primary);">Unlocked Book Codes (${savedCodes.length})</h3>
      ${savedCodes.map(c => `<div class="doc-card" style="padding:12px 14px;margin-bottom:7px;font-size:13px;font-weight:700;color:var(--text-primary);">${esc(c.book_title || c.title || c.serial_number || 'Unlocked Book')}</div>`).join('')}
    ` : ''}
  `;

  const statusEl = document.getElementById('qr-status-msg');
  const submitBtn = document.getElementById('qr-submit-btn');
  const serialInput = document.getElementById('qr-serial-input');
  const camBtn = document.getElementById('qr-cam-btn');
  const videoEl = document.getElementById('qr-video-preview');

  const verifyCode = async (val) => {
    if (!getRealAccessToken()) {
      window.__nnlPromptSignIn?.('Sign In Required', 'Log in with your mobile number to redeem book QR codes.');
      return;
    }
    if (!val) return;
    if (statusEl) statusEl.textContent = 'Verifying code...';
    const r = await scanBookQr(val);
    if (statusEl) {
      statusEl.textContent = r.ok ? 'Book unlocked successfully!' : (r.error || 'Invalid or already used QR code.');
    }
  };

  submitBtn?.addEventListener('click', () => verifyCode(serialInput?.value?.trim()));

  camBtn?.addEventListener('click', async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      if (statusEl) statusEl.textContent = 'Camera unavailable — enter the serial code manually.';
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoEl) {
        videoEl.srcObject = stream;
        videoEl.classList.remove('hide');
        await videoEl.play();
      }
      if ('BarcodeDetector' in window) {
        const detector = new window.BarcodeDetector({ formats: ['qr_code'] });
        const poll = async () => {
          if (!videoEl || videoEl.classList.contains('hide')) {
            stream.getTracks().forEach(t => t.stop());
            return;
          }
          try {
            const codes = await detector.detect(videoEl);
            if (codes.length && codes[0].rawValue) {
              const found = codes[0].rawValue;
              stream.getTracks().forEach(t => t.stop());
              videoEl.classList.add('hide');
              if (serialInput) serialInput.value = found;
              verifyCode(found);
              return;
            }
          } catch {}
          setTimeout(poll, 350);
        };
        poll();
      } else if (statusEl) {
        statusEl.textContent = 'Camera preview open — enter code shown below QR if auto-detect is unsupported.';
      }
    } catch {
      if (statusEl) statusEl.textContent = 'Camera permission denied — type serial number manually.';
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  tabsEl?.querySelectorAll('.explore-tab').forEach(btn => {
    btn.addEventListener('click', () => renderTab(btn.getAttribute('data-tab')));
  });
  document.getElementById('explore-pdf-close')?.addEventListener('click', () => {
    document.getElementById('explore-pdf-modal')?.classList.add('hide');
    const f = document.getElementById('explore-pdf-frame');
    if (f) f.src = '';
  });
  renderTab(activeTab);
});
