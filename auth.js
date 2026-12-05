/* whatami.kr 회원 인증 모듈 (Supabase Auth)
 *
 * 로딩 방법 (모든 페이지 공통):
 *   <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
 *   <script src="auth.js"></script>
 * 헤더에 <div id="auth-area"></div> 를 두면 로그인 UI가 자동으로 그려집니다.
 * UI는 작게: 비로그인 시 우상단 '🔑 로그인' 알약 버튼만 보이고, 누르면
 * 하단 시트(모달)에서 구글/네이버/카카오 중 고릅니다. 로그인 시에는
 * 아바타+닉네임+복구름/조각 칩과 햄버거(☰)만 보이고, 햄버거를 누르면
 * 내 기록·보관함 / 복구름 충전 / 로그아웃 메뉴가 뜹니다.
 * 자동 로그인: Supabase 세션을 localStorage에 저장해 두므로, 같은
 * 브라우저로 다시 열면 로그인 없이 바로 들어갑니다 (persistSession).
 * 게스트에게는 아무것도 강제하지 않습니다. Supabase CDN이 막혀도 페이지는 그대로 동작합니다.
 *
 * 사용하는 키는 Supabase anon(public) 키뿐입니다. service_role 키나
 * OAuth Client Secret은 이 파일은 물론 사이트 어디에도 쓰지 않습니다.
 */
