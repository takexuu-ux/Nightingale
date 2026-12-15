// Modular NNL 1.172 Test Modes: Daily Quiz, Daily Round, Daily Poll, Super Tests, and Create Custom Test
import {
  fetchDailyQuizBundle,
  fetchDailyRoundBundle,
  fetchDailyPoll,
  voteDailyPoll,
  fetchSuperTestsBundle,
  fetchPracticeQuestionCounts,
  createCustomTest,
  fetchMyCustomTests,
  deleteMyCustomTest,
  resolveActivePlanId,
  extractArray
} from '../services/nnl172Service.js';
import { getRealAccessToken } from '../utils/authSession.js';
import { QBANK_SUBJECTS, PRACTICE_TEST_SERIES } from '../data/allTestsCatalog.js';

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getCuratedQuickDrills(kind = 'daily', limit = 6) {
  const pool = [];
  if (kind === 'super') {
    PRACTICE_TEST_SERIES.slice(0, 4).forEach(s => {
      (s.tests || []).slice(0, 2).forEach(t => pool.push({ ...t, category_title: s.title }));
    });
  } else {
    QBANK_SUBJECTS.slice(0, 6).forEach(s => {
      const t = s.tests?.[0];
      if (t) pool.push({ ...t, category_title: s.title });
    });
  }
  return pool.slice(0, limit);
}

function renderAuthNoticeCard(title, desc, showDrillsKind = '') {
  const drills = showDrillsKind ? getCuratedQuickDrills(showDrillsKind) : [];
  return `
    <div class="notes-empty-state" style="grid-column:1/-1;padding:18px 16px;text-align:left;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div style="flex:1;min-width:190px;">
          <h3 class="notes-empty-title" style="margin:0 0 4px;">${esc(title)}</h3>
          <p class="notes-empty-desc" style="margin:0;">${esc(desc)}</p>
        </div>
        <button type="button" class="btn-note-view nnl172-signin-trigger" style="display:inline-flex;cursor:pointer;flex-shrink:0;">Sign In with Mobile</button>
      </div>
    </div>
    ${drills.length ? `
      <div style="grid-column:1/-1;margin-top:6px;">
        <div style="font-size:12px;font-weight:800;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.04em;margin:0 0 8px 2px;">Ready-to-Practice Clinical Drills</div>
        <div style="display:flex;flex-direction:column;gap:8px;">${renderTestRowsHtml(drills)}</div>
      </div>
    ` : ''}
  `;
}

function bindAuthTriggers(container) {
  container.querySelectorAll('.nnl172-signin-trigger').forEach(btn => {
    btn.addEventListener('click', () => {
      if (typeof window.__nnlPromptSignIn === 'function') {
        window.__nnlPromptSignIn('Mobile Login Required', 'Log in with your mobile number to sync live quizzes, streaks & custom tests.');
      } else {
        window.location.href = '/index.html?login=1';
      }
    });
  });
}

function bindStartTestButtons(container, onLaunch) {
  container.querySelectorAll('.btn-launch-172-test').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-id');
      const title = decodeURIComponent(btn.getAttribute('data-title') || 'Assessment');
      const duration = Number(btn.getAttribute('data-duration') || 1800);
      const isBatchTest = btn.getAttribute('data-batch') === '1';
      if (id && typeof onLaunch === 'function') {
        onLaunch({ id, title, duration, isBatchTest, mode: 'practice' });
      }
    });
  });
}

function renderTestRowsHtml(items, emptyMsg = 'No tests available right now.') {
  if (!items.length) {
    return `<div class="notes-empty-state" style="grid-column:1/-1;padding:22px;"><p class="notes-empty-desc">${esc(emptyMsg)}</p></div>`;
  }
  return items.map((t, i) => {
    const id = t.id || t.quiz_test_id || t.test_id || '';
    const title = t.test_display_name || t.title || t.name || `Test #${i + 1}`;
    const qCount = t.total_question || t.total_questions || t.question_count || 20;
    const durMin = Math.max(5, Math.round((t.duration || (qCount * 60)) / 60));
    const cat = t.category_title || t.subject_name || t.level_str || (t.is_live ? 'Live' : 'Practice');
    const done = Boolean(t.is_attempted || t.last_score !== undefined && t.last_score !== null);
    return `
      <div class="doc-card" style="padding:14px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px;">
        <div style="min-width:0;flex:1;">
          <div style="font-size:11px;font-weight:700;color:var(--accent);margin-bottom:3px;">${esc(cat)}${done ? ' • Attempted' : ''}</div>
          <div style="font-size:14.5px;font-weight:700;color:var(--text-primary);line-height:1.35;">${esc(title)}</div>
          <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">${qCount} Questions • ${durMin} mins</div>
        </div>
        <button type="button" class="btn-note-view btn-launch-172-test" data-id="${esc(id)}" data-title="${encodeURIComponent(title)}" data-duration="${durMin * 60}" data-batch="0" style="flex-shrink:0;cursor:pointer;">
          ${done ? 'Retake' : 'Start'}
        </button>
      </div>
    `;
  }).join('');
}

