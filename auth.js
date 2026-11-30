/* whatami.kr 회원 인증 모듈 (Supabase Auth)
 *
 * 로딩 방법 (모든 페이지 공통):
 *   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
 *   <script src="auth.js"></script>
 * 헤더에 <div id="auth-area"></div> 를 두면 로그인 UI가 자동으로 그려집니다.
 * 게스트에게는 아무것도 강제하지 않습니다. Supabase CDN이 막혀도 페이지는 그대로 동작합니다.
 *
 * 사용하는 키는 Supabase anon(public) 키뿐입니다. service_role 키나
 * OAuth Client Secret은 이 파일은 물론 사이트 어디에도 쓰지 않습니다.
 */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://nejcuhgtyjttihqdszjv.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5lamN1aGd0eWp0dGlocWRzemp2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwMTk1MDAsImV4cCI6MjExMTU5NTUwMH0.8B70tSd4dpzIy66JhxMWC0r_UYF1TuOCxECGrsi4oYA';

  /* 가입 보너스 (복구름 단위). 1복구름 = 990원.
   * SIGNUP_BONUS_CLOUDS: 신규 가입자에게 주는 보너스.
   * REFERRER_BONUS_CLOUDS: 추천인에게 주는 보너스.
   * "신규 1 + 추천인 1" 분배는 사용자에게 제안만 된 상태로, 아직 확정되지 않음
   * (UNCONFIRMED split). 확정되면 이 상수만 바꾸면 됩니다. 실제 지급은
   * 서버 쪽 grant_signup_bonus() RPC가 수행하고, 여기는 표시용 상수입니다. */
  var SIGNUP_BONUS_CLOUDS = 1;    // UNCONFIRMED split
  var REFERRER_BONUS_CLOUDS = 1;  // UNCONFIRMED split

  var REF_STORAGE_KEY = 'whatami_ref';          // localStorage: 가입 완료까지 유지
  var BONUS_FLAG_PREFIX = 'whatami_bonus_done_'; // sessionStorage: 세션당 1회 가드
  var MOUNT_ID = 'auth-area';

  var client = null;
  var currentUser = null;
  var currentBalance = null; // null = 아직 모름 / 조회 실패
  var recordedThisLoad = {}; // recordTest 중복 방지 (페이지 로드당 slug+key 1회)
  var readyResolve = null;
  var readyPromise = new Promise(function (resolve) { readyResolve = resolve; });

  /* ---------- 작은 유틸 ---------- */

  function $(id) { return document.getElementById(id); }

  function safeGet(key, store) {
    try { return store.getItem(key); } catch (e) { return null; }
  }
  function safeSet(key, value, store) {
    try { store.setItem(key, value); } catch (e) {}
  }
  function safeRemove(key, store) {
    try { store.removeItem(key); } catch (e) {}
  }

  function referralCode(userId) {
    if (!userId) return '';
    return String(userId).replace(/-/g, '').slice(0, 8).toLowerCase();
  }

  function nicknameOf(user) {
    if (!user) return '';
    var m = user.user_metadata || {};
    var name = m.name || m.full_name || m.nickname || m.preferred_username || '';
    if (name) return String(name);
    if (user.email) return String(user.email).split('@')[0];
    return '해몽이 친구';
  }

  function avatarOf(user) {
    if (!user) return '';
    var m = user.user_metadata || {};
    return m.avatar_url || m.picture || '';
  }

  function providerOf(user) {
    if (!user) return '';
    var a = user.app_metadata || {};
    return a.provider || '';
  }

  function redirectUrl() {
    // 로그인한 페이지로 돌아오기: OAuth 후 원래 페이지로 복귀.
    // (이전에는 /index.html 고정 — 답장 도구에서 로그인하면 홈으로 튕김)
    if (typeof location !== 'undefined' && /^https?:$/.test(location.protocol) && location.origin) {
      return location.origin + location.pathname + location.search;
    }
    return 'https://whatami.kr/index.html';
  }

  /* ---------- ?ref= 캡처 ---------- */

  function captureRefCode() {
    try {
      var q = new URLSearchParams(location.search);
      var ref = q.get('ref');
      if (ref && /^[0-9a-f]{8}$/i.test(ref)) {
        safeSet(REF_STORAGE_KEY, ref.toLowerCase(), localStorage);
      }
      // URL은 깔끔하게: ref 파라미터만 제거 (?r= 딥링크 등 다른 파라미터는 유지)
      if (ref) {
        q.delete('ref');
        var qs = q.toString();
        var next = location.pathname + (qs ? '?' + qs : '') + location.hash;
        history.replaceState(null, '', next);
      }
    } catch (e) {}
  }

  /* ---------- 스타일 (페이지 CSS를 건드리지 않고 여기서 주입) ---------- */

  function injectCss() {
    if ($('whatami-auth-css')) return;
    var css = [
      '#auth-area{margin:0 0 12px}',
      '.wa-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;background:var(--card,#fff);border:1px solid var(--line,#F3DDD9);border-radius:16px;padding:10px 12px;box-shadow:var(--shadow,0 12px 32px rgba(232,67,95,.12))}',
      '.wa-bar.wa-logged-out{flex-direction:column;align-items:stretch;gap:10px}',
      '.wa-bar.wa-logged-out .wa-label{margin:0}',
      '.wa-btns{display:flex;gap:8px}',
      '.wa-btns .wa-btn{flex:1;padding:9px 6px;font-size:13px;white-space:nowrap}',
      '.wa-bar .wa-label{font-size:13px;font-weight:800;color:var(--muted,#7A6E72);margin-right:2px}',
      '.wa-btn{border:1.5px solid var(--line,#F3DDD9);background:var(--card,#fff);color:var(--ink,#2B2326);font-size:13.5px;font-weight:800;border-radius:999px;padding:9px 13px;min-height:40px}',
      '.wa-btn:active{transform:scale(.98)}',
      '.wa-btn.naver{background:#03C75A;border-color:#03C75A;color:#fff}',
      '.wa-btn.kakao{background:#FEE500;border-color:#FEE500;color:#3C1E1E}',
      '.wa-btn.google{background:#fff}',
      '.wa-user{display:flex;align-items:center;gap:9px;min-width:0;flex:1}',
      '.wa-user img{width:34px;height:34px;border-radius:50%;object-fit:cover;border:2px solid var(--accent,#FF5C7A);flex:0 0 auto}',
      '.wa-user .wa-nick{font-weight:900;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:130px}',
      '.wa-chip{font-size:12.5px;font-weight:900;color:var(--accent-dark,#E8435F);background:var(--accent-soft,#FFE3E8);border:1px solid var(--accent,#FF5C7A);padding:5px 9px;border-radius:999px;white-space:nowrap}',
      '.wa-link{font-size:13.5px;font-weight:800;color:var(--accent-dark,#E8435F);text-decoration:none;white-space:nowrap}',
      '.wa-error{font-size:13px;color:#B3261E;background:#FFF1F1;border:1px solid #F3DDD9;border-radius:12px;padding:9px 12px;margin:0 0 12px}',
      '.wa-note{font-size:12px;color:var(--muted,#7A6E72);margin:6px 2px 0}'
    ].join('\n');
    var st = document.createElement('style');
    st.id = 'whatami-auth-css';
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ---------- 헤더 UI 렌더 ---------- */

  function showError(msg) {
    var mount = $(MOUNT_ID);
    if (!mount) return;
    mount.innerHTML = '';
    var p = document.createElement('p');
    p.className = 'wa-error';
    p.textContent = msg;
    mount.appendChild(p);
  }

  function renderLoggedOut() {
    var mount = $(MOUNT_ID);
    if (!mount) return;
    mount.innerHTML = '';
    var bar = document.createElement('div');
    bar.className = 'wa-bar wa-logged-out';
    var label = document.createElement('span');
    label.className = 'wa-label';
    label.textContent = '로그인하고 기록 저장하기';
    bar.appendChild(label);
    var btns = document.createElement('div');
    btns.className = 'wa-btns';
    [
      { provider: 'google', text: 'Google로 로그인', cls: 'google' },
      { provider: 'custom:naver', text: '네이버로 로그인', cls: 'naver' },
      { provider: 'kakao', text: '카카오로 로그인', cls: 'kakao' }
    ].forEach(function (b) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wa-btn ' + b.cls;
      btn.textContent = b.text;
      btn.addEventListener('click', function () { signIn(b.provider); });
      btns.appendChild(btn);
    });
    bar.appendChild(btns);
    mount.appendChild(bar);
  }

  function renderLoggedIn() {
    var mount = $(MOUNT_ID);
    if (!mount) return;
    mount.innerHTML = '';
    var bar = document.createElement('div');
    bar.className = 'wa-bar';

    var userBox = document.createElement('div');
    userBox.className = 'wa-user';
    var avatar = avatarOf(currentUser);
    if (avatar) {
      var img = document.createElement('img');
      img.src = avatar;
      img.alt = '프로필 사진';
      img.referrerPolicy = 'no-referrer';
      userBox.appendChild(img);
    }
    var nick = document.createElement('span');
    nick.className = 'wa-nick';
    nick.textContent = nicknameOf(currentUser) + '님';
    userBox.appendChild(nick);
    if (currentBalance !== null) {
      var chip = document.createElement('span');
      chip.className = 'wa-chip';
      chip.textContent = '☁️ ' + currentBalance + '복구름';
      userBox.appendChild(chip);
    }
    bar.appendChild(userBox);

    var hist = document.createElement('a');
    hist.className = 'wa-link';
    hist.href = 'my-history.html';
    hist.textContent = '내 기록';
    bar.appendChild(hist);

    var out = document.createElement('button');
    out.type = 'button';
    out.className = 'wa-btn';
    out.textContent = '로그아웃';
    out.addEventListener('click', signOut);
    bar.appendChild(out);

    mount.appendChild(bar);
  }

  function render() {
    if (!client) return; // CDN 실패 시: 헤더를 건드리지 않고 조용히 둠 (에러는 init에서 표시)
    if (currentUser) renderLoggedIn();
    else renderLoggedOut();
  }

  /* ---------- Supabase 동작 ---------- */

  function signIn(provider) {
    if (!client) { showError('로그인 기능을 불러오지 못했어요. 잠시 뒤 다시 시도해주세요.'); return; }
    client.auth.signInWithOAuth({
      provider: provider,
      options: { redirectTo: redirectUrl() }
    }).then(function (res) {
      if (res.error) showError('로그인에 실패했어요. 다시 시도해주세요.');
    }).catch(function () {
      showError('로그인에 실패했어요. 다시 시도해주세요.');
    });
  }

  function signOut() {
    if (!client) return;
    client.auth.signOut().catch(function () {});
  }

  function fetchBalance() {
    if (!client || !currentUser) { currentBalance = null; return Promise.resolve(null); }
    return client
      .from('wallets')
      .select('balance')
      .eq('user_id', currentUser.id)
      .maybeSingle()
      .then(function (res) {
        if (res.error || !res.data) { currentBalance = null; return null; }
        currentBalance = res.data.balance;
        return currentBalance;
      })
      .catch(function () { currentBalance = null; return null; });
  }

  function grantSignupBonus() {
    if (!client || !currentUser) return Promise.resolve(null);
    var flagKey = BONUS_FLAG_PREFIX + currentUser.id;
    if (safeGet(flagKey, sessionStorage)) return Promise.resolve(null); // 세션당 1회
    safeSet(flagKey, '1', sessionStorage);
    var refCode = safeGet(REF_STORAGE_KEY, localStorage);
    return client.rpc('grant_signup_bonus', {
      p_user_id: currentUser.id,
      p_nickname: nicknameOf(currentUser),
      p_avatar_url: avatarOf(currentUser),
      p_provider: providerOf(currentUser),
      p_ref_code: refCode || null
    }).then(function (res) {
      if (res.error) {
        // RPC 실패(함수 미배포 등): 다음 로그인 때 다시 시도할 수 있게 플래그 해제.
        // 단, ref 코드는 유지한다 (가입 완료가 아니므로).
        safeRemove(flagKey, sessionStorage);
        return null;
      }
      // 성공했을 때만 ref 코드 소진 (함수 자체도 idempotent라 중복 호출은 안전).
      if (refCode) safeRemove(REF_STORAGE_KEY, localStorage);
      return res.data || null;
    }).catch(function () {
      safeRemove(flagKey, sessionStorage);
      return null;
    });
  }

  function onSignedIn(user) {
    currentUser = user;
    render();
    // 보너스 지급(신규면 프로필+지갑 생성) → 잔액 조회 → 헤더 갱신.
    // 실패해도 로그인은 유지되고, 게스트 기능은 전혀 막지 않는다.
    grantSignupBonus()
      .then(function () { return fetchBalance(); })
      .then(function () { render(); })
      .catch(function () { render(); });
    dispatchAuthEvent();
  }

  function dispatchAuthEvent() {
    try {
      document.dispatchEvent(new CustomEvent('whatami:auth', {
        detail: { user: currentUser }
      }));
    } catch (e) {}
  }

  function recordTest(slug, resultKey) {
    if (!client || !currentUser || !slug || !resultKey) return Promise.resolve(false);
    var dedupeKey = slug + '|' + resultKey;
    if (recordedThisLoad[dedupeKey]) return Promise.resolve(false);
    recordedThisLoad[dedupeKey] = true;
    return client
      .from('test_history')
      .insert({ user_id: currentUser.id, test_slug: slug, result_key: String(resultKey) })
      .then(function (res) {
        if (res.error) { delete recordedThisLoad[dedupeKey]; return false; }
        return true;
      })
      .catch(function () { delete recordedThisLoad[dedupeKey]; return false; });
  }

  function getUser() { return currentUser; }
  function getBalance() { return currentBalance; }

  /* ---------- 초기화 ---------- */

  function init() {
    captureRefCode();
    injectCss();

    if (typeof window.supabase === 'undefined' || !window.supabase.createClient) {
      // CDN 로드 실패: 페이지 나머지 기능은 그대로 두고, 헤더에만 짧게 알림.
      showError('로그인 기능을 불러오지 못했어요. 네트워크를 확인하고 새로고침 해주세요.');
      window.Whatami = {
        supabase: null, getUser: getUser, getBalance: getBalance,
        recordTest: recordTest, signIn: signIn, signOut: signOut,
        referralCode: referralCode, ready: readyPromise,
        SIGNUP_BONUS_CLOUDS: SIGNUP_BONUS_CLOUDS,
        REFERRER_BONUS_CLOUDS: REFERRER_BONUS_CLOUDS
      };
      readyResolve(null);
      return;
    }

    try {
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    } catch (e) {
      showError('로그인 기능을 시작하지 못했어요. 잠시 뒤 다시 시도해주세요.');
      readyResolve(null);
      return;
    }

    window.Whatami = {
      supabase: client, getUser: getUser, getBalance: getBalance,
      recordTest: recordTest, signIn: signIn, signOut: signOut,
      referralCode: referralCode, ready: readyPromise,
      SIGNUP_BONUS_CLOUDS: SIGNUP_BONUS_CLOUDS,
      REFERRER_BONUS_CLOUDS: REFERRER_BONUS_CLOUDS
    };

    renderLoggedOut(); // 세션 확인 전 기본 화면 (깜빡임 방지용이 아니라 게스트 기본값)

    client.auth.getSession().then(function (res) {
      var session = res && res.data ? res.data.session : null;
      if (session && session.user) {
        onSignedIn(session.user);
      } else {
        currentUser = null;
        render();
        dispatchAuthEvent();
      }
      readyResolve(currentUser);
    }).catch(function () {
      currentUser = null;
      render();
      readyResolve(null);
    });

    client.auth.onAuthStateChange(function (event, session) {
      if (event === 'SIGNED_IN' && session && session.user) {
        onSignedIn(session.user);
      } else if (event === 'SIGNED_OUT') {
        currentUser = null;
        currentBalance = null;
        render();
        dispatchAuthEvent();
      } else if (event === 'TOKEN_REFRESHED' && session && session.user) {
        currentUser = session.user;
        render();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