(function () {
  'use strict';

  var SUPABASE_URL = 'https://nejcuhgtyjttihqdszjv.supabase.co';
  var SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5lamN1aGd0eWp0dGlocWRzemp2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYwMTk1MDAsImV4cCI6MjExMTU5NTUwMH0.8B70tSd4dpzIy66JhxMWC0r_UYF1TuOCxECGrsi4oYA';

  /* 가입 보너스 (복구름 단위). 1복구름 = 990원, 1조각 = 330원, 1복구름 = 3조각.
   * 작은 단위 '구름조각'은 충전 패키지 보너스 + 교환용. wallets.fragments 컬럼에
   * 저장되며, 컬럼이 아직 없으면(마이그레이션 전) 조각 잔액은 0으로 표시된다.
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
  var currentFragments = null; // 구름조각 잔액 (컬럼 없으면 0으로 표시)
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
      '.wa-bar{display:flex;align-items:center;gap:8px;background:#FFFFFF;color:#1F2937;border:1px solid var(--line,#F3DDD9);border-radius:999px;padding:6px 8px 6px 12px;box-shadow:var(--shadow,0 12px 32px rgba(232,67,95,.12))}',
      '.wa-bar.wa-logged-out{justify-content:flex-end;background:transparent;border-color:transparent;box-shadow:none;padding:2px}',
      '.wa-bar.wa-sticky{position:sticky;top:8px;z-index:60}',
      '.wa-login-pill{display:inline-flex;align-items:center;gap:6px;background:#FFD84D;color:#2B2326;font-size:13.5px;font-weight:900;border:1.5px solid #F5C400;border-radius:999px;padding:8px 14px;min-height:36px;box-shadow:0 3px 10px rgba(0,0,0,.10)}',
      '.wa-login-pill:active{transform:scale(.97)}',
      '.wa-ico{display:inline-flex;flex:0 0 auto}',
      '.wa-ico svg{display:block}',
      '.wa-btn{border:1.5px solid var(--line,#F3DDD9);background:var(--card,#fff);color:var(--ink,#2B2326);font-size:13.5px;font-weight:800;border-radius:999px;padding:9px 13px;min-height:40px}',
      '.wa-btn:active{transform:scale(.98)}',
      '.wa-btn.naver{background:#03C75A;border-color:#03C75A;color:#fff}',
      '.wa-btn.kakao{background:#FEE500;border-color:#FEE500;color:#3C1E1E}',
      '.wa-btn.google{background:#fff}',
      '.wa-user{display:flex;align-items:center;gap:8px;min-width:0;flex:1}',
      '.wa-user img{width:30px;height:30px;border-radius:50%;object-fit:cover;border:2px solid var(--accent,#FF5C7A);flex:0 0 auto}',
      '.wa-user .wa-nick{font-weight:900;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:90px}',
      '.wa-chip{font-size:12px;font-weight:900;color:var(--accent-dark,#E8435F);background:var(--accent-soft,#FFE3E8);border:1px solid var(--accent,#FF5C7A);padding:4px 8px;border-radius:999px;white-space:nowrap}',
      '.wa-chip-frag{color:#6B4FD8;background:#F0EBFF;border-color:#C9B8FF}',
      '.wa-burger{flex:0 0 auto;width:38px;height:38px;border-radius:50%;border:1.5px solid var(--line,#F3DDD9);background:var(--card,#fff);color:var(--ink,#2B2326);font-size:17px;font-weight:900;line-height:1}',
      '.wa-menu{position:absolute;top:calc(100% + 6px);right:0;min-width:185px;background:var(--card,#fff);border:1px solid var(--line,#F3DDD9);border-radius:14px;box-shadow:0 16px 40px rgba(0,0,0,.18);overflow:hidden;z-index:80;display:none}',
      '.wa-menu.open{display:block}',
      '.wa-menu a,.wa-menu button{display:flex;align-items:center;gap:8px;width:100%;padding:12px 14px;font-size:14px;font-weight:800;color:var(--ink,#2B2326);text-decoration:none;background:none;border:0;border-bottom:1px solid var(--line,#F3DDD9);text-align:left}',
      '.wa-menu a:last-child,.wa-menu button:last-child{border-bottom:0}',
      '.wa-menu a:active,.wa-menu button:active{background:var(--accent-soft,#FFE3E8)}',
      '.wa-modal-backdrop{position:fixed;inset:0;background:rgba(43,35,38,.45);z-index:100;display:none;align-items:flex-end;justify-content:center}',
      '.wa-modal-backdrop.open{display:flex}',
      '.wa-modal{background:#fff;border-radius:22px 22px 0 0;padding:18px 18px 26px;width:100%;max-width:480px;box-shadow:0 -8px 40px rgba(0,0,0,.25)}',
      '.wa-modal-head{display:flex;align-items:center;gap:10px;margin-bottom:4px}',
      '.wa-modal-head img{width:40px;height:40px;border-radius:50%;object-fit:cover;border:2px solid #FFD9E2;flex:0 0 auto}',
      '.wa-modal-head b{font-size:16px}',
      '.wa-modal-head p{font-size:12.5px;color:var(--muted,#7A6E72);margin:2px 0 0;font-weight:700}',
      '.wa-modal .wa-close{margin-left:auto;width:32px;height:32px;border-radius:50%;border:0;background:#F3DDD9;font-size:16px;line-height:1;flex:0 0 auto}',
      '.wa-modal .wa-btns{display:flex;flex-direction:column;gap:8px;margin-top:14px}',
      '.wa-modal .wa-btn{width:100%;display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px;font-size:14.5px;box-shadow:0 3px 10px rgba(232,67,95,.10)}',
      '.wa-nav{position:fixed;left:50%;transform:translateX(-50%);bottom:14px;z-index:70;display:flex;gap:2px;background:#FFFFFF;border:1px solid var(--line,#F3DDD9);border-radius:999px;padding:6px 8px;box-shadow:0 12px 32px rgba(0,0,0,.20)}',
      '.wa-nav a{display:flex;flex-direction:column;align-items:center;gap:2px;padding:5px 13px;border-radius:999px;text-decoration:none;color:#1F2937;font-size:11px;font-weight:800;line-height:1.2;white-space:nowrap}',
      '.wa-nav a .wa-nav-ico{font-size:19px;line-height:1}',
      '.wa-nav a.on{background:var(--accent-soft,#FFE3E8);color:var(--accent-dark,#E8435F)}',
      '.wa-dark-note{display:flex;align-items:center;gap:8px;background:#FFF3CD;border:1px solid #E8A100;color:#7A5A00;border-radius:12px;padding:9px 12px;font-size:13px;font-weight:800;line-height:1.5;margin:0 0 12px}',
      '.wa-dark-note button{margin-left:auto;flex:0 0 auto;width:26px;height:26px;border-radius:50%;border:0;background:#F3DDD9;font-size:13px;line-height:1}',
      '.wa-note{font-size:12px;color:var(--muted,#7A6E72);margin:6px 2px 0}',
      /* 삼성 인터넷 강제 다크모드: 밝은 면은 같은 색 background-image 를 함께 줘서 뒤집히지 않게 한다 */
      '.wa-bar{background-color:#FFFFFF;background-image:linear-gradient(180deg,#FFFFFF,#FFFFFF)}',
      '.wa-login-pill{background-color:#FFD84D;background-image:linear-gradient(180deg,#FFD84D,#FFD84D)}',
      '.wa-btn{background-color:var(--card,#fff);background-image:linear-gradient(180deg,#FFFFFF,#FFFFFF)}',
      '.wa-btn.naver{background-color:#03C75A;background-image:linear-gradient(180deg,#03C75A,#03C75A)}',
      '.wa-btn.kakao{background-color:#FEE500;background-image:linear-gradient(180deg,#FEE500,#FEE500)}',
      '.wa-btn.google{background-color:#fff;background-image:linear-gradient(180deg,#FFFFFF,#FFFFFF)}',
      '.wa-chip{background-color:var(--accent-soft,#FFE3E8);background-image:linear-gradient(180deg,#FFE3E8,#FFE3E8)}',
      '.wa-chip-frag{background-color:#F0EBFF;background-image:linear-gradient(180deg,#F0EBFF,#F0EBFF)}',
      '.wa-burger{background-color:var(--card,#fff);background-image:linear-gradient(180deg,#FFFFFF,#FFFFFF)}',
      '.wa-menu{background-color:var(--card,#fff);background-image:linear-gradient(180deg,#FFFFFF,#FFFFFF)}',
      '.wa-menu a:active,.wa-menu button:active{background-color:var(--accent-soft,#FFE3E8);background-image:linear-gradient(180deg,#FFE3E8,#FFE3E8)}',
      '.wa-modal{background-color:#fff;background-image:linear-gradient(180deg,#FFFFFF,#FFFFFF)}',
      '.wa-modal .wa-close{background-color:#F3DDD9;background-image:linear-gradient(180deg,#F3DDD9,#F3DDD9)}',
      '.wa-nav{background-color:#FFFFFF;background-image:linear-gradient(180deg,#FFFFFF,#FFFFFF)}',
      '.wa-nav a.on{background-color:var(--accent-soft,#FFE3E8);background-image:linear-gradient(180deg,#FFE3E8,#FFE3E8)}',
      '.wa-dark-note{background-color:#FFF3CD;background-image:linear-gradient(180deg,#FFF3CD,#FFF3CD)}',
      '.wa-dark-note button{background-color:#F3DDD9;background-image:linear-gradient(180deg,#F3DDD9,#F3DDD9)}',
      '.wa-error{background-color:#FFF1F1;background-image:linear-gradient(180deg,#FFF1F1,#FFF1F1)}'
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

  /* 로그인 수단 아이콘 (모달에서 사용) */
  var ICONS = {
    google: '<svg viewBox="0 0 48 48" width="18" height="18" aria-hidden="true"><path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303C33.654 32.657 29.223 36 24 36c-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/><path fill="#FF3D00" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/><path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/><path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571.001-.001.002-.001.003-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/></svg>',
    naver: '<span style="font-weight:900;font-size:16px;line-height:1">N</span>',
    kakao: '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#3C1E1E" d="M12 2C6.48 2 2 5.94 2 10.8c0 2.75 1.57 5.16 3.96 6.6-.15.83-.68 2.2-1.3 3.1 0 0 2.4.3 4.6-1.3.5.08 1.1.13 1.74.13 5.52 0 10-3.94 10-8.8S17.52 2 12 2z"/></svg>'
  };

  /* 로그인 하단 시트(모달): 필요할 때 한 번만 만들어 body에 둔다. */
  function ensureLoginModal() {
    var modal = $('wa-login-modal');
    if (modal) return modal;
    var backdrop = document.createElement('div');
    backdrop.className = 'wa-modal-backdrop';
    backdrop.id = 'wa-login-modal';
    var sheet = document.createElement('div');
    sheet.className = 'wa-modal';
    var head = document.createElement('div');
    head.className = 'wa-modal-head';
    var mascot = document.createElement('img');
    mascot.src = 'images/mascot-haetae.webp';
    mascot.alt = '해몽이';
    mascot.onerror = function () { mascot.style.display = 'none'; };
    head.appendChild(mascot);
    var titles = document.createElement('div');
    var b = document.createElement('b');
    b.textContent = '로그인하기';
    var p = document.createElement('p');
    p.textContent = '로그인하면 기록이 저장돼요. 가입하면 1복구름 ☁️';
    titles.appendChild(b);
    titles.appendChild(p);
    head.appendChild(titles);
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'wa-close';
    close.textContent = '✕';
    close.setAttribute('aria-label', '닫기');
    close.addEventListener('click', closeLoginModal);
    head.appendChild(close);
    sheet.appendChild(head);
    var btns = document.createElement('div');
    btns.className = 'wa-btns';
    [
      { provider: 'google', text: 'Google로 로그인', cls: 'google' },
      { provider: 'custom:naver', text: '네이버로 로그인', cls: 'naver' },
      { provider: 'kakao', text: '카카오로 로그인', cls: 'kakao' }
    ].forEach(function (cfg) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wa-btn ' + cfg.cls;
      btn.innerHTML = '<span class="wa-ico">' + ICONS[cfg.cls] + '</span><span>' + cfg.text + '</span>';
      btn.addEventListener('click', function () { signIn(cfg.provider); });
      btns.appendChild(btn);
    });
    sheet.appendChild(btns);
    backdrop.appendChild(sheet);
    backdrop.addEventListener('click', function (e) { if (e.target === backdrop) closeLoginModal(); });
    document.body.appendChild(backdrop);
    return backdrop;
  }
  function openLoginModal() { var m = ensureLoginModal(); if (m) m.classList.add('open'); }
  function closeLoginModal() { var m = $('wa-login-modal'); if (m) m.classList.remove('open'); }

  function renderLoggedOut() {
    var mount = $(MOUNT_ID);
    if (!mount) return;
    mount.innerHTML = '';
    var bar = document.createElement('div');
    bar.className = 'wa-bar wa-logged-out wa-sticky';
    var pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'wa-login-pill';
    pill.textContent = '🔑 로그인';
    pill.addEventListener('click', openLoginModal);
    bar.appendChild(pill);
    mount.appendChild(bar);
  }

  function renderLoggedIn() {
    var mount = $(MOUNT_ID);
    if (!mount) return;
    mount.innerHTML = '';
    var bar = document.createElement('div');
    bar.className = 'wa-bar wa-sticky';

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
    if (currentFragments !== null) {
      var chipF = document.createElement('span');
      chipF.className = 'wa-chip wa-chip-frag';
      chipF.textContent = '💠 ' + currentFragments + '조각';
      userBox.appendChild(chipF);
    }
    bar.appendChild(userBox);

    var burger = document.createElement('button');
    burger.type = 'button';
    burger.className = 'wa-burger';
    burger.textContent = '☰';
    burger.setAttribute('aria-label', '메뉴');
    var menu = document.createElement('div');
    menu.className = 'wa-menu';
    [
      { href: 'my-history.html', ico: '🗂️', text: '내 기록 · 보관함' },
      { href: 'charge.html', ico: '☁️', text: '복구름 충전하기' }
    ].forEach(function (it) {
      var a = document.createElement('a');
      a.href = it.href;
      a.innerHTML = '<span>' + it.ico + '</span><span>' + it.text + '</span>';
      menu.appendChild(a);
    });
    var out = document.createElement('button');
    out.type = 'button';
    out.innerHTML = '<span>🚪</span><span>로그아웃</span>';
    out.addEventListener('click', signOut);
    menu.appendChild(out);
    burger.addEventListener('click', function (e) {
      e.stopPropagation();
      menu.classList.toggle('open');
    });
    bar.appendChild(burger);
    bar.appendChild(menu);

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

  function fetchFragments() {
    if (!client || !currentUser) { currentFragments = null; return Promise.resolve(null); }
    return client
      .from('wallets')
      .select('fragments')
      .eq('user_id', currentUser.id)
      .maybeSingle()
      .then(function (res) {
        // fragments 컬럼이 아직 없으면(마이그레이션 전) 에러 → 조각은 0으로 표시.
        if (res.error || !res.data || typeof res.data.fragments !== 'number') { currentFragments = 0; return 0; }
        currentFragments = res.data.fragments;
        return currentFragments;
      })
      .catch(function () { currentFragments = 0; return 0; });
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
      .then(function () { return fetchFragments(); })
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
  function getFragments() { return currentFragments; }

  /* AI 함수(ai.js) 호출용: 로그인했으면 그 사람의 토큰, 아니면 null */
  function getAccessToken() {
    if (!client) return Promise.resolve(null);
    return client.auth.getSession().then(function (res) {
      var s = res && res.data ? res.data.session : null;
      return s ? s.access_token : null;
    }).catch(function () { return null; });
  }

  /* 내 지갑에서 쓰기. 잔액 검사·차감·기록은 서버의 spend() 함수가 해요.
   * currency: 'clouds'(복구름) | 'fragments'(조각). 결과: { ok, balance, fragments } 또는 { ok:false, reason } */
  function spend(currency, amount, reason) {
    if (!client || !currentUser) return Promise.resolve({ ok: false, reason: 'login' });
    return client.rpc('spend', { p_currency: currency, p_amount: amount, p_reason: reason || '' })
      .then(function (res) {
        if (res.error || !res.data) return { ok: false, reason: 'error' };
        if (res.data.ok) {
          currentBalance = res.data.balance;
          currentFragments = res.data.fragments;
          render();
        }
        return res.data;
      })
      .catch(function () { return { ok: false, reason: 'error' }; });
  }

  /* ---------- 삼성 인터넷 강제 다크모드 감지 + 안내 ----------
   * 삼성 인터넷은 폰 다크모드일 때 그리는 단계에서 페이지 색을 강제로
   * 어둡게 바꾼다. color-scheme: only light도 무시한다 (2026-11 블로그
   * 실측 결론). 사이트 코드로는 막을 수 없고, 사용자가 브라우저에서
   * 라이트 모드로 바꿔야 한다. 감지되면 안내 바를 한 번만 보여준다.
   * 감지법: 흰색 SVG를 캔버스에 그리고 픽셀을 읽는다 (블로그 기법). */
  function detectForcedDark() {
    return new Promise(function (resolve) {
      if (!/SamsungBrowser/i.test(navigator.userAgent)) { resolve(false); return; }
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1" fill="#fff"/></svg>';
      var image = new Image();
      image.onload = function () {
        try {
          var canvas = document.createElement('canvas');
          canvas.width = canvas.height = 1;
          var ctx = canvas.getContext('2d');
          if (!ctx) { resolve(false); return; }
          ctx.drawImage(image, 0, 0, 1, 1);
          resolve(ctx.getImageData(0, 0, 1, 1).data[0] < 250);
        } catch (e) { resolve(false); }
      };
      image.onerror = function () { resolve(false); };
      image.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
    });
  }

  function maybeShowDarkNote() {
    if (safeGet('whatami_dark_note_off', localStorage)) return;
    detectForcedDark().then(function (on) {
      if (!on) return;
      var bar = document.createElement('div');
      bar.className = 'wa-dark-note';
      var txt = document.createElement('span');
      txt.textContent = '📱 화면이 어둡게 보이나요? 삼성 인터넷 메뉴(≡) → 라이트 모드를 누르면 원래 색으로 보여요.';
      bar.appendChild(txt);
      var x = document.createElement('button');
      x.type = 'button';
      x.textContent = '✕';
      x.setAttribute('aria-label', '닫기');
      x.addEventListener('click', function () {
        safeSet('whatami_dark_note_off', '1', localStorage);
        bar.remove();
      });
      bar.appendChild(x);
      if (document.body) document.body.insertBefore(bar, document.body.firstChild);
    });
  }

  /* ---------- 하단 네비 (사주아이식 플로팅 바) ---------- */

  function injectBottomNav() {
    if (document.body.hasAttribute('data-no-nav')) return;
    if (document.querySelector('.wa-nav')) return;
    var items = [
      { href: 'index.html', ico: '🏠', label: '홈', match: ['index.html', '', '/'] },
      { href: 'reply.html', ico: '💬', label: '상담', match: ['reply.html'] },
      { href: 'today.html', ico: '🍀', label: '오늘의 운세', match: ['today.html'] },
      { href: 'my-history.html', ico: '👤', label: '내 기록', match: ['my-history.html', 'charge.html'] }
    ];
    var here = (location.pathname.split('/').pop() || 'index.html');
    var nav = document.createElement('nav');
    nav.className = 'wa-nav';
    nav.setAttribute('aria-label', '바로가기');
    items.forEach(function (it) {
      var a = document.createElement('a');
      a.href = it.href;
      if (it.match.indexOf(here) !== -1) a.className = 'on';
      var ico = document.createElement('span');
      ico.className = 'wa-nav-ico';
      ico.textContent = it.ico;
      var lab = document.createElement('span');
      lab.textContent = it.label;
      a.appendChild(ico);
      a.appendChild(lab);
      nav.appendChild(a);
    });
    document.body.appendChild(nav);
    document.body.style.paddingBottom = 'calc(136px + env(safe-area-inset-bottom, 0px))';
  }

  /* ---------- 초기화 ---------- */

  function init() {
    captureRefCode();
    injectCss();

    if (typeof window.supabase === 'undefined' || !window.supabase.createClient) {
      // CDN 로드 실패: 페이지 나머지 기능은 그대로 두고, 헤더에만 짧게 알림.
      showError('로그인 기능을 불러오지 못했어요. 네트워크를 확인하고 새로고침 해주세요.');
      window.Whatami = {
        supabase: null, getUser: getUser, getBalance: getBalance, getFragments: getFragments,
        recordTest: recordTest, signIn: signIn, signOut: signOut, openLogin: openLoginModal,
        referralCode: referralCode, ready: readyPromise,
        getAccessToken: getAccessToken, spend: spend,
        config: { url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY },
        SIGNUP_BONUS_CLOUDS: SIGNUP_BONUS_CLOUDS,
        REFERRER_BONUS_CLOUDS: REFERRER_BONUS_CLOUDS
      };
      readyResolve(null);
      return;
    }

    try {
      // 자동 로그인: 세션을 localStorage에 저장해 두면 같은 브라우저로
      // 다시 열 때 로그인 없이 바로 들어간다 (기본값과 같지만 명시).
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    } catch (e) {
      showError('로그인 기능을 시작하지 못했어요. 잠시 뒤 다시 시도해주세요.');
      readyResolve(null);
      return;
    }

    window.Whatami = {
      supabase: client, getUser: getUser, getBalance: getBalance, getFragments: getFragments,
      recordTest: recordTest, signIn: signIn, signOut: signOut, openLogin: openLoginModal,
      referralCode: referralCode, ready: readyPromise,
        getAccessToken: getAccessToken, spend: spend,
        config: { url: SUPABASE_URL, anonKey: SUPABASE_ANON_KEY },
      SIGNUP_BONUS_CLOUDS: SIGNUP_BONUS_CLOUDS,
      REFERRER_BONUS_CLOUDS: REFERRER_BONUS_CLOUDS
    };

    injectBottomNav();
    maybeShowDarkNote(); // 삼성 인터넷 강제 다크모드면 안내 바 표시

    // 햄버거 메뉴: 바깥을 누르면 닫힌다 (한 번만 등록).
    document.addEventListener('click', function (e) {
      var m = document.querySelector('.wa-menu.open');
      if (m && !m.contains(e.target)) m.classList.remove('open');
    });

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
        currentFragments = null;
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