function renderPollCardHtml(pollJson) {
  const p = pollJson?.data || pollJson;
  if (!p || (!p.question && !p.title && !Array.isArray(p.options))) return '';
  const pollId = p.id;
  const totalVotes = Number(p.total_votes || p.totalVotes || 0);
  const myOption = p.my_option_id ?? p.myOptionId ?? null;
  const results = Array.isArray(p.results) ? p.results : [];
  const opts = Array.isArray(p.options) ? p.options : [];
  return `
    <div id="nnl-daily-poll-card" style="grid-column:1/-1;background:var(--bg-elevated);border:1px solid var(--border-subtle);border-radius:16px;padding:15px 16px;margin-bottom:6px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
        <span style="font-size:11px;font-weight:800;letter-spacing:0.05em;text-transform:uppercase;color:var(--accent);">Daily Community Poll</span>
        <span style="font-size:11px;font-weight:600;color:var(--text-muted);">${totalVotes} votes</span>
      </div>
      <div style="font-size:14.5px;font-weight:700;color:var(--text-primary);margin-bottom:10px;line-height:1.4;">${esc(p.question || p.title || '')}</div>
      <div style="display:flex;flex-direction:column;gap:7px;">
        ${opts.map((opt) => {
          const oid = opt.id ?? opt.option_id;
          const rMatch = results.find(r => (r.option_id ?? r.optionId) === oid);
          const cnt = Number(rMatch?.count ?? rMatch?.votes ?? opt.votes ?? 0);
          const pct = totalVotes > 0 ? Math.round((cnt / totalVotes) * 100) : 0;
          const selected = myOption != null && String(myOption) === String(oid);
          return `
            <button type="button" class="btn-daily-poll-opt" data-poll-id="${esc(pollId)}" data-opt-id="${esc(oid)}" style="position:relative;overflow:hidden;width:100%;text-align:left;padding:9px 12px;border-radius:10px;border:1px solid ${selected ? 'var(--accent)' : 'var(--border-subtle)'};background:var(--bg-subtle);color:var(--text-primary);font-size:13px;font-weight:600;cursor:pointer;display:flex;justify-content:space-between;align-items:center;">
              <span style="position:absolute;inset:0;width:${(p.has_voted || myOption != null) ? pct : 0}%;background:var(--accent-soft);transition:width 0.3s ease;"></span>
              <span style="position:relative;z-index:1;">${esc(opt.text || opt.option_text || opt.title || opt.label)}</span>
              ${(p.has_voted || myOption != null) ? `<span style="position:relative;z-index:1;font-size:12px;font-weight:800;color:var(--accent);">${pct}%</span>` : ''}
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

export async function render172TestsSection(section, gridEl, { planId, onLaunchTest } = {}) {
  if (!gridEl) return;
  const resolvedPlan = planId || await resolveActivePlanId();
  gridEl.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:28px;"><div class="spinner" style="margin:0 auto 10px;"></div><p style="font-size:13px;color:var(--text-muted);">Loading live NNL content...</p></div>`;

  if (section === 'daily_quiz') {
    const [{ todayRes, statsRes, subjectsRes, testsRes, streakRes }, pollRes] = await Promise.all([
      fetchDailyQuizBundle(resolvedPlan),
      fetchDailyPoll()
    ]);
    if (todayRes.authRequired || !getRealAccessToken()) {
      gridEl.innerHTML = (pollRes.ok ? renderPollCardHtml(pollRes.data) : '') + renderAuthNoticeCard('Daily Quiz Needs Mobile Login', 'Sign in with your mobile number to sync today’s official quiz & streak, or start a quick drill below.', 'daily');
      bindAuthTriggers(gridEl);
      bindStartTestButtons(gridEl, onLaunchTest);
      return;
    }
    const stats = statsRes.data?.data || statsRes.data || {};
    const streak = streakRes.data?.data || streakRes.data || {};
    const curStreak = streak.current_streak ?? streak.streak ?? 0;
    const todayTests = extractArray(todayRes.data);
    const listTests = extractArray(testsRes.data);
    const merged = [...todayTests, ...listTests.filter(x => !todayTests.some(t => t.id === x.id))];

    gridEl.innerHTML = `
      ${pollRes.ok ? renderPollCardHtml(pollRes.data) : ''}
      <div style="grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-bottom:4px;">
        <div class="doc-card" style="padding:12px 14px;text-align:center;">
          <div style="font-size:11px;color:var(--text-muted);font-weight:700;">Streak</div>
          <div style="font-size:20px;font-weight:800;color:var(--accent);margin-top:2px;">${curStreak} days</div>
        </div>
        <div class="doc-card" style="padding:12px 14px;text-align:center;">
          <div style="font-size:11px;color:var(--text-muted);font-weight:700;">Total Quizzes</div>
          <div style="font-size:20px;font-weight:800;color:var(--text-primary);margin-top:2px;">${stats.total_quiz || merged.length}</div>
        </div>
        <div class="doc-card" style="padding:12px 14px;text-align:center;">
          <div style="font-size:11px;color:var(--text-muted);font-weight:700;">Questions</div>
          <div style="font-size:20px;font-weight:800;color:var(--text-primary);margin-top:2px;">${stats.total_questions || '--'}</div>
        </div>
      </div>
      <div style="grid-column:1/-1;display:flex;flex-direction:column;gap:10px;">
        ${renderTestRowsHtml(merged, 'No daily quiz posted for today yet.')}
      </div>
    `;
    bindStartTestButtons(gridEl, onLaunchTest);
    gridEl.querySelectorAll('.btn-daily-poll-opt').forEach(btn => {
      btn.addEventListener('click', async () => {
        if (!getRealAccessToken()) {
          window.__nnlPromptSignIn?.('Sign In to Vote', 'Log in with your mobile number to vote on the daily poll.');
          return;
        }
        const pid = btn.getAttribute('data-poll-id');
        const oid = btn.getAttribute('data-opt-id');
        btn.disabled = true;
        await voteDailyPoll(pid, oid);
        render172TestsSection('daily_quiz', gridEl, { planId, onLaunchTest });
      });
    });
    return;
  }

  if (section === 'daily_round') {
    const { statsRes, subjectsRes, testsRes, streakRes } = await fetchDailyRoundBundle(resolvedPlan);
    if ((statsRes.authRequired || testsRes.authRequired) && !getRealAccessToken()) {
      gridEl.innerHTML = renderAuthNoticeCard('Daily Round Needs Mobile Login', 'Sign in with your mobile number to sync Daily Round streaks, or practice a drill below.', 'daily');
      bindAuthTriggers(gridEl);
      bindStartTestButtons(gridEl, onLaunchTest);
      return;
    }
    const stats = statsRes.data?.data || statsRes.data || {};
    const streak = streakRes.data?.data || streakRes.data || {};
    const tests = extractArray(testsRes.data);
    const subjects = extractArray(subjectsRes.data);
    gridEl.innerHTML = `
      <div style="grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-bottom:4px;">
        <div class="doc-card" style="padding:12px 14px;text-align:center;">
          <div style="font-size:11px;color:var(--text-muted);font-weight:700;">Round Streak</div>
          <div style="font-size:20px;font-weight:800;color:var(--accent);margin-top:2px;">${streak.current_streak ?? streak.streak ?? 0}</div>
        </div>
        <div class="doc-card" style="padding:12px 14px;text-align:center;">
          <div style="font-size:11px;color:var(--text-muted);font-weight:700;">Total Drills</div>
          <div style="font-size:20px;font-weight:800;color:var(--text-primary);margin-top:2px;">${stats.total_daily_round || tests.length}</div>
        </div>
      </div>
      ${subjects.length ? `<div style="grid-column:1/-1;display:flex;gap:6px;overflow-x:auto;padding-bottom:4px;">${subjects.map(s => `<span class="filter-chip" style="font-size:11.5px;padding:4px 10px;white-space:nowrap;">${esc(s.subject_name || s.title || s.name)}</span>`).join('')}</div>` : ''}
      <div style="grid-column:1/-1;display:flex;flex-direction:column;gap:10px;">
        ${renderTestRowsHtml(tests, 'No Daily Round tests available for this batch.')}
      </div>
    `;
    bindStartTestButtons(gridEl, onLaunchTest);
    return;
  }

  if (section === 'super_tests') {
    const { super36Res, norcetRes, nationalRes, pypGrandRes, subAssRes } = await fetchSuperTestsBundle(resolvedPlan);
    const allGroups = [
      { label: 'Super 36 / Super 50 High-Yield', items: extractArray(super36Res.data) },
      { label: 'NORCET Pariksha', items: extractArray(norcetRes.data) },
      { label: 'National NORCET Grand Tests', items: extractArray(nationalRes.data) },
      { label: 'PYP Grand Papers', items: extractArray(pypGrandRes.data) },
      { label: 'Subject Assessments', items: extractArray(subAssRes.data) }
    ];
    const hasAny = allGroups.some(g => g.items.length > 0);
    if (!hasAny) {
      gridEl.innerHTML = renderAuthNoticeCard('Super Tests Sync', getRealAccessToken() ? 'No Super 36/50 tests matched right now — try a curated mock test below.' : 'Sign in with your mobile number to view Super 36/50 & NORCET Pariksha, or try a curated mock test below.', 'super');
      bindAuthTriggers(gridEl);
      bindStartTestButtons(gridEl, onLaunchTest);
      return;
    }
    gridEl.innerHTML = allGroups.filter(g => g.items.length > 0).map(g => `
      <div style="grid-column:1/-1;margin-top:6px;">
        <h3 style="font-size:14px;font-weight:800;color:var(--text-primary);margin:0 0 8px 2px;">${esc(g.label)}</h3>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${renderTestRowsHtml(g.items)}
        </div>
      </div>
    `).join('') || `<div class="notes-empty-state" style="grid-column:1/-1;"><p class="notes-empty-desc">No Super Tests returned for your active plan.</p></div>`;
    bindStartTestButtons(gridEl, onLaunchTest);
    return;
  }

  if (section === 'create_test') {
    const myRes = await fetchMyCustomTests();
    const myTests = extractArray(myRes.data);
    gridEl.innerHTML = `
      <div style="grid-column:1/-1;background:var(--bg-elevated);border:1px solid var(--border-subtle);border-radius:16px;padding:16px;">
        <h3 style="margin:0 0 10px;font-size:15px;font-weight:800;color:var(--text-primary);">Create Custom Practice Test</h3>
        <div style="display:grid;gap:10px;">
          <input id="ct-test-name" type="text" placeholder="Test name (e.g. Evening Revision Drill)" style="width:100%;height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--bg-subtle);color:var(--text-primary);font-size:13px;font-weight:600;" />
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
            <select id="ct-subject-sel" style="height:40px;padding:0 10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--bg-subtle);color:var(--text-primary);font-size:12.5px;font-weight:600;">
              ${QBANK_SUBJECTS.map(s => `<option value="${esc(s.subjectId || s.id)}">${esc(s.title)}</option>`).join('')}
            </select>
            <select id="ct-count-sel" style="height:40px;padding:0 10px;border-radius:10px;border:1px solid var(--border-subtle);background:var(--bg-subtle);color:var(--text-primary);font-size:12.5px;font-weight:600;">
              <option value="10">10 Questions</option>
              <option value="20" selected>20 Questions</option>
              <option value="30">30 Questions</option>
              <option value="50">50 Questions</option>
            </select>
          </div>
          <div style="display:flex;gap:14px;flex-wrap:wrap;font-size:12.5px;font-weight:600;color:var(--text-secondary);">
            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="ct-inc-incorrect" checked style="accent-color:var(--accent);" /> Include Incorrect</label>
            <label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;"><input type="checkbox" id="ct-inc-skipped" checked style="accent-color:var(--accent);" /> Include Skipped</label>
          </div>
          <div id="ct-feedback-msg" style="font-size:12px;font-weight:600;color:var(--accent);display:none;"></div>
          <button type="button" id="ct-create-btn" class="btn btn-primary" style="height:40px;border-radius:11px;font-size:13px;font-weight:700;cursor:pointer;">Create &amp; Start Test</button>
        </div>
      </div>
      <div style="grid-column:1/-1;margin-top:8px;">
        <h3 style="margin:0 0 8px 2px;font-size:14px;font-weight:800;color:var(--text-primary);">My Custom Tests (${myTests.length})</h3>
        <div style="display:flex;flex-direction:column;gap:8px;">
          ${myTests.length ? myTests.map((t) => {
            const id = t.id || t.test_id;
            const title = t.test_name || t.title || 'Custom Practice Test';
            const qc = t.total_question || t.total_questions || 20;
            return `
              <div class="doc-card" style="padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;">
                <div style="min-width:0;flex:1;">
                  <div style="font-size:14px;font-weight:700;color:var(--text-primary);">${esc(title)}</div>
                  <div style="font-size:12px;color:var(--text-muted);">${qc} Questions</div>
                </div>
                <div style="display:flex;gap:6px;">
                  <button type="button" class="btn-note-view btn-launch-172-test" data-id="${esc(id)}" data-title="${encodeURIComponent(title)}" data-duration="${qc * 60}" data-batch="0">Start</button>
                  <button type="button" class="btn-del-custom-test" data-id="${esc(id)}" style="height:34px;padding:0 10px;border-radius:9px;border:1px solid var(--danger-border);background:var(--danger-bg);color:var(--danger-ink);font-size:12px;font-weight:700;cursor:pointer;">Delete</button>
                </div>
              </div>
            `;
          }).join('') : `<div class="notes-empty-state" style="padding:18px;"><p class="notes-empty-desc">${getRealAccessToken() ? 'Create your first custom test above.' : 'Sign in with your mobile number to create and sync custom tests.'}</p></div>`}
        </div>
      </div>
    `;
    bindStartTestButtons(gridEl, onLaunchTest);
    gridEl.querySelectorAll('.btn-del-custom-test').forEach(btn => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-id');
        if (!id) return;
        btn.disabled = true;
        await deleteMyCustomTest(id);
        render172TestsSection('create_test', gridEl, { planId, onLaunchTest });
      });
    });

    const createBtn = document.getElementById('ct-create-btn');
    const fbMsg = document.getElementById('ct-feedback-msg');
    createBtn?.addEventListener('click', async () => {
      if (!getRealAccessToken()) {
        window.__nnlPromptSignIn?.('Sign In Required', 'Log in with your mobile number to create custom tests.');
        return;
      }
      const subId = Number(document.getElementById('ct-subject-sel')?.value || 0);
      const qCount = Number(document.getElementById('ct-count-sel')?.value || 20);
      const tName = document.getElementById('ct-test-name')?.value?.trim() || 'Custom Practice Test';
      const incIncorrect = Boolean(document.getElementById('ct-inc-incorrect')?.checked);
      const incSkipped = Boolean(document.getElementById('ct-inc-skipped')?.checked);

      createBtn.disabled = true;
      createBtn.textContent = 'Generating...';
      if (fbMsg) { fbMsg.style.display = 'none'; }

      const subPayload = subId ? [subId] : [];
      await fetchPracticeQuestionCounts({ subjects: subPayload, topics: [], sub_topics: [] }).catch(() => {});
      let res = await createCustomTest({
        test_name: tName,
        subjects: subPayload,
        topics: [],
        sub_topics: [],
        tags: [],
        total_question: qCount
      }, false);
      if (!res.ok) {
        res = await createCustomTest({
          subjects: subPayload,
          topics: [],
          sub_topics: [],
          include_incorrect: incIncorrect,
          include_skipped: incSkipped
        }, true);
      }

      createBtn.disabled = false;
      createBtn.textContent = 'Create & Start Test';
      if (res.ok) {
        const created = res.data?.data || res.data || {};
        const newId = created.id || created.test_id;
        if (newId && typeof onLaunchTest === 'function') {
          onLaunchTest({ id: newId, title: tName, duration: qCount * 60, isBatchTest: false, mode: 'practice' });
        } else {
          render172TestsSection('create_test', gridEl, { planId, onLaunchTest });
        }
      } else if (fbMsg) {
        fbMsg.style.display = 'block';
        fbMsg.textContent = res.error || 'Could not generate test from this filter yet.';
      }
    });
  }
}
