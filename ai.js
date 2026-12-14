/* whatami.kr — 해몽이 AI 연결 (모든 도구 페이지 공용)
 *
 * 페이지는 WhatamiAI.draft(티저, AI 호출 없음) / full / chat(템플릿) / unlock 을 부르고,
 * 결과가 ok가 아니면 원래 있던 템플릿 문장으로 그대로 보여줘요.
 * 서버: Supabase Edge Function 'ai'  (supabase/functions/ai/index.ts)
 *
 * 결제 스위치: PAYMENTS_LIVE
 *   false (지금) — 결제 연결 중. 무료 풀버전은 열지 않아요 (티저만). 지갑 잔액으로만 열어요.
 *   true         — 토스 결제가 열리면 바꿔요. 풀버전은 로그인한 사람의 복구름·조각에서
 *                  서버가 직접 차감하고, AI가 실패하면 서버가 돌려줘요.
 */
(function () {
  'use strict';

  var FN_URL = 'https://nejcuhgtyjttihqdszjv.supabase.co/functions/v1/ai';
  // 공개(anon) 키 — auth.js와 같은 값. 브라우저에 공개돼도 되는 키예요.
  var ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5lamN1aGd0eWp0dGlocWRzemp2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwMTk1MDAsImV4cCI6MjExMTU5NTUwMH0.8B70tSd4dpzIy66JhxMWC0r_UYF1TuOCxECGrsi4oYA';
  var PAYMENTS_LIVE = false;
  // 서버(index.ts)의 기다리는 시간보다 조금 길게: 무료 초안 60초, 풀버전 135초
  var TIMEOUT_FREE_MS = 60000;
  var TIMEOUT_FULL_MS = 135000;

  var offline = false;   // 서버에 아직 키가 없으면(not_configured) 이 페이지에선 다시 부르지 않아요
  var limitShown = false;

  function anonKey() {
    var W = window.Whatami;
    return (W && W.config && W.config.anonKey) || ANON_KEY;
  }
  function userToken() {
    var W = window.Whatami;
    if (W && W.getAccessToken) return W.getAccessToken().catch(function () { return null; });
    return savedSessionToken();
  }

  /* auth.js가 없는 페이지(소개글·편지·생일 등)에서도 로그인한 사람은 그 계정으로 AI를 쓰게 해요 (2026-12-06).
   * 다른 페이지에서 로그인해 둔 세션이 이 브라우저에 있을 때만 Supabase 라이브러리를 불러서
   * 토큰을 받아요(만료됐으면 라이브러리가 새로 받아요). 손님은 아무것도 불러오지 않아요. */
  var SESSION_KEY = 'sb-nejcuhgtyjttihqdszjv-auth-token';
  var SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2';
  var ownClient = null;
  function savedSessionToken() {
    var saved = null;
    try { saved = localStorage.getItem(SESSION_KEY); } catch (e) {}
    if (!saved) return Promise.resolve(null);
    if (!ownClient) {
      ownClient = new Promise(function (resolve) {
        function make() {
          try {
            resolve(window.supabase.createClient(FN_URL.split('/functions/')[0], anonKey(), {
              auth: { persistSession: true, autoRefreshToken: false, detectSessionInUrl: false }
            }));
          } catch (e) { resolve(null); }
        }
        if (window.supabase && window.supabase.createClient) { make(); return; }
        var s = document.createElement('script');
        s.src = SUPABASE_CDN; s.async = true;
        s.onload = function () { if (window.supabase && window.supabase.createClient) make(); else resolve(null); };
        s.onerror = function () { resolve(null); };
        document.head.appendChild(s);
      });
    }
    return ownClient.then(function (c) {
      if (!c) return null;
      return c.auth.getSession().then(function (res) {
        var se = res && res.data ? res.data.session : null;
        return se ? se.access_token : null;
      });
    }).catch(function () { return null; });
  }

  function post(body, bearer) {
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, body.mode === 'full' ? TIMEOUT_FULL_MS : TIMEOUT_FREE_MS);
    return fetch(FN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: anonKey(), Authorization: 'Bearer ' + bearer },
      body: JSON.stringify(body),
      signal: ctl ? ctl.signal : undefined
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) {
        clearTimeout(timer);
        if (j && typeof j.ok === 'boolean') { j.status = r.status; return j; }
        return { ok: false, error: r.status === 401 ? 'auth' : 'upstream', status: r.status };
      });
    }).catch(function () {
      clearTimeout(timer);
      return { ok: false, error: 'network' };
    });
  }

  function call(body) {
    if (offline) return Promise.resolve({ ok: false, error: 'not_configured' });
    return userToken().then(function (tok) {
      return post(body, tok || anonKey()).then(function (res) {
        // 로그인 토큰이 막 만료된 경우: 무료 요청이면 공개 키로 한 번 더
        if (!res.ok && res.error === 'auth' && tok && body.pay !== 'wallet') return post(body, anonKey());
        return res;
      });
    }).then(function (res) {
      if (res.error === 'not_configured') offline = true;
      if (res.error === 'limit' && !limitShown) {
        limitShown = true;
        notice(res.scope === 'global'
          ? '지금 찾는 사람이 많아서 오늘은 미리 준비한 문장으로 보여드릴게요.'
          : '오늘 AI 무료 횟수를 다 썼어요. 지금은 미리 준비한 문장으로 보여드려요. 내일 다시 채워져요!');
      }
      return res;
    });
  }

  /* 페이지에 있는 toast()를 빌려 써요 (없으면 조용히) */
  function notice(msg) {
    try { if (typeof window.toast === 'function') window.toast(msg); } catch (e) {}
  }

  /* ---------- 공개 함수 ---------- */

  // 무료 초안 삭제 (2026-12-14): AI를 부르지 않아요. 페이지는 템플릿 앞부분만 티저로 보여주고,
  // 다 보기는 유료 풀버전(unlock)으로만 열어요. fields/keys는 호환용으로 받기만 해요.
  function draft(tool, fields, keys) {
    return Promise.resolve({ ok: false, error: 'teaser_only', teaser: true });
  }
  // 풀버전 (pay: 'orb' = 무료 이용권/체험, 'wallet' = 지갑 차감)
  function full(tool, fields, keys, pay) {
    // 공짜 풀버전 차단 (2026-12-14): 지갑 차감(wallet)이 아니면 AI를 부르지 않아요.
    if (pay !== 'wallet') return Promise.resolve({ ok: false, error: 'teaser_only', teaser: true });
    return call({ tool: tool, mode: 'full', fields: fields, keys: keys, pay: 'wallet' });
  }
  // 해몽이 상담. history: [{ role: 'user'|'assistant', text }]
  function chat(text, history) {
    // 무료 상담도 AI 호출 없이 페이지 템플릿 답장으로 (2026-12-14 비용 차단)
    return Promise.resolve({ ok: false, error: 'teaser_only', teaser: true });
  }

  /* 잠금 풀기 — 결과: { ok: true, data | null } 또는 { ok: false, error }
   *   data가 있으면 AI가 쓴 풀버전, null이면 페이지의 템플릿 풀버전으로 열어요.
   *   o = { tool, fields, keys, via: 'orb'|'confirm', price: { currency, amount }, reason } */
  function unlock(o) {
    var useWallet = o.via === 'confirm';
    if (!useWallet) return Promise.resolve({ ok: false, error: 'teaser_only', teaser: true });
    return full(o.tool, o.fields, o.keys, useWallet ? 'wallet' : 'orb').then(function (res) {
      if (res.ok) return { ok: true, data: res.data };
      if (res.error === 'insufficient' || res.error === 'login') return { ok: false, error: res.error };
      // 연결이 끊긴 경우: 서버가 이미 값을 받았을 수 있어서 다시 받지 않고 템플릿 풀버전으로 열어요
      if (res.error === 'network') return { ok: true, data: null };
      // AI는 못 썼고 돈도 안 나갔어요 → 지갑에서 내고 템플릿 풀버전으로 열어요
      var W = window.Whatami;
      if (!W || !W.spend || !o.price) return { ok: false, error: 'wallet' };
      return W.spend(o.price.currency, o.price.amount, o.reason || o.tool).then(function (sp) {
        if (sp && sp.ok) return { ok: true, data: null };
        return { ok: false, error: (sp && sp.reason) || 'wallet' };
      });
    });
  }

  /* A/S 받기 — 열린 풀버전이 마음에 안 들 때 한 번 더, 더 길게 (2026-12-06)
   *   이미 값을 낸 풀버전을 다시 쓰는 거라 지갑에서 다시 빼지 않고, 하루 무료 AI 횟수로 써요.
   *   o = { tool, fields(마음에 안 든 풀버전 칸 포함), keys }
   *   결과: { ok: true, data | null } — null이면 페이지의 템플릿 A/S 버전으로 보여줘요. */
  function redo(o) {
    // A/S 공짜 AI 차단 (2026-12-14): 템플릿 A/S 버전으로만 보여줘요.
    return Promise.resolve({ ok: true, data: null });
  }

  /* 템플릿 톤 카드 배열에 AI 초안을 덮어써요. 바뀐 개수를 돌려줘요.
   * tones: [{ key, why, text, ... }]  drafts: [{ key, why, text }] */
  function mergeDrafts(tones, drafts) {
    var n = 0;
    (drafts || []).forEach(function (d) {
      for (var i = 0; i < tones.length; i++) {
        if (tones[i].key === d.key && d.text) {
          tones[i].text = d.text;
          if (d.why) tones[i].why = d.why;
          tones[i].ai = true;
          if ('rxWhy' in tones[i]) tones[i].rxWhy = '';
          n++;
          break;
        }
      }
    });
    return n;
  }

  /* '쓰는 중' 표시: el 안에 넣고, 끄는 함수를 돌려줘요 */
  var CSS_DONE = false;
  function injectCss() {
    if (CSS_DONE) return;
    CSS_DONE = true;
    var s = document.createElement('style');
    s.textContent =
      '.ai-writing{display:flex;align-items:center;gap:10px;padding:16px 18px;margin:10px 0;border-radius:16px;' +
      'background:#fff;border:1.5px dashed #FFB3C4;color:#7A5A66;font-weight:700;font-size:14px}' +
      '.ai-writing .ai-dots{display:inline-flex;gap:4px}' +
      '.ai-writing .ai-dots i{width:7px;height:7px;border-radius:50%;background:#FF5A7E;opacity:.3;animation:aiDot 1.2s infinite}' +
      '.ai-writing .ai-dots i:nth-child(2){animation-delay:.2s}.ai-writing .ai-dots i:nth-child(3){animation-delay:.4s}' +
      '@keyframes aiDot{0%,80%,100%{opacity:.25;transform:translateY(0)}40%{opacity:1;transform:translateY(-3px)}}' +
      '.ai-badge{display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:800;' +
      'background:#F1EAFF;color:#6B4FD8;vertical-align:middle}' +
      '@media (prefers-reduced-motion:reduce){.ai-writing .ai-dots i{animation:none;opacity:.7}}';
    document.head.appendChild(s);
  }
  function writing(el, msg) {
    if (!el) return function () {};
    injectCss();
    var box = document.createElement('div');
    box.className = 'ai-writing';
    box.setAttribute('role', 'status');
    box.innerHTML = '<span class="ai-dots" aria-hidden="true"><i></i><i></i><i></i></span><span></span>';
    box.lastChild.textContent = msg || '해몽이가 쓰는 중이에요… 10초쯤 걸려요';
    el.appendChild(box);
    return function () { if (box.parentNode) box.parentNode.removeChild(box); };
  }
  // AI가 쓴 결과 옆에 붙이는 작은 표시 (생성형 AI 결과물 표시)
  function badge() {
    injectCss();
    return '<span class="ai-badge" title="생성형 AI가 쓴 문장이에요">✨ AI 작성</span>';
  }
  // 버튼 잠깐 막기
  function busy(btn, on, label) {
    if (!btn) return;
    if (on) {
      btn.dataset.aiLabel = btn.textContent;
      btn.disabled = true;
      btn.textContent = label || '해몽이가 쓰는 중…';
    } else {
      btn.disabled = false;
      if (btn.dataset.aiLabel) btn.textContent = btn.dataset.aiLabel;
    }
  }

  /* 생년월일 글자 → 만세력 사주 한 줄 (saju.js가 있을 때만). 예) '1995-03-14' */
  function sajuOf(birth) {
    var S = window.Saju;
    if (!S || !S.compute) return '';
    var s = String(birth || '').replace(/[^0-9]/g, '');
    if (s.length !== 8) return '';
    var r = S.compute({ y: +s.slice(0, 4), m: +s.slice(4, 6), d: +s.slice(6, 8) });
    return r && !r.error ? S.summary(r) : '';
  }
  /* 오늘의 일진 한 줄 */
  function todayLine() {
    var S = window.Saju;
    if (!S || !S.todayPillar) return '';
    var p = S.todayPillar(new Date());
    return p ? '오늘 일진 ' + p.ko + '(' + p.hanja + ') — ' + p.stemEl + '의 날' : '';
  }

  window.WhatamiAI = {
    draft: draft, full: full, chat: chat, unlock: unlock, redo: redo,
    mergeDrafts: mergeDrafts, writing: writing, badge: badge, busy: busy,
    sajuOf: sajuOf, todayLine: todayLine,
    paymentsLive: PAYMENTS_LIVE,
    isOffline: function () { return offline; }
  };
})();
